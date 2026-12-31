import { NextResponse, type NextRequest } from "next/server";
import { verifyOwnerRequest } from "@/lib/supabase/admin";
import { normalizeRolePermissions } from "@/lib/permissions";

interface UpdatePermissionsBody {
  role_permissions?: unknown;
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyOwnerRequest();
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await request.json()) as UpdatePermissionsBody;
    const normalized = normalizeRolePermissions(body.role_permissions);
    // สิทธิ์ staff ถูกจำกัดระดับฐานข้อมูล Postgres ห้ามลบอะไหล่และห้ามตั้งค่าระบบเสมอ
    normalized.staff.delete_records = false;
    normalized.staff.manage_settings = false;

    const dbClient = auth.adminClient ?? auth.supabase;
    const { error } = await dbClient
      .from("shop_settings")
      .upsert(
        {
          id: 1,
          role_permissions: normalized,
        },
        { onConflict: "id" }
      );

    if (error) {
      if (
        error.message.includes("role_permissions") ||
        error.code === "42703" ||
        error.code === "PGRST204"
      ) {
        return NextResponse.json(
          {
            ok: false,
            needsMigration: true,
            error:
              "ฐานข้อมูลยังไม่มีคอลัมน์ role_permissions กรุณารันคำสั่ง SQL อัปเดตตาราง shop_settings ใน Supabase SQL Editor ก่อนครับ",
          },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { ok: false, error: error.message || "บันทึกการตั้งค่าสิทธิ์ไม่สำเร็จ" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      role_permissions: normalized,
      message: "บันทึกการตั้งค่าสิทธิ์ตามตำแหน่งเรียบร้อยแล้ว",
    });
  } catch (err) {
    console.error("[Admin Permissions PATCH Error]", err);
    return NextResponse.json(
      { ok: false, error: "เกิดข้อผิดพลาดระหว่างบันทึกการตั้งค่าสิทธิ์" },
      { status: 500 }
    );
  }
}
