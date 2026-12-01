import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  Download,
} from "lucide-react";
import { SectionHeader } from "@/components/portal/shared/SectionHeader";
import { StatusBadge } from "@/components/portal/shared/StatusBadge";
import { PortalCard } from "@/components/portal/shared/PortalCard";
import { VideoPlayer } from "@/components/portal/recorded-lessons/VideoPlayer";
import { BunnyVideoPlayer } from "@/components/portal/shared/BunnyVideoPlayer";
import { createClient } from "@/utils/supabase/server";
import { MarkCompletedButton } from "@/components/portal/recorded-lessons/MarkCompletedButton";
import { fetchBunnyVideoStatus } from "@/lib/bunny-server";
import { formatVideoDuration } from "@/lib/utils/bunny";
import {
  buildCourseLessonsOrFilter,
  getStudentCourseAccess,
  lessonBelongsToCourse,
} from "@/lib/portal/recorded-lessons";

export default async function RecordedLessonDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: lesson, error } = await supabase
    .from("recorded_lessons")
    .select(
      `
      *,
      module:modules(name)
    `
    )
    .eq("id", id)
    .single();

  if (error || !lesson) {
    notFound();
  }

  // Enforce Assigned Course access for students
  let enrolledCourseId: string | null = null;
  let moduleIds: string[] = [];
  if (user) {
    const access = await getStudentCourseAccess(supabase, user.id);
    enrolledCourseId = access.enrolledCourseId;
    moduleIds = access.moduleIds;

    const isAdminOrTeacher = access.role === "admin" || access.role === "teacher";
    if (!isAdminOrTeacher && !lessonBelongsToCourse(lesson, enrolledCourseId, moduleIds)) {
      notFound();
    }
  } else {
    notFound();
  }

  // Fetch adjacent lessons scoped strictly to the student's assigned course
  let prevLesson: { id: string; title: string } | null = null;
  let nextLesson: { id: string; title: string } | null = null;
  if (enrolledCourseId) {
    const orFilter = buildCourseLessonsOrFilter(enrolledCourseId, moduleIds);
    const { data: allLessons } = await supabase
      .from("recorded_lessons")
      .select("id, title")
      .or(orFilter)
      .order("created_at", { ascending: true });

    if (allLessons) {
      const currentIndex = allLessons.findIndex((l) => l.id === id);
      if (currentIndex > 0) prevLesson = allLessons[currentIndex - 1];
      if (currentIndex >= 0 && currentIndex < allLessons.length - 1) {
        nextLesson = allLessons[currentIndex + 1];
      }
    }
  }

  // Check real progress
  let isCompleted = false;
  let status = "Not Started";
  const { data: progress } = await supabase
    .from("lesson_progress")
    .select("is_completed, progress_percent")
    .eq("student_id", user.id)
    .eq("lesson_id", id)
    .single();

  if (progress) {
    if (progress.is_completed) {
      isCompleted = true;
      status = "Completed";
    } else if (progress.progress_percent > 0) {
      status = "In Progress";
    }
  }

  // Resolve real duration from Bunny Stream API if Bunny video
  let durationText: string | null = null;
  if (lesson.video_provider === "bunny" && lesson.bunny_video_id) {
    const bunnyInfo = await fetchBunnyVideoStatus(
      lesson.bunny_library_id,
      lesson.bunny_video_id
    );
    durationText = bunnyInfo ? formatVideoDuration(bunnyInfo.duration) : null;
  }

  // Fetch real module attachments if lesson belongs to a module
  let resources: { id: string; title: string; file_url: string }[] = [];
  if (lesson.module_id) {
    const { data: attachments } = await supabase
      .from("module_attachments")
      .select("id, title, file_url")
      .eq("module_id", lesson.module_id)
      .order("created_at", { ascending: false });
    resources = attachments || [];
  }

  const createdDate = new Date(lesson.created_at);
  const dateStr = createdDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const moduleName = lesson.module
    ? Array.isArray(lesson.module)
      ? lesson.module[0]?.name || "General"
      : (lesson.module as any).name || "General"
    : "General";

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      {/* ── Back Navigation ── */}
      <Link
        href="/student-portal/recorded-lessons"
        className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Recorded Lessons
      </Link>

      {/* ── Video Player Area ── */}
      <div className="w-full rounded-2xl overflow-hidden shadow-sm border border-border bg-card">
        {lesson.video_provider === "bunny" && lesson.bunny_library_id && lesson.bunny_video_id ? (
          <BunnyVideoPlayer
            libraryId={lesson.bunny_library_id}
            videoId={lesson.bunny_video_id}
            title={lesson.title}
          />
        ) : (
          <VideoPlayer videoUrl={lesson.video_url} />
        )}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-6 lg:gap-8 pt-4">
        {/* ── Main Content ── */}
        <div className="space-y-8">
          {/* Lesson Header Info */}
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className="text-xs font-bold text-primary bg-muted/30 px-2.5 py-1 rounded-md border border-border uppercase tracking-wide">
                {moduleName}
              </span>
              <StatusBadge status={status as any} />
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-4">
              {lesson.title}
            </h1>

            <div className="flex flex-wrap items-center gap-6 text-sm font-semibold text-muted-foreground pb-6 border-b border-border">
              {durationText && (
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-primary" />
                  {durationText}
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-primary" />
                Published: {dateStr}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-foreground mb-2">
                Lesson Description
              </h2>
              <p className="text-muted-foreground leading-relaxed">
                {lesson.description || "No description provided."}
              </p>
            </div>
          </div>

          {/* Lesson Navigation */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-border">
            {prevLesson ? (
              <Link
                href={`/student-portal/recorded-lessons/${prevLesson.id}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-card text-card-foreground px-5 py-2.5 rounded-xl text-sm font-bold border border-border hover:bg-muted transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-muted-foreground" />
                <div className="text-left">
                  <span className="block text-[10px] text-muted-foreground uppercase tracking-wider">
                    Previous
                  </span>
                  <span className="block truncate max-w-37.5">
                    {prevLesson.title}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="w-full sm:w-auto"></div>
            )}

            {nextLesson ? (
              <Link
                href={`/student-portal/recorded-lessons/${nextLesson.id}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-card text-card-foreground px-5 py-2.5 rounded-xl text-sm font-bold border border-border hover:bg-muted transition-colors text-right"
              >
                <div className="text-right">
                  <span className="block text-[10px] text-muted-foreground uppercase tracking-wider">
                    Next Lesson
                  </span>
                  <span className="block truncate max-w-37.5">
                    {nextLesson.title}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </Link>
            ) : (
              <div className="w-full sm:w-auto"></div>
            )}
          </div>
        </div>

        {/* ── Side Column ── */}
        <div className="space-y-6">
          <MarkCompletedButton lessonId={id} isCompleted={isCompleted} />

          {/* Real Module Resources */}
          {resources.length > 0 && (
            <PortalCard>
              <SectionHeader
                title="Resources"
                icon={<FileText className="w-5 h-5" />}
              />
              <div className="mt-4 space-y-3">
                {resources.map((res) => (
                  <a
                    key={res.id}
                    href={res.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-3 rounded-xl border border-border hover:border-primary/50 transition-colors group bg-card"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="bg-primary/10 p-1.5 rounded-lg shrink-0">
                        <FileText className="w-4 h-4 text-primary" />
                      </div>
                      <span className="text-sm font-semibold text-foreground truncate">
                        {res.title}
                      </span>
                    </div>
                    <Download className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
                  </a>
                ))}
              </div>
            </PortalCard>
          )}
        </div>
      </div>
    </div>
  );
}
