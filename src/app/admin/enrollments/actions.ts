"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from "@/utils/env";

function getServiceRoleClient() {
  const key = SUPABASE_SERVICE_ROLE_KEY();
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
      if (payload?.role && payload.role !== "service_role") {
        throw new Error(
          `SUPABASE_SERVICE_ROLE_KEY has role "${payload.role}" instead of "service_role". Update .env.local with your Supabase service_role secret key.`
        );
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
        throw e;
      }
    }
  }
  return createAdminClient(SUPABASE_URL, key);
}

function computeExpiryDate(
  duration: number | "permanent" | "keep" | "custom" | string,
  customDate?: string
): string | null | undefined {
  if (duration === "keep") return undefined;
  if (duration === "permanent") return null;
  if (duration === "custom" && customDate) {
    return new Date(customDate + "T23:59:59Z").toISOString();
  }
  if (typeof duration === "string" && duration.includes("-")) {
    return new Date(duration + "T23:59:59Z").toISOString();
  }
  const months = Number(duration) || 1;
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export async function approveEnrollment(
  requestId: string,
  studentId: string,
  courseId: string,
  targetBand: string,
  durationMonths: number | "permanent" | "custom" | string,
  paymentNotes: string,
  customExpiryDate?: string
) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return { error: "Unauthorized" };
    }

    const expiryDate = computeExpiryDate(durationMonths, customExpiryDate);
    const adminClient = getServiceRoleClient();

    const { data: updatedProfile, error: profileError } = await adminClient
      .from("profiles")
      .update({
        is_enrolled: true,
        enrolled_course_id: courseId,
        target_band: targetBand,
        enrollment_expiry: expiryDate,
      })
      .eq("id", studentId)
      .select("id")
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error("Profile update error:", profileError);
      return { error: profileError?.message || "Failed to update student profile." };
    }

    const requestUpdate: Record<string, unknown> = {
      status: "approved",
      expires_at: expiryDate,
    };
    if (paymentNotes) {
      requestUpdate.additional_message = `[ADMIN PAYMENT NOTE]: ${paymentNotes}`;
    }

    const { data: updatedRequest, error: requestError } = await supabase
      .from("enrollment_requests")
      .update(requestUpdate)
      .eq("id", requestId)
      .select("id")
      .maybeSingle();

    if (requestError || !updatedRequest) {
      console.error("Request update error:", requestError);
      return { error: requestError?.message || "Failed to update request status." };
    }

    revalidatePath("/admin/enrollments");
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to approve enrollment." };
  }
}

export async function rejectEnrollment(requestId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return { error: "Unauthorized" };
    }

    const { data: updatedRequest, error } = await supabase
      .from("enrollment_requests")
      .update({ status: "rejected" })
      .eq("id", requestId)
      .select("id")
      .maybeSingle();

    if (error || !updatedRequest) {
      return { error: error?.message || "Failed to reject enrollment request." };
    }

    revalidatePath("/admin/enrollments");
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to reject enrollment." };
  }
}

export async function updateEnrollmentAction(
  requestId: string,
  studentId: string,
  courseId: string,
  targetBand: string,
  groupName: string,
  durationMonths: number | "permanent" | "keep" | "custom" | string,
  paymentNotes: string,
  customExpiryDate?: string
) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return { error: "Unauthorized" };
    }

    if (!courseId) {
      return { error: "Please select an assigned course." };
    }

    const adminClient = getServiceRoleClient();

    const profileUpdate: Record<string, any> = {
      enrolled_course_id: courseId,
      target_band: targetBand,
      group_name: groupName,
    };

    if (durationMonths !== "keep") {
      profileUpdate.enrollment_expiry = computeExpiryDate(durationMonths, customExpiryDate);
    }

    const { data: updatedProfile, error: profileError } = await adminClient
      .from("profiles")
      .update(profileUpdate)
      .eq("id", studentId)
      .select("id")
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error("Profile update error:", profileError);
      return {
        error: profileError?.message || "Failed to update student profile.",
      };
    }

    const requestUpdate: Record<string, any> = {
      course_id: courseId,
      target_band: targetBand,
    };

    if (durationMonths !== "keep") {
      requestUpdate.expires_at = profileUpdate.enrollment_expiry;
    }

    if (paymentNotes) {
      requestUpdate.additional_message = `[ADMIN PAYMENT NOTE]: ${paymentNotes}`;
    }

    const { data: updatedRequest, error: reqError } = await supabase
      .from("enrollment_requests")
      .update(requestUpdate)
      .eq("id", requestId)
      .select("id, course_id")
      .maybeSingle();

    if (reqError || !updatedRequest) {
      console.error("Request update error:", reqError);
      return {
        error: reqError?.message || "Failed to update enrollment course.",
      };
    }

    revalidatePath("/admin/enrollments");
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to update enrollment." };
  }
}

export async function revokeEnrollmentAction(requestId: string, studentId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return { error: "Unauthorized" };
    }

    const adminClient = getServiceRoleClient();

    const { data: updatedProfile, error: profileError } = await adminClient
      .from("profiles")
      .update({
        is_enrolled: false,
        enrolled_course_id: null,
        enrollment_expiry: null,
      })
      .eq("id", studentId)
      .select("id")
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error("Revoke profile error:", profileError);
      return { error: profileError?.message || "Failed to revoke student access." };
    }

    const { data: updatedRequest, error: reqError } = await supabase
      .from("enrollment_requests")
      .update({ status: "rejected", expires_at: null })
      .eq("id", requestId)
      .select("id")
      .maybeSingle();

    if (reqError || !updatedRequest) {
      console.error("Revoke request error:", reqError);
      return { error: reqError?.message || "Failed to update enrollment request status." };
    }

    revalidatePath("/admin/enrollments");
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to revoke access." };
  }
}

export async function createDirectEnrollmentAction(
  studentId: string,
  courseId: string,
  targetBand: string,
  groupName: string,
  durationMonths: number | "permanent" | "custom" | string,
  paymentNotes: string,
  customExpiryDate?: string
) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Unauthorized" };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" && profile?.role !== "teacher") {
      return { error: "Unauthorized" };
    }

    const adminClient = getServiceRoleClient();
    const expiryDate = computeExpiryDate(durationMonths, customExpiryDate);

    const { data: updatedProfile, error: profileError } = await adminClient
      .from("profiles")
      .update({
        is_enrolled: true,
        enrolled_course_id: courseId,
        target_band: targetBand || "6.5",
        group_name: groupName || "Self-Paced",
        enrollment_expiry: expiryDate,
      })
      .eq("id", studentId)
      .select("id")
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error("Direct enrollment profile error:", profileError);
      return { error: profileError?.message || "Failed to enroll student." };
    }

    const { error: reqError } = await adminClient
      .from("enrollment_requests")
      .insert({
        student_id: studentId,
        course_id: courseId,
        target_band: targetBand || "6.5",
        status: "approved",
        expires_at: expiryDate,
        additional_message: paymentNotes ? `[DIRECT ENROLLMENT NOTE]: ${paymentNotes}` : "Direct admin enrollment",
      });

    if (reqError) {
      console.error("Direct enrollment request insert error:", reqError);
      return { error: reqError.message || "Failed to create enrollment request record." };
    }

    revalidatePath("/admin/enrollments");
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to enroll student." };
  }
}
