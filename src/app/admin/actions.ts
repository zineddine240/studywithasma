'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { deleteBunnyVideo } from '@/lib/bunny-server'

async function verifyAdminOrTeacher() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    throw new Error('Unauthorized')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin' && profile?.role !== 'teacher') {
    throw new Error('Forbidden')
  }

  return { supabase, user }
}

export async function createAnnouncementAction(formData: FormData) {
  try {
    const { supabase, user } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const content = formData.get('content') as string

    if (!title || !content) {
      return { error: 'Title and content are required' }
    }

    const { error } = await supabase.from('announcements').insert({
      title,
      content,
      created_by: user.id
    })

    if (error) throw error

    revalidatePath('/admin/announcements')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to create announcement' }
  }
}

export async function deleteAnnouncementAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase
      .from('announcements')
      .delete()
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/announcements')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete announcement' }
  }
}

export async function createLiveClassAction(formData: FormData) {
  try {
    const { supabase, user } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const description = formData.get('description') as string
    const meeting_link = formData.get('meeting_link') as string
    const scheduled_at = formData.get('scheduled_at') as string
    const module_id = formData.get('module_id') as string || null
    const course_id_form = formData.get('course_id') as string || null
    const recording_url = formData.get('recording_url') as string || null
    const cohort_id = formData.get('cohort_id') as string || null

    if (!title || !meeting_link || !scheduled_at) {
      return { error: 'Title, Meeting link, and date are required' }
    }

    const final_module_id = module_id;
    const final_course_id = module_id ? null : course_id_form;

    const { error } = await supabase.from('live_classes').insert({
      title,
      description,
      meeting_link,
      scheduled_at,
      module_id: final_module_id,
      course_id: final_course_id,
      recording_url,
      cohort_id: cohort_id || null,
      created_by: user.id
    })

    if (error) throw error

    revalidatePath('/admin/live-classes')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to create live class' }
  }
}

export async function updateLiveClassAction(id: string, formData: FormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const description = formData.get('description') as string
    const meeting_link = formData.get('meeting_link') as string
    const scheduled_at = formData.get('scheduled_at') as string
    const module_id = formData.get('module_id') as string || null
    const course_id_form = formData.get('course_id') as string || null
    const recording_url = formData.get('recording_url') as string || null
    const cohort_id = formData.get('cohort_id') as string || null

    if (!title || !meeting_link || !scheduled_at) {
      return { error: 'Title, Meeting link, and date are required' }
    }

    const final_module_id = module_id;
    const final_course_id = module_id ? null : course_id_form;

    const { error } = await supabase
      .from('live_classes')
      .update({
        title,
        description,
        meeting_link,
        scheduled_at,
        module_id: final_module_id,
        course_id: final_course_id,
        recording_url,
        cohort_id: cohort_id || null,
      })
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/live-classes')
    revalidatePath('/student-portal/live-classes')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update live class' }
  }
}

export async function deleteLiveClassAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase
      .from('live_classes')
      .delete()
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/live-classes')
    revalidatePath('/student-portal/live-classes')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete live class' }
  }
}

export async function createLessonAction(formData: FormData) {
  try {
    const { supabase, user } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const description = formData.get('description') as string
    const video_url = formData.get('video_url') as string
    const module_id = formData.get('module_id') as string || null
    const course_id_form = formData.get('course_id') as string || null
    
    // Bunny fields
    const video_provider = formData.get('video_provider') as string || 'external'
    const bunny_library_id = formData.get('bunny_library_id') as string || null
    const bunny_video_id = formData.get('bunny_video_id') as string || null
    const video_status = formData.get('video_status') as string || 'ready'

    if (!title || (!video_url && !bunny_video_id)) {
      return { error: 'Title and Video are required' }
    }

    const final_module_id = module_id;
    const final_course_id = module_id ? null : course_id_form;

    // We build a payload. If the database schema isn't fully updated yet,
    // this will attempt to insert the new fields. Ensure Supabase schema has these columns.
    const payload: any = {
      title,
      description,
      module_id: final_module_id,
      course_id: final_course_id,
      created_by: user.id
    };

    if (video_provider === 'bunny') {
      // For bunny provider
      payload.video_provider = video_provider;
      payload.bunny_library_id = bunny_library_id;
      payload.bunny_video_id = bunny_video_id;
      payload.video_status = video_status;
      // We also save a fallback video_url if needed by legacy parts of the app
      payload.video_url = `https://iframe.mediadelivery.net/embed/${bunny_library_id}/${bunny_video_id}`;
    } else {
      payload.video_provider = 'external';
      payload.video_url = video_url;
      payload.video_status = 'ready';
    }

    const { data: inserted, error } = await supabase
      .from('recorded_lessons')
      .insert(payload)
      .select('id')
      .single()

    if (error) throw error

    revalidatePath('/admin/lessons')
    revalidatePath('/student-portal/recorded-lessons')
    return { success: true, id: inserted.id }
  } catch (error: any) {
    return { error: error.message || 'Failed to publish lesson' }
  }
}

function revalidateLessonPaths(id: string) {
  revalidatePath('/admin/lessons')
  revalidatePath(`/admin/lessons/${id}`)
  revalidatePath(`/admin/lessons/${id}/edit`)
  revalidatePath('/student-portal/recorded-lessons')
  revalidatePath(`/student-portal/recorded-lessons/${id}`)
}

export async function updateLessonAction(id: string, formData: FormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const title = formData.get('title') as string
    const description = formData.get('description') as string
    const module_id = (formData.get('module_id') as string) || null
    const course_id_form = (formData.get('course_id') as string) || null

    if (!title) {
      return { error: 'Title is required' }
    }

    const final_module_id = module_id
    const final_course_id = module_id ? null : course_id_form

    const updatePayload: Record<string, unknown> = {
      title,
      description: description || null,
      module_id: final_module_id,
      course_id: final_course_id,
    }

    const { error } = await supabase
      .from('recorded_lessons')
      .update(updatePayload)
      .eq('id', id)

    if (error) throw error

    revalidateLessonPaths(id)
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update lesson' }
  }
}

export type ReplaceLessonVideoInput =
  | {
      provider: 'bunny'
      libraryId: string
      videoId: string
      status?: string
    }
  | {
      provider: 'external'
      videoUrl: string
    }

export async function replaceLessonVideoAction(
  id: string,
  input: ReplaceLessonVideoInput
) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { data: existing } = await supabase
      .from('recorded_lessons')
      .select('video_provider, bunny_library_id, bunny_video_id')
      .eq('id', id)
      .single()

    if (
      existing?.video_provider === 'bunny' &&
      existing.bunny_video_id &&
      (input.provider !== 'bunny' || existing.bunny_video_id !== input.videoId)
    ) {
      await deleteBunnyVideo(existing.bunny_library_id, existing.bunny_video_id)
    }

    const payload =
      input.provider === 'bunny'
        ? {
            video_provider: 'bunny',
            bunny_library_id: input.libraryId,
            bunny_video_id: input.videoId,
            video_status: input.status || 'processing',
            video_url: `https://iframe.mediadelivery.net/embed/${input.libraryId}/${input.videoId}`,
          }
        : {
            video_provider: 'external',
            bunny_library_id: null,
            bunny_video_id: null,
            video_status: 'ready',
            video_url: input.videoUrl,
          }

    const { error } = await supabase
      .from('recorded_lessons')
      .update(payload)
      .eq('id', id)

    if (error) throw error

    revalidateLessonPaths(id)
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to replace lesson video' }
  }
}

export async function removeLessonVideoAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { data: existing } = await supabase
      .from('recorded_lessons')
      .select('video_provider, bunny_library_id, bunny_video_id')
      .eq('id', id)
      .single()

    if (existing?.video_provider === 'bunny' && existing.bunny_video_id) {
      await deleteBunnyVideo(existing.bunny_library_id, existing.bunny_video_id)
    }

    const { error } = await supabase
      .from('recorded_lessons')
      .update({
        video_url: '',
        video_provider: 'external',
        bunny_library_id: null,
        bunny_video_id: null,
        video_status: 'none',
      })
      .eq('id', id)

    if (error) throw error

    revalidateLessonPaths(id)
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete video from lesson' }
  }
}

export async function deleteLessonAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { data: existing } = await supabase
      .from('recorded_lessons')
      .select('video_provider, bunny_library_id, bunny_video_id')
      .eq('id', id)
      .single()

    if (existing?.video_provider === 'bunny' && existing.bunny_video_id) {
      await deleteBunnyVideo(existing.bunny_library_id, existing.bunny_video_id)
    }

    const { error } = await supabase
      .from('recorded_lessons')
      .delete()
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/lessons')
    revalidatePath('/student-portal/recorded-lessons')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete lesson' }
  }
}

// ─── Attachment Actions ──────────────────────────────────────────────────────

export async function createAttachmentAction(formData: FormData) {
  try {
    const { supabase, user } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const file_url = formData.get('file_url') as string
    const module_id = formData.get('module_id') as string

    if (!title || !file_url || !module_id) {
      return { error: 'Title, File URL, and Module are required' }
    }

    const { error } = await supabase.from('module_attachments').insert({
      title,
      file_url,
      module_id,
      created_by: user.id
    })

    if (error) throw error

    revalidatePath('/admin/attachments')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to assign attachment' }
  }
}

export async function updateAttachmentAction(id: string, formData: FormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()
    
    const title = formData.get('title') as string
    const file_url = formData.get('file_url') as string | null
    const module_id = formData.get('module_id') as string

    if (!title || !module_id) {
      return { error: 'Title and Module are required' }
    }

    const payload: any = {
      title,
      module_id
    }

    if (file_url) {
      payload.file_url = file_url
    }

    const { error } = await supabase
      .from('module_attachments')
      .update(payload)
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/attachments')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update attachment' }
  }
}

export async function deleteAttachmentAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase
      .from('module_attachments')
      .delete()
      .eq('id', id)

    if (error) throw error

    revalidatePath('/admin/attachments')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete attachment' }
  }
}

export async function updateProfileAction(formData: FormData) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      throw new Error('Unauthorized')
    }

    const full_name = formData.get('full_name') as string
    const bio = formData.get('bio') as string

    if (!full_name) {
      return { error: 'Full name is required' }
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name,
        bio,
      })
      .eq('id', user.id)

    if (error) throw error

    revalidatePath('/admin')
    revalidatePath('/admin/profile')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update profile' }
  }
}

// ─── Course Actions ─────────────────────────────────────────────────────────

export interface CourseFormData {
  title: string
  slug: string
  badge: string
  short_description: string
  who_is_it_for: string
  what_students_receive: string[]
  learning_format: string[]
}

export async function createCourseAction(data: CourseFormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    if (!data.title || !data.slug) {
      return { error: 'Title and slug are required' }
    }

    const { data: course, error } = await supabase.from('courses').insert({
      title: data.title,
      slug: data.slug,
      badge: data.badge,
      short_description: data.short_description,
      who_is_it_for: data.who_is_it_for,
      what_students_receive: data.what_students_receive,
      learning_format: data.learning_format,
    }).select('id').single()

    if (error) throw error

    revalidatePath('/admin/courses')
    revalidatePath('/courses')
    return { success: true, id: course.id }
  } catch (error: any) {
    return { error: error.message || 'Failed to create course' }
  }
}

export async function updateCourseAction(id: string, data: CourseFormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('courses').update({
      title: data.title,
      slug: data.slug,
      badge: data.badge,
      short_description: data.short_description,
      who_is_it_for: data.who_is_it_for,
      what_students_receive: data.what_students_receive,
      learning_format: data.learning_format,
    }).eq('id', id)

    if (error) throw error

    revalidatePath('/admin/courses')
    revalidatePath(`/admin/courses/${id}`)
    revalidatePath('/courses')
    revalidatePath(`/courses/${data.slug}`)
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update course' }
  }
}

export async function deleteCourseAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('courses').delete().eq('id', id)

    if (error) throw error

    revalidatePath('/admin/courses')
    revalidatePath('/courses')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete course' }
  }
}

// ─── Module Actions ──────────────────────────────────────────────────────────

export interface ModuleFormData {
  course_id: string
  number: number
  name: string
  description: string
  slug: string
}

export async function createModuleAction(data: ModuleFormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    if (!data.name || !data.course_id) {
      return { error: 'Name and course are required' }
    }

    const { error } = await supabase.from('modules').insert({
      course_id: data.course_id,
      number: data.number,
      name: data.name,
      description: data.description,
      slug: data.slug,
    })

    if (error) throw error

    revalidatePath(`/admin/courses/${data.course_id}`)
    revalidatePath('/courses')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to create module' }
  }
}

export async function updateModuleAction(id: string, data: Partial<ModuleFormData>) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('modules').update({
      name: data.name,
      description: data.description,
      slug: data.slug,
      number: data.number,
    }).eq('id', id)

    if (error) throw error

    revalidatePath(`/admin/courses/${data.course_id}`)
    revalidatePath('/courses')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update module' }
  }
}

export async function deleteModuleAction(id: string, courseId: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('modules').delete().eq('id', id)

    if (error) throw error

    revalidatePath(`/admin/courses/${courseId}`)
    revalidatePath('/courses')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete module' }
  }
}

// ─── Testimonial Actions ──────────────────────────────────────────────────────

export interface TestimonialFormData {
  name: string;
  band?: string | null;
  role?: string | null;
  text: string;
  is_published?: boolean;
}

export async function addTestimonialAction(data: TestimonialFormData) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    if (!data.name || !data.text) {
      return { error: 'Name and text are required' }
    }

    const { error } = await supabase.from('testimonials').insert({
      name: data.name,
      band: data.band || null,
      role: data.role || null,
      text: data.text,
      is_published: data.is_published ?? false,
    })

    if (error) throw error

    revalidatePath('/admin/testimonials')
    revalidatePath('/')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to add testimonial' }
  }
}

export async function updateTestimonialAction(id: string, data: Partial<TestimonialFormData>) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('testimonials').update(data).eq('id', id)

    if (error) throw error

    revalidatePath('/admin/testimonials')
    revalidatePath('/')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update testimonial' }
  }
}

export async function deleteTestimonialAction(id: string) {
  try {
    const { supabase } = await verifyAdminOrTeacher()

    const { error } = await supabase.from('testimonials').delete().eq('id', id)

    if (error) throw error

    revalidatePath('/admin/testimonials')
    revalidatePath('/')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to delete testimonial' }
  }
}
