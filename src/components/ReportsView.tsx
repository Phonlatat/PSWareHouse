"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  TrendingUp,
  ArchiveX,
  Download,
  ArrowDownToLine,
  ArrowUpFromLine,
  Wallet,
  Calendar,
} from "lucide-react";
import type { JobOrder, Part, StockMovement } from "@/types/inventory";
import { downloadCsv } from "@/lib/csv";
import {
  formatCurrency,
  formatNumber,
  formatThaiDateTime,
} from "@/lib/format";

interface ReportsViewProps {
  parts: Part[];
  movements: StockMovement[];
  jobs: JobOrder[];
  canViewCost: boolean;
  canViewProfitRevenue: boolean;
  onNotifyToast: (type: "success" | "error", message: string) => void;
}

function getMonthKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function ReportsView({
  parts,
  movements,
  jobs,
  canViewCost,
  canViewProfitRevenue,
  onNotifyToast,
}: ReportsViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey);

  const partMap = useMemo(() => {
    const map = new Map<number, Part>();
    for (const p of parts) map.set(p.id, p);
    return map;
  }, [parts]);

  const reportData = useMemo(() => {
    let stockInCount = 0;
    let stockInUnits = 0;
    let stockInCost = 0;
    let stockOutCount = 0;
    let stockOutUnits = 0;
    let stockOutCost = 0;

    const usageMap = new Map<
      number,
      {
        partId: number;
        name: string;
        sku: string;
        unit: string;
        qtyOut: number;
        timesUsed: number;
        remaining: number;
      }
    >();

    for (const mov of movements) {
      if (getMonthKey(mov.created_at) !== selectedMonth) continue;
      const part = partMap.get(mov.part_id);
      const unitCost = Number(mov.unit_cost ?? part?.cost_price ?? 0);

      if (mov.movement_type === "in") {
        stockInCount += 1;
        stockInUnits += Math.abs(mov.quantity_change);
        stockInCost += Math.abs(mov.quantity_change) * unitCost;
      } else if (mov.movement_type === "out") {
        const qty = Math.abs(mov.quantity_change);
        stockOutCount += 1;
        stockOutUnits += qty;
        stockOutCost += qty * unitCost;

        const existing = usageMap.get(mov.part_id);
        if (existing) {
          existing.qtyOut += qty;
          existing.timesUsed += 1;
        } else {
          usageMap.set(mov.part_id, {
            partId: mov.part_id,
            name: mov.part_name ?? part?.name ?? `อะไหล่ #${mov.part_id}`,
            sku: mov.part_sku ?? part?.sku ?? "",
            unit: mov.part_unit ?? part?.unit ?? "ชิ้น",
            qtyOut: qty,
            timesUsed: 1,
            remaining: part?.quantity ?? 0,
          });
        }
      }
    }

    const topMoving = Array.from(usageMap.values())
      .sort((a, b) => b.qtyOut - a.qtyOut)
      .slice(0, 10);

    // Job Orders revenue & profit in selected month
    let monthJobsCount = 0;
    let monthJobRevenue = 0;
    let monthJobProfit = 0;

    for (const job of jobs) {
      if (job.status === "cancelled" || job.status === "quote") continue;
      if (getMonthKey(job.created_at) !== selectedMonth) continue;
      monthJobsCount += 1;
      const partsSell = job.items.reduce(
        (s, i) => s + i.quantity * Number(i.unit_price),
        0
      );
      const partsCost = job.items.reduce(
        (s, i) => s + i.quantity * Number(i.unit_cost),
        0
      );
      const total = Math.max(
        0,
        partsSell + Number(job.labor_cost) - Number(job.discount)
      );
      monthJobRevenue += total;
      monthJobProfit += total - partsCost;
    }

    // Dead Stock: อะไหล่ที่มีของคงเหลือ แต่ไม่มีการเบิกออกเลยภายใน 30 วันล่าสุด
    const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recentOutPartIds = new Set<number>();
    for (const mov of movements) {
      if (
        mov.movement_type === "out" &&
        new Date(mov.created_at).getTime() >= thirtyDaysAgoMs
      ) {
        recentOutPartIds.add(mov.part_id);
      }
    }

    const deadStock = parts
      .filter((p) => {
        if (p.quantity <= 0) return false;
        if (recentOutPartIds.has(p.id)) return false;
        // ถือว่าค้างสต๊อกเมื่อสร้างหรืออัปเดตมานานกว่า 30 วัน หรือไม่เคยเบิกใน 30 วัน
        return new Date(p.created_at).getTime() <= thirtyDaysAgoMs;
      })
      .sort(
        (a, b) =>
          b.quantity * Number(b.cost_price) - a.quantity * Number(a.cost_price)
      );

    const deadStockValue = deadStock.reduce(
      (sum, p) => sum + p.quantity * Number(p.cost_price),
      0
    );

    return {
      stockInCount,
      stockInUnits,
      stockInCost,
      stockOutCount,
      stockOutUnits,
      stockOutCost,
      topMoving,
      monthJobsCount,
      monthJobRevenue,
      monthJobProfit,
      deadStock,
      deadStockValue,
    };
  }, [parts, movements, jobs, selectedMonth, partMap]);

  const maxTopQty = reportData.topMoving[0]?.qtyOut || 1;

  function handleExportMonthlyCsv() {
    const headers = [
      "ประเภทข้อมูล",
      "รหัส SKU",
      "ชื่ออะไหล่",
      "จำนวน",
      "หน่วย",
      ...(canViewCost ? ["มูลค่าทุนโดยประมาณ"] : []),
    ];

    const rows: Array<Array<string | number>> = [
      ...reportData.topMoving.map((item) => {
        const p = partMap.get(item.partId);
        return [
          "ใช้บ่อยประจำเดือน",
          item.sku,
          item.name,
          item.qtyOut,
          item.unit,
          ...(canViewCost ? [item.qtyOut * Number(p?.cost_price ?? 0)] : []),
        ];
      }),
      ...reportData.deadStock.map((p) => [
        "ค้างสต๊อก > 30 วัน",
        p.sku,
        p.name,
        p.quantity,
        p.unit,
        ...(canViewCost ? [p.quantity * Number(p.cost_price)] : []),
      ]),
    ];

    downloadCsv(`ps-service-report-${selectedMonth}.csv`, headers, rows);
    onNotifyToast("success", `ส่งออกรายงานประจำเดือน ${selectedMonth} แล้ว`);
  }

  return (
    <div className="space-y-5">
      {/* Month Filter Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              รายงานสรุปประจำเดือน
            </h2>
            <p className="text-xs text-slate-500">
              วิเคราะห์การเบิกใช้อะไหล่ ยอดรับเข้า-เบิกออก และอะไหล่ค้างสต๊อก
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            ส่งออก Excel
          </button>
        </div>
      </section>

      {/* Monthly KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              รับเข้าเดือนนี้
            </span>
            <ArrowDownToLine className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
            {canViewCost
              ? formatCurrency(reportData.stockInCost)
              : `${formatNumber(reportData.stockInUnits)} หน่วย`}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {reportData.stockInCount} ครั้ง •{" "}
            {formatNumber(reportData.stockInUnits)} หน่วย
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              เบิกออกเดือนนี้
            </span>
            <ArrowUpFromLine className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
            {canViewCost
              ? formatCurrency(reportData.stockOutCost)
              : `${formatNumber(reportData.stockOutUnits)} หน่วย`}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {reportData.stockOutCount} ครั้ง •{" "}
            {formatNumber(reportData.stockOutUnits)} หน่วย
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {canViewProfitRevenue ? "รายได้ใบงานเดือนนี้" : "ใบงานซ่อมเดือนนี้"}
            </span>
            <Wallet className="h-4 w-4 text-orange-600" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 truncate">
            {canViewProfitRevenue
              ? formatCurrency(reportData.monthJobRevenue)
              : `${reportData.monthJobsCount} คัน`}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            จากใบงานซ่อม {reportData.monthJobsCount} คัน
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {canViewCost && canViewProfitRevenue
                ? "กำไรขั้นต้นเดือนนี้"
                : "อะไหล่ค้างชั้น > 30 วัน"}
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold text-emerald-700 truncate">
            {canViewCost && canViewProfitRevenue
              ? formatCurrency(reportData.monthJobProfit)
              : `${reportData.deadStock.length} รายการ`}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {canViewCost && canViewProfitRevenue
              ? "ยอดรวมหักต้นทุนอะไหล่แล้ว"
              : "ควรตรวจสอบเพื่อลดการสั่งซ้ำ"}
          </p>
        </div>
      </section>

      {/* Two-Column Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Moving Parts */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-orange-600" />
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                อะไหล่ที่เบิกใช้บ่อยที่สุด ({selectedMonth})
              </h3>
            </div>
          </div>

          {reportData.topMoving.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              ยังไม่มีรายการเบิกออกในเดือนที่เลือก
            </p>
          ) : (
            <div className="space-y-3">
              {reportData.topMoving.map((item, idx) => {
                const pct = Math.max(
                  8,
                  Math.round((item.qtyOut / maxTopQty) * 100)
                );
                return (
                  <div key={item.partId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-semibold text-slate-800 truncate">
                        {idx + 1}. {item.name}
                      </span>
                      <span className="shrink-0 font-bold text-orange-700">
                        {formatNumber(item.qtyOut)} {item.unit}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>
                        {item.sku} • เบิก {item.timesUsed} ครั้ง
                      </span>
                      <span>
                        คงเหลือตอนนี้ {formatNumber(item.remaining)} {item.unit}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Dead Stock (>30 days no out movement) */}
        <section className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArchiveX className="h-5 w-5 text-amber-600" />
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  อะไหล่ค้างสต๊อกเกิน 30 วัน (Dead Stock)
                </h3>
                <p className="text-xs text-slate-500">
                  มีของคงเหลือแต่ไม่มีการเบิกใช้ในรอบ 30 วันที่ผ่านมา
                </p>
              </div>
            </div>
            {canViewCost && reportData.deadStock.length > 0 ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 shrink-0">
                จมทุน {formatCurrency(reportData.deadStockValue)}
              </span>
            ) : null}
          </div>

          {reportData.deadStock.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              ยอดเยี่ยม! ยังไม่มีอะไหล่ค้างสต๊อกเกิน 30 วัน
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {reportData.deadStock.map((part) => (
                <div
                  key={part.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {part.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{part.sku}</span>
                      {part.location ? ` • ${part.location}` : ""} • อัปเดตล่าสุด{" "}
                      {formatThaiDateTime(part.updated_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900">
                      {formatNumber(part.quantity)} {part.unit}
                    </p>
                    {canViewCost ? (
                      <p className="text-xs text-amber-700 font-medium">
                        {formatCurrency(
                          part.quantity * Number(part.cost_price)
                        )}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
