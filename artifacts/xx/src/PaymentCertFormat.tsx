import React, { useEffect, useRef, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type EditableCellProps = {
  initial: string;
  onCommit: (value: string) => void;
  align?: React.CSSProperties["textAlign"];
  bold?: boolean;
  color?: string;
  fontSize?: string;
  fontStyle?: React.CSSProperties["fontStyle"];
  underline?: boolean;
  block?: boolean;
  minWidth?: string | number;
  multiline?: boolean;
};

function EditableCell({
  initial,
  onCommit,
  align,
  bold,
  color,
  fontSize,
  fontStyle,
  underline,
  block,
  minWidth,
  multiline,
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
        if (!multiline && e.key === "Enter") {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
      }}
      style={{
        outline: "none",
        display: block ? "block" : "inline-block",
        minWidth: minWidth ?? "1ch",
        minHeight: "1em",
        textAlign: align,
        fontWeight: bold ? 700 : undefined,
        fontStyle,
        color,
        fontSize,
        textDecoration: underline ? "underline" : undefined,
        cursor: "text",
        whiteSpace: multiline ? "pre-wrap" : "normal",
      }}
    />
  );
}

export function PaymentCertFormat() {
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
              const pc = (cfg as Record<string, unknown>).pcCells;
              if (pc && typeof pc === "object") {
                setOverrides(pc as Record<string, string>);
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
      const cfg = { ...baseCfgRef.current, pcCells: next };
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

  const border = "1px solid #000";
  const tdLabel: React.CSSProperties = {
    border,
    padding: "3pt 6pt",
    verticalAlign: "middle",
    fontSize: "10.5pt",
  };
  const tdValue: React.CSSProperties = {
    border,
    padding: "3pt 6pt",
    verticalAlign: "middle",
    fontSize: "10.5pt",
  };

  const sec1 = [
    ["s1_contractor", "Name of the Contractor"],
    ["s1_project", "Name of the Project"],
    ["s1_work", "Work"],
    ["s1_entity", "Entity"],
    ["s1_woref", "Wo reference No"],
    ["s1_woamend", "Wo Amendment Number"],
    ["s1_commence", "Contract Commencement Date"],
    ["s1_agreement", "Contract Agreement  Date"],
    ["s1_scheduled", "Contract Scheduled Completion Date"],
    ["s1_extension", "Extension  of Time Granted"],
    ["s1_revised", "Revised Completion Date"],
    ["s1_actual", "Actual Contract Completion Date"],
  ];

  const sec2 = [
    ["s2_package", "Contract Package"],
    ["s2_value", "Contract Value"],
    ["s2_variations", "Approved Variations"],
    ["s2_revised", "Revised Contract Value"],
    ["s2_pct", "Percentage Of Value of Work Complete"],
  ];

  const sec4 = [
    ["s4_pcnum", "Payment Certificate Number"],
    ["s4_dateClaim", "Date of Claim"],
    ["s4_datePC", "Date of Payment Certificate "],
  ];

  return (
    <div className="w-full bg-muted/20 p-6">
      <div
        className="mb-2 flex items-center justify-end text-[11px] text-muted-foreground"
        style={{ width: "210mm", margin: "0 auto" }}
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
          width: "210mm",
          minHeight: "297mm",
          margin: "0 auto",
          background: "white",
          padding: "10mm 12mm",
          boxSizing: "border-box",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
          fontFamily: "'Times New Roman', Times, serif",
          color: "#111",
          fontSize: "10.5pt",
          lineHeight: 1.3,
        }}
      >
        {/* Title */}
        <div
          style={{
            textAlign: "center",
            fontWeight: 700,
            fontSize: "13pt",
            textDecoration: "underline",
            paddingBottom: "4pt",
          }}
        >
          {E("title", "Payment Certificate", {
            align: "center",
            bold: true,
            fontSize: "13pt",
            underline: true,
          })}
        </div>

        {/* Outer form box */}
        <div style={{ border: "1px solid #000" }}>
          {/* Section 1: Contractor / Project info */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              tableLayout: "fixed",
            }}
          >
            <colgroup>
              <col style={{ width: "40%" }} />
              <col style={{ width: "60%" }} />
            </colgroup>
            <tbody>
              {sec1.map(([k, label], i) => (
                <tr key={k}>
                  <td
                    style={{
                      ...tdLabel,
                      borderLeft: "none",
                      borderRight: border,
                      borderTop: i === 0 ? "none" : border,
                      borderBottom: "none",
                    }}
                  >
                    {E(`${k}_l`, label)}
                  </td>
                  <td
                    style={{
                      ...tdValue,
                      borderRight: "none",
                      borderTop: i === 0 ? "none" : "none",
                      borderBottom: "none",
                    }}
                  >
                    {E(`${k}_v`)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Section 2: Contract Value etc */}
          <div style={{ borderTop: "3px double #000" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed",
              }}
            >
              <colgroup>
                <col style={{ width: "40%" }} />
                <col style={{ width: "60%" }} />
              </colgroup>
              <tbody>
                {sec2.map(([k, label], i) => (
                  <tr key={k}>
                    <td
                      style={{
                        ...tdLabel,
                        borderLeft: "none",
                        borderRight: border,
                        borderTop: i === 0 ? "none" : border,
                        borderBottom: "none",
                      }}
                    >
                      {E(`${k}_l`, label)}
                    </td>
                    <td
                      style={{
                        ...tdValue,
                        borderRight: "none",
                        borderTop: i === 0 ? "none" : "none",
                        borderBottom: "none",
                      }}
                    >
                      {E(`${k}_v`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Section 3: blank workspace */}
          <div
            style={{ borderTop: "3px double #000", height: "70pt" }}
            aria-label="blank-section-3"
          />

          {/* Section 4: Bill reference + PC number block */}
          <div style={{ borderTop: "3px double #000" }}>
            <div
              style={{
                padding: "3pt 6pt",
                borderBottom: border,
              }}
            >
              {E("s4_billref", "Contractor Bill reference Number")}
            </div>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed",
              }}
            >
              <colgroup>
                <col style={{ width: "40%" }} />
                <col style={{ width: "30%" }} />
                <col style={{ width: "30%" }} />
              </colgroup>
              <tbody>
                {sec4.map(([k, label], i) => (
                  <tr key={k}>
                    <td
                      style={{
                        ...tdLabel,
                        borderLeft: "none",
                        borderRight: border,
                        borderTop: i === 0 ? "none" : border,
                        borderBottom: "none",
                      }}
                    >
                      {E(`${k}_l`, label)}
                    </td>
                    <td
                      style={{
                        ...tdValue,
                        borderRight: border,
                        borderTop: i === 0 ? "none" : "none",
                        borderBottom: "none",
                      }}
                    >
                      {E(`${k}_v`)}
                    </td>
                    <td
                      style={{
                        ...tdValue,
                        borderRight: "none",
                        borderTop: i === 0 ? "none" : "none",
                        borderBottom: "none",
                      }}
                    >
                      {E(`${k}_v2`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Section 5: blank workspace */}
          <div
            style={{ borderTop: "3px double #000", height: "180pt" }}
            aria-label="blank-section-5"
          />

          {/* Section 6: Note */}
          <div style={{ borderTop: "3px double #000", padding: "5pt 6pt" }}>
            <div>
              {E("note_label", "Note:", { bold: true, underline: true })}
            </div>
            <div>
              {E(
                "note_line1",
                "Payments are Authorized subject to deductions of taxes as per statutory norms by Accounts Department",
                { multiline: true, block: true },
              )}
            </div>
            <div>
              {E("note_line2", "Net Payment to be made after TDS & WCT", {
                multiline: true,
                block: true,
              })}
            </div>
          </div>

          {/* Section 7: signatures (2x2) */}
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              tableLayout: "fixed",
              borderTop: "3px double #000",
            }}
          >
            <colgroup>
              <col style={{ width: "50%" }} />
              <col style={{ width: "50%" }} />
            </colgroup>
            <tbody>
              <tr>
                <td
                  style={{
                    height: "70pt",
                    verticalAlign: "bottom",
                    textAlign: "center",
                    padding: "4pt 8pt",
                    borderRight: border,
                  }}
                >
                  <div
                    style={{
                      borderTop: "1px solid #000",
                      paddingTop: "4pt",
                    }}
                  >
                    {E("sig_contractor", "Contractor", { align: "center" })}
                  </div>
                </td>
                <td
                  style={{
                    height: "70pt",
                    verticalAlign: "bottom",
                    textAlign: "center",
                    padding: "4pt 8pt",
                  }}
                >
                  <div
                    style={{
                      borderTop: "1px solid #000",
                      paddingTop: "4pt",
                    }}
                  >
                    {E("sig_pm", "Certified by project manager", {
                      align: "center",
                    })}
                  </div>
                </td>
              </tr>
              <tr>
                <td
                  style={{
                    height: "70pt",
                    verticalAlign: "bottom",
                    textAlign: "center",
                    padding: "4pt 8pt",
                    borderRight: border,
                  }}
                >
                  <div
                    style={{
                      borderTop: "1px solid #000",
                      paddingTop: "4pt",
                    }}
                  >
                    {E("sig_qs", "Certified By QS", { align: "center" })}
                  </div>
                </td>
                <td
                  style={{
                    height: "70pt",
                    verticalAlign: "bottom",
                    textAlign: "center",
                    padding: "4pt 8pt",
                  }}
                >
                  <div
                    style={{
                      borderTop: "1px solid #000",
                      paddingTop: "4pt",
                    }}
                  >
                    {E("sig_site", "Certified by Site Engineer", {
                      align: "center",
                    })}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
