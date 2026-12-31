"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Package,
  AlertTriangle,
  Wallet,
  Activity,
  Plus,
  Minus,
  ClipboardCheck,
  Pencil,
  Trash2,
  MapPin,
  Filter,
  Store,
  Image as ImageIcon,
  X,
  RotateCcw,
} from "lucide-react";
import type {
  Category,
  MovementType,
  Part,
  StockMovement,
  Supplier,
} from "@/types/inventory";
import {
  formatCurrency,
  formatNumber,
  formatThaiDateTime,
  getStockStatus,
  isToday,
} from "@/lib/format";

interface InventoryViewProps {
  parts: Part[];
  categories: Category[];
  suppliers: Supplier[];
  movements: StockMovement[];
  canViewCost: boolean;
  canViewProfitRevenue: boolean;
  canViewHistory: boolean;
  canStockIn: boolean;
  canStockOut: boolean;
  canStockCount: boolean;
  canManageParts: boolean;
  canDelete: boolean;
  onAddPart: () => void;
  onEditPart: (part: Part) => void;
  onDeletePart: (part: Part) => void;
  onStockAction: (part: Part, type: MovementType) => void;
}

type StatusFilter = "all" | "attention" | "out" | "normal";

export function InventoryView({
  parts,
  categories,
  suppliers,
  movements,
  canViewCost,
  canViewProfitRevenue,
  canViewHistory,
  canStockIn,
  canStockOut,
  canStockCount,
  canManageParts,
  canDelete,
  onAddPart,
  onEditPart,
  onDeletePart,
  onStockAction,
}: InventoryViewProps) {
  const hasAnyRowAction =
    canStockIn || canStockOut || canStockCount || canManageParts || canDelete;
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [previewPart, setPreviewPart] = useState<Part | null>(null);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "all" ||
    statusFilter !== "all";

  useEffect(() => {
    if (!previewPart) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPreviewPart(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewPart]);

  const categoryMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of categories) map.set(cat.id, cat.name);
    return map;
  }, [categories]);

  const supplierMap = useMemo(() => {
    const map = new Map<number, Supplier>();
    for (const sup of suppliers) map.set(sup.id, sup);
    return map;
  }, [suppliers]);

  const metrics = useMemo(() => {
    let totalUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    let totalCostValue = 0;
    let totalSellValue = 0;

    for (const part of parts) {
      totalUnits += part.quantity;
      totalCostValue += part.quantity * Number(part.cost_price);
      totalSellValue += part.quantity * Number(part.sell_price);
      const status = getStockStatus(part.quantity, part.min_stock);
      if (status === "out") outCount += 1;
      else if (status === "low") lowCount += 1;
    }

    let todayIn = 0;
    let todayOut = 0;
    for (const m of movements) {
      if (!isToday(m.created_at)) continue;
      if (m.movement_type === "in") todayIn += 1;
      else if (m.movement_type === "out") todayOut += 1;
    }

    return {
      totalSkus: parts.length,
      totalUnits,
      attentionCount: lowCount + outCount,
      outCount,
      lowCount,
      totalCostValue,
      totalSellValue,
      todayIn,
      todayOut,
    };
  }, [parts, movements]);

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts.filter((part) => {
      if (categoryFilter !== "all") {
        if (String(part.category_id ?? "") !== categoryFilter) return false;
      }

      const status = getStockStatus(part.quantity, part.min_stock);
      if (statusFilter === "attention" && status === "normal") return false;
      if (statusFilter === "out" && status !== "out") return false;
      if (statusFilter === "normal" && status !== "normal") return false;

      if (!q) return true;
      const supName = part.supplier_id
        ? (supplierMap.get(part.supplier_id)?.name ?? "")
        : "";
      return (
        part.name.toLowerCase().includes(q) ||
        part.sku.toLowerCase().includes(q) ||
        part.brand.toLowerCase().includes(q) ||
        part.vehicle_model.toLowerCase().includes(q) ||
        part.location.toLowerCase().includes(q) ||
        supName.toLowerCase().includes(q)
      );
    });
  }, [parts, search, categoryFilter, statusFilter, supplierMap]);

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              อะไหล่ทั้งหมด
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatNumber(metrics.totalSkus)}{" "}
            <span className="text-xs font-normal text-slate-500">รายการ</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            รวม {formatNumber(metrics.totalUnits)} หน่วยในคลัง
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "attention" ? "all" : "attention"
            )
          }
          className={`text-left rounded-2xl p-4 shadow-xs ring-1 transition cursor-pointer ${
            statusFilter === "attention"
              ? "bg-amber-50 ring-amber-400"
              : "bg-white ring-slate-200/80 hover:ring-amber-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              ใกล้หมด / หมดสต๊อก
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">
            {formatNumber(metrics.attentionCount)}{" "}
            <span className="text-xs font-normal text-amber-600">รายการ</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            หมด {metrics.outCount} • ใกล้หมด {metrics.lowCount}
          </p>
        </button>

        {canViewCost || canViewProfitRevenue ? (
          <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                {canViewCost ? "มูลค่าสต๊อก (ทุน)" : "มูลค่าหน้าร้านรวม"}
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 truncate">
              {formatCurrency(
                canViewCost ? metrics.totalCostValue : metrics.totalSellValue
              )}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {canViewCost
                ? "คำนวณจากราคาทุนปัจจุบัน"
                : "คำนวณจากราคาขายหน้าร้าน"}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                สต๊อกปกติพร้อมใช้
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatNumber(metrics.totalSkus - metrics.attentionCount)}{" "}
              <span className="text-xs font-normal text-slate-500">รายการ</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              มีของพร้อมหยิบบนชั้นวาง
            </p>
          </div>
        )}

        {canViewHistory ? (
          <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                ความเคลื่อนไหววันนี้
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Activity className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatNumber(metrics.todayIn + metrics.todayOut)}{" "}
              <span className="text-xs font-normal text-slate-500">ครั้ง</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              รับเข้า {metrics.todayIn} • เบิกออก {metrics.todayOut}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                หมวดหมู่อะไหล่
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <MapPin className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatNumber(categories.length)}{" "}
              <span className="text-xs font-normal text-slate-500">หมวด</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              ค้นหาตำแหน่งชั้นวางได้ทันที
            </p>
          </div>
        )}
      </section>

      {/* Search & Filters */}
      <section className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่ออะไหล่, รหัส SKU, ยี่ห้อ, รุ่นรถ, ชั้นวาง หรือร้านอะไหล่..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-orange-500/15"
            />
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1 md:w-52">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="กรองตามหมวดหมู่"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 focus:border-orange-500 focus:outline-none"
              >
                <option value="all">ทุกหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {canManageParts ? (
              <button
                type="button"
                onClick={onAddPart}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-orange-700 active:scale-[0.98] transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">เพิ่มอะไหล่ใหม่</span>
                <span className="sm:hidden">เพิ่มของ</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `ทั้งหมด (${parts.length})` },
              {
                id: "attention",
                label: `ใกล้หมด/หมดสต๊อก (${metrics.attentionCount})`,
              },
              { id: "out", label: `หมดสต๊อก (${metrics.outCount})` },
              {
                id: "normal",
                label: `ปกติ (${parts.length - metrics.attentionCount})`,
              },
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
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategoryFilter("all");
                setStatusFilter("all");
              }}
              className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              ล้างตัวกรอง
            </button>
          ) : null}
        </div>
      </section>

      {filteredParts.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-xs ring-1 ring-slate-200/80">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            ไม่พบรายการอะไหล่ที่ตรงกับเงื่อนไข
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {canManageParts
              ? "ลองเปลี่ยนคำค้นหา หรือกดปุ่มเพิ่มอะไหล่ใหม่เข้าคลัง"
              : "ลองเปลี่ยนคำค้นหาหรือตัวกรองหมวดหมู่"}
          </p>
          {canManageParts ? (
            <button
              type="button"
              onClick={onAddPart}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              เพิ่มอะไหล่ใหม่
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/80">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3.5 pl-5 pr-3">รหัส / อะไหล่</th>
                    <th className="px-3 py-3.5">หมวดหมู่ / ชั้นวาง / ร้าน</th>
                    <th className="px-3 py-3.5 text-right">คงเหลือ</th>
                    <th className="px-3 py-3.5 text-right">
                      {canViewCost ? "ราคาขาย / ทุน" : "ราคาหน้าร้าน"}
                    </th>
                    <th className="px-3 py-3.5">นับล่าสุด</th>
                    {hasAnyRowAction ? (
                      <th className="py-3.5 pl-3 pr-5 text-right">
                        จัดการสต๊อก
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredParts.map((part) => {
                    const status = getStockStatus(part.quantity, part.min_stock);
                    const catName = part.category_id
                      ? categoryMap.get(part.category_id)
                      : null;
                    const sup = part.supplier_id
                      ? supplierMap.get(part.supplier_id)
                      : null;

                    return (
                      <tr
                        key={part.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-3 max-w-sm">
                          <div className="flex items-start gap-3">
                            {part.image_url ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPart(part)}
                                title="คลิกเพื่อขยายดูรูปใหญ่"
                                className="shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-white hover:ring-2 hover:ring-orange-400 transition cursor-zoom-in"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={part.image_url}
                                  alt={part.name}
                                  className="h-12 w-12 object-cover"
                                />
                              </button>
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                <ImageIcon className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                                  {part.sku}
                                </span>
                                {part.brand ? (
                                  <span className="text-xs font-medium text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded">
                                    {part.brand}
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 font-semibold text-slate-900 leading-snug">
                                {part.name}
                              </p>
                              {part.vehicle_model ? (
                                <p className="text-xs text-slate-500 truncate">
                                  รุ่นรถ: {part.vehicle_model}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 align-top space-y-1">
                          <span className="inline-block rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {catName ?? "ไม่ระบุ"}
                          </span>
                          {part.location ? (
                            <div className="flex items-center gap-1 text-xs text-slate-500">
                              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              {part.location}
                            </div>
                          ) : null}
                          {sup ? (
                            <div className="flex items-center gap-1 text-xs text-slate-500 truncate max-w-[200px]">
                              <Store className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{sup.name}</span>
                            </div>
                          ) : null}
                        </td>

                        <td className="px-3 py-3.5 text-right align-top whitespace-nowrap">
                          <div className="inline-flex flex-col items-end">
                            <span
                              className={`text-base font-bold ${
                                status === "out"
                                  ? "text-rose-600"
                                  : status === "low"
                                    ? "text-amber-600"
                                    : "text-slate-900"
                              }`}
                            >
                              {formatNumber(part.quantity)}{" "}
                              <span className="text-xs font-normal text-slate-500">
                                {part.unit}
                              </span>
                            </span>
                            <span
                              className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                status === "out"
                                  ? "bg-rose-100 text-rose-700"
                                  : status === "low"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {status === "out"
                                ? "หมดสต๊อก"
                                : status === "low"
                                  ? `ใกล้หมด (ขั้นต่ำ ${part.min_stock})`
                                  : "ปกติ"}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-right align-top whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            {formatCurrency(Number(part.sell_price))}
                          </p>
                          {canViewCost ? (
                            <p className="text-xs text-slate-500">
                              ทุน {formatCurrency(Number(part.cost_price))}
                            </p>
                          ) : null}
                        </td>

                        <td className="px-3 py-3.5 align-top whitespace-nowrap text-xs text-slate-500">
                          {formatThaiDateTime(part.last_counted_at)}
                        </td>

                        {hasAnyRowAction ? (
                          <td className="py-3.5 pl-3 pr-5 text-right align-top whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {canStockIn ? (
                                <button
                                  type="button"
                                  onClick={() => onStockAction(part, "in")}
                                  title="รับเข้าสต๊อก"
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  รับเข้า
                                </button>
                              ) : null}
                              {canStockOut ? (
                                <button
                                  type="button"
                                  onClick={() => onStockAction(part, "out")}
                                  disabled={part.quantity <= 0}
                                  title="เบิกออกสต๊อก"
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                  เบิก
                                </button>
                              ) : null}
                              {canStockCount ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onStockAction(part, "count_adjust")
                                  }
                                  title="นับปรับยอด"
                                  className="rounded-lg bg-indigo-50 p-1.5 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                >
                                  <ClipboardCheck className="h-4 w-4" />
                                </button>
                              ) : null}
                              {canManageParts ? (
                                <button
                                  type="button"
                                  onClick={() => onEditPart(part)}
                                  title="แก้ไขข้อมูล"
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => onDeletePart(part)}
                                  title="ลบรายการ"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="md:hidden space-y-3">
            {filteredParts.map((part) => {
              const status = getStockStatus(part.quantity, part.min_stock);
              const catName = part.category_id
                ? categoryMap.get(part.category_id)
                : null;
              const sup = part.supplier_id
                ? supplierMap.get(part.supplier_id)
                : null;

              return (
                <article
                  key={part.id}
                  className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {part.image_url ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPart(part)}
                          title="แตะเพื่อขยายดูรูปใหญ่"
                          className="shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-white active:scale-95 transition cursor-zoom-in"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={part.image_url}
                            alt={part.name}
                            className="h-14 w-14 object-cover"
                          />
                        </button>
                      ) : null}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {part.sku}
                          </span>
                          {part.brand ? (
                            <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[11px] font-medium text-orange-700">
                              {part.brand}
                            </span>
                          ) : null}
                          {part.location ? (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                              <MapPin className="h-3 w-3" />
                              {part.location}
                            </span>
                          ) : null}
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900 leading-snug">
                          {part.name}
                        </h3>
                        {part.vehicle_model ? (
                          <p className="mt-0.5 text-xs text-slate-500">
                            รุ่นรถ: {part.vehicle_model}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`text-xl font-bold leading-none ${
                          status === "out"
                            ? "text-rose-600"
                            : status === "low"
                              ? "text-amber-600"
                              : "text-slate-900"
                        }`}
                      >
                        {formatNumber(part.quantity)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {part.unit}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          status === "out"
                            ? "bg-rose-100 text-rose-700"
                            : status === "low"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {status === "out"
                          ? "หมดสต๊อก"
                          : status === "low"
                            ? "ใกล้หมด"
                            : "ปกติ"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <span className="truncate">
                      {catName ?? "ไม่ระบุหมวด"}
                      {sup ? ` • ${sup.name}` : ""}
                    </span>
                    <span className="shrink-0">
                      {canViewCost ? (
                        <>ทุน {formatCurrency(Number(part.cost_price))} • </>
                      ) : null}
                      ขาย{" "}
                      <strong className="text-slate-800">
                        {formatCurrency(Number(part.sell_price))}
                      </strong>
                    </span>
                  </div>

                  {hasAnyRowAction ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {canStockIn ? (
                        <button
                          type="button"
                          onClick={() => onStockAction(part, "in")}
                          className="flex-1 min-w-18 flex items-center justify-center gap-1 rounded-xl bg-emerald-50 py-2.5 px-2 text-xs font-semibold text-emerald-700 active:scale-95 transition cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          รับเข้า
                        </button>
                      ) : null}
                      {canStockOut ? (
                        <button
                          type="button"
                          onClick={() => onStockAction(part, "out")}
                          disabled={part.quantity <= 0}
                          className="flex-1 min-w-18 flex items-center justify-center gap-1 rounded-xl bg-rose-50 py-2.5 px-2 text-xs font-semibold text-rose-700 disabled:opacity-40 active:scale-95 transition cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                          เบิก
                        </button>
                      ) : null}
                      {canStockCount ? (
                        <button
                          type="button"
                          onClick={() => onStockAction(part, "count_adjust")}
                          className="flex-1 min-w-18 flex items-center justify-center gap-1 rounded-xl bg-indigo-50 py-2.5 px-2 text-xs font-semibold text-indigo-700 active:scale-95 transition cursor-pointer"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          นับยอด
                        </button>
                      ) : null}
                      {canManageParts ? (
                        <button
                          type="button"
                          onClick={() => onEditPart(part)}
                          aria-label="แก้ไข"
                          className="flex items-center justify-center rounded-xl bg-slate-100 py-2.5 px-3 text-slate-600 active:scale-95 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => onDeletePart(part)}
                          aria-label="ลบ"
                          className="flex items-center justify-center rounded-xl bg-slate-100 py-2.5 px-3 text-rose-500 active:scale-95 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Part Image Lightbox Preview */}
      {previewPart?.image_url ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`รูปภาพ ${previewPart.name}`}
          onClick={() => setPreviewPart(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {previewPart.name}
                </p>
                <p className="text-xs text-slate-500">
                  {previewPart.sku}
                  {previewPart.location ? ` • ชั้นวาง: ${previewPart.location}` : ""}
                  {previewPart.vehicle_model ? ` • ${previewPart.vehicle_model}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPart(null)}
                aria-label="ปิดรูปภาพ"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-100 flex items-center justify-center max-h-[70vh] overflow-hidden p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPart.image_url}
                alt={previewPart.name}
                className="max-h-[66vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
