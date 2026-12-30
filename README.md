# อู่ ป.เซอร์วิส — ระบบจัดการสต๊อกอะไหล่ (PSWareHouse)

เว็บแอปพลิเคชันแบบ **Responsive** สำหรับผู้ดูแลระบบ (Admin) ของ **อู่ ป.เซอร์วิส** ใช้จัดการรายการอะไหล่ รับเข้า-เบิกออก นับปรับยอดสต๊อก และดูประวัติการเคลื่อนไหว รองรับทั้งคอมพิวเตอร์ แท็บเล็ต และมือถือ

## Tech Stack
- **Next.js (App Router) + TypeScript**
- **Tailwind CSS v4**
- **Supabase** (Authentication + PostgreSQL + Row Level Security)
- **Lucide React** (Icons)

## ฟีเจอร์หลัก (v2 — ครบวงจรสำหรับอู่ซ่อมรถ)
1. **หน้าเข้าสู่ระบบเต็มรูปแบบและแบ่งสิทธิ์ผู้ใช้งาน (`/login`, `/reset-password`)**
   - ล็อกอินผ่าน Supabase Auth เต็มรูปแบบ (ไม่มี Demo bypass) พร้อมระบบลืมรหัสผ่าน เปลี่ยนรหัสผ่าน และจัดการสิทธิ์พนักงานในหน้าตั้งค่า
   - แบ่งสิทธิ์ **เจ้าของอู่ (`owner`) / ผู้ดูแล (`admin`)** กับ **ช่าง/พนักงาน (`staff`)** ทั้งระดับ UI และระดับฐานข้อมูล Postgres RLS + Trigger (ช่างจะถูกซ่อนราคาทุน กำไร และถูกบล็อกไม่ให้แก้ราคาทุนหรือลบอะไหล่แม้เรียก API โดยตรง)
2. **จัดการสต๊อกอะไหล่ + รูปภาพอะไหล่**
   - การ์ดสรุป KPI, ค้นหา/กรองหมวดหมู่/ร้านอะไหล่/สถานะสต๊อก, อัปโหลดรูปอะไหล่ (ย่อขนาดอัตโนมัติ เก็บบน Supabase Storage `part-images`), ปุ่มลัดรับเข้า-เบิกออก-นับปรับยอด
3. **โหมดเดินนับสต๊อกด่วน** — กด `-` / `+` ผ่านมือถือ เห็นส่วนต่างทันที บันทึกทีละรายการหรือทั้งหมดในครั้งเดียว
4. **รายการอะไหล่ต้องสั่งซื้อ (Reorder List)** — แยกตามร้านอะไหล่เจ้าประจำ, ปุ่มคัดลอกข้อความสั่งซื้อส่ง LINE ร้าน, ส่งออก Excel (`.csv` UTF-8 BOM), และส่งแจ้งเตือนเข้า LINE Messaging API
5. **ใบงานซ่อม / ใบเสนอราคา + ตัดสต๊อกอัตโนมัติ + พิมพ์ใบเสร็จ** — ผูกทะเบียนรถ เลขไมล์ เลือกอะไหล่จากคลัง ใส่ค่าแรง คำนวณกำไร (Owner) และกดตัดสต๊อกอัตโนมัติพร้อมพิมพ์ใบเสร็จ/ใบเสนอราคา
6. **ประวัติรถลูกค้าตามทะเบียน** — ค้นหาด้วยทะเบียนรถดูประวัติการซ่อม เลขไมล์ และอะไหล่ที่เคยเปลี่ยนย้อนหลังทั้งหมด
7. **รายงานสรุปประจำเดือน** — อะไหล่ใช้บ่อยสุด (Top Moving), อะไหล่ค้างสต๊อกเกิน 30 วัน (Dead Stock), สรุปรับเข้า-เบิกออก-รายได้-กำไรรายเดือน พร้อมส่งออก Excel
8. **ตั้งค่าระบบ** — เพิ่ม/ลบหมวดหมู่, จัดการร้านอะไหล่เจ้าประจำ (Supplier), ข้อมูลอู่บนหัวใบเสร็จ, และตั้งค่าแจ้งเตือน LINE Messaging API

---

## วิธีติดตั้งและรันบนเครื่อง (Windows)

### 1. ติดตั้ง Node.js (หากยังไม่มี)
ติดตั้ง **Node.js LTS** จาก [https://nodejs.org](https://nodejs.org) หรือรันคำสั่งนี้ใน PowerShell:
```powershell
winget install OpenJS.NodeJS.LTS
```
*(ติดตั้งเสร็จแล้วปิดและเปิด Terminal ใหม่)*

### 2. ติดตั้งแพ็กเกจและรันโปรเจกต์
```powershell
npm install
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000` (ต้องตั้งค่า Supabase ใน `.env.local` ก่อนเพื่อเข้าสู่ระบบ)

---

## วิธีเชื่อมต่อฐานข้อมูล Supabase (ใช้งานจริงหลายเครื่อง)

1. สร้างโปรเจกต์ใหม่ที่ [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. ไปที่เมนู **SQL Editor** แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ `supabase/schema.sql` ไปกด **Run**
3. ไปที่ **Authentication > Users** แล้วกด **Add user > Create new user** เพื่อสร้างบัญชีอีเมล/รหัสผ่านของ Admin
4. คัดลอก **User UID** ของบัญชีที่เพิ่งสร้าง แล้วรันคำสั่งนี้ใน **SQL Editor** เพื่ออนุมัติสิทธิ์เจ้าของอู่ (`owner`):
   ```sql
   insert into public.admin_users (user_id, email, full_name, role)
   values ('วาง-USER-UID-ที่นี่', 'owner@pservice.com', 'เจ้าของอู่ ป.เซอร์วิส', 'owner');
   ```
   *(และไปตั้งค่า **Authentication > URL Configuration > Redirect URLs** เพิ่ม `http://localhost:3000/auth/callback` และ `https://<your-vercel-domain>/auth/callback` เพื่อให้ฟีเจอร์รีเซ็ตรหัสผ่านทำงานได้ครบ)*
5. คัดลอกไฟล์ `.env.local.example` เป็น `.env.local` แล้วนำค่าจาก **Project Settings > API** มาใส่:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
   ```
6. รีสตาร์ต `npm run dev` แล้วเข้าสู่ระบบด้วยอีเมลและรหัสผ่าน Admin ได้เลย

---

## วิธีดีพลอยอัตโนมัติด้วย Git + Vercel + Supabase

โปรเจกต์นี้รองรับการเชื่อมต่อ **GitHub / GitLab / Bitbucket → Vercel → Supabase** แบบ Auto-Deploy ทันทีที่มีการ push โค้ด:

1. สร้าง Repository ใหม่บน **GitHub** (เช่น `ps-warehouse`)
2. ผูกและส่งโค้ดขึ้น GitHub:
   ```powershell
   git add .
   git commit -m "Initial commit: อู่ ป.เซอร์วิส stock admin"
   git remote add origin https://github.com/<username>/ps-warehouse.git
   git push -u origin main
   ```
3. เข้า [https://vercel.com/new](https://vercel.com/new) → กด **Import Git Repository** เลือก `ps-warehouse`
4. ในหัวข้อ **Environment Variables** บน Vercel ให้เพิ่มค่าของ Supabase (หรือเชื่อมผ่าน **Vercel Marketplace > Supabase Integration** เพื่อให้ซิงก์ค่าให้อัตโนมัติ):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
5. กด **Deploy**
   - จากนี้ไปทุกครั้งที่ `git push` ขึ้น branch `main` → Vercel จะบิลด์และอัปเดตหน้าเว็บจริง (**Production**) ให้อัตโนมัติ
   - หากสร้าง branch ใหม่หรือเปิด Pull Request → Vercel จะสร้างลิงก์ทดสอบ (**Preview URL**) ให้อัตโนมัติก่อนขึ้นเว็บจริง

