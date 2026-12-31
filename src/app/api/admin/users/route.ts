import { NextResponse, type NextRequest } from "next/server";
import { isValidAdminRole, verifyOwnerRequest } from "@/lib/supabase/admin";
import {
  MIN_PASSWORD_LENGTH,
  resolveLoginIdentifier,
} from "@/lib/auth-identifier";
import type { AdminRole } from "@/types/inventory";

interface CreateUserBody {
  identifier?: string;
  email?: string;
  password?: string;
  full_name?: string;
  role?: AdminRole;
}

export async function GET() {
  const auth = await verifyOwnerRequest();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  const { data, error } = await auth.supabase
    .from("admin_users")
    .select("user_id, email, full_name, role, is_active, created_at")
    .order("is_active", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { ok: false, error: "ไม่สามารถโหลดรายชื่อผู้ใช้งานได้" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    isAdminConfigured: auth.isAdminConfigured,
    users: data ?? [],
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyOwnerRequest();
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    if (!auth.adminClient) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY ใน .env.local (หรือ Vercel) สำหรับสร้างบัญชีจากหน้าเว็บ",
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as CreateUserBody;
    const rawIdentifier = body.identifier ?? body.email ?? "";
    const password = body.password ?? "";
    const fullName = (body.full_name ?? "").trim();
    const role: AdminRole = isValidAdminRole(body.role) ? body.role : "staff";

    if (!fullName || fullName.length > 100) {
      return NextResponse.json(
        { ok: false, error: "กรุณากรอกชื่อ-นามสกุลหรือชื่อเล่นผู้ใช้งาน" },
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

    const { data: created, error: createErr } =
      await auth.adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          login_id: resolved.displayIdentifier,
        },
      });

    if (createErr || !created.user) {
      const msg = createErr?.message ?? "";
      if (
        msg.toLowerCase().includes("already") ||
        msg.toLowerCase().includes("registered") ||
        msg.toLowerCase().includes("exists")
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "ไอดี (ID) หรืออีเมลนี้มีบัญชีอยู่ในระบบแล้ว กรุณาตรวจสอบในรายชื่อผู้ใช้ด้านล่าง",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: createErr?.message || "สร้างบัญชีผู้ใช้งานไม่สำเร็จ",
        },
        { status: 400 }
      );
    }

    const { data: staffRow, error: upsertErr } = await auth.adminClient
      .from("admin_users")
      .upsert(
        {
          user_id: created.user.id,
          email,
          full_name: fullName,
          role,
          is_active: true,
        },
        { onConflict: "user_id" }
      )
      .select("user_id, email, full_name, role, is_active, created_at")
      .single();

    if (upsertErr) {
      // ลบ auth user กลับเพื่อไม่ให้เหลือบัญชีค้าง
      await auth.adminClient.auth.admin.deleteUser(created.user.id);
      return NextResponse.json(
        {
          ok: false,
          error: `บันทึกสิทธิ์ผู้ใช้งานไม่สำเร็จ: ${upsertErr.message}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        user: staffRow,
        message: resolved.isInternalId
          ? `สร้างบัญชี "${fullName}" เรียบร้อยแล้ว (ID: ${resolved.displayIdentifier})`
          : `สร้างบัญชี "${fullName}" พร้อมใช้งานทันทีเรียบร้อยแล้ว`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Admin Users POST Error]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างสร้างบัญชีผู้ใช้งาน" },
      { status: 500 }
    );
  }
}
