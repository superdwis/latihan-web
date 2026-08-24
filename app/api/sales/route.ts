import { NextResponse } from "next/server";

function parseCsv(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    const next = input[index + 1];
    if (character === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const headers = rows.shift() ?? [];
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

const sources = {
  ecommerce: "https://docs.google.com/spreadsheets/d/19ylZcJTH-kGgLYRfMXMdz2HfWTXgUahjZ-W_qmhaybY/export?format=csv",
  sales: process.env.SALES_SHEETS_READ_URL || "https://docs.google.com/spreadsheets/d/1926dVCKH3W_lRba15E_rJ_Qn3ZVer0Do4p-8azQXPdE/export?format=csv"
} as const;

export async function GET(request: Request) {
  try {
    const source = new URL(request.url).searchParams.get("source") === "sales" ? "sales" : "ecommerce";
    const csvUrl = sources[source];
    const response = await fetch(csvUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`);
    const csv = await response.text();
    const rows = parseCsv(csv);
    return NextResponse.json({ rows, updatedAt: new Date().toISOString(), total: rows.length, source }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch {
    return NextResponse.json({ error: "Spreadsheet tidak dapat dibaca. Pastikan aksesnya disetel ke publik." }, { status: 500 });
  }
}