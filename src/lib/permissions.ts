import type { AdminRole } from "@/types/inventory";

export function canViewCost(role: AdminRole): boolean {
  return role === "owner" || role === "admin";
}

export function canDeleteRecords(role: AdminRole): boolean {
  return role === "owner" || role === "admin";
}

export function canManageSettings(role: AdminRole): boolean {
  return role === "owner" || role === "admin";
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
