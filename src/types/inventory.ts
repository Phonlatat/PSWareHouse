export type MovementType = "in" | "out" | "count_adjust";
export type AdminRole = "owner" | "admin" | "staff";
export type ConfigurableRole = "admin" | "staff";
export type JobOrderStatus = "quote" | "in_progress" | "completed" | "cancelled";

export type PermissionKey =
  | "view_cost"
  | "view_profit_revenue"
  | "view_reports"
  | "stock_out"
  | "stock_in"
  | "stock_count"
  | "manage_parts"
  | "delete_records"
  | "view_history"
  | "view_reorder"
  | "view_jobs"
  | "manage_jobs"
  | "manage_settings";

export type RolePermissionSet = Record<PermissionKey, boolean>;

export interface RolePermissionsConfig {
  admin: RolePermissionSet;
  staff: RolePermissionSet;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

export interface Supplier {
  id: number;
  name: string;
  phone: string;
  line_id: string;
  address: string;
  notes: string;
  is_active: boolean;
}

export interface Part {
  id: number;
  sku: string;
  name: string;
  brand: string;
  vehicle_model: string;
  category_id: number | null;
  supplier_id: number | null;
  image_url: string | null;
  unit: string;
  quantity: number;
  min_stock: number;
  cost_price: number;
  sell_price: number;
  location: string;
  notes: string;
  is_active: boolean;
  last_counted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: number;
  part_id: number;
  part_name?: string;
  part_sku?: string;
  part_unit?: string;
  movement_type: MovementType;
  quantity_change: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost: number | null;
  reference_no: string;
  note: string;
  created_by_name: string;
  created_at: string;
}

export interface JobOrderItem {
  id: number;
  job_order_id: number;
  part_id: number | null;
  part_name: string;
  part_sku: string;
  part_unit: string;
  quantity: number;
  unit_cost: number;
  unit_price: number;
}

export interface JobOrder {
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
  status: JobOrderStatus;
  stock_deducted: boolean;
  notes: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items: JobOrderItem[];
}

export interface ShopSettings {
  shop_name: string;
  shop_phone: string;
  shop_address: string;
  line_enabled: boolean;
  line_target_id: string;
  notify_on_low_stock: boolean;
  daily_summary_time: string;
  role_permissions?: RolePermissionsConfig;
}

export interface AdminProfile {
  userId: string;
  email: string;
  fullName: string;
  role: AdminRole;
}

export interface StaffUser {
  user_id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  created_at: string;
}

export interface PartFormInput {
  sku: string;
  name: string;
  brand: string;
  vehicle_model: string;
  category_id: number | null;
  supplier_id: number | null;
  image_url: string | null;
  unit: string;
  quantity: number;
  min_stock: number;
  cost_price: number;
  sell_price: number;
  location: string;
  notes: string;
}

export interface StockActionInput {
  partId: number;
  movementType: MovementType;
  quantity: number;
  unitCost?: number | null;
  referenceNo: string;
  note: string;
}

export interface JobOrderFormInput {
  license_plate: string;
  vehicle_model: string;
  mileage: number | null;
  customer_name: string;
  customer_phone: string;
  symptom: string;
  mechanic_name: string;
  labor_cost: number;
  discount: number;
  status: JobOrderStatus;
  notes: string;
  items: Array<{
    part_id: number | null;
    part_name: string;
    part_sku: string;
    part_unit: string;
    quantity: number;
    unit_cost: number;
    unit_price: number;
  }>;
}
