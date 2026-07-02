# เครื่องคำนวณราคาขาย & กำไร (Shopee / TikTok / Lazada)

เว็บแอปช่วยผู้ขายออนไลน์คำนวณราคาขาย/กำไร เทียบ 3 แพลตฟอร์มพร้อมกัน รองรับค่าธรรมเนียมจริงแยกตามหมวด+ประเภทร้าน, ค่าแอด, ค่านายหน้า Affiliate, ส่วนลด และ VAT — พร้อมระบบล็อกอินและบันทึกค่าที่ตั้งไว้ถาวรต่อผู้ใช้

- **Framework:** Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Icons:** lucide-react
- **Auth + DB:** Supabase (Auth + Postgres + Row Level Security)
- **Deploy:** Vercel หรือ Netlify

---

## โครงไฟล์สำคัญ

```
src/
  app/
    layout.tsx            โครงหน้าหลัก + ฟอนต์
    globals.css           ธีม/ฟอนต์ (IBM Plex Sans Thai + Space Grotesk)
    login/page.tsx        หน้าล็อกอิน (email+password + Google)
    auth/callback/route.ts ปลายทางหลังล็อกอิน Google
    page.tsx              หน้าเครื่องคำนวณ (ต้องล็อกอิน) — โหลดค่าที่บันทึกไว้
  components/
    Calculator.tsx        UI + persistence ทั้งหมด (พอร์ตจาก price-calculator.jsx)
  lib/
    calc.ts               ค่าคงที่ + สูตรคำนวณ (ตรงตามสเปกข้อ 6)
    supabase/{client,server,middleware}.ts  ตัวเชื่อมต่อ Supabase
middleware.ts             กันเข้าหน้าคำนวณถ้ายังไม่ล็อกอิน
supabase_setup.sql        SQL สร้างตาราง + RLS
```

---

## ตั้งค่าครั้งแรก (ทำครั้งเดียว)

### 1) ติดตั้งแพ็กเกจ
```bash
npm install
```

### 2) สร้างโปรเจกต์ Supabase
1. เข้า https://supabase.com → New project
2. ไปที่ **SQL Editor** → วางเนื้อหาไฟล์ `supabase_setup.sql` ทั้งหมด → กด **Run**
3. ไปที่ **Authentication → Providers**
   - เปิด **Email** (แนะนำปิด "Confirm email" ระหว่างทดสอบ เพื่อล็อกอินได้ทันที)
   - เปิด **Google** แล้วใส่ Client ID / Secret จาก Google Cloud Console
     - ใน Google Cloud ตั้ง **Authorized redirect URI** เป็น
       `https://<your-project-ref>.supabase.co/auth/v1/callback`
4. ไปที่ **Project Settings → API** คัดลอก **Project URL** และ **anon public key**

### 3) ใส่ค่า environment
คัดลอก `.env.local.example` เป็น `.env.local` แล้วเติมค่า:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

### 4) รันในเครื่อง
```bash
npm run dev
```
เปิด http://localhost:3000 → สมัคร/ล็อกอิน → ใช้งานได้เลย

---

## Deploy ออนไลน์ 24 ชม. (Vercel)

1. push โค้ดขึ้น GitHub
2. เข้า https://vercel.com → New Project → เลือก repo นี้
3. หน้า **Environment Variables** ใส่ `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. กด **Deploy** → ได้ลิงก์จริงใช้งานได้ทันที
5. กลับไปที่ Supabase → **Authentication → URL Configuration**
   - ใส่โดเมนจริง (เช่น `https://your-app.vercel.app`) ใน **Site URL**
   - เพิ่ม `https://your-app.vercel.app/auth/callback` ใน **Redirect URLs**

> Netlify ก็ทำคล้ายกัน: New site from Git → ใส่ env vars → Deploy

---

## หมายเหตุความถูกต้องของอัตราค่าคอม

- **Shopee / TikTok** มาจาก rate card ทางการ (รวม VAT แล้ว) — Shopee มีผล 1 มิ.ย. 2569
- **Lazada** ยังเป็นค่าประมาณ ควรอัปเดตเมื่อได้ rate card ทางการ
- อัตราเปลี่ยนบ่อย โดยเฉพาะ TikTok — กดปุ่มฟันเฟือง ⚙ ในแอปเพื่อแก้/ล็อกอัตราทุกหมวดให้ตรง Seller Center ของคุณ ค่าที่แก้จะถูกบันทึกในบัญชีอัตโนมัติ

รายละเอียดสูตรและตารางอัตราทั้งหมดอยู่ในไฟล์ `SPEC-price-calculator-webapp.md`
