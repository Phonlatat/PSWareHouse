/**
 * ส่งออกไฟล์ CSV พร้อม UTF-8 BOM เพื่อให้เปิดใน Microsoft Excel ภาษาไทยไม่เพี้ยน
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const escapeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return "";
    let str = String(val);
    // ป้องกัน CSV Formula Injection เมื่อเปิดใน Excel (ยกเว้นตัวเลขติดลบปกติ)
    if (
      typeof val !== "number" &&
      /^[=+\-@\t\r]/.test(str) &&
      !/^-?\d+(\.\d+)?$/.test(str.trim())
    ) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
