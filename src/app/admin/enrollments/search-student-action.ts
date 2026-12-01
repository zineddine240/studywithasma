"use server";

import { createClient } from "@/utils/supabase/server";

export async function searchStudentsAction(query: string) {
  const safeQuery = (query || "").replace(/[,()]/g, " ").trim();
  if (!safeQuery || safeQuery.length < 2) return [];

  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.role !== "teacher") {
    return [];
  }

  const pattern = `%${safeQuery}%`;

  // Search by full_name, email, phone, country, or group_name
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, country, is_enrolled, enrolled_course_id, target_band, group_name")
    .eq("role", "student")
    .or(
      [
        `full_name.ilike.${pattern}`,
        `email.ilike.${pattern}`,
        `phone.ilike.${pattern}`,
        `country.ilike.${pattern}`,
        `group_name.ilike.${pattern}`,
      ].join(",")
    )
    .limit(10);

  return data || [];
}
