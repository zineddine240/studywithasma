"use client";

import { useMemo, useState, useTransition, useOptimistic } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { toast } from "sonner";
import { Loader2, Trash2, Edit, Play, Eye } from "lucide-react";
import { deleteLessonAction } from "../actions";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  created_at: string;
  course?: {
    title: string;
  } | null;
  module?: {
    name: string;
    course?: {
      title: string;
    };
  } | null;
};

interface LessonsTableClientProps {
  initialData: LessonRow[];
}

export function LessonsTableClient({ initialData }: LessonsTableClientProps) {
  const [isPending, startTransition] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<LessonRow | null>(null);

  // Optimistic list updates
  const [optimisticLessons, setOptimisticLessons] = useOptimistic(
    initialData,
    (state, idToDelete: string) => state.filter((item) => item.id !== idToDelete)
  );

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
            <div>
              <Link
                href={`/admin/lessons/${row.original.id}`}
                className="font-semibold text-foreground hover:text-primary hover:underline transition-colors"
              >
                {title}
              </Link>
              {description && (
                <div
                  className="text-xs text-muted-foreground mt-0.5 max-w-sm truncate"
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
            <div className="flex items-center gap-2">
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

  return (
    <>
      <DataTable columns={columns} data={optimisticLessons} />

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
    </>
  );
}
