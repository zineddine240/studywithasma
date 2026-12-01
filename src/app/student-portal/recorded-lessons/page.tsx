import { createClient } from "@/utils/supabase/server";
import RecordedLessonsClient from "./RecordedLessonsClient";
import { RecordedLessonData } from "@/components/portal/recorded-lessons/RecordedLessonCard";
import { StatusType } from "@/components/portal/shared/StatusBadge";
import { enrichLessonsWithBunnyMetadata } from "@/lib/bunny-server";
import {
  buildCourseLessonsOrFilter,
  getStudentCourseAccess,
} from "@/lib/portal/recorded-lessons";

export default async function RecordedLessonsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let enrolledCourseId: string | null = null;
  let moduleIds: string[] = [];
  let courseModules: { id: string; name: string; slug: string }[] = [];

  if (user) {
    const access = await getStudentCourseAccess(supabase, user.id);
    enrolledCourseId = access.enrolledCourseId;
    moduleIds = access.moduleIds;
    courseModules = access.modules;
  }

  let rawLessons: any[] = [];
  if (enrolledCourseId) {
    const orFilter = buildCourseLessonsOrFilter(enrolledCourseId, moduleIds);
    const { data: lessonsData } = await supabase
      .from("recorded_lessons")
      .select(
        `
        id,
        title,
        created_at,
        course_id,
        module_id,
        video_provider,
        bunny_library_id,
        bunny_video_id,
        video_status,
        course:courses(title),
        module:modules(name, course:courses(title))
      `
      )
      .or(orFilter)
      .order("created_at", { ascending: false });

    rawLessons = lessonsData || [];
  }

  const enrichedLessons = await enrichLessonsWithBunnyMetadata(rawLessons);

  // Fetch progress for this user
  const progressMap: Record<string, any> = {};
  if (user && enrichedLessons.length > 0) {
    const { data: progressData } = await supabase
      .from("lesson_progress")
      .select("lesson_id, progress_percent, is_completed")
      .eq("student_id", user.id)
      .in(
        "lesson_id",
        enrichedLessons.map((l) => l.id)
      );

    if (progressData) {
      progressData.forEach((p) => {
        progressMap[p.lesson_id] = p;
      });
    }
  }

  // Fetch real module attachments counts
  const lessonModuleIds = Array.from(
    new Set(
      enrichedLessons
        .map((l) => l.module_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const attachmentCountByModule: Record<string, number> = {};
  if (lessonModuleIds.length > 0) {
    const { data: attachments } = await supabase
      .from("module_attachments")
      .select("module_id")
      .in("module_id", lessonModuleIds);

    (attachments || []).forEach((att) => {
      if (att.module_id) {
        attachmentCountByModule[att.module_id] =
          (attachmentCountByModule[att.module_id] || 0) + 1;
      }
    });
  }

  const mappedLessons: RecordedLessonData[] = enrichedLessons.map((l) => {
    const p = progressMap[l.id];
    let status: StatusType = "Not Started";
    if (p) {
      if (p.is_completed) status = "Completed";
      else if (p.progress_percent > 0) status = "In Progress";
    }

    const createdDate = new Date(l.created_at);
    const dateStr = createdDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const moduleName = l.module
      ? Array.isArray(l.module)
        ? l.module[0]?.name || "General"
        : (l.module as any).name || "General"
      : "General";

    return {
      id: l.id,
      title: l.title,
      module: moduleName,
      duration: l.resolvedDuration,
      thumbnailUrl: l.thumbnailUrl,
      publishedDate: dateStr,
      status,
      progress: p ? p.progress_percent : 0,
      resourcesCount: l.module_id ? attachmentCountByModule[l.module_id] || 0 : 0,
    };
  });

  // Build real module filter options from DB modules + any lesson modules present
  const moduleNameSet = new Set<string>(courseModules.map((m) => m.name));
  mappedLessons.forEach((l) => {
    if (l.module) moduleNameSet.add(l.module);
  });
  const availableModules = Array.from(moduleNameSet);

  const continueWatchingLesson =
    mappedLessons.find((l) => l.status === "In Progress") || null;

  return (
    <RecordedLessonsClient
      lessons={mappedLessons}
      continueWatchingLesson={continueWatchingLesson}
      availableModules={availableModules}
    />
  );
}
