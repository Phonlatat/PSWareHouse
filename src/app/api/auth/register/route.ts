import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MIN_PASSWORD_LENGTH,
  resolveLoginIdentifier,
} from "@/lib/auth-identifier";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

interface RegisterBody {
  full_name?: string;
  identifier?: string;
  email?: string;
  password?: string;
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`register:${ip}`, 5, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "มีการส่งคำขอสมัครสมาชิกถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    const { isConfigured } = getSupabaseConfig();
    if (!isConfigured) {
      return NextResponse.json(
        { ok: false, error: "ระบบยังไม่ได้เชื่อมต่อ Supabase" },
        { status: 503 }
      );
    }

    const body = (await request.json()) as RegisterBody;
    const fullName = (body.full_name ?? "").trim();
    const rawIdentifier = body.identifier ?? body.email ?? "";
    const password = body.password ?? "";

    if (!fullName || fullName.length > 100) {
      return NextResponse.json(
        { ok: false, error: "กรุณากรอกชื่อ-นามสกุลหรือชื่อเล่นของคุณ" },
        { status: 400 }
      );
    }

    const resolved = resolveLoginIdentifier(rawIdentifier);
    if (!resolved.ok) {
      return NextResponse.json(
        { ok: false, error: resolved.error },
        { status: 400 }
      );
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
      return NextResponse.json(
        {
          ok: false,
          error: `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`,
        },
        { status: 400 }
      );
    }

    const email = resolved.authEmail;
    const adminClient = createAdminClient();

    // หากมี SUPABASE_SECRET_KEY จะสร้างบัญชีพร้อมยืนยันทันที และตั้งสถานะรออนุมัติ (is_active = false)
    if (adminClient) {
      const { data: created, error: createErr } =
        await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            login_id: resolved.displayIdentifier,
          },
        });

      if (createErr || !created.user) {
        const msg = (createErr?.message ?? "").toLowerCase();
        if (
          msg.includes("already") ||
          msg.includes("registered") ||
          msg.includes("exists")
        ) {
          return NextResponse.json(
            {
              ok: false,
              error:
                "ไอดี (ID) หรืออีเมลนี้ถูกลงทะเบียนไว้แล้ว หากเพิ่งสมัครกรุณารอเจ้าของอู่อนุมัติสิทธิ์",
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: createErr?.message || "สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่",
          },
          { status: 400 }
        );
      }

      // บังคับ role = 'staff' และ is_active = false เสมอ เพื่อรอเจ้าของอู่อนุมัติ
      const { error: upsertErr } = await adminClient
        .from("admin_users")
        .upsert(
          {
            user_id: created.user.id,
            email,
            full_name: fullName,
            role: "staff",
            is_active: false,
          },
          { onConflict: "user_id" }
        );

      if (upsertErr) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return NextResponse.json(
          { ok: false, error: "ไม่สามารถส่งคำขอสมัครสมาชิกได้ กรุณาลองใหม่" },
          { status: 500 }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          message: resolved.isInternalId
            ? `ส่งคำขอสมัครเรียบร้อยแล้ว (ID: ${resolved.displayIdentifier}) กรุณาแจ้งเจ้าของอู่ให้กดอนุมัติก่อนเข้าสู่ระบบ`
            : "ส่งคำขอสมัครสมาชิกเรียบร้อยแล้ว กรุณาแจ้งเจ้าของอู่ให้กดอนุมัติก่อนเข้าสู่ระบบ",
        },
        { status: 201 }
      );
    }

    // Fallback กรณีไม่มี SUPABASE_SECRET_KEY (อาศัย SQL trigger handle_new_auth_user บันทึกเป็น is_active = false)
    const supabase = await createServerClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "ไม่สามารถเชื่อมต่อ Supabase ได้" },
        { status: 500 }
      );
    }

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          login_id: resolved.displayIdentifier,
        },
      },
    });

    if (signUpErr || !data.user) {
      return NextResponse.json(
        {
          ok: false,
          error: signUpErr?.message || "สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่",
        },
        { status: 400 }
      );
    }

    // ออกจาก session ทันทีหาก Supabase auto-login (เพราะยังต้องรอ owner อนุมัติ)
    await supabase.auth.signOut();

    return NextResponse.json(
      {
        ok: true,
        message:
          "ส่งคำขอสมัครสมาชิกเรียบร้อยแล้ว กรุณาแจ้งเจ้าของอู่ให้กดอนุมัติในหน้า 'ตั้งค่าระบบ / ผู้ใช้' ก่อนเข้าสู่ระบบ",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Auth Register Error]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างสมัครสมาชิก" },
      { status: 500 }
    );
  }
}
