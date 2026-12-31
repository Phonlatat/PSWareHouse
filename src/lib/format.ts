export type StockStatus = "out" | "low" | "normal";

// Hoist Intl formatters เป็น singleton ระดับโมดูล ลดการสร้าง object ซ้ำทุกครั้งที่เรนเดอร์
const CURRENCY_FORMATTER = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("th-TH");

const THAI_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("th-TH", {
  day: "2-digit",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function getStockStatus(quantity: number, minStock: number): StockStatus {
  if (quantity <= 0) return "out";
  if (quantity <= minStock) return "low";
  return "normal";
}

export function formatCurrency(amount: number): string {
  return CURRENCY_FORMATTER.format(amount);
}

export function formatNumber(value: number): string {
  return NUMBER_FORMATTER.format(value);
}

export function formatThaiDateTime(iso: string | null | undefined): string {
  if (!iso) return "ยังไม่เคยนับ";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return THAI_DATE_TIME_FORMATTER.format(date);
}

export function isToday(iso: string): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}
