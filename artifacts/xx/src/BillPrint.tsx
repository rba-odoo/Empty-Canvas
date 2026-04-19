import { Fragment } from "react";
import type { BillData } from "./Finance";
import {
  type MeasurementsData,
  computeQty,
  fmt,
  num,
} from "./measurements-utils";

export type BillPrintPayload = {
  paymentCert?: { notes?: string };
  bill?: BillData;
  measurements?: MeasurementsData;
  workOrder?: { notes?: string };
  meta?: { unit?: "meter" | "feet" };
};

export type BillPrintApprover = {
  seq: number;
  label: string;
  name: string;
  designation: string;
  status: string;
  signedAt: string;
};

export type BillPrintMeta = {
  billId: string;
  billDate: string;
  contractorName: string;
  billTypeName: string;
  projectName: string;
  approvers?: BillPrintApprover[];
  qrDataUrl?: string;
};

const A4_WIDTH_PX = 794;
const PAGE_PADDING = 32;

const pageStyle: React.CSSProperties = {
  width: A4_WIDTH_PX,
  minHeight: 1123,
  padding: PAGE_PADDING,
  background: "#ffffff",
  color: "#111111",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontSize: 12,
  boxSizing: "border-box",
  pageBreakAfter: "always",
};

const h1: React.CSSProperties = {
  fontSize: 20,
  fontWeight: 600,
  marginBottom: 8,
};
const h2: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 600,
  marginTop: 12,
  marginBottom: 6,
  textTransform: "uppercase",
  letterSpacing: 1,
  color: "#444",
};
const metaGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "140px 1fr",
  rowGap: 4,
  columnGap: 8,
  fontSize: 12,
  marginBottom: 12,
};
const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 11,
};
const th: React.CSSProperties = {
  border: "1px solid #999",
  padding: "4px 6px",
  background: "#eee",
  textAlign: "left",
};
const td: React.CSSProperties = {
  border: "1px solid #ccc",
  padding: "4px 6px",
  verticalAlign: "top",
};
const tdNum: React.CSSProperties = { ...td, textAlign: "right" };
const notesBlock: React.CSSProperties = {
  whiteSpace: "pre-wrap",
  border: "1px solid #ccc",
  padding: 8,
  minHeight: 200,
  fontSize: 12,
};

function MetaHeader({ meta: m }: { meta: BillPrintMeta }) {
  return (
    <div style={metaGrid}>
      <div style={{ color: "#666" }}>Project</div>
      <div>{m.projectName}</div>
      <div style={{ color: "#666" }}>Contractor</div>
      <div>{m.contractorName}</div>
      <div style={{ color: "#666" }}>Bill Type</div>
      <div>{m.billTypeName}</div>
      <div style={{ color: "#666" }}>Date</div>
      <div>{m.billDate}</div>
      <div style={{ color: "#666" }}>Bill ID</div>
      <div style={{ fontFamily: "monospace", fontSize: 10 }}>{m.billId}</div>
    </div>
  );
}

function PaymentCertPage({
  payload,
  meta,
}: {
  payload: BillPrintPayload;
  meta: BillPrintMeta;
}) {
  return (
    <div className="pdf-page" style={pageStyle}>
      <div style={h1}>Payment Certificate</div>
      <MetaHeader meta={meta} />
      <div style={h2}>Notes</div>
      <div style={notesBlock}>{payload.paymentCert?.notes || ""}</div>
      {(meta.approvers?.length ?? 0) > 0 && (
        <div
          style={{
            marginTop: 24,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
          }}
        >
          <div style={{ flex: 1, fontSize: 11 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>
              Digitally Signed by
            </div>
            <table
              style={{
                ...tableStyle,
                fontSize: 10,
              }}
            >
              <thead>
                <tr>
                  <th style={{ ...th, width: 28 }}>#</th>
                  <th style={th}>Step</th>
                  <th style={th}>Signer</th>
                  <th style={th}>Designation</th>
                  <th style={th}>Status</th>
                  <th style={th}>Signed At</th>
                </tr>
              </thead>
              <tbody>
                {meta.approvers!.map((a) => (
                  <tr key={a.seq}>
                    <td style={td}>{a.seq}</td>
                    <td style={td}>{a.label || "—"}</td>
                    <td style={td}>{a.name}</td>
                    <td style={td}>{a.designation || "—"}</td>
                    <td
                      style={{
                        ...td,
                        textTransform: "capitalize",
                        color:
                          a.status === "approved"
                            ? "#0a7d2c"
                            : a.status === "rejected"
                              ? "#b00020"
                              : "#666",
                      }}
                    >
                      {a.status}
                    </td>
                    <td style={td}>{a.signedAt || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta.qrDataUrl && (
            <img
              src={meta.qrDataUrl}
              alt="Authenticity QR"
              style={{
                width: 110,
                height: 110,
                border: "1px solid #ccc",
                padding: 2,
                background: "#fff",
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function BillPage({
  payload,
  meta,
}: {
  payload: BillPrintPayload;
  meta: BillPrintMeta;
}) {
  const bill = payload.bill;
  if (!bill) {
    return (
      <div className="pdf-page" style={pageStyle}>
        <div style={h1}>Tax Invoice</div>
        <MetaHeader meta={meta} />
        <div>No bill data.</div>
      </div>
    );
  }
  const interState = false;
  let totalBeforeTax = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  const calcRows = bill.items.map((it) => {
    const qty = parseFloat(it.qty) || 0;
    const rate = parseFloat(it.rate) || 0;
    const amount = qty * rate;
    const cgstPct = parseFloat(it.cgstPct) || 0;
    const sgstPct = parseFloat(it.sgstPct) || 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (interState) {
      igst = (amount * (cgstPct + sgstPct)) / 100;
    } else {
      cgst = (amount * cgstPct) / 100;
      sgst = (amount * sgstPct) / 100;
    }
    totalBeforeTax += amount;
    totalCgst += cgst;
    totalSgst += sgst;
    totalIgst += igst;
    return { it, amount, cgst, sgst, igst, cgstPct, sgstPct };
  });
  const totalTax = totalCgst + totalSgst + totalIgst;
  const grandTotal = totalBeforeTax + totalTax;

  function Party({
    title,
    p,
  }: {
    title: string;
    p: BillData["billTo"];
  }) {
    return (
      <div style={{ flex: 1, border: "1px solid #ccc", padding: 8 }}>
        <div style={{ ...h2, marginTop: 0 }}>{title}</div>
        <div style={{ fontWeight: 600 }}>{p.name}</div>
        <div>{p.address}</div>
        <div>Pincode: {p.pincode}</div>
        <div>GSTIN: {p.gstin}</div>
        <div>State: {p.state} {p.code ? `(${p.code})` : ""}</div>
      </div>
    );
  }

  return (
    <div className="pdf-page" style={pageStyle}>
      <div style={h1}>Tax Invoice</div>
      <div style={metaGrid}>
        <div style={{ color: "#666" }}>Invoice No</div>
        <div>{bill.header.invoiceNo}</div>
        <div style={{ color: "#666" }}>Invoice Date</div>
        <div>{bill.header.invoiceDate}</div>
        <div style={{ color: "#666" }}>Reverse Charge</div>
        <div>{bill.header.reverseCharge === "Y" ? "Yes" : "No"}</div>
        <div style={{ color: "#666" }}>State</div>
        <div>{bill.header.state}</div>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Party title="Bill To" p={bill.billTo} />
        <Party title="Ship To" p={bill.shipTo} />
      </div>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th}>S.No</th>
            <th style={th}>Job Code</th>
            <th style={th}>HSN</th>
            <th style={th}>UOM</th>
            <th style={th}>Qty</th>
            <th style={th}>Rate</th>
            <th style={th}>Amount</th>
            {interState ? (
              <>
                <th style={th}>IGST %</th>
                <th style={th}>IGST Amt</th>
              </>
            ) : (
              <>
                <th style={th}>CGST %</th>
                <th style={th}>CGST Amt</th>
                <th style={th}>SGST %</th>
                <th style={th}>SGST Amt</th>
              </>
            )}
            <th style={th}>Total</th>
          </tr>
        </thead>
        <tbody>
          {calcRows.map((r, i) => {
            const total =
              r.amount + (interState ? r.igst : r.cgst + r.sgst);
            return (
              <tr key={r.it.id}>
                <td style={td}>{i + 1}</td>
                <td style={td}>{r.it.description}</td>
                <td style={td}>{r.it.hsn}</td>
                <td style={td}>{r.it.uom}</td>
                <td style={tdNum}>{r.it.qty}</td>
                <td style={tdNum}>{r.it.rate}</td>
                <td style={tdNum}>{r.amount ? r.amount.toFixed(2) : ""}</td>
                {interState ? (
                  <>
                    <td style={tdNum}>{r.cgstPct + r.sgstPct || ""}</td>
                    <td style={tdNum}>{r.igst ? r.igst.toFixed(2) : ""}</td>
                  </>
                ) : (
                  <>
                    <td style={tdNum}>{r.cgstPct || ""}</td>
                    <td style={tdNum}>{r.cgst ? r.cgst.toFixed(2) : ""}</td>
                    <td style={tdNum}>{r.sgstPct || ""}</td>
                    <td style={tdNum}>{r.sgst ? r.sgst.toFixed(2) : ""}</td>
                  </>
                )}
                <td style={tdNum}>{total ? total.toFixed(2) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ display: "flex", marginTop: 12 }}>
        <div style={{ flex: 1, padding: 8, border: "1px solid #ccc" }}>
          <div style={h2}>Bank Details</div>
          <div>Name: {bill.bank.name}</div>
          <div>A/C No: {bill.bank.acNo}</div>
          <div>IFSC: {bill.bank.ifsc}</div>
          <div>Bank: {bill.bank.bank}</div>
          <div>Branch: {bill.bank.branch}</div>
        </div>
        <div style={{ flex: 1, padding: 8, border: "1px solid #ccc", borderLeft: "none" }}>
          <SummaryRow label="Total before Tax" value={totalBeforeTax} />
          {interState ? (
            <SummaryRow label="Add: IGST" value={totalIgst} />
          ) : (
            <>
              <SummaryRow label="Add: CGST" value={totalCgst} />
              <SummaryRow label="Add: SGST" value={totalSgst} />
            </>
          )}
          <SummaryRow label="Total Tax" value={totalTax} />
          <div style={{ borderTop: "1px solid #999", marginTop: 6, paddingTop: 6 }}>
            <SummaryRow label="Grand Total" value={grandTotal} bold />
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  bold,
}: {
  label: string;
  value: number;
  bold?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontWeight: bold ? 700 : 400,
        padding: "2px 0",
      }}
    >
      <span>{label}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {value ? value.toFixed(2) : "0.00"}
      </span>
    </div>
  );
}

function MeasurementsPage({
  payload,
  meta,
}: {
  payload: BillPrintPayload;
  meta: BillPrintMeta;
}) {
  const m = payload.measurements;
  const unit = payload.meta?.unit ?? "meter";
  return (
    <div className="pdf-page" style={pageStyle}>
      <div style={h1}>Measurements</div>
      <MetaHeader meta={meta} />
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th}>SL</th>
            <th style={th}>Job Code</th>
            <th style={th}>Floor</th>
            <th style={th}>Space</th>
            <th style={th}>Typ</th>
            <th style={th}>Nos</th>
            <th style={th}>L</th>
            <th style={th}>W</th>
            <th style={th}>H</th>
            <th style={th}>Unit</th>
            <th style={th}>Qty</th>
            <th style={th}>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {(m?.rows ?? []).map((r, i) => {
            const c = computeQty(r);
            const qty = unit === "meter" ? c.meterQty : c.footQty;
            const u = unit === "meter" ? c.meterUnit : c.footUnit;
            return (
              <tr key={r.id}>
                <td style={td}>{i + 1}</td>
                <td style={td}>{r.jobCode}</td>
                <td style={td}>{r.floor}</td>
                <td style={td}>{r.spaceName}</td>
                <td style={tdNum}>{r.typ}</td>
                <td style={tdNum}>{r.nos}</td>
                <td style={tdNum}>{r.length}</td>
                <td style={tdNum}>{r.width}</td>
                <td style={tdNum}>{r.height}</td>
                <td style={td}>{u}</td>
                <td style={tdNum}>{fmt(qty)}</td>
                <td style={td}>{r.remarks}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function WorkOrderPage({
  payload,
  meta,
}: {
  payload: BillPrintPayload;
  meta: BillPrintMeta;
}) {
  return (
    <div className="pdf-page" style={pageStyle}>
      <div style={h1}>Work Order</div>
      <MetaHeader meta={meta} />
      <div style={h2}>Notes</div>
      <div style={notesBlock}>{payload.workOrder?.notes || ""}</div>
    </div>
  );
}

export function BillPrintDocument({
  payload,
  meta,
}: {
  payload: BillPrintPayload;
  meta: BillPrintMeta;
}) {
  return (
    <Fragment>
      <PaymentCertPage payload={payload} meta={meta} />
      <BillPage payload={payload} meta={meta} />
      <MeasurementsPage payload={payload} meta={meta} />
      <WorkOrderPage payload={payload} meta={meta} />
    </Fragment>
  );
}

void num;
