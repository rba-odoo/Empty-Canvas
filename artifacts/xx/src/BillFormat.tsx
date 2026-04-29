import React, { useEffect, useRef } from "react";
import { useFormatCells, saveStateLabel } from "./useFormatCells";

const HEADER_BG = "#D9E7F5";

type EditableCellProps = {
  initial: string;
  onCommit: (value: string) => void;
  bold?: boolean;
  fontSize?: string;
  block?: boolean;
  minWidth?: string | number;
  align?: "left" | "center" | "right";
  multiline?: boolean;
};

function EditableCell({
  initial,
  onCommit,
  bold,
  fontSize,
  block,
  minWidth,
  align,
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
        fontWeight: bold ? 700 : undefined,
        fontSize,
        textAlign: align,
        cursor: "text",
        whiteSpace: multiline ? "pre-wrap" : undefined,
        width: block ? "100%" : undefined,
      }}
    />
  );
}

export function BillFormat() {
  const { loaded, saveState, setCell, cell } = useFormatCells("billCells");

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

  return (
    <div className="w-full bg-muted/20 p-6">
      <div
        className="mb-2 flex items-center justify-end text-[11px] text-muted-foreground"
        style={{ width: "210mm", margin: "0 auto" }}
      >
        <span>{saveStateLabel(loaded, saveState)}</span>
      </div>
      <div
        style={{
          width: "210mm",
          minHeight: "297mm",
          margin: "0 auto",
          background: "white",
          padding: "10mm 10mm",
          boxSizing: "border-box",
          boxShadow: "0 2px 12px rgba(0,0,0,0.15)",
          fontFamily: "'Times New Roman', Times, serif",
          color: "#111",
          fontSize: "11pt",
          lineHeight: 1.3,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Title bar */}
        <div
          style={{
            border,
            background: HEADER_BG,
            textAlign: "center",
            padding: "8pt 0",
            fontWeight: 700,
            fontSize: "16pt",
          }}
        >
          {E("title", "Tax Invoice", {
            bold: true,
            fontSize: "16pt",
            align: "center",
          })}
        </div>

        {/* Invoice info block */}
        <div style={{ marginTop: "12pt", fontSize: "10.5pt" }}>
          <div>
            <b>{E("invNoLabel", "Invoice No:")}</b>{" "}
            {E("invNoValue", "", { minWidth: "20ch" })}
          </div>
          <div>
            <b>{E("invDateLabel", "Invoice date:")}</b>{" "}
            {E("invDateValue", "", { minWidth: "20ch" })}
          </div>
          <div>
            <b>{E("revChargeLabel", "Reverse Charge (Y/N):")}</b>{" "}
            {E("revChargeValue", "N", { minWidth: "4ch" })}
          </div>
        </div>

        {/* Bill to / Ship to */}
        <div
          style={{
            marginTop: "10pt",
            border,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
          }}
        >
          <div
            style={{
              borderRight: border,
              background: HEADER_BG,
              textAlign: "center",
              fontWeight: 700,
              padding: "4pt 0",
            }}
          >
            {E("billToHeader", "Bill to Party", {
              bold: true,
              align: "center",
            })}
          </div>
          <div
            style={{
              background: HEADER_BG,
              textAlign: "center",
              fontWeight: 700,
              padding: "4pt 0",
            }}
          >
            {E("shipToHeader", "Ship to Party", {
              bold: true,
              align: "center",
            })}
          </div>
          <div
            style={{
              borderRight: border,
              borderTop: border,
              padding: "6pt 8pt",
              minHeight: "100pt",
            }}
          >
            {E("billToBody", "", { block: true, multiline: true })}
          </div>
          <div
            style={{
              borderTop: border,
              padding: "6pt 8pt",
              minHeight: "100pt",
            }}
          >
            {E("shipToBody", "", { block: true, multiline: true })}
          </div>
        </div>

        {/* Double horizontal separator */}
        <div
          style={{
            marginTop: "6pt",
            borderTop: border,
            borderBottom: border,
            height: "4pt",
          }}
        />

        {/* Spacer */}
        <div style={{ flex: 1, minHeight: "120pt" }} />

        {/* Bottom: Bank Details + GST */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "8pt",
          }}
        >
          {/* Bank Details */}
          <div style={{ border }}>
            <div
              style={{
                background: HEADER_BG,
                textAlign: "center",
                fontWeight: 700,
                padding: "3pt 0",
                borderBottom: border,
              }}
            >
              {E("bankHeader", "Bank Details", {
                bold: true,
                align: "center",
              })}
            </div>
            <div style={{ padding: "4pt 6pt", fontSize: "10pt" }}>
              <div>
                {E("bankNameLabel", "NAME : ")}
                {E("bankNameValue", "Kamlesh Kumar")}
              </div>
              <div>
                {E("bankAcLabel", "A/C NO : ")}
                {E("bankAcValue", "50200023210541")}
              </div>
              <div>
                {E("bankIfscLabel", "IFSC : ")}
                {E("bankIfscValue", "HDFC0002604")}
              </div>
              <div>
                {E("bankBankLabel", "BANK : ")}
                {E("bankBankValue", "HDFC")}
              </div>
              <div>
                {E("bankBranchLabel", "BRANCH : ")}
                {E("bankBranchValue", "YOUSUFGUDA")}
              </div>
            </div>
          </div>

          {/* GST on Reverse Charge */}
          <div
            style={{
              border,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                background: HEADER_BG,
                fontWeight: 700,
                padding: "3pt 6pt",
                borderBottom: border,
              }}
            >
              {E("gstHeader", "GST on Reverse Charge", { bold: true })}
            </div>
            <div
              style={{
                padding: "6pt 8pt",
                flex: 1,
                fontSize: "10pt",
              }}
            >
              {E(
                "gstBody",
                "Ceritified that the particulars given above are true and correct",
                { block: true, multiline: true },
              )}
            </div>
            <div
              style={{
                background: HEADER_BG,
                textAlign: "center",
                fontWeight: 700,
                padding: "3pt 0",
                borderTop: border,
              }}
            >
              {E("authSig", "Authorised signatory", {
                bold: true,
                align: "center",
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
