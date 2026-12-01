"use client";

import { useEffect, useMemo, useState, useTransition, useOptimistic } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { toast } from "sonner";
import { Loader2, Trash2, Edit, Play, Eye, Search, X } from "lucide-react";
import { deleteLessonAction } from "../actions";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type LessonRow = {
  id: string;
  title: string;
  description?: string;
  video_url: string;
  video_provider?: string | null;
  bunny_library_id?: string | null;
  bunny_video_id?: string | null;
  video_status?: string | null;
  course_id?: string | null;
  module_id?: string | null;
  created_at: string;
  course?: {
    id?: string;
    title: string;
  } | null;
  module?: {
    id?: string;
    name: string;
    course_id?: string;
    course?: {
      id?: string;
      title: string;
    };
  } | null;
};

export interface CourseFilterOption {
  id: string;
  title: string;
}

export interface ModuleFilterOption {
  id: string;
  name: string;
  course_id: string;
}

interface LessonsTableClientProps {
  initialData: LessonRow[];
  courses: CourseFilterOption[];
  modules: ModuleFilterOption[];
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  currentCourse: string;
  currentModule: string;
  currentQuery: string;
}

export function LessonsTableClient({
  initialData,
  courses,
  modules,
  currentPage,
  totalPages,
  totalCount,
  pageSize,
  currentCourse,
  currentModule,
  currentQuery,
}: LessonsTableClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [isPending, startTransition] = useTransition();
  const [isNavPending, startNavTransition] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<LessonRow | null>(null);
  const [searchInput, setSearchInput] = useState(currentQuery);

  // Optimistic list updates
  const [optimisticLessons, setOptimisticLessons] = useOptimistic(
    initialData,
    (state, idToDelete: string) => state.filter((item) => item.id !== idToDelete)
  );

  useEffect(() => {
    setSearchInput(currentQuery);
  }, [currentQuery]);

  // Debounced server-side search synced to `?q=`
  useEffect(() => {
    const trimmedInput = searchInput.trim();
    const trimmedCurrent = currentQuery.trim();
    if (trimmedInput === trimmedCurrent) return;

    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (trimmedInput) {
        params.set("q", trimmedInput);
      } else {
        params.delete("q");
      }
      params.set("page", "1");
      startNavTransition(() => {
        router.replace(`${pathname}?${params.toString()}`);
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput, currentQuery, pathname, router, searchParams]);

  const updateUrlParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, val]) => {
      if (!val || val === "all") {
        params.delete(key);
      } else {
        params.set(key, val);
      }
    });
    params.set("page", "1");
    startNavTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const courseTitleMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c.title])),
    [courses]
  );

  const availableModules = useMemo(() => {
    if (currentCourse === "all") return modules;
    if (currentCourse === "global") return [];
    return modules.filter((m) => m.course_id === currentCourse);
  }, [modules, currentCourse]);

  const hasActiveFilters =
    currentQuery.trim().length > 0 ||
    currentCourse !== "all" ||
    currentModule !== "all";

  const resetFilters = () => {
    setSearchInput("");
    startNavTransition(() => {
      router.push(pathname);
    });
  };

  const confirmDelete = () => {
    if (!confirmTarget) return;
    const id = confirmTarget.id;
    setDeletingId(id);
    setConfirmTarget(null);
    startTransition(async () => {
      setOptimisticLessons(id);
      try {
        const res = await deleteLessonAction(id);
        if (res.error) {
          toast.error(res.error);
        } else {
          toast.success("Lesson deleted successfully");
          router.refresh();
        }
      } catch {
        toast.error("Failed to delete lesson. Try again.");
      } finally {
        setDeletingId(null);
      }
    });
  };

  const columns = useMemo<ColumnDef<LessonRow>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Lesson Title",
        cell: ({ row }) => {
          const title = row.getValue("title") as string;
          const description = row.original.description;
          return (
            <div className="max-w-md min-w-0">
              <Link
                href={`/admin/lessons/${row.original.id}`}
                className="font-semibold text-foreground hover:text-primary hover:underline transition-colors block truncate"
                title={title}
              >
                {title}
              </Link>
              {description && (
                <div
                  className="text-xs text-muted-foreground mt-0.5 truncate"
                  title={description}
                >
                  {description}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "module",
        header: "Course & Module",
        cell: ({ row }) => {
          const mod = row.original.module;
          const directCourse = row.original.course;
          if (mod) {
            return (
              <div>
                <div className="text-sm font-medium text-foreground">{mod.name}</div>
                <div className="text-xs text-muted-foreground">{mod.course?.title}</div>
              </div>
            );
          }
          if (directCourse) {
            return (
              <div>
                <div className="text-sm font-medium text-foreground">{directCourse.title}</div>
                <div className="text-xs text-muted-foreground">Course-level</div>
              </div>
            );
          }
          return <span className="text-xs text-muted-foreground italic">Global / Unlinked</span>;
        },
      },
      {
        accessorKey: "video_url",
        header: "Video",
        cell: ({ row }) => {
          const lesson = row.original;
          const isBunny =
            lesson.video_provider === "bunny" &&
            Boolean(lesson.bunny_library_id) &&
            Boolean(lesson.bunny_video_id);
          const hasVideo = isBunny || Boolean(lesson.video_url && lesson.video_url.trim().length > 0);

          if (!hasVideo) {
            return (
              <Badge variant="outline" className="text-xs text-muted-foreground font-normal">
                No Video
              </Badge>
            );
          }

          return (
            <div className="flex items-center gap-2 whitespace-nowrap">
              <Link
                href={`/admin/lessons/${lesson.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline transition-all focus:outline-hidden"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Preview Video
              </Link>
              {isBunny && lesson.video_status === "processing" && (
                <Badge variant="secondary" className="text-[10px]">
                  Processing
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const lesson = row.original;
          const isDeleting = isPending && deletingId === lesson.id;
          return (
            <div className="flex items-center gap-1.5 justify-end">
              <Link
                href={`/admin/lessons/${lesson.id}`}
                className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors outline-none"
                title="View Lesson"
              >
                <Eye className="w-4 h-4" />
              </Link>
              <Link
                href={`/admin/lessons/${lesson.id}/edit`}
                className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors outline-none"
                title="Edit Lesson"
              >
                <Edit className="w-4 h-4" />
              </Link>
              <button
                disabled={isPending}
                onClick={() => setConfirmTarget(lesson)}
                className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors outline-none cursor-pointer disabled:opacity-50"
                title="Delete Lesson"
              >
                {isDeleting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-destructive" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </button>
            </div>
          );
        },
      },
    ],
    [isPending, deletingId]
  );

  const getModuleOptionLabel = (mod: ModuleFilterOption) => {
    if (currentCourse === "all") {
      const courseTitle = courseTitleMap.get(mod.course_id);
      return courseTitle ? `${mod.name} — ${courseTitle}` : mod.name;
    }
    return mod.name;
  };

  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(currentPage * pageSize, totalCount);

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card border border-border rounded-xl p-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            {isNavPending ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search lessons..."
              aria-label="Search recorded lessons"
              className="pl-9 pr-8 h-9 text-sm"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  updateUrlParams({ q: null });
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Course Filter */}
          <div className="w-full sm:w-52">
            <Select
              value={currentCourse}
              onValueChange={(val) => {
                updateUrlParams({
                  course: val || "all",
                  module: "all",
                });
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="All Courses">
                  {(val: string) => {
                    if (!val || val === "all") return "All Courses";
                    if (val === "global") return "Global / Unlinked";
                    return courseTitleMap.get(val) || "All Courses";
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Courses</SelectItem>
                <SelectItem value="global">Global / Unlinked</SelectItem>
                {courses.map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Module Filter */}
          <div className="w-full sm:w-60">
            <Select
              value={currentModule}
              onValueChange={(val) => updateUrlParams({ module: val || "all" })}
              disabled={currentCourse === "global"}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="All Modules">
                  {(val: string) => {
                    if (!val || val === "all") return "All Modules";
                    if (val === "none") return "Course-level (No Module)";
                    const mod = modules.find((m) => m.id === val);
                    return mod ? getModuleOptionLabel(mod) : "All Modules";
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Modules</SelectItem>
                <SelectItem value="none">Course-level (No Module)</SelectItem>
                {availableModules.map((mod) => (
                  <SelectItem key={mod.id} value={mod.id}>
                    {getModuleOptionLabel(mod)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-9 px-3 text-xs text-muted-foreground hover:text-foreground cursor-pointer self-start sm:self-auto"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              Reset
            </Button>
          )}
        </div>

        <div className="text-xs font-medium text-muted-foreground whitespace-nowrap px-1">
          {totalCount === 0
            ? "0 lessons"
            : `Showing ${rangeStart}–${rangeEnd} of ${totalCount} ${totalCount === 1 ? "lesson" : "lessons"}`}
        </div>
      </div>

      <DataTable columns={columns} data={optimisticLessons} />

      <AdminPagination currentPage={currentPage} totalPages={totalPages} />

      <Dialog open={Boolean(confirmTarget)} onOpenChange={(open) => !open && setConfirmTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Recorded Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{confirmTarget?.title}&rdquo;? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDelete}>
              Delete Lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
