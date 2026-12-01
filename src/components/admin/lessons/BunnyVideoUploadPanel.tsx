"use client";

import { useEffect, useRef, useState } from "react";
import * as tus from "tus-js-client";
import { toast } from "sonner";
import {
  UploadCloud,
  FileVideo,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Loader2,
  XCircle,
  Circle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBunnyEncodingStage } from "@/lib/utils/bunny";

export type BunnyUploadPhase =
  | "idle"
  | "preparing"
  | "uploading"
  | "paused"
  | "saving"
  | "processing"
  | "ready"
  | "failed";

export interface BunnyUploadedVideo {
  libraryId: string;
  videoId: string;
  status: "processing" | "ready";
}

interface BunnyVideoUploadPanelProps {
  /** Video title sent to Bunny Stream when creating the video object */
  videoTitle: string;
  /** Validate metadata before initiating upload; return false to abort */
  onBeforeStart?: () => boolean;
  /** Called immediately after TUS upload finishes to persist the video to DB */
  onPersistVideo: (video: BunnyUploadedVideo) => Promise<void>;
  /** Called once Bunny encoding finishes */
  onEncodingComplete?: (video: BunnyUploadedVideo) => void;
  /** Label for the primary upload button */
  submitLabel?: string;
  /** Optional actions rendered inside the success card when upload & encoding finish */
  renderSuccessActions?: () => React.ReactNode;
  /** Optional banner rendered while encoding in step 3/4 after DB save succeeded */
  renderSavedEarlyLink?: () => React.ReactNode;
}

type StepState = "pending" | "active" | "done" | "error";

function formatMB(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function BunnyVideoUploadPanel({
  videoTitle,
  onBeforeStart,
  onPersistVideo,
  onEncodingComplete,
  submitLabel = "Start Upload & Save",
  renderSuccessActions,
  renderSavedEarlyLink,
}: BunnyVideoUploadPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<BunnyUploadPhase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [bytesTransferred, setBytesTransferred] = useState(0);
  const [bunnyStatus, setBunnyStatus] = useState<number | null>(null);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [availableResolutions, setAvailableResolutions] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedStep, setFailedStep] = useState<number | null>(null);
  const [persistedToDb, setPersistedToDb] = useState(false);

  const uploadRef = useRef<tus.Upload | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
      if (uploadRef.current) {
        uploadRef.current.abort();
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!selected.type.startsWith("video/")) {
      toast.error("Please select a valid video file.");
      return;
    }
    setFile(selected);
    setPhase("idle");
    setUploadProgress(0);
    setBytesTransferred(0);
    setBunnyStatus(null);
    setProcessingProgress(0);
    setAvailableResolutions(null);
    setErrorMessage(null);
    setFailedStep(null);
    setPersistedToDb(false);
  };

  const pollVideoStatus = (libraryId: string, videoId: string) => {
    stopPolling();

    const checkOnce = async () => {
      try {
        const res = await fetch(`/api/admin/bunny/videos/${videoId}/status`);
        if (!res.ok) return;
        const data = await res.json();

        const nextProgress = typeof data.encodeProgress === "number" ? data.encodeProgress : 0;
        setBunnyStatus(typeof data.status === "number" ? data.status : null);
        setProcessingProgress(nextProgress);
        setAvailableResolutions(data.availableResolutions || null);

        if (
          data.mappedStatus === "ready" ||
          data.status === 4 ||
          nextProgress >= 100
        ) {
          stopPolling();
          setProcessingProgress(100);
          setPhase("ready");
          toast.success("Video processing complete! Lesson is ready.");
          onEncodingComplete?.({ libraryId, videoId, status: "ready" });
        } else if (data.mappedStatus === "failed" || data.status === 5 || data.status === 6) {
          stopPolling();
          setFailedStep(3);
          setErrorMessage("Bunny Stream reported an encoding failure.");
          setPhase("failed");
          toast.error("Video encoding failed.");
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    };

    checkOnce();
    pollIntervalRef.current = setInterval(checkOnce, 2500);
  };

  const startUpload = async () => {
    if (!file) return;
    if (onBeforeStart && !onBeforeStart()) return;

    stopPolling();
    setErrorMessage(null);
    setFailedStep(null);
    setUploadProgress(0);
    setBytesTransferred(0);
    setBunnyStatus(null);
    setProcessingProgress(0);
    setAvailableResolutions(null);
    setPersistedToDb(false);
    setPhase("preparing");

    try {
      const credsRes = await fetch("/api/admin/bunny/upload-credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: videoTitle.trim() || file.name }),
      });

      if (!credsRes.ok) {
        const errBody = await credsRes.json().catch(() => ({}));
        throw new Error(errBody.error || "Failed to get upload credentials");
      }

      const creds = await credsRes.json();

      setPhase("uploading");

      const upload = new tus.Upload(file, {
        endpoint: creds.uploadEndpoint,
        retryDelays: [0, 3000, 5000, 10000, 20000, 60000],
        headers: {
          AuthorizationSignature: creds.authorizationSignature,
          AuthorizationExpire: creds.expirationTime.toString(),
          VideoId: creds.videoId,
          LibraryId: creds.libraryId,
        },
        metadata: {
          filename: file.name,
          filetype: file.type,
        },
        onError: (error) => {
          console.error("Upload failed:", error);
          setFailedStep(2);
          setErrorMessage(error.message || "Video upload failed.");
          setPhase("failed");
          toast.error("Upload failed: " + error.message);
        },
        onProgress: (bytesUploaded, bytesTotal) => {
          setPhase("uploading");
          setBytesTransferred(bytesUploaded);
          const percentage = bytesTotal > 0 ? (bytesUploaded / bytesTotal) * 100 : 0;
          setUploadProgress(Number(percentage.toFixed(1)));
        },
        onSuccess: async () => {
          setUploadProgress(100);
          setBytesTransferred(file.size);
          setPhase("saving");
          try {
            await onPersistVideo({
              libraryId: creds.libraryId,
              videoId: creds.videoId,
              status: "processing",
            });
            setPersistedToDb(true);
            setPhase("processing");
            toast.success("Upload complete! Encoding video on Bunny Stream...");
            pollVideoStatus(creds.libraryId, creds.videoId);
          } catch (saveErr: any) {
            setFailedStep(3);
            setErrorMessage(saveErr?.message || "Failed to save lesson record.");
            setPhase("failed");
            toast.error(saveErr?.message || "Failed to save lesson after upload.");
          }
        },
      });

      uploadRef.current = upload;
      upload.start();
    } catch (err: any) {
      setFailedStep(1);
      setErrorMessage(err?.message || "Failed to start upload.");
      setPhase("failed");
      toast.error(err?.message || "Failed to start upload");
    }
  };

  const togglePauseResume = () => {
    if (!uploadRef.current) return;
    if (phase === "uploading") {
      uploadRef.current.abort();
      setPhase("paused");
    } else if (phase === "paused") {
      uploadRef.current.start();
      setPhase("uploading");
    }
  };

  const resetPicker = () => {
    stopPolling();
    setFile(null);
    setPhase("idle");
    setUploadProgress(0);
    setBytesTransferred(0);
    setBunnyStatus(null);
    setProcessingProgress(0);
    setAvailableResolutions(null);
    setErrorMessage(null);
    setFailedStep(null);
    setPersistedToDb(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const getStepState = (stepNumber: 1 | 2 | 3 | 4): StepState => {
    if (phase === "failed" && failedStep === stepNumber) return "error";
    if (phase === "ready") return "done";

    if (stepNumber === 1) {
      if (phase === "preparing") return "active";
      if (["uploading", "paused", "saving", "processing"].includes(phase)) return "done";
      if (phase === "failed" && (failedStep ?? 1) > 1) return "done";
      return "pending";
    }
    if (stepNumber === 2) {
      if (phase === "uploading" || phase === "paused") return "active";
      if (["saving", "processing"].includes(phase)) return "done";
      if (phase === "failed" && (failedStep ?? 1) > 2) return "done";
      return "pending";
    }
    if (stepNumber === 3) {
      if (phase === "saving" || phase === "processing") return "active";
      return "pending";
    }
    return "pending";
  };

  const encodingStage = getBunnyEncodingStage({
    bunnyStatus,
    encodeProgress: processingProgress,
    availableResolutions,
  });

  const totalSizeMB = file ? formatMB(file.size) : "0.0";
  const transferredMB = formatMB(bytesTransferred);

  const steps = [
    {
      num: 1 as const,
      title: "Preparing upload",
      detail:
        phase === "preparing"
          ? "Creating secure video slot in Bunny Stream..."
          : getStepState(1) === "done"
            ? "Video slot created and signed"
            : "Creates a secure Bunny Stream entry",
    },
    {
      num: 2 as const,
      title: "Uploading video file",
      detail:
        phase === "paused"
          ? `Paused at ${uploadProgress}% (${transferredMB} / ${totalSizeMB} MB)`
          : phase === "uploading"
            ? uploadProgress === 0
              ? `Starting encrypted upload (${totalSizeMB} MB)...`
              : `Transferring ${transferredMB} MB of ${totalSizeMB} MB (${uploadProgress}%)`
            : getStepState(2) === "done"
              ? `Uploaded ${totalSizeMB} MB (100%)`
              : "Direct encrypted transfer to Bunny CDN",
    },
    {
      num: 3 as const,
      title: "Saving & encoding video",
      detail:
        phase === "saving"
          ? "Saving lesson record to database..."
          : phase === "processing"
            ? encodingStage.message
            : getStepState(3) === "done"
              ? encodingStage.message
              : "Saves lesson and generates adaptive streaming qualities",
    },
    {
      num: 4 as const,
      title: "Ready",
      detail:
        phase === "ready"
          ? "Video is live and ready for students"
          : "Published and playable in student portal",
    },
  ];

  const isBusy = ["preparing", "uploading", "paused", "saving", "processing"].includes(phase);

  const encodingBarPercent =
    phase === "saving"
      ? 8
      : Math.max(
          processingProgress,
          bunnyStatus === 1 ? 10 : bunnyStatus === 2 ? 20 : bunnyStatus === 3 ? 25 : 5
        );

  return (
    <div className="space-y-4">
      {/* File Dropzone (hidden once upload is ready so success state stays clean) */}
      {phase !== "ready" && (
        <div className="border-2 border-dashed border-border rounded-xl p-8 text-center bg-muted/30 relative transition-colors hover:border-primary/50">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleFileChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
            disabled={isBusy}
          />
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <UploadCloud className="w-11 h-11 text-muted-foreground mb-3" />
            <h3 className="font-semibold text-foreground">
              {file ? "Change selected video" : "Choose a video file"}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              MP4, WebM, MOV. Max size 2GB.
            </p>
            {file && (
              <div className="mt-4 p-3 bg-card rounded-lg border border-border shadow-sm flex items-center gap-3">
                <FileVideo className="w-5 h-5 text-primary shrink-0" />
                <div className="text-left min-w-0">
                  <p className="text-sm font-medium truncate max-w-[240px]">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Step-by-Step Upload Progress */}
      {phase !== "idle" && (
        <div className="rounded-xl border border-border bg-muted/20 p-4 sm:p-5 space-y-4">
          <div className="space-y-3">
            {steps.map((step) => {
              const state = getStepState(step.num);
              return (
                <div key={step.num} className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {state === "done" ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : state === "active" ? (
                      <Loader2 className="w-5 h-5 text-primary animate-spin" />
                    ) : state === "error" ? (
                      <XCircle className="w-5 h-5 text-destructive" />
                    ) : (
                      <Circle className="w-5 h-5 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm font-semibold ${
                          state === "done"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : state === "active"
                              ? "text-foreground"
                              : state === "error"
                                ? "text-destructive"
                                : "text-muted-foreground"
                        }`}
                      >
                        Step {step.num}: {step.title}
                      </p>
                      {step.num === 2 && (phase === "uploading" || phase === "paused") && (
                        <span className="text-xs font-bold text-primary tabular-nums">
                          {uploadProgress}%
                        </span>
                      )}
                      {step.num === 3 && phase === "processing" && (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {processingProgress}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{step.detail}</p>

                    {/* Active progress bars for Step 2 & Step 3 */}
                    {step.num === 2 && (phase === "uploading" || phase === "paused") && (
                      <div className="w-full h-2 bg-muted rounded-full overflow-hidden mt-2">
                        <div
                          className="h-full bg-primary transition-all duration-300"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    )}
                    {step.num === 3 && (phase === "saving" || phase === "processing") && (
                      <div className="w-full h-2 bg-muted rounded-full overflow-hidden mt-2">
                        <div
                          className="h-full bg-amber-500 transition-all duration-500"
                          style={{ width: `${encodingBarPercent}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Error Banner */}
          {phase === "failed" && errorMessage && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive font-medium">
              {errorMessage}
            </div>
          )}

          {/* Upload Pause/Resume/Retry Controls */}
          {(phase === "uploading" || phase === "paused" || phase === "failed") && (
            <div className="flex flex-wrap gap-2 justify-end pt-2 border-t border-border">
              {(phase === "uploading" || phase === "paused") && (
                <Button size="sm" variant="outline" onClick={togglePauseResume} type="button">
                  {phase === "uploading" ? (
                    <>
                      <PauseCircle className="w-4 h-4 mr-2" /> Pause
                    </>
                  ) : (
                    <>
                      <PlayCircle className="w-4 h-4 mr-2" /> Resume
                    </>
                  )}
                </Button>
              )}
              {phase === "failed" && (
                <Button size="sm" variant="default" onClick={startUpload} type="button">
                  Retry Upload
                </Button>
              )}
            </div>
          )}

          {/* Optional early link once lesson is saved in DB while encoding continues */}
          {phase === "processing" && persistedToDb && renderSavedEarlyLink && (
            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {encodingStage.isPlayable
                  ? "Lesson saved and previewable now while higher resolutions finish."
                  : "Lesson saved. You can stay here to watch encoding progress or view it now."}
              </span>
              {renderSavedEarlyLink()}
            </div>
          )}
        </div>
      )}

      {/* Success Card */}
      {phase === "ready" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h4 className="text-base font-bold text-emerald-900 dark:text-emerald-100">
                Video uploaded &amp; processed successfully!
              </h4>
              <p className="text-sm text-emerald-800/80 dark:text-emerald-200/80 mt-0.5">
                {file?.name ? `"${file.name}" is encoded and ready for streaming.` : "Your video is ready for streaming."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {renderSuccessActions ? (
              renderSuccessActions()
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={resetPicker}>
                Upload Another Video
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Primary Trigger Button */}
      {phase !== "ready" && (
        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button
            type="button"
            disabled={!file || isBusy}
            onClick={startUpload}
            className="cursor-pointer"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {phase === "preparing"
                  ? "Preparing..."
                  : phase === "uploading"
                    ? `Uploading ${uploadProgress}%`
                    : phase === "paused"
                      ? "Paused"
                      : phase === "saving"
                        ? "Saving..."
                        : `${encodingStage.label} ${processingProgress}%`}
              </>
            ) : (
              submitLabel
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
