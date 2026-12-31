import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getEffectivePermissions } from "@/lib/permissions";
import type { AdminRole } from "@/types/inventory";

interface LineAlertBody {
  targetId?: string;
  message?: string;
}

export async function POST(request: NextRequest) {
  try {
    const { isConfigured } = getSupabaseConfig();
    if (!isConfigured) {
      return NextResponse.json(
        { ok: false, error: "ระบบยังไม่ได้เชื่อมต่อ Supabase" },
        { status: 503 }
      );
    }

    const supabase = await createClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้" },
        { status: 500 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" },
        { status: 401 }
      );
    }

    const [{ data: adminRecord }, { data: settingRow }] = await Promise.all([
      supabase
        .from("admin_users")
        .select("role, is_active")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("shop_settings")
        .select("role_permissions")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (!adminRecord?.is_active) {
      return NextResponse.json(
        { ok: false, error: "บัญชีนี้ไม่มีสิทธิ์ใช้งานฟังก์ชันนี้" },
        { status: 403 }
      );
    }

    const perms = getEffectivePermissions(
      adminRecord.role as AdminRole,
      settingRow?.role_permissions
    );
    if (!perms.manage_settings && !perms.view_reorder) {
      return NextResponse.json(
        { ok: false, error: "ตำแหน่งของคุณไม่มีสิทธิ์ส่งแจ้งเตือน LINE" },
        { status: 403 }
      );
    }

    const body = (await request.json()) as LineAlertBody;
    const message = (body.message ?? "").trim();
    if (!message || message.length > 4900) {
      return NextResponse.json(
        { ok: false, error: "ข้อความไม่ถูกต้องหรือยาวเกินกำหนด" },
        { status: 400 }
      );
    }

    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() ?? "";
    const targetId =
      (body.targetId ?? "").trim() ||
      (process.env.LINE_DEFAULT_TARGET_ID?.trim() ?? "");

    if (!token || !targetId) {
      return NextResponse.json(
        {
          ok: false,
          configured: false,
          error:
            "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ใน .env.local / Vercel หรือยังไม่ได้ระบุ LINE Target ID",
        },
        { status: 400 }
      );
    }

    const lineRes = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: targetId,
        messages: [
          {
            type: "text",
            text: message,
          },
        ],
      }),
    });

    if (!lineRes.ok) {
      console.error("[LINE Push Error]", lineRes.status);
      return NextResponse.json(
        {
          ok: false,
          configured: true,
          error: `LINE Messaging API ส่งไม่สำเร็จ (รหัสสถานะ ${lineRes.status}) กรุณาตรวจสอบ Token และ Target ID`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      message: "ส่งแจ้งเตือนเข้า LINE เรียบร้อยแล้ว",
    });
  } catch (err) {
    console.error("[LINE Route Exception]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างส่งแจ้งเตือน LINE" },
      { status: 500 }
    );
  }
}
