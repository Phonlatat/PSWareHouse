"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Wrench,
  Boxes,
  ClipboardCheck,
  History,
  Plus,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Cloud,
  ShoppingCart,
  FileSpreadsheet,
  Car,
  BarChart3,
  Settings,
  MoreHorizontal,
  X,
} from "lucide-react";
import type {
  AdminProfile,
  AdminRole,
  Category,
  JobOrder,
  JobOrderFormInput,
  MovementType,
  Part,
  PartFormInput,
  ShopSettings,
  StaffUser,
  StockActionInput,
  StockMovement,
  Supplier,
} from "@/types/inventory";
import { createClient } from "@/lib/supabase/client";
import {
  canDeleteRecords,
  canManageSettings,
  canViewCost,
  getRoleLabel,
} from "@/lib/permissions";
import { getStockStatus } from "@/lib/format";
import { InventoryView } from "./InventoryView";
import { StockCountView } from "./StockCountView";
import { ReorderView } from "./ReorderView";
import { HistoryView } from "./HistoryView";
import { JobOrdersView } from "./JobOrdersView";
import { VehicleHistoryView } from "./VehicleHistoryView";
import { ReportsView } from "./ReportsView";
import { SettingsView } from "./SettingsView";
import { PartFormModal } from "./PartFormModal";
import { StockMovementModal } from "./StockMovementModal";
import { JobOrderModal } from "./JobOrderModal";
import { JobReceiptModal } from "./JobReceiptModal";

type ActiveTab =
  | "inventory"
  | "count"
  | "reorder"
  | "history"
  | "jobs"
  | "vehicles"
  | "reports"
  | "settings";

interface AdminDashboardProps {
  profile: AdminProfile;
  initialCategories: Category[];
  initialSuppliers: Supplier[];
  initialParts: Part[];
  initialMovements: StockMovement[];
  initialJobs: JobOrder[];
  initialSettings: ShopSettings;
  initialStaffUsers: StaffUser[];
}

interface ToastState {
  type: "success" | "error";
  message: string;
}

export function AdminDashboard({
  profile,
  initialCategories,
  initialSuppliers,
  initialParts,
  initialMovements,
  initialJobs,
  initialSettings,
  initialStaffUsers,
}: AdminDashboardProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("inventory");
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const allowCost = canViewCost(profile.role);
  const allowDelete = canDeleteRecords(profile.role);
  const allowSettings = canManageSettings(profile.role);

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [suppliers, setSuppliers] = useState<Supplier[]>(initialSuppliers);
  const [parts, setParts] = useState<Part[]>(initialParts);
  const [movements, setMovements] = useState<StockMovement[]>(initialMovements);
  const [jobs, setJobs] = useState<JobOrder[]>(initialJobs);
  const [settings, setSettings] = useState<ShopSettings>(initialSettings);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>(initialStaffUsers);

  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Modals
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<Part | null>(null);

  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementPart, setMovementPart] = useState<Part | null>(null);
  const [movementInitialType, setMovementInitialType] =
    useState<MovementType>("in");

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobOrder | null>(null);
  const [receiptJob, setReceiptJob] = useState<JobOrder | null>(null);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const lowStockCount = useMemo(
    () =>
      parts.filter((p) => getStockStatus(p.quantity, p.min_stock) !== "normal")
        .length,
    [parts]
  );

  const refreshFromSupabase = useCallback(async () => {
    setRefreshing(true);
    try {
      const supabase = createClient();
      const [catRes, supRes, partRes, movRes, jobRes, settingRes, staffRes] =
        await Promise.all([
          supabase
            .from("categories")
            .select("id, name, slug, sort_order")
            .order("sort_order", { ascending: true }),
          supabase
            .from("suppliers")
            .select("id, name, phone, line_id, address, notes, is_active")
            .eq("is_active", true)
            .order("name", { ascending: true }),
          supabase
            .from("parts")
            .select("*")
            .eq("is_active", true)
            .order("updated_at", { ascending: false }),
          supabase
            .from("stock_movements")
            .select(
              "id, part_id, movement_type, quantity_change, quantity_before, quantity_after, unit_cost, reference_no, note, created_by_name, created_at, parts(name, sku, unit)"
            )
            .order("created_at", { ascending: false })
            .limit(200),
          supabase
            .from("job_orders")
            .select("*, job_order_items(*)")
            .order("created_at", { ascending: false })
            .limit(100),
          supabase.from("shop_settings").select("*").eq("id", 1).maybeSingle(),
          profile.role === "owner"
            ? supabase
                .from("admin_users")
                .select("user_id, email, full_name, role, is_active, created_at")
                .order("created_at", { ascending: true })
            : Promise.resolve({ data: null, error: null }),
        ]);

      if (catRes.error) throw catRes.error;
      if (supRes.error) throw supRes.error;
      if (partRes.error) throw partRes.error;
      if (movRes.error) throw movRes.error;
      if (jobRes.error) throw jobRes.error;

      setCategories((catRes.data ?? []) as Category[]);
      setSuppliers((supRes.data ?? []) as Supplier[]);
      setParts((partRes.data ?? []) as Part[]);
      setMovements(
        (movRes.data ?? []).map((row) => {
          const joined = Array.isArray(row.parts) ? row.parts[0] : row.parts;
          return {
            id: row.id,
            part_id: row.part_id,
            part_name: joined?.name,
            part_sku: joined?.sku,
            part_unit: joined?.unit,
            movement_type: row.movement_type as MovementType,
            quantity_change: row.quantity_change,
            quantity_before: row.quantity_before,
            quantity_after: row.quantity_after,
            unit_cost: row.unit_cost,
            reference_no: row.reference_no,
            note: row.note,
            created_by_name: row.created_by_name,
            created_at: row.created_at,
          };
        })
      );
      setJobs(
        (jobRes.data ?? []).map((row) => ({
          id: row.id,
          job_no: row.job_no,
          license_plate: row.license_plate,
          vehicle_model: row.vehicle_model,
          mileage: row.mileage,
          customer_name: row.customer_name,
          customer_phone: row.customer_phone,
          symptom: row.symptom,
          mechanic_name: row.mechanic_name,
          labor_cost: Number(row.labor_cost),
          discount: Number(row.discount),
          status: row.status,
          stock_deducted: row.stock_deducted,
          notes: row.notes,
          created_by_name: row.created_by_name,
          created_at: row.created_at,
          updated_at: row.updated_at,
          items: Array.isArray(row.job_order_items) ? row.job_order_items : [],
        }))
      );
      if (settingRes.data) {
        setSettings({
          shop_name: settingRes.data.shop_name,
          shop_phone: settingRes.data.shop_phone,
          shop_address: settingRes.data.shop_address,
          line_enabled: settingRes.data.line_enabled,
          line_target_id: settingRes.data.line_target_id,
          notify_on_low_stock: settingRes.data.notify_on_low_stock,
          daily_summary_time: settingRes.data.daily_summary_time,
        });
      }
      if (staffRes.data) {
        setStaffUsers(staffRes.data as StaffUser[]);
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "โหลดข้อมูลจาก Supabase ไม่สำเร็จ"
      );
    } finally {
      setRefreshing(false);
    }
  }, [profile.role, showToast]);

  // ========== PARTS CRUD ==========
  async function handleSavePart(values: PartFormInput, editingPartId?: number) {
    setSaving(true);
    try {
      const supabase = createClient();
      if (editingPartId) {
        const updatePayload: Record<string, unknown> = {
          sku: values.sku,
          name: values.name,
          brand: values.brand,
          vehicle_model: values.vehicle_model,
          category_id: values.category_id,
          supplier_id: values.supplier_id,
          image_url: values.image_url,
          unit: values.unit,
          min_stock: values.min_stock,
          sell_price: values.sell_price,
          location: values.location,
          notes: values.notes,
        };
        if (allowCost) {
          updatePayload.cost_price = values.cost_price;
        }
        const { error } = await supabase
          .from("parts")
          .update(updatePayload)
          .eq("id", editingPartId);

        if (error) {
          if (error.code === "23505") {
            throw new Error("รหัส SKU นี้ถูกใช้งานแล้ว");
          }
          throw error;
        }
        showToast("success", `อัปเดต "${values.name}" เรียบร้อยแล้ว`);
      } else {
        const { data: inserted, error } = await supabase
          .from("parts")
          .insert({
            sku: values.sku,
            name: values.name,
            brand: values.brand,
            vehicle_model: values.vehicle_model,
            category_id: values.category_id,
            supplier_id: values.supplier_id,
            image_url: values.image_url,
            unit: values.unit,
            quantity: 0,
            min_stock: values.min_stock,
            cost_price: allowCost ? values.cost_price : 0,
            sell_price: values.sell_price,
            location: values.location,
            notes: values.notes,
            last_counted_at: new Date().toISOString(),
          })
          .select("id")
          .single();

        if (error) {
          if (error.code === "23505") {
            throw new Error("รหัส SKU นี้ถูกใช้งานแล้ว");
          }
          throw error;
        }

        if (values.quantity > 0 && inserted?.id) {
          const { error: rpcError } = await supabase.rpc(
            "record_stock_movement",
            {
              p_part_id: inserted.id,
              p_movement_type: "in",
              p_quantity: values.quantity,
              p_unit_cost: allowCost ? values.cost_price : null,
              p_reference_no: "INIT",
              p_note: "ยอดตั้งต้นเมื่อเพิ่มรายการอะไหล่ใหม่",
            }
          );
          if (rpcError) throw rpcError;
        }
        showToast("success", `เพิ่ม "${values.name}" เข้าคลังแล้ว`);
      }

      await refreshFromSupabase();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePart(part: Part) {
    if (!allowDelete) return;
    const confirmed = window.confirm(
      `ต้องการลบรายการ "${part.name}" (${part.sku}) ออกจากคลังสต๊อกหรือไม่?`
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("parts")
        .update({ is_active: false })
        .eq("id", part.id);
      if (error) throw error;

      showToast("success", `ลบ "${part.name}" เรียบร้อยแล้ว`);
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "ลบรายการไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  // ========== STOCK MOVEMENTS ==========
  async function handleStockMovements(actions: StockActionInput[]) {
    if (actions.length === 0) return;
    setSaving(true);
    try {
      const supabase = createClient();
      for (const action of actions) {
        const { error } = await supabase.rpc("record_stock_movement", {
          p_part_id: action.partId,
          p_movement_type: action.movementType,
          p_quantity: action.quantity,
          p_unit_cost: allowCost ? (action.unitCost ?? null) : null,
          p_reference_no: action.referenceNo,
          p_note: action.note,
        });
        if (error) throw error;
      }

      showToast(
        "success",
        actions.length === 1
          ? "อัปเดตยอดสต๊อกเรียบร้อยแล้ว"
          : `บันทึกยอดนับสต๊อก ${actions.length} รายการเรียบร้อยแล้ว`
      );
      await refreshFromSupabase();
    } finally {
      setSaving(false);
    }
  }

  // ========== JOB ORDERS ==========
  async function handleSaveJob(
    input: JobOrderFormInput,
    editingJobId?: number
  ) {
    setSaving(true);
    try {
      const supabase = createClient();
      if (editingJobId) {
        const target = jobs.find((j) => j.id === editingJobId);
        const { error: updErr } = await supabase
          .from("job_orders")
          .update({
            license_plate: input.license_plate,
            vehicle_model: input.vehicle_model,
            mileage: input.mileage,
            customer_name: input.customer_name,
            customer_phone: input.customer_phone,
            symptom: input.symptom,
            mechanic_name: input.mechanic_name,
            labor_cost: input.labor_cost,
            discount: input.discount,
            status: input.status,
            notes: input.notes,
          })
          .eq("id", editingJobId);
        if (updErr) throw updErr;

        if (!target?.stock_deducted) {
          const { error: delErr } = await supabase
            .from("job_order_items")
            .delete()
            .eq("job_order_id", editingJobId);
          if (delErr) throw delErr;

          if (input.items.length > 0) {
            const { error: itemsErr } = await supabase
              .from("job_order_items")
              .insert(
                input.items.map((item) => ({
                  job_order_id: editingJobId,
                  ...item,
                }))
              );
            if (itemsErr) throw itemsErr;
          }
        }
        showToast("success", "อัปเดตใบงานซ่อมเรียบร้อยแล้ว");
      } else {
        // ให้ Postgres trigger (job_order_no_seq) สร้างเลขใบงานที่ไม่ซ้ำอัตโนมัติ
        const { data: insertedJob, error: insErr } = await supabase
          .from("job_orders")
          .insert({
            job_no: "",
            license_plate: input.license_plate,
            vehicle_model: input.vehicle_model,
            mileage: input.mileage,
            customer_name: input.customer_name,
            customer_phone: input.customer_phone,
            symptom: input.symptom,
            mechanic_name: input.mechanic_name,
            labor_cost: input.labor_cost,
            discount: input.discount,
            status: input.status,
            notes: input.notes,
            created_by: profile.userId,
            created_by_name: profile.fullName,
          })
          .select("id, job_no")
          .single();
        if (insErr) throw insErr;

        if (input.items.length > 0 && insertedJob?.id) {
          const { error: itemsErr } = await supabase
            .from("job_order_items")
            .insert(
              input.items.map((item) => ({
                job_order_id: insertedJob.id,
                ...item,
              }))
            );
          if (itemsErr) throw itemsErr;
        }
        showToast(
          "success",
          `สร้างใบงาน ${insertedJob?.job_no ?? ""} เรียบร้อยแล้ว`
        );
      }

      await refreshFromSupabase();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeductJobStock(job: JobOrder) {
    const confirmed = window.confirm(
      `ยืนยันเบิกอะไหล่และตัดสต๊อกอัตโนมัติสำหรับใบงาน ${job.job_no} (ทะเบียน ${job.license_plate}) ใช่หรือไม่?`
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("deduct_job_order_stock", {
        p_job_order_id: job.id,
      });
      if (error) throw error;

      showToast("success", `ตัดสต๊อกใบงาน ${job.job_no} เรียบร้อยแล้ว`);
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "ตัดสต๊อกใบงานไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkJobCompleted(job: JobOrder) {
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("job_orders")
        .update({ status: "completed" })
        .eq("id", job.id);
      if (error) throw error;
      showToast("success", `ปิดงานซ่อม ${job.job_no} เรียบร้อยแล้ว`);
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "อัปเดตสถานะไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  // ========== CATEGORIES, SUPPLIERS, SETTINGS & USERS ==========
  async function handleAddCategory(name: string) {
    setSaving(true);
    try {
      const slug = `cat-${Date.now().toString(36)}`;
      const supabase = createClient();
      const { error } = await supabase.from("categories").insert({
        name,
        slug,
        sort_order: categories.length + 1,
      });
      if (error) throw error;
      showToast("success", `เพิ่มหมวดหมู่ "${name}" แล้ว`);
      await refreshFromSupabase();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCategory(cat: Category) {
    if (!window.confirm(`ต้องการลบหมวดหมู่ "${cat.name}" หรือไม่?`)) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", cat.id);
      if (error) throw error;
      showToast("success", `ลบหมวดหมู่ "${cat.name}" แล้ว`);
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "ลบหมวดหมู่ไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSupplier(input: Omit<Supplier, "id" | "is_active">) {
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("suppliers").insert(input);
      if (error) throw error;
      showToast("success", `เพิ่มร้าน "${input.name}" แล้ว`);
      await refreshFromSupabase();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSupplier(sup: Supplier) {
    if (!window.confirm(`ต้องการลบร้าน "${sup.name}" หรือไม่?`)) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("suppliers")
        .update({ is_active: false })
        .eq("id", sup.id);
      if (error) throw error;
      showToast("success", `ลบร้าน "${sup.name}" แล้ว`);
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "ลบร้านค้าไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSettings(next: ShopSettings) {
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("shop_settings").upsert({
        id: 1,
        ...next,
      });
      if (error) throw error;
      setSettings(next);
      showToast("success", "บันทึกข้อมูลร้านและการตั้งค่า LINE แล้ว");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStaffUser(
    userId: string,
    patch: { role?: AdminRole; is_active?: boolean }
  ) {
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("admin_users")
        .update(patch)
        .eq("user_id", userId);
      if (error) throw error;
      showToast("success", "อัปเดตสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว");
      await refreshFromSupabase();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "อัปเดตสิทธิ์ผู้ใช้งานไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const inventoryNav = [
    { id: "inventory" as const, label: "สต๊อกอะไหล่", icon: Boxes },
    { id: "count" as const, label: "เดินนับสต๊อกด่วน", icon: ClipboardCheck },
    {
      id: "reorder" as const,
      label: "รายการต้องสั่งซื้อ",
      icon: ShoppingCart,
      badge: lowStockCount,
    },
    { id: "history" as const, label: "ประวัติรับเข้า-เบิกออก", icon: History },
  ];

  const garageNav = [
    {
      id: "jobs" as const,
      label: "ใบงานซ่อม / เสนอราคา",
      icon: FileSpreadsheet,
    },
    { id: "vehicles" as const, label: "ประวัติรถลูกค้า", icon: Car },
    { id: "reports" as const, label: "รายงานประจำเดือน", icon: BarChart3 },
    {
      id: "settings" as const,
      label: allowSettings ? "ตั้งค่าระบบ / ผู้ใช้" : "บัญชี / รหัสผ่าน",
      icon: Settings,
    },
  ];

  const pageTitleMap: Record<ActiveTab, string> = {
    inventory: "จัดการสต๊อกอะไหล่",
    count: "เดินนับสต๊อกด่วน",
    reorder: "รายการอะไหล่ต้องสั่งซื้อ",
    history: "ประวัติรับเข้า-เบิกออก",
    jobs: "ใบงานซ่อม / ใบเสนอราคา",
    vehicles: "ประวัติรถลูกค้าตามทะเบียน",
    reports: "รายงานสรุปประจำเดือน",
    settings: allowSettings ? "ตั้งค่าระบบและผู้ใช้งาน" : "บัญชีและรหัสผ่าน",
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-950 text-white border-r border-slate-800">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800/80">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 shadow-md shadow-orange-600/30">
            <Wrench className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-orange-400">
              PS WAREHOUSE
            </p>
            <h1 className="text-base font-bold truncate">
              {settings.shop_name || "อู่ ป.เซอร์วิส"}
            </h1>
          </div>
        </div>

        <div className="px-4 pt-4 pb-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingPart(null);
              setPartModalOpen(true);
            }}
            className="flex items-center justify-center gap-1 rounded-xl bg-orange-600 px-2.5 py-2.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            เพิ่มอะไหล่
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingJob(null);
              setJobModalOpen(true);
            }}
            className="flex items-center justify-center gap-1 rounded-xl bg-white/10 px-2.5 py-2.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            <Wrench className="h-3.5 w-3.5 text-orange-400" />
            เปิดใบงาน
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              คลังอะไหล่
            </p>
            {inventoryNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                    isActive
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-orange-400" : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              งานซ่อมและบริหารอู่
            </p>
            {garageNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                    isActive
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-orange-400" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-slate-800/80 p-4 space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300">
            <Cloud className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Supabase Cloud Connected</span>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {profile.fullName}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {getRoleLabel(profile.role)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="ออกจากระบบ"
              className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-68 min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-600 text-white">
                <Wrench className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="lg:hidden text-[11px] font-semibold text-orange-600 leading-none">
                  {settings.shop_name || "อู่ ป.เซอร์วิส"} •{" "}
                  {profile.role === "staff" ? "ช่าง" : profile.role.toUpperCase()}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {pageTitleMap[activeTab]}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshFromSupabase}
                disabled={refreshing}
                title="รีเฟรชข้อมูล"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title="ออกจากระบบ"
                className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {activeTab === "inventory" ? (
            <InventoryView
              parts={parts}
              categories={categories}
              suppliers={suppliers}
              movements={movements}
              canViewCost={allowCost}
              canDelete={allowDelete}
              onAddPart={() => {
                setEditingPart(null);
                setPartModalOpen(true);
              }}
              onEditPart={(part) => {
                setEditingPart(part);
                setPartModalOpen(true);
              }}
              onDeletePart={handleDeletePart}
              onStockAction={(part, type) => {
                setMovementPart(part);
                setMovementInitialType(type);
                setMovementModalOpen(true);
              }}
            />
          ) : activeTab === "count" ? (
            <StockCountView
              parts={parts}
              categories={categories}
              saving={saving}
              onSaveCountBatch={handleStockMovements}
            />
          ) : activeTab === "reorder" ? (
            <ReorderView
              parts={parts}
              suppliers={suppliers}
              settings={settings}
              canViewCost={allowCost}
              onQuickStockIn={(part) => {
                setMovementPart(part);
                setMovementInitialType("in");
                setMovementModalOpen(true);
              }}
              onNotifyToast={showToast}
            />
          ) : activeTab === "history" ? (
            <HistoryView movements={movements} />
          ) : activeTab === "jobs" ? (
            <JobOrdersView
              jobs={jobs}
              canViewCost={allowCost}
              saving={saving}
              onCreateJob={() => {
                setEditingJob(null);
                setJobModalOpen(true);
              }}
              onEditJob={(job) => {
                setEditingJob(job);
                setJobModalOpen(true);
              }}
              onDeductStock={handleDeductJobStock}
              onMarkCompleted={handleMarkJobCompleted}
              onPrintReceipt={(job) => setReceiptJob(job)}
            />
          ) : activeTab === "vehicles" ? (
            <VehicleHistoryView
              jobs={jobs}
              onPrintReceipt={(job) => setReceiptJob(job)}
            />
          ) : activeTab === "reports" ? (
            <ReportsView
              parts={parts}
              movements={movements}
              jobs={jobs}
              canViewCost={allowCost}
              onNotifyToast={showToast}
            />
          ) : (
            <SettingsView
              profile={profile}
              categories={categories}
              suppliers={suppliers}
              staffUsers={staffUsers}
              settings={settings}
              canManageSettings={allowSettings}
              saving={saving}
              onAddCategory={handleAddCategory}
              onDeleteCategory={handleDeleteCategory}
              onAddSupplier={handleAddSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onSaveSettings={handleSaveSettings}
              onUpdateStaffUser={handleUpdateStaffUser}
              onNotifyToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="เมนูหลักมือถือ"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 items-center px-1 pt-1.5">
          {[
            { id: "inventory" as const, label: "สต๊อก", icon: Boxes },
            { id: "jobs" as const, label: "ใบงาน", icon: FileSpreadsheet },
            { id: "count" as const, label: "นับยอด", icon: ClipboardCheck },
            {
              id: "reorder" as const,
              label: "สั่งซื้อ",
              icon: ShoppingCart,
              badge: lowStockCount,
            },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMoreOpen(false);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                  isActive ? "text-orange-600" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute top-0.5 right-3 rounded-full bg-rose-600 px-1.5 text-[9px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
              mobileMoreOpen ||
              activeTab === "history" ||
              activeTab === "vehicles" ||
              activeTab === "reports" ||
              activeTab === "settings"
                ? "text-orange-600"
                : "text-slate-500"
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>เพิ่มเติม</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMoreOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-40 flex items-end bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 pb-24 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <p className="text-sm font-bold text-slate-900">
                เมนูเพิ่มเติม — {settings.shop_name || "อู่ ป.เซอร์วิส"}
              </p>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: "history" as const, label: "ประวัติสต๊อก", icon: History },
                { id: "vehicles" as const, label: "ประวัติรถลูกค้า", icon: Car },
                {
                  id: "reports" as const,
                  label: "รายงานประจำเดือน",
                  icon: BarChart3,
                },
                {
                  id: "settings" as const,
                  label: allowSettings ? "ตั้งค่าระบบ / ผู้ใช้" : "บัญชี / รหัสผ่าน",
                  icon: Settings,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-xs font-semibold cursor-pointer ${
                      activeTab === item.id
                        ? "border-orange-500 bg-orange-50 text-orange-700"
                        : "border-slate-200 bg-slate-50 text-slate-800"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Modals */}
      <PartFormModal
        open={partModalOpen}
        editingPart={editingPart}
        categories={categories}
        suppliers={suppliers}
        canViewCost={allowCost}
        saving={saving}
        onClose={() => setPartModalOpen(false)}
        onSubmit={handleSavePart}
      />

      <StockMovementModal
        open={movementModalOpen}
        part={movementPart}
        initialType={movementInitialType}
        canViewCost={allowCost}
        saving={saving}
        onClose={() => setMovementModalOpen(false)}
        onSubmit={(input) => handleStockMovements([input])}
      />

      <JobOrderModal
        open={jobModalOpen}
        editingJob={editingJob}
        parts={parts}
        canViewCost={allowCost}
        saving={saving}
        onClose={() => setJobModalOpen(false)}
        onSubmit={handleSaveJob}
      />

      <JobReceiptModal
        job={receiptJob}
        settings={settings}
        onClose={() => setReceiptJob(null)}
      />

      {/* Toast Feedback */}
      {toast ? (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-50 flex justify-center sm:justify-end pointer-events-none">
          <div
            role="status"
            className={`pointer-events-auto inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${
              toast.type === "success"
                ? "bg-slate-900 text-white"
                : "bg-rose-600 text-white"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-white shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
