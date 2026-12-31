import { NextResponse, type NextRequest } from "next/server";
import { isValidAdminRole, verifyOwnerRequest } from "@/lib/supabase/admin";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth-identifier";
import type { AdminRole } from "@/types/inventory";

interface UpdateUserBody {
  full_name?: string;
  role?: AdminRole;
  is_active?: boolean;
  new_password?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const auth = await verifyOwnerRequest();
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { userId } = await context.params;
    if (!UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { ok: false, error: "รหัสผู้ใช้งานไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const body = (await request.json()) as UpdateUserBody;
    const isSelf = userId === auth.ownerId;

    if (isSelf) {
      if (body.is_active === false) {
        return NextResponse.json(
          { ok: false, error: "ไม่สามารถระงับสิทธิ์บัญชีของตัวเองได้" },
          { status: 400 }
        );
      }
      if (body.role && body.role !== "owner") {
        return NextResponse.json(
          { ok: false, error: "ไม่สามารถลดสิทธิ์ owner ของตัวเองได้" },
          { status: 400 }
        );
      }
    }

    const patch: {
      full_name?: string;
      role?: AdminRole;
      is_active?: boolean;
    } = {};

    if (typeof body.full_name === "string") {
      const trimmed = body.full_name.trim();
      if (!trimmed || trimmed.length > 100) {
        return NextResponse.json(
          { ok: false, error: "ชื่อ-นามสกุลต้องไม่ว่างเปล่า" },
          { status: 400 }
        );
      }
      patch.full_name = trimmed;
    }

    if (body.role !== undefined) {
      if (!isValidAdminRole(body.role)) {
        return NextResponse.json(
          { ok: false, error: "ระดับสิทธิ์ไม่ถูกต้อง" },
          { status: 400 }
        );
      }
      patch.role = body.role;
    }

    if (typeof body.is_active === "boolean") {
      patch.is_active = body.is_active;
    }

    const newPassword =
      typeof body.new_password === "string" ? body.new_password : "";

    if (newPassword) {
      if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > 128) {
        return NextResponse.json(
          {
            ok: false,
            error: `รหัสผ่านใหม่ต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`,
          },
          { status: 400 }
        );
      }
      if (!auth.adminClient) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY สำหรับรีเซ็ตรหัสผ่านให้พนักงาน",
          },
          { status: 503 }
        );
      }
      const { error: pwErr } =
        await auth.adminClient.auth.admin.updateUserById(userId, {
          password: newPassword,
          email_confirm: true,
        });
      if (pwErr) {
        return NextResponse.json(
          {
            ok: false,
            error: pwErr.message || "ตั้งรหัสผ่านใหม่ไม่สำเร็จ",
          },
          { status: 400 }
        );
      }
    }

    if (Object.keys(patch).length > 0) {
      const dbClient = auth.adminClient ?? auth.supabase;
      const { error: updateErr } = await dbClient
        .from("admin_users")
        .update(patch)
        .eq("user_id", userId);

      if (updateErr) {
        return NextResponse.json(
          { ok: false, error: updateErr.message || "อัปเดตข้อมูลผู้ใช้ไม่สำเร็จ" },
          { status: 400 }
        );
      }

      if (patch.full_name && auth.adminClient) {
        await auth.adminClient.auth.admin.updateUserById(userId, {
          user_metadata: { full_name: patch.full_name },
        });
      }
    }

    const message = newPassword
      ? "อัปเดตข้อมูลและตั้งรหัสผ่านใหม่เรียบร้อยแล้ว"
      : "อัปเดตข้อมูลผู้ใช้งานเรียบร้อยแล้ว";

    return NextResponse.json({ ok: true, message });
  } catch (err) {
    console.error("[Admin Users PATCH Error]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างอัปเดตผู้ใช้งาน" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const auth = await verifyOwnerRequest();
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { userId } = await context.params;
    if (!UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { ok: false, error: "รหัสผู้ใช้งานไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    if (userId === auth.ownerId) {
      return NextResponse.json(
        { ok: false, error: "ไม่สามารถลบบัญชีของตัวเองได้" },
        { status: 400 }
      );
    }

    if (!auth.adminClient) {
      return NextResponse.json(
        {
          ok: false,
          error: "ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY สำหรับลบบัญชีผู้ใช้",
        },
        { status: 503 }
      );
    }

    // ลบจาก auth.users (cascade ลบ admin_users อัตโนมัติ)
    const { error: deleteErr } =
      await auth.adminClient.auth.admin.deleteUser(userId);

    if (deleteErr) {
      // เผื่อกรณีไม่มีใน auth.users แล้วแต่ค้างใน admin_users
      const { error: tableErr } = await auth.adminClient
        .from("admin_users")
        .delete()
        .eq("user_id", userId);
      if (tableErr) {
        return NextResponse.json(
          { ok: false, error: deleteErr.message || "ลบบัญชีผู้ใช้ไม่สำเร็จ" },
          { status: 400 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      message: "ลบบัญชีผู้ใช้งานเรียบร้อยแล้ว",
    });
  } catch (err) {
    console.error("[Admin Users DELETE Error]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างลบบัญชีผู้ใช้" },
      { status: 500 }
    );
  }
}
