"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Plus, List } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldContent, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createLessonAction } from "../../actions";
import { CourseModuleFields } from "@/components/admin/lessons/CourseModuleFields";
import {
  BunnyVideoUploadPanel,
  BunnyUploadedVideo,
} from "@/components/admin/lessons/BunnyVideoUploadPanel";

const formSchema = z.object({
  title: z.string().min(2, "Title is required").max(100),
  description: z.string().optional(),
  video_url: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  module_id: z.string().optional(),
});

export default function NewLessonPage() {
  const router = useRouter();
  const [selectedCourseId, setSelectedCourseId] = useState<string>("global");
  const [createdLessonId, setCreatedLessonId] = useState<string | null>(null);
  const [uploadKey, setUploadKey] = useState(0);

  const {
    register,
    setValue,
    watch,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { title: "", description: "", video_url: "", module_id: "none" },
  });

  const watchModuleId = watch("module_id") || "none";
  const watchTitle = watch("title");
  const watchDesc = watch("description");
  const watchUrl = watch("video_url");

  const saveLessonToDB = async (bunnyData?: BunnyUploadedVideo) => {
    const formData = new FormData();
    formData.append("title", watchTitle.trim());
    if (watchDesc) formData.append("description", watchDesc);

    if (watchModuleId && watchModuleId !== "none" && selectedCourseId !== "global") {
      formData.append("module_id", watchModuleId);
    }
    if (selectedCourseId && selectedCourseId !== "global") {
      formData.append("course_id", selectedCourseId);
    }

    if (bunnyData) {
      formData.append("video_provider", "bunny");
      formData.append("bunny_library_id", bunnyData.libraryId);
      formData.append("bunny_video_id", bunnyData.videoId);
      formData.append("video_status", bunnyData.status);
    } else {
      if (!watchUrl) throw new Error("Video URL is required for external videos.");
      formData.append("video_provider", "external");
      formData.append("video_url", watchUrl);
      formData.append("video_status", "ready");
    }

    const result = await createLessonAction(formData);
    if (result.error) throw new Error(result.error);
    if (result.id) {
      setCreatedLessonId(result.id);
    }
    return result.id;
  };

  const onExternalSubmit = async () => {
    const valid = await trigger(["title", "video_url"]);
    if (!valid) return;

    if (!watchUrl) {
      toast.error("Please enter a valid video URL.");
      return;
    }

    try {
      const id = await saveLessonToDB();
      toast.success("Lesson published successfully!");
      router.push(id ? `/admin/lessons/${id}` : "/admin/lessons");
    } catch (e: any) {
      toast.error(e.message || "An error occurred");
    }
  };

  const handleResetAll = () => {
    reset({ title: "", description: "", video_url: "", module_id: "none" });
    setSelectedCourseId("global");
    setCreatedLessonId(null);
    setUploadKey((k) => k + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/admin/lessons" className="p-2 hover:bg-muted rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-muted-foreground" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Add Recorded Lesson</h1>
          <p className="text-sm text-muted-foreground">Upload a video or provide an external link.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3">
          <div className="bg-card border border-border rounded-xl p-6 sm:p-8">
            <div className="space-y-6">
              {/* Shared Metadata Fields */}
              <div className="space-y-4 border-b border-border pb-6">
                <Field>
                  <FieldLabel htmlFor="title">Lesson Title</FieldLabel>
                  <FieldContent>
                    <Input
                      id="title"
                      placeholder="e.g., Fundamentals of Writing"
                      disabled={Boolean(createdLessonId)}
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
                  disabled={Boolean(createdLessonId)}
                />

                <Field>
                  <FieldLabel htmlFor="description">Description (Optional)</FieldLabel>
                  <FieldContent>
                    <Textarea
                      id="description"
                      placeholder="Brief overview..."
                      className="min-h-30"
                      disabled={Boolean(createdLessonId)}
                      {...register("description")}
                    />
                  </FieldContent>
                </Field>
              </div>

              {/* Video Source Tabs */}
              <Tabs defaultValue="upload">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="upload">Upload Video (Bunny)</TabsTrigger>
                  <TabsTrigger value="external" disabled={Boolean(createdLessonId)}>
                    External URL
                  </TabsTrigger>
                </TabsList>

                {/* UPLOAD TAB */}
                <TabsContent value="upload" className="space-y-4 pt-4">
                  <BunnyVideoUploadPanel
                    key={uploadKey}
                    videoTitle={watchTitle}
                    onBeforeStart={() => {
                      if (!watchTitle || watchTitle.trim().length < 2) {
                        toast.error("Please enter a lesson title first.");
                        return false;
                      }
                      return true;
                    }}
                    onPersistVideo={async (video) => {
                      await saveLessonToDB(video);
                    }}
                    submitLabel="Start Upload & Save"
                    renderSavedEarlyLink={() =>
                      createdLessonId ? (
                        <Link href={`/admin/lessons/${createdLessonId}`}>
                          <Button type="button" size="sm" variant="outline">
                            <Eye className="w-3.5 h-3.5 mr-1.5" />
                            View Lesson
                          </Button>
                        </Link>
                      ) : null
                    }
                    renderSuccessActions={() => (
                      <>
                        {createdLessonId && (
                          <Link href={`/admin/lessons/${createdLessonId}`}>
                            <Button type="button" size="sm">
                              <Eye className="w-4 h-4 mr-2" />
                              View Lesson
                            </Button>
                          </Link>
                        )}
                        <Link href="/admin/lessons">
                          <Button type="button" size="sm" variant="outline">
                            <List className="w-4 h-4 mr-2" />
                            All Lessons
                          </Button>
                        </Link>
                        <Button type="button" size="sm" variant="ghost" onClick={handleResetAll}>
                          <Plus className="w-4 h-4 mr-2" />
                          Add Another Lesson
                        </Button>
                      </>
                    )}
                  />
                </TabsContent>

                {/* EXTERNAL URL TAB */}
                <TabsContent value="external" className="space-y-4 pt-4">
                  <Field>
                    <FieldLabel htmlFor="video_url">Video URL (YouTube, Vimeo, Drive)</FieldLabel>
                    <FieldContent>
                      <Input
                        id="video_url"
                        type="url"
                        placeholder="https://youtube.com/watch?..."
                        {...register("video_url")}
                      />
                    </FieldContent>
                    <FieldError errors={[errors.video_url]} />
                  </Field>
                  <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button
                      type="button"
                      onClick={onExternalSubmit}
                      disabled={isSubmitting}
                      className="cursor-pointer"
                    >
                      Save External Lesson
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          <Card className="rounded-xl border border-border bg-card h-fit">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-foreground">Lesson Guidelines</CardTitle>
              <CardDescription>Tips for uploading and structuring resources</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <div className="space-y-1">
                <h4 className="font-semibold text-foreground">Direct Upload</h4>
                <p>
                  Using the Bunny Stream uploader protects your videos from theft and provides
                  lightning-fast streaming worldwide.
                </p>
              </div>
              <div className="space-y-1">
                <h4 className="font-semibold text-foreground">Processing Time</h4>
                <p>
                  After uploading reaches 100%, the video enters a processing queue to generate
                  1080p, 720p, and 480p versions. The lesson will be available to students once
                  processing is complete.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
