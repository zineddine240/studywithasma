import type { SupabaseClient } from "@supabase/supabase-js";
import { BUNNY_STREAM_API_KEY, BUNNY_STREAM_LIBRARY_ID } from "@/utils/env";
import { formatVideoDuration } from "@/lib/utils/bunny";

export type MappedVideoStatus = "processing" | "ready" | "failed";

export interface BunnyVideoStatusResult {
  status: number;
  encodeProgress: number;
  duration: number;
  availableResolutions: string | null;
  mappedStatus: MappedVideoStatus;
  thumbnailUrl: string | null;
  thumbnailCount: number;
}

/**
 * Maps Bunny Stream numeric status + encodeProgress to our app's video_status.
 * Bunny status codes: 0=Created, 1=Uploaded, 2=Processing, 3=Transcoding, 4=Finished, 5=Error, 6=UploadFailed
 */
export function mapBunnyStatusToVideoStatus(videoData: {
  status?: number;
  encodeProgress?: number;
  availableResolutions?: string | null;
}): MappedVideoStatus {
  const s = videoData.status;
  const progress = videoData.encodeProgress ?? 0;

  if (s === 5 || s === 6) {
    return "failed";
  }

  if (s === 4 || progress >= 100) {
    return "ready";
  }

  return "processing";
}

/**
 * Fetches current video metadata and encoding status from Bunny Stream.
 */
export async function fetchBunnyVideoStatus(
  libraryId: string | null | undefined,
  videoId: string
): Promise<BunnyVideoStatusResult | null> {
  try {
    const resolvedLibraryId = libraryId || BUNNY_STREAM_LIBRARY_ID();
    const apiKey = BUNNY_STREAM_API_KEY();

    const res = await fetch(
      `https://video.bunnycdn.com/library/${resolvedLibraryId}/videos/${videoId}`,
      {
        method: "GET",
        headers: {
          AccessKey: apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return null;
    }

    const videoData = await res.json();
    const mappedStatus = mapBunnyStatusToVideoStatus(videoData);
    const thumbnailCount = typeof videoData.thumbnailCount === "number" ? videoData.thumbnailCount : 0;
    const rawThumbUrl = typeof videoData.thumbnailUrl === "string" && videoData.thumbnailUrl.trim()
      ? videoData.thumbnailUrl.trim()
      : null;

    return {
      status: videoData.status,
      encodeProgress: videoData.encodeProgress ?? 0,
      duration: videoData.length ?? 0,
      availableResolutions: videoData.availableResolutions ?? null,
      mappedStatus,
      thumbnailCount,
      thumbnailUrl:
        rawThumbUrl && (thumbnailCount > 0 || mappedStatus === "ready" || videoData.status === 3)
          ? rawThumbUrl
          : null,
    };
  } catch (err) {
    console.error("Failed to fetch Bunny video status:", err);
    return null;
  }
}

/**
 * Syncs any "processing" Bunny lessons against Bunny Stream and updates Supabase if resolved.
 */
export async function syncProcessingLessonsWithBunny<
  T extends {
    id: string;
    video_provider?: string | null;
    bunny_library_id?: string | null;
    bunny_video_id?: string | null;
    video_status?: string | null;
  },
>(supabase: SupabaseClient, lessons: T[]): Promise<T[]> {
  const toSync = lessons.filter(
    (l) =>
      l.video_provider === "bunny" &&
      l.video_status === "processing" &&
      Boolean(l.bunny_video_id)
  );

  if (toSync.length === 0) return lessons;

  const updates = await Promise.all(
    toSync.map(async (lesson) => {
      const info = await fetchBunnyVideoStatus(
        lesson.bunny_library_id,
        lesson.bunny_video_id!
      );
      if (!info || info.mappedStatus === "processing") return null;

      await supabase
        .from("recorded_lessons")
        .update({ video_status: info.mappedStatus })
        .eq("id", lesson.id);

      return { id: lesson.id, video_status: info.mappedStatus };
    })
  );

  const updateMap = new Map(
    updates
      .filter((u): u is { id: string; video_status: "ready" | "failed" } => u !== null)
      .map((u) => [u.id, u.video_status])
  );

  if (updateMap.size === 0) return lessons;

  return lessons.map((lesson) => {
    const nextStatus = updateMap.get(lesson.id);
    return nextStatus ? { ...lesson, video_status: nextStatus } : lesson;
  });
}

export async function enrichLessonsWithBunnyMetadata<
  T extends {
    duration?: string | null;
    video_provider?: string | null;
    bunny_library_id?: string | null;
    bunny_video_id?: string | null;
    video_status?: string | null;
  },
>(lessons: T[]): Promise<(T & { resolvedDuration: string | null; thumbnailUrl: string | null })[]> {
  return Promise.all(
    lessons.map(async (lesson) => {
      if (lesson.video_provider === "bunny" && lesson.bunny_video_id) {
        const info = await fetchBunnyVideoStatus(
          lesson.bunny_library_id,
          lesson.bunny_video_id
        );
        const formatted = info ? formatVideoDuration(info.duration) : null;
        return {
          ...lesson,
          resolvedDuration: formatted || lesson.duration || null,
          thumbnailUrl: info?.thumbnailUrl || null,
        };
      }

      return {
        ...lesson,
        resolvedDuration: lesson.duration || null,
        thumbnailUrl: null,
      };
    })
  );
}

/**
 * Deletes a video object from Bunny Stream.
 * Returns true if deleted or already absent (404), false on unexpected error.
 */
export async function deleteBunnyVideo(
  libraryId: string | null | undefined,
  videoId: string | null | undefined
): Promise<boolean> {
  if (!videoId) return true;

  try {
    const resolvedLibraryId = libraryId || BUNNY_STREAM_LIBRARY_ID();
    const apiKey = BUNNY_STREAM_API_KEY();

    const res = await fetch(
      `https://video.bunnycdn.com/library/${resolvedLibraryId}/videos/${videoId}`,
      {
        method: "DELETE",
        headers: {
          AccessKey: apiKey,
          Accept: "application/json",
        },
      }
    );

    // 404 means already deleted on Bunny; treat as cleaned up
    if (res.ok || res.status === 404) {
      return true;
    }

    const errText = await res.text();
    console.error("Failed to delete Bunny video:", res.status, errText);
    return false;
  } catch (err) {
    console.error("Error deleting Bunny video:", err);
    return false;
  }
}
