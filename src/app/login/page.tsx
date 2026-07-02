"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// ล้างข้อมูล session เก่าที่อาจค้าง/เสียอยู่ในเบราว์เซอร์ (กัน error เรื่อง header)
let alreadyCleared = false;
function clearStaleSupabaseAuth() {
  if (alreadyCleared || typeof window === "undefined") return;
  alreadyCleared = true;
  try {
    document.cookie.split(";").forEach((c) => {
      const name = c.split("=")[0].trim();
      if (name.startsWith("sb-")) {
        document.cookie = `${name}=; Max-Age=0; path=/`;
        document.cookie = `${name}=; Max-Age=0; path=/; domain=${location.hostname}`;
      }
    });
    Object.keys(window.localStorage).forEach((k) => {
      if (k.startsWith("sb-")) window.localStorage.removeItem(k);
    });
  } catch {
    // ไม่เป็นไรถ้าล้างไม่ได้
  }
}

// แปลงข้อความ error จาก Supabase เป็นภาษาไทยที่เข้าใจง่าย
function describeAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "อีเมลหรือรหัสผ่านไม่ถูกต้อง — ลองตรวจดูว่าไม่มีเว้นวรรค และพิมพ์ตัวพิมพ์เล็ก/ใหญ่ให้ตรง";
  if (m.includes("email not confirmed"))
    return "บัญชีนี้ยังไม่ได้ยืนยันอีเมล — ให้สร้างผู้ใช้แบบเปิด Auto Confirm ใน Supabase";
  if (m.includes("rate limit") || m.includes("too many"))
    return "ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสัก 1 นาทีแล้วลองใหม่";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "อีเมลนี้มีบัญชีอยู่แล้ว — ลองเข้าสู่ระบบแทน";
  return "ดำเนินการไม่สำเร็จ: " + msg;
}

const badgeStyle = "text-[11px] font-semibold text-white px-2.5 py-0.5 rounded-full";

export default function LoginPage() {
  clearStaleSupabaseAuth();

  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPassword,
      });
      if (error) {
        setError(describeAuthError(error.message));
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: cleanPassword,
      });
      if (error) {
        setError(describeAuthError(error.message));
        setLoading(false);
        return;
      }
      if (data.session) {
        router.push("/");
        router.refresh();
      } else {
        setInfo(
          "สมัครเรียบร้อย! กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ (หรือปิดการยืนยันอีเมลใน Supabase ก็เข้าได้ทันที)"
        );
        setMode("login");
        setLoading(false);
      }
    }
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
    if (error) {
      setError("เข้าสู่ระบบด้วย Google ไม่สำเร็จ: " + error.message);
      setGoogleLoading(false);
    }
    // ถ้าสำเร็จ เบราว์เซอร์จะถูกพาไป Google เอง
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#EEF0F4] px-6">
      <div className="w-full max-w-[380px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_50px_-20px_rgba(20,22,26,0.25)]">
        {/* แถบสีสามแพลตฟอร์ม */}
        <div
          className="h-1.5"
          style={{
            background:
              "linear-gradient(90deg, #EE4D2D 0 33%, #FE2C55 33% 66%, #4B1FA6 66% 100%)",
          }}
        />
        <div className="px-7 pb-7 pt-7">
          <div className="mb-3.5 flex gap-1.5">
            <span className={badgeStyle} style={{ background: "#EE4D2D" }}>Shopee</span>
            <span className={badgeStyle} style={{ background: "#FE2C55" }}>TikTok</span>
            <span className={badgeStyle} style={{ background: "#4B1FA6" }}>Lazada</span>
          </div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">
            {mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
          </h1>
          <p className="mb-5 mt-1.5 text-[13px] text-slate-500">
            เครื่องคำนวณราคาขาย &amp; กำไร ของร้านคุณ
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">อีเมล</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-[#0E7C6B] focus:ring-2 focus:ring-[#0E7C6B]/25"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-500">รหัสผ่าน</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 pr-14 text-sm outline-none transition focus:border-[#0E7C6B] focus:ring-2 focus:ring-[#0E7C6B]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0E7C6B] hover:underline"
                >
                  {showPassword ? "ซ่อน" : "ดู"}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-600">
                {error}
              </div>
            )}
            {info && (
              <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#0E7C6B] py-3 text-[15px] font-semibold text-white transition hover:bg-[#0b6858] disabled:opacity-60"
            >
              {loading
                ? "กำลังดำเนินการ..."
                : mode === "login"
                ? "เข้าสู่ระบบ"
                : "สมัครสมาชิก"}
            </button>
          </form>

          <div className="my-4 flex items-center gap-2.5 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            หรือ
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            onClick={handleGoogle}
            disabled={googleLoading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <svg className="h-[18px] w-[18px]" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            {googleLoading ? "กำลังพาไป Google..." : "เข้าสู่ระบบด้วย Google"}
          </button>

          <p className="mt-4 text-center text-xs text-slate-500">
            {mode === "login" ? "ยังไม่มีบัญชี? " : "มีบัญชีอยู่แล้ว? "}
            <button
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
                setInfo(null);
              }}
              className="font-semibold text-[#0E7C6B] hover:underline"
            >
              {mode === "login" ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}
            </button>
          </p>
          <p className="mt-3.5 text-center text-[11px] text-slate-400">
            🔒 ข้อมูลอัตราค่าคอมที่คุณตั้ง/ล็อกไว้ จะถูกบันทึกในบัญชีนี้
          </p>
        </div>
      </div>
    </div>
  );
}
