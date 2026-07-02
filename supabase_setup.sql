-- ============================================================
--  เครื่องคำนวณราคาขาย & กำไร — โครงฐานข้อมูล Supabase
--  วิธีใช้: เปิด Supabase > SQL Editor > New query > วางทั้งหมดนี้ > Run
-- ============================================================

-- ตารางเดียวเก็บการตั้งค่าต่อผู้ใช้ (เก็บเป็น JSON เพื่อความยืดหยุ่น)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- เปิด Row Level Security เพื่อให้แต่ละคนเห็น/แก้ได้เฉพาะข้อมูลของตัวเอง
alter table public.user_settings enable row level security;

-- กัน error "already exists" เวลารันซ้ำ
drop policy if exists "own settings - select" on public.user_settings;
drop policy if exists "own settings - insert" on public.user_settings;
drop policy if exists "own settings - update" on public.user_settings;

create policy "own settings - select" on public.user_settings
  for select using (auth.uid() = user_id);

create policy "own settings - insert" on public.user_settings
  for insert with check (auth.uid() = user_id);

create policy "own settings - update" on public.user_settings
  for update using (auth.uid() = user_id);

-- ============================================================
--  โครงของคอลัมน์ data (jsonb) ที่แอปบันทึก:
--  {
--    "rateOverrides": { "shopee": { "fashion": [14.98, 17.12] }, ... },
--    "locks":         { "shopee:fashion": true, ... },
--    "defaults":      { "mode": "price", "cogs": "100", ... , "platforms": [...] }
--  }
--  ค่าตั้งต้นของอัตราค่าคอมอยู่ในโค้ด (src/lib/calc.ts)
--  ฐานข้อมูลเก็บเฉพาะส่วนที่ผู้ใช้แก้/ล็อก
-- ============================================================
