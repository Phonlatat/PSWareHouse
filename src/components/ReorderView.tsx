"use client";

import { useMemo, useState } from "react";
import {
  ShoppingCart,
  Copy,
  Check,
  Download,
  Send,
  Store,
  Phone,
  MessageCircle,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type {
  Part,
  ShopSettings,
  Supplier,
} from "@/types/inventory";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatNumber, getStockStatus } from "@/lib/format";

interface ReorderViewProps {
  parts: Part[];
  suppliers: Supplier[];
  settings: ShopSettings;
  canViewCost: boolean;
  canStockIn: boolean;
  onQuickStockIn: (part: Part) => void;
  onNotifyToast: (type: "success" | "error", message: string) => void;
}

export function ReorderView({
  parts,
  suppliers,
  settings,
  canViewCost,
  canStockIn,
  onQuickStockIn,
  onNotifyToast,
}: ReorderViewProps) {
  const [orderQtyMap, setOrderQtyMap] = useState<Record<number, number>>({});
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [sendingLine, setSendingLine] = useState(false);

  const supplierMap = useMemo(() => {
    const map = new Map<number, Supplier>();
    for (const s of suppliers) map.set(s.id, s);
    return map;
  }, [suppliers]);

  const lowStockParts = useMemo(() => {
    return parts
      .filter((p) => getStockStatus(p.quantity, p.min_stock) !== "normal")
      .sort((a, b) => a.quantity - b.quantity);
  }, [parts]);

  function getOrderQty(part: Part): number {
    if (Object.prototype.hasOwnProperty.call(orderQtyMap, part.id)) {
      return orderQtyMap[part.id];
    }
    const target = Math.max(part.min_stock * 2, part.min_stock + 2, 2);
    return Math.max(1, target - part.quantity);
  }

  function updateOrderQty(partId: number, val: number) {
    setOrderQtyMap((prev) => ({
      ...prev,
      [partId]: Math.max(1, Number.isNaN(val) ? 1 : val),
    }));
  }

  const groupedBySupplier = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; supplier: Supplier | null; items: Part[] }
    >();

    for (const part of lowStockParts) {
      const sup = part.supplier_id
        ? (supplierMap.get(part.supplier_id) ?? null)
        : null;
      const key = sup ? `sup-${sup.id}` : "unassigned";
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(part);
      } else {
        groups.set(key, { key, supplier: sup, items: [part] });
      }
    }

    return Array.from(groups.values());
  }, [lowStockParts, supplierMap]);

  const totalEstimatedCost = useMemo(() => {
    return lowStockParts.reduce((sum, part) => {
      const qty = Object.prototype.hasOwnProperty.call(orderQtyMap, part.id)
        ? orderQtyMap[part.id]
        : Math.max(
            1,
            Math.max(part.min_stock * 2, part.min_stock + 2, 2) - part.quantity
          );
      return sum + qty * Number(part.cost_price);
    }, 0);
  }, [lowStockParts, orderQtyMap]);

  function buildSupplierLineText(supplier: Supplier | null, items: Part[]) {
    const header = [
      `📦 สั่งซื้ออะไหล่ - ${settings.shop_name || "อู่ ป.เซอร์วิส"}`,
      supplier ? `ถึงร้าน: ${supplier.name}` : "รายการอะไหล่ต้องสั่งซื้อ",
      `วันที่: ${new Date().toLocaleDateString("th-TH")}`,
      "------------------------",
    ];

    const lines = items.map((p, idx) => {
      const qty = getOrderQty(p);
      const brandStr = p.brand ? ` (${p.brand})` : "";
      const modelStr = p.vehicle_model ? ` [รุ่น: ${p.vehicle_model}]` : "";
      return `${idx + 1}. ${p.name}${brandStr}${modelStr}\n   จำนวนสั่ง: ${qty} ${p.unit} (คงเหลือ ${p.quantity})`;
    });

    const footer = [
      "------------------------",
      `รวมทั้งหมด ${items.length} รายการ`,
      settings.shop_phone ? `ติดต่ออู่: ${settings.shop_phone}` : "",
    ].filter(Boolean);

    return [...header, ...lines, ...footer].join("\n");
  }

  function buildFullLowStockSummary() {
    const header = [
      `⚠️ แจ้งเตือนสต๊อกใกล้หมด - ${settings.shop_name || "อู่ ป.เซอร์วิส"}`,
      `วันที่ ${new Date().toLocaleDateString("th-TH")} (${lowStockParts.length} รายการ)`,
      "------------------------",
    ];
    const lines = lowStockParts.map((p, idx) => {
      const status = p.quantity === 0 ? "🔴 หมด" : "🟡 ใกล้หมด";
      const supName = p.supplier_id
        ? ` | ร้าน: ${supplierMap.get(p.supplier_id)?.name ?? "-"}`
        : "";
      return `${idx + 1}. ${status} ${p.name}\n   คงเหลือ ${p.quantity}/${p.min_stock} ${p.unit} (แนะนำสั่ง ${getOrderQty(p)} ${p.unit})${supName}`;
    });
    return [...header, ...lines].join("\n");
  }

  async function handleCopyText(groupKey: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedGroupId(groupKey);
      onNotifyToast("success", "คัดลอกข้อความสั่งซื้อสำหรับส่ง LINE แล้ว");
      window.setTimeout(() => setCopiedGroupId(null), 2500);
    } catch {
      onNotifyToast("error", "ไม่สามารถคัดลอกข้อความได้");
    }
  }

  function handleExportCsv() {
    if (lowStockParts.length === 0) return;
    const headers = [
      "รหัส SKU",
      "ชื่ออะไหล่",
      "ยี่ห้อ",
      "รุ่นรถ",
      "ร้านอะไหล่เจ้าประจำ",
      "เบอร์โทรร้าน",
      "คงเหลือ",
      "จุดสั่งซื้อขั้นต่ำ",
      "จำนวนที่ต้องการสั่ง",
      "หน่วย",
      ...(canViewCost ? ["ราคาทุน/หน่วย", "ประมาณการยอดสั่งซื้อ"] : []),
    ];

    const rows = lowStockParts.map((part) => {
      const sup = part.supplier_id ? supplierMap.get(part.supplier_id) : null;
      const orderQty = getOrderQty(part);
      return [
        part.sku,
        part.name,
        part.brand,
        part.vehicle_model,
        sup?.name ?? "ยังไม่ระบุร้าน",
        sup?.phone ?? "",
        part.quantity,
        part.min_stock,
        orderQty,
        part.unit,
        ...(canViewCost
          ? [Number(part.cost_price), orderQty * Number(part.cost_price)]
          : []),
      ];
    });

    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(`ps-service-reorder-${today}.csv`, headers, rows);
    onNotifyToast("success", "ส่งออกไฟล์ Excel (.csv) เรียบร้อยแล้ว");
  }

  async function handleSendLineAlert() {
    if (lowStockParts.length === 0) return;
    setSendingLine(true);
    try {
      const res = await fetch("/api/notifications/line", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetId: settings.line_target_id,
          message: buildFullLowStockSummary(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        onNotifyToast(
          "error",
          data.error ?? "ส่งแจ้งเตือน LINE ไม่สำเร็จ"
        );
        return;
      }
      onNotifyToast("success", data.message ?? "ส่งแจ้งเตือนเข้า LINE แล้ว");
    } catch {
      onNotifyToast("error", "ไม่สามารถเชื่อมต่อ API แจ้งเตือน LINE ได้");
    } finally {
      setSendingLine(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 p-4 sm:p-5 text-white shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              <ShoppingCart className="h-3.5 w-3.5" />
              รายการต้องสั่งซื้อ (Reorder List)
            </div>
            <h2 className="mt-1.5 text-lg sm:text-xl font-bold">
              อะไหล่ใกล้หมด / หมดสต๊อก ({lowStockParts.length} รายการ)
            </h2>
            <p className="text-xs sm:text-sm text-orange-50 mt-0.5">
              แยกตามร้านอะไหล่เจ้าประจำ พร้อมคัดลอกส่ง LINE หรือส่งออกไฟล์ Excel ได้ทันที
              {canViewCost && lowStockParts.length > 0 ? (
                <>
                  {" "}
                  • ประมาณการงบสั่งซื้อ{" "}
                  <strong>{formatCurrency(totalEstimatedCost)}</strong>
                </>
              ) : null}
            </p>
          </div>

          {lowStockParts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 shadow-xs hover:bg-orange-50 cursor-pointer"
              >
                <Download className="h-4 w-4 text-orange-600" />
                ส่งออก Excel (.csv)
              </button>
              <button
                type="button"
                onClick={handleSendLineAlert}
                disabled={sendingLine}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {sendingLine ? "กำลังส่ง..." : "ส่งแจ้งเตือน LINE"}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {lowStockParts.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-xs ring-1 ring-slate-200/80">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            สต๊อกทุกรายการอยู่ในเกณฑ์ปกติ!
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            ยังไม่มีอะไหล่ที่ต่ำกว่าจุดสั่งซื้อขั้นต่ำในขณะนี้
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedBySupplier.map((group) => {
            const lineText = buildSupplierLineText(group.supplier, group.items);
            const groupTotal = group.items.reduce(
              (acc, p) => acc + getOrderQty(p) * Number(p.cost_price),
              0
            );
            const isCopied = copiedGroupId === group.key;

            return (
              <section
                key={group.key}
                className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/80"
              >
                {/* Supplier Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3.5 sm:px-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Store className="h-4 w-4 text-orange-600 shrink-0" />
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        {group.supplier
                          ? group.supplier.name
                          : "ยังไม่ระบุร้านอะไหล่เจ้าประจำ"}
                      </h3>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        {group.items.length} รายการ
                      </span>
                    </div>
                    {group.supplier ? (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {group.supplier.phone ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" />
                            {group.supplier.phone}
                          </span>
                        ) : null}
                        {group.supplier.line_id ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <MessageCircle className="h-3.5 w-3.5" />
                            LINE: {group.supplier.line_id}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {canViewCost ? (
                      <span className="text-xs text-slate-600 mr-1">
                        ประมาณ{" "}
                        <strong className="text-slate-900">
                          {formatCurrency(groupTotal)}
                        </strong>
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleCopyText(group.key, lineText)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        isCopied
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          คัดลอกส่ง LINE ร้านนี้
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Items List */}
                <div className="divide-y divide-slate-100">
                  {group.items.map((part) => {
                    const orderQty = getOrderQty(part);
                    const isOut = part.quantity === 0;
                    return (
                      <div
                        key={part.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                isOut
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {isOut ? "หมดสต๊อก" : "ใกล้หมด"}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                              {part.sku}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-slate-900">
                            {part.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            คงเหลือ{" "}
                            <strong
                              className={
                                isOut ? "text-rose-600" : "text-amber-700"
                              }
                            >
                              {formatNumber(part.quantity)}
                            </strong>{" "}
                            / จุดสั่งซื้อ {formatNumber(part.min_stock)}{" "}
                            {part.unit}
                            {canViewCost ? (
                              <>
                                {" "}
                                • ทุน {formatCurrency(Number(part.cost_price))}
                              </>
                            ) : null}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5">
                          <div className="flex items-center gap-1.5">
                            <label className="text-xs text-slate-500 whitespace-nowrap">
                              สั่งซื้อ:
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={orderQty}
                              onChange={(e) =>
                                updateOrderQty(
                                  part.id,
                                  parseInt(e.target.value || "1", 10)
                                )
                              }
                              className="w-18 rounded-xl border border-slate-300 px-2.5 py-1.5 text-center text-sm font-bold text-slate-900 focus:border-orange-500 focus:outline-none"
                            />
                            <span className="text-xs text-slate-500">
                              {part.unit}
                            </span>
                          </div>

                          {canStockIn ? (
                            <button
                              type="button"
                              onClick={() => onQuickStockIn(part)}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              รับของเข้า
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
