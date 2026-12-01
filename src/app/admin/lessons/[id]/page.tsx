import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, BookOpen, Layers, Video, Edit } from "lucide-react";
import { createClient } from "@/utils/supabase/server";
import { PageHeader } from "@/components/admin/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LessonVideoPreview } from "@/components/admin/lessons/LessonVideoPreview";
import { LessonDetailActions } from "@/components/admin/lessons/LessonDetailActions";
import { syncProcessingLessonsWithBunny } from "@/lib/bunny-server";

export default async function RecordedLessonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: rawLesson, error } = await supabase
    .from("recorded_lessons")
    .select(
      `
      *,
      course:courses(id, title),
      module:modules(id, name, course:courses(id, title))
    `
    )
    .eq("id", id)
    .single();

  if (error || !rawLesson) {
    notFound();
  }

  const [lesson] = await syncProcessingLessonsWithBunny(supabase, [rawLesson]);

  const moduleData = Array.isArray(lesson.module) ? lesson.module[0] : lesson.module;
  const directCourse = Array.isArray(lesson.course) ? lesson.course[0] : lesson.course;
  const moduleCourse = moduleData?.course
    ? Array.isArray(moduleData.course)
      ? moduleData.course[0]
      : moduleData.course
    : null;

  const courseTitle = moduleCourse?.title || directCourse?.title || "Global Lesson";
  const moduleName = moduleData?.name || null;

  const isBunny =
    lesson.video_provider === "bunny" &&
    Boolean(lesson.bunny_library_id) &&
    Boolean(lesson.bunny_video_id);
  const hasVideo = isBunny || Boolean(lesson.video_url && lesson.video_url.trim().length > 0);

  const createdDate = new Date(lesson.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/lessons"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Recorded Lessons
        </Link>
      </div>

      <PageHeader
        title={lesson.title}
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Recorded Lessons", href: "/admin/lessons" },
          { label: lesson.title },
        ]}
        action={<LessonDetailActions lessonId={lesson.id} lessonTitle={lesson.title} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Column: Video Preview + Description */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="rounded-xl border border-border bg-card">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-lg font-bold text-foreground">Video Preview</CardTitle>
              {!hasVideo && (
                <Link href={`/admin/lessons/${lesson.id}/edit`}>
                  <Button size="sm" variant="outline">
                    Attach Video
                  </Button>
                </Link>
              )}
            </CardHeader>
            <CardContent>
              <LessonVideoPreview
                title={lesson.title}
                videoProvider={lesson.video_provider}
                bunnyLibraryId={lesson.bunny_library_id}
                bunnyVideoId={lesson.bunny_video_id}
                videoUrl={lesson.video_url}
                videoStatus={lesson.video_status}
              />
            </CardContent>
          </Card>

          <Card className="rounded-xl border border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-foreground">Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {lesson.description || "No description provided for this lesson."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Side Column: Metadata */}
        <div className="space-y-6">
          <Card className="rounded-xl border border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-foreground">Lesson Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <BookOpen className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Course</p>
                  <p className="font-semibold text-foreground">{courseTitle}</p>
                </div>
              </div>

              {moduleName && (
                <div className="flex items-start gap-3">
                  <Layers className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">Module</p>
                    <p className="font-semibold text-foreground">{moduleName}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Video className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Video Source</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="secondary">
                      {!hasVideo ? "No Video" : isBunny ? "Bunny Stream" : "External Video"}
                    </Badge>
                    {hasVideo && lesson.video_status && (
                      <Badge
                        variant={
                          lesson.video_status === "ready"
                            ? "default"
                            : lesson.video_status === "failed"
                              ? "destructive"
                              : "outline"
                        }
                        className="capitalize"
                      >
                        {lesson.video_status}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Created</p>
                  <p className="font-semibold text-foreground">{createdDate}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-border">
                <Link href={`/admin/lessons/${lesson.id}/edit`} className="block">
                  <Button variant="outline" className="w-full cursor-pointer">
                    <Edit className="w-4 h-4 mr-2" />
                    Edit Details or Video
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
