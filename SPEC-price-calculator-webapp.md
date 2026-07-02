# Spec: เว็บแอปคำนวณราคาขาย & กำไร (Shopee / TikTok / Lazada) พร้อมระบบล็อกอิน

> เอกสารนี้ใช้เป็น prompt/spec วางใน **Claude Code** เพื่อสร้างเว็บแอปจริงที่ออนไลน์ 24 ชม. มีบัญชีล็อกอิน และเก็บค่าที่ผู้ใช้ตั้งไว้แบบถาวร  
> ถ้ามีไฟล์ `price-calculator.jsx` (เวอร์ชัน artifact เดิม) ให้ใช้เป็นฐานของ UI และตรรกะได้เลย เอกสารนี้คือสเปกที่ต้องทำให้ครบ

---

## 1. เป้าหมาย

เว็บแอปช่วยผู้ขายออนไลน์ในไทยคำนวณราคาขาย/กำไรของสินค้า โดยเทียบ 3 แพลตฟอร์ม (Shopee, TikTok Shop, Lazada) พร้อมกัน รองรับค่าธรรมเนียมจริงแยกตามหมวดสินค้าและประเภทร้าน (ทั่วไป/Mall), ค่าแอด, ค่านายหน้า Affiliate, ส่วนลด, และ VAT ตามระบบภาษีไทย

**สิ่งที่ต้องเพิ่มจากเวอร์ชัน artifact:**
- ระบบสมัคร/ล็อกอิน (email+password และ Google)
- เก็บค่าที่ผู้ใช้แก้/ล็อก และค่าตั้งต้นต่าง ๆ ลงฐานข้อมูลแบบถาวร (per user)
- Deploy ออนไลน์ 24 ชม.

---

## 2. Tech stack

- **Framework:** Next.js (App Router) + TypeScript
- **Styling:** Tailwind CSS
- **Icons:** lucide-react
- **Auth + Database:** Supabase (Auth + Postgres, มี Row Level Security)
- **Deploy:** Netlify หรือ Vercel (ผูกกับ GitHub, auto-deploy เมื่อ push)
- **Fonts (Google Fonts):** `IBM Plex Sans Thai` (UI/ข้อความไทย) + `Space Grotesk` (ตัวเลขเงิน/มาร์จิ้น)

---

## 3. โครงหน้า (routes)

- `/login` — สมัคร/ล็อกอิน (email+password, ปุ่ม "Sign in with Google")
- `/` — หน้าเครื่องคำนวณ (ต้องล็อกอินก่อน ถ้ายังไม่ล็อกอินให้ redirect ไป `/login`)
- ปุ่ม logout ที่มุมขวาบน แสดงอีเมลผู้ใช้

Protected route: ใช้ Supabase session ตรวจใน middleware/layout ถ้าไม่มี session → redirect `/login`

---

## 4. ฟีเจอร์เครื่องคำนวณ (พอร์ตจาก artifact เดิม + เพิ่ม persistence)

### 4.1 อินพุตต้นทุน (บาท, ต่อชิ้น)
- ต้นทุนสินค้า (cogs)
- ค่าขนส่งที่ร้านออกเอง (shipping)
- ค่าบรรจุ/แพ็ก (packaging)
- ค่าหยิบ/ดำเนินการ (handling)
- ต้นทุนอื่นๆ (other)
- `totalCost = cogs + shipping + packaging + handling + other`

### 4.2 ต่อแพลตฟอร์ม (Shopee / TikTok / Lazada แยกกัน)
- เลือกประเภทร้าน: `general` | `mall`
- เลือกหมวดสินค้า (12 หมวด, ดูข้อ 5)
- ค่าคอมมิชชั่น % (auto จากตารางอัตราตามหมวด+ประเภทร้าน, override ได้)
- ค่าธรรมเนียมธุรกรรม % (default 3.21)
- ค่าธรรมเนียมบริการ % (default 0)
- **ค่าแอด %** (ของยอดขาย)
- **ค่านายหน้า Affiliate %** (ของยอดขาย, **นับเป็นต้นทุน** — ดูข้อ 6)
- ราคาขายเฉพาะแพลตฟอร์ม (ใช้ในโหมดเช็คกำไร, ถ้าเว้นว่างใช้ราคากลาง)

### 4.3 ค่าร่วม (global)
- โหมด: `price` (หาราคาขายจากกำไรที่ต้องการ) | `profit` (เช็คกำไรจากราคาที่ตั้ง)
- กำไรที่ต้องการ: เลือก `%` ของราคาขาย หรือ `บาท` คงที่ (โหมด price)
- ราคาตั้งกลาง (โหมด profit, ใช้เป็นค่าเริ่มต้นทุกแพลตฟอร์ม)
- ส่วนลด/โค้ดที่ร้านออกเอง: เลือก `%` หรือ `บาท`
- สวิตช์ "ร้านจด VAT" (คิด VAT ขาย 7% แบบราคารวม VAT)

### 4.4 หน้าตั้งค่าอัตราค่าคอม (ปุ่มฟันเฟือง ⚙, modal)
- แท็บแยก 3 แพลตฟอร์ม
- ตารางแก้อัตราทั้ง 12 หมวด × (ทั่วไป / Mall) แก้เป็น % ได้
- ปุ่ม **ล็อก** ต่อหมวด: เมื่อล็อก → อัตรานั้นเป็นค่าทางการ แก้ในตารางไม่ได้ และช่อง override บนการ์ดจะถูกข้าม
- ปุ่ม **รีเซ็ต**: คืนค่าตั้งต้น (ข้อ 5) และปลดล็อกทั้งหมด
- **ค่าที่แก้/ล็อกทั้งหมดต้องบันทึกลงฐานข้อมูลของผู้ใช้ (persist)**

### 4.5 ผลลัพธ์ (การ์ดต่อแพลตฟอร์ม)
- กล่อง "ค่าธรรมเนียมหมวดนี้" เห็นตลอด: chip ค่าคอม/ธุรกรรม/บริการ + รวม %
- โหมด profit: ช่องตั้งราคาแบบ stepper `−  [ราคา]  +` (ปรับทีละ 5 บาท) พิมพ์เองได้
- แสดง: ราคาตั้ง (หรือราคาตั้งแนะนำในโหมด price), ผู้ซื้อจ่ายจริง (ถ้ามีส่วนลด)
- **กำไรสุทธิ (บาท) + มาร์จิ้น (%)** — เน้น % ตัวใหญ่ พร้อมสีบอกสุขภาพ:
  - เขียว `#059669` เมื่อ ≥ 15% · เหลือง `#D97706` เมื่อ 5–15% · แดง `#E11D48` เมื่อ < 5%
- ตารางสรุปหักต้นทุน/ค่าธรรมเนียม (ดูข้อ 6)
- ป้าย "กำไรดีสุด" บนแพลตฟอร์มที่กำไรสูงสุด

### 4.6 แผงข้อมูลภาษีสรรพากร (พับได้)
เนื้อหาอ้างอิง: เกณฑ์จด VAT รายได้เกิน 1.8 ล้านบาท/ปี; ค่าธรรมเนียมธุรกรรม 3.21% = 3% + VAT 7%; ภาษีเงินได้บุคคลธรรมดา ม.40(8) หักเหมา 60% หรือตามจริง ยื่น ภ.ง.ด.94/90; นิติบุคคล SME (ยกเว้น 3 แสนแรก, 15% ช่วง 3 แสน–3 ล้าน, 20% เกิน 3 ล้าน); ระบบ e-Payment ธนาคารส่งข้อมูลให้สรรพากร — พร้อมหมายเหตุว่าเป็นข้อมูลทั่วไป ควรปรึกษาผู้ทำบัญชี

---

## 5. ตารางอัตราค่าคอมตั้งต้น (รวม VAT แล้ว) — เก็บเป็น constant ในโค้ด

12 หมวด (key): `electronics, computer, appliance, fashion, beauty, health, home, baby, sports, toys, jewelry, other`  
ป้ายไทย: อิเล็กทรอนิกส์/มือถือ, คอมพิวเตอร์/สำนักงาน, เครื่องใช้ไฟฟ้าในบ้าน, แฟชั่น/เสื้อผ้า, ความงาม/สกินแคร์, สุขภาพ/อาหารเสริม, ของใช้ในบ้าน, แม่และเด็ก, กีฬา/กลางแจ้ง, ของเล่น/งานอดิเรก, เครื่องประดับ/นาฬิกา, อื่นๆ

รูปแบบ `[ทั่วไป, Mall]`:

```ts
// TikTok Shop — จาก rate card ทางการ (รวม VAT)
tiktok = {
  electronics:[6.42,5.35], computer:[6.42,5.35], appliance:[9.63,10.70],
  fashion:[11.77,13.91], beauty:[10.70,13.91], health:[10.70,13.91],
  home:[10.70,13.91], baby:[10.70,13.91], sports:[10.70,13.91],
  toys:[10.70,13.91], jewelry:[10.70,12.84], other:[10.70,13.91],
}

// Shopee — จาก rate card ทางการ มีผล 1 มิ.ย. 69 (คอลัมน์อัตราปกติ รวม VAT)
shopee = {
  electronics:[7.49,7.49], computer:[7.49,7.49], appliance:[13.38,14.45],
  fashion:[14.98,17.12], beauty:[13.91,17.12], health:[13.91,17.12],
  home:[13.91,17.12], baby:[13.91,17.12], sports:[13.91,17.12],
  toys:[13.91,17.12], jewelry:[14.98,17.12], other:[13.91,17.12],
}

// Lazada — ยังเป็นค่าประมาณ (ยังไม่มี rate card ทางการ) รอผู้ใช้อัปเดตผ่านฟันเฟือง
lazada = {
  electronics:[8.56,9.63], computer:[8.56,9.63], appliance:[8.56,9.63],
  fashion:[10.70,12.84], beauty:[10.70,12.84], health:[10.70,12.84],
  home:[10.70,11.77], baby:[10.70,11.77], sports:[10.70,11.77],
  toys:[10.70,11.77], jewelry:[10.70,12.84], other:[10.70,11.77],
}
```

หมายเหตุ: Shopee/TikTok มีอัตราพิเศษต่ำในบางหมวดย่อย (เช่น โทรศัพท์/คอม/เกมคอนโซล ~7.49%, ทองคำ ~8%) และ Shopee มีคอลัมน์ลดสำหรับ PRIME/ผู้ขายรายเล็ก — ให้ผู้ใช้แก้เองผ่านฟันเฟือง

---

## 6. สูตรคำนวณ (สำคัญ — ต้องตรงเป๊ะ)

ตัวแปรต่อแพลตฟอร์ม:
- `commission` = override (ถ้ามีและหมวดไม่ถูกล็อก) มิฉะนั้นดึงจากตารางตามหมวด+ประเภทร้าน
- `f = (commission + transaction + service) / 100`  ← ค่าธรรมเนียมแพลตฟอร์ม
- `a = (ads + affiliate) / 100`  ← ต้นทุนผันแปร (affiliate นับเป็นต้นทุน)
- `VAT = 7/107`
- `R = (1 - f - a) * (vatOn ? 100/107 : 1)`  ← ตัวคูณกำไรสุทธิบนราคาที่ผู้ซื้อจ่าย (N)

**โหมด price (หาราคาขาย):**
```
ถ้ากำไรเป็นบาท T:   N = (totalCost + T) / R
ถ้ากำไรเป็น % m:    N = totalCost / (R - m/100)     // ต้อง R - m/100 > 0 มิฉะนั้น invalid
แปลง N -> ราคาตั้ง (list): 
   ส่วนลด %: list = N / (1 - d)        (d = discount/100, ต้อง d < 1)
   ส่วนลดบาท: list = N + discountBaht
```

**โหมด profit (เช็คกำไร):**
```
list = ราคาต่อแพลตฟอร์ม (ถ้าเว้นว่าง = ราคากลาง)
N (ผู้ซื้อจ่ายจริง):
   ส่วนลด %:  N = list * (1 - d)
   ส่วนลดบาท: N = list - discountBaht      (ถ้า N < 0 => invalid)
```

**คำนวณผล (ทั้งสองโหมด):**
```
commissionAmt = commission/100 * N
transactionAmt = transaction/100 * N
serviceAmt = service/100 * N
adsAmt = ads/100 * N
affiliateAmt = affiliate/100 * N
feeAmt = commissionAmt + transactionAmt + serviceAmt
vatNet = vatOn ? N * VAT * (1 - f - a) : 0        // VAT ขาย - VAT ซื้อที่ขอคืนจากค่าธรรมเนียม/แอด/นายหน้า
profit = N - totalCost - affiliateAmt - adsAmt - feeAmt - vatNet
margin = N > 0 ? profit / N * 100 : 0
รวมต้นทุน (แสดงผล) = totalCost + affiliateAmt      // affiliate จัดกลุ่มอยู่ในต้นทุน
```

**แพลตฟอร์มกำไรดีสุด** = อันที่ `profit` สูงสุด (เฉพาะที่ valid)

**การจัดกลุ่มในตารางสรุป (ตามลำดับ):**
1. ต้นทุนสินค้า/อื่นๆ = `totalCost`
2. ค่าคอม Affiliate x% = `affiliateAmt`  (ถ้า > 0)
3. **รวมต้นทุน** (bold) = `totalCost + affiliateAmt`
4. ค่าธรรมเนียมการขาย (คอมฯ) x%
5. ค่าธรรมเนียมธุรกรรม x%
6. ค่าธรรมเนียมบริการ x% (ถ้า > 0)
7. ค่าแอด x% (ถ้า > 0)
8. VAT นำส่งสุทธิ (ถ้าเปิด VAT)

---

## 7. ฐานข้อมูล (Supabase)

บัญชีผู้ใช้จัดการโดย Supabase Auth (`auth.users`)

ตารางเดียวเก็บการตั้งค่าต่อผู้ใช้ (เก็บเป็น JSON เพื่อความยืดหยุ่น):

```sql
create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "own settings - select" on public.user_settings
  for select using (auth.uid() = user_id);
create policy "own settings - upsert" on public.user_settings
  for insert with check (auth.uid() = user_id);
create policy "own settings - update" on public.user_settings
  for update using (auth.uid() = user_id);
```

**`data` (jsonb) เก็บ:**
- `rateOverrides`: อัตราที่ผู้ใช้แก้ `{ [platform]: { [categoryKey]: [general, mall] } }`
- `locks`: หมวดที่ล็อก `{ "platform:categoryKey": true }`
- `defaults`: ต้นทุนเริ่มต้น, ads/affiliate เริ่มต้นต่อแพลตฟอร์ม, vatOn, ฯลฯ (optional)

**พฤติกรรม:** โหลดค่าตอนล็อกอิน (merge กับค่าตั้งต้นในโค้ด) และ auto-save เมื่อผู้ใช้แก้ค่าในฟันเฟือง (debounce ~500ms) — ค่าตั้งต้นในตารางข้อ 5 อยู่ในโค้ด, ฐานข้อมูลเก็บเฉพาะส่วนที่ผู้ใช้แก้/ล็อก

---

## 8. ดีไซน์ (คงสไตล์เดิม — modern, easy to use)

- พื้นหลัง `#EEF0F4`, การ์ดขาว `rounded-2xl` เงานุ่ม `shadow-sm ring-1 ring-slate-200`
- สีประจำแพลตฟอร์ม: Shopee `#EE4D2D`, TikTok `#FE2C55`, Lazada `#4B1FA6`
- สีหลักของแอป (ปุ่มโหมด/สวิตช์): เขียวเข้ม `#0E7C6B`
- ตัวเลขเงิน/%: ใช้ `Space Grotesk` + `tabular-nums`
- มือถือเป็นหลัก (responsive): การ์ด 3 แพลตฟอร์ม stack บนจอเล็ก, grid 3 คอลัมน์บนจอใหญ่
- ปุ่ม/ช่องกรอกแตะง่าย, stepper ราคามีปุ่ม −/+ ชัดเจน

---

## 9. Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```
(ตั้งใน Netlify/Vercel dashboard ด้วย) ตั้งค่า Google OAuth provider ใน Supabase Auth และใส่ redirect URL ของโดเมนจริง

---

## 10. ขั้นตอน deploy

1. `create-next-app` (TypeScript, Tailwind, App Router)
2. ติดตั้ง `@supabase/supabase-js` และ `@supabase/ssr`, `lucide-react`
3. สร้างโปรเจกต์ Supabase → รัน SQL ข้อ 7 → เปิด Email + Google provider
4. ทำหน้า `/login`, middleware ป้องกัน route, หน้าเครื่องคำนวณ (พอร์ตจาก `price-calculator.jsx`)
5. ต่อ save/load `user_settings`
6. push ขึ้น GitHub → เชื่อม Netlify (หรือ Vercel) → ใส่ env vars → deploy
7. (ทางเลือก) ผูกโดเมนของตัวเอง

---

## 11. Acceptance criteria (เช็คว่าเสร็จ)

- [ ] สมัคร/ล็อกอินด้วย email+password และ Google ได้ เข้าหน้าคำนวณได้เฉพาะเมื่อล็อกอิน
- [ ] คำนวณตรงตามสูตรข้อ 6 ทั้งโหมด price และ profit (ตรวจกับเวอร์ชัน artifact)
- [ ] เลือกหมวด+ประเภทร้าน → ค่าคอมเปลี่ยนอัตโนมัติตามตารางข้อ 5
- [ ] affiliate ถูกนับเป็นต้นทุน (อยู่ในกลุ่ม "รวมต้นทุน")
- [ ] โหมด profit ตั้งราคาต่อแพลตฟอร์มได้ + มาร์จิ้น % เด้งทันทีพร้อมสีสุขภาพ
- [ ] ฟันเฟืองแก้อัตราทุกหมวด + ล็อกได้ และค่าถูกบันทึกถาวร (รีเฟรช/ล็อกอินใหม่แล้วยังอยู่)
- [ ] ออนไลน์ 24 ชม. เข้าผ่านลิงก์จริงได้
- [ ] เปิดบนมือถือแล้วใช้ง่าย

---

## 12. หมายเหตุความถูกต้องของข้อมูล

อัตราค่าคอมเปลี่ยนบ่อย (โดยเฉพาะ TikTok ปี 2569 ปรับหลายรอบ; Shopee มีผล 1 มิ.ย. 69) ให้เก็บวันที่อ้างอิงไว้ใน UI และเปิดให้ผู้ใช้แก้เองผ่านฟันเฟืองเสมอ — Lazada ยังเป็นค่าประมาณ ควรอัปเดตเมื่อได้ rate card ทางการ
