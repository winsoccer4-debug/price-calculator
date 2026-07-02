"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown, Info, TrendingUp, Settings2, Receipt, Truck, Package, Tag,
  Settings, X, RotateCcw, Lock, Unlock, LogOut, Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  CATEGORIES, DEFAULT_RATES, PLATFORM_META, PLATFORM_ORDER, RATES_AS_OF,
  baht, pct, num, marginColor, cloneRates, computePlatform, defaultPlatforms,
  type Rates, type Locks, type PlatformInput, type PlatformId, type Mode,
  type AmountType, type StoreType, type GlobalCtx,
} from "@/lib/calc";

/* ── โครงข้อมูลที่บันทึกลงฐานข้อมูลต่อผู้ใช้ ── */
interface SettingsData {
  rateOverrides?: Partial<Record<PlatformId, Record<string, [number, number]>>>;
  locks?: Locks;
  defaults?: {
    mode?: Mode;
    cogs?: string; shipping?: string; packaging?: string; handling?: string; other?: string;
    profitType?: AmountType; profitValue?: string; sellPrice?: string;
    discountType?: AmountType; discountValue?: string; vatOn?: boolean;
    platforms?: PlatformInput[];
  };
}

// รวมอัตราที่ผู้ใช้แก้ (override) เข้ากับค่าตั้งต้นในโค้ด
function mergeRates(overrides?: SettingsData["rateOverrides"]): Rates {
  const r = cloneRates(DEFAULT_RATES);
  if (overrides) {
    (Object.keys(overrides) as PlatformId[]).forEach((pid) => {
      const cats = overrides[pid];
      if (!cats) return;
      Object.keys(cats).forEach((cat) => {
        if (r[pid] && r[pid][cat]) r[pid][cat] = [cats[cat][0], cats[cat][1]];
      });
    });
  }
  return r;
}

// เก็บเฉพาะอัตราที่ต่างจากค่าตั้งต้น (ให้ฐานข้อมูลเก็บแต่ส่วนที่ผู้ใช้แก้)
function diffRates(rates: Rates): SettingsData["rateOverrides"] {
  const out: SettingsData["rateOverrides"] = {};
  PLATFORM_ORDER.forEach((pid) => {
    Object.keys(rates[pid]).forEach((cat) => {
      const [g, m] = rates[pid][cat];
      const [dg, dm] = DEFAULT_RATES[pid][cat];
      if (g !== dg || m !== dm) {
        if (!out[pid]) out[pid] = {};
        out[pid]![cat] = [g, m];
      }
    });
  });
  return out;
}

export default function Calculator({
  userEmail,
  userId,
  initialData,
}: {
  userEmail: string;
  userId: string;
  initialData: SettingsData;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const d = initialData.defaults ?? {};

  const [mode, setMode] = useState<Mode>(d.mode ?? "price");

  // ต้นทุน
  const [cogs, setCogs] = useState(d.cogs ?? "100");
  const [shipping, setShipping] = useState(d.shipping ?? "0");
  const [packaging, setPackaging] = useState(d.packaging ?? "5");
  const [handling, setHandling] = useState(d.handling ?? "0");
  const [other, setOther] = useState(d.other ?? "0");

  const [profitType, setProfitType] = useState<AmountType>(d.profitType ?? "percent");
  const [profitValue, setProfitValue] = useState(d.profitValue ?? "20");
  const [sellPrice, setSellPrice] = useState(d.sellPrice ?? "250");

  const [discountType, setDiscountType] = useState<AmountType>(d.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(d.discountValue ?? "0");
  const [vatOn, setVatOn] = useState<boolean>(d.vatOn ?? false);

  const [platforms, setPlatforms] = useState<PlatformInput[]>(
    d.platforms && d.platforms.length === 3 ? d.platforms : defaultPlatforms()
  );

  const [showTax, setShowTax] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [rates, setRates] = useState<Rates>(() => mergeRates(initialData.rateOverrides));
  const [locks, setLocks] = useState<Locks>(initialData.locks ?? {});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const setRate = (pid: PlatformId, catKey: string, idx: 0 | 1, v: string) =>
    setRates((prev) => {
      const nx = cloneRates(prev);
      nx[pid][catKey][idx] = v === "" ? 0 : num(v);
      return nx;
    });
  const isLocked = (pid: PlatformId, catKey: string) => !!locks[`${pid}:${catKey}`];
  const toggleLock = (pid: PlatformId, catKey: string) =>
    setLocks((prev) => {
      const nx = { ...prev };
      const k = `${pid}:${catKey}`;
      if (nx[k]) delete nx[k];
      else nx[k] = true;
      return nx;
    });
  const resetRates = () => {
    setRates(cloneRates(DEFAULT_RATES));
    setLocks({});
  };

  const totalCost = num(cogs) + num(shipping) + num(packaging) + num(handling) + num(other);
  const setP = (id: PlatformId, k: keyof PlatformInput, v: string | boolean) =>
    setPlatforms((ps) => ps.map((p) => (p.id === id ? { ...p, [k]: v } : p)));

  const ctx: GlobalCtx = {
    mode, profitType, profitValue, sellPrice, discountType, discountValue, vatOn, totalCost,
  };
  const results = useMemo(
    () => platforms.map((p) => computePlatform(p, rates, locks, ctx)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [platforms, rates, locks, mode, profitType, profitValue, sellPrice, discountType, discountValue, vatOn, totalCost]
  );

  const bestId = useMemo(() => {
    const v = results.filter((r) => r.valid && isFinite(r.profit));
    return v.length ? v.reduce((a, b) => (b.profit > a.profit ? b : a)).id : null;
  }, [results]);
  const hasDiscount = num(discountValue) > 0;

  /* ── บันทึกลงฐานข้อมูลอัตโนมัติ (debounce ~500ms) ── */
  const firstRun = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return; // ไม่บันทึกตอนโหลดครั้งแรก
    }
    setSaveState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const data: SettingsData = {
        rateOverrides: diffRates(rates),
        locks,
        defaults: {
          mode, cogs, shipping, packaging, handling, other,
          profitType, profitValue, sellPrice, discountType, discountValue, vatOn,
          platforms,
        },
      };
      const { error } = await supabase
        .from("user_settings")
        .upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
      setSaveState(error ? "idle" : "saved");
      if (!error) setTimeout(() => setSaveState("idle"), 1500);
    }, 500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates, locks, mode, cogs, shipping, packaging, handling, other, profitType, profitValue, sellPrice, discountType, discountValue, vatOn, platforms]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#EEF0F4] text-[#14161A]">
      <div className="max-w-6xl mx-auto px-4 py-5 sm:px-6 lg:px-8">
        {/* แถบผู้ใช้ + ออกจากระบบ */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="hidden sm:inline">เข้าสู่ระบบเป็น</span>
            <span className="font-semibold text-slate-700 truncate max-w-[180px] sm:max-w-none">{userEmail}</span>
            <SaveBadge state={saveState} />
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-[#E11D48] px-3 py-1.5 rounded-lg bg-white ring-1 ring-slate-200 shadow-sm transition"
          >
            <LogOut size={15} /> ออกจากระบบ
          </button>
        </div>

        {/* Header */}
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full text-white" style={{ background: "#EE4D2D" }}>Shopee</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full text-white" style={{ background: "#FE2C55" }}>TikTok</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full text-white" style={{ background: "#4B1FA6" }}>Lazada</span>
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight leading-tight">เครื่องคำนวณราคาขาย &amp; กำไร</h1>
            <p className="text-sm text-slate-500 mt-1">เลือกหมวดสินค้าแยกรายแพลตฟอร์ม · รวมค่าขนส่ง แอด ส่วนลด และ VAT ตามสรรพากรไทย</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-white ring-1 ring-slate-200 p-1 shadow-sm">
              {([{ k: "price", label: "หาราคาขาย" }, { k: "profit", label: "เช็คกำไร" }] as const).map((m) => (
                <button key={m.k} onClick={() => setMode(m.k)}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${mode === m.k ? "bg-[#0E7C6B] text-white shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                  {m.label}
                </button>
              ))}
            </div>
            <button onClick={() => setShowSettings(true)} title="ตั้งค่าอัตราค่าธรรมเนียมการขาย (คอมฯ) ทุกหมวด"
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white ring-1 ring-slate-200 shadow-sm text-slate-500 hover:text-[#0E7C6B] hover:ring-[#0E7C6B] transition">
              <Settings size={20} />
            </button>
          </div>
        </header>

        <div className="grid lg:grid-cols-[340px_1fr] gap-5">
          {/* ── Control panel ── */}
          <div className="space-y-4">
            <Card>
              <SectionTitle icon={<Package size={14} />}>ต้นทุนต่อชิ้น</SectionTitle>
              <div className="grid grid-cols-2 gap-3">
                <Field label="ต้นทุนสินค้า" value={cogs} onChange={setCogs} />
                <Field label="ค่าขนส่ง (ร้านออกเอง)" value={shipping} onChange={setShipping} icon={<Truck size={12} />} />
                <Field label="ค่าบรรจุ / แพ็ก" value={packaging} onChange={setPackaging} />
                <Field label="ค่าหยิบ / ดำเนินการ" value={handling} onChange={setHandling} />
                <div className="col-span-2"><Field label="ต้นทุนอื่นๆ" value={other} onChange={setOther} /></div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex justify-between items-baseline">
                <span className="text-sm text-slate-500">รวมต้นทุน</span>
                <span className="num text-lg font-semibold">฿{baht(totalCost)}</span>
              </div>
            </Card>

            {mode === "price" ? (
              <Card>
                <SectionTitle icon={<TrendingUp size={14} />}>กำไรที่ต้องการ</SectionTitle>
                <Segmented options={[{ k: "percent", label: "% ของราคาขาย" }, { k: "baht", label: "บาท (คงที่)" }]} value={profitType} onChange={(v) => setProfitType(v as AmountType)} />
                <div className="mt-3"><Field label={profitType === "percent" ? "กำไร (%)" : "กำไร (฿)"} value={profitValue} onChange={setProfitValue} suffix={profitType === "percent" ? "%" : "฿"} /></div>
              </Card>
            ) : (
              <Card>
                <SectionTitle icon={<Tag size={14} />}>ราคาตั้ง (ค่าเริ่มต้นทุกแพลตฟอร์ม)</SectionTitle>
                <Field label="ตั้งแยกรายแพลตฟอร์มได้ในการ์ด" value={sellPrice} onChange={setSellPrice} suffix="฿" />
              </Card>
            )}

            <Card>
              <SectionTitle icon={<Tag size={14} />}>ส่วนลด / โค้ดที่ร้านออกเอง</SectionTitle>
              <Segmented options={[{ k: "percent", label: "%" }, { k: "baht", label: "บาท" }]} value={discountType} onChange={(v) => setDiscountType(v as AmountType)} />
              <div className="mt-3"><Field label={discountType === "percent" ? "ส่วนลด (%)" : "ส่วนลด (฿)"} value={discountValue} onChange={setDiscountValue} suffix={discountType === "percent" ? "%" : "฿"} /></div>
            </Card>

            <Card>
              <button onClick={() => setVatOn((v) => !v)} className="w-full flex items-center justify-between text-left">
                <div className="flex items-center gap-2.5">
                  <Receipt size={16} className="text-slate-400" />
                  <div>
                    <div className="text-sm font-semibold">ร้านจดทะเบียน VAT</div>
                    <div className="text-[11px] text-slate-400">คิด VAT ขาย 7% แบบราคารวม VAT</div>
                  </div>
                </div>
                <span className={`shrink-0 w-11 h-6 rounded-full relative transition ${vatOn ? "bg-[#0E7C6B]" : "bg-slate-200"}`}>
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${vatOn ? "left-[22px]" : "left-0.5"}`} />
                </span>
              </button>
            </Card>

            {/* แผงภาษีสรรพากร */}
            <Card pad={false}>
              <button onClick={() => setShowTax((s) => !s)} className="w-full flex items-center justify-between px-4 py-3 text-left">
                <span className="flex items-center gap-2 text-sm font-semibold"><Info size={15} className="text-[#0E7C6B]" />ภาษีสรรพากรที่เกี่ยวข้อง</span>
                <ChevronDown size={16} className={`text-slate-400 transition ${showTax ? "rotate-180" : ""}`} />
              </button>
              {showTax && (
                <div className="px-4 pb-4 text-[12px] leading-relaxed text-slate-600 space-y-2.5">
                  <TaxRow t="VAT (ภาษีมูลค่าเพิ่ม)">รายได้เกิน 1.8 ล้านบาท/ปี ต้องจด VAT ภายใน 30 วัน — เก็บ VAT ขาย 7% นำส่ง และขอคืน VAT ซื้อได้ (ค่าธรรมเนียมแพลตฟอร์มมี VAT ขอคืนได้ถ้ามีใบกำกับภาษี) เปิดสวิตช์ด้านบนเพื่อให้ระบบคิดให้</TaxRow>
                  <TaxRow t="ค่าธรรมเนียมธุรกรรม 3.21%">= ค่าบริการ 3% + VAT 7% (3 × 1.07) เก็บจากยอดคำสั่งซื้อรวมค่าส่งที่ผู้ซื้อจ่าย</TaxRow>
                  <TaxRow t="ภาษีเงินได้ — บุคคลธรรมดา">รายได้ขายออนไลน์เป็นเงินได้ประเภท 40(8) หักค่าใช้จ่ายตามจริงหรือเหมา 60% ยื่น ภ.ง.ด.94 (ครึ่งปี) และ ภ.ง.ด.90 (ทั้งปี)</TaxRow>
                  <TaxRow t="ภาษีเงินได้ — นิติบุคคล">คิดจากกำไรสุทธิ SME: 300,000 แรกยกเว้น, 300,001–3 ล้าน 15%, เกิน 3 ล้าน 20%</TaxRow>
                  <TaxRow t="ระบบ e-Payment">ธนาคาร/แพลตฟอร์มส่งข้อมูลธุรกรรมลักษณะเฉพาะให้สรรพากร (เข้าเกณฑ์ ~3,000 ครั้ง/ปี หรือ 400 ครั้ง + ยอด 2 ล้านบาท/ปี) ยอดขายออนไลน์จึงตรวจสอบได้</TaxRow>
                  <p className="text-[11px] text-slate-400 pt-1">* ข้อมูลทั่วไปเพื่อการวางแผน ไม่ใช่คำแนะนำทางภาษี ควรปรึกษาผู้ทำบัญชี</p>
                </div>
              )}
            </Card>
          </div>

          {/* ── Results ── */}
          <div className="grid md:grid-cols-3 gap-4 content-start">
            {results.map((r) => {
              const isBest = r.id === bestId && r.valid;
              return (
                <div key={r.id} className="relative bg-white rounded-2xl shadow-sm flex flex-col overflow-hidden ring-1 ring-slate-200"
                  style={isBest ? { boxShadow: `0 8px 24px -8px ${r.accent}66`, outline: `2px solid ${r.accent}` } : {}}>
                  <div className="h-1.5 w-full" style={{ background: r.accent }} />
                  <div className="p-4 flex flex-col flex-1">
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-bold text-[15px]" style={{ color: r.accent }}>{r.name}</span>
                      {isBest && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: r.accent }}>กำไรดีสุด</span>}
                    </div>

                    {/* selectors */}
                    <div className="space-y-2 mb-3">
                      <Segmented small options={[{ k: "general", label: "ร้านทั่วไป" }, { k: "mall", label: r.mallLabel }]} value={r.storeType} onChange={(v) => setP(r.id, "storeType", v as StoreType)} accent={r.accent} />
                      <SelectBox value={r.category} onChange={(v) => setP(r.id, "category", v)}
                        options={CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} />
                    </div>

                    {/* ค่าธรรมเนียมหมวดนี้ — เห็นตลอด */}
                    <div className="rounded-xl border p-2.5 mb-3" style={{ borderColor: `${r.accent}33`, background: `${r.accent}08` }}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1">
                          ค่าธรรมเนียมหมวดนี้{r.locked && <Lock size={9} style={{ color: r.accent }} />}
                        </span>
                        <span className="num text-sm font-bold" style={{ color: r.accent }}>รวม {pct(r.commission + num(r.transaction) + num(r.service))}%</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <FeeChip label="ค่าฯ การขาย (คอมฯ)" value={pct(r.commission)} accent={r.accent} strong />
                        <FeeChip label="ค่าฯ ธุรกรรม" value={pct(num(r.transaction))} accent={r.accent} />
                        {num(r.service) > 0 && <FeeChip label="ค่าฯ บริการ" value={pct(num(r.service))} accent={r.accent} />}
                      </div>
                    </div>

                    {/* ตั้งราคาขายรายแพลตฟอร์ม (โหมดเช็คกำไร) */}
                    {mode === "profit" && (() => {
                      const cur = r.price !== "" ? num(r.price) : num(sellPrice);
                      const step = (delta: number) => setP(r.id, "price", String(Math.max(0, Math.round((cur + delta) * 100) / 100)));
                      return (
                        <div className="mb-3">
                          <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">ตั้งราคาขายเอง</label>
                          <div className="flex items-stretch gap-1.5">
                            <button onClick={() => step(-5)} className="w-9 rounded-lg text-lg font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 transition">−</button>
                            <div className="flex-1 flex items-center rounded-lg ring-1 ring-slate-200 focus-within:ring-2 bg-white overflow-hidden" style={{ "--tw-ring-color": r.accent } as React.CSSProperties}>
                              <span className="pl-2.5 text-slate-400 text-sm">฿</span>
                              <input type="number" inputMode="decimal" value={r.price} placeholder={sellPrice}
                                onChange={(e) => setP(r.id, "price", e.target.value)}
                                className="num w-full px-1.5 py-2 text-center text-lg font-bold outline-none bg-transparent" />
                            </div>
                            <button onClick={() => step(5)} className="w-9 rounded-lg text-lg font-bold text-white transition" style={{ background: r.accent }}>+</button>
                          </div>
                        </div>
                      );
                    })()}

                    {!r.valid ? (
                      <div className="text-sm text-rose-600 bg-rose-50 rounded-lg p-3 mt-1">{r.reason} — ปรับค่าใหม่</div>
                    ) : (
                      <>
                        <div className="mb-2">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">{mode === "price" ? "ราคาตั้งแนะนำ" : "ราคาตั้ง"}</div>
                          <div className="num text-2xl font-bold">฿{baht(r.listPrice)}</div>
                          {hasDiscount && <div className="text-xs text-slate-500">ผู้ซื้อจ่ายจริง <span className="num">฿{baht(r.netPrice)}</span></div>}
                        </div>

                        <div className="rounded-xl p-3 mb-3" style={{ background: `${r.accent}0D` }}>
                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">กำไรสุทธิ / ชิ้น</div>
                              <div className={`num text-xl font-bold ${r.profit >= 0 ? "" : "text-rose-600"}`} style={r.profit >= 0 ? { color: r.accent } : {}}>฿{baht(r.profit)}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">มาร์จิ้น</div>
                              <div className="num text-3xl font-extrabold leading-none" style={{ color: marginColor(r.margin) }}>{pct(r.margin)}%</div>
                            </div>
                          </div>
                          <div className="mt-2.5 h-2 rounded-full bg-slate-200/70 overflow-hidden">
                            <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, r.margin))}%`, background: marginColor(r.margin) }} />
                          </div>
                        </div>

                        <dl className="text-xs space-y-1">
                          <Row label="ต้นทุนสินค้า / อื่นๆ" value={`-฿${baht(totalCost)}`} />
                          {num(r.affiliate) > 0 && <Row label={`ค่าคอม Affiliate ${pct(num(r.affiliate))}%`} value={`-฿${baht(r.affiliateAmt)}`} />}
                          <Row label="รวมต้นทุน" value={`-฿${baht(totalCost + r.affiliateAmt)}`} bold />
                          <Row label={<span className="inline-flex items-center gap-1">ค่าธรรมเนียมการขาย (คอมฯ) {pct(r.commission)}%{r.locked && <Lock size={10} style={{ color: r.accent }} />}</span>} value={`-฿${baht(r.commissionAmt)}`} />
                          <Row label={`ค่าธรรมเนียมธุรกรรม ${pct(num(r.transaction))}%`} value={`-฿${baht(r.transactionAmt)}`} />
                          {num(r.service) > 0 && <Row label={`ค่าธรรมเนียมบริการ ${pct(num(r.service))}%`} value={`-฿${baht(r.serviceAmt)}`} />}
                          {num(r.ads) > 0 && <Row label={`ค่าแอด ${pct(num(r.ads))}%`} value={`-฿${baht(r.adsAmt)}`} />}
                          {vatOn && <Row label="VAT นำส่งสุทธิ" value={`-฿${baht(r.vatNet)}`} />}
                        </dl>

                        {/* ต้นทุนผันแปร — เห็นตลอด */}
                        <div className="mt-3 pt-3 border-t border-slate-100">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">% ของยอดขาย</div>
                          <div className="grid grid-cols-2 gap-2">
                            <MiniField label="ค่าคอม Affiliate (ต้นทุน)" value={r.affiliate} onChange={(v) => setP(r.id, "affiliate", v)} />
                            <MiniField label="ค่าแอด / โฆษณา" value={r.ads} onChange={(v) => setP(r.id, "ads", v)} />
                          </div>
                        </div>
                      </>
                    )}

                    {/* advanced */}
                    <button onClick={() => setP(r.id, "showAdv", !r.showAdv)} className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-600">
                      <Settings2 size={12} /> ปรับค่าธรรมเนียม {r.showAdv ? "▲" : "▼"}
                    </button>
                    {r.showAdv && (
                      <div className="mt-2 grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <MiniField label={r.locked ? "ค่าฯ การขาย % (ล็อก 🔒)" : "ค่าฯ การขาย % (แทนที่)"} value={r.locked ? "" : r.commissionOverride} onChange={(v) => setP(r.id, "commissionOverride", v)} disabled={r.locked} placeholder={`${pct(rates[r.id][r.category][r.storeType === "mall" ? 1 : 0])}`} />
                        <MiniField label="ค่าฯ ธุรกรรม %" value={r.transaction} onChange={(v) => setP(r.id, "transaction", v)} />
                        <MiniField label="ค่าฯ บริการ %" value={r.service} onChange={(v) => setP(r.id, "service", v)} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <footer className="mt-5 grid sm:grid-cols-2 gap-3 text-[11px] leading-relaxed text-slate-500">
          <div className="bg-white rounded-xl ring-1 ring-slate-200 p-3.5">
            <span className="font-semibold text-slate-600">อัตราค่าคอมเป็นค่าประมาณ</span> — ต่างตามหมวดย่อยและปรับบ่อย ({RATES_AS_OF}) กดปุ่มฟันเฟือง ⚙ ด้านบนเพื่อแก้อัตราทุกหมวดให้ตรง Seller Center ของคุณ ค่าที่แก้/ล็อกจะถูกบันทึกในบัญชีนี้อัตโนมัติ
          </div>
          <div className="bg-white rounded-xl ring-1 ring-slate-200 p-3.5">
            <span className="font-semibold text-slate-600">ยังไม่รวม</span> ภาษีเงินได้ · การคิด VAT ถือว่าราคารวม VAT แล้ว และขอคืน VAT ซื้อจากค่าธรรมเนียม/แอด/นายหน้าให้อัตโนมัติ (VAT ต้นทุนสินค้าไม่รวม — ปรึกษาผู้ทำบัญชี)
          </div>
        </footer>
      </div>

      {showSettings && (
        <SettingsModal rates={rates} setRate={setRate} resetRates={resetRates} isLocked={isLocked} toggleLock={toggleLock} onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}

/* ── UI bits ── */
function SaveBadge({ state }: { state: "idle" | "saving" | "saved" }) {
  if (state === "saving")
    return <span className="text-[11px] text-slate-400">กำลังบันทึก…</span>;
  if (state === "saved")
    return <span className="inline-flex items-center gap-0.5 text-[11px] text-[#059669]"><Check size={12} /> บันทึกแล้ว</span>;
  return null;
}

function SettingsModal({
  rates, setRate, resetRates, isLocked, toggleLock, onClose,
}: {
  rates: Rates;
  setRate: (pid: PlatformId, catKey: string, idx: 0 | 1, v: string) => void;
  resetRates: () => void;
  isLocked: (pid: PlatformId, catKey: string) => boolean;
  toggleLock: (pid: PlatformId, catKey: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<PlatformId>("shopee");
  const meta = PLATFORM_META[tab];
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
      <div onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Settings size={18} className="text-[#0E7C6B]" />
            <h3 className="font-bold text-[15px]">ตั้งค่าค่าธรรมเนียมการขาย (คอมมิชชั่น)</h3>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={resetRates} title="รีเซ็ตค่าและปลดล็อกทั้งหมด"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0E7C6B] px-2 py-1.5 rounded-lg hover:bg-slate-50">
              <RotateCcw size={13} /> รีเซ็ต
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X size={18} /></button>
          </div>
        </div>

        <div className="flex gap-1 px-4 pt-3">
          {PLATFORM_ORDER.map((id) => {
            const m = PLATFORM_META[id];
            const on = tab === id;
            return (
              <button key={id} onClick={() => setTab(id)}
                className="flex-1 text-sm font-semibold py-2 rounded-lg transition"
                style={on ? { background: m.accent, color: "#fff" } : { background: "#F1F3F6", color: "#64748b" }}>
                {m.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-[1fr_66px_66px_34px] gap-2 px-5 pt-4 pb-1 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
          <span>หมวดสินค้า</span>
          <span className="text-center">ทั่วไป %</span>
          <span className="text-center">{meta.mallLabel} %</span>
          <span className="text-center">ล็อก</span>
        </div>

        <div className="overflow-y-auto px-5 pb-2">
          {CATEGORIES.map((c) => {
            const locked = isLocked(tab, c.key);
            return (
              <div key={c.key} className={`grid grid-cols-[1fr_66px_66px_34px] gap-2 items-center py-1.5 border-b border-slate-50 rounded-lg ${locked ? "bg-slate-50/80" : ""}`}>
                <span className="text-[13px] text-slate-700 pl-1 flex items-center gap-1">{c.label}</span>
                <RateInput value={rates[tab][c.key][0]} onChange={(v) => setRate(tab, c.key, 0, v)} accent={meta.accent} disabled={locked} />
                <RateInput value={rates[tab][c.key][1]} onChange={(v) => setRate(tab, c.key, 1, v)} accent={meta.accent} disabled={locked} />
                <button onClick={() => toggleLock(tab, c.key)} title={locked ? "ปลดล็อก" : "ล็อกอัตรานี้"}
                  className="flex items-center justify-center h-8 rounded-lg transition"
                  style={locked ? { background: meta.accent, color: "#fff" } : { background: "#F1F3F6", color: "#94a3b8" }}>
                  {locked ? <Lock size={14} /> : <Unlock size={14} />}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 text-[11px] text-slate-500 leading-relaxed">
          ล็อก = อัตรานี้จะถูกใช้เป็นค่าคอมทางการเสมอ · แก้ในช่องไม่ได้ และช่อง &quot;แทนที่&quot; บนการ์ดจะถูกข้าม · ตัวเลขเป็น % ที่ถูกหักจริง (รวม VAT แล้ว) · ค่าถูกบันทึกอัตโนมัติ
        </div>
        <div className="px-5 py-3 border-t border-slate-100">
          <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-[#0E7C6B] text-white font-semibold text-sm hover:bg-[#0b6858] transition">เสร็จสิ้น</button>
        </div>
      </div>
    </div>
  );
}

function RateInput({ value, onChange, accent, disabled }: { value: number; onChange: (v: string) => void; accent: string; disabled: boolean }) {
  return (
    <input type="number" inputMode="decimal" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
      className={`num w-full text-center text-sm py-1.5 rounded-lg ring-1 outline-none focus:ring-2 ${disabled ? "bg-slate-100 text-slate-400 ring-slate-100 cursor-not-allowed" : "ring-slate-200"}`}
      style={{ caretColor: accent }}
      onFocus={(e) => { if (!disabled) e.target.style.boxShadow = `0 0 0 2px ${accent}`; }}
      onBlur={(e) => { e.target.style.boxShadow = "none"; }} />
  );
}

function Card({ children, pad = true }: { children: React.ReactNode; pad?: boolean }) {
  return <section className={`bg-white rounded-2xl ring-1 ring-slate-200 shadow-sm ${pad ? "p-4" : ""}`}>{children}</section>;
}
function SectionTitle({ children, icon }: { children: React.ReactNode; icon: React.ReactNode }) {
  return <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">{icon}{children}</h2>;
}
function Field({ label, value, onChange, suffix = "฿", icon }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; icon?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-[11px] text-slate-500 mb-1">{icon}{label}</span>
      <div className="flex items-center rounded-lg ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-[#0E7C6B] bg-white overflow-hidden transition">
        <input type="number" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="num w-full px-2.5 py-2 text-sm outline-none bg-transparent" />
        <span className="px-2 text-slate-400 text-sm">{suffix}</span>
      </div>
    </label>
  );
}
function MiniField({ label, value, onChange, placeholder, disabled }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean }) {
  return (
    <label className="block">
      <span className="text-[10px] text-slate-400 block mb-0.5">{label}</span>
      <input type="number" inputMode="decimal" value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className={`num w-full px-2 py-1.5 text-sm rounded-md ring-1 outline-none focus:ring-2 focus:ring-[#0E7C6B] placeholder:text-slate-300 placeholder:font-sans ${disabled ? "bg-slate-100 text-slate-400 ring-slate-100 cursor-not-allowed" : "ring-slate-200"}`} />
    </label>
  );
}
function Segmented({ options, value, onChange, small, accent }: { options: { k: string; label: string }[]; value: string; onChange: (v: string) => void; small?: boolean; accent?: string }) {
  return (
    <div className={`inline-flex rounded-lg bg-slate-100 p-1 w-full ${small ? "gap-0.5" : ""}`}>
      {options.map((t) => {
        const on = value === t.k;
        return (
          <button key={t.k} onClick={() => onChange(t.k)}
            className={`flex-1 rounded-md font-medium transition ${small ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"} ${on ? "bg-white shadow-sm text-slate-900" : "text-slate-500"}`}
            style={on && accent ? { color: accent } : {}}>
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
function SelectBox({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full text-sm rounded-lg ring-1 ring-slate-200 focus:ring-2 focus:ring-[#0E7C6B] outline-none bg-white pl-2.5 pr-8 py-2 cursor-pointer appearance-none">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={15} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
    </div>
  );
}
function FeeChip({ label, value, accent, strong }: { label: string; value: string; accent: string; strong?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-1 rounded-md px-2 py-1 text-[11px]"
      style={{ background: strong ? `${accent}1A` : "#fff", border: `1px solid ${accent}22` }}>
      <span className="text-slate-500">{label}</span>
      <span className="num font-bold" style={{ color: accent }}>{value}%</span>
    </span>
  );
}
function Row({ label, value, bold }: { label: React.ReactNode; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className={bold ? "font-semibold text-slate-700" : "text-slate-400"}>{label}</dt>
      <dd className={`num ${bold ? "font-semibold text-slate-700" : "text-slate-500"}`}>{value}</dd>
    </div>
  );
}
function TaxRow({ t, children }: { t: string; children: React.ReactNode }) {
  return <div><span className="font-semibold text-slate-700">{t}: </span>{children}</div>;
}
