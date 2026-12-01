import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { EditLessonClient, EditableLesson } from "@/components/admin/lessons/EditLessonClient";
import { syncProcessingLessonsWithBunny } from "@/lib/bunny-server";

export default async function EditLessonPage({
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
      module:modules(id, name, course_id)
    `
    )
    .eq("id", id)
    .single();

  if (error || !rawLesson) {
    notFound();
  }

  const [lesson] = await syncProcessingLessonsWithBunny(supabase, [rawLesson]);

  const normalizedModule = Array.isArray(lesson.module)
    ? lesson.module[0] || null
    : lesson.module || null;

  const editableLesson: EditableLesson = {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description,
    video_url: lesson.video_url,
    video_provider: lesson.video_provider,
    bunny_library_id: lesson.bunny_library_id,
    bunny_video_id: lesson.bunny_video_id,
    video_status: lesson.video_status,
    module_id: lesson.module_id,
    course_id: lesson.course_id,
    module: normalizedModule,
  };

  return <EditLessonClient lesson={editableLesson} />;
}
