import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const API_BASE = `${import.meta.env.BASE_URL}api/`;

export type TemplateField = {
  id: string;
  key: string;
  label?: string;
  page: number;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  fontSize: number;
  align: "left" | "center" | "right";
  rotation?: 0 | 90 | 180 | 270;
  customText?: string;
};

const FIELD_TYPES: { key: string; label: string; isImage?: boolean }[] = [
  { key: "drawing_title", label: "Drawing Title" },
  { key: "drawing_status", label: "Drawing Status" },
  { key: "sheet_no", label: "Sheet No" },
  { key: "project_code", label: "Project Code" },
  { key: "project_name", label: "Project Name" },
  { key: "project_location", label: "Project Location" },
  { key: "room_name", label: "Room Name" },
  { key: "unit_name", label: "Unit Name" },
  { key: "client_name", label: "Client Name" },
  { key: "designer_name", label: "Designer" },
  { key: "principal_designer_name", label: "Principal Designer" },
  { key: "design_by", label: "Designed By" },
  { key: "email", label: "Designer Email" },
  { key: "date", label: "Date" },
  { key: "submission_date", label: "Designer Submission Date" },
  { key: "revision_no", label: "Revision No" },
  { key: "resubmit_count", label: "Resubmit Count" },
  { key: "scale", label: "Scale" },
  { key: "logo", label: "GFE Logo", isImage: true },
  { key: "qr_code", label: "QR Code (after client approval)", isImage: true },
  { key: "signature", label: "Signature", isImage: true },
  { key: "custom_text", label: "Custom Text" },
];

function fieldColor(key: string) {
  const t = FIELD_TYPES.find((f) => f.key === key);
  if (t?.isImage) return "#16a34a";
  return "#2563eb";
}

export function DrawingTemplateMaster({ userId }: { userId: string }) {
  const [meta, setMeta] = useState<{
    fileName: string;
    fileType: string;
    updatedAt: string;
    logoFileName?: string | null;
    hasLogo?: boolean;
  } | null>(null);
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [renderedSize, setRenderedSize] = useState<{
    w: number;
    h: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [draftRect, setDraftRect] = useState<{
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
  } | null>(null);
  const draggingRef = useRef<{ startX: number; startY: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pageRendering, setPageRendering] = useState(false);

  // Load meta + fields
  async function loadMeta() {
    try {
      const r = await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}`,
      );
      if (!r.ok) {
        setMeta(null);
        setFields([]);
        return;
      }
      const j = await r.json();
      if (!j) {
        setMeta(null);
        setFields([]);
        return;
      }
      setMeta({
        fileName: j.fileName,
        fileType: j.fileType,
        updatedAt: j.updatedAt,
        logoFileName: j.logoFileName ?? null,
        hasLogo: !!j.hasLogo,
      });
      setFields(Array.isArray(j.fields) ? j.fields : []);
    } catch {
      setMeta(null);
      setFields([]);
    }
  }
  useEffect(() => {
    loadMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Load PDF document when meta changes
  useEffect(() => {
    let cancelled = false;
    async function loadPdf() {
      if (!meta) {
        setPdfDoc(null);
        return;
      }
      setPdfLoading(true);
      try {
        const url = `${API_BASE}drawing-template/${encodeURIComponent(
          userId,
        )}/file?t=${meta.updatedAt}`;
        const task = pdfjsLib.getDocument({ url });
        const doc = await task.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNum(1);
      } catch (e) {
        setErr(`Failed to load PDF: ${String(e)}`);
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    }
    loadPdf();
    return () => {
      cancelled = true;
    };
  }, [meta, userId]);

  // Render current page
  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!pdfDoc || !canvasRef.current) return;
      setPageRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNum);
        const targetWidth = 1200 * zoom;
        const viewport0 = page.getViewport({ scale: 1 });
        const scale = targetWidth / viewport0.width;
        const viewport = page.getViewport({ scale });
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        if (cancelled) return;
        setRenderedSize({ w: viewport.width, h: viewport.height });
      } catch (e) {
        if (!cancelled) setErr(`Render error: ${String(e)}`);
      } finally {
        if (!cancelled) setPageRendering(false);
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, zoom, editing]);

  async function onUploadLogo(file: File) {
    setErr(null);
    if (!/^image\//i.test(file.type)) {
      setErr("Logo must be an image (PNG/JPG).");
      return;
    }
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(
          null,
          Array.from(bytes.subarray(i, i + chunk)),
        );
      }
      const base64 = btoa(binary);
      const r = await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}/logo`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type,
            fileData: base64,
          }),
        },
      );
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setErr(j.error || "Logo upload failed");
      } else {
        await loadMeta();
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteLogo() {
    if (!confirm("Remove the GFE logo?")) return;
    setBusy(true);
    try {
      await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}/logo`,
        { method: "DELETE" },
      );
      await loadMeta();
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(file: File) {
    setErr(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      setErr("Only PDF files are allowed.");
      return;
    }
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(
          null,
          Array.from(bytes.subarray(i, i + chunk)),
        );
      }
      const base64 = btoa(binary);
      const r = await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type || "application/pdf",
            fileData: base64,
          }),
        },
      );
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setErr(j.error || "Upload failed");
      } else {
        await loadMeta();
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onRotate() {
    if (
      !confirm(
        "Rotate the template PDF 90°? This will clear all existing field rectangles so you can place them again on the new orientation.",
      )
    )
      return;
    setBusy(true);
    try {
      const r = await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}/rotate?turns=1`,
        { method: "POST" },
      );
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setErr(j.error || "Rotate failed");
      } else {
        await loadMeta();
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!confirm("Delete the current drawing template PDF and all fields?"))
      return;
    setBusy(true);
    try {
      await fetch(`${API_BASE}drawing-template/${encodeURIComponent(userId)}`, {
        method: "DELETE",
      });
      await loadMeta();
    } finally {
      setBusy(false);
    }
  }

  async function saveFields(next: TemplateField[]) {
    setFields(next);
    setBusy(true);
    try {
      const r = await fetch(
        `${API_BASE}drawing-template/${encodeURIComponent(userId)}/fields`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fields: next }),
        },
      );
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setErr(j.error || "Save failed");
      } else {
        setSavedAt(Date.now());
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  function onPageMouseDown(e: React.MouseEvent) {
    if (!overlayRef.current) return;
    const target = e.target as HTMLElement;
    if (target.dataset?.role === "field") return; // selecting an existing field
    const rect = overlayRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    draggingRef.current = { startX: x, startY: y };
    setDraftRect({ xPct: x, yPct: y, wPct: 0, hPct: 0 });
    setSelectedId(null);
  }
  function onPageMouseMove(e: React.MouseEvent) {
    if (!draggingRef.current || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const sx = draggingRef.current.startX;
    const sy = draggingRef.current.startY;
    setDraftRect({
      xPct: Math.min(sx, x),
      yPct: Math.min(sy, y),
      wPct: Math.abs(x - sx),
      hPct: Math.abs(y - sy),
    });
  }
  function onPageMouseUp() {
    if (!draftRect || !draggingRef.current) {
      draggingRef.current = null;
      return;
    }
    draggingRef.current = null;
    if (draftRect.wPct < 0.5 || draftRect.hPct < 0.3) {
      setDraftRect(null);
      return;
    }
    const id = `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newField: TemplateField = {
      id,
      key: "drawing_title",
      page: pageNum,
      xPct: draftRect.xPct,
      yPct: draftRect.yPct,
      wPct: draftRect.wPct,
      hPct: draftRect.hPct,
      fontSize: 9,
      align: "left",
    };
    const next = [...fields, newField];
    saveFields(next);
    setSelectedId(id);
    setDraftRect(null);
  }

  function updateField(id: string, patch: Partial<TemplateField>) {
    const next = fields.map((f) => (f.id === id ? { ...f, ...patch } : f));
    saveFields(next);
  }
  function deleteField(id: string) {
    const next = fields.filter((f) => f.id !== id);
    saveFields(next);
    if (selectedId === id) setSelectedId(null);
  }

  const fileUrl = `${API_BASE}drawing-template/${encodeURIComponent(
    userId,
  )}/file?t=${meta?.updatedAt ?? ""}`;

  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedId) ?? null,
    [fields, selectedId],
  );

  const fieldsOnThisPage = fields.filter((f) => f.page === pageNum);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">Drawing Template</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Upload a PDF template, then drag rectangles on the page to mark
          where each field should be auto-filled. Visible to Principal
          Designer only.
        </p>
      </div>

      {err && (
        <div className="text-xs text-red-600 border border-red-200 bg-red-50 rounded px-3 py-2 flex items-center justify-between">
          <span>{err}</span>
          <button
            type="button"
            onClick={() => setErr(null)}
            className="text-red-700 underline"
          >
            dismiss
          </button>
        </div>
      )}

      <div className="border border-border rounded-md p-4 space-y-3">
        {meta ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">
                {meta.fileName}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Last updated: {new Date(meta.updatedAt).toLocaleString()}
                {savedAt && (
                  <span className="ml-2 text-green-700">
                    Fields saved {new Date(savedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background hover:opacity-90"
              >
                Edit Template
              </button>
              <a
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
              >
                Open Original
              </a>
              <button
                type="button"
                onClick={onRotate}
                disabled={busy}
                className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted disabled:opacity-50"
                title="Rotate the template 90° (e.g. portrait → landscape). Will reset placed fields."
              >
                Rotate 90°
              </button>
              <label className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted cursor-pointer">
                Replace PDF
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUpload(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onClick={onDelete}
                disabled={busy}
                className="text-xs px-3 py-1.5 rounded-md border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="text-xs text-muted-foreground mb-2">
              No template uploaded yet.
            </div>
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUpload(f);
                e.target.value = "";
              }}
              className="text-xs"
            />
          </div>
        )}
      </div>

      {meta && (
        <div className="border border-border rounded-md p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-16 h-16 border border-border rounded bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
              {meta.hasLogo ? (
                <img
                  src={`${API_BASE}drawing-template/${encodeURIComponent(
                    userId,
                  )}/logo?t=${meta.updatedAt}`}
                  alt="GFE Logo"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <span className="text-[10px] text-muted-foreground">
                  No logo
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium">GFE Logo</div>
              <div className="text-[11px] text-muted-foreground truncate">
                {meta.hasLogo
                  ? meta.logoFileName
                  : "Upload a PNG/JPG. Place a 'GFE Logo' field on the template to stamp it."}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted cursor-pointer">
              {meta.hasLogo ? "Replace Logo" : "Upload Logo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadLogo(f);
                  e.target.value = "";
                }}
              />
            </label>
            {meta.hasLogo && (
              <button
                type="button"
                onClick={onDeleteLogo}
                disabled={busy}
                className="text-xs px-3 py-1.5 rounded-md border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}

      {meta && editing && (
        <div className="fixed inset-0 z-50 bg-background flex flex-col">
          <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-background shrink-0">
            <div className="text-sm font-semibold flex items-center gap-3">
              <span>Edit Drawing Template — {meta.fileName}</span>
              {(pdfLoading || pageRendering) && (
                <span className="text-[11px] font-normal text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                  {pdfLoading ? "Loading PDF…" : "Rendering page…"}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
            >
              Close
            </button>
          </div>
          {!pdfDoc ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              {pdfLoading
                ? "Loading PDF, please wait…"
                : err
                  ? `Could not load PDF: ${err}`
                  : "Preparing PDF…"}
            </div>
          ) : (
          <div className="flex-1 min-h-0 grid grid-cols-[1fr_280px] gap-4 p-4 overflow-hidden">
          <div className="border border-border rounded-md overflow-hidden bg-muted/30 flex flex-col min-h-0">
            <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-background">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40"
                  disabled={pageNum <= 1}
                  onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                >
                  ‹ Prev
                </button>
                <span className="text-xs">
                  Page {pageNum} / {numPages}
                </span>
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border disabled:opacity-40"
                  disabled={pageNum >= numPages}
                  onClick={() =>
                    setPageNum((p) => Math.min(numPages, p + 1))
                  }
                >
                  Next ›
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border"
                  onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
                  title="Zoom out"
                >
                  −
                </button>
                <span className="text-xs w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border"
                  onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
                  title="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border"
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                >
                  Reset
                </button>
                <span className="text-[11px] text-muted-foreground ml-2">
                  Drag on the page to add a field.
                </span>
              </div>
            </div>
            <div className="overflow-auto p-3" style={{ maxHeight: "75vh" }}>
              <div
                className="relative inline-block select-none"
                style={{
                  width: renderedSize?.w ?? "auto",
                  height: renderedSize?.h ?? "auto",
                }}
              >
                <canvas
                  ref={canvasRef}
                  className="block shadow-sm"
                  style={{ display: "block" }}
                />
                <div
                  ref={overlayRef}
                  className="absolute inset-0 cursor-crosshair"
                  onMouseDown={onPageMouseDown}
                  onMouseMove={onPageMouseMove}
                  onMouseUp={onPageMouseUp}
                  onMouseLeave={onPageMouseUp}
                >
                  {fieldsOnThisPage.map((f) => {
                    const c = fieldColor(f.key);
                    const isSel = f.id === selectedId;
                    const t = FIELD_TYPES.find((x) => x.key === f.key);
                    return (
                      <div
                        key={f.id}
                        data-role="field"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(f.id);
                        }}
                        className="absolute"
                        style={{
                          left: `${f.xPct}%`,
                          top: `${f.yPct}%`,
                          width: `${f.wPct}%`,
                          height: `${f.hPct}%`,
                          border: `2px solid ${c}`,
                          background: `${c}20`,
                          boxShadow: isSel
                            ? `0 0 0 2px ${c}66`
                            : undefined,
                        }}
                        title={t?.label ?? f.key}
                      >
                        <div
                          className="absolute -top-5 left-0 text-[10px] px-1 rounded text-white whitespace-nowrap"
                          style={{ background: c }}
                        >
                          {t?.label ?? f.key}
                        </div>
                      </div>
                    );
                  })}
                  {draftRect && (
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        left: `${draftRect.xPct}%`,
                        top: `${draftRect.yPct}%`,
                        width: `${draftRect.wPct}%`,
                        height: `${draftRect.hPct}%`,
                        border: "2px dashed #2563eb",
                        background: "#2563eb20",
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="border border-border rounded-md p-3 space-y-3 text-xs">
            <div>
              <div className="font-semibold mb-2">Selected field</div>
              {!selectedField ? (
                <div className="text-muted-foreground">
                  Click a rectangle on the page or drag a new one.
                </div>
              ) : (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] mb-1">
                      Field type
                    </label>
                    <select
                      className="w-full border border-border rounded px-2 py-1"
                      value={selectedField.key}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          key: e.target.value,
                        })
                      }
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedField.key === "custom_text" && (
                    <div>
                      <label className="block text-[11px] mb-1">
                        Custom text
                      </label>
                      <input
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.customText ?? ""}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            customText: e.target.value,
                          })
                        }
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] mb-1">
                        Font size
                      </label>
                      <input
                        type="number"
                        min={4}
                        max={72}
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.fontSize}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            fontSize: Number(e.target.value) || 9,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1">Align</label>
                      <select
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.align}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            align: e.target.value as TemplateField["align"],
                          })
                        }
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] mb-1">
                      Rotation (degrees)
                    </label>
                    <select
                      className="w-full border border-border rounded px-2 py-1"
                      value={String(selectedField.rotation ?? 0)}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          rotation: Number(e.target.value) as 0 | 90 | 180 | 270,
                        })
                      }
                    >
                      <option value="0">0° (horizontal)</option>
                      <option value="90">90° (read top→bottom)</option>
                      <option value="270">270° (read bottom→top)</option>
                      <option value="180">180° (upside down)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] mb-1">X %</label>
                      <input
                        type="number"
                        step={0.1}
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.xPct.toFixed(2)}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            xPct: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1">Y %</label>
                      <input
                        type="number"
                        step={0.1}
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.yPct.toFixed(2)}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            yPct: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1">W %</label>
                      <input
                        type="number"
                        step={0.1}
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.wPct.toFixed(2)}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            wPct: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1">H %</label>
                      <input
                        type="number"
                        step={0.1}
                        className="w-full border border-border rounded px-2 py-1"
                        value={selectedField.hPct.toFixed(2)}
                        onChange={(e) =>
                          updateField(selectedField.id, {
                            hPct: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteField(selectedField.id)}
                    className="w-full text-xs px-2 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                  >
                    Delete field
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-border pt-2">
              <div className="font-semibold mb-2">
                All fields ({fields.length})
              </div>
              <div className="space-y-1 max-h-60 overflow-auto">
                {fields.length === 0 && (
                  <div className="text-muted-foreground">No fields yet.</div>
                )}
                {fields.map((f) => {
                  const t = FIELD_TYPES.find((x) => x.key === f.key);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setPageNum(f.page);
                        setSelectedId(f.id);
                      }}
                      className={`w-full text-left px-2 py-1 rounded border ${
                        selectedId === f.id
                          ? "border-foreground bg-muted"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block w-2 h-2 rounded-sm"
                          style={{ background: fieldColor(f.key) }}
                        />
                        <span className="truncate">
                          {t?.label ?? f.key}
                        </span>
                        <span className="ml-auto text-[10px] text-muted-foreground">
                          p{f.page}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          </div>
          )}
        </div>
      )}
    </div>
  );
}
