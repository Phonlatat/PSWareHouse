import { redirect } from "next/navigation";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getSupabaseAdminConfig } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_ROLE_PERMISSIONS,
  getEffectivePermissions,
  normalizeRolePermissions,
} from "@/lib/permissions";
import type {
  AdminProfile,
  Category,
  JobOrder,
  MovementType,
  Part,
  ShopSettings,
  StaffUser,
  StockMovement,
  Supplier,
} from "@/types/inventory";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

const FALLBACK_SETTINGS: ShopSettings = {
  shop_name: "อู่ ป.เซอร์วิส",
  shop_phone: "",
  shop_address: "",
  line_enabled: false,
  line_target_id: "",
  notify_on_low_stock: true,
  daily_summary_time: "18:00",
  role_permissions: DEFAULT_ROLE_PERMISSIONS,
};

export default async function HomePage() {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    redirect("/login");
  }

  const supabase = await createClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // ขั้นที่ 1: โหลดสิทธิ์ผู้ใช้ + การตั้งค่าร้าน (1 แถวต่อตาราง) เพื่อตรวจสิทธิ์ก่อนยิง query ใหญ่
  const [adminRes, settingRes] = await Promise.all([
    supabase
      .from("admin_users")
      .select("user_id, full_name, role, is_active")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("shop_settings")
      .select(
        "shop_name, shop_phone, shop_address, line_enabled, line_target_id, notify_on_low_stock, daily_summary_time, role_permissions"
      )
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (!adminRes.data || !adminRes.data.is_active) {
    redirect("/login?unauthorized=1");
  }

  const profile: AdminProfile = {
    userId: user.id,
    email: user.email ?? "",
    fullName: adminRes.data.full_name,
    role: adminRes.data.role as AdminProfile["role"],
  };

  const rolePermissions = normalizeRolePermissions(
    settingRes.data?.role_permissions
  );
  const perms = getEffectivePermissions(profile.role, rolePermissions);

  const needSuppliers = perms.view_reorder || perms.manage_settings;
  const needMovements = perms.view_history || perms.view_reports;
  const needJobs = perms.view_jobs || perms.view_reports;
  const isOwner = profile.role === "owner";

  // ขั้นที่ 2: โหลดเฉพาะตารางและคอลัมน์ที่ตำแหน่งนี้มีสิทธิ์เข้าถึงเท่านั้น
  const partsSelect = perms.view_cost
    ? "id, sku, name, brand, vehicle_model, category_id, supplier_id, image_url, unit, quantity, min_stock, cost_price, sell_price, location, notes, is_active, last_counted_at, created_at, updated_at"
    : "id, sku, name, brand, vehicle_model, category_id, supplier_id, image_url, unit, quantity, min_stock, sell_price, location, notes, is_active, last_counted_at, created_at, updated_at";

  const [catRes, supRes, partRes, movRes, jobRes, staffRes] = await Promise.all(
    [
      supabase
        .from("categories")
        .select("id, name, slug, sort_order")
        .order("sort_order", { ascending: true }),
      needSuppliers
        ? supabase
            .from("suppliers")
            .select("id, name, phone, line_id, address, notes, is_active")
            .eq("is_active", true)
            .order("name", { ascending: true })
        : Promise.resolve({ data: [] as Supplier[] }),
      supabase
        .from("parts")
        .select(partsSelect)
        .eq("is_active", true)
        .order("updated_at", { ascending: false }),
      needMovements
        ? supabase
            .from("stock_movements")
            .select(
              perms.view_cost
                ? "id, part_id, movement_type, quantity_change, quantity_before, quantity_after, unit_cost, reference_no, note, created_by_name, created_at, parts(name, sku, unit)"
                : "id, part_id, movement_type, quantity_change, quantity_before, quantity_after, reference_no, note, created_by_name, created_at, parts(name, sku, unit)"
            )
            .order("created_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [] }),
      needJobs
        ? supabase
            .from("job_orders")
            .select(
              "id, job_no, license_plate, vehicle_model, mileage, customer_name, customer_phone, symptom, mechanic_name, labor_cost, discount, status, stock_deducted, notes, created_by_name, created_at, updated_at, job_order_items(id, job_order_id, part_id, part_name, part_sku, part_unit, quantity, unit_cost, unit_price)"
            )
            .order("created_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [] }),
      isOwner
        ? supabase
            .from("admin_users")
            .select("user_id, email, full_name, role, is_active, created_at")
            .order("is_active", { ascending: true })
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] as StaffUser[] }),
    ]
  );

  const { isAdminConfigured } = getSupabaseAdminConfig();

  const categories = (catRes.data ?? []) as Category[];
  const suppliers = (supRes.data ?? []) as Supplier[];
  const staffUsers = (staffRes.data ?? []) as StaffUser[];

  const parts: Part[] = (
    (partRes.data ?? []) as unknown as Array<
      Omit<Part, "cost_price"> & { cost_price?: number }
    >
  ).map((part) => ({
    ...part,
    cost_price: perms.view_cost ? Number(part.cost_price ?? 0) : 0,
    sell_price: Number(part.sell_price),
    supplier_id: needSuppliers ? part.supplier_id : null,
  }));

  const movements: StockMovement[] = (
    (movRes.data ?? []) as unknown as Array<{
      id: number;
      part_id: number;
      movement_type: MovementType;
      quantity_change: number;
      quantity_before: number;
      quantity_after: number;
      unit_cost?: number | null;
      reference_no: string;
      note: string;
      created_by_name: string;
      created_at: string;
      parts?:
        | { name?: string; sku?: string; unit?: string }
        | Array<{ name?: string; sku?: string; unit?: string }>
        | null;
    }>
  ).map((row) => {
    const joined = Array.isArray(row.parts) ? row.parts[0] : row.parts;
    return {
      id: row.id,
      part_id: row.part_id,
      part_name: joined?.name,
      part_sku: joined?.sku,
      part_unit: joined?.unit,
      movement_type: row.movement_type,
      quantity_change: row.quantity_change,
      quantity_before: row.quantity_before,
      quantity_after: row.quantity_after,
      unit_cost: perms.view_cost ? (row.unit_cost ?? null) : null,
      reference_no: row.reference_no,
      note: row.note,
      created_by_name: row.created_by_name,
      created_at: row.created_at,
    };
  });

  const jobs: JobOrder[] = (
    (jobRes.data ?? []) as unknown as Array<{
      id: number;
      job_no: string;
      license_plate: string;
      vehicle_model: string;
      mileage: number | null;
      customer_name: string;
      customer_phone: string;
      symptom: string;
      mechanic_name: string;
      labor_cost: number;
      discount: number;
      status: JobOrder["status"];
      stock_deducted: boolean;
      notes: string;
      created_by_name: string;
      created_at: string;
      updated_at: string;
      job_order_items?: JobOrder["items"];
    }>
  ).map((row) => ({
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
    items: Array.isArray(row.job_order_items)
      ? row.job_order_items.map((item) => ({
          ...item,
          unit_cost: perms.view_cost ? Number(item.unit_cost) : 0,
          unit_price: Number(item.unit_price),
        }))
      : [],
  }));

  const settings: ShopSettings = settingRes.data
    ? {
        shop_name: settingRes.data.shop_name,
        shop_phone: settingRes.data.shop_phone,
        shop_address: settingRes.data.shop_address,
        line_enabled: settingRes.data.line_enabled,
        line_target_id: settingRes.data.line_target_id,
        notify_on_low_stock: settingRes.data.notify_on_low_stock,
        daily_summary_time: settingRes.data.daily_summary_time,
        role_permissions: rolePermissions,
      }
    : FALLBACK_SETTINGS;

  return (
    <AdminDashboard
      profile={profile}
      initialCategories={categories}
      initialSuppliers={suppliers}
      initialParts={parts}
      initialMovements={movements}
      initialJobs={jobs}
      initialSettings={settings}
      initialStaffUsers={staffUsers}
      isAdminApiConfigured={isAdminConfigured}
    />
  );
}
