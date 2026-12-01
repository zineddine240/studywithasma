"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { VideoOff, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { BunnyVideoPlayer } from "@/components/portal/shared/BunnyVideoPlayer";
import { VideoPlayer } from "@/components/portal/recorded-lessons/VideoPlayer";
import { Badge } from "@/components/ui/badge";
import { getBunnyEncodingStage } from "@/lib/utils/bunny";

interface LessonVideoPreviewProps {
  title: string;
  videoProvider?: string | null;
  bunnyLibraryId?: string | null;
  bunnyVideoId?: string | null;
  videoUrl?: string | null;
  videoStatus?: string | null;
}

export function LessonVideoPreview({
  title,
  videoProvider,
  bunnyLibraryId,
  bunnyVideoId,
  videoUrl,
  videoStatus: initialStatus,
}: LessonVideoPreviewProps) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus || "ready");
  const [bunnyStatus, setBunnyStatus] = useState<number | null>(null);
  const [encodeProgress, setEncodeProgress] = useState<number | null>(null);
  const [availableResolutions, setAvailableResolutions] = useState<string | null>(null);
  const [statusUnavailable, setStatusUnavailable] = useState(false);

  const isBunny = videoProvider === "bunny" && Boolean(bunnyLibraryId) && Boolean(bunnyVideoId);
  const hasExternal = !isBunny && Boolean(videoUrl && videoUrl.trim().length > 0);
  const hasVideo = isBunny || hasExternal;

  useEffect(() => {
    setStatus(initialStatus || "ready");
    setBunnyStatus(null);
    setEncodeProgress(null);
    setAvailableResolutions(null);
    setStatusUnavailable(false);
  }, [initialStatus, bunnyVideoId, videoUrl]);

  useEffect(() => {
    if (!isBunny || !bunnyVideoId || status !== "processing") return;

    let cancelled = false;
    let consecutiveErrors = 0;

    const poll = async () => {
      try {
        const res = await fetch(`/api/admin/bunny/videos/${bunnyVideoId}/status`);
        if (cancelled) return;

        if (!res.ok) {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 2) {
            setStatusUnavailable(true);
            clearInterval(timer);
          }
          return;
        }

        consecutiveErrors = 0;
        setStatusUnavailable(false);
        const data = await res.json();

        setBunnyStatus(typeof data.status === "number" ? data.status : null);
        setEncodeProgress(typeof data.encodeProgress === "number" ? data.encodeProgress : 0);
        setAvailableResolutions(data.availableResolutions || null);

        if (
          data.mappedStatus === "ready" ||
          data.status === 4 ||
          (typeof data.encodeProgress === "number" && data.encodeProgress >= 100)
        ) {
          setStatus("ready");
          clearInterval(timer);
          router.refresh();
        } else if (data.mappedStatus === "failed" || data.status === 5 || data.status === 6) {
          setStatus("failed");
          clearInterval(timer);
          router.refresh();
        }
      } catch (err) {
        console.error("Failed to poll Bunny video status:", err);
        consecutiveErrors += 1;
        if (consecutiveErrors >= 2) {
          setStatusUnavailable(true);
          clearInterval(timer);
        }
      }
    };

    const timer = setInterval(poll, 3000);
    poll();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isBunny, bunnyVideoId, status, router]);

  if (!hasVideo) {
    return (
      <div className="w-full aspect-video rounded-xl border-2 border-dashed border-border bg-muted/30 flex flex-col items-center justify-center text-center p-6">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
          <VideoOff className="w-6 h-6 text-muted-foreground" />
        </div>
        <p className="text-sm font-semibold text-foreground">No video attached</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          Upload a video with Bunny Stream or attach an external video link.
        </p>
      </div>
    );
  }

  const stage = getBunnyEncodingStage({
    bunnyStatus,
    encodeProgress,
    availableResolutions,
  });

  const progressBarValue =
    typeof encodeProgress === "number"
      ? encodeProgress
      : bunnyStatus === 1
        ? 10
        : bunnyStatus === 2
          ? 20
          : 5;

  return (
    <div className="space-y-3">
      {isBunny && status === "processing" && !statusUnavailable && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-3.5 space-y-2.5 text-amber-900 dark:text-amber-100">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{stage.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {typeof encodeProgress === "number" && (
                <span className="text-xs font-bold tabular-nums">{encodeProgress}%</span>
              )}
              <Badge variant="secondary">{stage.label}</Badge>
            </div>
          </div>

          <div className="w-full h-1.5 bg-amber-200/70 dark:bg-amber-900/60 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-500"
              style={{ width: `${Math.max(4, progressBarValue)}%` }}
            />
          </div>
        </div>
      )}

      {isBunny && status === "failed" && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{stage.message}</span>
        </div>
      )}

      {isBunny && bunnyLibraryId && bunnyVideoId ? (
        <BunnyVideoPlayer
          libraryId={bunnyLibraryId}
          videoId={bunnyVideoId}
          title={title}
        />
      ) : (
        <VideoPlayer videoUrl={videoUrl || ""} />
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-medium">
            {isBunny ? "Bunny Stream" : "External Video"}
          </Badge>
          {isBunny && status === "ready" && (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ready for students
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
