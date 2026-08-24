import pptxgen from "pptxgenjs";

export async function POST(request: Request) {
  const body = await request.json() as { title: string; summary: string; categories: { name: string; value: number }[] };
  const presentation = new pptxgen();
  presentation.author = "Sales Pulse";
  const slide = presentation.addSlide();
  slide.addText(body.title, { x: 0.6, y: 0.6, fontSize: 24, bold: true, color: "172321" });
  slide.addText(body.summary, { x: 0.6, y: 1.25, fontSize: 14, color: "187B57" });
  slide.addText("Performa kategori", { x: 0.6, y: 2, fontSize: 16, bold: true });
  slide.addChart(pptxgen.ChartType.bar, body.categories.map((item) => ({ name: item.name, labels: [item.name], values: [item.value] })), { x: 0.6, y: 2.3, w: 8.5, h: 3.7, showLegend: false, catAxisLabelFontSize: 10, valAxisLabelFontSize: 9 });
  const output = await presentation.write({ outputType: "nodebuffer" });
  return new Response(output as BodyInit, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "Content-Disposition": "attachment; filename=sales-pulse-report.pptx" } });
}