import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Calculator from "@/components/Calculator";

// หน้าเครื่องคำนวณ (ต้องล็อกอินก่อน) — โหลดค่าที่ผู้ใช้บันทึกไว้จากฐานข้อมูล
export default async function Home() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // เผื่อกรณีเข้ามาตรงๆ โดยไม่มี session (middleware ปกติจะกันไว้แล้ว)
  if (!user) redirect("/login");

  const { data: row } = await supabase
    .from("user_settings")
    .select("data")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <Calculator
      userEmail={user.email ?? ""}
      userId={user.id}
      initialData={row?.data ?? {}}
    />
  );
}
