import { redirect } from "next/navigation";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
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
      .order("created_at", { ascending: true });
    staffUsers = (staffData ?? []) as StaffUser[];
  }

  const categories = (catRes.data ?? []) as Category[];
  const suppliers = (supRes.data ?? []) as Supplier[];
  const parts = (partRes.data ?? []) as Part[];
  const movements: StockMovement[] = (movRes.data ?? []).map((row) => {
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
  });

  const jobs: JobOrder[] = (jobRes.data ?? []).map((row) => ({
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
    />
  );
}
