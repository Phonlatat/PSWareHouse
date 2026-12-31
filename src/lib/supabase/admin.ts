import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";
import { createClient as createServerClient } from "./server";
import type { AdminRole } from "@/types/inventory";

export function getSupabaseAdminConfig() {
  const { url, isConfigured } = getSupabaseConfig();
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";

  const isAdminConfigured =
    isConfigured &&
    secretKey.length > 20 &&
    !secretKey.includes("your-secret-key");

  return {
    url,
    secretKey,
    isAdminConfigured,
  };
}

export function createAdminClient() {
  const { url, secretKey, isAdminConfigured } = getSupabaseAdminConfig();
  if (!isAdminConfigured) {
    return null;
  }

  return createSupabaseClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export type OwnerAuthResult =
  | {
      ok: true;
      ownerId: string;
      ownerEmail: string;
      supabase: NonNullable<Awaited<ReturnType<typeof createServerClient>>>;
      adminClient: ReturnType<typeof createAdminClient>;
      isAdminConfigured: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export async function verifyOwnerRequest(): Promise<OwnerAuthResult> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return {
      ok: false,
      status: 503,
      error: "ระบบยังไม่ได้เชื่อมต่อ Supabase",
    };
  }

  const supabase = await createServerClient();
  if (!supabase) {
    return {
      ok: false,
      status: 500,
      error: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      status: 401,
      error: "กรุณาเข้าสู่ระบบก่อนใช้งาน",
    };
  }

  const { data: adminRecord } = await supabase
    .from("admin_users")
    .select("user_id, role, is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminRecord?.is_active || adminRecord.role !== "owner") {
    return {
      ok: false,
      status: 403,
      error: "เฉพาะเจ้าของอู่ (Owner) เท่านั้นที่จัดการบัญชีผู้ใช้ได้",
    };
  }

  const { isAdminConfigured } = getSupabaseAdminConfig();
  const adminClient = createAdminClient();

  return {
    ok: true,
    ownerId: user.id,
    ownerEmail: user.email ?? "",
    supabase,
    adminClient,
    isAdminConfigured,
  };
}

export function isValidAdminRole(role: unknown): role is AdminRole {
  return role === "owner" || role === "admin" || role === "staff";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
