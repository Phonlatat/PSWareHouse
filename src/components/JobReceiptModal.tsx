"use client";

import { useEffect, useState } from "react";
import { X, Printer, Wrench, Copy, Check } from "lucide-react";
import type { JobOrder, ShopSettings } from "@/types/inventory";
import {
  formatCurrency,
  formatNumber,
  formatThaiDateTime,
} from "@/lib/format";

interface JobReceiptModalProps {
  job: JobOrder | null;
  settings: ShopSettings;
  onClose: () => void;
}

export function JobReceiptModal({
  job,
  settings,
  onClose,
}: JobReceiptModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!job) return;
    setCopied(false);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [job, onClose]);

  if (!job) return null;

  const isQuote = job.status === "quote";
  const partsTotal = job.items.reduce(
    (sum, item) => sum + item.quantity * Number(item.unit_price),
    0
  );
  const grandTotal = Math.max(
    0,
    partsTotal + Number(job.labor_cost) - Number(job.discount)
  );

  async function handleCopySummary() {
    if (!job) return;
    const lines: string[] = [
      `${settings.shop_name || "อู่ ป.เซอร์วิส"} — ${isQuote ? "ใบเสนอราคา" : "สรุปค่าบริการซ่อม"}`,
      `เลขที่: ${job.job_no}`,
      `ทะเบียนรถ: ${job.license_plate}${job.vehicle_model ? ` (${job.vehicle_model})` : ""}`,
      ...(job.mileage ? [`เลขไมล์: ${formatNumber(job.mileage)} กม.`] : []),
      ...(job.symptom ? [`อาการ/งานซ่อม: ${job.symptom}`] : []),
      "",
      "รายการ:",
      ...job.items.map(
        (item, idx) =>
          `${idx + 1}. ${item.part_name} × ${formatNumber(item.quantity)} ${item.part_unit} = ${formatCurrency(item.quantity * Number(item.unit_price))}`
      ),
      ...(Number(job.labor_cost) > 0
        ? [`• ค่าแรงช่าง: ${formatCurrency(Number(job.labor_cost))}`]
        : []),
      ...(Number(job.discount) > 0
        ? [`• ส่วนลด: -${formatCurrency(Number(job.discount))}`]
        : []),
      `รวมยอดสุทธิ: ${formatCurrency(grandTotal)}`,
      ...(settings.shop_phone ? [`ติดต่ออู่: ${settings.shop_phone}`] : []),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden"
      >
        {/* Action Bar (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900">
            {isQuote ? "ใบเสนอราคา (Quotation)" : "ใบแจ้งค่าบริการ / ใบเสร็จรับเงิน"}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  คัดลอกส่ง LINE
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div
          id="printable-receipt"
          className="flex-1 overflow-y-auto p-6 sm:p-8 text-slate-900 space-y-5"
        >
          {/* Shop Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  {settings.shop_name || "อู่ ป.เซอร์วิส"}
                </h1>
                {settings.shop_address ? (
                  <p className="text-xs text-slate-600 max-w-sm mt-0.5">
                    {settings.shop_address}
                  </p>
                ) : null}
                {settings.shop_phone ? (
                  <p className="text-xs text-slate-600 mt-0.5">
                    โทร: {settings.shop_phone}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="text-right">
              <p className="text-base font-bold text-orange-600">
                {isQuote ? "ใบเสนอราคา" : "ใบเสร็จรับเงิน / ใบส่งมอบ"}
              </p>
              <p className="font-mono text-xs font-semibold text-slate-700 mt-1">
                เลขที่: {job.job_no}
              </p>
              <p className="text-xs text-slate-500">
                วันที่: {formatThaiDateTime(job.created_at)}
              </p>
            </div>
          </div>

          {/* Customer & Vehicle Info */}
          <div className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 text-xs border border-slate-200">
            <div className="space-y-1">
              <p>
                <span className="text-slate-500">ลูกค้า:</span>{" "}
                <strong>{job.customer_name || "ลูกค้าหน้าร้าน"}</strong>
              </p>
              <p>
                <span className="text-slate-500">เบอร์โทร:</span>{" "}
                {job.customer_phone || "-"}
              </p>
              <p>
                <span className="text-slate-500">ช่างผู้ดูแล:</span>{" "}
                {job.mechanic_name || "-"}
              </p>
            </div>
            <div className="space-y-1">
              <p>
                <span className="text-slate-500">ทะเบียนรถ:</span>{" "}
                <strong className="text-sm">{job.license_plate}</strong>
              </p>
              <p>
                <span className="text-slate-500">รุ่นรถ:</span>{" "}
                {job.vehicle_model || "-"}
              </p>
              <p>
                <span className="text-slate-500">เลขไมล์:</span>{" "}
                {job.mileage ? `${formatNumber(job.mileage)} กม.` : "-"}
              </p>
            </div>
            {job.symptom ? (
              <div className="col-span-2 border-t border-slate-200 pt-2">
                <span className="text-slate-500">รายละเอียดงานซ่อม:</span>{" "}
                <span className="font-medium">{job.symptom}</span>
              </div>
            ) : null}
          </div>

          {/* Items Table */}
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-slate-600">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 px-2">รายการอะไหล่ / บริการ</th>
                <th className="py-2 px-2 text-right">จำนวน</th>
                <th className="py-2 px-2 text-right">ราคา/หน่วย</th>
                <th className="py-2 pl-2 text-right">รวมเงิน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {job.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-2 text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 px-2">
                    <p className="font-medium">{item.part_name}</p>
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {formatNumber(item.quantity)} {item.part_unit}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {formatCurrency(Number(item.unit_price))}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-semibold whitespace-nowrap">
                    {formatCurrency(item.quantity * Number(item.unit_price))}
                  </td>
                </tr>
              ))}
              {Number(job.labor_cost) > 0 ? (
                <tr>
                  <td className="py-2.5 pr-2 text-slate-500">
                    {job.items.length + 1}
                  </td>
                  <td className="py-2.5 px-2 font-medium">
                    ค่าแรงช่าง / ค่าบริการตรวจเช็กซ่อมบำรุง
                  </td>
                  <td className="py-2.5 px-2 text-right">1 งาน</td>
                  <td className="py-2.5 px-2 text-right">
                    {formatCurrency(Number(job.labor_cost))}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-semibold">
                    {formatCurrency(Number(job.labor_cost))}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-full sm:w-64 space-y-1.5 text-sm border-t border-slate-200 pt-3">
              <div className="flex justify-between text-slate-600">
                <span>รวมค่าอะไหล่</span>
                <span>{formatCurrency(partsTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>ค่าแรงช่าง</span>
                <span>{formatCurrency(Number(job.labor_cost))}</span>
              </div>
              {Number(job.discount) > 0 ? (
                <div className="flex justify-between text-rose-600">
                  <span>ส่วนลด</span>
                  <span>-{formatCurrency(Number(job.discount))}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-base font-bold">
                <span>ยอดสุทธิทั้งสิ้น</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
            </div>
          </div>

          {job.notes ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <strong>หมายเหตุ / คำแนะนำ:</strong> {job.notes}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs text-slate-500">
            <div>
              <div className="border-b border-slate-400 h-8" />
              <p className="mt-1.5">ผู้รับรถ / ลูกค้า</p>
            </div>
            <div>
              <div className="border-b border-slate-400 h-8" />
              <p className="mt-1.5">ผู้รับเงิน / {settings.shop_name}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
