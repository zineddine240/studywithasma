"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Edit, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteLessonAction } from "@/app/admin/actions";

interface LessonDetailActionsProps {
  lessonId: string;
  lessonTitle: string;
}

export function LessonDetailActions({
  lessonId,
  lessonTitle,
}: LessonDetailActionsProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await deleteLessonAction(lessonId);
      if (res.error) {
        toast.error(res.error);
        setDeleting(false);
      } else {
        toast.success("Lesson deleted successfully");
        router.push("/admin/lessons");
      }
    } catch {
      toast.error("Failed to delete lesson");
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href={`/admin/lessons/${lessonId}/edit`}>
          <Button variant="outline" size="sm" className="cursor-pointer">
            <Edit className="w-4 h-4 mr-2" />
            Edit Lesson
          </Button>
        </Link>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() => setConfirmOpen(true)}
          className="cursor-pointer"
        >
          <Trash2 className="w-4 h-4 mr-2" />
          Delete
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Recorded Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{lessonTitle}&rdquo;? If this lesson uses a
              Bunny Stream video, it will also be removed from Bunny Stream. This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Delete Lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
