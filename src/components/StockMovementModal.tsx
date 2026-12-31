"use client";

import { useState, useEffect, type FormEvent } from "react";
import {
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  Minus,
  Plus,
} from "lucide-react";
import type { MovementType, Part, StockActionInput } from "@/types/inventory";
import { formatNumber } from "@/lib/format";

interface StockMovementModalProps {
  open: boolean;
  part: Part | null;
  initialType: MovementType;
  canViewCost: boolean;
  canStockIn: boolean;
  canStockOut: boolean;
  canStockCount: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: StockActionInput) => Promise<void>;
}

const MODE_CONFIG: Record<
  MovementType,
  {
    title: string;
    subtitle: string;
    qtyLabel: string;
    refPlaceholder: string;
    notePlaceholder: string;
    buttonLabel: string;
    accentBg: string;
    buttonBg: string;
  }
> = {
  in: {
    title: "รับเข้าสต๊อก (+)",
    subtitle: "เพิ่มจำนวนอะไหล่เข้าคลังสินค้า",
    qtyLabel: "จำนวนที่รับเข้า",
    refPlaceholder: "เลขที่ใบเสร็จ / ใบส่งของ (เช่น INV-6901)",
    notePlaceholder: "เช่น รับของจากร้านอะไหล่ประจำ",
    buttonLabel: "ยืนยันรับเข้าสต๊อก",
    accentBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    buttonBg: "bg-emerald-600 hover:bg-emerald-700",
  },
  out: {
    title: "เบิกออกสต๊อก (-)",
    subtitle: "ตัดยอดอะไหล่สำหรับงานซ่อมลูกค้า",
    qtyLabel: "จำนวนที่เบิกออก",
    refPlaceholder: "ทะเบียนรถลูกค้า / เลขใบงาน (เช่น กท-4821)",
    notePlaceholder: "เช่น เบิกเปลี่ยนถ่ายน้ำมันเครื่องเช็คระยะ",
    buttonLabel: "ยืนยันเบิกออกสต๊อก",
    accentBg: "bg-rose-50 text-rose-700 border-rose-200",
    buttonBg: "bg-rose-600 hover:bg-rose-700",
  },
  count_adjust: {
    title: "นับปรับยอดสต๊อก",
    subtitle: "ระบุยอดจริงที่นับได้บนชั้นวาง ระบบจะคำนวณส่วนต่างให้อัตโนมัติ",
    qtyLabel: "จำนวนจริงที่นับได้",
    refPlaceholder: "รหัสรอบนับ (เช่น COUNT-2026-12)",
    notePlaceholder: "เช่น นับสต๊อกประจำสัปดาห์",
    buttonLabel: "บันทึกยอดนับจริง",
    accentBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    buttonBg: "bg-indigo-600 hover:bg-indigo-700",
  },
};

export function StockMovementModal({
  open,
  part,
  initialType,
  canViewCost,
  canStockIn,
  canStockOut,
  canStockCount,
  saving,
  onClose,
  onSubmit,
}: StockMovementModalProps) {
  const [mode, setMode] = useState<MovementType>(initialType);
  const [quantity, setQuantity] = useState<number>(1);
  const [unitCost, setUnitCost] = useState<string>("");
  const [referenceNo, setReferenceNo] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  useEffect(() => {
    if (!open || !part) return;
    setMode(initialType);
    setQuantity(initialType === "count_adjust" ? part.quantity : 1);
    setUnitCost(String(Number(part.cost_price)));
    setReferenceNo("");
    setNote("");
    setError(null);
  }, [open, part, initialType]);

  if (!open || !part) return null;

  const currentMode = MODE_CONFIG[mode];

  function handleModeSwitch(nextMode: MovementType) {
    if (!part) return;
    setMode(nextMode);
    setError(null);
    setQuantity(nextMode === "count_adjust" ? part.quantity : 1);
  }

  const previewAfter =
    mode === "in"
      ? part.quantity + quantity
      : mode === "out"
        ? part.quantity - quantity
        : quantity;

  const delta = previewAfter - part.quantity;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!part) return;
    setError(null);

    if (mode !== "count_adjust" && quantity <= 0) {
      setError("กรุณาระบุจำนวนมากกว่า 0");
      return;
    }
    if (mode === "out" && quantity > part.quantity) {
      setError(`สต๊อกคงเหลือไม่พอ (คงเหลือ ${part.quantity} ${part.unit})`);
      return;
    }
    if (mode === "count_adjust" && quantity < 0) {
      setError("จำนวนที่นับได้ต้องไม่ติดลบ");
      return;
    }

    const parsedCost =
      mode === "in" && unitCost.trim() !== "" ? parseFloat(unitCost) : null;

    try {
      await onSubmit({
        partId: part.id,
        movementType: mode,
        quantity,
        unitCost:
          parsedCost !== null && !Number.isNaN(parsedCost) ? parsedCost : null,
        referenceNo: referenceNo.trim(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกการเคลื่อนไหวสต๊อกได้"
      );
    }
  }

  const quickSteps = mode === "in" ? [1, 5, 10, 12] : [1, 2, 4, 6];

  return (
    <div
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movement-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="pr-3">
            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {part.sku}
            </span>
            <h2
              id="movement-modal-title"
              className="mt-1 text-base sm:text-lg font-bold text-slate-900 leading-snug"
            >
              {part.name}
            </h2>
            {part.location ? (
              <p className="text-xs text-slate-500 mt-0.5">
                ตำแหน่ง: {part.location}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1.5 bg-slate-100 p-1.5 mx-5 mt-4 rounded-2xl">
          {canStockIn ? (
            <button
              type="button"
              onClick={() => handleModeSwitch("in")}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                mode === "in"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowDownToLine className="h-4 w-4" />
              รับเข้า
            </button>
          ) : null}
          {canStockOut ? (
            <button
              type="button"
              onClick={() => handleModeSwitch("out")}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                mode === "out"
                  ? "bg-white text-rose-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowUpFromLine className="h-4 w-4" />
              เบิกออก
            </button>
          ) : null}
          {canStockCount ? (
            <button
              type="button"
              onClick={() => handleModeSwitch("count_adjust")}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                mode === "count_adjust"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              นับปรับยอด
            </button>
          ) : null}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {/* Live Before -> After Preview */}
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${currentMode.accentBg}`}
          >
            <div>
              <p className="text-xs opacity-80">คงเหลือปัจจุบัน</p>
              <p className="text-xl font-bold">
                {formatNumber(part.quantity)}{" "}
                <span className="text-xs font-normal">{part.unit}</span>
              </p>
            </div>
            <div className="text-center px-2">
              <span className="inline-block rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold">
                {delta > 0 ? `+${formatNumber(delta)}` : formatNumber(delta)}
              </span>
            </div>
            <div className="text-right">
              <p className="text-xs opacity-80">ยอดใหม่หลังบันทึก</p>
              <p
                className={`text-xl font-bold ${
                  previewAfter < 0 ? "text-red-600" : ""
                }`}
              >
                {formatNumber(previewAfter)}{" "}
                <span className="text-xs font-normal">{part.unit}</span>
              </p>
            </div>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {/* Touch-friendly Quantity Stepper */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              {currentMode.qtyLabel} ({part.unit})
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setQuantity((prev) =>
                    Math.max(mode === "count_adjust" ? 0 : 1, prev - 1)
                  )
                }
                aria-label="ลดจำนวน"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 transition cursor-pointer"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                type="number"
                min={mode === "count_adjust" ? 0 : 1}
                value={quantity}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  setQuantity(Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
                }}
                className="h-12 w-full rounded-xl border border-slate-300 text-center text-xl font-bold text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
              <button
                type="button"
                onClick={() => setQuantity((prev) => prev + 1)}
                aria-label="เพิ่มจำนวน"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 transition cursor-pointer"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>

            {mode !== "count_adjust" ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickSteps.map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setQuantity(step)}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      quantity === step
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {mode === "in" ? `+${step}` : `-${step}`} {part.unit}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {mode === "in" && canViewCost ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ราคาทุนต่อหน่วยรอบนี้ (บาท)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="เว้นว่างเพื่อใช้ราคาทุนเดิม"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              เลขอ้างอิง / ทะเบียนรถ
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder={currentMode.refPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              หมายเหตุ
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={currentMode.notePlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || previewAfter < 0}
              className={`rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50 transition cursor-pointer ${currentMode.buttonBg}`}
            >
              {saving ? "กำลังบันทึก..." : currentMode.buttonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
