"use client";

import { useMemo, useState } from "react";
import {
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  History,
  FileText,
} from "lucide-react";
import type { MovementType, StockMovement } from "@/types/inventory";
import { formatNumber, formatThaiDateTime } from "@/lib/format";

interface HistoryViewProps {
  movements: StockMovement[];
}

type MovementFilter = "all" | MovementType;

const TYPE_META: Record<
  MovementType,
  { label: string; badgeClass: string; deltaClass: string }
> = {
  in: {
    label: "รับเข้า",
    badgeClass: "bg-emerald-100 text-emerald-800",
    deltaClass: "text-emerald-700",
  },
  out: {
    label: "เบิกออก",
    badgeClass: "bg-rose-100 text-rose-800",
    deltaClass: "text-rose-700",
  },
  count_adjust: {
    label: "นับปรับยอด",
    badgeClass: "bg-indigo-100 text-indigo-800",
    deltaClass: "text-indigo-700",
  },
};

export function HistoryView({ movements }: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<MovementFilter>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((item) => {
      if (typeFilter !== "all" && item.movement_type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (item.part_name ?? "").toLowerCase().includes(q) ||
        (item.part_sku ?? "").toLowerCase().includes(q) ||
        item.reference_no.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.created_by_name.toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <section className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่ออะไหล่, รหัส SKU, ทะเบียนรถ, เลขใบเสร็จ หรือหมายเหตุ..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `ทั้งหมด (${movements.length})` },
              { id: "in", label: "รับเข้า (+)" },
              { id: "out", label: "เบิกออก (-)" },
              { id: "count_adjust", label: "นับปรับยอด" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTypeFilter(pill.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                typeFilter === pill.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-xs ring-1 ring-slate-200/80">
          <History className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            ยังไม่มีประวัติการเคลื่อนไหวสต๊อก
          </p>
          <p className="mt-1 text-xs text-slate-500">
            เมื่อมีการรับเข้า เบิกออก หรือนับปรับยอด รายการจะปรากฏที่นี่โดยอัตโนมัติ
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/80">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3.5 pl-5 pr-3">วันเวลา</th>
                    <th className="px-3 py-3.5">ประเภท</th>
                    <th className="px-3 py-3.5">อะไหล่</th>
                    <th className="px-3 py-3.5 text-right">เปลี่ยนแปลง</th>
                    <th className="px-3 py-3.5 text-right">ยอดก่อน → หลัง</th>
                    <th className="px-3 py-3.5">อ้างอิง / หมายเหตุ</th>
                    <th className="py-3.5 pl-3 pr-5">ผู้ทำรายการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((item) => {
                    const meta = TYPE_META[item.movement_type];
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 pl-5 pr-3 whitespace-nowrap text-xs text-slate-500">
                          {formatThaiDateTime(item.created_at)}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {item.movement_type === "in" ? (
                              <ArrowDownToLine className="h-3 w-3" />
                            ) : item.movement_type === "out" ? (
                              <ArrowUpFromLine className="h-3 w-3" />
                            ) : (
                              <ClipboardCheck className="h-3 w-3" />
                            )}
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {item.part_name ?? `อะไหล่ #${item.part_id}`}
                          </p>
                          {item.part_sku ? (
                            <p className="font-mono text-xs text-slate-500">
                              {item.part_sku}
                            </p>
                          ) : null}
                        </td>
                        <td
                          className={`px-3 py-3.5 text-right whitespace-nowrap font-bold ${meta.deltaClass}`}
                        >
                          {item.quantity_change > 0
                            ? `+${formatNumber(item.quantity_change)}`
                            : formatNumber(item.quantity_change)}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            {item.part_unit ?? ""}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right whitespace-nowrap text-xs text-slate-600">
                          {formatNumber(item.quantity_before)} →{" "}
                          <strong className="text-slate-900">
                            {formatNumber(item.quantity_after)}
                          </strong>
                        </td>
                        <td className="px-3 py-3.5 max-w-xs">
                          {item.reference_no ? (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 mr-1.5">
                              <FileText className="h-3 w-3 text-slate-400" />
                              {item.reference_no}
                            </span>
                          ) : null}
                          <span className="text-xs text-slate-600">
                            {item.note || "-"}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 whitespace-nowrap text-xs text-slate-500">
                          {item.created_by_name}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Timeline Cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => {
              const meta = TYPE_META[item.movement_type];
              return (
                <article
                  key={item.id}
                  className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatThaiDateTime(item.created_at)}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {item.part_name ?? `อะไหล่ #${item.part_id}`}
                      </p>
                      {item.part_sku ? (
                        <p className="font-mono text-[11px] text-slate-500">
                          {item.part_sku}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-base font-bold ${meta.deltaClass}`}>
                        {item.quantity_change > 0
                          ? `+${formatNumber(item.quantity_change)}`
                          : formatNumber(item.quantity_change)}{" "}
                        <span className="text-xs font-normal">
                          {item.part_unit ?? ""}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatNumber(item.quantity_before)} →{" "}
                        <strong>{formatNumber(item.quantity_after)}</strong>
                      </p>
                    </div>
                  </div>

                  {(item.reference_no || item.note) && (
                    <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                      {item.reference_no ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                          อ้างอิง: {item.reference_no}
                        </span>
                      ) : null}
                      {item.note ? <span>{item.note}</span> : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
