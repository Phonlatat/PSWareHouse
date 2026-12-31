# อู่ ป.เซอร์วิส — ระบบจัดการสต๊อกอะไหล่และงานซ่อม (PSWareHouse)

เว็บแอปพลิเคชันแบบ **Mobile-First / Responsive** สำหรับบริหารคลังอะไหล่และงานซ่อมของ **อู่ ป.เซอร์วิส** ออกแบบมาเพื่อใช้งานจริงหน้างานอู่ซ่อมรถบนคอมพิวเตอร์ แท็บเล็ต และมือถือ โดยเน้น **ความง่ายสำหรับพนักงานที่ไม่ถนัดเทคโนโลยี** ควบคู่กับ **การป้องกันข้อมูลความลับทางธุรกิจ (ราคาทุน, กำไร, รายได้)** อย่างรัดกุมทั้งระดับ UI, Server และฐานข้อมูล PostgreSQL

---

## สารบัญ

1. [Tech Stack](#tech-stack)
2. [สถาปัตยกรรมระบบ (System Architecture)](#สถาปัตยกรรมระบบ-system-architecture)
3. [โครงสร้างโฟลเดอร์ (Project Structure)](#โครงสร้างโฟลเดอร์-project-structure)
4. [กระบวนการพัฒนาและเทคนิคที่ใช้ (Development Process & Techniques)](#กระบวนการพัฒนาและเทคนิคที่ใช้-development-process--techniques)
   - [Phase 1: ฐานข้อมูล PostgreSQL, Hardened RLS และ Atomic RPC](#phase-1-ฐานข้อมูล-postgresql-hardened-rls-และ-atomic-rpc)
   - [Phase 2: Authentication, Next.js 16 Proxy และระบบล็อกอินด้วย ID + Password](#phase-2-authentication-nextjs-16-proxy-และระบบล็อกอินด้วย-id--password)
   - [Phase 3: ระบบจัดการสิทธิ์แบบ 3 ชั้น (Dynamic RBAC — Defense in Depth)](#phase-3-ระบบจัดการสิทธิ์แบบ-3-ชั้น-dynamic-rbac--defense-in-depth)
   - [Phase 4: ฟีเจอร์หน้างานอู่ซ่อมรถและเทคนิค UX/Performance](#phase-4-ฟีเจอร์หน้างานอู่ซ่อมรถและเทคนิค-uxperformance)
5. [วิธีติดตั้งและรันบนเครื่อง (Local Setup)](#วิธีติดตั้งและรันบนเครื่อง-local-setup)
6. [วิธี Deploy ขึ้น Production (GitHub + Vercel + Supabase)](#วิธี-deploy-ขึ้น-production-github--vercel--supabase)

---

## Tech Stack

| หมวดหมู่ | เทคโนโลยี | วัตถุประสงค์ |
| --- | --- | --- |
| **Framework** | Next.js `16.5.3` (App Router + Turbopack) | SSR, Route Handlers, `src/proxy.ts` Auth Guard |
| **UI & Styling** | React `19.3`, TypeScript `5.8`, Tailwind CSS `v4`, Lucide React | Responsive UI, Type-safety เต็มรูปแบบ |
| **Database & Auth** | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | PostgreSQL, Authentication, Row Level Security, Storage |
| **Notification** | LINE Messaging API (Server-side Push) | ส่งแจ้งเตือนอะไหล่ใกล้หมดเข้ากลุ่ม LINE / OA |
| **Deployment** | GitHub + Vercel | Auto-Deploy เมื่อ Push ขึ้น `main` |

---

## สถาปัตยกรรมระบบ (System Architecture)

```mermaid
flowchart TD
    U["ผู้ใช้งาน (เจ้าของอู่ / ผู้ดูแล / ช่าง)"] --> P["Next.js 16 Proxy (src/proxy.ts)<br/>ตรวจสอบ Session จริงด้วย auth.getUser()"]
    P -->|ยังไม่ล็อกอิน| L["/login (ID หรือ อีเมล + รหัสผ่าน)<br/>+ สมัครบัญชีพนักงานรออนุมัติ"]
    P -->|ผ่านการยืนยันตัวตน| SC["Server Component (src/app/page.tsx)<br/>โหลดข้อมูล + กรองข้อมูลความลับตามสิทธิ์ก่อนส่งไป Browser"]
    SC --> UI["AdminDashboard & Views (Client Components)<br/>สต๊อก / นับยอด / สั่งซื้อ / ใบงาน / ประวัติรถ / รายงาน / ตั้งค่า"]

    UI -->|CRUD & Atomic RPC| SB["Supabase PostgreSQL + RLS + Triggers"]
    UI -->|อัปโหลดรูปย่อขนาดแล้ว| ST["Supabase Storage (part-images)"]
    UI -->|จัดการผู้ใช้ / ตั้งค่าสิทธิ์| API["Server API Routes (/api/admin/*, /api/auth/register)<br/>ใช้ SUPABASE_SECRET_KEY ฝั่ง Server เท่านั้น"]
    UI -->|แจ้งเตือนอะไหล่ใกล้หมด| LINE["/api/notifications/line -> LINE Messaging API"]
    API --> SB
```

---

## โครงสร้างโฟลเดอร์ (Project Structure)

```text
PSWareHouse/
├── supabase/
│   └── schema.sql                       # Schema ครบชุด: 8 ตาราง, Indexes, Triggers, Atomic RPCs, RLS, Storage
├── src/
│   ├── proxy.ts                         # Next.js 16 Request Guard (แทน middleware.ts) เช็ก session ทุกคำขอ
│   ├── app/
│   │   ├── layout.tsx                   # โหลดฟอนต์ Noto Sans Thai + Plus Jakarta Sans และ Metadata
│   │   ├── page.tsx                     # Server Component หลัก: โหลดและ Sanitize ข้อมูลตามสิทธิ์ก่อนส่งเข้า UI
│   │   ├── login/page.tsx               # หน้าเข้าสู่ระบบ / สมัครสมาชิกรออนุมัติ / ลืมรหัสผ่าน
│   │   ├── reset-password/page.tsx      # หน้าตั้งรหัสผ่านใหม่จากลิงก์อีเมล
│   │   ├── auth/callback/route.ts       # OAuth / Password Recovery Callback (พร้อมกัน Open Redirect)
│   │   └── api/
│   │       ├── admin/users/route.ts             # GET/POST รายชื่อและสร้างบัญชีพนักงาน (Owner only)
│   │       ├── admin/users/[userId]/route.ts    # PATCH/DELETE แก้ชื่อ รีเซ็ตรหัส ระงับสิทธิ์ ลบบัญชี (Owner only)
│   │       ├── admin/permissions/route.ts       # PATCH บันทึกตารางสิทธิ์ตามตำแหน่ง (Owner only)
│   │       ├── auth/register/route.ts           # POST สมัครบัญชีพนักงานใหม่ (บังคับสถานะรออนุมัติ)
│   │       └── notifications/line/route.ts      # POST ส่งข้อความแจ้งเตือนผ่าน LINE Messaging API
│   ├── lib/
│   │   ├── auth-identifier.ts           # แปลง Login ID (เช่น ton, 01) <-> อีเมลภายในอัตโนมัติ
│   │   ├── permissions.ts               # โมเดลสิทธิ์ 13 รายการ, ค่าเริ่มต้น Admin/Staff และ Helper ตรวจสิทธิ์
│   │   ├── image-upload.ts              # ย่อขนาดรูปฝั่ง Browser ด้วย Canvas (max 640px) ก่อนขึ้น Storage
│   │   ├── csv.ts                       # ส่งออกไฟล์ CSV พร้อม UTF-8 BOM (เปิดใน Excel ไทยไม่เพี้ยน)
│   │   ├── format.ts                    # จัดรูปแบบเงินบาท, ตัวเลข, วันเวลาภาษาไทย และสถานะสต๊อก
│   │   └── supabase/
│   │       ├── config.ts                # อ่านและตรวจสอบความพร้อมของค่า Env ฝั่ง Public
│   │       ├── client.ts                # Supabase Browser Client (@supabase/ssr)
│   │       ├── server.ts                # Supabase Server Client พร้อม Cookie Adapter
│   │       └── admin.ts                 # Server-only Admin Client (SUPABASE_SECRET_KEY) + verifyOwnerRequest()
│   ├── types/
│   │   └── inventory.ts                 # TypeScript Types/Interfaces ทั้งหมดของระบบ
│   └── components/
│       ├── AdminDashboard.tsx           # Layout หลัก (Desktop Sidebar + Mobile Bottom Nav) และ State Orchestrator
│       ├── LoginForm.tsx                # ฟอร์มล็อกอิน (ID/Email) + สมัครสมาชิก + ลืมรหัสผ่าน
│       ├── InventoryView.tsx            # คลังอะไหล่ + KPI + ค้นหา/กรอง + Lightbox ขยายรูป
│       ├── StockCountView.tsx           # โหมดเดินนับสต๊อกด่วน + เรียงตามชั้นวาง + Sticky Save Bar
│       ├── ReorderView.tsx              # รายการต้องสั่งซื้อแยกตามร้าน + คัดลอกส่ง LINE + Export Excel
│       ├── HistoryView.tsx              # ประวัติรับเข้า-เบิกออก-ปรับยอด (Immutable Audit Log)
│       ├── JobOrdersView.tsx            # รายการใบงานซ่อม / ใบเสนอราคา + ตัดสต๊อกอัตโนมัติ
│       ├── VehicleHistoryView.tsx       # สมุดประวัติรถลูกค้าตามทะเบียน + ปุ่มกดโทรออก
│       ├── ReportsView.tsx              # รายงานประจำเดือน (Top Moving, Dead Stock > 30 วัน, รายได้/กำไร)
│       ├── SettingsView.tsx             # หน้าตั้งค่าแบบ Sub-tabs (ผู้ใช้งาน / สิทธิ์ / หมวดหมู่&ร้าน / อู่&LINE / บัญชี)
│       ├── PartFormModal.tsx            # Modal เพิ่ม/แก้ไขอะไหล่ + ถ่ายรูป/อัปโหลดรูป + สุ่ม SKU
│       ├── StockMovementModal.tsx       # Modal รับเข้า / เบิกออก / นับปรับยอด
│       ├── JobOrderModal.tsx            # Modal เปิด/แก้ไขใบงาน + ช่องพิมพ์กรองอะไหล่จากคลัง
│       └── JobReceiptModal.tsx          # Modal พิมพ์ใบเสร็จ/PDF + คัดลอกสรุปยอดส่ง LINE ลูกค้า
└── next.config.ts                       # Security Headers + optimizePackageImports
```

---

## กระบวนการพัฒนาและเทคนิคที่ใช้ (Development Process & Techniques)

### Phase 1: ฐานข้อมูล PostgreSQL, Hardened RLS และ Atomic RPC

ออกแบบ Schema ใน [`supabase/schema.sql`](supabase/schema.sql) เพื่อแก้ปัญหาคลาสสิกของระบบสต๊อกที่มีผู้ใช้หลายคนพร้อมกัน:

1. **8 ตารางหลักที่เชื่อมโยงกันครบวงจร**
   - `admin_users` (สิทธิ์ผู้ใช้ `owner` / `admin` / `staff`), `categories`, `suppliers`, `parts`, `stock_movements`, `job_orders`, `job_order_items`, และ `shop_settings` (singleton `id = 1`)
2. **แก้ปัญหา RLS Infinite Recursion ด้วย `private` Schema**
   - หาก Policy ของ `admin_users` query กลับมาเช็ก `admin_users` เองจะเกิด recursion จึงสร้างฟังก์ชัน `private.is_owner()` (`SECURITY DEFINER`, `set search_path = ''`) ใน schema `private` ที่ไม่เปิดผ่าน Data API
3. **ป้องกันการแอบแก้ยอดสต๊อกไร้ประวัติ & กัน Race Condition**
   - Trigger `enforce_parts_update_rules` บล็อกไม่ให้แก้ไข `parts.quantity` โดยตรงผ่าน `UPDATE` ปกติ
   - ทุกการรับเข้า / เบิกออก / ปรับยอด ต้องผ่าน RPC `public.record_stock_movement(...)` (`SECURITY INVOKER`) ซึ่ง:
     - ล็อกแถวข้อมูลด้วย `SELECT ... FOR UPDATE` กันยอดเพี้ยนเมื่อมีคนเบิกพร้อมกัน 2 เครื่อง
     - ตั้งค่า session ชั่วคราว `set_config('app.allow_stock_mutation', 'true', true)` เฉพาะใน transaction นั้น
     - บันทึกประวัติลง `stock_movements` (Immutable — อนุญาตแค่ `SELECT` และ `INSERT` ห้ามแก้หรือลบ)
4. **ตัดสต๊อกใบงานแบบ Atomic (`deduct_job_order_stock`) และเลขใบงานไม่ซ้ำ (`assign_job_no`)**
   - ตัดสต๊อกทุกอะไหล่ในใบงานภายใน Transaction เดียว หากชิ้นใดสต๊อกไม่พอจะ Rollback ทั้งใบงาน และป้องกันการตัดซ้ำด้วย `stock_deducted = true`
   - ใช้ PostgreSQL `SEQUENCE` (`job_order_no_seq`) สร้างเลข `JOB-YYYYMM-0001` โดยไม่มีทางซ้ำกันแม้เปิดใบงานพร้อมกันหลายคน
5. **ป้องกัน Self-Lockout และป้องกันการแอบแก้สิทธิ์**
   - Trigger `protect_owner_self_lockout` ห้ามเจ้าของอู่ปิดสิทธิ์หรือลด role ตัวเอง
   - Trigger `protect_shop_settings_permissions` บล็อกไม่ให้ `admin` แก้คอลัมน์ `role_permissions` ใน `shop_settings` แม้จะมีสิทธิ์แก้ข้อมูลร้าน

---

### Phase 2: Authentication, Next.js 16 Proxy และระบบล็อกอินด้วย ID + Password

1. **Next.js 16 `src/proxy.ts` + Secure Session Verification**
   - ใช้ `src/proxy.ts` (convention ของ Next.js 16) ร่วมกับ `@supabase/ssr` เรียก `supabase.auth.getUser()` เพื่อยืนยัน Token กับ Supabase Auth Server ทุกคำขอ
   - แยก Response ระหว่างหน้าเว็บ (redirect ไป `/login`) กับ API Routes (คืน `401 JSON`)
   - ป้องกัน **Open Redirect** ใน [`src/app/auth/callback/route.ts`](src/app/auth/callback/route.ts) โดยตรวจ `next` path ให้ขึ้นต้นด้วย `/` เดี่ยวเท่านั้น
2. **เทคนิค Login ด้วย ID สั้นๆ สำหรับพนักงานไม่ถนัดเทค (`src/lib/auth-identifier.ts`)**
   - Supabase Auth ใช้ `email + password` เป็นหลัก แต่พนักงาน/ช่างในอู่ไม่สะดวกจำอีเมลยาวๆ
   - จึงทำ **Synthetic Internal Email Mapping**:
     - เมื่อกรอก ID (เช่น `ton` หรือ `01`) → แปลงเป็น `ton@staff.pswarehouse.app` อัตโนมัติทั้งตอนสร้างบัญชี สมัครสมาชิก และล็อกอิน
     - ตอนแสดงผลใน UI ตัดโดเมนภายในออก แสดงเป็นป้าย `ID: ton`
     - หากกรอกอีเมลจริงที่มี `@` (เช่นบัญชีเจ้าของอู่) ก็ยังล็อกอินและรีเซ็ตรหัสผ่านทางอีเมลได้ตามปกติ
   - ตั้งความยาวรหัสผ่านขั้นต่ำที่ **6 ตัวอักษร** (รองรับ PIN 6 หลักจำง่าย) พร้อมปุ่ม **"สุ่มรหัส 6 หลัก"**
3. **ระบบจัดการบัญชีผู้ใช้ในแอป 2 ช่องทาง (ไม่ต้องเข้า Supabase Dashboard อีกต่อไป)**
   - **ช่องทางที่ 1 — เจ้าของอู่สร้าง/จัดการเองในหน้าเว็บ:** ผ่าน Server API (`/api/admin/users`, `/api/admin/users/[userId]`) ที่เรียก `verifyOwnerRequest()` ตรวจสิทธิ์ `owner` จาก session จริงก่อนใช้งาน `SUPABASE_SECRET_KEY` (ฝั่ง server เท่านั้น) สร้างบัญชีพร้อม `email_confirm: true` ให้ลูกน้องล็อกอินได้ทันที รวมถึงแก้ชื่อ ตั้งรหัสผ่านใหม่ และลบบัญชีถาวร
   - **ช่องทางที่ 2 — พนักงานสมัครเองแล้วรออนุมัติ:** พนักงานกรอกชื่อเล่น + ID + รหัสผ่าน ที่หน้า `/login` (`/api/auth/register` + fallback SQL trigger `on_auth_user_created`) ระบบจะบังคับ `role = 'staff'`, `is_active = false` แล้วขึ้นตัวเลขแจ้งเตือนสีแดงให้เจ้าของอู่กดอนุมัติใน 1 คลิก

---

### Phase 3: ระบบจัดการสิทธิ์แบบ 3 ชั้น (Dynamic RBAC — Defense in Depth)

เพื่อป้องกันไม่ให้ข้อมูลความลับของอู่หลุดไปยังตำแหน่งที่ไม่ควรเห็น ระบบบังคับใช้สิทธิ์ **3 ชั้นพร้อมกัน**:

1. **ชั้นฐานข้อมูล (Database Layer):** Postgres RLS + Triggers บังคับสิทธิ์ระดับแถวและคอลัมน์ (เช่น ช่างถูกบล็อกไม่ให้แก้ `cost_price`, ลบ `parts`, หรือแก้ `shop_settings` แม้เรียก API โดยตรง)
2. **ชั้น Server Sanitization (`src/app/page.tsx`):** ก่อนส่ง Props จาก Server Component ไปยัง Browser ระบบจะล้างค่า `cost_price = 0`, `unit_cost = null`, และไม่ส่งข้อมูล `suppliers`, `movements`, `jobs` หากตำแหน่งนั้นไม่มีสิทธิ์เข้าถึง ทำให้แม้เปิด DevTools ดู Network/SSR Payload ก็ไม่เห็นข้อมูลลับ
3. **ชั้น Dynamic UI & Configurable Permissions (`src/lib/permissions.ts` + `SettingsView.tsx`):** เจ้าของอู่สามารถติ๊กเปิด-ปิดสิทธิ์ 13 หัวข้อของ **ผู้ดูแล (Admin)** และ **ช่าง (Staff)** เองได้จากหน้าเว็บ (เก็บเป็น JSONB ใน `shop_settings.role_permissions`)

#### ตารางสิทธิ์เริ่มต้น (Default Permissions)

| ความสามารถ / ข้อมูล | เจ้าของอู่ (`owner`) | ผู้ดูแล (`admin`) | ช่าง (`staff`) |
| --- | :---: | :---: | :---: |
| ดูสต๊อกอะไหล่, รุ่นรถ, ตำแหน่งชั้นวาง | ✅ เสมอ | ✅ | ✅ |
| ดูกำไรขั้นต้น / ยอดขาย / รายได้รวม | ✅ เสมอ | ❌ *(ปรับเปิดได้)* | ❌ *(ปรับเปิดได้)* |
| ดูหน้ารายงานสรุปประจำเดือน | ✅ เสมอ | ❌ *(ปรับเปิดได้)* | ❌ *(ปรับเปิดได้)* |
| ดูราคาทุนอะไหล่และมูลค่าสต๊อก (ทุน) | ✅ เสมอ | ✅ *(ปรับปิดได้)* | ❌ *(ปรับเปิดได้)* |
| เบิกออก / รับเข้า / เดินนับสต๊อก / เพิ่ม-แก้อะไหล่ | ✅ เสมอ | ✅ *(ปรับปิดได้)* | ❌ *(ปรับเปิดได้ทีละข้อ)* |
| ดูประวัติสต๊อก / สั่งซื้อ / ใบงาน / ประวัติรถ | ✅ เสมอ | ✅ *(ปรับปิดได้)* | ❌ *(ปรับเปิดได้ทีละข้อ)* |
| ลบรายการอะไหล่ / ตั้งค่าร้าน & LINE | ✅ เสมอ | ✅ *(ปรับปิดได้)* | 🔒 ล็อกโดย DB |
| จัดการบัญชีพนักงาน & แก้ไขตารางสิทธิ์ | ✅ เฉพาะ Owner | 🔒 ล็อกตายตัว | 🔒 ล็อกตายตัว |

---

### Phase 4: ฟีเจอร์หน้างานอู่ซ่อมรถและเทคนิค UX/Performance

- **Client-side Image Compression ([`image-upload.ts`](src/lib/image-upload.ts)):** ย่อขนาดรูปถ่ายอะไหล่บนเบราว์เซอร์ด้วย `<canvas>` ให้ด้านยาวสุดไม่เกิน `640px` (JPEG quality `0.78`) ก่อนอัปโหลดขึ้น Supabase Storage `part-images` ลดขนาดไฟล์จากหลาย MB เหลือหลักสิบ KB
- **Excel CSV ภาษาไทยไม่เพี้ยน ([`csv.ts`](src/lib/csv.ts)):** เติม UTF-8 BOM (`\uFEFF`) และ escape เครื่องหมายคำพูดตามมาตรฐาน RFC-4180 เปิดด้วย Microsoft Excel ได้ทันทีโดยไม่ต้องแปลง encoding
- **UX ออกแบบเพื่อการใช้งานบนมือถือหน้าอู่จริง:**
  - **หน้าตั้งค่าแบบ Sub-tabs:** แยกแท็บ *ผู้ใช้งาน / สิทธิ์ตามตำแหน่ง / หมวดหมู่ & ร้านอะไหล่ / ข้อมูลอู่ & LINE / บัญชีของฉัน*
  - **ขยายรูปอะไหล่เต็มจอ (Lightbox):** แตะรูปอะไหล่เพื่อดูรายละเอียดชัดเจน กันช่างหยิบผิดรุ่น
  - **คัดลอกส่ง LINE ใน 1 คลิก:** มีทั้งคัดลอกใบสั่งซื้อส่งร้านอะไหล่, คัดลอกสรุปยอดใบเสนอราคา/ใบเสร็จส่งลูกค้า และคัดลอก ID + รหัสผ่านส่งให้ลูกน้องหลังสร้างบัญชี
  - **เดินนับสต๊อกด่วน:** เรียงตามตำแหน่งชั้นวางอัตโนมัติ + แถบบันทึกทั้งหมดแบบ Sticky ลอยด้านล่าง
  - **ใบงานซ่อม & ประวัติรถ:** ช่องพิมพ์ค้นหากรองอะไหล่ก่อนเลือก, Auto-scroll ไปยังประวัติรถบนมือถือ และลิงก์ `tel:` กดโทรหาลูกค้าได้ทันที
  - **คีย์ลัด `Esc`:** กด `Esc` ปิด Modal ได้ทุกหน้าต่าง
- **Security Headers ([`next.config.ts`](next.config.ts)):** ตั้งค่า `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, และ `Permissions-Policy`

---

## วิธีติดตั้งและรันบนเครื่อง (Local Setup)

### 1. ติดตั้ง Dependencies
```powershell
npm install
```

### 2. ตั้งค่าฐานข้อมูล Supabase
1. สร้างโปรเจกต์ใหม่ที่ [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. ไปที่ **SQL Editor > New query** แล้วคัดลอกโค้ดทั้งหมดจาก [`supabase/schema.sql`](supabase/schema.sql) ไปกด **Run**
3. ไปที่ **Authentication > Users > Add user > Create new user** (ติ๊ก **Auto Confirm User**) เพื่อสร้างบัญชีเจ้าของอู่คนแรก
4. คัดลอก **User UID** แล้วรันคำสั่งนี้ใน **SQL Editor** เพื่ออนุมัติสิทธิ์ `owner`:
   ```sql
   insert into public.admin_users (user_id, email, full_name, role, is_active)
   values ('วาง-USER-UID-ที่นี่', 'owner@pservice.com', 'เจ้าของอู่ ป.เซอร์วิส', 'owner', true)
   on conflict (user_id) do update
   set role = 'owner', is_active = true;
   ```
   *(หลังจากมีบัญชี `owner` คนแรกแล้ว สามารถเพิ่ม/แก้ไข/ลบพนักงานทุกคนจากหน้าเว็บได้โดยไม่ต้องเข้า SQL Editor อีก)*

### 3. ตั้งค่า Environment Variables
คัดลอก [`.env.local.example`](.env.local.example) เป็น `.env.local` แล้วใส่ค่าจาก **Supabase Dashboard > Project Settings > API / Data API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx

# Server-side เท่านั้น (ห้ามใส่ NEXT_PUBLIC_) สำหรับให้ Owner สร้าง/รีเซ็ตรหัส/ลบบัญชีพนักงานจากหน้าเว็บ
SUPABASE_SECRET_KEY=sb_secret_xxxx

# ไม่บังคับ — สำหรับส่งแจ้งเตือนอะไหล่ใกล้หมดเข้า LINE OA / กลุ่มอู่
LINE_CHANNEL_ACCESS_TOKEN=
LINE_DEFAULT_TARGET_ID=
```

### 4. รันและตรวจสอบโค้ด
```powershell
npm run dev         # รัน Dev Server ที่ http://localhost:3000
npm run typecheck   # ตรวจ TypeScript (tsc --noEmit)
npm run build       # ทดสอบ Production Build
```

---

## วิธี Deploy ขึ้น Production (GitHub + Vercel + Supabase)

1. Push โค้ดขึ้น GitHub Repository (ไฟล์ `.env*.local` ถูกกันไว้ใน [`.gitignore`](.gitignore) แล้ว)
2. เข้า [https://vercel.com/new](https://vercel.com/new) → **Import Git Repository**
3. เพิ่ม **Environment Variables** ใน Vercel ให้ครบอย่างน้อย 3 ตัว:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
4. กด **Deploy** (หลังจากนี้ทุกครั้งที่ `git push` ขึ้น `main` Vercel จะบิลด์และอัปเดตเว็บจริงให้อัตโนมัติ)
5. ไปที่ **Supabase Dashboard > Authentication > URL Configuration**:
   - **Site URL:** `https://<your-vercel-domain>`
   - **Redirect URLs:** เพิ่ม `https://<your-vercel-domain>/auth/callback` (เพื่อให้ฟีเจอร์รีเซ็ตรหัสผ่านทางอีเมลของเจ้าของอู่ทำงานได้สมบูรณ์)
