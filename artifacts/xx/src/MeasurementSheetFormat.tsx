import React, { useEffect, useRef, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type EditableCellProps = {
  initial: string;
  onCommit: (value: string) => void;
  bold?: boolean;
  fontSize?: string;
  block?: boolean;
  minWidth?: string | number;
};

function EditableCell({
  initial,
  onCommit,
  bold,
  fontSize,
  block,
  minWidth,
}: EditableCellProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.textContent !== initial) {
      ref.current.textContent = initial;
    }
  }, [initial]);
  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={(e) => {
        const v = (e.currentTarget.textContent ?? "").replace(/\s+$/g, "");
        if (v !== initial) onCommit(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
      }}
      style={{
        outline: "none",
        display: block ? "block" : "inline-block",
        minWidth: minWidth ?? "1ch",
        minHeight: "1em",
        fontWeight: bold ? 700 : undefined,
        fontSize,
        cursor: "text",
      }}
    />
  );
}

export function MeasurementSheetFormat() {
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const baseCfgRef = useRef<Record<string, unknown>>({});
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}payment-cert-template`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.config) {
          try {
            const cfg =
              typeof data.config === "string"
                ? JSON.parse(data.config)
                : data.config;
            if (cfg && typeof cfg === "object") {
              baseCfgRef.current = cfg;
              const m = (cfg as Record<string, unknown>).measurementCells;
              if (m && typeof m === "object") {
                setOverrides(m as Record<string, string>);
              }
            }
          } catch {
            /* ignore */
          }
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scheduleSave = (next: Record<string, string>) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState("saving");
    saveTimerRef.current = setTimeout(async () => {
      const cfg = { ...baseCfgRef.current, measurementCells: next };
      baseCfgRef.current = cfg;
      try {
        const res = await fetch(`${API_BASE}payment-cert-template`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ config: JSON.stringify(cfg) }),
        });
        setSaveState(res.ok ? "saved" : "error");
        if (res.ok) {
          setTimeout(
            () => setSaveState((s) => (s === "saved" ? "idle" : s)),
            1200,
          );
        }
      } catch {
        setSaveState("error");
      }
    }, 600);
  };

  const setCell = (key: string, value: string) => {
    setOverrides((prev) => {
      if (prev[key] === value) return prev;
      const next = { ...prev, [key]: value };
      scheduleSave(next);
      return next;
    });
  };

  const cell = (key: string, def = "") => overrides[key] ?? def;
  const E = (
    key: string,
    def = "",
    extra: Omit<EditableCellProps, "initial" | "onCommit"> = {},
  ) => (
    <EditableCell
      initial={cell(key, def)}
      onCommit={(v) => setCell(key, v)}
      {...extra}
    />
  );

  return (
    <div className="w-full bg-muted/20 p-6">
      <div
        className="mb-2 flex items-center justify-end text-[11px] text-muted-foreground"
        style={{ width: "297mm", margin: "0 auto" }}
      >
        <span>
          {!loaded
            ? "Loading…"
            : saveState === "saving"
              ? "Saving…"
              : saveState === "saved"
                ? "Saved"
                : saveState === "error"
                  ? "Save failed"
                  : "Click any text to edit"}
        </span>
      </div>
      <div
        style={{
          width: "297mm",
          minHeight: "210mm",
          margin: "0 auto",
          background: "white",
          padding: "10mm 12mm",
          boxSizing: "border-box",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
          border: "1px solid #000",
          fontFamily: "'Times New Roman', Times, serif",
          color: "#111",
          fontSize: "11pt",
          lineHeight: 1.3,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "13pt" }}>
          {E("title", "Measurement sheet", {
            bold: true,
            fontSize: "13pt",
            block: true,
          })}
        </div>
        <div style={{ marginTop: "4pt" }}>
          {E("projectCodeLabel", "Project Code-")}
          {E("projectCodeValue", "", { minWidth: "20ch" })}
        </div>
      </div>
    </div>
  );
}
