import { createRoot } from "react-dom/client";
import { createElement } from "react";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import {
  BillPrintDocument,
  type BillPrintMeta,
  type BillPrintPayload,
} from "./BillPrint";

async function buildBillPdf(
  payload: BillPrintPayload,
  meta: BillPrintMeta,
): Promise<jsPDF> {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.background = "#ffffff";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    await new Promise<void>((resolve) => {
      root.render(createElement(BillPrintDocument, { payload, meta }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const pages = Array.from(
      host.querySelectorAll<HTMLDivElement>(".pdf-page"),
    );
    if (pages.length === 0) throw new Error("No pages to render");

    const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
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

    return pdf;
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function viewBillPdf(
  payload: BillPrintPayload,
  meta: BillPrintMeta,
): Promise<void> {
  const pdf = await buildBillPdf(payload, meta);
  const blobUrl = pdf.output("bloburl");
  window.open(blobUrl as unknown as string, "_blank", "noopener,noreferrer");
}

export async function downloadBillPdf(
  payload: BillPrintPayload,
  meta: BillPrintMeta,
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
      root.render(createElement(BillPrintDocument, { payload, meta }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const pages = Array.from(
      host.querySelectorAll<HTMLDivElement>(".pdf-page"),
    );
    if (pages.length === 0) throw new Error("No pages to render");

    const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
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
      const pageRatio = pageWidth / pageHeight;
      let renderW = pageWidth;
      let renderH = pageWidth / ratio;
      if (renderH > pageHeight) {
        renderH = pageHeight;
        renderW = pageHeight * ratio;
      }
      void pageRatio;
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, 0, renderW, renderH);
    }

    pdf.save(filename);
  } finally {
    root.unmount();
    host.remove();
  }
}
