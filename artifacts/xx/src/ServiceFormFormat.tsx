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

const NAVY = "#0a3a8a";

export function ServiceFormFormat() {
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
              const sf = (cfg as Record<string, unknown>).serviceFormCells;
              if (sf && typeof sf === "object") {
                setOverrides(sf as Record<string, string>);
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
      const cfg = { ...baseCfgRef.current, serviceFormCells: next };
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

  // Defaults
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
    padding: "3pt 5pt",
    verticalAlign: "middle",
    fontSize: "10.5pt",
    color: NAVY,
  };
  const tdValue: React.CSSProperties = {
    border,
    padding: "3pt 5pt",
    verticalAlign: "middle",
    fontSize: "10.5pt",
    color: NAVY,
  };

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
          color: NAVY,
          fontSize: "10.5pt",
          lineHeight: 1.25,
        }}
      >
        {/* Header */}
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "18pt", fontWeight: 700, letterSpacing: "0.5pt" }}>
            {E("title1", "SHANTI  KUNJ  INFRASTRUCTURE LLP", {
              align: "center",
              bold: true,
              fontSize: "18pt",
              color: NAVY,
              letterSpacing: "0.5pt",
            })}
          </div>
          <div style={{ fontSize: "11pt" }}>
            {E("title2", "Hyderabad", {
              align: "center",
              fontSize: "11pt",
              color: NAVY,
            })}
          </div>
          <div
            style={{
              fontSize: "13pt",
              fontWeight: 700,
              textDecoration: "underline",
              marginTop: "2pt",
            }}
          >
            {E("title3", "SERVICE VERIFICATION FORM", {
              align: "center",
              bold: true,
              fontSize: "13pt",
              color: NAVY,
              underline: true,
            })}
          </div>
        </div>

        {/* Sl. No / Date row */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: "6pt",
            marginBottom: "3pt",
            fontSize: "10.5pt",
          }}
        >
          <div>
            Sl. No :{" "}
            {E("slNo", "", {
              color: "#c00",
              bold: true,
              minWidth: "8ch",
            })}
          </div>
          <div>
            Date :{" "}
            {E("dateTop", "", {
              minWidth: "30ch",
            })}
          </div>
        </div>

        {/* Main info table */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            border,
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            <col style={{ width: "30%" }} />
            <col style={{ width: "25%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "23%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td style={tdLabel}>
                {E("lbl_so", "Service Order No. & Date")}
              </td>
              <td style={tdValue}>{E("v_so")}</td>
              <td style={tdLabel}>{E("lbl_bc", "Budget Code")}</td>
              <td style={tdValue}>{E("v_bc", "H 02 - KANH-")}</td>
            </tr>
            <tr>
              <td style={tdLabel}>{E("lbl_pn", "Project Name")}</td>
              <td colSpan={3} style={tdValue}>
                {E("v_pn")}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>{E("lbl_sp", "Service Purchased")}</td>
              <td colSpan={3} style={tdValue}>
                {E("v_sp")}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>{E("lbl_party", "Party Name")}</td>
              <td colSpan={3} style={tdValue}>
                {E("v_party")}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>
                {E("lbl_srf", "Stock Register Folio No.")}
              </td>
              <td style={tdValue}>{E("v_srf")}</td>
              <td style={tdLabel}>{E("lbl_inv", "Invoice No and Date")}</td>
              <td style={tdValue}>{E("v_inv")}</td>
            </tr>
            <tr>
              <td style={tdLabel}>{E("lbl_sron", "Service received on")}</td>
              <td style={tdValue}>{E("v_sron")}</td>
              <td style={tdLabel}>{E("lbl_amt", "Amount               Rs")}</td>
              <td style={tdValue}>{E("v_amt")}</td>
            </tr>
          </tbody>
        </table>

        {/* Declaration #1 */}
        <div style={{ marginTop: "6pt" }}>
          <div style={{ fontWeight: 700 }}>
            {E("decl1_title", "Declaration", { bold: true })}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E(
              "decl1_a",
              "(a) The Quantity mentioned in the Invoice / DC has been verified and received",
            )}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E(
              "decl1_b",
              "(b) The Service received were of good quality as per IS standard and there are no defects.",
            )}
          </div>
        </div>

        {/* Sign & Date 2-col table */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            border,
            marginTop: "4pt",
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            <col style={{ width: "50%" }} />
            <col style={{ width: "50%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td style={tdLabel}>
                {E("sd1_l_sign", "Sign & Date")}{" "}
                {E("sd1_l_sign_v", "", { minWidth: "20ch" })}
              </td>
              <td style={tdLabel}>
                {E("sd1_r_sign", "Sign & Date")}{" "}
                {E("sd1_r_sign_v", "", { minWidth: "20ch" })}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>
                {E("sd1_l_name", "Name")}{" "}
                {E("sd1_l_name_v", "", { minWidth: "25ch" })}
              </td>
              <td style={tdLabel}>
                {E("sd1_r_name", "Name")}{" "}
                {E("sd1_r_name_v", "", { minWidth: "25ch" })}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>
                {E("sd1_l_des", "Designation : Quantity Surveyor")}
              </td>
              <td style={tdLabel}>
                {E("sd1_r_des", "Designation : Project Engineer / In Charge")}
              </td>
            </tr>
            <tr>
              <td style={{ ...tdLabel, height: "30pt", verticalAlign: "top" }}>
                {E("sd1_l_cmt", "Comments :", { block: true })}
                {E("sd1_l_cmt_v", "", { multiline: true, block: true, minWidth: "100%" })}
              </td>
              <td style={{ ...tdLabel, height: "30pt", verticalAlign: "top" }}>
                {E("sd1_r_cmt", "Comments :", { block: true })}
                {E("sd1_r_cmt_v", "", { multiline: true, block: true, minWidth: "100%" })}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Declaration #2 */}
        <div style={{ marginTop: "6pt" }}>
          <div style={{ fontWeight: 700 }}>
            {E("decl2_title", "Declaration :", { bold: true })}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E(
              "decl2_a",
              "(a) The Quantity of work completed is verified and is within the quality mentioned in the Work order / Agreement.",
            )}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E(
              "decl2_b",
              "(b) The Rate as per Invoice is verified with the Contract / Agreement",
            )}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E(
              "decl2_c",
              "(c) The Invoice is in the name of SHANTI KUNJ INFRASTRUCTURE LLP",
            )}
          </div>
          <div style={{ paddingLeft: "12pt" }}>
            {E("decl2_d", "(d) The invoice is approved for payment.")}
          </div>
        </div>

        {/* PM sign + Comments */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            border,
            marginTop: "4pt",
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            <col style={{ width: "50%" }} />
            <col style={{ width: "50%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td style={tdLabel}>
                {E("pm_sign", "Sign & Date")}{" "}
                {E("pm_sign_v", "", { minWidth: "20ch" })}
              </td>
              <td
                rowSpan={3}
                style={{ ...tdLabel, verticalAlign: "top", height: "75pt" }}
              >
                {E("pm_cmt", "Comments :", { block: true })}
                {E("pm_cmt_v", "", {
                  multiline: true,
                  block: true,
                  minWidth: "100%",
                })}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>
                {E("pm_name", "Name")}{" "}
                {E("pm_name_v", "", { minWidth: "25ch" })}
              </td>
            </tr>
            <tr>
              <td style={tdLabel}>
                {E("pm_des", "Designation : Project Manager")}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Dashed separator */}
        <div
          style={{
            borderTop: "1px dashed #000",
            marginTop: "8pt",
            marginBottom: "6pt",
          }}
        />

        {/* For office use only */}
        <div style={{ fontWeight: 700, marginBottom: "3pt" }}>
          {E("officeUse", "FOR OFFICE USE ONLY :", { bold: true })}
        </div>

        {/* Two side-by-side tables */}
        <div style={{ display: "flex", gap: "0" }}>
          {/* Left table */}
          <table
            style={{
              width: "55%",
              borderCollapse: "collapse",
              border,
              tableLayout: "fixed",
            }}
          >
            <colgroup>
              <col style={{ width: "80%" }} />
              <col style={{ width: "20%" }} />
            </colgroup>
            <tbody>
              <tr>
                <td
                  style={{
                    ...tdLabel,
                    textAlign: "center",
                    fontWeight: 700,
                  }}
                >
                  {E("particulars", "Particulars", { bold: true, align: "center" })}
                </td>
                <td
                  style={{
                    ...tdLabel,
                    textAlign: "center",
                    fontWeight: 700,
                  }}
                >
                  {E("yn", "Y/N", { bold: true, align: "center" })}
                </td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E("p1", "Bill in favour of  Shanti Kunj Infracture LLP")}
                </td>
                <td style={tdValue}>{E("p1v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E("p2", "Rate & Quantity is making with Work Order")}
                </td>
                <td style={tdValue}>{E("p2v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E("p3", "Arithmetical accuracy of bill verified")}
                </td>
                <td style={tdValue}>{E("p3v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E(
                    "p4",
                    "Material / Service verification form proper filled and duly signed",
                  )}
                </td>
                <td style={tdValue}>{E("p4v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E("p5", "Is TDS deducted (duly noting PAN No.)")}
                </td>
                <td style={tdValue}>{E("p5v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>
                  {E("p6", "Bank A/c details of seller obtained.")}
                </td>
                <td style={tdValue}>{E("p6v")}</td>
              </tr>
            </tbody>
          </table>

          {/* Right table */}
          <table
            style={{
              width: "45%",
              borderCollapse: "collapse",
              border,
              borderLeft: "none",
              tableLayout: "fixed",
            }}
          >
            <colgroup>
              <col style={{ width: "60%" }} />
              <col style={{ width: "40%" }} />
            </colgroup>
            <tbody>
              <tr>
                <td style={tdLabel}>{E("a1", "Total amount of Bill")}</td>
                <td style={tdValue}>{E("a1v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a2", "Less Advances, if any")}</td>
                <td style={tdValue}>{E("a2v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a3", "Less Retention, if any")}</td>
                <td style={tdValue}>{E("a3v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a4", "Less TDS, if any")}</td>
                <td style={tdValue}>{E("a4v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a5", "Net Amount Payable")}</td>
                <td style={tdValue}>{E("a5v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a6", "Cheque No.")}</td>
                <td style={tdValue}>{E("a6v")}</td>
              </tr>
              <tr>
                <td style={tdLabel}>{E("a7", "Cheque Date")}</td>
                <td style={tdValue}>{E("a7v")}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Entered by / Verified by */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-around",
            marginTop: "16pt",
            fontSize: "13pt",
            fontWeight: 700,
            fontStyle: "italic",
          }}
        >
          <div>
            {E("enteredBy", "Entered by :", {
              bold: true,
              fontStyle: "italic",
              fontSize: "13pt",
            })}
          </div>
          <div>
            {E("verifiedBy", "Verified by :", {
              bold: true,
              fontStyle: "italic",
              fontSize: "13pt",
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
