import React, { useEffect, useRef, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type CellInfo = {
  value?: string;
  colSpan?: number;
  bold?: boolean;
  align?: "left" | "center" | "right";
  fontSize?: number;
  signatureLine?: boolean;
};

const COL_WIDTHS_CH = [8.73, 45, 37.18, 16.73, 20, 25.55, 31.09, 16.55];
const PX_PER_CH = 7;
const COL_WIDTHS_PX = COL_WIDTHS_CH.map((w) => Math.round(w * PX_PER_CH));
const TABLE_WIDTH_PX = COL_WIDTHS_PX.reduce((a, b) => a + b, 0);

const ROW_HEIGHTS_PT: Record<number, number> = { 1: 24.75, 19: 33, 28: 39 };
const PX_PER_PT = 1.33;
const heightPx = (r: number) =>
  Math.round((ROW_HEIGHTS_PT[r] ?? 19.5) * PX_PER_PT);

const COLS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

const SHEET: Record<number, Record<string, CellInfo>> = {
  1: {
    A: {
      value: "Payment Certificate",
      colSpan: 8,
      bold: true,
      align: "center",
      fontSize: 16,
    },
  },
  2: { A: { value: "Name of the Contractor" }, C: { value: "Take it from the selection" } },
  3: { A: { value: "Name of the Project" }, C: { value: "Take it from the selection" } },
  4: { A: { value: "Work" }, C: { value: "Take it from the selection" } },
  5: { A: { value: "Entity" }, C: { value: "Take it from the selection" } },
  6: { A: { value: "Wo reference No " } },
  7: { A: { value: "Wo Amendment Number" }, C: { colSpan: 4 } },
  8: { A: { value: "Contract Commencement Date" } },
  9: { A: { value: "Contract Agreement  Date" } },
  10: { A: { value: "Contract Scheduled Completion Date" } },
  11: { A: { value: "Extension  of Time Granted" } },
  12: { A: { value: "Revised Completion Date" } },
  13: { A: { value: "Actual Contract Completion Date" } },
  14: { A: { value: "Contract Package" } },
  15: { A: { value: "Contract Value" }, C: { colSpan: 2 } },
  16: { A: { value: "Approved Variations" }, C: { colSpan: 2 } },
  17: { A: { value: "Revised Contract Value" }, C: { colSpan: 2 } },
  18: { A: { value: "Percentage Of Value of Work Complete" } },
  19: { D: { colSpan: 2 } },
  20: { D: { colSpan: 2 } },
  21: { D: { colSpan: 2 } },
  22: { D: { colSpan: 2 } },
  24: { A: { value: "Contractor Bill reference Number" } },
  25: { A: { value: "Payment Certificate Number" }, C: { value: "Take it from the selection" } },
  26: { A: { value: "Date of Claim" }, C: { value: "Take it from the selection" } },
  27: { A: { value: "Date of Payment Certificate " } },
  58: { A: { colSpan: 8 } },
  60: { A: { value: "Note:", bold: true } },
  61: {
    A: {
      value:
        "Payments are Authorized subject to deductions of taxes as per statutory norms by Accounts Department",
      colSpan: 8,
    },
  },
  62: {
    A: { value: "Net Payment to be made after TDS & WCT", colSpan: 8 },
  },
  69: {
    B: { value: "Contractor", align: "center", signatureLine: true },
    F: { value: "Certified by project manager", align: "center", signatureLine: true },
  },
  75: {
    B: { value: "Certified By QS", align: "center", signatureLine: true },
    F: { value: "Certified by Site Engineer", align: "center", signatureLine: true },
  },
};

const LAST_ROW = 76;

const DOUBLE_BOTTOM_ROWS = new Set<number>([1, 13, 18, 27]);
const DOUBLE_TOP_ROWS = new Set<number>([24, 60]);

type EditableCellProps = {
  initial: string;
  onCommit: (value: string) => void;
  align: React.CSSProperties["textAlign"];
  bold?: boolean;
};

function EditableCell({ initial, onCommit, align, bold }: EditableCellProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.textContent !== initial) {
      ref.current.textContent = initial;
    }
  }, [initial]);
  return (
    <div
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
        minHeight: "1em",
        textAlign: align,
        fontWeight: bold ? 700 : undefined,
        cursor: "text",
      }}
    />
  );
}

export function PaymentCertFormat() {
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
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
              const fc = (cfg as Record<string, unknown>).formatCells;
              if (fc && typeof fc === "object") {
                setOverrides(fc as Record<string, string>);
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
      const cfg = { ...baseCfgRef.current, formatCells: next };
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
            () =>
              setSaveState((s) => (s === "saved" ? "idle" : s)),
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

  const rows: number[] = [];
  for (let r = 1; r <= LAST_ROW; r++) rows.push(r);

  const A4_WIDTH_MM = 210;
  const A4_HEIGHT_MM = 297;
  const PAGE_PADDING_MM = 10;
  const MM_TO_PX = 96 / 25.4;
  const innerWidthPx = (A4_WIDTH_MM - 2 * PAGE_PADDING_MM) * MM_TO_PX;
  const scale = innerWidthPx / TABLE_WIDTH_PX;

  return (
    <div className="w-full bg-muted/20 p-6">
      <div
        className="mb-2 flex items-center justify-end text-[11px] text-muted-foreground"
        style={{ width: `${A4_WIDTH_MM}mm`, margin: "0 auto" }}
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
          width: `${A4_WIDTH_MM}mm`,
          minHeight: `${A4_HEIGHT_MM}mm`,
          margin: "0 auto",
          background: "white",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
          padding: `${PAGE_PADDING_MM}mm`,
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        <div style={{ zoom: scale }}>
        <table
          className="border-collapse bg-white text-[12px] text-foreground"
          style={{
            tableLayout: "fixed",
            width: TABLE_WIDTH_PX,
            fontFamily: "Calibri, Arial, sans-serif",
            border: "3px double #111",
          }}
        >
          <colgroup>
            {COL_WIDTHS_PX.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            {rows.map((r) => {
              const rowDef = SHEET[r] ?? {};
              const skip = new Set<number>();
              const cellsJSX: React.ReactNode[] = [];
              for (let ci = 0; ci < COLS.length; ci++) {
                if (skip.has(ci)) continue;
                const colLetter = COLS[ci];
                const cell = rowDef[colLetter] ?? {};
                let span = cell.colSpan ?? 1;
                if (
                  ci === 0 &&
                  span === 1 &&
                  cell.value &&
                  !rowDef.B
                ) {
                  span = 2;
                }
                for (let s = 1; s < span; s++) skip.add(ci + s);
                const key = `R${r}_${colLetter}`;
                const initial = overrides[key] ?? cell.value ?? "";
                const style: React.CSSProperties = {
                  height: heightPx(r),
                  padding: "2px 6px",
                  verticalAlign: "middle",
                  whiteSpace: "normal",
                  fontSize: cell.fontSize,
                  borderTop: cell.signatureLine
                    ? "1px solid #111"
                    : DOUBLE_TOP_ROWS.has(r)
                      ? "3px double #111"
                      : undefined,
                  borderBottom: DOUBLE_BOTTOM_ROWS.has(r)
                    ? "3px double #111"
                    : undefined,
                };
                cellsJSX.push(
                  <td key={ci} colSpan={span} style={style}>
                    <EditableCell
                      initial={initial}
                      onCommit={(v) => setCell(key, v)}
                      align={cell.align ?? "left"}
                      bold={cell.bold}
                    />
                  </td>,
                );
              }
              return <tr key={r}>{cellsJSX}</tr>;
            })}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
