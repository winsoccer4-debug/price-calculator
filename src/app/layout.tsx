import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "เครื่องคำนวณราคาขาย & กำไร",
  description:
    "คำนวณราคาขาย/กำไรของสินค้า เทียบ Shopee, TikTok Shop, Lazada พร้อมค่าธรรมเนียมจริง แอด ส่วนลด และ VAT",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
