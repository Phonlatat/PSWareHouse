"use client";

import { useState, useEffect, useMemo, type FormEvent } from "react";
import { X, Plus, Trash2, Wrench, Save, AlertCircle, Search } from "lucide-react";
import type {
  JobOrder,
  JobOrderFormInput,
  JobOrderStatus,
  Part,
} from "@/types/inventory";
import { formatCurrency, formatNumber } from "@/lib/format";

interface JobOrderModalProps {
  open: boolean;
  editingJob: JobOrder | null;
  parts: Part[];
  canViewCost: boolean;
  canViewProfitRevenue: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: JobOrderFormInput, editingJobId?: number) => Promise<void>;
}

function createEmptyJob(): JobOrderFormInput {
  return {
    license_plate: "",
    vehicle_model: "",
    mileage: null,
    customer_name: "",
    customer_phone: "",
    symptom: "",
    mechanic_name: "",
    labor_cost: 0,
    discount: 0,
    status: "quote",
    notes: "",
    items: [],
  };
}

export function JobOrderModal({
  open,
  editingJob,
  parts,
  canViewCost,
  canViewProfitRevenue,
  saving,
  onClose,
  onSubmit,
}: JobOrderModalProps) {
  const [form, setForm] = useState<JobOrderFormInput>(createEmptyJob);
  const [selectedPartId, setSelectedPartId] = useState<string>("");
  const [partSearch, setPartSearch] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const filteredPartsForSelect = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return parts;
    return parts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.vehicle_model.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
    );
  }, [parts, partSearch]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPartSearch("");
    setSelectedPartId("");
    setSelectedPartId("");
    if (editingJob) {
      setForm({
        license_plate: editingJob.license_plate,
        vehicle_model: editingJob.vehicle_model,
        mileage: editingJob.mileage,
        customer_name: editingJob.customer_name,
        customer_phone: editingJob.customer_phone,
        symptom: editingJob.symptom,
        mechanic_name: editingJob.mechanic_name,
        labor_cost: Number(editingJob.labor_cost),
        discount: Number(editingJob.discount),
        status: editingJob.status,
        notes: editingJob.notes,
        items: editingJob.items.map((item) => ({
          part_id: item.part_id,
          part_name: item.part_name,
          part_sku: item.part_sku,
          part_unit: item.part_unit,
          quantity: item.quantity,
          unit_cost: Number(item.unit_cost),
          unit_price: Number(item.unit_price),
        })),
      });
    } else {
      setForm(createEmptyJob());
    }
  }, [open, editingJob]);

  if (!open) return null;

  const isItemsLocked = Boolean(editingJob?.stock_deducted);

  function handleAddSelectedPart() {
    if (!selectedPartId) return;
    const part = parts.find((p) => String(p.id) === selectedPartId);
    if (!part) return;

    setForm((prev) => {
      const existingIdx = prev.items.findIndex((i) => i.part_id === part.id);
      if (existingIdx >= 0) {
        const nextItems = [...prev.items];
        nextItems[existingIdx] = {
          ...nextItems[existingIdx],
          quantity: nextItems[existingIdx].quantity + 1,
        };
        return { ...prev, items: nextItems };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            part_id: part.id,
            part_name: part.name,
            part_sku: part.sku,
            part_unit: part.unit,
            quantity: 1,
            unit_cost: Number(part.cost_price),
            unit_price: Number(part.sell_price),
          },
        ],
      };
    });
    setSelectedPartId("");
  }

  function handleAddCustomItem() {
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          part_id: null,
          part_name: "",
          part_sku: "EXT",
          part_unit: "รายการ",
          quantity: 1,
          unit_cost: 0,
          unit_price: 0,
        },
      ],
    }));
  }

  function updateItem(
    index: number,
    patch: Partial<JobOrderFormInput["items"][number]>
  ) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item
      ),
    }));
  }

  function removeItem(index: number) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  }

  const partsSellSubtotal = form.items.reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );
  const partsCostSubtotal = form.items.reduce(
    (sum, item) => sum + item.quantity * item.unit_cost,
    0
  );
  const grandTotal = Math.max(
    0,
    partsSellSubtotal + form.labor_cost - form.discount
  );
  const netProfit = grandTotal - partsCostSubtotal;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!form.license_plate.trim()) {
      setError("กรุณาระบุทะเบียนรถลูกค้า");
      return;
    }

    const cleanedItems = form.items
      .map((item) => ({
        ...item,
        part_name: item.part_name.trim(),
        quantity: Math.max(1, item.quantity),
      }))
      .filter((item) => item.part_name.length > 0);

    try {
      await onSubmit(
        {
          ...form,
          license_plate: form.license_plate.trim().toUpperCase(),
          vehicle_model: form.vehicle_model.trim(),
          customer_name: form.customer_name.trim(),
          customer_phone: form.customer_phone.trim(),
          symptom: form.symptom.trim(),
          mechanic_name: form.mechanic_name.trim(),
          notes: form.notes.trim(),
          items: cleanedItems,
        },
        editingJob?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกใบงานซ่อมได้"
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-modal-title"
    >
      <div className="w-full sm:max-w-3xl max-h-[94vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="job-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900"
              >
                {editingJob
                  ? `แก้ไขใบงาน ${editingJob.job_no}`
                  : "เปิดใบงานซ่อม / ใบเสนอราคาใหม่"}
              </h2>
              <p className="text-xs text-slate-500">
                อู่ ป.เซอร์วิส — บันทึกรายการซ่อมและผูกตัดสต๊อกอัตโนมัติ
              </p>
            </div>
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

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-5"
        >
          {error ? (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Vehicle & Customer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ทะเบียนรถ <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.license_plate}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    license_plate: e.target.value,
                  }))
                }
                placeholder="เช่น กท-4821"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ยี่ห้อ / รุ่นรถ
              </label>
              <input
                type="text"
                value={form.vehicle_model}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    vehicle_model: e.target.value,
                  }))
                }
                placeholder="เช่น Toyota Revo 2.4"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลขไมล์ปัจจุบัน (กม.)
              </label>
              <input
                type="number"
                min={0}
                value={form.mileage ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mileage: e.target.value
                      ? Math.max(0, parseInt(e.target.value, 10))
                      : null,
                  }))
                }
                placeholder="เช่น 85000"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชื่อลูกค้า
              </label>
              <input
                type="text"
                value={form.customer_name}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    customer_name: e.target.value,
                  }))
                }
                placeholder="เช่น คุณสมชาย"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เบอร์โทรลูกค้า
              </label>
              <input
                type="tel"
                value={form.customer_phone}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    customer_phone: e.target.value,
                  }))
                }
                placeholder="08x-xxx-xxxx"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ช่างผู้รับผิดชอบ
              </label>
              <input
                type="text"
                value={form.mechanic_name}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mechanic_name: e.target.value,
                  }))
                }
                placeholder="เช่น ช่างปอนด์"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                อาการแจ้งซ่อม / รายการงาน
              </label>
              <input
                type="text"
                value={form.symptom}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, symptom: e.target.value }))
                }
                placeholder="เช่น เช็คระยะเปลี่ยนน้ำมันเครื่อง + ตรวจเบรก"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                สถานะใบงาน
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    status: e.target.value as JobOrderStatus,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              >
                <option value="quote">ใบเสนอราคา (ยังไม่ตัดสต๊อก)</option>
                <option value="in_progress">กำลังซ่อม</option>
                <option value="completed">เสร็จสิ้น / ส่งมอบแล้ว</option>
                <option value="cancelled">ยกเลิก</option>
              </select>
            </div>
          </div>

          {/* Parts Selection */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                รายการอะไหล่ในใบงาน ({form.items.length})
              </h3>
              {isItemsLocked ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  ตัดสต๊อกแล้ว (ล็อกรายการอะไหล่)
                </span>
              ) : null}
            </div>

            {!isItemsLocked ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={partSearch}
                    onChange={(e) => setPartSearch(e.target.value)}
                    placeholder="พิมพ์กรองอะไหล่ตามชื่อ, รหัส SKU, รุ่นรถ หรือชั้นวาง..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedPartId}
                    onChange={(e) => setSelectedPartId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="">
                      {partSearch.trim()
                        ? `-- พบ ${filteredPartsForSelect.length} รายการ (เลือกอะไหล่) --`
                        : `-- เลือกอะไหล่จากคลังสต๊อก (${parts.length}) --`}
                    </option>
                    {filteredPartsForSelect.map((part) => (
                      <option key={part.id} value={String(part.id)}>
                        [{part.sku}] {part.name} (เหลือ{" "}
                        {formatNumber(part.quantity)} {part.unit} •{" "}
                        {formatCurrency(Number(part.sell_price))})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleAddSelectedPart}
                      disabled={!selectedPartId}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      เพิ่มจากคลัง
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomItem}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      + อะไหล่นอกคลัง
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {form.items.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-4">
                ยังไม่ได้เลือกอะไหล่ (สามารถเพิ่มเฉพาะค่าแรง หรือเลือกอะไหล่จากคลังด้านบน)
              </p>
            ) : (
              <div className="space-y-2">
                {form.items.map((item, idx) => (
                  <div
                    key={`${item.part_id ?? "ext"}-${idx}`}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      {item.part_id ? (
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {item.part_name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {item.part_sku}
                          </p>
                        </div>
                      ) : (
                        <input
                          type="text"
                          disabled={isItemsLocked}
                          value={item.part_name}
                          onChange={(e) =>
                            updateItem(idx, { part_name: e.target.value })
                          }
                          placeholder="ชื่ออะไหล่เบิกนอก / รายการเพิ่มเติม"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      )}
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[10px] text-slate-400">
                        จำนวน ({item.part_unit})
                      </label>
                      <input
                        type="number"
                        min={1}
                        disabled={isItemsLocked}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(idx, {
                            quantity: Math.max(
                              1,
                              parseInt(e.target.value || "1", 10)
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-center text-xs font-bold text-slate-900 disabled:bg-slate-100"
                      />
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[10px] text-slate-400">
                        ราคาขาย/หน่วย
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={isItemsLocked}
                        value={item.unit_price}
                        onChange={(e) =>
                          updateItem(idx, {
                            unit_price: Math.max(
                              0,
                              parseFloat(e.target.value || "0")
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-semibold text-slate-900 disabled:bg-slate-100"
                      />
                    </div>

                    <div className="col-span-3 sm:col-span-2 text-right">
                      <p className="text-[10px] text-slate-400">รวม</p>
                      <p className="text-xs font-bold text-slate-900">
                        {formatCurrency(item.quantity * item.unit_price)}
                      </p>
                    </div>

                    <div className="col-span-1 text-right">
                      {!isItemsLocked ? (
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          aria-label="ลบรายการ"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Labor, Discount & Live Financial Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ค่าแรงช่าง (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="10"
                    value={form.labor_cost}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        labor_cost: Math.max(
                          0,
                          parseFloat(e.target.value || "0")
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ส่วนลด (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="10"
                    value={form.discount}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        discount: Math.max(
                          0,
                          parseFloat(e.target.value || "0")
                        ),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  หมายเหตุใบงาน / คำแนะนำช่าง
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="เช่น นัดเช็คระยะรอบถัดไป 90,000 กม."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 p-4 text-white space-y-2 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>ค่าอะไหล่รวม</span>
                <span>{formatCurrency(partsSellSubtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>ค่าแรงช่าง</span>
                <span>{formatCurrency(form.labor_cost)}</span>
              </div>
              {form.discount > 0 ? (
                <div className="flex justify-between text-rose-300">
                  <span>ส่วนลด</span>
                  <span>-{formatCurrency(form.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-white/15 pt-2 text-base font-bold">
                <span>ยอดรวมสุทธิ</span>
                <span className="text-orange-400">
                  {formatCurrency(grandTotal)}
                </span>
              </div>
              {canViewCost ? (
                <div className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-xs space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span>ต้นทุนอะไหล่</span>
                    <span>{formatCurrency(partsCostSubtotal)}</span>
                  </div>
                  {canViewProfitRevenue ? (
                    <div className="flex justify-between font-bold text-emerald-300">
                      <span>กำไรขั้นต้น (รวมค่าแรง)</span>
                      <span>{formatCurrency(netProfit)}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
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
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving
                ? "กำลังบันทึก..."
                : editingJob
                  ? "บันทึกการแก้ไข"
                  : "บันทึกใบงานซ่อม"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
