import { createRoot } from "react-dom/client";
import { createElement } from "react";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { CutSheetDocument, type CutSheetPayload } from "./CutSheetPrint";

export async function downloadCutSheetPdf(
  payload: CutSheetPayload,
  filename: string,
): Promise<void> {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.background = "#ffffff";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    await new Promise<void>((resolve) => {
      root.render(createElement(CutSheetDocument, { payload }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const pages = Array.from(
      host.querySelectorAll<HTMLDivElement>(".pdf-page"),
    );
    if (pages.length === 0) throw new Error("No pages to render");

    const pdf = new jsPDF({
      unit: "pt",
      format: "a4",
      orientation: "portrait",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < pages.length; i++) {
      const el = pages[i];
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const ratio = canvas.width / canvas.height;
      let renderW = pageWidth;
      let renderH = pageWidth / ratio;
      if (renderH > pageHeight) {
        renderH = pageHeight;
        renderW = pageHeight * ratio;
      }
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, 0, renderW, renderH);
    }

    pdf.save(filename);
  } finally {
    root.unmount();
    host.remove();
  }
}
