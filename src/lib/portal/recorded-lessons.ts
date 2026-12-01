import type { SupabaseClient } from "@supabase/supabase-js";

export interface StudentCourseAccess {
  enrolledCourseId: string | null;
  role: string | null;
  moduleIds: string[];
  modules: { id: string; name: string; slug: string }[];
}

/**
 * Resolves the student's assigned course (`profiles.enrolled_course_id`)
 * and all module IDs belonging to that course.
 */
export async function getStudentCourseAccess(
  supabase: SupabaseClient,
  userId: string
): Promise<StudentCourseAccess> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("enrolled_course_id, role")
    .eq("id", userId)
    .single();

  const enrolledCourseId = profile?.enrolled_course_id ?? null;
  const role = profile?.role ?? null;

  if (!enrolledCourseId) {
    return {
      enrolledCourseId: null,
      role,
      moduleIds: [],
      modules: [],
    };
  }

  const { data: mods } = await supabase
    .from("modules")
    .select("id, name, slug")
    .eq("course_id", enrolledCourseId)
    .order("number", { ascending: true });

  const modules = mods || [];
  return {
    enrolledCourseId,
    role,
    moduleIds: modules.map((m) => m.id),
    modules,
  };
}

/**
 * Builds the PostgREST `.or(...)` filter matching only `recorded_lessons`
 * tied directly to `enrolledCourseId` or to one of its modules.
 */
export function buildCourseLessonsOrFilter(
  enrolledCourseId: string,
  moduleIds: string[]
): string {
  if (moduleIds.length > 0) {
    return `course_id.eq.${enrolledCourseId},module_id.in.(${moduleIds.join(",")})`;
  }
  return `course_id.eq.${enrolledCourseId}`;
}

/**
 * Checks in-memory whether a recorded lesson belongs to the student's assigned course.
 */
export function lessonBelongsToCourse(
  lesson: { course_id?: string | null; module_id?: string | null },
  enrolledCourseId: string | null,
  moduleIds: string[]
): boolean {
  if (!enrolledCourseId) return false;
  if (lesson.course_id === enrolledCourseId) return true;
  if (lesson.module_id && moduleIds.includes(lesson.module_id)) return true;
  return false;
}
