-- ============================================================================
-- ระบบจัดการสต๊อกและงานซ่อม อู่ ป.เซอร์วิส (PSWareHouse Production Schema)
-- Supabase PostgreSQL + Hardened RLS (Owner/Admin/Staff) + Storage + Atomic RPCs
-- วิธีใช้งาน: นำไฟล์นี้ไปรันใน Supabase Dashboard > SQL Editor
-- ============================================================================

-- Schema ภายในที่ไม่เปิดเผยผ่าน Data API สำหรับ helper function ที่ต้องเลี่ยง RLS recursion
create schema if not exists private;
revoke all on schema private from public, anon;

-- 1. ตารางสิทธิ์ผู้ใช้งานในอู่ (Owner / Admin / Staff)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null,
  role text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.admin_users
  add column if not exists email text not null default '';

-- Helper function ใน private schema สำหรับตรวจสอบว่าผู้ใช้ปัจจุบันเป็น owner หรือไม่
-- ใช้เฉพาะเช็คสิทธิ์จัดการตาราง admin_users เพื่อป้องกัน infinite recursion
create or replace function private.is_owner()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = (select auth.uid())
      and au.is_active = true
      and au.role = 'owner'
  );
$$;

revoke execute on function private.is_owner() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_owner() to authenticated;

-- ป้องกัน owner ปิดสิทธิ์หรือลดสิทธิ์ตัวเองโดยไม่ตั้งใจ
create or replace function public.protect_owner_self_lockout()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.user_id = (select auth.uid()) then
    if new.is_active = false then
      raise exception 'ไม่สามารถระงับสิทธิ์บัญชีของตัวเองได้';
    end if;
    if old.role = 'owner' and new.role <> 'owner' then
      raise exception 'ไม่สามารถลดสิทธิ์ owner ของตัวเองได้';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists admin_users_protect_self on public.admin_users;
create trigger admin_users_protect_self
  before update on public.admin_users
  for each row
  execute function public.protect_owner_self_lockout();

-- บันทึกผู้ใช้ที่สมัครสมาชิกใหม่เข้าตาราง admin_users อัตโนมัติ (สถานะรออนุมัติ is_active = false)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name text;
begin
  v_email := coalesce(new.email, '');
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'พนักงานใหม่'
  );

  insert into public.admin_users (user_id, email, full_name, role, is_active)
  values (new.id, v_email, v_name, 'staff', false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

-- 2. ตารางหมวดหมู่อะไหล่ (Categories)
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  slug text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 3. ตารางร้านอะไหล่เจ้าประจำ / ซัพพลายเออร์ (Suppliers)
create table if not exists public.suppliers (
  id bigint generated always as identity primary key,
  name text not null unique,
  phone text not null default '',
  line_id text not null default '',
  address text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. ตารางรายการอะไหล่/สินค้า (Parts)
create table if not exists public.parts (
  id bigint generated always as identity primary key,
  sku text not null unique,
  name text not null,
  brand text not null default '',
  vehicle_model text not null default '',
  category_id bigint references public.categories (id) on delete set null,
  supplier_id bigint references public.suppliers (id) on delete set null,
  image_url text,
  unit text not null default 'ชิ้น',
  quantity integer not null default 0 check (quantity >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  cost_price numeric(12, 2) not null default 0 check (cost_price >= 0),
  sell_price numeric(12, 2) not null default 0 check (sell_price >= 0),
  location text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  last_counted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.parts
  add column if not exists supplier_id bigint references public.suppliers (id) on delete set null;
alter table public.parts
  add column if not exists image_url text;

-- 5. ตารางประวัติการเคลื่อนไหวสต๊อก (Stock Movements - immutable audit log)
create table if not exists public.stock_movements (
  id bigint generated always as identity primary key,
  part_id bigint not null references public.parts (id) on delete cascade,
  movement_type text not null check (movement_type in ('in', 'out', 'count_adjust')),
  quantity_change integer not null,
  quantity_before integer not null check (quantity_before >= 0),
  quantity_after integer not null check (quantity_after >= 0),
  unit_cost numeric(12, 2) check (unit_cost is null or unit_cost >= 0),
  reference_no text not null default '',
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_by_name text not null default 'Admin',
  created_at timestamptz not null default now()
);

-- 6. ตารางใบงานซ่อม / ใบเสนอราคา (Job Orders)
create sequence if not exists public.job_order_no_seq start 1;

create table if not exists public.job_orders (
  id bigint generated always as identity primary key,
  job_no text not null unique,
  license_plate text not null,
  vehicle_model text not null default '',
  mileage integer check (mileage is null or mileage >= 0),
  customer_name text not null default '',
  customer_phone text not null default '',
  symptom text not null default '',
  mechanic_name text not null default '',
  labor_cost numeric(12, 2) not null default 0 check (labor_cost >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  status text not null default 'quote'
    check (status in ('quote', 'in_progress', 'completed', 'cancelled')),
  stock_deducted boolean not null default false,
  notes text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_by_name text not null default 'Admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. ตารางรายการอะไหล่ในใบงานซ่อม (Job Order Items)
create table if not exists public.job_order_items (
  id bigint generated always as identity primary key,
  job_order_id bigint not null references public.job_orders (id) on delete cascade,
  part_id bigint references public.parts (id) on delete set null,
  part_name text not null,
  part_sku text not null default '',
  part_unit text not null default 'ชิ้น',
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  unit_price numeric(12, 2) not null default 0 check (unit_price >= 0)
);

-- 8. ตารางตั้งค่าร้านและการแจ้งเตือน LINE (Shop Settings - singleton id = 1)
create table if not exists public.shop_settings (
  id integer primary key default 1 check (id = 1),
  shop_name text not null default 'อู่ ป.เซอร์วิส',
  shop_phone text not null default '',
  shop_address text not null default '',
  line_enabled boolean not null default false,
  line_target_id text not null default '',
  notify_on_low_stock boolean not null default true,
  daily_summary_time text not null default '18:00',
  role_permissions jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.shop_settings
  add column if not exists role_permissions jsonb not null default '{}'::jsonb;

-- ============================================================================
-- Indexes สำหรับเพิ่มความเร็วการค้นหาและ JOIN
-- ============================================================================
create index if not exists parts_category_id_idx on public.parts (category_id);
create index if not exists parts_supplier_id_idx on public.parts (supplier_id);
create index if not exists parts_active_low_stock_idx
  on public.parts (quantity, min_stock)
  where is_active = true;
create index if not exists parts_active_updated_at_idx
  on public.parts (updated_at desc)
  where is_active = true;
create index if not exists parts_name_idx on public.parts (name);
create index if not exists stock_movements_part_id_created_at_idx
  on public.stock_movements (part_id, created_at desc);
create index if not exists stock_movements_created_at_idx
  on public.stock_movements (created_at desc);
create index if not exists job_orders_license_plate_idx
  on public.job_orders (license_plate, created_at desc);
create index if not exists job_orders_status_created_at_idx
  on public.job_orders (status, created_at desc);
create index if not exists job_order_items_job_order_id_idx
  on public.job_order_items (job_order_id);
create index if not exists job_order_items_part_id_idx
  on public.job_order_items (part_id);

-- ============================================================================
-- Triggers: updated_at, unique job_no, และความปลอดภัยระดับคอลัมน์บน parts
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists parts_set_updated_at on public.parts;
create trigger parts_set_updated_at
  before update on public.parts
  for each row
  execute function public.set_updated_at();

drop trigger if exists job_orders_set_updated_at on public.job_orders;
create trigger job_orders_set_updated_at
  before update on public.job_orders
  for each row
  execute function public.set_updated_at();

drop trigger if exists shop_settings_set_updated_at on public.shop_settings;
create trigger shop_settings_set_updated_at
  before update on public.shop_settings
  for each row
  execute function public.set_updated_at();

-- ป้องกันไม่ให้สิทธิ์อื่นนอกจาก owner แก้ไข role_permissions แม้จะมีสิทธิ์แก้ shop_settings
create or replace function public.protect_shop_settings_permissions()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    return new;
  end if;

  if new.role_permissions is distinct from old.role_permissions
     and not (select private.is_owner()) then
    raise exception 'เฉพาะเจ้าของอู่ (owner) เท่านั้นที่แก้ไขการตั้งค่าสิทธิ์ตามตำแหน่งได้';
  end if;

  return new;
end;
$$;

drop trigger if exists shop_settings_protect_permissions on public.shop_settings;
create trigger shop_settings_protect_permissions
  before update on public.shop_settings
  for each row
  execute function public.protect_shop_settings_permissions();

-- สร้างเลขที่ใบงานอัตโนมัติไม่ซ้ำกันแม้มีผู้ใช้เปิดพร้อมกันหลายคน
create or replace function public.assign_job_no()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.job_no is null or trim(new.job_no) = '' then
    new.job_no := 'JOB-' || to_char(now() at time zone 'Asia/Bangkok', 'YYYYMM')
      || '-' || lpad(nextval('public.job_order_no_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists job_orders_assign_no on public.job_orders;
create trigger job_orders_assign_no
  before insert on public.job_orders
  for each row
  execute function public.assign_job_no();

-- บังคับความปลอดภัยระดับคอลัมน์บน public.parts:
-- 1) ห้ามแก้ไข quantity โดยตรง ต้องผ่าน record_stock_movement เท่านั้น (ป้องกันแก้ยอดไร้ประวัติ)
-- 2) สิทธิ์ staff ห้ามแก้ไข cost_price หรือลบ (is_active = false) แม้เรียก API โดยตรง
create or replace function public.enforce_parts_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
  v_uid uuid;
begin
  v_uid := (select auth.uid());

  -- อนุญาตการรันผ่าน SQL Editor / migration โดยไม่มี auth.uid()
  if v_uid is null then
    return new;
  end if;

  if new.quantity is distinct from old.quantity
     and coalesce(current_setting('app.allow_stock_mutation', true), '') <> 'true' then
    raise exception 'ไม่สามารถแก้ไขจำนวนสต๊อกโดยตรงได้ กรุณาทำผ่านฟังก์ชันรับเข้า-เบิกออก-นับปรับยอด';
  end if;

  select au.role into v_role
  from public.admin_users au
  where au.user_id = v_uid and au.is_active = true;

  if v_role = 'staff' then
    if new.cost_price is distinct from old.cost_price then
      raise exception 'สิทธิ์ช่างไม่สามารถแก้ไขราคาทุนได้';
    end if;
    if new.is_active = false and old.is_active = true then
      raise exception 'สิทธิ์ช่างไม่สามารถลบรายการอะไหล่ได้';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists parts_enforce_update_rules on public.parts;
create trigger parts_enforce_update_rules
  before update on public.parts
  for each row
  execute function public.enforce_parts_update_rules();

-- ============================================================================
-- Atomic Stock Movement RPC (SECURITY INVOKER เพื่อให้ผ่าน RLS เต็มรูปแบบ)
-- ============================================================================
create or replace function public.record_stock_movement(
  p_part_id bigint,
  p_movement_type text,
  p_quantity integer,
  p_unit_cost numeric default null,
  p_reference_no text default '',
  p_note text default ''
)
returns public.parts
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_part public.parts;
  v_admin_name text;
  v_admin_role text;
  v_new_qty integer;
  v_delta integer;
  v_uid uuid;
  v_effective_cost numeric(12, 2);
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนทำรายการ';
  end if;

  select au.full_name, au.role
  into v_admin_name, v_admin_role
  from public.admin_users au
  where au.user_id = v_uid
    and au.is_active = true;

  if v_admin_name is null then
    raise exception 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานระบบ อู่ ป.เซอร์วิส';
  end if;

  select *
  into v_part
  from public.parts
  where id = p_part_id
    and is_active = true
  for update;

  if not found then
    raise exception 'ไม่พบรายการอะไหล่ที่เลือก';
  end if;

  if p_movement_type = 'in' then
    if p_quantity <= 0 then
      raise exception 'จำนวนรับเข้าต้องมากกว่า 0';
    end if;
    v_new_qty := v_part.quantity + p_quantity;
    v_delta := p_quantity;
  elsif p_movement_type = 'out' then
    if p_quantity <= 0 then
      raise exception 'จำนวนเบิกออกต้องมากกว่า 0';
    end if;
    if v_part.quantity < p_quantity then
      raise exception 'สต๊อกคงเหลือไม่พอสำหรับการเบิก (คงเหลือ %)', v_part.quantity;
    end if;
    v_new_qty := v_part.quantity - p_quantity;
    v_delta := -p_quantity;
  elsif p_movement_type = 'count_adjust' then
    if p_quantity < 0 then
      raise exception 'จำนวนที่นับได้ต้องไม่ติดลบ';
    end if;
    v_new_qty := p_quantity;
    v_delta := p_quantity - v_part.quantity;
  else
    raise exception 'ประเภทรายการไม่ถูกต้อง';
  end if;

  -- เฉพาะ owner/admin ที่อัปเดตราคาทุนระหว่างรับเข้าได้
  v_effective_cost := case
    when p_movement_type = 'in'
      and v_admin_role in ('owner', 'admin')
      and p_unit_cost is not null
      and p_unit_cost >= 0
    then p_unit_cost
    else v_part.cost_price
  end;

  perform set_config('app.allow_stock_mutation', 'true', true);

  update public.parts
  set
    quantity = v_new_qty,
    cost_price = v_effective_cost,
    last_counted_at = case
      when p_movement_type = 'count_adjust' then now()
      else last_counted_at
    end
  where id = p_part_id
  returning * into v_part;

  insert into public.stock_movements (
    part_id,
    movement_type,
    quantity_change,
    quantity_before,
    quantity_after,
    unit_cost,
    reference_no,
    note,
    created_by,
    created_by_name
  ) values (
    p_part_id,
    p_movement_type,
    v_delta,
    v_new_qty - v_delta,
    v_new_qty,
    v_effective_cost,
    coalesce(trim(p_reference_no), ''),
    coalesce(trim(p_note), ''),
    v_uid,
    v_admin_name
  );

  return v_part;
end;
$$;

-- ============================================================================
-- Atomic Deduct Stock for Job Order RPC
-- ============================================================================
create or replace function public.deduct_job_order_stock(
  p_job_order_id bigint
)
returns public.job_orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_job public.job_orders;
  v_item record;
  v_uid uuid;
  v_admin_name text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อนทำรายการ';
  end if;

  select au.full_name
  into v_admin_name
  from public.admin_users au
  where au.user_id = v_uid
    and au.is_active = true;

  if v_admin_name is null then
    raise exception 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานระบบ อู่ ป.เซอร์วิส';
  end if;

  select *
  into v_job
  from public.job_orders
  where id = p_job_order_id
  for update;

  if not found then
    raise exception 'ไม่พบใบงานซ่อมที่เลือก';
  end if;

  if v_job.stock_deducted then
    raise exception 'ใบงาน % ตัดสต๊อกอะไหล่ไปแล้ว', v_job.job_no;
  end if;

  if v_job.status = 'cancelled' then
    raise exception 'ไม่สามารถตัดสต๊อกใบงานที่ถูกยกเลิกได้';
  end if;

  for v_item in
    select *
    from public.job_order_items
    where job_order_id = p_job_order_id
      and part_id is not null
    order by id
  loop
    perform public.record_stock_movement(
      v_item.part_id,
      'out',
      v_item.quantity,
      null,
      v_job.license_plate || ' (' || v_job.job_no || ')',
      'ตัดสต๊อกอัตโนมัติจากใบงานซ่อม ' || v_job.job_no
    );
  end loop;

  update public.job_orders
  set
    stock_deducted = true,
    status = case when status = 'quote' then 'in_progress' else status end
  where id = p_job_order_id
  returning * into v_job;

  return v_job;
end;
$$;

-- ============================================================================
-- Row Level Security (RLS) & Explicit Grants
-- ============================================================================
alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.parts enable row level security;
alter table public.stock_movements enable row level security;
alter table public.job_orders enable row level security;
alter table public.job_order_items enable row level security;
alter table public.shop_settings enable row level security;

-- Revoke anon access on all private garage tables and RPCs
revoke all on public.admin_users from anon;
revoke all on public.categories from anon;
revoke all on public.suppliers from anon;
revoke all on public.parts from anon;
revoke all on public.stock_movements from anon;
revoke all on public.job_orders from anon;
revoke all on public.job_order_items from anon;
revoke all on public.shop_settings from anon;
revoke execute on function public.record_stock_movement(bigint, text, integer, numeric, text, text) from public, anon;
revoke execute on function public.deduct_job_order_stock(bigint) from public, anon;

-- Grant explicit privileges to authenticated (RLS enforces active role rules)
grant usage on schema public to authenticated;
grant select, update on public.admin_users to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.suppliers to authenticated;
grant select, insert, update, delete on public.parts to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update, delete on public.job_orders to authenticated;
grant select, insert, update, delete on public.job_order_items to authenticated;
grant select, insert, update on public.shop_settings to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.record_stock_movement(bigint, text, integer, numeric, text, text) to authenticated;
grant execute on function public.deduct_job_order_stock(bigint) to authenticated;

-- Policy: admin_users (อ่านแถวตัวเองได้ทุกคน; owner อ่านและอัปเดตสิทธิ์ผู้ใช้ในอู่ได้ทั้งหมด)
drop policy if exists admin_users_select_own on public.admin_users;
create policy admin_users_select_own
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));

drop policy if exists admin_users_owner_update on public.admin_users;
create policy admin_users_owner_update
  on public.admin_users for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));

-- Policies: categories
drop policy if exists categories_admin_select on public.categories;
create policy categories_admin_select
  on public.categories for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists categories_admin_insert on public.categories;
create policy categories_admin_insert
  on public.categories for insert to authenticated
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

drop policy if exists categories_admin_update on public.categories;
create policy categories_admin_update
  on public.categories for update to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

drop policy if exists categories_admin_delete on public.categories;
create policy categories_admin_delete
  on public.categories for delete to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- Policies: suppliers
drop policy if exists suppliers_select on public.suppliers;
create policy suppliers_select
  on public.suppliers for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists suppliers_insert on public.suppliers;
create policy suppliers_insert
  on public.suppliers for insert to authenticated
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

drop policy if exists suppliers_update on public.suppliers;
create policy suppliers_update
  on public.suppliers for update to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

drop policy if exists suppliers_delete on public.suppliers;
create policy suppliers_delete
  on public.suppliers for delete to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- Policies: parts (trigger enforce_parts_update_rules คุมคอลัมน์ quantity/cost_price/is_active)
drop policy if exists parts_admin_select on public.parts;
create policy parts_admin_select
  on public.parts for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists parts_admin_insert on public.parts;
create policy parts_admin_insert
  on public.parts for insert to authenticated
  with check (
    quantity = 0
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists parts_admin_update on public.parts;
create policy parts_admin_update
  on public.parts for update to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists parts_admin_delete on public.parts;
create policy parts_admin_delete
  on public.parts for delete to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- Policies: stock_movements (immutable: อ่านและบันทึกเฉพาะของตัวเองเท่านั้น ห้ามแก้/ลบ)
drop policy if exists stock_movements_admin_select on public.stock_movements;
create policy stock_movements_admin_select
  on public.stock_movements for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists stock_movements_admin_insert on public.stock_movements;
create policy stock_movements_admin_insert
  on public.stock_movements for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

-- Policies: job_orders
drop policy if exists job_orders_select on public.job_orders;
create policy job_orders_select
  on public.job_orders for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_orders_insert on public.job_orders;
create policy job_orders_insert
  on public.job_orders for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and stock_deducted = false
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_orders_update on public.job_orders;
create policy job_orders_update
  on public.job_orders for update to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_orders_delete on public.job_orders;
create policy job_orders_delete
  on public.job_orders for delete to authenticated
  using (
    stock_deducted = false
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- Policies: job_order_items (ห้ามแก้/เพิ่ม/ลบรายการอะไหล่หลังจากใบงานตัดสต๊อกแล้ว)
drop policy if exists job_order_items_select on public.job_order_items;
create policy job_order_items_select
  on public.job_order_items for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_order_items_insert on public.job_order_items;
create policy job_order_items_insert
  on public.job_order_items for insert to authenticated
  with check (
    exists (
      select 1 from public.job_orders jo
      where jo.id = job_order_id and jo.stock_deducted = false
    )
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_order_items_update on public.job_order_items;
create policy job_order_items_update
  on public.job_order_items for update to authenticated
  using (
    exists (
      select 1 from public.job_orders jo
      where jo.id = job_order_id and jo.stock_deducted = false
    )
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  )
  with check (
    exists (
      select 1 from public.job_orders jo
      where jo.id = job_order_id and jo.stock_deducted = false
    )
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists job_order_items_delete on public.job_order_items;
create policy job_order_items_delete
  on public.job_order_items for delete to authenticated
  using (
    exists (
      select 1 from public.job_orders jo
      where jo.id = job_order_id and jo.stock_deducted = false
    )
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

-- Policies: shop_settings
drop policy if exists shop_settings_select on public.shop_settings;
create policy shop_settings_select
  on public.shop_settings for select to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists shop_settings_insert on public.shop_settings;
create policy shop_settings_insert
  on public.shop_settings for insert to authenticated
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

drop policy if exists shop_settings_update on public.shop_settings;
create policy shop_settings_update
  on public.shop_settings for update to authenticated
  using (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- ============================================================================
-- Supabase Storage Bucket สำหรับรูปภาพอะไหล่ (part-images)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('part-images', 'part-images', true)
on conflict (id) do nothing;

drop policy if exists part_images_public_select on storage.objects;
create policy part_images_public_select
  on storage.objects for select
  using (bucket_id = 'part-images');

drop policy if exists part_images_admin_insert on storage.objects;
create policy part_images_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'part-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists part_images_admin_update on storage.objects;
create policy part_images_admin_update
  on storage.objects for update to authenticated
  using (
    bucket_id = 'part-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  )
  with check (
    bucket_id = 'part-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid()) and au.is_active = true
    )
  );

drop policy if exists part_images_admin_delete on storage.objects;
create policy part_images_admin_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'part-images'
    and exists (
      select 1 from public.admin_users au
      where au.user_id = (select auth.uid())
        and au.is_active = true
        and au.role in ('owner', 'admin')
    )
  );

-- ============================================================================
-- ข้อมูลตั้งต้นสำหรับ อู่ ป.เซอร์วิส
-- ============================================================================
insert into public.categories (name, slug, sort_order) values
  ('น้ำมันเครื่องและสารหล่อลื่น', 'oil', 1),
  ('ไส้กรอง', 'filter', 2),
  ('ระบบเบรก', 'brake', 3),
  ('ช่วงล่างและลูกปืน', 'suspension', 4),
  ('ระบบไฟและแบตเตอรี่', 'electrical', 5),
  ('สายพานและระบบหล่อเย็น', 'cooling', 6),
  ('อะไหล่สิ้นเปลืองและยาง', 'consumables', 7),
  ('อื่นๆ', 'other', 8)
on conflict (slug) do nothing;

insert into public.suppliers (name, phone, line_id, notes) values
  ('ร้านอะไหล่ยนต์เจริญการช่าง', '081-234-5678', '@charoenparts', 'ส่งด่วนในพื้นที่ ช่วงล่าง-เบรก-ไส้กรอง'),
  ('หจก. เอสเค ออยล์ แอนด์ แบตเตอรี่', '089-876-5432', '@skoilbattery', 'น้ำมันเครื่องยกลังและแบตเตอรี่')
on conflict (name) do nothing;

insert into public.shop_settings (id, shop_name, shop_phone, shop_address)
values (1, 'อู่ ป.เซอร์วิส', '08x-xxx-xxxx', 'บริการซ่อมบำรุง เช็คระยะ เปลี่ยนถ่ายน้ำมันเครื่อง และช่วงล่างครบวงจร')
on conflict (id) do nothing;

-- ============================================================================
-- วิธีเพิ่มบัญชีผู้ใช้งานคนแรก (หลังจากสร้าง User ใน Authentication > Users)
-- role: 'owner' (เจ้าของอู่ จัดการผู้ใช้/เห็นราคาทุน/กำไร/ตั้งค่า), 'admin', 'staff' (ช่าง ซ่อนราคาทุน)
-- ============================================================================
-- insert into public.admin_users (user_id, email, full_name, role)
-- values ('<USER_UUID>', 'owner@pservice.com', 'เจ้าของอู่ ป.เซอร์วิส', 'owner');
