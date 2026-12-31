"use client";

import { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Wrench,
  CheckCircle2,
  Printer,
  Pencil,
  PackageCheck,
  Car,
  Gauge,
  User,
} from "lucide-react";
import type { JobOrder, JobOrderStatus } from "@/types/inventory";
import {
  formatCurrency,
  formatNumber,
  formatThaiDateTime,
} from "@/lib/format";

interface JobOrdersViewProps {
  jobs: JobOrder[];
  canViewCost: boolean;
  canViewProfitRevenue: boolean;
  canManageJobs: boolean;
  saving: boolean;
  onCreateJob: () => void;
  onEditJob: (job: JobOrder) => void;
  onDeductStock: (job: JobOrder) => Promise<void>;
  onMarkCompleted: (job: JobOrder) => Promise<void>;
  onPrintReceipt: (job: JobOrder) => void;
}

type StatusFilter = "all" | JobOrderStatus;

const STATUS_META: Record<
  JobOrderStatus,
  { label: string; badgeClass: string }
> = {
  quote: {
    label: "ใบเสนอราคา",
    badgeClass: "bg-slate-100 text-slate-700",
  },
  in_progress: {
    label: "กำลังซ่อม",
    badgeClass: "bg-amber-100 text-amber-800",
  },
  completed: {
    label: "เสร็จสิ้น",
    badgeClass: "bg-emerald-100 text-emerald-700",
  },
  cancelled: {
    label: "ยกเลิก",
    badgeClass: "bg-rose-100 text-rose-700",
  },
};

export function JobOrdersView({
  jobs,
  canViewCost,
  canViewProfitRevenue,
  canManageJobs,
  saving,
  onCreateJob,
  onEditJob,
  onDeductStock,
  onMarkCompleted,
  onPrintReceipt,
}: JobOrdersViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const showProfit = canViewCost && canViewProfitRevenue;

  const summary = useMemo(() => {
    let activeCount = 0;
    let quoteCount = 0;
    let completedCount = 0;
    let completedRevenue = 0;
    let completedProfit = 0;

    for (const job of jobs) {
      if (job.status === "in_progress") activeCount += 1;
      if (job.status === "quote") quoteCount += 1;
      if (job.status === "completed") {
        completedCount += 1;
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
        completedRevenue += total;
        completedProfit += total - partsCost;
      }
    }

    return {
      activeCount,
      quoteCount,
      completedCount,
      completedRevenue,
      completedProfit,
    };
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (statusFilter !== "all" && job.status !== statusFilter) return false;
      if (!q) return true;
      return (
        job.job_no.toLowerCase().includes(q) ||
        job.license_plate.toLowerCase().includes(q) ||
        job.vehicle_model.toLowerCase().includes(q) ||
        job.customer_name.toLowerCase().includes(q) ||
        job.symptom.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <p className="text-xs font-medium text-slate-500">กำลังซ่อมอยู่</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-600">
            {summary.activeCount}{" "}
            <span className="text-xs font-normal text-slate-500">คัน</span>
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <p className="text-xs font-medium text-slate-500">ใบเสนอราคา</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {summary.quoteCount}{" "}
            <span className="text-xs font-normal text-slate-500">ใบ</span>
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <p className="text-xs font-medium text-slate-500">
            {canViewProfitRevenue ? "ยอดขายงานเสร็จสิ้น" : "งานเสร็จสิ้นแล้ว"}
          </p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 truncate">
            {canViewProfitRevenue
              ? formatCurrency(summary.completedRevenue)
              : `${summary.completedCount} คัน`}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <p className="text-xs font-medium text-slate-500">
            {showProfit ? "กำไรขั้นต้น (รวมค่าแรง)" : "ใบงานทั้งหมด"}
          </p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-700 truncate">
            {showProfit
              ? formatCurrency(summary.completedProfit)
              : `${jobs.length} ใบ`}
          </p>
        </div>
      </section>

      {/* Search & Filter */}
      <section className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขใบงาน, ทะเบียนรถ (เช่น กท-4821), ชื่อลูกค้า, อาการซ่อม..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>
          {canManageJobs ? (
            <button
              type="button"
              onClick={onCreateJob}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              เปิดใบงานซ่อมใหม่
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `ทั้งหมด (${jobs.length})` },
              { id: "quote", label: "ใบเสนอราคา" },
              { id: "in_progress", label: "กำลังซ่อม" },
              { id: "completed", label: "เสร็จสิ้น" },
              { id: "cancelled", label: "ยกเลิก" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                statusFilter === pill.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </section>

      {/* Jobs List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-xs ring-1 ring-slate-200/80">
          <Wrench className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            ยังไม่มีใบงานซ่อมที่ตรงกับเงื่อนไข
          </p>
          {canManageJobs ? (
            <button
              type="button"
              onClick={onCreateJob}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              เปิดใบงานซ่อมใหม่
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((job) => {
            const meta = STATUS_META[job.status];
            const partsSell = job.items.reduce(
              (s, i) => s + i.quantity * Number(i.unit_price),
              0
            );
            const partsCost = job.items.reduce(
              (s, i) => s + i.quantity * Number(i.unit_cost),
              0
            );
            const grandTotal = Math.max(
              0,
              partsSell + Number(job.labor_cost) - Number(job.discount)
            );
            const profit = grandTotal - partsCost;
            const hasInventoryItems = job.items.some((i) => i.part_id !== null);

            return (
              <article
                key={job.id}
                className="rounded-2xl bg-white p-4 sm:p-5 shadow-xs ring-1 ring-slate-200/80 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                        {job.job_no}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {job.stock_deducted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          <PackageCheck className="h-3 w-3" />
                          ตัดสต๊อกแล้ว
                        </span>
                      ) : null}
                      <span className="text-xs text-slate-400">
                        {formatThaiDateTime(job.created_at)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                      <span className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900">
                        <Car className="h-4 w-4 text-orange-600" />
                        {job.license_plate}
                        {job.vehicle_model ? (
                          <span className="text-sm font-medium text-slate-600">
                            • {job.vehicle_model}
                          </span>
                        ) : null}
                      </span>
                      {job.mileage ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Gauge className="h-3.5 w-3.5" />
                          {formatNumber(job.mileage)} กม.
                        </span>
                      ) : null}
                      {job.customer_name ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <User className="h-3.5 w-3.5" />
                          {job.customer_name}
                          {job.customer_phone ? ` (${job.customer_phone})` : ""}
                        </span>
                      ) : null}
                    </div>

                    {job.symptom ? (
                      <p className="text-sm text-slate-700">{job.symptom}</p>
                    ) : null}
                  </div>

                  <div className="text-left sm:text-right shrink-0 bg-slate-50 sm:bg-transparent rounded-xl p-3 sm:p-0">
                    <p className="text-xs text-slate-500">ยอดรวมสุทธิ</p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(grandTotal)}
                    </p>
                    <p className="text-xs text-slate-500">
                      อะไหล่ {formatCurrency(partsSell)} + ค่าแรง{" "}
                      {formatCurrency(Number(job.labor_cost))}
                    </p>
                    {showProfit ? (
                      <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                        กำไรขั้นต้น {formatCurrency(profit)}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Items Preview */}
                {job.items.length > 0 ? (
                  <div className="rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-xs space-y-1">
                    {job.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="truncate">
                          • {item.part_name}{" "}
                          <span className="text-slate-400">
                            × {formatNumber(item.quantity)} {item.part_unit}
                          </span>
                        </span>
                        <span className="font-semibold shrink-0">
                          {formatCurrency(
                            item.quantity * Number(item.unit_price)
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  {canManageJobs &&
                  !job.stock_deducted &&
                  job.status !== "cancelled" &&
                  hasInventoryItems ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onDeductStock(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <PackageCheck className="h-4 w-4" />
                      ยืนยันเบิกอะไหล่ (ตัดสต๊อกอัตโนมัติ)
                    </button>
                  ) : null}

                  {canManageJobs && job.status === "in_progress" ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onMarkCompleted(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ปิดงานซ่อม (เสร็จสิ้น)
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onPrintReceipt(job)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    พิมพ์ใบเสร็จ / เสนอราคา
                  </button>

                  {canManageJobs ? (
                    <button
                      type="button"
                      onClick={() => onEditJob(job)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      แก้ไข
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
