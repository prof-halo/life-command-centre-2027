import ExcelJS from "exceljs";

export type Sheet = { name: string; rows: Record<string, unknown>[] };

export async function toXlsx(sheets: Sheet[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "2027 Life Command Centre";
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    const cols = Array.from(new Set(s.rows.flatMap((r) => Object.keys(r))));
    ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(50, Math.max(12, c.length + 2)) }));
    s.rows.forEach((r) => ws.addRow(Object.fromEntries(cols.map((c) => [c, typeof r[c] === "object" && r[c] !== null ? JSON.stringify(r[c]) : r[c]]))));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2F68" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const cell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(sheets: Sheet[]) {
  const parts = sheets.map((s) => {
    const cols = Array.from(new Set(s.rows.flatMap((r) => Object.keys(r))));
    return [`# ${s.name}`, cols.join(","), ...s.rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
  });
  return "﻿" + parts.join("\r\n\r\n");
}
