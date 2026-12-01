import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { fetchBunnyVideoStatus } from "@/lib/bunny-server";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ videoId: string }> }
) {
  try {
    // 1. Verify Admin Authorization
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { videoId } = await params;

    // Look up the lesson's library ID if stored, falling back to env default inside fetchBunnyVideoStatus
    const { data: lesson } = await supabase
      .from("recorded_lessons")
      .select("bunny_library_id")
      .eq("bunny_video_id", videoId)
      .maybeSingle();

    const videoStatus = await fetchBunnyVideoStatus(
      lesson?.bunny_library_id,
      videoId
    );

    if (!videoStatus) {
      return NextResponse.json(
        { error: "Failed to fetch video status from Bunny Stream" },
        { status: 502 }
      );
    }

    // Sync encoding status back to recorded_lessons when finished or failed
    if (videoStatus.mappedStatus !== "processing") {
      await supabase
        .from("recorded_lessons")
        .update({ video_status: videoStatus.mappedStatus })
        .eq("bunny_video_id", videoId);
    }

    return NextResponse.json(videoStatus);
  } catch (error: any) {
    console.error("Video Status Error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
