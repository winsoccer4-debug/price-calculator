import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// ปลายทางหลังล็อกอินด้วย Google: แลก ?code= เป็น session แล้วส่งเข้าหน้าคำนวณ
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // รองรับทั้งตอนรันในเครื่องและตอน deploy หลัง proxy
      const forwardedHost = request.headers.get("x-forwarded-host");
      const isLocalEnv = process.env.NODE_ENV === "development";
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`);
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`);
      } else {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  // แลก code ไม่สำเร็จ -> กลับหน้า login พร้อมข้อความ
  return NextResponse.redirect(`${origin}/login?error=oauth`);
}
