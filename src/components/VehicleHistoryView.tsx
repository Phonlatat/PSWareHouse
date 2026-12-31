"use client";

import { useMemo, useRef, useState } from "react";
import {
  Search,
  Car,
  Gauge,
  Calendar,
  Wrench,
  User,
  Printer,
  Phone,
} from "lucide-react";
import type { JobOrder } from "@/types/inventory";
import {
  formatCurrency,
  formatNumber,
  formatThaiDateTime,
} from "@/lib/format";

interface VehicleHistoryViewProps {
  jobs: JobOrder[];
  onPrintReceipt: (job: JobOrder) => void;
}

interface VehicleGroup {
  plate: string;
  vehicleModel: string;
  customerName: string;
  customerPhone: string;
  latestMileage: number | null;
  lastVisit: string;
  totalSpent: number;
  visitCount: number;
  jobs: JobOrder[];
}

export function VehicleHistoryView({
  jobs,
  onPrintReceipt,
}: VehicleHistoryViewProps) {
  const [search, setSearch] = useState("");
  const [selectedPlate, setSelectedPlate] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  function handleSelectVehicle(plate: string) {
    setSelectedPlate(plate);
    if (window.innerWidth < 1024) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 50);
    }
  }

  const vehicles = useMemo(() => {
    const map = new Map<string, VehicleGroup>();

    const sortedJobs = [...jobs].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    for (const job of sortedJobs) {
      const plate = job.license_plate.trim().toUpperCase();
      if (!plate) continue;

      const partsSell = job.items.reduce(
        (s, i) => s + i.quantity * Number(i.unit_price),
        0
      );
      const total =
        job.status === "cancelled"
          ? 0
          : Math.max(
              0,
              partsSell + Number(job.labor_cost) - Number(job.discount)
            );

      const existing = map.get(plate);
      if (existing) {
        existing.jobs.push(job);
        existing.visitCount += 1;
        existing.totalSpent += total;
        if (!existing.vehicleModel && job.vehicle_model) {
          existing.vehicleModel = job.vehicle_model;
        }
        if (!existing.customerName && job.customer_name) {
          existing.customerName = job.customer_name;
        }
        if (
          job.mileage !== null &&
          (existing.latestMileage === null ||
            job.mileage > existing.latestMileage)
        ) {
          existing.latestMileage = job.mileage;
        }
      } else {
        map.set(plate, {
          plate,
          vehicleModel: job.vehicle_model,
          customerName: job.customer_name,
          customerPhone: job.customer_phone,
          latestMileage: job.mileage,
          lastVisit: job.created_at,
          totalSpent: total,
          visitCount: 1,
          jobs: [job],
        });
      }
    }

    return Array.from(map.values());
  }, [jobs]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) => {
      if (
        v.plate.toLowerCase().includes(q) ||
        v.vehicleModel.toLowerCase().includes(q) ||
        v.customerName.toLowerCase().includes(q) ||
        v.customerPhone.toLowerCase().includes(q)
      ) {
        return true;
      }
      return v.jobs.some(
        (j) =>
          j.symptom.toLowerCase().includes(q) ||
          j.items.some((item) => item.part_name.toLowerCase().includes(q))
      );
    });
  }, [vehicles, search]);

  const activeVehicle = useMemo(() => {
    if (filteredVehicles.length === 0) return null;
    if (selectedPlate) {
      const found = filteredVehicles.find((v) => v.plate === selectedPlate);
      if (found) return found;
    }
    return filteredVehicles[0];
  }, [filteredVehicles, selectedPlate]);

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <section className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs ring-1 ring-slate-200/80">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="พิมพ์ทะเบียนรถ (เช่น กท-4821), รุ่นรถ, ชื่อลูกค้า หรือชื่ออะไหล่ที่เคยเปลี่ยน..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>
      </section>

      {filteredVehicles.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-xs ring-1 ring-slate-200/80">
          <Car className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            ไม่พบประวัติรถลูกค้าที่ค้นหา
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ประวัติรถจะถูกเก็บอัตโนมัติเมื่อมีการเปิดใบงานซ่อมในเมนูใบงานซ่อม
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Vehicle List */}
          <div className="lg:col-span-4 space-y-2.5">
            {filteredVehicles.map((v) => {
              const isSelected = activeVehicle?.plate === v.plate;
              return (
                <button
                  key={v.plate}
                  type="button"
                  onClick={() => handleSelectVehicle(v.plate)}
                  className={`w-full text-left rounded-2xl p-4 shadow-xs ring-1 transition cursor-pointer ${
                    isSelected
                      ? "bg-slate-900 text-white ring-slate-900"
                      : "bg-white text-slate-900 ring-slate-200/80 hover:ring-orange-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-base font-bold">
                      <Car
                        className={`h-4 w-4 ${
                          isSelected ? "text-orange-400" : "text-orange-600"
                        }`}
                      />
                      {v.plate}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isSelected
                          ? "bg-white/15 text-orange-300"
                          : "bg-orange-50 text-orange-700"
                      }`}
                    >
                      เข้าซ่อม {v.visitCount} ครั้ง
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-xs ${
                      isSelected ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    {v.vehicleModel || "ไม่ระบุรุ่นรถ"}
                    {v.customerName ? ` • ${v.customerName}` : ""}
                  </p>
                  <div
                    className={`mt-2 flex items-center justify-between text-[11px] ${
                      isSelected ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    <span>
                      ไมล์ล่าสุด:{" "}
                      {v.latestMileage
                        ? `${formatNumber(v.latestMileage)} กม.`
                        : "-"}
                    </span>
                    <span className="font-semibold">
                      รวม {formatCurrency(v.totalSpent)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Vehicle Timeline */}
          {activeVehicle ? (
            <div ref={detailRef} className="lg:col-span-8 space-y-3.5 scroll-mt-20">
              <div className="rounded-2xl bg-white p-5 shadow-xs ring-1 ring-slate-200/80">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
                      สมุดประวัติการซ่อมบำรุง
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-slate-900">
                      ทะเบียน {activeVehicle.plate}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span>{activeVehicle.vehicleModel || "-"}</span>
                      {activeVehicle.customerName ? (
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {activeVehicle.customerName}
                        </span>
                      ) : null}
                      {activeVehicle.customerPhone ? (
                        <a
                          href={`tel:${activeVehicle.customerPhone.replace(/[^0-9+]/g, "")}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Phone className="h-3 w-3" />
                          {activeVehicle.customerPhone}
                        </a>
                      ) : null}
                      {activeVehicle.latestMileage ? (
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3.5 w-3.5 text-slate-400" />
                          ไมล์ล่าสุด{" "}
                          {formatNumber(activeVehicle.latestMileage)} กม.
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">ยอดใช้จ่ายสะสม</p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(activeVehicle.totalSpent)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Service Visits */}
              <div className="space-y-3">
                {activeVehicle.jobs.map((job) => {
                  const partsSell = job.items.reduce(
                    (s, i) => s + i.quantity * Number(i.unit_price),
                    0
                  );
                  const total = Math.max(
                    0,
                    partsSell + Number(job.labor_cost) - Number(job.discount)
                  );
                  return (
                    <article
                      key={job.id}
                      className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <Calendar className="h-3.5 w-3.5 text-orange-600" />
                            {formatThaiDateTime(job.created_at)}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
                            {job.job_no}
                          </span>
                          {job.mileage ? (
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                              ไมล์ {formatNumber(job.mileage)} กม.
                            </span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => onPrintReceipt(job)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          ดูใบเสร็จ
                        </button>
                      </div>

                      <div className="flex items-start gap-2 text-sm">
                        <Wrench className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-slate-900">
                            {job.symptom || "ตรวจเช็กและซ่อมบำรุง"}
                          </p>
                          {job.mechanic_name ? (
                            <p className="text-xs text-slate-500">
                              ช่างผู้ดูแล: {job.mechanic_name}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {job.items.length > 0 ? (
                        <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                          <p className="font-semibold text-slate-600 mb-1">
                            อะไหล่ที่เปลี่ยน:
                          </p>
                          {job.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex justify-between gap-2 text-slate-700"
                            >
                              <span>
                                • {item.part_name} ({formatNumber(item.quantity)}{" "}
                                {item.part_unit})
                              </span>
                              <span className="font-medium">
                                {formatCurrency(
                                  item.quantity * Number(item.unit_price)
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                        <span className="text-slate-500">
                          {job.notes ? `หมายเหตุ: ${job.notes}` : ""}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">
                          รวม {formatCurrency(total)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
