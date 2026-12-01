"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  RefreshCw,
  Trash2,
  Eye,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldContent, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  updateLessonAction,
  deleteLessonAction,
  replaceLessonVideoAction,
  removeLessonVideoAction,
} from "@/app/admin/actions";
import { CourseModuleFields } from "@/components/admin/lessons/CourseModuleFields";
import { LessonVideoPreview } from "@/components/admin/lessons/LessonVideoPreview";
import { BunnyVideoUploadPanel } from "@/components/admin/lessons/BunnyVideoUploadPanel";

const formSchema = z.object({
  title: z.string().min(2, "Title is required").max(100),
  description: z.string().optional(),
  module_id: z.string().optional(),
});

const externalUrlSchema = z.string().url("Must be a valid URL");

export interface EditableLesson {
  id: string;
  title: string;
  description?: string | null;
  video_url: string;
  video_provider?: string | null;
  bunny_library_id?: string | null;
  bunny_video_id?: string | null;
  video_status?: string | null;
  module_id?: string | null;
  course_id?: string | null;
  module?: {
    id: string;
    name: string;
    course_id: string;
  } | null;
}

interface EditLessonClientProps {
  lesson: EditableLesson;
}

export function EditLessonClient({ lesson }: EditLessonClientProps) {
  const router = useRouter();
  const initialCourseId = lesson.module?.course_id || lesson.course_id || "global";

  const [selectedCourseId, setSelectedCourseId] = useState<string>(initialCourseId);
  const [deletingLesson, setDeletingLesson] = useState(false);
  const [deleteLessonOpen, setDeleteLessonOpen] = useState(false);

  // Video state tracked locally so replace/delete reflects immediately
  const [videoState, setVideoState] = useState({
    video_provider: lesson.video_provider || "external",
    bunny_library_id: lesson.bunny_library_id || null,
    bunny_video_id: lesson.bunny_video_id || null,
    video_url: lesson.video_url || "",
    video_status: lesson.video_status || "ready",
  });

  const hasVideo =
    (videoState.video_provider === "bunny" &&
      Boolean(videoState.bunny_library_id) &&
      Boolean(videoState.bunny_video_id)) ||
    Boolean(videoState.video_url && videoState.video_url.trim().length > 0);

  const [isReplacingVideo, setIsReplacingVideo] = useState(!hasVideo);
  const [deleteVideoOpen, setDeleteVideoOpen] = useState(false);
  const [deletingVideo, setDeletingVideo] = useState(false);

  const [externalUrlInput, setExternalUrlInput] = useState("");
  const [externalUrlError, setExternalUrlError] = useState<string | null>(null);
  const [savingExternalUrl, setSavingExternalUrl] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: lesson.title,
      description: lesson.description || "",
      module_id: lesson.module_id || "none",
    },
  });

  const watchModuleId = watch("module_id") || "none";
  const watchTitle = watch("title");

  async function onSubmit(values: z.infer<typeof formSchema>) {
    const formData = new FormData();
    formData.append("title", values.title.trim());
    if (values.description) formData.append("description", values.description);

    if (values.module_id && values.module_id !== "none" && selectedCourseId !== "global") {
      formData.append("module_id", values.module_id);
    } else {
      formData.append("module_id", "");
    }
    if (selectedCourseId && selectedCourseId !== "global") {
      formData.append("course_id", selectedCourseId);
    }

    try {
      const result = await updateLessonAction(lesson.id, formData);
      if (result.error) {
        toast.error(result.error);
      } else if (result.success) {
        toast.success("Lesson details updated!");
        router.push(`/admin/lessons/${lesson.id}`);
      }
    } catch (e: any) {
      toast.error(e.message || "An unexpected error occurred.");
    }
  }

  async function handleSaveExternalVideo() {
    const parsed = externalUrlSchema.safeParse(externalUrlInput.trim());
    if (!parsed.success) {
      setExternalUrlError(parsed.error.issues[0]?.message || "Must be a valid URL");
      return;
    }

    setExternalUrlError(null);
    setSavingExternalUrl(true);
    try {
      const res = await replaceLessonVideoAction(lesson.id, {
        provider: "external",
        videoUrl: parsed.data,
      });
      if (res.error) {
        toast.error(res.error);
      } else {
        setVideoState({
          video_provider: "external",
          bunny_library_id: null,
          bunny_video_id: null,
          video_url: parsed.data,
          video_status: "ready",
        });
        setExternalUrlInput("");
        setIsReplacingVideo(false);
        toast.success("Lesson video updated!");
        router.refresh();
      }
    } catch {
      toast.error("Failed to update lesson video.");
    } finally {
      setSavingExternalUrl(false);
    }
  }

  async function handleDeleteVideo() {
    setDeletingVideo(true);
    try {
      const res = await removeLessonVideoAction(lesson.id);
      if (res.error) {
        toast.error(res.error);
      } else {
        setVideoState({
          video_provider: "external",
          bunny_library_id: null,
          bunny_video_id: null,
          video_url: "",
          video_status: "none",
        });
        setDeleteVideoOpen(false);
        setIsReplacingVideo(true);
        setUploadKey((k) => k + 1);
        toast.success("Video removed from lesson.");
        router.refresh();
      }
    } catch {
      toast.error("Failed to delete video.");
    } finally {
      setDeletingVideo(false);
    }
  }

  async function handleDeleteLesson() {
    setDeletingLesson(true);
    try {
      const res = await deleteLessonAction(lesson.id);
      if (res.error) {
        toast.error(res.error);
        setDeletingLesson(false);
      } else {
        toast.success("Lesson deleted successfully");
        router.push("/admin/lessons");
      }
    } catch {
      toast.error("Failed to delete lesson");
      setDeletingLesson(false);
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href={`/admin/lessons/${lesson.id}`}
            className="p-2 hover:bg-muted rounded-full transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Edit Recorded Lesson</h1>
            <p className="text-sm text-muted-foreground">
              Modify lesson details, preview, replace, or delete the video.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/admin/lessons/${lesson.id}`}>
            <Button type="button" variant="outline" size="sm" className="cursor-pointer">
              <Eye className="w-4 h-4 mr-2" />
              View Details
            </Button>
          </Link>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setDeleteLessonOpen(true)}
            className="cursor-pointer"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete Lesson
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left Column: Metadata Form + Video Management */}
        <div className="lg:col-span-3 space-y-6">
          {/* Lesson Metadata Card */}
          <div className="bg-card border border-border rounded-xl p-6 sm:p-8">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
              <Field>
                <FieldLabel htmlFor="title">Lesson Title</FieldLabel>
                <FieldContent>
                  <Input
                    id="title"
                    placeholder="e.g., Fundamentals of Writing"
                    {...register("title")}
                  />
                </FieldContent>
                <FieldError errors={[errors.title]} />
              </Field>

              <CourseModuleFields
                selectedCourseId={selectedCourseId}
                selectedModuleId={watchModuleId}
                onCourseChange={setSelectedCourseId}
                onModuleChange={(val) =>
                  setValue("module_id", val, { shouldValidate: true })
                }
                moduleError={errors.module_id}
              />

              <Field>
                <FieldLabel htmlFor="description">Description (Optional)</FieldLabel>
                <FieldContent>
                  <Textarea
                    id="description"
                    placeholder="Brief overview of the lesson..."
                    className="min-h-30"
                    {...register("description")}
                  />
                </FieldContent>
                <FieldError errors={[errors.description]} />
              </Field>

              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Link href={`/admin/lessons/${lesson.id}`}>
                  <Button type="button" variant="outline" className="cursor-pointer">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" disabled={isSubmitting} className="cursor-pointer">
                  {isSubmitting ? "Saving…" : "Save Details"}
                </Button>
              </div>
            </form>
          </div>

          {/* Video Preview / Replace / Delete Card */}
          <Card className="rounded-xl border border-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-bold text-foreground">Lesson Video</CardTitle>
                <CardDescription>
                  {hasVideo && !isReplacingVideo
                    ? "Preview the current video or replace/delete it."
                    : "Upload a new video to Bunny Stream or attach an external URL."}
                </CardDescription>
              </div>
              {hasVideo && isReplacingVideo && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setIsReplacingVideo(false);
                    setExternalUrlError(null);
                  }}
                >
                  <X className="w-4 h-4 mr-1.5" />
                  Cancel Replace
                </Button>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {hasVideo && !isReplacingVideo ? (
                <>
                  <LessonVideoPreview
                    title={watchTitle || lesson.title}
                    videoProvider={videoState.video_provider}
                    bunnyLibraryId={videoState.bunny_library_id}
                    bunnyVideoId={videoState.bunny_video_id}
                    videoUrl={videoState.video_url}
                    videoStatus={videoState.video_status}
                  />

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setUploadKey((k) => k + 1);
                        setIsReplacingVideo(true);
                      }}
                      className="cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Replace Video
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteVideoOpen(true)}
                      className="cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete Video
                    </Button>
                  </div>
                </>
              ) : (
                <Tabs defaultValue="upload">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="upload">Upload Video (Bunny)</TabsTrigger>
                    <TabsTrigger value="external">External URL</TabsTrigger>
                  </TabsList>

                  <TabsContent value="upload" className="pt-4">
                    <BunnyVideoUploadPanel
                      key={uploadKey}
                      videoTitle={watchTitle || lesson.title}
                      onPersistVideo={async (video) => {
                        const res = await replaceLessonVideoAction(lesson.id, {
                          provider: "bunny",
                          libraryId: video.libraryId,
                          videoId: video.videoId,
                          status: video.status,
                        });
                        if (res.error) throw new Error(res.error);

                        setVideoState({
                          video_provider: "bunny",
                          bunny_library_id: video.libraryId,
                          bunny_video_id: video.videoId,
                          video_url: `https://iframe.mediadelivery.net/embed/${video.libraryId}/${video.videoId}`,
                          video_status: video.status,
                        });
                        router.refresh();
                      }}
                      onEncodingComplete={(video) => {
                        setVideoState((prev) => ({
                          ...prev,
                          bunny_library_id: video.libraryId,
                          bunny_video_id: video.videoId,
                          video_status: "ready",
                        }));
                        router.refresh();
                      }}
                      submitLabel={hasVideo ? "Upload & Replace Video" : "Upload & Attach Video"}
                      renderSavedEarlyLink={() => (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setIsReplacingVideo(false)}
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Show Preview
                        </Button>
                      )}
                      renderSuccessActions={() => (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setIsReplacingVideo(false)}
                        >
                          <Eye className="w-4 h-4 mr-2" />
                          View Video Preview
                        </Button>
                      )}
                    />
                  </TabsContent>

                  <TabsContent value="external" className="space-y-4 pt-4">
                    <Field>
                      <FieldLabel htmlFor="replace_video_url">
                        Video URL (YouTube, Vimeo, Drive)
                      </FieldLabel>
                      <FieldContent>
                        <Input
                          id="replace_video_url"
                          type="url"
                          placeholder="https://youtube.com/watch?..."
                          value={externalUrlInput}
                          onChange={(e) => {
                            setExternalUrlInput(e.target.value);
                            if (externalUrlError) setExternalUrlError(null);
                          }}
                        />
                      </FieldContent>
                      {externalUrlError && (
                        <p className="text-xs text-destructive mt-1">{externalUrlError}</p>
                      )}
                    </Field>
                    <div className="flex justify-end gap-2 pt-3 border-t border-border">
                      <Button
                        type="button"
                        onClick={handleSaveExternalVideo}
                        disabled={savingExternalUrl || !externalUrlInput.trim()}
                        className="cursor-pointer"
                      >
                        {savingExternalUrl ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : null}
                        {hasVideo ? "Replace with URL" : "Attach Video URL"}
                      </Button>
                    </div>
                  </TabsContent>
                </Tabs>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Information Card */}
        <div className="lg:col-span-2">
          <Card className="rounded-xl border border-border bg-card h-fit lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-foreground">Lesson Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                Any changes made here update immediately in the student portal under the assigned
                course and module.
              </p>
              <div className="space-y-1">
                <h4 className="font-semibold text-foreground">Replacing or Deleting Video</h4>
                <p>
                  Replacing or deleting a Bunny Stream video automatically cleans up the previous
                  video file from your Bunny library.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirm Delete Video Dialog */}
      <Dialog open={deleteVideoOpen} onOpenChange={setDeleteVideoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Lesson Video</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove the video from this lesson?
              {videoState.video_provider === "bunny"
                ? " The video will also be permanently deleted from Bunny Stream."
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteVideoOpen(false)}
              disabled={deletingVideo}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteVideo}
              disabled={deletingVideo}
            >
              {deletingVideo ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Delete Video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Lesson Dialog */}
      <Dialog open={deleteLessonOpen} onOpenChange={setDeleteLessonOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Recorded Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{lesson.title}&rdquo;? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteLessonOpen(false)}
              disabled={deletingLesson}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteLesson}
              disabled={deletingLesson}
            >
              {deletingLesson ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Delete Lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
