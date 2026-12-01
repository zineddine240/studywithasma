import { createClient } from '@/utils/supabase/server'
import { Card } from "@/components/ui/card"
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/admin/PageHeader'
import { LessonsTableClient } from './LessonsTableClient'
import { syncProcessingLessonsWithBunny } from '@/lib/bunny-server'
import { getPagination, getTotalPages } from '@/lib/utils/pagination'

const PAGE_SIZE = 10

export default async function RecordedLessonsPage(props: {
  searchParams?: Promise<{
    page?: string
    course?: string
    module?: string
    q?: string
  }>
}) {
  const searchParams = await props.searchParams
  const rawPage = searchParams?.page ? parseInt(searchParams.page, 10) : 1
  const page = Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage
  const courseFilter = searchParams?.course || 'all'
  const moduleFilter = searchParams?.module || 'all'
  const rawQuery = (searchParams?.q || '').trim()
  const safeQuery = rawQuery.replace(/[,()]/g, ' ').trim()

  const { from, to, limit } = getPagination(page, PAGE_SIZE)
  const supabase = await createClient()

  // Fetch filter options (courses & modules) and total unfiltered count first
  const [{ data: courses }, { data: modules }, { count: totalLibraryCount }] =
    await Promise.all([
      supabase
        .from('courses')
        .select('id, title')
        .order('created_at', { ascending: true }),
      supabase
        .from('modules')
        .select('id, name, course_id')
        .order('number', { ascending: true }),
      supabase
        .from('recorded_lessons')
        .select('*', { count: 'exact', head: true }),
    ])

  const courseModules =
    courseFilter !== 'all' && courseFilter !== 'global'
      ? (modules || []).filter((m) => m.course_id === courseFilter)
      : modules || []

  // Build paginated & filtered query
  let query = supabase
    .from('recorded_lessons')
    .select(
      '*, course:courses(id, title), module:modules(id, name, course_id, course:courses(id, title))',
      { count: 'exact' }
    )

  if (safeQuery.length > 0) {
    const pattern = `%${safeQuery}%`
    query = query.or(`title.ilike.${pattern},description.ilike.${pattern}`)
  }

  if (courseFilter === 'global') {
    query = query.is('course_id', null).is('module_id', null)
  } else if (courseFilter !== 'all') {
    if (moduleFilter === 'none') {
      query = query.eq('course_id', courseFilter).is('module_id', null)
    } else if (moduleFilter !== 'all') {
      const validModule = courseModules.some((m) => m.id === moduleFilter)
      if (validModule) {
        query = query.eq('module_id', moduleFilter)
      } else {
        query = query.eq('id', '00000000-0000-0000-0000-000000000000')
      }
    } else {
      const modIds = courseModules.map((m) => m.id)
      if (modIds.length > 0) {
        query = query.or(`course_id.eq.${courseFilter},module_id.in.(${modIds.join(',')})`)
      } else {
        query = query.eq('course_id', courseFilter)
      }
    }
  } else {
    if (moduleFilter === 'none') {
      query = query.is('module_id', null)
    } else if (moduleFilter !== 'all') {
      query = query.eq('module_id', moduleFilter)
    }
  }

  const { data: rawLessons, count: filteredCount } = await query
    .order('created_at', { ascending: false })
    .range(from, to)

  const totalCount = filteredCount ?? 0
  const totalPages = Math.max(1, getTotalPages(totalCount, limit))

  if (page > totalPages && totalCount > 0) {
    const params = new URLSearchParams()
    if (courseFilter !== 'all') params.set('course', courseFilter)
    if (moduleFilter !== 'all') params.set('module', moduleFilter)
    if (rawQuery) params.set('q', rawQuery)
    params.set('page', totalPages.toString())
    redirect(`/admin/lessons?${params.toString()}`)
  }

  const lessons = rawLessons
    ? await syncProcessingLessonsWithBunny(supabase, rawLessons)
    : []

  const hasFilters =
    courseFilter !== 'all' || moduleFilter !== 'all' || rawQuery.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorded Lessons"
        breadcrumbs={[
          { label: "Dashboard", href: "/admin" },
          { label: "Recorded Lessons" }
        ]}
        action={
          <Link href="/admin/lessons/new" className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors">
            Add Lesson
          </Link>
        }
      />

      {!hasFilters && (totalLibraryCount ?? 0) === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center border-dashed border-border bg-card">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <span className="text-xl">▶️</span>
          </div>
          <h3 className="text-lg font-semibold mb-1 text-foreground">No lessons available</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            Add your first recorded lesson to the library so students can watch it anytime.
          </p>
        </Card>
      ) : (
        <LessonsTableClient
          initialData={lessons as any}
          courses={courses || []}
          modules={modules || []}
          currentPage={page}
          totalPages={totalPages}
          totalCount={totalCount}
          pageSize={limit}
          currentCourse={courseFilter}
          currentModule={moduleFilter}
          currentQuery={rawQuery}
        />
      )}
    </div>
  )
}
