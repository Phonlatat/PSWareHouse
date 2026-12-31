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

  const [adminRes, catRes, supRes, partRes, movRes, jobRes, settingRes] =
    await Promise.all([
      supabase
        .from("admin_users")
        .select("user_id, full_name, role, is_active")
        .eq("user_id", user.id)
        .maybeSingle(),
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

  let staffUsers: StaffUser[] = [];
  if (profile.role === "owner") {
    const { data: staffData } = await supabase
      .from("admin_users")
      .select("user_id, email, full_name, role, is_active, created_at")
      .order("is_active", { ascending: true })
      .order("created_at", { ascending: true });
    staffUsers = (staffData ?? []) as StaffUser[];
  }
  const { isAdminConfigured } = getSupabaseAdminConfig();

  const rolePermissions = normalizeRolePermissions(
    settingRes.data?.role_permissions
  );
  const perms = getEffectivePermissions(profile.role, rolePermissions);

  const categories = (catRes.data ?? []) as Category[];
  const suppliers =
    perms.view_reorder || perms.manage_settings
      ? ((supRes.data ?? []) as Supplier[])
      : [];
  const parts: Part[] = ((partRes.data ?? []) as Part[]).map((part) => ({
    ...part,
    cost_price: perms.view_cost ? Number(part.cost_price) : 0,
    supplier_id:
      perms.view_reorder || perms.manage_settings ? part.supplier_id : null,
  }));
  const movements: StockMovement[] =
    perms.view_history || perms.view_reports
      ? (movRes.data ?? []).map((row) => {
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
            unit_cost: perms.view_cost ? row.unit_cost : null,
            reference_no: row.reference_no,
            note: row.note,
            created_by_name: row.created_by_name,
            created_at: row.created_at,
          };
        })
      : [];

  const jobs: JobOrder[] =
    perms.view_jobs || perms.view_reports
      ? (jobRes.data ?? []).map((row) => ({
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
            ? row.job_order_items.map(
                (item: {
                  id: number;
                  job_order_id: number;
                  part_id: number | null;
                  part_name: string;
                  part_sku: string;
                  part_unit: string;
                  quantity: number;
                  unit_cost: number;
                  unit_price: number;
                }) => ({
                  ...item,
                  unit_cost: perms.view_cost ? Number(item.unit_cost) : 0,
                  unit_price: Number(item.unit_price),
                })
              )
            : [],
        }))
      : [];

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
