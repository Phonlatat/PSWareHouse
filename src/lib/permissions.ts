import type {
  AdminRole,
  ConfigurableRole,
  PermissionKey,
  RolePermissionSet,
  RolePermissionsConfig,
} from "@/types/inventory";

export const ALL_PERMISSION_KEYS: PermissionKey[] = [
  "view_cost",
  "view_profit_revenue",
  "view_reports",
  "stock_out",
  "stock_in",
  "stock_count",
  "manage_parts",
  "delete_records",
  "view_history",
  "view_reorder",
  "view_jobs",
  "manage_jobs",
  "manage_settings",
];

export const OWNER_PERMISSIONS: RolePermissionSet = {
  view_cost: true,
  view_profit_revenue: true,
  view_reports: true,
  stock_out: true,
  stock_in: true,
  stock_count: true,
  manage_parts: true,
  delete_records: true,
  view_history: true,
  view_reorder: true,
  view_jobs: true,
  manage_jobs: true,
  manage_settings: true,
};

/**
 * ค่าเริ่มต้นของสิทธิ์ตามตำแหน่ง:
 * - admin (ผู้ดูแล): จัดการคลัง/ใบงาน/สั่งซื้อได้ แต่ซ่อนกำไรสุทธิ รายได้รวม และรายงานการเงิน (สงวนไว้เฉพาะเจ้าของอู่)
 * - staff (ช่าง): ดูสต๊อกและตำแหน่งชั้นวางได้อย่างเดียว ซ่อนราคาทุน มูลค่าสต๊อก กำไร รายงาน และเมนูบริหารทั้งหมด
 */
export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsConfig = {
  admin: {
    view_cost: true,
    view_profit_revenue: false,
    view_reports: false,
    stock_out: true,
    stock_in: true,
    stock_count: true,
    manage_parts: true,
    delete_records: true,
    view_history: true,
    view_reorder: true,
    view_jobs: true,
    manage_jobs: true,
    manage_settings: true,
  },
  staff: {
    view_cost: false,
    view_profit_revenue: false,
    view_reports: false,
    stock_out: false,
    stock_in: false,
    stock_count: false,
    manage_parts: false,
    delete_records: false,
    view_history: false,
    view_reorder: false,
    view_jobs: false,
    manage_jobs: false,
    manage_settings: false,
  },
};

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  description: string;
  sensitive?: boolean;
}

export interface PermissionGroupMeta {
  title: string;
  description: string;
  items: PermissionMeta[];
}

export const PERMISSION_GROUPS: PermissionGroupMeta[] = [
  {
    title: "ข้อมูลความลับและการเงิน",
    description: "ราคาทุน รายได้รวม กำไร และรายงานสรุปประจำเดือน",
    items: [
      {
        key: "view_profit_revenue",
        label: "ดูกำไรขั้นต้น และรายได้รวมของอู่",
        description: "ยอดขายรวม กำไรใบงาน และมูลค่าหน้าร้านรวมทั้งหมด",
        sensitive: true,
      },
      {
        key: "view_reports",
        label: "เข้าหน้ารายงานสรุปประจำเดือน",
        description: "ดูสรุปรับเข้า-เบิกออก ยอดขาย กำไร และส่งออกรายงาน Excel",
        sensitive: true,
      },
      {
        key: "view_cost",
        label: "ดูราคาทุนอะไหล่ และมูลค่าสต๊อก (ทุน)",
        description: "เห็นและแก้ไขราคาทุนของอะไหล่ รวมถึงมูลค่าทุนคงคลัง",
        sensitive: true,
      },
    ],
  },
  {
    title: "การจัดการสต๊อกอะไหล่",
    description: "รับเข้า เบิกออก เดินนับยอด และแก้ไขรายการอะไหล่ (ทุกคนดูรายการสต๊อกและตำแหน่งชั้นวางได้)",
    items: [
      {
        key: "stock_out",
        label: "เบิกอะไหล่ออก (Stock Out)",
        description: "กดตัดยอดเบิกอะไหล่จากหน้าคลังสินค้า",
      },
      {
        key: "stock_in",
        label: "รับอะไหล่เข้าคลัง (Stock In)",
        description: "กดรับอะไหล่เพิ่มเข้าสต๊อก",
      },
      {
        key: "stock_count",
        label: "เดินนับสต๊อกด่วน และปรับยอด",
        description: "เข้าหน้าเดินนับสต๊อกด่วนและกดปรับยอดคงเหลือ",
      },
      {
        key: "manage_parts",
        label: "เพิ่มและแก้ไขข้อมูลอะไหล่",
        description: "เพิ่มรายการอะไหล่ใหม่ แก้ชื่อ รุ่นรถ ชั้นวาง ราคาขาย และรูปภาพ",
      },
      {
        key: "delete_records",
        label: "ลบรายการอะไหล่",
        description: "ลบรายการอะไหล่ออกจากคลัง (ฐานข้อมูลยังบล็อกสิทธิ์ช่างเพิ่มเติม)",
        sensitive: true,
      },
      {
        key: "view_history",
        label: "ดูประวัติรับเข้า-เบิกออก",
        description: "เข้าหน้าประวัติการเคลื่อนไหวสต๊อกทั้งหมด",
      },
    ],
  },
  {
    title: "การสั่งซื้อและร้านอะไหล่",
    description: "รายการของใกล้หมดและข้อมูลร้านอะไหล่เจ้าประจำ",
    items: [
      {
        key: "view_reorder",
        label: "ดูรายการต้องสั่งซื้อ และชื่อร้านอะไหล่",
        description: "เข้าหน้ารายการสั่งซื้อ ดูเบอร์โทร/LINE ร้าน และคัดลอกใบสั่งซื้อ",
      },
    ],
  },
  {
    title: "ใบงานซ่อมและลูกค้า",
    description: "ใบเสนอราคา ใบงานซ่อม และการติดตามประวัติรถลูกค้า",
    items: [
      {
        key: "view_jobs",
        label: "ดูใบงานซ่อม และประวัติรถลูกค้า",
        description: "เข้าหน้าใบงานซ่อม พิมพ์ใบเสร็จ และค้นหาประวัติซ่อมตามทะเบียน",
      },
      {
        key: "manage_jobs",
        label: "เปิด/แก้ไขใบงานซ่อม และตัดสต๊อกใบงาน",
        description: "สร้างใบงานใหม่ แก้รายการซ่อม กดตัดสต๊อกอัตโนมัติ และปิดงาน",
      },
    ],
  },
  {
    title: "ตั้งค่าระบบและร้านค้า",
    description: "หมวดหมู่ ซัพพลายเออร์ ข้อมูลหัวใบเสร็จ และการแจ้งเตือน LINE",
    items: [
      {
        key: "manage_settings",
        label: "ตั้งค่าหมวดหมู่ ร้านค้า ข้อมูลอู่ และ LINE",
        description: "จัดการหมวดหมู่ ร้านอะไหล่เจ้าประจำ ข้อมูลอู่ และปุ่มส่งแจ้งเตือน LINE",
      },
    ],
  },
];

function sanitizeRoleSet(
  raw: unknown,
  fallback: RolePermissionSet
): RolePermissionSet {
  const src =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result = { ...fallback };
  for (const key of ALL_PERMISSION_KEYS) {
    if (typeof src[key] === "boolean") {
      result[key] = src[key] as boolean;
    }
  }
  // ถ้าเปิด manage_jobs ให้เปิด view_jobs อัตโนมัติเพื่อให้เข้าหน้าใบงานได้
  if (result.manage_jobs) {
    result.view_jobs = true;
  }
  return result;
}

export function normalizeRolePermissions(raw: unknown): RolePermissionsConfig {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    admin: sanitizeRoleSet(obj.admin, DEFAULT_ROLE_PERMISSIONS.admin),
    staff: sanitizeRoleSet(obj.staff, DEFAULT_ROLE_PERMISSIONS.staff),
  };
}

export function getEffectivePermissions(
  role: AdminRole,
  config?: RolePermissionsConfig | null
): RolePermissionSet {
  if (role === "owner") {
    return { ...OWNER_PERMISSIONS };
  }
  const normalized = normalizeRolePermissions(config);
  const base = normalized[role as ConfigurableRole];
  // ฐานข้อมูล Postgres RLS และ Trigger บังคับห้าม staff แก้ไขราคาทุน ลบอะไหล่ หรือแก้ settings อยู่แล้ว
  if (role === "staff") {
    return {
      ...base,
      delete_records: false,
      manage_settings: false,
    };
  }
  return base;
}

export function canViewCost(
  role: AdminRole,
  config?: RolePermissionsConfig | null
): boolean {
  return getEffectivePermissions(role, config).view_cost;
}

export function canDeleteRecords(
  role: AdminRole,
  config?: RolePermissionsConfig | null
): boolean {
  return getEffectivePermissions(role, config).delete_records;
}

export function canManageSettings(
  role: AdminRole,
  config?: RolePermissionsConfig | null
): boolean {
  return getEffectivePermissions(role, config).manage_settings;
}

export function getRoleLabel(role: AdminRole): string {
  switch (role) {
    case "owner":
      return "เจ้าของอู่ (Owner)";
    case "admin":
      return "ผู้ดูแลระบบ (Admin)";
    case "staff":
      return "ช่าง / พนักงาน (Staff)";
  }
}
