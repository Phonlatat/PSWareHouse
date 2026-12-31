"use client";

import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from "react";
import {
  X,
  Wand2,
  PackagePlus,
  Save,
  ImagePlus,
  Trash2,
  Loader2,
} from "lucide-react";
import type {
  Category,
  Part,
  PartFormInput,
  Supplier,
} from "@/types/inventory";
import { uploadPartImage } from "@/lib/image-upload";

interface PartFormModalProps {
  open: boolean;
  editingPart: Part | null;
  categories: Category[];
  suppliers: Supplier[];
  canViewCost: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: PartFormInput, editingPartId?: number) => Promise<void>;
}

const COMMON_UNITS = [
  "ชิ้น",
  "แกลลอน",
  "ลิตร",
  "ลูก",
  "ชุด",
  "คู่",
  "กล่อง",
  "เส้น",
  "ขวด",
];

function createEmptyForm(categories: Category[]): PartFormInput {
  return {
    sku: "",
    name: "",
    brand: "",
    vehicle_model: "",
    category_id: categories[0]?.id ?? null,
    supplier_id: null,
    image_url: null,
    unit: "ชิ้น",
    quantity: 0,
    min_stock: 5,
    cost_price: 0,
    sell_price: 0,
    location: "",
    notes: "",
  };
}

export function PartFormModal({
  open,
  editingPart,
  categories,
  suppliers,
  canViewCost,
  saving,
  onClose,
  onSubmit,
}: PartFormModalProps) {
  const [form, setForm] = useState<PartFormInput>(() =>
    createEmptyForm(categories)
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    if (editingPart) {
      setForm({
        sku: editingPart.sku,
        name: editingPart.name,
        brand: editingPart.brand,
        vehicle_model: editingPart.vehicle_model,
        category_id: editingPart.category_id,
        supplier_id: editingPart.supplier_id,
        image_url: editingPart.image_url,
        unit: editingPart.unit || "ชิ้น",
        quantity: editingPart.quantity,
        min_stock: editingPart.min_stock,
        cost_price: Number(editingPart.cost_price),
        sell_price: Number(editingPart.sell_price),
        location: editingPart.location,
        notes: editingPart.notes,
      });
    } else {
      setForm(createEmptyForm(categories));
    }
  }, [open, editingPart, categories]);

  if (!open) return null;

  function generateSku() {
    const selectedCat = categories.find((c) => c.id === form.category_id);
    const prefix = (selectedCat?.slug ?? "PRT").slice(0, 3).toUpperCase();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    setForm((prev) => ({ ...prev, sku: `${prefix}-${randomNum}` }));
  }

  async function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImage(true);
    try {
      const url = await uploadPartImage(file);
      setForm((prev) => ({ ...prev, image_url: url }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถอัปโหลดรูปภาพได้"
      );
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!form.name.trim()) {
      setError("กรุณาระบุชื่ออะไหล่");
      return;
    }
    if (!form.sku.trim()) {
      setError("กรุณาระบุรหัสสินค้า (SKU)");
      return;
    }
    if (form.quantity < 0 || form.min_stock < 0) {
      setError("จำนวนสต๊อกและจุดแจ้งเตือนต้องไม่ติดลบ");
      return;
    }

    try {
      await onSubmit(
        {
          ...form,
          sku: form.sku.trim().toUpperCase(),
          name: form.name.trim(),
          brand: form.brand.trim(),
          vehicle_model: form.vehicle_model.trim(),
          unit: form.unit.trim() || "ชิ้น",
          location: form.location.trim(),
          notes: form.notes.trim(),
        },
        editingPart?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบว่ารหัส SKU ไม่ซ้ำ"
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="part-modal-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="part-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900"
              >
                {editingPart ? "แก้ไขข้อมูลอะไหล่" : "เพิ่มรายการอะไหล่ใหม่"}
              </h2>
              <p className="text-xs text-slate-500">
                อู่ ป.เซอร์วิส — ข้อมูลคลังสินค้า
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

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4"
        >
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {/* Part Image Upload */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
            {form.image_url ? (
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.image_url}
                  alt={form.name || "รูปอะไหล่"}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                <ImagePlus className="h-7 w-7" />
              </div>
            )}

            <div className="flex-1 space-y-1.5">
              <p className="text-sm font-semibold text-slate-800">
                รูปภาพอะไหล่ (ช่วยกันช่างหยิบผิดรุ่น)
              </p>
              <p className="text-xs text-slate-500">
                ถ่ายรูปจากมือถือหรือเลือกจากเครื่อง ระบบจะย่อขนาดอัตโนมัติ
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {uploadingImage
                    ? "กำลังอัปโหลด..."
                    : form.image_url
                      ? "เปลี่ยนรูป"
                      : "เลือกรูป / ถ่ายรูป"}
                </button>
                {form.image_url ? (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, image_url: null }))
                    }
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ลบรูป
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ชื่ออะไหล่ / สินค้า <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="เช่น น้ำมันเครื่องสังเคราะห์ 5W-30 (4 ลิตร)"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                รหัสอะไหล่ (SKU) <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={form.sku}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, sku: e.target.value }))
                  }
                  placeholder="เช่น OIL-5W30-4L"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                />
                <button
                  type="button"
                  onClick={generateSku}
                  title="สร้างรหัสอัตโนมัติ"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  สุ่ม
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                หมวดหมู่
              </label>
              <select
                value={form.category_id ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    category_id: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              >
                <option value="">ไม่ระบุหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ร้านอะไหล่เจ้าประจำ (Supplier)
              </label>
              <select
                value={form.supplier_id ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    supplier_id: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              >
                <option value="">ไม่ระบุร้านอะไหล่</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ยี่ห้อ
              </label>
              <input
                type="text"
                value={form.brand}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, brand: e.target.value }))
                }
                placeholder="เช่น PTT, Bendix, Denso, Toyota"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                รุ่นรถที่รองรับ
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
                placeholder="เช่น Toyota Revo / Honda City / ทุกรุ่น"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                ตำแหน่งชั้นวาง
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, location: e.target.value }))
                }
                placeholder="เช่น ชั้น A1, ตู้ B2, โซนแบตเตอรี่"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {editingPart ? "คงเหลือปัจจุบัน" : "จำนวนเริ่มต้น"}
              </label>
              <input
                type="number"
                min={0}
                disabled={Boolean(editingPart)}
                value={form.quantity}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    quantity: Math.max(0, parseInt(e.target.value || "0", 10)),
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                แจ้งเตือนเมื่อต่ำกว่า
              </label>
              <input
                type="number"
                min={0}
                value={form.min_stock}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    min_stock: Math.max(0, parseInt(e.target.value || "0", 10)),
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                หน่วยนับ
              </label>
              <input
                type="text"
                list="common-units"
                value={form.unit}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, unit: e.target.value }))
                }
                placeholder="ชิ้น / แกลลอน / ชุด"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none"
              />
              <datalist id="common-units">
                {COMMON_UNITS.map((unit) => (
                  <option key={unit} value={unit} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {canViewCost ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ราคาทุนต่อหน่วย (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.cost_price}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cost_price: Math.max(0, parseFloat(e.target.value || "0")),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ราคาขายหน้าร้าน (บาท)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.sell_price}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sell_price: Math.max(0, parseFloat(e.target.value || "0")),
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              หมายเหตุเพิ่มเติม
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="เช่น รายละเอียดสเปกหรือรุ่นที่ใช้แทนกันได้"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || uploadingImage}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving
                ? "กำลังบันทึก..."
                : editingPart
                  ? "บันทึกการแก้ไข"
                  : "เพิ่มอะไหล่เข้าคลัง"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
