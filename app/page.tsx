"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import { Document, Packer, Paragraph, TextRun } from "docx";

type Sale = Record<string, string>;
type SortKey = "date" | "product" | "category" | "price" | "quantity" | "city";
type ChartType = "bar" | "donut" | "trend";
type ExportType = "csv" | "pdf" | "docx" | "pptx";
type DataSource = "ecommerce" | "sales";
const pageSize = 10;

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("id-ID");

function numeric(value: string | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function Home() {
  const [rows, setRows] = useState<Sale[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua kategori");
  const [city, setCity] = useState("Semua kota");
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>({ key: "date", direction: "desc" });
  const [page, setPage] = useState(1);
  const [updatedAt, setUpdatedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [darkMode, setDarkMode] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectionMonths, setProjectionMonths] = useState(3);
  const [dataSource, setDataSource] = useState<DataSource>("ecommerce");
  const [editor, setEditor] = useState<Sale | null>(null);
  const [editingId, setEditingId] = useState("");
  const [crudMessage, setCrudMessage] = useState("");

  useEffect(() => {
    setDarkMode(localStorage.getItem("sales-pulse-theme") === "dark");
    let active = true;
    const load = async () => {
      const response = await fetch(`/api/sales?source=${dataSource}`, { cache: "no-store" });
      const data = await response.json();
      if (active && data.rows) { setRows(data.rows); setUpdatedAt(data.updatedAt); setLoading(false); }
    };
    load();
    const interval = window.setInterval(load, 10000);
    return () => { active = false; window.clearInterval(interval); };
  }, [dataSource]);

  useEffect(() => { document.documentElement.dataset.theme = darkMode ? "dark" : "light"; localStorage.setItem("sales-pulse-theme", darkMode ? "dark" : "light"); }, [darkMode]);

  const categories = useMemo(() => ["Semua kategori", ...new Set(rows.map((row) => row.category).filter(Boolean))], [rows]);
  const cities = useMemo(() => ["Semua kota", ...new Set(rows.map((row) => row.city).filter(Boolean))], [rows]);
  const filtered = useMemo(() => rows.filter((row) => {
    const haystack = Object.values(row).join(" ").toLowerCase();
    return haystack.includes(query.toLowerCase()) && (category === "Semua kategori" || row.category === category) && (city === "Semua kota" || row.city === city);
  }).sort((a, b) => {
    const left = sort.key === "date" ? a.date : sort.key === "product" ? a.product : sort.key === "category" ? a.category : sort.key === "city" ? a.city : numeric(a[sort.key]);
    const right = sort.key === "date" ? b.date : sort.key === "product" ? b.product : sort.key === "category" ? b.category : sort.key === "city" ? b.city : numeric(b[sort.key]);
    return (left < right ? -1 : left > right ? 1 : 0) * (sort.direction === "asc" ? 1 : -1);
  }), [rows, query, category, city, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const totalRevenue = filtered.reduce((sum, row) => sum + numeric(row.price) * numeric(row.quantity), 0);
  const totalUnits = filtered.reduce((sum, row) => sum + numeric(row.quantity), 0);
  const categorySummary = [...new Set(filtered.map((row) => row.category).filter(Boolean))].map((name) => ({ name, value: filtered.filter((row) => row.category === name).reduce((sum, row) => sum + numeric(row.price) * numeric(row.quantity), 0) })).sort((a, b) => b.value - a.value);
  const monthSummary = [...new Set(filtered.map((row) => row.date?.slice(0, 7)).filter(Boolean))].sort().map((month) => ({ name: new Date(`${month}-01`).toLocaleDateString("id-ID", { month: "short" }), value: filtered.filter((row) => row.date?.startsWith(month)).reduce((sum, row) => sum + numeric(row.price) * numeric(row.quantity), 0) }));
  const maxCategory = categorySummary[0]?.value || 1;
  const maxMonth = Math.max(...monthSummary.map((item) => item.value), 1);
  const forecastBase = monthSummary.length ? monthSummary.reduce((sum, item) => sum + item.value, 0) / monthSummary.length : 0;
  const recent = monthSummary.slice(-Math.min(3, monthSummary.length));
  const growth = recent.length > 1 && recent[0].value ? (recent[recent.length - 1].value - recent[0].value) / recent[0].value : 0;
  const forecast = Array.from({ length: projectionMonths }, (_, index) => ({ name: `+${index + 1} bln`, value: Math.max(0, forecastBase * (1 + growth * (index + 1))) }));

  function toggleSort(key: SortKey) { setSort((current) => ({ key, direction: current.key === key && current.direction === "desc" ? "asc" : "desc" })); setPage(1); }
  function openEditor(row?: Sale) { setEditingId(row?.order_id ?? ""); setEditor(row ? { ...row } : Object.fromEntries(Object.keys(rows[0] ?? { order_id: "", date: "", product: "", category: "", price: "", quantity: "", city: "", customer: "" }).map((key) => [key, ""]))); setCrudMessage(""); }
  async function saveRow() { if (!editor) return; try { const response = await fetch("/api/sheets", { method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: editingId ? "update" : "create", source: dataSource, orderId: editingId, row: editor }) }); const result = await response.json().catch(() => ({})); if (!response.ok || result.ok === false) { setCrudMessage(result.error || "CRUD belum dikonfigurasi."); return; } setEditor(null); setCrudMessage("Tersimpan. Data akan tersinkron otomatis."); } catch { setCrudMessage("Server CRUD tidak dapat dihubungi."); } }
  async function deleteRow(orderId: string) { if (!window.confirm(`Hapus ${orderId} dari spreadsheet?`)) return; const response = await fetch("/api/sheets", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", source: dataSource, orderId }) }); const result = await response.json().catch(() => ({})); setCrudMessage(response.ok && result.ok !== false ? "Data dihapus." : result.error || "CRUD belum dikonfigurasi."); }
  function exportCsv() {
    const headers = Object.keys(rows[0] ?? {});
    const csv = [headers, ...filtered.map((row) => headers.map((header) => row[header] ?? ""))].map((line) => line.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "sales-filtered.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  async function exportFile(type: ExportType) {
    setExportOpen(false);
    if (type === "csv") { exportCsv(); return; }
    const title = "Sales Pulse Report";
    const summary = `Omzet ${money.format(totalRevenue)} | ${number.format(filtered.length)} transaksi | ${number.format(totalUnits)} unit`;
    if (type === "pdf") { const pdf = new jsPDF(); pdf.setFontSize(20); pdf.text(title, 18, 22); pdf.setFontSize(11); pdf.text(summary, 18, 34); pdf.text(`Sumber: Google Sheets | Update: ${updatedAt}`, 18, 42); filtered.slice(0, 35).forEach((row, index) => pdf.text(`${row.order_id}  ${row.product}  ${money.format(numeric(row.price))}`, 18, 55 + index * 6)); pdf.save("sales-pulse-report.pdf"); return; }
    if (type === "docx") { const reportDocument = new Document({ sections: [{ children: [new Paragraph({ children: [new TextRun({ text: title, bold: true, size: 32 })] }), new Paragraph(summary), new Paragraph(`Sumber: Google Sheets | Update: ${updatedAt}`), ...filtered.slice(0, 35).map((row) => new Paragraph(`${row.order_id} | ${row.product} | ${money.format(numeric(row.price))}`))] }] }); const blob = await Packer.toBlob(reportDocument); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "sales-pulse-report.docx"; link.click(); URL.revokeObjectURL(link.href); return; }
    const response = await fetch("/api/export/pptx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, summary, categories: categorySummary }) }); const blob = await response.blob(); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "sales-pulse-report.pptx"; link.click(); URL.revokeObjectURL(link.href);
  }

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">↗</span><div><p className="eyebrow">OPERATIONS / LIVE DATA</p><h1>Sales Pulse</h1></div></div><div className="top-actions"><label className="source-select"><span>SUMBER</span><select value={dataSource} onChange={(event) => { setDataSource(event.target.value as DataSource); setPage(1); }}><option value="ecommerce">Ecommerce</option><option value="sales">Sales</option></select></label><div className="live"><span className="pulse" /> <span>Auto-sync aktif</span><small>{updatedAt ? `Update ${new Date(updatedAt).toLocaleTimeString("id-ID")}` : "Menunggu data"}</small></div><button className="theme-toggle" onClick={() => setDarkMode((value) => !value)} title="Ganti tema">{darkMode ? "☀" : "◐"}</button></div></header>
    <section className="intro"><div><p className="eyebrow accent">PERFORMANCE OVERVIEW / {dataSource.toUpperCase()}</p><h2>Penjualan, terlihat jelas.</h2><p className="subhead">Pantau ritme transaksi dari spreadsheet dalam satu ruang kerja.</p></div><div className="export-wrap"><button className="export" onClick={() => setExportOpen((value) => !value)}>↓ <span>Ekspor hasil</span></button>{exportOpen && <div className="export-menu">{([["csv", "CSV"], ["pdf", "PDF"], ["docx", "DOCX"], ["pptx", "PowerPoint"]] as const).map(([type, label]) => <button key={type} onClick={() => exportFile(type)}>{label}</button>)}</div>}</div></section>
    <section className="kpis"><article><span>Total omzet</span><strong>{money.format(totalRevenue)}</strong><small className="positive">↗ Berdasarkan hasil filter</small></article><article><span>Unit terjual</span><strong>{number.format(totalUnits)}</strong><small>{number.format(filtered.length)} transaksi</small></article><article><span>Produk aktif</span><strong>{new Set(filtered.map((row) => row.product)).size}</strong><small>{categories.length - 1} kategori</small></article><article><span>Rata-rata transaksi</span><strong>{money.format(filtered.length ? totalRevenue / filtered.length : 0)}</strong><small>Per order</small></article></section>
    <section className="analysis"><div className="panel chart-panel"><div className="panel-head"><div><p className="eyebrow">BREAKDOWN</p><h3>{chartType === "trend" ? "Tren omzet bulanan" : "Omzet per kategori"}</h3></div><div className="chart-switch"><button className={chartType === "bar" ? "selected" : ""} onClick={() => setChartType("bar")} title="Grafik batang">▥</button><button className={chartType === "donut" ? "selected" : ""} onClick={() => setChartType("donut")} title="Grafik donat">◌</button><button className={chartType === "trend" ? "selected" : ""} onClick={() => setChartType("trend")} title="Grafik tren">⌁</button></div></div>{chartType === "donut" ? <div className="donut-layout"><div className="donut" style={{ background: `conic-gradient(#187b57 0 38%, #bddcf2 38% 69%, #f2b46e 69% 100%)` }}><div>{money.format(totalRevenue)}</div></div><div className="legend">{categorySummary.map((item, index) => <span key={item.name}><i className={`legend-dot dot-${index}`} />{item.name}<b>{money.format(item.value)}</b></span>)}</div></div> : <div className="bars">{(chartType === "trend" ? monthSummary : categorySummary).map((item) => <div className="bar-row" key={item.name}><span>{item.name}</span><div className="track"><i style={{ width: `${(item.value / (chartType === "trend" ? maxMonth : maxCategory)) * 100}%` }} /></div><b>{money.format(item.value)}</b></div>)}</div>}</div><div className="panel note-panel"><p className="eyebrow">DATA HEALTH</p><h3>Data siap dianalisis</h3><div className="health"><span className="check">✓</span><div><strong>{rows.length ? "Sumber tersambung" : "Memuat sumber"}</strong><p>Spreadsheet {dataSource} dipantau otomatis setiap 10 detik.</p></div></div><div className="source"><span>SOURCE</span><b>Google Sheets / {dataSource}</b></div></div></section>
    <section className="forecast-grid"><div className="panel forecast-panel"><div className="panel-head"><div><p className="eyebrow">MARKETING PLANNER</p><h3>Proyeksi omzet</h3></div><select className="horizon" value={projectionMonths} onChange={(event) => setProjectionMonths(Number(event.target.value))}><option value={1}>1 bulan</option><option value={3}>3 bulan</option><option value={6}>6 bulan</option></select></div><div className="forecast-total"><strong>{money.format(forecast.reduce((sum, item) => sum + item.value, 0) / Math.max(forecast.length, 1))}</strong><span>estimasi rata-rata per bulan</span><b className={growth >= 0 ? "positive" : "negative"}>{growth >= 0 ? "↗" : "↘"} {Math.abs(growth * 100).toFixed(1)}% tren</b></div><div className="forecast-bars">{forecast.map((item) => <div className="forecast-bar" key={item.name}><i style={{ height: `${Math.max(8, (item.value / Math.max(...forecast.map((value) => value.value), 1)) * 100)}%` }} /><span>{item.name}</span></div>)}</div></div><div className="panel strategy-panel"><p className="eyebrow">REKOMENDASI STRATEGI</p><h3>{growth >= 0 ? "Dorong kategori teratas" : "Pulihkan momentum"}</h3><p>{growth >= 0 ? `Alokasikan budget retargeting ke ${categorySummary[0]?.name || "kategori utama"} dan uji bundling produk dengan performa menengah.` : "Uji ulang penawaran, perkuat kanal dengan konversi terbaik, dan gunakan promosi bertahap agar margin tetap terjaga."}</p><div className="strategy-tags"><span>Read-only mode</span><span>Berbasis tren aktual</span></div></div></section>
    <section className="panel table-panel"><div className="panel-head table-head"><div><p className="eyebrow">TRANSACTION LOG</p><h3>Daftar penjualan</h3></div><div className="table-actions"><span className="result-count">{number.format(filtered.length)} hasil</span><button className="add-button" onClick={() => openEditor()}>+ Tambah</button></div></div><div className="filters"><label className="search">⌕<input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Cari transaksi, produk, kota..." /></label><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>{categories.map((item) => <option key={item}>{item}</option>)}</select><select value={city} onChange={(event) => { setCity(event.target.value); setPage(1); }}>{cities.map((item) => <option key={item}>{item}</option>)}</select><button className="reset" onClick={() => { setQuery(""); setCategory("Semua kategori"); setCity("Semua kota"); setPage(1); }}>Reset</button></div><div className="table-wrap">{loading ? <div className="empty">Memuat data...</div> : <table><thead><tr><th>ID ORDER</th><th onClick={() => toggleSort("date")}>TANGGAL ↕</th><th onClick={() => toggleSort("product")}>PRODUK ↕</th><th onClick={() => toggleSort("category")}>KATEGORI ↕</th><th onClick={() => toggleSort("price")}>HARGA ↕</th><th onClick={() => toggleSort("quantity")}>QTY ↕</th><th onClick={() => toggleSort("city")}>KOTA ↕</th><th>AKSI</th></tr></thead><tbody>{visible.map((row, index) => <tr key={`${row.order_id}-${index}`}><td className="order">{row.order_id}</td><td>{row.date}</td><td className="product">{row.product}</td><td><span className={`tag ${row.category?.toLowerCase().replaceAll(" ", "-")}`}>{row.category}</span></td><td>{row.price ? money.format(numeric(row.price)) : <span className="missing">Missing</span>}</td><td>{row.quantity ? number.format(numeric(row.quantity)) : <span className="missing">-</span>}</td><td>{row.city || <span className="missing">Missing</span>}</td><td className="row-actions"><button onClick={() => openEditor(row)} title="Edit data">Edit</button><button onClick={() => deleteRow(row.order_id)} title="Hapus data">Hapus</button></td></tr>)}</tbody></table>}</div><div className="pagination"><span>Menampilkan {filtered.length ? (page - 1) * pageSize + 1 : 0}-{Math.min(page * pageSize, filtered.length)} dari {number.format(filtered.length)}</span><div><button disabled={page === 1} onClick={() => setPage((value) => value - 1)}>←</button><b>{page} / {pages}</b><button disabled={page === pages} onClick={() => setPage((value) => value + 1)}>→</button></div></div></section>
    {crudMessage && <p className="crud-message">{crudMessage}</p>}{editor && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditor(null); }}><form className="editor-modal" onSubmit={(event) => { event.preventDefault(); void saveRow(); }}><div className="panel-head"><div><p className="eyebrow">SPREADSHEET WRITE</p><h3>{editingId ? "Edit data" : "Tambah data"}</h3></div><button type="button" className="close-modal" onClick={() => setEditor(null)}>×</button></div><div className="editor-grid">{Object.keys(editor).map((key) => <label key={key}>{key}<input required={key === "order_id" || key === "product"} value={editor[key] ?? ""} readOnly={editingId !== "" && key === "order_id"} onChange={(event) => setEditor({ ...editor, [key]: event.target.value })} /></label>)}</div><div className="modal-footer"><button type="button" className="reset" onClick={() => setEditor(null)}>Batal</button><button className="add-button" type="submit">Simpan ke spreadsheet</button></div></form></div>}
  </main>;
}