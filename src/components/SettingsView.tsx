"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Store,
  Tags,
  Bell,
  ShieldCheck,
  Plus,
  Trash2,
  Save,
  Send,
  Phone,
  MessageCircle,
  KeyRound,
  Users,
  UserPlus,
  CheckCircle2,
  Clock,
  Pencil,
  Eye,
  EyeOff,
  Wand2,
  X,
  RotateCcw,
  Lock,
  Copy,
  Check,
} from "lucide-react";
import type {
  AdminProfile,
  AdminRole,
  Category,
  ConfigurableRole,
  PermissionKey,
  RolePermissionsConfig,
  ShopSettings,
  StaffUser,
  Supplier,
} from "@/types/inventory";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_ROLE_PERMISSIONS,
  getRoleLabel,
  PERMISSION_GROUPS,
} from "@/lib/permissions";
import {
  formatLoginIdentifier,
  isInternalStaffEmail,
  MIN_PASSWORD_LENGTH,
  resolveLoginIdentifier,
} from "@/lib/auth-identifier";

interface SettingsViewProps {
  profile: AdminProfile;
  categories: Category[];
  suppliers: Supplier[];
  staffUsers: StaffUser[];
  settings: ShopSettings;
  rolePermissions: RolePermissionsConfig;
  canManageSettings: boolean;
  isAdminApiConfigured: boolean;
  saving: boolean;
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (cat: Category) => Promise<void>;
  onAddSupplier: (input: Omit<Supplier, "id" | "is_active">) => Promise<void>;
  onDeleteSupplier: (sup: Supplier) => Promise<void>;
  onSaveSettings: (next: ShopSettings) => Promise<void>;
  onSaveRolePermissions: (next: RolePermissionsConfig) => Promise<void>;
  onCreateStaffUser: (input: {
    full_name: string;
    identifier: string;
    password: string;
    role: AdminRole;
  }) => Promise<void>;
  onUpdateStaffUser: (
    userId: string,
    patch: {
      full_name?: string;
      role?: AdminRole;
      is_active?: boolean;
      new_password?: string;
    }
  ) => Promise<void>;
  onDeleteStaffUser: (member: StaffUser) => Promise<void>;
  onNotifyToast: (type: "success" | "error", message: string) => void;
}

type SettingsSubTab = "users" | "permissions" | "catalog" | "shop" | "account";

export function SettingsView({
  profile,
  categories,
  suppliers,
  staffUsers,
  settings,
  rolePermissions,
  canManageSettings,
  isAdminApiConfigured,
  saving,
  onAddCategory,
  onDeleteCategory,
  onAddSupplier,
  onDeleteSupplier,
  onSaveSettings,
  onSaveRolePermissions,
  onCreateStaffUser,
  onUpdateStaffUser,
  onDeleteStaffUser,
  onNotifyToast,
}: SettingsViewProps) {
  const [newCatName, setNewCatName] = useState("");
  const [supForm, setSupForm] = useState({
    name: "",
    phone: "",
    line_id: "",
    address: "",
    notes: "",
  });
  const [shopForm, setShopForm] = useState<ShopSettings>(settings);
  const [permDraft, setPermDraft] =
    useState<RolePermissionsConfig>(rolePermissions);
  const [testingLine, setTestingLine] = useState(false);

  // Change Password form (ใช้ได้กับทุกคนที่ล็อกอิน)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Create Staff User form (Owner)
  const [staffForm, setStaffForm] = useState({
    full_name: "",
    identifier: "",
    password: "",
    role: "staff" as AdminRole,
  });
  const [showStaffPassword, setShowStaffPassword] = useState(false);

  // Edit / Reset password for existing user (Owner)
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserPassword, setEditUserPassword] = useState("");

  // การ์ดสรุป ID & รหัสผ่านล่าสุด เพื่อให้เจ้าของอู่กดคัดลอกส่งให้ลูกน้องทาง LINE ได้ทันที
  const [recentCredential, setRecentCredential] = useState<{
    fullName: string;
    loginId: string;
    password: string;
  } | null>(null);
  const [copiedCredential, setCopiedCredential] = useState(false);

  const pendingUsers = staffUsers.filter((u) => !u.is_active);
  const activeUsers = staffUsers.filter((u) => u.is_active);

  const isOwner = profile.role === "owner";

  const subTabs = useMemo(
    () =>
      [
        {
          id: "users" as const,
          label: "ผู้ใช้งาน",
          icon: Users,
          badge: pendingUsers.length,
          visible: isOwner,
        },
        {
          id: "permissions" as const,
          label: "สิทธิ์ตามตำแหน่ง",
          icon: ShieldCheck,
          badge: 0,
          visible: isOwner,
        },
        {
          id: "catalog" as const,
          label: "หมวดหมู่ & ร้านอะไหล่",
          icon: Tags,
          badge: 0,
          visible: canManageSettings,
        },
        {
          id: "shop" as const,
          label: "ข้อมูลอู่ & LINE",
          icon: Bell,
          badge: 0,
          visible: canManageSettings,
        },
        {
          id: "account" as const,
          label: "บัญชีของฉัน",
          icon: KeyRound,
          badge: 0,
          visible: true,
        },
      ].filter((t) => t.visible),
    [canManageSettings, isOwner, pendingUsers.length]
  );

  const [activeSubTab, setActiveSubTab] = useState<SettingsSubTab>(() =>
    isOwner ? "users" : canManageSettings ? "shop" : "account"
  );

  const safeSubTab: SettingsSubTab = subTabs.some((t) => t.id === activeSubTab)
    ? activeSubTab
    : (subTabs[0]?.id ?? "account");

  function generateRandomPassword() {
    // สุ่มตัวเลข 6 หลักแบบปลอดภัย (Crypto RNG) จำง่ายและพิมพ์บนมือถือสะดวกสำหรับช่าง
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    const pin = String(100000 + (buf[0] % 900000));
    setStaffForm((prev) => ({ ...prev, password: pin }));
    setShowStaffPassword(true);
  }

  async function handleCreateStaffSubmit(e: FormEvent) {
    e.preventDefault();
    if (!staffForm.full_name.trim() || !staffForm.identifier.trim()) return;
    const resolved = resolveLoginIdentifier(staffForm.identifier);
    if (!resolved.ok) {
      onNotifyToast("error", resolved.error);
      return;
    }
    if (staffForm.password.length < MIN_PASSWORD_LENGTH) {
      onNotifyToast(
        "error",
        `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`
      );
      return;
    }
    try {
      const createdName = staffForm.full_name.trim();
      const createdPassword = staffForm.password;
      await onCreateStaffUser({
        full_name: createdName,
        identifier: staffForm.identifier.trim(),
        password: createdPassword,
        role: staffForm.role,
      });
      setRecentCredential({
        fullName: createdName,
        loginId: resolved.displayIdentifier,
        password: createdPassword,
      });
      setCopiedCredential(false);
      setStaffForm({ full_name: "", identifier: "", password: "", role: "staff" });
      setShowStaffPassword(false);
    } catch {
      // toast แสดงจาก AdminDashboard แล้ว
    }
  }

  async function handleSaveEditUser(member: StaffUser) {
    if (!editUserName.trim()) {
      onNotifyToast("error", "กรุณากรอกชื่อผู้ใช้งาน");
      return;
    }
    if (editUserPassword && editUserPassword.length < MIN_PASSWORD_LENGTH) {
      onNotifyToast(
        "error",
        `รหัสผ่านใหม่ต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`
      );
      return;
    }
    try {
      const savedName = editUserName.trim();
      const savedPassword = editUserPassword;
      await onUpdateStaffUser(member.user_id, {
        full_name: savedName,
        ...(savedPassword ? { new_password: savedPassword } : {}),
      });
      if (savedPassword) {
        setRecentCredential({
          fullName: savedName,
          loginId: formatLoginIdentifier(member.email) || member.email,
          password: savedPassword,
        });
        setCopiedCredential(false);
      }
      setEditingUserId(null);
      setEditUserName("");
      setEditUserPassword("");
    } catch {
      // toast แสดงจาก AdminDashboard แล้ว
    }
  }

  async function handleCopyRecentCredential() {
    if (!recentCredential) return;
    const text = [
      `ข้อมูลเข้าสู่ระบบ ${settings.shop_name || "อู่ ป.เซอร์วิส"}`,
      `ชื่อ: ${recentCredential.fullName}`,
      `ไอดี (ID): ${recentCredential.loginId}`,
      `รหัสผ่าน: ${recentCredential.password}`,
      `เว็บเข้าใช้งาน: ${window.location.origin}/login`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredential(true);
      onNotifyToast("success", "คัดลอกไอดีและรหัสผ่านแล้ว ส่งให้พนักงานทาง LINE ได้เลย");
    } catch {
      onNotifyToast("error", "ไม่สามารถคัดลอกข้อความได้");
    }
  }

  useEffect(() => {
    setShopForm(settings);
  }, [settings]);

  useEffect(() => {
    setPermDraft(rolePermissions);
  }, [rolePermissions]);

  function toggleRolePermission(role: ConfigurableRole, key: PermissionKey) {
    if (role === "staff" && (key === "delete_records" || key === "manage_settings")) {
      return;
    }
    setPermDraft((prev) => {
      const nextVal = !prev[role][key];
      const nextRoleSet = { ...prev[role], [key]: nextVal };
      // ถ้าเปิด manage_jobs ให้เปิด view_jobs อัตโนมัติ, ถ้าปิด view_jobs ให้ปิด manage_jobs ด้วย
      if (key === "manage_jobs" && nextVal) {
        nextRoleSet.view_jobs = true;
      }
      if (key === "view_jobs" && !nextVal) {
        nextRoleSet.manage_jobs = false;
      }
      return {
        ...prev,
        [role]: nextRoleSet,
      };
    });
  }

  async function handleSubmitRolePermissions() {
    try {
      await onSaveRolePermissions(permDraft);
    } catch {
      // toast แสดงจาก AdminDashboard แล้ว
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      onNotifyToast(
        "error",
        `รหัสผ่านใหม่ต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotifyToast("error", "รหัสผ่านใหม่และการยืนยันไม่ตรงกัน");
      return;
    }
    setChangingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      onNotifyToast("success", "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว");
    } catch (err) {
      onNotifyToast(
        "error",
        err instanceof Error ? err.message : "เปลี่ยนรหัสผ่านไม่สำเร็จ"
      );
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await onAddCategory(newCatName.trim());
      setNewCatName("");
    } catch (err) {
      onNotifyToast(
        "error",
        err instanceof Error ? err.message : "เพิ่มหมวดหมู่ไม่สำเร็จ"
      );
    }
  }

  async function handleCreateSupplier(e: FormEvent) {
    e.preventDefault();
    if (!supForm.name.trim()) return;
    try {
      await onAddSupplier({
        name: supForm.name.trim(),
        phone: supForm.phone.trim(),
        line_id: supForm.line_id.trim(),
        address: supForm.address.trim(),
        notes: supForm.notes.trim(),
      });
      setSupForm({ name: "", phone: "", line_id: "", address: "", notes: "" });
    } catch (err) {
      onNotifyToast(
        "error",
        err instanceof Error ? err.message : "เพิ่มร้านอะไหล่ไม่สำเร็จ"
      );
    }
  }

  async function handleSubmitSettings(e: FormEvent) {
    e.preventDefault();
    try {
      await onSaveSettings(shopForm);
    } catch (err) {
      onNotifyToast(
        "error",
        err instanceof Error ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ"
      );
    }
  }

  async function handleTestLine() {
    setTestingLine(true);
    try {
      const res = await fetch("/api/notifications/line", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetId: shopForm.line_target_id,
          message: `✅ ทดสอบการเชื่อมต่อแจ้งเตือน LINE สำเร็จ!\nระบบสต๊อก ${shopForm.shop_name || "อู่ ป.เซอร์วิส"} พร้อมส่งแจ้งเตือนอะไหล่ใกล้หมดแล้วครับ`,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        onNotifyToast("error", data.error ?? "ส่งข้อความทดสอบ LINE ไม่สำเร็จ");
        return;
      }
      onNotifyToast("success", data.message ?? "ส่งข้อความทดสอบ LINE แล้ว");
    } catch {
      onNotifyToast("error", "ไม่สามารถเชื่อมต่อ API ได้");
    } finally {
      setTestingLine(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-tabs Navigation */}
      {subTabs.length > 1 ? (
        <div
          role="tablist"
          aria-label="หมวดหมู่การตั้งค่า"
          className="flex gap-1.5 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-xs ring-1 ring-slate-200/80"
        >
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = safeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-orange-400" : "text-slate-400"
                  }`}
                />
                <span>{tab.label}</span>
                {tab.badge > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      isActive
                        ? "bg-orange-500 text-white"
                        : "bg-rose-500 text-white"
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Account & Change Password (ทุกคนเปลี่ยนรหัสผ่านตัวเองได้) */}
      {safeSubTab === "account" ? (
      <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              บัญชีของฉันและความปลอดภัย
            </h3>
            <p className="text-xs text-slate-500">
              {profile.fullName} (
              {isInternalStaffEmail(profile.email)
                ? `ID: ${formatLoginIdentifier(profile.email)}`
                : profile.email}
              ) • {getRoleLabel(profile.role)}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleChangePassword}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รหัสผ่านใหม่ (อย่างน้อย {MIN_PASSWORD_LENGTH} ตัวอักษร)
            </label>
            <input
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ยืนยันรหัสผ่านใหม่
            </label>
            <input
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            {changingPassword ? "กำลังเปลี่ยน..." : "เปลี่ยนรหัสผ่าน"}
          </button>
        </form>
      </section>
      ) : null}

      {canManageSettings && safeSubTab === "shop" ? (
          /* Shop Info & LINE Alerts */
          <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ข้อมูลอู่ (หัวใบเสร็จ) และแจ้งเตือน LINE
                </h3>
                <p className="text-xs text-slate-500">
                  ใช้แสดงบนใบเสนอราคา/ใบเสร็จ และส่งแจ้งเตือนเมื่ออะไหล่ใกล้หมด
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่ออู่ / ร้าน
                  </label>
                  <input
                    type="text"
                    value={shopForm.shop_name}
                    onChange={(e) =>
                      setShopForm((prev) => ({
                        ...prev,
                        shop_name: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    เบอร์โทรติดต่ออู่
                  </label>
                  <input
                    type="text"
                    value={shopForm.shop_phone}
                    onChange={(e) =>
                      setShopForm((prev) => ({
                        ...prev,
                        shop_phone: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ที่อยู่ / คำอธิบายบนใบเสร็จ
                  </label>
                  <input
                    type="text"
                    value={shopForm.shop_address}
                    onChange={(e) =>
                      setShopForm((prev) => ({
                        ...prev,
                        shop_address: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                <label className="flex items-center gap-2 text-sm font-bold text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shopForm.line_enabled}
                    onChange={(e) =>
                      setShopForm((prev) => ({
                        ...prev,
                        line_enabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  เปิดใช้งานแจ้งเตือนอะไหล่ใกล้หมดผ่าน LINE Messaging API
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-emerald-900 mb-1">
                      LINE User ID / Group ID ปลายทาง
                    </label>
                    <input
                      type="text"
                      value={shopForm.line_target_id}
                      onChange={(e) =>
                        setShopForm((prev) => ({
                          ...prev,
                          line_target_id: e.target.value,
                        }))
                      }
                      placeholder="เช่น Uxxxx หรือ Cxxxx (จาก LINE OA)"
                      className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-emerald-900 mb-1">
                      เวลาสรุปประจำวัน
                    </label>
                    <input
                      type="time"
                      value={shopForm.daily_summary_time}
                      onChange={(e) =>
                        setShopForm((prev) => ({
                          ...prev,
                          daily_summary_time: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <p className="text-xs text-emerald-800 leading-relaxed">
                  หมายเหตุความปลอดภัย: ให้ใส่ค่า{" "}
                  <code className="rounded bg-white/80 px-1 py-0.5 font-mono">
                    LINE_CHANNEL_ACCESS_TOKEN
                  </code>{" "}
                  ไว้ในไฟล์{" "}
                  <code className="rounded bg-white/80 px-1 py-0.5 font-mono">
                    .env.local
                  </code>{" "}
                  หรือใน Vercel Environment Variables (Server-side เท่านั้น)
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    บันทึกข้อมูลร้านและ LINE
                  </button>
                  <button
                    type="button"
                    onClick={handleTestLine}
                    disabled={testingLine}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {testingLine ? "กำลังส่ง..." : "ทดสอบส่งเข้า LINE"}
                  </button>
                </div>
              </div>
            </form>
          </section>
      ) : null}

      {canManageSettings && safeSubTab === "catalog" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Categories Management */}
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <Tags className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    หมวดหมู่อะไหล่ ({categories.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    เพิ่มหรือลบหมวดหมู่สำหรับจัดกลุ่มอะไหล่ในอู่
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateCategory} className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="ชื่อหมวดหมู่ใหม่ เช่น ระบบแอร์รถยนต์"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={saving || !newCatName.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  เพิ่ม
                </button>
              </form>

              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="font-medium text-slate-800">
                      {cat.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      title="ลบหมวดหมู่"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Suppliers Management */}
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    ร้านอะไหล่เจ้าประจำ / Supplier ({suppliers.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    ใช้จัดกลุ่มในหน้ารายการสั่งซื้อและคัดลอกข้อความส่ง LINE
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleCreateSupplier}
                className="space-y-2.5 rounded-xl bg-slate-50 p-3 border border-slate-200"
              >
                <input
                  type="text"
                  required
                  value={supForm.name}
                  onChange={(e) =>
                    setSupForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="ชื่อร้านอะไหล่ เช่น ร้านอะไหล่ยนต์สมหวัง *"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={supForm.phone}
                    onChange={(e) =>
                      setSupForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="เบอร์โทร"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={supForm.line_id}
                    onChange={(e) =>
                      setSupForm((prev) => ({
                        ...prev,
                        line_id: e.target.value,
                      }))
                    }
                    placeholder="LINE ID (เช่น @shop)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={supForm.notes}
                    onChange={(e) =>
                      setSupForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="หมายเหตุ เช่น ส่งไว / ขายยกลัง"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving || !supForm.name.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    เพิ่มร้าน
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {suppliers.map((sup) => (
                  <div
                    key={sup.id}
                    className="flex items-start justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {sup.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap gap-2.5 text-xs text-slate-500">
                        {sup.phone ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {sup.phone}
                          </span>
                        ) : null}
                        {sup.line_id ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <MessageCircle className="h-3 w-3" />
                            {sup.line_id}
                          </span>
                        ) : null}
                      </div>
                      {sup.notes ? (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {sup.notes}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSupplier(sup)}
                      title="ลบร้านค้า"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
      ) : null}

      {/* Owner User Management */}
      {isOwner && safeSubTab === "users" ? (
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      จัดการบัญชีผู้ใช้งานในอู่ ({staffUsers.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      เพิ่มพนักงาน อนุมัติคำขอสมัคร ปรับสิทธิ์ รีเซ็ตรหัสผ่าน
                      หรือลบบัญชีได้จากหน้านี้ทันที
                    </p>
                  </div>
                </div>
                {pendingUsers.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                    <Clock className="h-3.5 w-3.5" />
                    รออนุมัติ / ระงับ {pendingUsers.length} บัญชี
                  </span>
                ) : null}
              </div>

              {!isAdminApiConfigured ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-amber-600" />
                    ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY (ฝั่ง Server)
                  </p>
                  <p className="mt-1">
                    เพิ่มตัวแปร{" "}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                      SUPABASE_SECRET_KEY
                    </code>{" "}
                    ในไฟล์ <code className="font-mono">.env.local</code> หรือ
                    Vercel Environment Variables เพื่อเปิดใช้งานการสร้างบัญชีใหม่
                    รีเซ็ตรหัสผ่านให้พนักงาน และลบบัญชีจากหน้าเว็บ (การอนุมัติและเปลี่ยนสิทธิ์ยังคงใช้งานได้ตามปกติ)
                  </p>
                </div>
              ) : null}

              {/* ฟอร์มสร้างบัญชีพนักงานใหม่โดยตรง */}
              <form
                onSubmit={handleCreateStaffSubmit}
                className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <UserPlus className="h-4 w-4 text-indigo-600" />
                    เพิ่มบัญชีพนักงาน / ผู้ใช้ใหม่ (พร้อมใช้งานทันที)
                  </p>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    disabled={!isAdminApiConfigured || saving}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    สุ่มรหัส 6 หลัก
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ชื่อเล่น / ชื่อพนักงาน *
                    </label>
                    <input
                      type="text"
                      required
                      value={staffForm.full_name}
                      onChange={(e) =>
                        setStaffForm((prev) => ({
                          ...prev,
                          full_name: e.target.value,
                        }))
                      }
                      disabled={!isAdminApiConfigured || saving}
                      placeholder="เช่น ช่างต้น"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ไอดีเข้าใช้งาน (ID) *
                    </label>
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={staffForm.identifier}
                      onChange={(e) =>
                        setStaffForm((prev) => ({
                          ...prev,
                          identifier: e.target.value,
                        }))
                      }
                      disabled={!isAdminApiConfigured || saving}
                      placeholder="เช่น ton หรือ 01"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      รหัสผ่าน (≥ {MIN_PASSWORD_LENGTH} ตัว) *
                    </label>
                    <div className="relative">
                      <input
                        type={showStaffPassword ? "text" : "password"}
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        value={staffForm.password}
                        onChange={(e) =>
                          setStaffForm((prev) => ({
                            ...prev,
                            password: e.target.value,
                          }))
                        }
                        disabled={!isAdminApiConfigured || saving}
                        placeholder="เช่น 123456"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowStaffPassword((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="แสดง/ซ่อนรหัสผ่าน"
                      >
                        {showStaffPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ระดับสิทธิ์
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={staffForm.role}
                        onChange={(e) =>
                          setStaffForm((prev) => ({
                            ...prev,
                            role: e.target.value as AdminRole,
                          }))
                        }
                        disabled={!isAdminApiConfigured || saving}
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                      >
                        <option value="staff">ช่าง (staff)</option>
                        <option value="admin">ผู้ดูแล (admin)</option>
                        <option value="owner">เจ้าของอู่ (owner)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!isAdminApiConfigured || saving}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        <Plus className="h-4 w-4" />
                        สร้างบัญชี
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {/* การ์ดคัดลอก ID & รหัสผ่านล่าสุดส่งให้พนักงาน */}
              {recentCredential ? (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-emerald-950 space-y-1">
                    <p className="font-bold text-sm text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      พร้อมส่งให้ {recentCredential.fullName} เข้าใช้งานแล้ว
                    </p>
                    <p>
                      ไอดี (ID):{" "}
                      <strong className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-900">
                        {recentCredential.loginId}
                      </strong>{" "}
                      • รหัสผ่าน:{" "}
                      <strong className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-900">
                        {recentCredential.password}
                      </strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyRecentCredential()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      {copiedCredential ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          คัดลอกส่ง LINE
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecentCredential(null)}
                      aria-label="ปิดกล่องข้อมูล"
                      className="rounded-xl p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : null}

              {/* คำขอสมัครที่รออนุมัติ / บัญชีที่ระงับสิทธิ์ */}
              {pendingUsers.length > 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-amber-600" />
                    รออนุมัติเข้าใช้งาน / ถูกระงับสิทธิ์ ({pendingUsers.length})
                  </p>
                  <div className="divide-y divide-amber-200/70">
                    {pendingUsers.map((member) => (
                      <div
                        key={member.user_id}
                        className="py-2.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {member.full_name}
                          </p>
                          <p className="text-xs text-slate-600">
                            {isInternalStaffEmail(member.email) ? (
                              <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 font-mono font-semibold text-amber-900">
                                ID: {formatLoginIdentifier(member.email)}
                              </span>
                            ) : (
                              member.email || member.user_id
                            )}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            disabled={saving}
                            value={member.role}
                            onChange={(e) =>
                              void onUpdateStaffUser(member.user_id, {
                                role: e.target.value as AdminRole,
                              })
                            }
                            className="rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                          >
                            <option value="staff">ช่าง (staff)</option>
                            <option value="admin">ผู้ดูแล (admin)</option>
                            <option value="owner">เจ้าของอู่ (owner)</option>
                          </select>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void onUpdateStaffUser(member.user_id, {
                                is_active: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            อนุมัติเข้าใช้งาน
                          </button>
                          {isAdminApiConfigured ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void onDeleteStaffUser(member)}
                              title="ปฏิเสธและลบบัญชี"
                              className="inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              ลบ
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* รายชื่อผู้ใช้งานที่เปิดใช้งานอยู่ */}
              <div className="divide-y divide-slate-100">
                {activeUsers.map((member) => {
                  const isSelf = member.user_id === profile.userId;
                  const isEditing = editingUserId === member.user_id;
                  return (
                    <div key={member.user_id} className="py-3 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {member.full_name}{" "}
                            {isSelf ? (
                              <span className="text-xs font-normal text-orange-600">
                                (คุณ)
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-500">
                            {isInternalStaffEmail(member.email) ? (
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-700">
                                ID: {formatLoginIdentifier(member.email)}
                              </span>
                            ) : (
                              member.email || member.user_id
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            disabled={isSelf || saving}
                            value={member.role}
                            onChange={(e) =>
                              void onUpdateStaffUser(member.user_id, {
                                role: e.target.value as AdminRole,
                              })
                            }
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                          >
                            <option value="owner">เจ้าของอู่ (owner)</option>
                            <option value="admin">ผู้ดูแล (admin)</option>
                            <option value="staff">ช่าง (staff)</option>
                          </select>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              if (isEditing) {
                                setEditingUserId(null);
                                setEditUserName("");
                                setEditUserPassword("");
                              } else {
                                setEditingUserId(member.user_id);
                                setEditUserName(member.full_name);
                                setEditUserPassword("");
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            แก้ไข / รหัสผ่าน
                          </button>

                          <button
                            type="button"
                            disabled={isSelf || saving}
                            onClick={() =>
                              void onUpdateStaffUser(member.user_id, {
                                is_active: false,
                              })
                            }
                            className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
                          >
                            ระงับสิทธิ์
                          </button>

                          {!isSelf && isAdminApiConfigured ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void onDeleteStaffUser(member)}
                              title="ลบบัญชีถาวร"
                              className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              ชื่อ-นามสกุล
                            </label>
                            <input
                              type="text"
                              value={editUserName}
                              onChange={(e) => setEditUserName(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)
                            </label>
                            <input
                              type="text"
                              value={editUserPassword}
                              onChange={(e) =>
                                setEditUserPassword(e.target.value)
                              }
                              disabled={!isAdminApiConfigured}
                              placeholder={
                                isAdminApiConfigured
                                  ? `อย่างน้อย ${MIN_PASSWORD_LENGTH} ตัว (เช่น 123456)`
                                  : "ต้องตั้งค่า SUPABASE_SECRET_KEY"
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleSaveEditUser(member)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(null);
                                setEditUserName("");
                                setEditUserPassword("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  พนักงานสามารถกด{" "}
                  <strong className="text-slate-900">
                    &quot;สมัครบัญชีพนักงานใหม่&quot;
                  </strong>{" "}
                  ได้ที่หน้า Login แล้วรายชื่อจะเด้งมาให้เจ้าของอู่กดอนุมัติในกล่องด้านบนอัตโนมัติ
                </span>
              </div>
            </section>
          ) : null}

          {/* Owner Role Permission Matrix */}
          {isOwner && safeSubTab === "permissions" ? (
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      กำหนดสิทธิ์ตามตำแหน่ง (ผู้ดูแล / ช่าง)
                    </h3>
                    <p className="text-xs text-slate-500">
                      ติ๊กเปิด-ปิดสิ่งที่อนุญาตให้แต่ละตำแหน่งเห็นและทำได้
                      (เจ้าของอู่เข้าถึงได้ทุกส่วนเสมอ)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setPermDraft(DEFAULT_ROLE_PERMISSIONS)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    คืนค่าเริ่มต้น
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSubmitRolePermissions()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่าสิทธิ์"}
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {PERMISSION_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="rounded-2xl border border-slate-200 overflow-hidden"
                  >
                    <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-slate-900">
                          {group.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {group.description}
                        </p>
                      </div>
                      <div className="hidden sm:grid grid-cols-2 gap-4 text-center w-44 shrink-0 text-[11px] font-bold text-slate-600">
                        <span>ผู้ดูแล (Admin)</span>
                        <span>ช่าง (Staff)</span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 bg-white">
                      {group.items.map((item) => {
                        const adminChecked = permDraft.admin[item.key];
                        const staffChecked = permDraft.staff[item.key];
                        const staffLocked =
                          item.key === "delete_records" ||
                          item.key === "manage_settings";

                        return (
                          <div
                            key={item.key}
                            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold text-slate-900">
                                  {item.label}
                                </p>
                                {item.sensitive ? (
                                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-inset ring-rose-200">
                                    ข้อมูลสำคัญ
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {item.description}
                              </p>
                            </div>

                            <div className="grid grid-cols-2 gap-4 sm:w-44 shrink-0">
                              <label className="flex sm:flex-col items-center justify-center gap-2 sm:gap-1 cursor-pointer select-none rounded-xl border border-slate-200 sm:border-0 px-3 py-2 sm:p-0 bg-slate-50/70 sm:bg-transparent">
                                <span className="sm:hidden text-xs font-semibold text-slate-700">
                                  ผู้ดูแล
                                </span>
                                <input
                                  type="checkbox"
                                  checked={adminChecked}
                                  onChange={() =>
                                    toggleRolePermission("admin", item.key)
                                  }
                                  className="h-4.5 w-4.5 rounded accent-orange-600 cursor-pointer"
                                />
                              </label>

                              <div className="flex sm:flex-col items-center justify-center gap-2 sm:gap-1 rounded-xl border border-slate-200 sm:border-0 px-3 py-2 sm:p-0 bg-slate-50/70 sm:bg-transparent">
                                <span className="sm:hidden text-xs font-semibold text-slate-700">
                                  ช่าง
                                </span>
                                {staffLocked ? (
                                  <span
                                    title="ถูกบล็อกระดับฐานข้อมูล Postgres ห้ามช่างใช้งานส่วนนี้"
                                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500"
                                  >
                                    <Lock className="h-3 w-3" />
                                    ล็อก
                                  </span>
                                ) : (
                                  <input
                                    type="checkbox"
                                    checked={staffChecked}
                                    onChange={() =>
                                      toggleRolePermission("staff", item.key)
                                    }
                                    className="h-4.5 w-4.5 rounded accent-indigo-600 cursor-pointer"
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
    </div>
  );
}
