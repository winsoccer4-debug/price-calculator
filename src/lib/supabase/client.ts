import { createBrowserClient } from "@supabase/ssr";

// ตัวเชื่อมต่อ Supabase สำหรับฝั่งเบราว์เซอร์ (ใช้ในหน้าจอที่ผู้ใช้กดปุ่มต่าง ๆ)
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
