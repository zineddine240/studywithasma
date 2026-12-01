import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from "@/utils/env";
import { mapBunnyStatusToVideoStatus } from "@/lib/bunny-server";

export const runtime = "nodejs";

interface BunnyWebhookPayload {
  VideoGuid: string;
  VideoLibraryId: number;
  Status: number; // 3 = Transcoding, 4 = Finished, 5 = Failed, 6 = UploadFailed
}

export async function POST(req: Request) {
  try {
    const bodyText = await req.text();
    const payload = JSON.parse(bodyText) as BunnyWebhookPayload;

    if (!payload?.VideoGuid || typeof payload.Status !== "number") {
      return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
    }

    const statusStr = mapBunnyStatusToVideoStatus({ status: payload.Status });

    const supabaseAdmin = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY()
    );

    await supabaseAdmin
      .from("recorded_lessons")
      .update({ video_status: statusStr })
      .eq("bunny_video_id", payload.VideoGuid);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Bunny Webhook Error:", error);
    return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  }
}
