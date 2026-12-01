import { Clock } from "lucide-react";
import { PortalCard } from "../shared/PortalCard";
import { SectionHeader } from "../shared/SectionHeader";
import { StatusBadge } from "../shared/StatusBadge";
import { LessonThumbnail } from "../recorded-lessons/LessonThumbnail";
import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { enrichLessonsWithBunnyMetadata } from "@/lib/bunny-server";
import {
  buildCourseLessonsOrFilter,
  getStudentCourseAccess,
} from "@/lib/portal/recorded-lessons";

export async function RecentLessonsList() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { enrolledCourseId, moduleIds } = await getStudentCourseAccess(
    supabase,
    user.id
  );

  if (!enrolledCourseId) {
    return null;
  }

  const orFilter = buildCourseLessonsOrFilter(enrolledCourseId, moduleIds);

  const { data: recentLessons } = await supabase
    .from("recorded_lessons")
    .select(
      `
      id, title, created_at, course_id,
      video_provider, bunny_library_id, bunny_video_id, video_status,
      module:modules(name)
    `
    )
    .or(orFilter)
    .order("created_at", { ascending: false })
    .limit(3);

  if (!recentLessons || recentLessons.length === 0) {
    return null;
  }

  const enrichedLessons = await enrichLessonsWithBunnyMetadata(recentLessons);

  const progressMap = new Map();
  const { data: progress } = await supabase
    .from("lesson_progress")
    .select("lesson_id, is_completed, progress_percent")
    .eq("student_id", user.id)
    .in(
      "lesson_id",
      enrichedLessons.map((l) => l.id)
    );

  if (progress) {
    progress.forEach((p) => progressMap.set(p.lesson_id, p));
  }

  return (
    <PortalCard>
      <div className="flex items-center justify-between mb-4">
        <SectionHeader
          title="Recently Added Lessons"
          icon={<Clock className="w-5 h-5" />}
        />
        <Link
          href="/student-portal/recorded-lessons"
          className="text-sm font-bold text-primary hover:text-primary/80 transition-colors"
        >
          View all
        </Link>
      </div>

      <div className="space-y-3">
        {enrichedLessons.map((lesson) => {
          const p = progressMap.get(lesson.id);
          let status = "Not Started";
          if (p) {
            if (p.is_completed) status = "Completed";
            else if (p.progress_percent > 0) status = "In Progress";
          }

          const moduleName = lesson.module
            ? Array.isArray(lesson.module)
              ? lesson.module[0]?.name || "General"
              : (lesson.module as any).name || "General"
            : "General";

          return (
            <Link
              key={lesson.id}
              href={`/student-portal/recorded-lessons/${lesson.id}`}
              className="flex items-start gap-4 p-4 rounded-xl border border-border hover:border-primary/50 transition-colors group bg-card"
            >
              <div className="relative w-24 aspect-video bg-muted/50 rounded-lg overflow-hidden shrink-0 flex items-center justify-center">
                <LessonThumbnail
                  src={lesson.thumbnailUrl}
                  alt={lesson.title}
                  iconSizeClassName="w-7 h-7"
                />
              </div>

              <div className="grow min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold text-primary bg-muted/30 px-2 py-0.5 rounded uppercase tracking-wide border border-border truncate">
                    {moduleName}
                  </span>
                  {lesson.resolvedDuration && (
                    <span className="text-xs text-muted-foreground font-semibold">
                      {lesson.resolvedDuration}
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-foreground text-sm mb-2 truncate group-hover:text-primary transition-colors">
                  {lesson.title}
                </h4>
                <StatusBadge status={status as any} />
              </div>
            </Link>
          );
        })}
      </div>
    </PortalCard>
  );
}
