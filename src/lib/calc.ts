/* ─────────────────────────────────────────────────────────────
   ค่าคงที่ + สูตรคำนวณ (แยกออกจาก UI เพื่อความถูกต้อง/ทดสอบง่าย)
   สูตรทั้งหมดตรงตาม SPEC ข้อ 6 เป๊ะ
   ───────────────────────────────────────────────────────────── */

export type PlatformId = "shopee" | "tiktok" | "lazada";
export type StoreType = "general" | "mall";
export type Mode = "price" | "profit";
export type AmountType = "percent" | "baht";

// [general, mall] — % ที่ถูกหักจริง (รวม VAT แล้ว)
export type Rate = [number, number];
export type Rates = Record<PlatformId, Record<string, Rate>>;
export type Locks = Record<string, boolean>; // { "pid:catKey": true }

export const CATEGORIES: { key: string; label: string }[] = [
  { key: "electronics", label: "อิเล็กทรอนิกส์ / มือถือ" },
  { key: "computer", label: "คอมพิวเตอร์ / สำนักงาน" },
  { key: "appliance", label: "เครื่องใช้ไฟฟ้าในบ้าน" },
  { key: "fashion", label: "แฟชั่น / เสื้อผ้า" },
  { key: "beauty", label: "ความงาม / สกินแคร์" },
  { key: "health", label: "สุขภาพ / อาหารเสริม" },
  { key: "home", label: "ของใช้ในบ้าน" },
  { key: "baby", label: "แม่และเด็ก" },
  { key: "sports", label: "กีฬา / กลางแจ้ง" },
  { key: "toys", label: "ของเล่น / งานอดิเรก" },
  { key: "jewelry", label: "เครื่องประดับ / นาฬิกา" },
  { key: "other", label: "อื่นๆ" },
];

// อัตราค่าคอมตั้งต้น (รวม VAT แล้ว) — ค่าเริ่มต้นในโค้ด, ฐานข้อมูลเก็บเฉพาะส่วนที่ผู้ใช้แก้
export const DEFAULT_RATES: Rates = {
  shopee: {
    // จาก rate card ทางการ Shopee (มีผล 1 มิ.ย. 69) · คอลัมน์อัตราปกติ รวม VAT
    electronics: [7.49, 7.49], computer: [7.49, 7.49], appliance: [13.38, 14.45],
    fashion: [14.98, 17.12], beauty: [13.91, 17.12], health: [13.91, 17.12],
    home: [13.91, 17.12], baby: [13.91, 17.12], sports: [13.91, 17.12],
    toys: [13.91, 17.12], jewelry: [14.98, 17.12], other: [13.91, 17.12],
  },
  tiktok: {
    // จาก rate card ทางการ TikTok Shop · รวม VAT แล้ว
    electronics: [6.42, 5.35], computer: [6.42, 5.35], appliance: [9.63, 10.7],
    fashion: [11.77, 13.91], beauty: [10.7, 13.91], health: [10.7, 13.91],
    home: [10.7, 13.91], baby: [10.7, 13.91], sports: [10.7, 13.91],
    toys: [10.7, 13.91], jewelry: [10.7, 12.84], other: [10.7, 13.91],
  },
  lazada: {
    // ยังเป็นค่าประมาณ (ยังไม่มี rate card ทางการ) — ผู้ใช้แก้เองผ่าน ⚙
    electronics: [8.56, 9.63], computer: [8.56, 9.63], appliance: [8.56, 9.63],
    fashion: [10.7, 12.84], beauty: [10.7, 12.84], health: [10.7, 12.84],
    home: [10.7, 11.77], baby: [10.7, 11.77], sports: [10.7, 11.77],
    toys: [10.7, 11.77], jewelry: [10.7, 12.84], other: [10.7, 11.77],
  },
};

export const PLATFORM_META: Record<
  PlatformId,
  { name: string; accent: string; mallLabel: string }
> = {
  shopee: { name: "Shopee", accent: "#EE4D2D", mallLabel: "Shopee Mall" },
  tiktok: { name: "TikTok Shop", accent: "#FE2C55", mallLabel: "TikTok Mall" },
  lazada: { name: "Lazada", accent: "#4B1FA6", mallLabel: "LazMall" },
};

export const PLATFORM_ORDER: PlatformId[] = ["shopee", "tiktok", "lazada"];

export const VAT = 7 / 107;

// วันที่อ้างอิงของอัตราค่าคอม (แสดงใน UI ตาม SPEC ข้อ 12)
export const RATES_AS_OF = "อ้างอิง มิ.ย. 2569 · Lazada ยังเป็นค่าประมาณ";

/* ── ตัวช่วยจัดรูปแบบ ── */
export const baht = (n: number): string =>
  isFinite(n)
    ? n.toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";

export const pct = (n: number): string =>
  isFinite(n) ? n.toFixed(2).replace(/\.00$/, "") : "—";

export const num = (s: string | number): number => {
  const v = typeof s === "number" ? s : parseFloat(s);
  return isFinite(v) ? v : 0;
};

export const marginColor = (m: number): string =>
  !isFinite(m) ? "#64748b" : m >= 15 ? "#059669" : m >= 5 ? "#D97706" : "#E11D48";

/* ── สถานะต่อแพลตฟอร์ม (ค่าที่ผู้ใช้กรอกในการ์ด) ── */
export interface PlatformInput {
  id: PlatformId;
  storeType: StoreType;
  category: string;
  commissionOverride: string;
  transaction: string;
  service: string;
  ads: string;
  affiliate: string;
  price: string; // ราคาเฉพาะแพลตฟอร์ม (โหมด profit)
  showAdv: boolean;
}

/* ── ค่าร่วม (global) ที่ใช้คำนวณ ── */
export interface GlobalCtx {
  mode: Mode;
  profitType: AmountType;
  profitValue: string;
  sellPrice: string;
  discountType: AmountType;
  discountValue: string;
  vatOn: boolean;
  totalCost: number;
}

/* ── ผลลัพธ์ต่อแพลตฟอร์ม ── */
export interface PlatformResult extends PlatformInput {
  name: string;
  accent: string;
  mallLabel: string;
  commission: number;
  locked: boolean;
  valid: boolean;
  reason: string;
  listPrice: number;
  netPrice: number;
  commissionAmt: number;
  transactionAmt: number;
  serviceAmt: number;
  adsAmt: number;
  affiliateAmt: number;
  feeAmt: number;
  vatNet: number;
  profit: number;
  margin: number;
}

/**
 * คำนวณผลของแพลตฟอร์มเดียว — ตรงตาม SPEC ข้อ 6
 */
export function computePlatform(
  p: PlatformInput,
  rates: Rates,
  locks: Locks,
  ctx: GlobalCtx
): PlatformResult {
  const { mode, profitType, profitValue, sellPrice, discountType, discountValue, vatOn, totalCost } = ctx;

  const baseComm = rates[p.id][p.category][p.storeType === "mall" ? 1 : 0];
  const locked = !!locks[`${p.id}:${p.category}`];
  // ล็อก -> ใช้อัตราในตารางเสมอ, ไม่ล็อกและมี override -> ใช้ override
  const commission =
    !locked && p.commissionOverride !== "" ? num(p.commissionOverride) : baseComm;

  const f = (commission + num(p.transaction) + num(p.service)) / 100; // ค่าธรรมเนียมแพลตฟอร์ม
  const a = (num(p.ads) + num(p.affiliate)) / 100; // ต้นทุนผันแปร (affiliate นับเป็นต้นทุน)
  const R = (1 - f - a) * (vatOn ? 100 / 107 : 1);

  let listPrice = 0;
  let netPrice = 0;
  let valid = true;
  let reason = "";

  if (mode === "price") {
    if (profitType === "baht") {
      if (R <= 0) {
        valid = false;
        reason = "ค่าธรรมเนียมรวมสูงเกินไป";
      }
      netPrice = (totalCost + num(profitValue)) / R;
    } else {
      const m = num(profitValue) / 100;
      const denom = R - m;
      if (denom <= 0) {
        valid = false;
        reason = "กำไร% + ค่าธรรมเนียม สูงเกินไป";
      }
      netPrice = totalCost / denom;
    }
    if (discountType === "percent") {
      const d = num(discountValue) / 100;
      if (d >= 1) {
        valid = false;
        reason = "ส่วนลด ≥ 100%";
      }
      listPrice = netPrice / (1 - d);
    } else {
      listPrice = netPrice + num(discountValue);
    }
  } else {
    listPrice = p.price !== "" ? num(p.price) : num(sellPrice);
    netPrice =
      discountType === "percent"
        ? listPrice * (1 - num(discountValue) / 100)
        : listPrice - num(discountValue);
    if (netPrice < 0) {
      valid = false;
      reason = "ส่วนลดมากกว่าราคาขาย";
      netPrice = 0;
    }
  }

  const N = netPrice;
  const commissionAmt = (commission / 100) * N;
  const transactionAmt = (num(p.transaction) / 100) * N;
  const serviceAmt = (num(p.service) / 100) * N;
  const adsAmt = (num(p.ads) / 100) * N;
  const affiliateAmt = (num(p.affiliate) / 100) * N;
  const feeAmt = commissionAmt + transactionAmt + serviceAmt;
  // VAT ขาย - VAT ซื้อที่ขอคืนจากค่าธรรมเนียม/แอด/นายหน้า
  const vatNet = vatOn ? N * VAT * (1 - f - a) : 0;
  const profit = N - totalCost - affiliateAmt - adsAmt - feeAmt - vatNet;
  const margin = N > 0 ? (profit / N) * 100 : 0;

  return {
    ...p,
    ...PLATFORM_META[p.id],
    commission,
    locked,
    valid,
    reason,
    listPrice,
    netPrice: N,
    commissionAmt,
    transactionAmt,
    serviceAmt,
    adsAmt,
    affiliateAmt,
    feeAmt,
    vatNet,
    profit,
    margin,
  };
}

/* ── โครงค่าเริ่มต้นของ input แต่ละแพลตฟอร์ม ── */
export function defaultPlatforms(): PlatformInput[] {
  return PLATFORM_ORDER.map((id) => ({
    id,
    storeType: "general",
    category: "fashion",
    commissionOverride: "",
    transaction: "3.21",
    service: "0",
    ads: "0",
    affiliate: "0",
    price: "",
    showAdv: false,
  }));
}

/* ── deep clone อัตรา (กันแก้ทับค่าตั้งต้น) ── */
export function cloneRates(r: Rates): Rates {
  return JSON.parse(JSON.stringify(r));
}
