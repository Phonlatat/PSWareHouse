"use client";

import { useMemo, useState } from "react";
import {
  Search,
  ClipboardCheck,
  Minus,
  Plus,
  Check,
  RotateCcw,
  MapPin,
  Save,
  ArrowUpDown,
} from "lucide-react";
import type { Category, Part, StockActionInput } from "@/types/inventory";
import { formatNumber, formatThaiDateTime } from "@/lib/format";

interface StockCountViewProps {
  parts: Part[];
  categories: Category[];
  saving: boolean;
  onSaveCountBatch: (items: StockActionInput[]) => Promise<void>;
}

export function StockCountView({
  parts,
  categories,
  saving,
  onSaveCountBatch,
}: StockCountViewProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortByLocation, setSortByLocation] = useState(true);
  const [countDrafts, setCountDrafts] = useState<Record<number, number>>({});
  const [referenceNo, setReferenceNo] = useState(() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `COUNT-${y}${m}${d}`;
  });
  const [note, setNote] = useState("ตรวจนับสต๊อกจริงบนชั้นวาง");

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = parts.filter((part) => {
      if (
        categoryFilter !== "all" &&
        String(part.category_id ?? "") !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        part.name.toLowerCase().includes(q) ||
        part.sku.toLowerCase().includes(q) ||
        part.location.toLowerCase().includes(q)
      );
    });
    if (!sortByLocation) return list;
    return [...list].sort((a, b) => {
      const locA = (a.location || "zzz").toLowerCase();
      const locB = (b.location || "zzz").toLowerCase();
      if (locA !== locB) return locA.localeCompare(locB, "th");
      return a.name.localeCompare(b.name, "th");
    });
  }, [parts, search, categoryFilter, sortByLocation]);

  const partById = useMemo(() => {
    const map = new Map<number, Part>();
    for (const p of parts) map.set(p.id, p);
    return map;
  }, [parts]);

  const draftEntries = useMemo(() => {
    return Object.entries(countDrafts)
      .map(([idStr, countedQty]) => {
        const part = partById.get(Number(idStr));
        if (!part) return null;
        return {
          part,
          countedQty,
          diff: countedQty - part.quantity,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [countDrafts, partById]);

  const diffCount = useMemo(
    () => draftEntries.filter((e) => e.diff !== 0).length,
    [draftEntries]
  );

  function setDraftValue(partId: number, value: number) {
    const safeVal = Math.max(0, Number.isNaN(value) ? 0 : value);
    setCountDrafts((prev) => ({
      ...prev,
      [partId]: safeVal,
    }));
  }

  function clearDraft(partId: number) {
    setCountDrafts((prev) => {
      const next = { ...prev };
      delete next[partId];
      return next;
    });
  }

  async function handleSaveAll() {
    if (draftEntries.length === 0) return;
    const payload: StockActionInput[] = draftEntries.map((entry) => ({
      partId: entry.part.id,
      movementType: "count_adjust",
      quantity: entry.countedQty,
      referenceNo: referenceNo.trim() || "COUNT",
      note:
        note.trim() ||
        (entry.diff === 0
          ? "ตรวจนับสต๊อก ยอดตรงกับระบบ"
          : "ตรวจนับสต๊อกและปรับยอดให้ตรงของจริง"),
    }));
    await onSaveCountBatch(payload);
    setCountDrafts({});
  }

  async function handleSaveSingle(part: Part) {
    const countedQty = countDrafts[part.id] ?? part.quantity;
    await onSaveCountBatch([
      {
        partId: part.id,
        movementType: "count_adjust",
        quantity: countedQty,
        referenceNo: referenceNo.trim() || "COUNT",
        note:
          note.trim() ||
          (countedQty === part.quantity
            ? "ตรวจนับสต๊อก ยอดตรงกับระบบ"
            : "ตรวจนับสต๊อกและปรับยอดให้ตรงของจริง"),
      },
    ]);
    clearDraft(part.id);
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 p-4 sm:p-5 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 text-xs font-medium text-orange-300">
              <ClipboardCheck className="h-3.5 w-3.5" />
              โหมดเดินนับสต๊อกด่วน
            </div>
            <h2 className="mt-1.5 text-lg sm:text-xl font-bold">
              ตรวจนับสต๊อกจริง อู่ ป.เซอร์วิส
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              กรอกจำนวนจริงที่นับได้บนชั้นวาง ระบบจะคำนวณส่วนต่างและบันทึกประวัติปรับยอดให้ทันที
            </p>
          </div>

          {draftEntries.length > 0 ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCountDrafts({})}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                ล้าง ({draftEntries.length})
              </button>
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md hover:bg-orange-600 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? "กำลังบันทึก..."
                  : `บันทึกทั้งหมด (${draftEntries.length})`}
              </button>
            </div>
          ) : null}
        </div>

        {/* Count Session Metadata */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              รหัสรอบนับสต๊อก
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-orange-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              หมายเหตุรอบนับ
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-orange-400 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Search & Category Bar */}
      <section className="flex flex-col sm:flex-row gap-2.5 rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่ออะไหล่, รหัส SKU หรือชั้นวาง (เช่น ชั้น A1)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="sm:w-52 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 focus:border-orange-500 focus:outline-none"
        >
          <option value="all">ทุกหมวดหมู่</option>
          {categories.map((cat) => (
            <option key={cat.id} value={String(cat.id)}>
              {cat.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSortByLocation((prev) => !prev)}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
            sortByLocation
              ? "border-orange-300 bg-orange-50 text-orange-700"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <ArrowUpDown className="h-4 w-4" />
          {sortByLocation ? "เรียงตามชั้นวาง" : "เรียงตามล่าสุด"}
        </button>
      </section>

      {/* Summary Strip when counting */}
      {draftEntries.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs sm:text-sm text-indigo-900">
          <span>
            รอบันทึก <strong>{draftEntries.length}</strong> รายการ
            {diffCount > 0 ? (
              <>
                {" "}
                (มียอดต่างจากระบบ{" "}
                <strong className="text-orange-700">{diffCount}</strong> รายการ)
              </>
            ) : (
              " (ตรงยอดทุกรายการ)"
            )}
          </span>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกทั้งหมด"}
          </button>
        </div>
      ) : null}

      {/* Count List */}
      <div className="space-y-2.5">
        {filteredParts.map((part) => {
          const isTouched = Object.prototype.hasOwnProperty.call(
            countDrafts,
            part.id
          );
          const currentVal = isTouched ? countDrafts[part.id] : part.quantity;
          const diff = currentVal - part.quantity;

          return (
            <div
              key={part.id}
              className={`rounded-2xl bg-white p-4 shadow-xs ring-1 transition ${
                isTouched
                  ? diff !== 0
                    ? "ring-orange-400 bg-orange-50/20"
                    : "ring-emerald-400 bg-emerald-50/20"
                  : "ring-slate-200/80"
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {part.sku}
                    </span>
                    {part.location ? (
                      <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        {part.location}
                      </span>
                    ) : null}
                    <span className="text-xs text-slate-400">
                      นับล่าสุด: {formatThaiDateTime(part.last_counted_at)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                    {part.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    ยอดในระบบ:{" "}
                    <strong className="text-slate-800">
                      {formatNumber(part.quantity)} {part.unit}
                    </strong>
                    {isTouched ? (
                      <span
                        className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          diff === 0
                            ? "bg-emerald-100 text-emerald-700"
                            : diff > 0
                              ? "bg-blue-100 text-blue-700"
                              : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {diff === 0
                          ? "ตรงยอด ✓"
                          : diff > 0
                            ? `เกิน +${formatNumber(diff)}`
                            : `ขาด ${formatNumber(diff)}`}
                      </span>
                    ) : null}
                  </p>
                </div>

                {/* Touch Stepper & Quick Confirm */}
                <div className="flex items-center justify-between md:justify-end gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDraftValue(part.id, currentVal - 1)}
                      aria-label="ลดจำนวน"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={currentVal}
                      onChange={(e) =>
                        setDraftValue(
                          part.id,
                          parseInt(e.target.value || "0", 10)
                        )
                      }
                      aria-label={`ยอดนับจริงของ ${part.name}`}
                      className="h-11 w-20 rounded-xl border border-slate-300 bg-white text-center text-base font-bold text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftValue(part.id, currentVal + 1)}
                      aria-label="เพิ่มจำนวน"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  {!isTouched ? (
                    <button
                      type="button"
                      onClick={() => setDraftValue(part.id, part.quantity)}
                      title="ยืนยันว่ายอดตรงกับระบบ"
                      className="inline-flex h-11 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 active:scale-95 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                      ตรงยอด
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSaveSingle(part)}
                      disabled={saving}
                      className="inline-flex h-11 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      บันทึก
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Save Bar */}
      {draftEntries.length > 0 ? (
        <div className="sticky bottom-20 lg:bottom-4 z-20 rounded-2xl bg-slate-900/95 backdrop-blur-md px-4 py-3 text-white shadow-xl ring-1 ring-white/15 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs sm:text-sm">
            นับแล้ว <strong>{draftEntries.length}</strong> รายการ
            {diffCount > 0 ? (
              <span className="text-orange-300">
                {" "}
                (ต่างจากระบบ {diffCount} รายการ)
              </span>
            ) : (
              <span className="text-emerald-300"> (ตรงยอดทั้งหมด)</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCountDrafts({})}
              disabled={saving}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              ล้าง
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "กำลังบันทึก..." : `บันทึกทั้งหมด (${draftEntries.length})`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
