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
  letterSpacing?: string;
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
  letterSpacing,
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
        letterSpacing,
      }}
    />
  );
}

export function WorkOrderFormat() {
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
              const wo = (cfg as Record<string, unknown>).workOrderCells;
              if (wo && typeof wo === "object") {
                setOverrides(wo as Record<string, string>);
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
      const cfg = { ...baseCfgRef.current, workOrderCells: next };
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
  const tdBase: React.CSSProperties = {
    border,
    padding: "3pt 6pt",
    verticalAlign: "middle",
    fontSize: "10.5pt",
  };

  const page: React.CSSProperties = {
    width: "210mm",
    minHeight: "297mm",
    margin: "0 auto",
    background: "white",
    padding: "14mm 16mm",
    boxSizing: "border-box",
    boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
    fontFamily: "'Times New Roman', Times, serif",
    color: "#111",
    fontSize: "10.5pt",
    lineHeight: 1.35,
  };

  const para: React.CSSProperties = { marginTop: "4pt" };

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

      {/* PAGE 1 (FRONT) */}
      <div style={page}>
        {/* Header */}
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "18pt", fontWeight: 700, fontStyle: "italic" }}>
            {E("h_title", "SHANTI KUNJ INFRASTRUCTURE", {
              align: "center",
              bold: true,
              fontStyle: "italic",
              fontSize: "18pt",
            })}
          </div>
          <div
            style={{
              fontSize: "13pt",
              fontWeight: 700,
              borderTop: "1px solid #000",
              borderBottom: "1px solid #000",
              padding: "3pt 0",
              marginTop: "2pt",
            }}
          >
            {E("h_sub", "WORK ORDER FOR INTERIOR WOOD WORK", {
              align: "center",
              bold: true,
              fontSize: "13pt",
            })}
          </div>
        </div>

        {/* WO No / Date */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: "8pt",
          }}
        >
          <div>
            {E("wo_no", "WO No - PH2/IH/55/Carpentry", { minWidth: "30ch" })}
          </div>
          <div>{E("wo_date", "29-04-2026", { minWidth: "12ch" })}</div>
        </div>

        {/* To block */}
        <div style={{ marginTop: "8pt" }}>
          <div>{E("to_label", "To,")}</div>
          <div style={{ fontWeight: 700 }}>
            {E("to_name", "KAMLESH KUMAR,", { bold: true })}
          </div>
          <div>
            {E(
              "to_addr",
              "Allapur Road Borabanda, Hyd, Telanagana- 500018.",
            )}
          </div>
          <div>{E("to_pan", "PAN Number: - BBNPK3555R,")}</div>
          <div>{E("to_mob", "Mobile No:- 9701240588.")}</div>
        </div>

        {/* Sub */}
        <div style={{ marginTop: "8pt" }}>
          {E("sub_label", "Sub: ")}
          {E("sub_value", "Work order for INTERIOR WORK for IH PH2 Plot 55")}
        </div>

        {/* Body intro */}
        <div style={para}>
          {E(
            "intro",
            "We are happy to release this work order for the INTERIOR WORK for IH PH2 PLOT 55 as per the specifications, Rates and terms mentioned below.",
            { multiline: true, block: true },
          )}
        </div>

        {/* Nature of Work */}
        <div style={{ marginTop: "8pt", fontWeight: 700 }}>
          {E("now_label", "Nature of Work: ", { bold: true })}
          {E("now_value", "INTERIOR WOOD WORK (ONLY LABOUR)", { bold: true })}
        </div>

        {/* Items table */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            border,
            marginTop: "5pt",
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            <col style={{ width: "10%" }} />
            <col style={{ width: "55%" }} />
            <col style={{ width: "15%" }} />
            <col style={{ width: "20%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td style={{ ...tdBase, textAlign: "center", fontWeight: 700 }}>
                {E("th_sl", "SL.No", { bold: true, align: "center" })}
              </td>
              <td style={{ ...tdBase, textAlign: "center", fontWeight: 700 }}>
                {E("th_desc", "Description", { bold: true, align: "center" })}
              </td>
              <td style={{ ...tdBase, textAlign: "center", fontWeight: 700 }}>
                {E("th_uom", "UOM", { bold: true, align: "center" })}
              </td>
              <td style={{ ...tdBase, textAlign: "center", fontWeight: 700 }}>
                {E("th_rate", "Rate", { bold: true, align: "center" })}
              </td>
            </tr>
            {[
              ["1", "BWP ply with Laminate carcas & MDF Shutter", "Sft", "375"],
              ["2", "BWP ply with Birch Ply carcas", "Sft", "375"],
              ["3", "BWp ply with Laminate carcas", "Sft", "275"],
            ].map(([sl, desc, uom, rate], i) => (
              <tr key={i}>
                <td style={{ ...tdBase, textAlign: "center" }}>
                  {E(`it${i}_sl`, sl, { align: "center" })}
                </td>
                <td style={{ ...tdBase, textAlign: "center" }}>
                  {E(`it${i}_desc`, desc, { align: "center" })}
                </td>
                <td style={{ ...tdBase, textAlign: "center" }}>
                  {E(`it${i}_uom`, uom, { align: "center" })}
                </td>
                <td style={{ ...tdBase, textAlign: "right" }}>
                  {E(`it${i}_rate`, rate, { align: "right" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Bills */}
        <div style={{ marginTop: "8pt", fontWeight: 700 }}>
          {E("bills_label", "Bills", { bold: true })}
        </div>
        <div style={{ paddingLeft: "20pt" }}>
          {E(
            "bills_text",
            "Advance Of 75,000 Will be given and Only one Bill will be made with 5% SD & Released 6 Months Later",
            { multiline: true, block: true },
          )}
        </div>

        {/* Scope intro */}
        <div style={{ marginTop: "10pt" }}>
          {E("scope_intro", "The scope of work includes the following:")}
        </div>

        {/* Scope items 1-6 */}
        <div style={{ marginTop: "6pt", paddingLeft: "16pt" }}>
          {[
            "1. Contractor should arrange the all the working tools with polishing machine and all other necessary tools.",
            "2. The labour rate accepted on actual measurement basis is provided in the above table. The agreed Rate also inclusive of all kind of Tax applicable like GST etc.",
            "3. All the rates agreed shall be firm and will hold good till the completion of the entire contract. No escalation in rates on whatsoever account will be payable to the contractor during the validity of the",
            "4. Rates of the extra items if any which might arise during the execution of the contract will be mutually decided.",
            "5. The quality of work should be as per the specification and to the standards",
            "6. The billing shall be in the name of M/s Shanti Kunj Infrastructure LLP.",
          ].map((t, i) => (
            <div key={i} style={{ marginBottom: "4pt" }}>
              {E(`scope${i + 1}`, t, { multiline: true, block: true })}
            </div>
          ))}
        </div>
      </div>

      {/* PAGE 2 (BACK) */}
      <div style={{ ...page, marginTop: "12mm" }}>
        {/* Scope items 7-16 */}
        <div style={{ paddingLeft: "16pt" }}>
          {[
            "7. The CONTRACTOR will ensure that a competent and authorized representative is always available at site during working hours and whenever any work is in progress. Any instruction given to him will be",
            "8. The payment will be made based on progress at the discretion of the Project Manager.",
            "9. Joint measurements at the constructed site will be done by the CONTRACTOR's engineer and Shanti Kunj engineer or the authorized representative. However the measurements according to the drawings",
            "10. The design can be changed by the architect at any stage of work progress with respect to the requirement or site conditions and the CONTRACTOR shall complete the work as per instructions",
            "11. The CONTRACTOR should bring to the notice of the Skill for any kind of discrepancies either in drawing or material before execution & without delay.",
            "12. The CONTRACTOR shall ensure compliance with all statutes in place including all labour law. The CONTRACTOR shall ensure that the labour shall not indulge in drinking / smoking/ quarrelling/ using",
            "13. The CONTRACTOR is completely responsible for the total safety of all workers working at site and also required safety measures should be taken care. He will have to take Insurance cover for all the",
            "14. CONTRACTOR shall clean the site from all the debris/building materials, related to his work as determined by the Skill representative, lying at site after completion of work at his own expenses and",
            "15. In case of any damage caused to the property of Skill or third party due to the negligence of the contractor or labour employed by him, the contractor shall indemnify the Skill for the damages.",
            "16. All payments will be made after making all necessary deductions as per regulation.",
          ].map((t, i) => (
            <div key={i} style={{ marginBottom: "4pt" }}>
              {E(`scope${i + 7}`, t, { multiline: true, block: true })}
            </div>
          ))}
        </div>

        {/* Closing paragraph */}
        <div style={{ marginTop: "14pt" }}>
          {E(
            "closing",
            "The labour contractor has agreed accepted and here in confirms that he shall abide and is willing to execute the work assigned to him in accordance with the terms and conditions of this contract.",
            { multiline: true, block: true },
          )}
        </div>

        {/* Signature area */}
        <div style={{ marginTop: "60pt" }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div style={{ width: "45%" }}>
              <div style={{ borderTop: "1px solid #000", paddingTop: "3pt" }}>
                {E("sig_left", "Shanti Kunj Infrastructure LLP")}
              </div>
            </div>
            <div style={{ width: "45%", textAlign: "right" }}>
              <div style={{ borderTop: "1px solid #000", paddingTop: "3pt" }}>
                {E("sig_right", "(Name of contractor)", { align: "right" })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
