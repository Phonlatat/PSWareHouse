"use client";

import { useEffect, useState, type FormEvent } from "react";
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
} from "lucide-react";
import type {
  AdminProfile,
  AdminRole,
  Category,
  ShopSettings,
  StaffUser,
  Supplier,
} from "@/types/inventory";
import { createClient } from "@/lib/supabase/client";
import { getRoleLabel } from "@/lib/permissions";

interface SettingsViewProps {
  profile: AdminProfile;
  categories: Category[];
  suppliers: Supplier[];
  staffUsers: StaffUser[];
  settings: ShopSettings;
  canManageSettings: boolean;
  saving: boolean;
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (cat: Category) => Promise<void>;
  onAddSupplier: (input: Omit<Supplier, "id" | "is_active">) => Promise<void>;
  onDeleteSupplier: (sup: Supplier) => Promise<void>;
  onSaveSettings: (next: ShopSettings) => Promise<void>;
  onUpdateStaffUser: (
    userId: string,
    patch: { role?: AdminRole; is_active?: boolean }
  ) => Promise<void>;
  onNotifyToast: (type: "success" | "error", message: string) => void;
}

export function SettingsView({
  profile,
  categories,
  suppliers,
  staffUsers,
  settings,
  canManageSettings,
  saving,
  onAddCategory,
  onDeleteCategory,
  onAddSupplier,
  onDeleteSupplier,
  onSaveSettings,
  onUpdateStaffUser,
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
  const [testingLine, setTestingLine] = useState(false);

  // Change Password form (ใช้ได้กับทุกคนที่ล็อกอิน)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    setShopForm(settings);
  }, [settings]);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      onNotifyToast("error", "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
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
    <div className="space-y-6">
      {/* Account & Change Password (ทุกคนเปลี่ยนรหัสผ่านตัวเองได้) */}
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
              {profile.fullName} ({profile.email}) • {getRoleLabel(profile.role)}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleChangePassword}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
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
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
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

      {canManageSettings ? (
        <>
          {/* Shop Info & LINE Alerts */}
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

          {/* Owner User Management */}
          {profile.role === "owner" ? (
            <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    จัดการบัญชีผู้ใช้งานในอู่ ({staffUsers.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    เจ้าของอู่สามารถปรับระดับสิทธิ์หรือระงับสิทธิ์ช่างที่ลาออกได้ทันที
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {staffUsers.map((member) => {
                  const isSelf = member.user_id === profile.userId;
                  return (
                    <div
                      key={member.user_id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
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
                          {member.email || member.user_id}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          disabled={isSelf || saving}
                          value={member.role}
                          onChange={(e) =>
                            onUpdateStaffUser(member.user_id, {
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
                          disabled={isSelf || saving}
                          onClick={() =>
                            onUpdateStaffUser(member.user_id, {
                              is_active: !member.is_active,
                            })
                          }
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer ${
                            member.is_active
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                          }`}
                        >
                          {member.is_active ? "เปิดใช้งาน" : "ระงับสิทธิ์"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-900 p-3.5 text-xs text-slate-300 space-y-1">
                <p className="font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-orange-400" />
                  วิธีเพิ่มบัญชีพนักงาน / ช่างใหม่:
                </p>
                <p>
                  1) สร้างผู้ใช้ใน Supabase Dashboard → Authentication → Users
                  2) นำ User UID มารัน SQL:{" "}
                  <code className="text-orange-300 font-mono">
                    insert into public.admin_users (user_id, email, full_name,
                    role) values (&apos;UID&apos;, &apos;staff@shop.com&apos;,
                    &apos;ช่างต้น&apos;, &apos;staff&apos;);
                  </code>
                </p>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
