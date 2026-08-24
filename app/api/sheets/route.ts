import { NextResponse } from "next/server";

const writeUrls: Partial<Record<"ecommerce" | "sales", string>> = {
  ecommerce: process.env.ECOMMERCE_SHEETS_WRITE_URL || process.env.GOOGLE_SHEETS_WRITE_URL,
  sales: process.env.SALES_SHEETS_WRITE_URL || process.env.GOOGLE_SHEETS_WRITE_URL
};

async function forward(request: Request, method: "POST" | "PUT" | "DELETE") {
  const payload = await request.json();
  const source = payload.source === "sales" ? "sales" : "ecommerce";
  const writeUrl = writeUrls[source];
  if (!writeUrl) return NextResponse.json({ error: `CRUD untuk sumber ${source} belum dikonfigurasi.` }, { status: 503 });
  const response = await fetch(writeUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, action: payload.action || method.toLowerCase() }), cache: "no-store" });
  const text = await response.text();
  if (!response.ok || !text.trim().startsWith("{")) {
    return NextResponse.json({ error: "Apps Script tidak mengembalikan JSON. Deploy ulang sebagai Web app dengan Execute as: Me dan akses Anyone." }, { status: 502 });
  }
  return new NextResponse(text, { status: response.status, headers: { "Content-Type": response.headers.get("Content-Type") ?? "application/json" } });
}

export const POST = (request: Request) => forward(request, "POST");
export const PUT = (request: Request) => forward(request, "PUT");
export const DELETE = (request: Request) => forward(request, "DELETE");