import { Target, CheckCircle2, FileText, BookMarked } from "lucide-react";
import { PortalCard } from "../shared/PortalCard";
import { SectionHeader } from "../shared/SectionHeader";
import { ProgressBar } from "../shared/ProgressBar";
import { createClient } from "@/utils/supabase/server";
import {
  buildCourseLessonsOrFilter,
  getStudentCourseAccess,
} from "@/lib/portal/recorded-lessons";

export async function ProgressSummaryCard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { enrolledCourseId, moduleIds } = await getStudentCourseAccess(
    supabase,
    user.id
  );

  let totalLessons = 0;
  let lessonsCompleted = 0;

  if (enrolledCourseId) {
    const orFilter = buildCourseLessonsOrFilter(enrolledCourseId, moduleIds);
    const { data: courseLessons } = await supabase
      .from("recorded_lessons")
      .select("id")
      .or(orFilter);

    const courseLessonIds = (courseLessons || []).map((l) => l.id);
    totalLessons = courseLessonIds.length;

    if (courseLessonIds.length > 0) {
      const { data: progress } = await supabase
        .from("lesson_progress")
        .select("is_completed")
        .eq("student_id", user.id)
        .eq("is_completed", true)
        .in("lesson_id", courseLessonIds);

      lessonsCompleted = progress?.length || 0;
    }
  }

  const courseProgress =
    totalLessons > 0 ? Math.round((lessonsCompleted / totalLessons) * 100) : 0;

  return (
    <PortalCard>
      <SectionHeader
        title="Your Progress"
        icon={<Target className="w-5 h-5" />}
      />

      <div className="mt-4 space-y-4">
        <div className="bg-muted/50 p-4 rounded-xl border border-border">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-semibold text-foreground">
              Overall Course
            </span>
            <span className="text-sm font-bold text-primary">
              {courseProgress}%
            </span>
          </div>
          <ProgressBar progress={courseProgress} className="h-2" />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-border">
            <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
              <BookMarked className="w-4 h-4 text-primary" />
              Total Lessons
            </div>
            <span className="text-sm font-bold text-foreground">
              {totalLessons}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-100 dark:bg-emerald-500/10 dark:border-emerald-500/20">
            <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-900 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Completed
            </div>
            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {lessonsCompleted}
            </span>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-border">
            <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
              <FileText className="w-4 h-4 text-primary" />
              Assignments
            </div>
            <span className="text-sm font-bold text-foreground">0</span>
          </div>
        </div>
      </div>
    </PortalCard>
  );
}
