import { Fragment, useEffect, useState } from "react";
import Contractors from "./Contractors";
import { downloadBillPdf, viewBillPdf } from "./billPdf";
import QRCode from "qrcode";
import type { BillPrintMeta } from "./BillPrint";
import {
  GstNoField,
  PanField,
  useGstStates,
  lookupStateByGst,
  EntityGstField,
  parseGstSegments,
  composeGstFromSegments,
} from "./gst";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type FinanceTab = "client" | "contractor" | "petty" | "misc";

const TABS: [FinanceTab, string][] = [
  ["client", "Client Payment"],
  ["contractor", "Contractor Bills"],
  ["petty", "Petty Cash"],
  ["misc", "Miscellaneous Payments"],
];

type ClientPaymentType = { id: string; name: string };

export function ClientPaymentTypesMaster() {
  const [rows, setRows] = useState<ClientPaymentType[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function load() {
    const r = await fetch(`${API_BASE}client-payment-types`);
    if (r.ok) setRows(await r.json());
  }

  useEffect(() => {
    void load();
  }, []);

  async function add() {
    const n = name.trim();
    if (!n) return;
    const id = `cpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await fetch(`${API_BASE}client-payment-types`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, name: n }),
    });
    setName("");
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const n = editName.trim();
    if (!n) return;
    await fetch(`${API_BASE}client-payment-types/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setEditingId(null);
    setEditName("");
    await load();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}client-payment-types/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setEditName("");
    }
    await load();
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="space-y-4">
      <div className="border border-border rounded p-4">
        <div className="text-xs font-medium mb-3">Add Client Payment Type</div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="e.g. Advance, Milestone, Final"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
            }}
          />
          <button
            type="button"
            onClick={() => void add()}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background whitespace-nowrap"
          >
            Add
          </button>
        </div>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={2}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No payment types yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">
                  {editingId === r.id ? (
                    <input
                      autoFocus
                      className={inputCls}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveEdit();
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setEditName("");
                        }
                      }}
                    />
                  ) : (
                    r.name
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {editingId === r.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background mr-1"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditName("");
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(r.id);
                          setEditName(r.name);
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(r.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type ClientPaymentSection = "entries" | "masters";

type ProjectLite = {
  id: string;
  clientFirstName: string;
  clientLastName: string;
  type: string;
  bhk: string;
  location: string;
  phase: string;
  blockNo: string;
  flatNo: string;
};

type ClientPayment = {
  id: string;
  projectId: string;
  paymentTypeId: string;
  date: string;
  amount: string;
  notes: string;
};

function buildProjectCode(p: ProjectLite, typeCode: string, locCode: string, phaseCode: string) {
  const block = (p.blockNo ?? "").trim();
  const flat = (p.flatNo ?? "").trim();
  const blockFlat = `${block}${flat}`;
  return [typeCode, locCode, phaseCode, blockFlat].filter((s) => s.length > 0).join("-");
}

function ClientPaymentEntries() {
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [pmMasters, setPmMasters] = useState<{ id: string; kind: string; name: string; code: string }[]>([]);
  const [types, setTypes] = useState<ClientPaymentType[]>([]);
  const [payments, setPayments] = useState<ClientPayment[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    date: string;
    amount: string;
    paymentTypeId: string;
    notes: string;
  }>({ date: "", amount: "", paymentTypeId: "", notes: "" });
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    const [pRes, mRes, tRes, payRes] = await Promise.all([
      fetch(`${API_BASE}projects`),
      fetch(`${API_BASE}pm-masters`),
      fetch(`${API_BASE}client-payment-types`),
      fetch(`${API_BASE}client-payments`),
    ]);
    if (pRes.ok) setProjects(await pRes.json());
    if (mRes.ok) setPmMasters(await mRes.json());
    if (tRes.ok) setTypes(await tRes.json());
    if (payRes.ok) {
      const data: ClientPayment[] = await payRes.json();
      setPayments(data.map((d) => ({ ...d, amount: String(d.amount ?? "") })));
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function codeFor(kind: string, name: string) {
    const m = pmMasters.find((x) => x.kind === kind && x.name === name);
    return (m?.code ?? "").trim();
  }

  function totalFor(projectId: string) {
    return payments
      .filter((p) => p.projectId === projectId)
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
  }

  function projectPayments(projectId: string) {
    return payments.filter((p) => p.projectId === projectId);
  }

  async function addPayment(projectId: string) {
    if (!draft.paymentTypeId) {
      setError("Please select a payment type.");
      return;
    }
    if (!draft.amount || !Number.isFinite(Number(draft.amount))) {
      setError("Please enter a valid amount.");
      return;
    }
    setError(null);
    const id = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await fetch(`${API_BASE}client-payments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, projectId, ...draft }),
    });
    setDraft({ date: "", amount: "", paymentTypeId: "", notes: "" });
    await loadAll();
  }

  async function removePayment(id: string) {
    await fetch(`${API_BASE}client-payments/${id}`, { method: "DELETE" });
    await loadAll();
  }

  function typeName(id: string) {
    return types.find((t) => t.id === id)?.name ?? "";
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  if (projects.length === 0) {
    return (
      <div className="text-xs text-muted-foreground">
        No projects yet. Create projects in the Project Details tab first.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {projects.map((p) => {
        const expanded = expandedId === p.id;
        const code = buildProjectCode(
          p,
          codeFor("type", p.type),
          codeFor("location", p.location),
          codeFor("phase", p.phase),
        );
        const fullName =
          `${p.clientFirstName} ${p.clientLastName}`.trim() || "(unnamed client)";
        const total = totalFor(p.id);
        const list = projectPayments(p.id);
        return (
          <div key={p.id} className="rounded-md border border-border bg-card">
            <button
              type="button"
              onClick={() => {
                setExpandedId(expanded ? null : p.id);
                setError(null);
                setDraft({ date: "", amount: "", paymentTypeId: "", notes: "" });
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-muted/40 rounded-t-md"
            >
              <span className="flex items-center gap-3 min-w-0">
                {code && (
                  <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted shrink-0">
                    {code}
                  </span>
                )}
                <span className="text-sm font-medium truncate">{fullName}</span>
              </span>
              <span className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-muted-foreground">
                  Paid:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {total.toFixed(2)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {expanded ? "▾" : "▸"}
                </span>
              </span>
            </button>
            {expanded && (
              <div className="border-t border-border p-3 space-y-3">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="date"
                    className={`${inputCls} col-span-3`}
                    value={draft.date}
                    onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  />
                  <select
                    className={`${inputCls} col-span-3`}
                    value={draft.paymentTypeId}
                    onChange={(e) =>
                      setDraft({ ...draft, paymentTypeId: e.target.value })
                    }
                  >
                    <option value="">Select payment type *</option>
                    {types.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    className={`${inputCls} col-span-2 text-right`}
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                  />
                  <input
                    placeholder="Notes"
                    className={`${inputCls} col-span-3`}
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => void addPayment(p.id)}
                    className="col-span-1 text-xs px-2 py-1 rounded-md border border-foreground bg-foreground text-background"
                  >
                    Add
                  </button>
                </div>
                {error && (
                  <div className="text-[11px] text-destructive">{error}</div>
                )}
                {types.length === 0 && (
                  <div className="text-[11px] text-muted-foreground">
                    No payment types yet. Add some in Masters → Client Payment Type.
                  </div>
                )}

                <div className="border border-border rounded overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium w-32">Date</th>
                        <th className="text-left px-3 py-2 font-medium">Payment Type</th>
                        <th className="text-right px-3 py-2 font-medium w-32">Amount</th>
                        <th className="text-left px-3 py-2 font-medium">Notes</th>
                        <th className="px-3 py-2 w-20"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">
                            No payments yet.
                          </td>
                        </tr>
                      ) : (
                        list.map((pay) => (
                          <tr key={pay.id} className="border-t border-border">
                            <td className="px-3 py-2">{pay.date}</td>
                            <td className="px-3 py-2">{typeName(pay.paymentTypeId)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {Number(pay.amount || 0).toFixed(2)}
                            </td>
                            <td className="px-3 py-2">{pay.notes}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => void removePayment(pay.id)}
                                className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                      {list.length > 0 && (
                        <tr className="border-t border-border bg-muted/40">
                          <td className="px-3 py-2 font-medium" colSpan={2}>Total</td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">
                            {total.toFixed(2)}
                          </td>
                          <td colSpan={2}></td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ClientPayment() {
  return <ClientPaymentEntries />;
}

type MiscPayment = {
  id: string;
  date: string;
  amount: string;
  remarks: string;
};

const EMPTY_MISC: Omit<MiscPayment, "id"> = {
  date: "",
  amount: "",
  remarks: "",
};

function newId() {
  return `mp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function MiscPayments() {
  const [rows, setRows] = useState<MiscPayment[]>([]);
  const [draft, setDraft] = useState<Omit<MiscPayment, "id">>({ ...EMPTY_MISC });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    const r = await fetch(`${API_BASE}misc-payments`);
    if (r.ok) {
      const data: MiscPayment[] = await r.json();
      setRows(
        data.map((d) => ({
          ...d,
          amount: String(d.amount ?? ""),
        })),
      );
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save() {
    if (!draft.date && !draft.amount && !draft.remarks) return;
    setSaving(true);
    try {
      if (editingId) {
        await fetch(`${API_BASE}misc-payments/${editingId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        });
      } else {
        await fetch(`${API_BASE}misc-payments`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: newId(), ...draft }),
        });
      }
      setDraft({ ...EMPTY_MISC });
      setEditingId(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}misc-payments/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setDraft({ ...EMPTY_MISC });
    }
    await load();
  }

  function startEdit(m: MiscPayment) {
    setEditingId(m.id);
    setDraft({ date: m.date, amount: m.amount, remarks: m.remarks });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft({ ...EMPTY_MISC });
  }

  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="space-y-4">
      <div className="border border-border rounded p-4">
        <div className="text-xs font-medium mb-3">
          {editingId ? "Edit payment" : "Add payment"}
        </div>
        <div className="grid grid-cols-12 gap-2">
          <input
            type="date"
            className={`${inputCls} col-span-3`}
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
          <input
            type="number"
            step="0.01"
            placeholder="Amount"
            className={`${inputCls} col-span-3 text-right`}
            value={draft.amount}
            onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
          />
          <input
            placeholder="Remarks"
            className={`${inputCls} col-span-6`}
            value={draft.remarks}
            onChange={(e) => setDraft({ ...draft, remarks: e.target.value })}
          />
          <div className="col-span-12 flex justify-end gap-2 pt-1">
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background disabled:opacity-50"
            >
              {editingId ? "Update" : "Save"}
            </button>
          </div>
        </div>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium w-32">Date</th>
              <th className="text-right px-3 py-2 font-medium w-32">Amount</th>
              <th className="text-left px-3 py-2 font-medium">Remarks</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No payments yet.
                </td>
              </tr>
            )}
            {rows.map((m) => (
              <tr key={m.id} className="border-t border-border">
                <td className="px-3 py-2">{m.date}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {Number(m.amount || 0).toFixed(2)}
                </td>
                <td className="px-3 py-2">{m.remarks}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(m.id)}
                    className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="border-t border-border bg-muted/40">
                <td className="px-3 py-2 font-medium">Total</td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">
                  {total.toFixed(2)}
                </td>
                <td colSpan={2}></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type ContractorBillsSection = "entries" | "masters";
type ContractorMastersTab =
  | "new"
  | "list"
  | "billTypes"
  | "workOrder"
  | "entities"
  | "paymentCert";

type PCInfoRow = { id: string; label: string; value: string };
type PCBgRow = {
  id: string;
  label: string;
  reference: string;
  paid: string;
  recovered: string;
  balance: string;
  remarks: string;
};
type PCBillLine = {
  id: string;
  code: string;
  label: string;
  pct: string;
  previous: string;
  current: string;
  cumulative: string;
  remarks: string;
};
type PCSignature = { id: string; label: string };

type PCConfig = {
  title: string;
  headerInfo: PCInfoRow[];
  bgSectionLabel: string;
  bankGuarantees: PCBgRow[];
  billIdentifiers: PCInfoRow[];
  billLines: PCBillLine[];
  amountInWords: string;
  noteText: string;
  signatures: PCSignature[];
};

const DEFAULT_PC_CONFIG: PCConfig = {
  title: "Payment Certificate",
  headerInfo: [
    { id: "h1", label: "Name of the Contractor", value: "" },
    { id: "h2", label: "Name of the Project", value: "" },
    { id: "h3", label: "Work", value: "" },
    { id: "h4", label: "Entity", value: "" },
    { id: "h5", label: "Wo reference No", value: "" },
    { id: "h6", label: "Wo Amendment Number", value: "" },
    { id: "h7", label: "Contract Commencement Date", value: "" },
    { id: "h8", label: "Contract Agreement Date", value: "" },
    { id: "h9", label: "Contract Scheduled Completion Date", value: "" },
    {
      id: "h10",
      label: "Extension of Time Granted",
      value: "Not Applicable days",
    },
    { id: "h11", label: "Revised Completion Date", value: "Not Applicable" },
    { id: "h12", label: "Actual Contract Completion Date", value: "" },
    { id: "h13", label: "Contract Package", value: "" },
    { id: "h14", label: "Contract Value", value: "Rs.  -" },
    { id: "h15", label: "Approved Variations", value: "" },
    { id: "h16", label: "Revised Contract Value", value: "Rs.  -" },
    { id: "h17", label: "Percentage Of Value of Work Complete", value: "" },
  ],
  bgSectionLabel: "Bank Guarantees",
  bankGuarantees: [
    {
      id: "bg1",
      label: "Mobilization Advance",
      reference: "",
      paid: "",
      recovered: "",
      balance: "Rs.  -",
      remarks: "",
    },
    {
      id: "bg2",
      label: "Material Advance",
      reference: "",
      paid: "Rs.  -",
      recovered: "Rs.  -",
      balance: "Rs.  -",
      remarks: "",
    },
    {
      id: "bg3",
      label: "Total Advance",
      reference: "",
      paid: "Rs.  -",
      recovered: "Rs.  -",
      balance: "Rs.  -",
      remarks: "",
    },
    {
      id: "bg4",
      label: "Performance Bond",
      reference: "",
      paid: "",
      recovered: "",
      balance: "",
      remarks: "",
    },
  ],
  billIdentifiers: [
    { id: "i1", label: "Contractor Bill reference Number", value: "" },
    { id: "i2", label: "Payment Certificate Number", value: "" },
    { id: "i3", label: "Date of Claim", value: "" },
    { id: "i4", label: "Date of Payment Certificate", value: "" },
  ],
  billLines: [
    {
      id: "r1",
      code: "A",
      label: "Gross Value of Work done Certified (A)",
      pct: "",
      previous: "-",
      current: "1,87,437",
      cumulative: "1,87,437",
      remarks: "",
    },
    {
      id: "r2",
      code: "B",
      label: "",
      pct: "",
      previous: "",
      current: "",
      cumulative: "",
      remarks: "",
    },
    {
      id: "r3",
      code: "C",
      label: "TOTAL OF (A)",
      pct: "",
      previous: "-",
      current: "1,87,437",
      cumulative: "1,87,437",
      remarks: "",
    },
    {
      id: "r4",
      code: "D",
      label: "Discount Offered as agreed ( C x_____)",
      pct: "",
      previous: "",
      current: "",
      cumulative: "",
      remarks: "",
    },
    {
      id: "r5",
      code: "E",
      label: "Gross Amount Certified for this Bill (A -B)",
      pct: "",
      previous: "-",
      current: "1,87,437",
      cumulative: "1,87,437",
      remarks: "",
    },
    {
      id: "r6",
      code: "F",
      label: "Add Taxes",
      pct: "",
      previous: "",
      current: "",
      cumulative: "",
      remarks: "",
    },
    {
      id: "r7",
      code: "G",
      label: "IGST",
      pct: "0%",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r8",
      code: "H",
      label: "",
      pct: "0%",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r9",
      code: "I",
      label: "Sub Total D",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r10",
      code: "J",
      label: "Sub Total E    (C+D)",
      pct: "",
      previous: "-",
      current: "1,87,437",
      cumulative: "1,87,437",
      remarks: "",
    },
    {
      id: "r11",
      code: "K",
      label: "Recoveries",
      pct: "",
      previous: "",
      current: "",
      cumulative: "",
      remarks: "",
    },
    {
      id: "r12",
      code: "L",
      label: "Mobilization Advance as per Clause",
      pct: "",
      previous: "-",
      current: "",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r13",
      code: "M",
      label: "Retention amount For Gross Amount",
      pct: "5%",
      previous: "-",
      current: "9,372",
      cumulative: "9,372",
      remarks: "",
    },
    {
      id: "r14",
      code: "N",
      label: "Weekly Advance from site",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r15",
      code: "O",
      label: "Debit Register",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r16",
      code: "P",
      label: "Any other advances",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r17",
      code: "Q",
      label: "Recovery for power charges",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r18",
      code: "R",
      label: "Recovery of De watering pumps",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r19",
      code: "S",
      label: "TDS on (E) For Gross Amount.",
      pct: "2%",
      previous: "-",
      current: "3,749",
      cumulative: "3,749",
      remarks: "",
    },
    {
      id: "r20",
      code: "T",
      label: "WCT",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r21",
      code: "U",
      label: "Sub Total F",
      pct: "",
      previous: "-",
      current: "13,121",
      cumulative: "13,121",
      remarks: "",
    },
    {
      id: "r22",
      code: "V",
      label: "Payable Amount      (C+D-E)",
      pct: "",
      previous: "-",
      current: "1,74,316",
      cumulative: "1,74,316",
      remarks: "",
    },
    {
      id: "r23",
      code: "W",
      label: "Paid Amount",
      pct: "",
      previous: "-",
      current: "-",
      cumulative: "-",
      remarks: "",
    },
    {
      id: "r24",
      code: "X",
      label: "NET AMOUNT CERTIFIED (G -H)",
      pct: "",
      previous: "-",
      current: "1,74,316",
      cumulative: "1,74,316",
      remarks: "",
    },
  ],
  amountInWords:
    "Rupees One Lakh Seventy Four Thousand Three Hundred Sixteen Only",
  noteText:
    "Payments are Authorized subject to deductions of taxes as per statutory norms by Accounts Department\nNet Payment to be made after TDS & WCT",
  signatures: [
    { id: "s1", label: "Contractor" },
    { id: "s2", label: "Certified By QS" },
    { id: "s3", label: "Recommended by Project Manager" },
    { id: "s4", label: "Approved By PMO" },
  ],
};

export function PaymentCertEditor({
  value,
  onChange,
}: {
  value: PCConfig;
  onChange: (next: PCConfig) => void;
}) {
  const config = value;
  const setConfig = onChange;

  const cellInp =
    "w-full bg-transparent outline-none focus:bg-yellow-50 px-1 py-0.5 text-[11px]";
  const cellInpRight = `${cellInp} text-right`;
  const cellInpCenter = `${cellInp} text-center`;
  const tdBase = "border border-black px-1 py-1 align-top";

  function updateHeaderInfo(i: number, patch: Partial<PCInfoRow>) {
    const next = [...config.headerInfo];
    next[i] = { ...next[i], ...patch };
    setConfig({ ...config, headerInfo: next });
  }
  function updateBg(i: number, patch: Partial<PCBgRow>) {
    const next = [...config.bankGuarantees];
    next[i] = { ...next[i], ...patch };
    setConfig({ ...config, bankGuarantees: next });
  }
  function updateIdent(i: number, patch: Partial<PCInfoRow>) {
    const next = [...config.billIdentifiers];
    next[i] = { ...next[i], ...patch };
    setConfig({ ...config, billIdentifiers: next });
  }
  function updateBill(i: number, patch: Partial<PCBillLine>) {
    const next = [...config.billLines];
    next[i] = { ...next[i], ...patch };
    setConfig({ ...config, billLines: next });
  }
  // Rows L–T (r12 through r20) are deductions / recoveries: their numeric
  // entries (Previous, Current, Cumulative) must always display as negative
  // figures. Normalise on blur so manual entry "5000" becomes "-5,000".
  const DEDUCTION_ROW_IDS = new Set([
    "r12",
    "r13",
    "r14",
    "r15",
    "r16",
    "r17",
    "r18",
    "r19",
    "r20",
  ]);
  function forceNegativeOnDeduction(
    rowId: string,
    field: "previous" | "current" | "cumulative",
    raw: string,
    i: number,
  ) {
    if (!DEDUCTION_ROW_IDS.has(rowId)) return;
    const trimmed = (raw || "").trim();
    if (!trimmed) return;
    const cleaned = trimmed.replace(/,/g, "");
    const n = parseFloat(cleaned);
    if (!Number.isFinite(n) || n === 0) return;
    const negative = -Math.abs(n);
    const formatted = negative.toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });
    if (formatted === trimmed) return;
    updateBill(i, { [field]: formatted } as Partial<PCBillLine>);
  }
  function updateSig(i: number, patch: Partial<PCSignature>) {
    const next = [...config.signatures];
    next[i] = { ...next[i], ...patch };
    setConfig({ ...config, signatures: next });
  }

  return (
    <div className="bg-white text-black border border-black mx-auto max-w-[1024px] p-4 text-[11px] leading-tight font-sans">
      <div className="text-center text-lg font-bold mb-2">
        <input
          className="text-center bg-transparent outline-none focus:bg-yellow-50 px-1 font-bold text-lg"
          value={config.title}
          onChange={(e) => setConfig({ ...config, title: e.target.value })}
          style={{ width: "100%" }}
        />
      </div>

      {/* Top header info — label + value */}
      <table className="w-full border-collapse border border-black">
        <tbody>
          {config.headerInfo.map((f, i) => (
            <tr key={f.id}>
              <td className={`${tdBase} w-[40%]`}>
                <input
                  className={cellInp}
                  value={f.label}
                  onChange={(e) =>
                    updateHeaderInfo(i, { label: e.target.value })
                  }
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInp}
                  value={f.value}
                  onChange={(e) =>
                    updateHeaderInfo(i, { value: e.target.value })
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Bank Guarantees sub-table */}
      <table className="w-full border-collapse border border-black border-t-0">
        <thead>
          <tr className="bg-gray-50">
            <th className={`${tdBase} w-[28%] text-left font-normal`}>
              <input
                className={cellInp}
                value={config.bgSectionLabel}
                onChange={(e) =>
                  setConfig({ ...config, bgSectionLabel: e.target.value })
                }
              />
            </th>
            <th className={`${tdBase} text-center font-semibold`}>Reference</th>
            <th className={`${tdBase} text-center font-semibold`}>Paid</th>
            <th className={`${tdBase} text-center font-semibold`}>Recovered</th>
            <th className={`${tdBase} text-center font-semibold`}>
              Balance to be Recovered
            </th>
            <th className={`${tdBase} text-center font-semibold`}>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {config.bankGuarantees.map((bg, i) => (
            <tr key={bg.id}>
              <td className={`${tdBase} pl-4`}>
                <input
                  className={cellInp}
                  value={bg.label}
                  onChange={(e) => updateBg(i, { label: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpCenter}
                  value={bg.reference}
                  onChange={(e) => updateBg(i, { reference: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={bg.paid}
                  onChange={(e) => updateBg(i, { paid: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={bg.recovered}
                  onChange={(e) => updateBg(i, { recovered: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={bg.balance}
                  onChange={(e) => updateBg(i, { balance: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInp}
                  value={bg.remarks}
                  onChange={(e) => updateBg(i, { remarks: e.target.value })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Bill identifiers (Contractor Bill ref / Payment Cert No / Dates) */}
      <table className="w-full border-collapse border border-black border-t-0">
        <tbody>
          {config.billIdentifiers.map((f, i) => (
            <tr key={f.id}>
              <td className={`${tdBase} w-[40%]`}>
                <input
                  className={cellInp}
                  value={f.label}
                  onChange={(e) => updateIdent(i, { label: e.target.value })}
                />
              </td>
              <td className={`${tdBase} text-center`}>
                <input
                  className={cellInpCenter}
                  value={f.value}
                  onChange={(e) => updateIdent(i, { value: e.target.value })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Bill computation table */}
      <table className="w-full border-collapse border border-black border-t-0 mt-3">
        <thead>
          <tr className="bg-gray-50">
            <th className={`${tdBase} w-[3%] font-semibold`}></th>
            <th className={`${tdBase} text-left font-semibold`}></th>
            <th className={`${tdBase} w-[5%] text-center font-semibold`}></th>
            <th className={`${tdBase} w-[12%] text-center font-semibold`}>
              Previous Bill
            </th>
            <th className={`${tdBase} w-[12%] text-center font-semibold`}>
              Current Bill
            </th>
            <th className={`${tdBase} w-[14%] text-center font-semibold`}>
              Cummulative Bill
            </th>
            <th className={`${tdBase} w-[12%] text-center font-semibold`}>
              Remarks
            </th>
          </tr>
        </thead>
        <tbody>
          {config.billLines.map((r, i) => (
            <tr key={r.id}>
              <td className={`${tdBase} text-center font-semibold`}>
                <input
                  className={cellInpCenter}
                  value={r.code}
                  onChange={(e) => updateBill(i, { code: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInp}
                  value={r.label}
                  onChange={(e) => updateBill(i, { label: e.target.value })}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpCenter}
                  value={r.pct}
                  onChange={(e) => updateBill(i, { pct: e.target.value })}
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) return;
                    if (raw.endsWith("%")) return;
                    updateBill(i, { pct: `${raw}%` });
                  }}
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={r.previous}
                  onChange={(e) => updateBill(i, { previous: e.target.value })}
                  onBlur={(e) =>
                    forceNegativeOnDeduction(r.id, "previous", e.target.value, i)
                  }
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={r.current}
                  onChange={(e) => updateBill(i, { current: e.target.value })}
                  onBlur={(e) =>
                    forceNegativeOnDeduction(r.id, "current", e.target.value, i)
                  }
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInpRight}
                  value={r.cumulative}
                  onChange={(e) =>
                    updateBill(i, { cumulative: e.target.value })
                  }
                  onBlur={(e) =>
                    forceNegativeOnDeduction(
                      r.id,
                      "cumulative",
                      e.target.value,
                      i,
                    )
                  }
                />
              </td>
              <td className={tdBase}>
                <input
                  className={cellInp}
                  value={r.remarks}
                  onChange={(e) => updateBill(i, { remarks: e.target.value })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Amount in words */}
      <div className="border border-black border-t-0 px-2 py-1 flex items-center gap-2">
        <span className="font-semibold whitespace-nowrap">
          This Bill Amount In Words :-
        </span>
        <input
          className="flex-1 bg-transparent outline-none focus:bg-yellow-50 px-1 italic"
          value={config.amountInWords}
          onChange={(e) =>
            setConfig({ ...config, amountInWords: e.target.value })
          }
        />
      </div>

      {/* Note */}
      <div className="mt-3 px-2 py-1">
        <div className="font-semibold mb-1">Note:</div>
        <textarea
          className="w-full bg-transparent outline-none focus:bg-yellow-50 px-1 text-[11px] resize-y min-h-[44px]"
          value={config.noteText}
          onChange={(e) => setConfig({ ...config, noteText: e.target.value })}
        />
      </div>

      {/* Signatures */}
      <div className="mt-6 grid grid-cols-2 gap-x-12 gap-y-10">
        {config.signatures.map((s, i) => (
          <div key={s.id} className="flex flex-col gap-1">
            <div className="border-b border-black h-12" />
            <input
              className="bg-transparent outline-none focus:bg-yellow-50 px-1 text-[11px]"
              value={s.label}
              onChange={(e) => updateSig(i, { label: e.target.value })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

type ContractorLite = {
  id: string;
  name: string;
  activity: string;
  state: string;
};
type ActivityLite = { id: string; name: string };
type ContractorBill = {
  id: string;
  projectId: string;
  contractorId: string;
  billTypeId: string;
  date: string;
  amount: string;
  notes: string;
  status?: string;
  payload?: {
    paymentCert?: { notes?: string; config?: string };
    bill?: BillData;
    measurements?: MeasurementsData;
    workOrder?: { notes?: string };
  } | null;
};

type ApprovalRow = {
  id: string;
  billId: string;
  seq: number;
  employeeId: string;
  label: string;
  status: string;
  signedAt: string;
  comments: string;
};

async function buildSignatureMeta(
  billId: string,
  billDate: string,
): Promise<Partial<BillPrintMeta>> {
  const [employees, approvals] = await Promise.all([
    fetch(`${API_BASE}employees`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [] as Array<{ id: string; name: string; designation: string }>),
    fetch(`${API_BASE}contractor-bills/${billId}/approvals`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [] as ApprovalRow[]),
  ]);
  const empById = new Map<string, { name: string; designation: string }>(
    (employees as Array<{ id: string; name: string; designation: string }>).map(
      (e) => [e.id, { name: e.name, designation: e.designation }],
    ),
  );
  const approvers = (approvals as ApprovalRow[]).map((a) => {
    const emp = empById.get(a.employeeId);
    return {
      seq: a.seq,
      label: a.label,
      name: emp?.name ?? "(unknown)",
      designation: emp?.designation ?? "",
      status: a.status,
      signedAt: a.signedAt,
    };
  });
  const qrPayload = {
    type: "bill-signature",
    billId,
    billDate,
    approvers: approvers.map((a) => ({
      seq: a.seq,
      label: a.label,
      name: a.name,
      status: a.status,
      signedAt: a.signedAt,
    })),
  };
  const qrDataUrl = await QRCode.toDataURL(JSON.stringify(qrPayload), {
    margin: 1,
    width: 240,
  });
  return {
    approvers,
    qrDataUrl,
  };
}

function ContractorBillEntries() {
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [pmMasters, setPmMasters] = useState<
    { id: string; kind: string; name: string; code: string }[]
  >([]);
  const [contractors, setContractors] = useState<ContractorLite[]>([]);
  const [activities, setActivities] = useState<ActivityLite[]>([]);
  const [billTypes, setBillTypes] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [bills, setBills] = useState<ContractorBill[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedApprovalsId, setExpandedApprovalsId] = useState<string | null>(
    null,
  );
  const [draft, setDraft] = useState<{
    date: string;
    amount: string;
    contractorId: string;
    activityName: string;
    billTypeId: string;
    unit: "meter" | "feet";
    notes: string;
  }>({
    date: "",
    amount: "",
    contractorId: "",
    activityName: "",
    billTypeId: "",
    unit: "meter",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [newBillFor, setNewBillFor] = useState<string | null>(null);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [newBillTab, setNewBillTab] = useState<
    "service" | "paymentCert" | "bill" | "measurements" | "workOrder"
  >("paymentCert");
  const [billData, setBillData] = useState<BillData>(() => makeEmptyBillData());
  const [measurementsData, setMeasurementsData] = useState<MeasurementsData>(
    () => makeEmptyMeasurements(),
  );
  const [paymentCertNotes, setPaymentCertNotes] = useState("");
  const [paymentCertConfig, setPaymentCertConfig] = useState<PCConfig>(() =>
    JSON.parse(JSON.stringify(DEFAULT_PC_CONFIG)),
  );
  const [workOrderNotes, setWorkOrderNotes] = useState("");

  function resetNewBill() {
    setDraft({
      date: "",
      amount: "",
      contractorId: "",
      activityName: "",
      billTypeId: "",
      unit: "meter",
      notes: "",
    });
    setBillData(makeEmptyBillData());
    setMeasurementsData(makeEmptyMeasurements());
    setPaymentCertNotes("");
    setPaymentCertConfig(JSON.parse(JSON.stringify(DEFAULT_PC_CONFIG)));
    setWorkOrderNotes("");
    setEditingBillId(null);
  }

  function openEditBill(b: ContractorBill) {
    setEditingBillId(b.id);
    setNewBillFor(b.projectId);
    setNewBillTab("paymentCert");
    setError(null);
    setDraft({
      date: b.date ?? "",
      amount: b.amount ?? "",
      contractorId: b.contractorId ?? "",
      activityName: "",
      billTypeId: b.billTypeId ?? "",
      unit:
        (b.payload as { meta?: { unit?: string } } | null)?.meta?.unit === "feet"
          ? "feet"
          : "meter",
      notes: b.notes ?? "",
    });
    const p = b.payload ?? {};
    setBillData(p.bill ? { ...makeEmptyBillData(), ...p.bill } : makeEmptyBillData());
    setMeasurementsData(
      p.measurements ? { ...makeEmptyMeasurements(), ...p.measurements } : makeEmptyMeasurements(),
    );
    setPaymentCertNotes(p.paymentCert?.notes ?? "");
    let pcCfg: PCConfig = JSON.parse(JSON.stringify(DEFAULT_PC_CONFIG));
    if (p.paymentCert?.config) {
      try {
        const parsed = JSON.parse(p.paymentCert.config) as PCConfig;
        pcCfg = { ...pcCfg, ...parsed };
      } catch {
        /* keep default */
      }
    }
    setPaymentCertConfig(pcCfg);
    setWorkOrderNotes(p.workOrder?.notes ?? "");
  }

  async function loadAll() {
    const [pRes, mRes, cRes, aRes, btRes, bRes] = await Promise.all([
      fetch(`${API_BASE}projects`),
      fetch(`${API_BASE}pm-masters`),
      fetch(`${API_BASE}contractors`),
      fetch(`${API_BASE}activities`),
      fetch(`${API_BASE}contractor-bill-types`),
      fetch(`${API_BASE}contractor-bills`),
    ]);
    if (pRes.ok) setProjects(await pRes.json());
    if (mRes.ok) setPmMasters(await mRes.json());
    if (cRes.ok) {
      const data = await cRes.json();
      if (Array.isArray(data))
        setContractors(
          data.map((d) => ({
            id: String(d.id ?? ""),
            name: String(d.name ?? ""),
            activity: String(d.activity ?? ""),
            state: String(d.state ?? ""),
          })),
        );
    }
    if (aRes.ok) {
      const data = await aRes.json();
      if (Array.isArray(data))
        setActivities(
          data.map((d) => ({
            id: String(d.id ?? ""),
            name: String(d.name ?? ""),
          })),
        );
    }
    if (btRes.ok) setBillTypes(await btRes.json());
    if (bRes.ok) {
      const data: ContractorBill[] = await bRes.json();
      setBills(data.map((d) => ({ ...d, amount: String(d.amount ?? "") })));
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function codeFor(kind: string, name: string) {
    const m = pmMasters.find((x) => x.kind === kind && x.name === name);
    return (m?.code ?? "").trim();
  }

  // Auto-link "Name of the Project" and "Name of the Contractor" on the
  // Payment Certificate to the project + contractor selected for this bill.
  useEffect(() => {
    if (!newBillFor) return;
    const proj = projects.find((p) => p.id === newBillFor);
    let projectValue = "";
    if (proj) {
      const code = buildProjectCode(
        proj,
        codeFor("type", proj.type),
        codeFor("location", proj.location),
        codeFor("phase", proj.phase),
      );
      const fullName =
        `${proj.clientFirstName} ${proj.clientLastName}`.trim();
      projectValue = [code, fullName].filter((s) => s.length > 0).join(" ");
    }
    const contractor = contractors.find((c) => c.id === draft.contractorId);
    const contractorValue = contractor?.name ?? "";
    const entityValue = billData.billTo.name?.trim() ?? "";
    const claimDateValue = billData.header.invoiceDate?.trim() ?? "";
    const workValue = draft.activityName?.trim() ?? "";

    // Payment Certificate Number = <projectCode>-<ADV|RA><nn>.
    // ADV when bill type = Advance; RA otherwise. Sequence per project +
    // per contractor + per kind. Empty until project, contractor, and bill
    // type are all selected.
    const classifyKind = (billTypeId: string): "ADV" | "RA" | null => {
      const t = billTypes.find((x) => x.id === billTypeId);
      if (!t) return null;
      return t.name.trim().toLowerCase() === "advance" ? "ADV" : "RA";
    };
    let pcNumber = "";
    const projCode = proj
      ? buildProjectCode(
          proj,
          codeFor("type", proj.type),
          codeFor("location", proj.location),
          codeFor("phase", proj.phase),
        )
      : "";
    const kind = classifyKind(draft.billTypeId);
    if (projCode && kind && draft.contractorId) {
      const sameKindCount = bills.filter(
        (b) =>
          b.projectId === newBillFor &&
          b.contractorId === draft.contractorId &&
          b.id !== editingBillId &&
          classifyKind(b.billTypeId) === kind,
      ).length;
      const seq = sameKindCount + 1;
      pcNumber = `${projCode}-${kind}${String(seq).padStart(2, "0")}`;
    }

    setPaymentCertConfig((prev) => {
      let changed = false;
      const headerInfo = prev.headerInfo.map((row) => {
        const lbl = row.label.trim().toLowerCase();
        if (lbl === "name of the project" && row.value !== projectValue) {
          changed = true;
          return { ...row, value: projectValue };
        }
        if (lbl === "name of the contractor" && row.value !== contractorValue) {
          changed = true;
          return { ...row, value: contractorValue };
        }
        if (lbl === "entity" && row.value !== entityValue) {
          changed = true;
          return { ...row, value: entityValue };
        }
        if (lbl === "work" && row.value !== workValue) {
          changed = true;
          return { ...row, value: workValue };
        }
        return row;
      });
      const billIdentifiers = prev.billIdentifiers.map((row) => {
        const lbl = row.label.trim().toLowerCase();
        if (lbl === "payment certificate number" && row.value !== pcNumber) {
          changed = true;
          return { ...row, value: pcNumber };
        }
        if (lbl === "date of claim" && row.value !== claimDateValue) {
          changed = true;
          return { ...row, value: claimDateValue };
        }
        return row;
      });
      return changed ? { ...prev, headerInfo, billIdentifiers } : prev;
    });
  }, [
    newBillFor,
    draft.contractorId,
    draft.billTypeId,
    projects,
    contractors,
    pmMasters,
    billTypes,
    bills,
    editingBillId,
    billData.billTo.name,
    billData.header.invoiceDate,
    draft.activityName,
  ]);

  // Auto-link the bill's totals into the Payment Certificate:
  //   • Row A ("Gross Value of Work done Certified") cumulative ← Total Amount
  //     before Tax of the bill.
  //   • Row D.i / D.ii (the two tax sub-rows) ← driven by the bill's GST mode
  //     (inter-state → IGST only; intra-state → CGST + SGST), with the % and
  //     amount taken from the bill items.
  useEffect(() => {
    if (!newBillFor) return;
    const fmt = (n: number) =>
      n !== 0
        ? n.toLocaleString("en-IN", { maximumFractionDigits: 2 })
        : "";
    const fmtPct = (p: number) => (p > 0 ? `${p}%` : "");

    let totalTaxable = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    for (const it of billData.items) {
      const qty = parseFloat(it.qty) || 0;
      const rate = parseFloat(it.rate) || 0;
      const taxable = qty * rate;
      const cgstPct = parseFloat(it.cgstPct) || 0;
      const sgstPct = parseFloat(it.sgstPct) || 0;
      totalTaxable += taxable;
      cgstAmount += (taxable * cgstPct) / 100;
      sgstAmount += (taxable * sgstPct) / 100;
    }
    const igstAmount = cgstAmount + sgstAmount;

    // Display % from the first priced item (typical bills use a uniform rate).
    const firstPriced = billData.items.find(
      (it) => (parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0) > 0,
    );
    const displayCgstPct = parseFloat(firstPriced?.cgstPct ?? "") || 0;
    const displaySgstPct = parseFloat(firstPriced?.sgstPct ?? "") || 0;
    const displayIgstPct = displayCgstPct + displaySgstPct;

    // Inter-state when the contractor's state differs from the Bill-to entity
    // state. Falls back to intra-state (CGST + SGST) when either is unknown.
    const contractor = contractors.find((c) => c.id === draft.contractorId);
    const cs = (contractor?.state || "").trim().toLowerCase();
    const es = (billData.billTo.state || "").trim().toLowerCase();
    const interState = !!cs && !!es && cs !== es;

    const parseIN = (s: string) => {
      const c = (s || "").replace(/,/g, "").trim();
      if (!c || c === "-") return 0;
      const n = parseFloat(c);
      return Number.isFinite(n) ? n : 0;
    };
    const parsePctNum = (s: string) => {
      const c = (s || "").replace(/[^0-9.\-]/g, "").trim();
      if (!c) return 0;
      const n = parseFloat(c);
      return Number.isFinite(n) ? n : 0;
    };

    // Pull live values from the current PC config snapshot (so the formulas
    // react to user edits in the Previous-bill cell of A and the % cell of M).
    const r1Snap = paymentCertConfig.billLines.find((r) => r.id === "r1");
    const r13Snap = paymentCertConfig.billLines.find((r) => r.id === "r13");
    const previousA = parseIN(r1Snap?.previous ?? "");
    const retentionPct = parsePctNum(r13Snap?.pct ?? "");

    // Tax rows feed both columns:
    //   cumulative ← bill-derived tax amount (existing)
    //   current    ← same value (mirrors cumulative)
    type TaxRow = {
      label: string;
      pct: string;
      cumulative: string;
      current: string;
    };
    const r7Target: TaxRow = interState
      ? {
          label: "IGST",
          pct: fmtPct(displayIgstPct),
          cumulative: fmt(igstAmount),
          current: fmt(igstAmount),
        }
      : {
          label: "CGST",
          pct: fmtPct(displayCgstPct),
          cumulative: fmt(cgstAmount),
          current: fmt(cgstAmount),
        };
    const r8Target: TaxRow = interState
      ? { label: "", pct: "", cumulative: "", current: "" }
      : {
          label: "SGST",
          pct: fmtPct(displaySgstPct),
          cumulative: fmt(sgstAmount),
          current: fmt(sgstAmount),
        };

    // Cumulative-column formulas:
    //   A (r1)  = totalTaxable
    //   C (r3)  = A
    //   E (r5)  = A
    //   G (r7)  = tax row 1   (handled via r7Target)
    //   H (r8)  = tax row 2   (handled via r8Target)
    //   I (r9)  = G + H       (sub total D)
    //   J (r10) = I + E       (sub total E = C + D)
    //
    // Current-bill column formulas:
    //   A (r1)  = cumulative A − previous A
    //   C (r3)  = A.current
    //   E (r5)  = A.current
    //   G/H     = bill-derived tax amount (mirrors cumulative)
    //   I (r9)  = G.current + H.current
    //   J (r10) = I.current + E.current
    //   M (r13) = E.current × M.pct / 100
    const aCumulative = totalTaxable;
    const aCurrent = aCumulative - previousA;
    const gAmount = interState ? igstAmount : cgstAmount;
    const hAmount = interState ? 0 : sgstAmount;
    const iCumulative = gAmount + hAmount;
    const jCumulative = iCumulative + aCumulative;
    const iCurrent = gAmount + hAmount;
    const jCurrent = iCurrent + aCurrent;
    // Recovery rows L–T are deductions, so M's auto-derived current is
    // shown as a negative figure.
    const mCurrent = -((aCurrent * retentionPct) / 100);

    const cumulativeOverrides: Record<string, string> = {
      r3: fmt(aCumulative),
      r5: fmt(aCumulative),
      r9: fmt(iCumulative),
      r10: fmt(jCumulative),
    };
    const currentOverrides: Record<string, string> = {
      r3: fmt(aCurrent),
      r5: fmt(aCurrent),
      r9: fmt(iCurrent),
      r10: fmt(jCurrent),
      r13: fmt(mCurrent),
    };

    setPaymentCertConfig((prev) => {
      let changed = false;
      const billLines = prev.billLines.map((row) => {
        if (row.id === "r1") {
          const cumulativeNext = fmt(aCumulative);
          const currentNext = fmt(aCumulative - parseIN(row.previous));
          if (
            row.cumulative === cumulativeNext &&
            row.current === currentNext
          ) {
            return row;
          }
          changed = true;
          return { ...row, cumulative: cumulativeNext, current: currentNext };
        }
        const applyTax = (target: TaxRow) => {
          if (
            row.label === target.label &&
            row.pct === target.pct &&
            row.cumulative === target.cumulative &&
            row.current === target.current
          ) {
            return row;
          }
          changed = true;
          return {
            ...row,
            label: target.label,
            pct: target.pct,
            cumulative: target.cumulative,
            current: target.current,
          };
        };
        if (row.id === "r7") return applyTax(r7Target);
        if (row.id === "r8") return applyTax(r8Target);
        const cumulativeNext = cumulativeOverrides[row.id];
        const currentNext = currentOverrides[row.id];
        if (cumulativeNext === undefined && currentNext === undefined) {
          return row;
        }
        const nextCum = cumulativeNext ?? row.cumulative;
        const nextCur = currentNext ?? row.current;
        if (row.cumulative === nextCum && row.current === nextCur) {
          return row;
        }
        changed = true;
        return { ...row, cumulative: nextCum, current: nextCur };
      });
      return changed ? { ...prev, billLines } : prev;
    });
  }, [
    newBillFor,
    billData.items,
    billData.billTo.state,
    contractors,
    draft.contractorId,
    paymentCertConfig.billLines,
  ]);

  // Bill items derive from measurements (grouped by job-code + UOM) and the
  // chosen unit (meter / feet). This used to live inside <BillInvoiceForm>,
  // but that component unmounts every time the user switches between the
  // Bill / Payment Certificate tabs — and the effect rebuilding items would
  // fire on every remount, wiping anything the user had typed. Hosting the
  // effect here means it only re-runs when the underlying state actually
  // changes.
  useEffect(() => {
    type Group = { jobCode: string; uom: string; qty: number };
    const groups = new Map<string, Group>();
    const order: string[] = [];
    for (const r of measurementsData.rows) {
      const code = (r.jobCode ?? "").trim();
      if (!code) continue;
      const c = computeQty(r);
      const qty = draft.unit === "meter" ? c.meterQty : c.footQty;
      const uom = draft.unit === "meter" ? c.meterUnit : c.footUnit;
      const key = `${code}||${uom}`;
      const existing = groups.get(key);
      if (existing) existing.qty += qty;
      else {
        groups.set(key, { jobCode: code, uom, qty });
        order.push(key);
      }
    }
    setBillData((prev) => ({
      ...prev,
      items: order.map((key) => {
        const g = groups.get(key)!;
        const old = prev.items.find(
          (it) => it.description === g.jobCode && it.uom === g.uom,
        );
        return {
          id:
            old?.id ??
            `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          description: g.jobCode,
          hsn: old?.hsn ?? "",
          uom: g.uom,
          qty: g.qty ? g.qty.toFixed(2) : "",
          rate: old?.rate ?? "",
          cgstPct: old?.cgstPct ?? "9",
          sgstPct: old?.sgstPct ?? "9",
        };
      }),
    }));
  }, [measurementsData, draft.unit]);

  // Row M (r13, "Retention amount For Gross Amount") cumulative-bill cell:
  //   cumulative M = previous M + current M
  // Recomputes whenever either side cell is edited. Indian-format-aware.
  const r13Row = paymentCertConfig.billLines.find((r) => r.id === "r13");
  const r13Previous = r13Row?.previous ?? "";
  const r13Current = r13Row?.current ?? "";
  useEffect(() => {
    const parseIN = (s: string) => {
      const c = (s || "").replace(/,/g, "").trim();
      if (!c || c === "-") return 0;
      const n = parseFloat(c);
      return Number.isFinite(n) ? n : 0;
    };
    const sum = parseIN(r13Previous) + parseIN(r13Current);
    const next =
      sum !== 0
        ? sum.toLocaleString("en-IN", { maximumFractionDigits: 2 })
        : "";
    setPaymentCertConfig((prev) => {
      const idx = prev.billLines.findIndex((r) => r.id === "r13");
      if (idx === -1) return prev;
      if (prev.billLines[idx].cumulative === next) return prev;
      const billLines = [...prev.billLines];
      billLines[idx] = { ...billLines[idx], cumulative: next };
      return { ...prev, billLines };
    });
  }, [r13Previous, r13Current]);

  function totalFor(projectId: string) {
    return bills
      .filter((b) => b.projectId === projectId)
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
  }

  function draftTotalFor(projectId: string) {
    return bills
      .filter((b) => b.projectId === projectId && b.status !== "submitted")
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
  }

  function submittedTotalFor(projectId: string) {
    return bills
      .filter((b) => b.projectId === projectId && b.status === "submitted")
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
  }

  function projectBills(projectId: string) {
    return bills.filter((b) => b.projectId === projectId);
  }

  function contractorName(id: string) {
    return contractors.find((c) => c.id === id)?.name ?? "";
  }

  function billTypeName(id: string) {
    return billTypes.find((t) => t.id === id)?.name ?? "";
  }

  async function addBill(projectId: string, status: "draft" | "submitted") {
    setError(null);
    const bs = (billData.billTo.state || "").trim().toLowerCase();
    const ss = (billData.shipTo.state || "").trim().toLowerCase();
    const interState = !!bs && !!ss && bs !== ss;
    const grandTotal = billData.items.reduce((s, it) => {
      const qty = parseFloat(it.qty) || 0;
      const rate = parseFloat(it.rate) || 0;
      const taxable = qty * rate;
      const cgstPct = parseFloat(it.cgstPct) || 0;
      const sgstPct = parseFloat(it.sgstPct) || 0;
      const tax = interState
        ? (taxable * (cgstPct + sgstPct)) / 100
        : (taxable * cgstPct) / 100 + (taxable * sgstPct) / 100;
      return s + taxable + tax;
    }, 0);
    const amount = grandTotal > 0 ? grandTotal.toFixed(2) : draft.amount || "0";
    const date = billData.header.invoiceDate || draft.date || "";
    const body = {
      contractorId: draft.contractorId,
      billTypeId: draft.billTypeId,
      date,
      amount,
      notes: draft.notes,
      status,
      payload: {
        meta: { unit: draft.unit },
        paymentCert: {
          notes: paymentCertNotes,
          config: JSON.stringify(paymentCertConfig),
        },
        bill: billData,
        measurements: measurementsData,
        workOrder: { notes: workOrderNotes },
      },
    };
    let res: Response;
    let savedBillId = editingBillId;
    if (editingBillId) {
      res = await fetch(`${API_BASE}contractor-bills/${editingBillId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } else {
      savedBillId = `cb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      res = await fetch(`${API_BASE}contractor-bills`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: savedBillId, projectId, ...body }),
      });
    }
    if (!res.ok) {
      setError("Failed to save bill.");
      return;
    }
    if (status === "submitted" && savedBillId) {
      try {
        await fetch(
          `${API_BASE}contractor-bills/${savedBillId}/init-approvals`,
          { method: "POST" },
        );
      } catch {
        // ignore - approvals are optional
      }
    }
    resetNewBill();
    await loadAll();
  }

  async function removeBill(id: string) {
    await fetch(`${API_BASE}contractor-bills/${id}`, { method: "DELETE" });
    await loadAll();
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  if (projects.length === 0) {
    return (
      <div className="text-xs text-muted-foreground">
        No projects yet. Create projects in the Project Details tab first.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {projects.map((p) => {
        const expanded = expandedId === p.id;
        const code = buildProjectCode(
          p,
          codeFor("type", p.type),
          codeFor("location", p.location),
          codeFor("phase", p.phase),
        );
        const fullName =
          `${p.clientFirstName} ${p.clientLastName}`.trim() ||
          "(unnamed client)";
        const total = totalFor(p.id);
        const draftTotal = draftTotalFor(p.id);
        const submittedTotal = submittedTotalFor(p.id);
        const list = projectBills(p.id);
        return (
          <div key={p.id} className="rounded-md border border-border bg-card">
            <button
              type="button"
              onClick={() => {
                setExpandedId(expanded ? null : p.id);
                setError(null);
                setDraft({
                  date: "",
                  amount: "",
                  contractorId: "",
                  activityName: "",
                  unit: "meter",
                  billTypeId: "",
                  notes: "",
                });
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-muted/40 rounded-t-md"
            >
              <span className="flex items-center gap-3 min-w-0">
                {code && (
                  <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted shrink-0">
                    {code}
                  </span>
                )}
                <span className="text-sm font-medium truncate">
                  {fullName}
                </span>
              </span>
              <span className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-muted-foreground">
                  Submitted:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {submittedTotal.toFixed(2)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  Draft:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {draftTotal.toFixed(2)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  Bills:{" "}
                  <span className="font-medium tabular-nums text-foreground">
                    {total.toFixed(2)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {expanded ? "▾" : "▸"}
                </span>
              </span>
            </button>
            {expanded && (
              <div className="border-t border-border p-3 space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                          setNewBillFor(p.id);
                      setNewBillTab("paymentCert");
                      setDraft({
                        date: "",
                        amount: "",
                        contractorId: "",
                        activityName: "",
                        billTypeId: "",
                        unit: "meter",
                        notes: "",
                      });
                    }}
                    className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background"
                  >
                    + Add new bill
                  </button>
                </div>

                <div className="border border-border rounded overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium w-28">
                          Date
                        </th>
                        <th className="text-left px-3 py-2 font-medium">
                          Contractor
                        </th>
                        <th className="text-left px-3 py-2 font-medium">
                          Bill Type
                        </th>
                        <th className="text-right px-3 py-2 font-medium w-28">
                          Amount
                        </th>
                        <th className="text-left px-3 py-2 font-medium">
                          Notes
                        </th>
                        <th className="px-3 py-2 w-20"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-3 py-4 text-center text-muted-foreground"
                          >
                            No bills yet.
                          </td>
                        </tr>
                      ) : (
                        list.map((b) => (
                        <Fragment key={b.id}>
                          <tr className="border-t border-border">
                            <td className="px-3 py-2">{b.date}</td>
                            <td className="px-3 py-2">
                              {contractorName(b.contractorId)}
                            </td>
                            <td className="px-3 py-2">
                              {billTypeName(b.billTypeId)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {Number(b.amount || 0).toFixed(2)}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                {b.status && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                      b.status === "submitted"
                                        ? "bg-foreground text-background"
                                        : "bg-muted text-muted-foreground"
                                    }`}
                                  >
                                    {b.status}
                                  </span>
                                )}
                                <span className="truncate">{b.notes}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex gap-1 justify-end">
                                {b.status === "submitted" && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void (async () => {
                                          const meta: BillPrintMeta = {
                                            billId: b.id,
                                            billDate: b.date,
                                            contractorName: contractorName(
                                              b.contractorId,
                                            ),
                                            billTypeName: billTypeName(
                                              b.billTypeId,
                                            ),
                                            projectName: fullName,
                                          };
                                          try {
                                            const sig = await buildSignatureMeta(
                                              b.id,
                                              b.date,
                                            );
                                            Object.assign(meta, sig);
                                          } catch {
                                            // ignore signature errors, still preview
                                          }
                                          await viewBillPdf(b.payload ?? {}, meta);
                                        })()
                                      }
                                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                                    >
                                      View
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void (async () => {
                                          const meta: BillPrintMeta = {
                                            billId: b.id,
                                            billDate: b.date,
                                            contractorName: contractorName(
                                              b.contractorId,
                                            ),
                                            billTypeName: billTypeName(
                                              b.billTypeId,
                                            ),
                                            projectName: fullName,
                                          };
                                          try {
                                            const sig = await buildSignatureMeta(
                                              b.id,
                                              b.date,
                                            );
                                            Object.assign(meta, sig);
                                          } catch {
                                            // ignore signature errors, still print
                                          }
                                          await downloadBillPdf(
                                            b.payload ?? {},
                                            meta,
                                            `bill-${b.date || b.id}.pdf`,
                                          );
                                        })()
                                      }
                                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                                    >
                                      PDF
                                    </button>
                                  </>
                                )}
                                {b.status === "submitted" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedApprovalsId((cur) =>
                                        cur === b.id ? null : b.id,
                                      )
                                    }
                                    className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                                  >
                                    {expandedApprovalsId === b.id
                                      ? "Hide Approvals"
                                      : "Approvals"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditBill(b)}
                                  className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeBill(b.id)}
                                  className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                          {expandedApprovalsId === b.id && (
                            <tr key={`${b.id}_approvals`}>
                              <td colSpan={6} className="px-3 py-2 bg-muted/20">
                                <BillApprovalsPanel billId={b.id} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                        ))
                      )}
                      {list.length > 0 && (
                        <>
                          <tr className="border-t border-border bg-muted/30">
                            <td
                              className="px-3 py-2 text-muted-foreground"
                              colSpan={3}
                            >
                              Draft Total
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                              {draftTotal.toFixed(2)}
                            </td>
                            <td colSpan={2}></td>
                          </tr>
                          <tr className="border-t border-border bg-muted/30">
                            <td
                              className="px-3 py-2 text-muted-foreground"
                              colSpan={3}
                            >
                              Submitted Total
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                              {submittedTotal.toFixed(2)}
                            </td>
                            <td colSpan={2}></td>
                          </tr>
                          <tr className="border-t border-border bg-muted/40">
                            <td
                              className="px-3 py-2 font-medium"
                              colSpan={3}
                            >
                              Total
                            </td>
                            <td className="px-3 py-2 text-right font-medium tabular-nums">
                              {total.toFixed(2)}
                            </td>
                            <td colSpan={2}></td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {newBillFor && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex">
          <div className="bg-card border border-border w-full h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="text-sm font-medium">
                {editingBillId ? "Edit Bill" : "New Bill"}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewBillFor(null);
                  resetNewBill();
                }}
                className="text-xs px-2 py-1 rounded border border-border hover:bg-muted"
              >
                Close
              </button>
            </div>
            <div className="flex gap-1 px-4 pt-3 border-b border-border">
              {(
                [
                  ["service", "Service Form"],
                  ["paymentCert", "Payment Certificate"],
                  ["bill", "Bill"],
                  ["measurements", "Measurements"],
                  ["workOrder", "Work Order"],
                ] as [typeof newBillTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNewBillTab(key)}
                  className={`px-3 py-1.5 text-xs rounded-t-md border-b-2 ${
                    newBillTab === key
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-auto min-h-[300px]">
              {newBillTab === "service" ? (
                <div className="p-6 text-xs text-muted-foreground">
                  Service form — to be defined.
                </div>
              ) : newBillTab === "paymentCert" ? (
                <div className="p-6 flex flex-col gap-4">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newBillFor) return;
                        await addBill(newBillFor, "draft");
                        setNewBillFor(null);
                      }}
                      className="text-sm px-4 py-2 rounded-md border border-border bg-background hover:bg-muted"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newBillFor) return;
                        await addBill(newBillFor, "submitted");
                        setNewBillFor(null);
                      }}
                      className="text-sm px-4 py-2 rounded-md border border-foreground bg-foreground text-background hover:opacity-90"
                    >
                      Submit
                    </button>
                  </div>
                  {error && <p className="text-xs text-red-600">{error}</p>}
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentCertConfig(
                          JSON.parse(JSON.stringify(DEFAULT_PC_CONFIG)),
                        )
                      }
                      className="text-xs px-3 py-1 rounded-md border border-border bg-background hover:bg-muted"
                    >
                      Reset to sample
                    </button>
                  </div>
                  <PaymentCertEditor
                    value={paymentCertConfig}
                    onChange={setPaymentCertConfig}
                  />
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Internal Notes
                    </span>
                    <textarea
                      rows={4}
                      value={paymentCertNotes}
                      onChange={(e) => setPaymentCertNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-sm resize-y"
                      placeholder="Internal notes (not printed on the certificate)…"
                    />
                  </label>
                </div>
              ) : newBillTab === "measurements" ? (
                <MeasurementsTab
                  value={measurementsData}
                  onChange={setMeasurementsData}
                />
              ) : newBillTab === "bill" ? (
                <BillFormTab
                  billTypes={billTypes}
                  contractors={contractors}
                  activities={activities}
                  draft={draft}
                  setDraft={setDraft}
                  billData={billData}
                  setBillData={setBillData}
                  measurements={measurementsData}
                />
              ) : (
                <div className="p-6 flex flex-col gap-4">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Work Order Notes
                    </span>
                    <textarea
                      rows={12}
                      value={workOrderNotes}
                      onChange={(e) => setWorkOrderNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-border bg-background text-sm resize-y"
                      placeholder="Work order details…"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BillFormTab({
  billTypes,
  contractors,
  activities,
  draft,
  setDraft,
  billData,
  setBillData,
  measurements,
}: {
  billTypes: { id: string; name: string }[];
  contractors: ContractorLite[];
  activities: ActivityLite[];
  draft: {
    date: string;
    amount: string;
    contractorId: string;
    activityName: string;
    billTypeId: string;
    unit: "meter" | "feet";
    notes: string;
  };
  setDraft: React.Dispatch<React.SetStateAction<typeof draft>>;
  billData: BillData;
  setBillData: React.Dispatch<React.SetStateAction<BillData>>;
  measurements: MeasurementsData;
}) {
  const fieldCls =
    "h-9 px-2 rounded border border-border bg-background text-sm w-full";
  const gstStates = useGstStates();
  const [companies, setCompanies] = useState<
    { id: string; name: string; data: Record<string, unknown> }[]
  >([]);
  const [selectedBillToId, setSelectedBillToId] = useState("");
  useEffect(() => {
    fetch(`${API_BASE}companies`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        setCompanies(
          rows.map((d: Record<string, unknown>) => ({
            id: String(d.id ?? ""),
            name: String(d.name ?? ""),
            data: d,
          })),
        );
      })
      .catch(() => {});
  }, []);

  // GST split: same state as the Bill-to entity → CGST + SGST; different
  // state → IGST only. If either side has no state recorded we keep the
  // CGST + SGST default.
  const selectedContractor = contractors.find(
    (c) => c.id === draft.contractorId,
  );
  const contractorStateNorm = (selectedContractor?.state || "")
    .trim()
    .toLowerCase();
  const entityStateNorm = (billData.billTo.state || "").trim().toLowerCase();
  const interState =
    !!contractorStateNorm &&
    !!entityStateNorm &&
    contractorStateNorm !== entityStateNorm;

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Ship to Party
          </span>
          <select
            value={selectedBillToId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedBillToId(id);
              if (!id) return;
              const c = companies.find((x) => x.id === id);
              if (!c) return;
              const d = c.data;
              const gstin = String(d.gstNo ?? "");
              const m = lookupStateByGst(gstin, gstStates);
              setBillData((prev) => ({
                ...prev,
                header: {
                  ...prev.header,
                  state: m?.name ?? String(d.state ?? ""),
                },
                billTo: {
                  name: String(d.name ?? ""),
                  address: String(d.address ?? ""),
                  pincode: String(d.pincode ?? ""),
                  gstin,
                  state: m?.name ?? String(d.state ?? ""),
                  code: m?.code ?? "",
                },
              }));
            }}
            className={fieldCls}
          >
            <option value="">Select bill to party…</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 flex-1 min-w-[160px]">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Bill Type
          </span>
          <select
            value={draft.billTypeId}
            onChange={(e) =>
              setDraft((d) => ({ ...d, billTypeId: e.target.value }))
            }
            className={fieldCls}
          >
            <option value="">Select bill type…</option>
            {billTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 flex-1 min-w-[180px]">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Contractor Activity
          </span>
          <select
            value={draft.activityName}
            onChange={(e) => {
              const name = e.target.value;
              setDraft((d) => {
                const stillMatches =
                  !d.contractorId ||
                  !name ||
                  contractors.some(
                    (c) => c.id === d.contractorId && c.activity === name,
                  );
                return {
                  ...d,
                  activityName: name,
                  contractorId: stillMatches ? d.contractorId : "",
                };
              });
            }}
            className={fieldCls}
          >
            <option value="">All activities</option>
            {activities.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Contractor
          </span>
          <select
            value={draft.contractorId}
            onChange={(e) => {
              const id = e.target.value;
              setDraft((d) => ({ ...d, contractorId: id }));
              if (!id) return;
              fetch(`${API_BASE}contractors`)
                .then((r) => (r.ok ? r.json() : []))
                .then((rows) => {
                  if (!Array.isArray(rows)) return;
                  const c = rows.find(
                    (r: Record<string, unknown>) => r.id === id,
                  );
                  if (!c) return;
                  setBillData((prev) => ({
                    ...prev,
                    header: { ...prev.header, state: String(c.state ?? "") },
                    shipTo: {
                      name: String(c.name ?? ""),
                      address: String(c.address ?? ""),
                      pincode: String(c.pincode ?? ""),
                      gstin: String(c.gstNo ?? ""),
                      state: String(c.state ?? ""),
                      code: String(c.gstNo ?? "").slice(0, 2),
                    },
                    bank: {
                      name: String(c.bankAccountName ?? ""),
                      acNo: String(c.bankAccountNo ?? ""),
                      ifsc: String(c.bankIfsc ?? ""),
                      bank: String(c.bankName ?? ""),
                      branch: String(c.bankBranch ?? ""),
                    },
                  }));
                })
                .catch(() => {});
            }}
            className={fieldCls}
          >
            <option value="">Select contractor…</option>
            {contractors
              .filter(
                (c) => !draft.activityName || c.activity === draft.activityName,
              )
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 w-[180px]">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Unit
          </span>
          <div className="inline-flex rounded border border-border overflow-hidden h-9">
            {(["meter", "feet"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, unit: u }))}
                className={`flex-1 text-sm px-3 capitalize ${
                  draft.unit === u
                    ? "bg-foreground text-background"
                    : "bg-background hover:bg-muted"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </label>
      </div>

      <BillInvoiceForm
        value={billData}
        onChange={setBillData}
        measurements={measurements}
        unit={draft.unit}
        interState={interState}
      />
    </div>
  );
}

type InvoiceItem = {
  id: string;
  description: string;
  hsn: string;
  uom: string;
  qty: string;
  rate: string;
  cgstPct: string;
  sgstPct: string;
};

function makeInvoiceItem(): InvoiceItem {
  return {
    id: `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    description: "",
    hsn: "",
    uom: "",
    qty: "",
    rate: "",
    cgstPct: "9",
    sgstPct: "9",
  };
}

function numberToWordsIN(n: number): string {
  if (!Number.isFinite(n)) return "";
  const a = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const b = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  function two(num: number): string {
    if (num < 20) return a[num];
    return (b[Math.floor(num / 10)] + (num % 10 ? " " + a[num % 10] : "")).trim();
  }
  function three(num: number): string {
    const h = Math.floor(num / 100);
    const r = num % 100;
    let s = "";
    if (h) s += a[h] + " Hundred";
    if (r) s += (s ? " " : "") + two(r);
    return s;
  }
  const intPart = Math.floor(n);
  if (intPart === 0) return "Zero";
  let num = intPart;
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundreds = num;
  let out = "";
  if (crore) out += two(crore) + " Crore ";
  if (lakh) out += two(lakh) + " Lakh ";
  if (thousand) out += two(thousand) + " Thousand ";
  if (hundreds) out += three(hundreds);
  return out.trim();
}

type PartyBank = {
  name: string;
  acNo: string;
  ifsc: string;
  bank: string;
  branch: string;
};

type PartyOption = {
  id: string;
  label: string;
  fill: {
    name: string;
    address: string;
    pincode: string;
    gstin: string;
    state: string;
    code: string;
  };
  bank?: PartyBank;
};

type BillHeader = {
  invoiceNo: string;
  invoiceDate: string;
  reverseCharge: string;
  state: string;
};
type PartyValue = {
  name: string;
  address: string;
  pincode: string;
  gstin: string;
  state: string;
  code: string;
};
type BankDetails = {
  name: string;
  acNo: string;
  ifsc: string;
  bank: string;
  branch: string;
};
export type BillData = {
  header: BillHeader;
  billTo: PartyValue;
  shipTo: PartyValue;
  items: InvoiceItem[];
  bank: BankDetails;
};

const EMPTY_PARTY: PartyValue = {
  name: "",
  address: "",
  pincode: "",
  gstin: "",
  state: "",
  code: "",
};

export function makeEmptyBillData(): BillData {
  return {
    header: { invoiceNo: "", invoiceDate: "", reverseCharge: "N", state: "" },
    billTo: { ...EMPTY_PARTY },
    shipTo: { ...EMPTY_PARTY },
    items: [makeInvoiceItem()],
    bank: { name: "", acNo: "", ifsc: "", bank: "", branch: "" },
  };
}

function BillInvoiceForm({
  value,
  onChange,
  measurements,
  unit,
  interState,
}: {
  value: BillData;
  onChange: (v: BillData) => void;
  measurements: MeasurementsData;
  unit: "meter" | "feet";
  interState: boolean;
}) {
  const header = value.header;
  const billTo = value.billTo;
  const shipTo = value.shipTo;
  const items = value.items;
  const bank = value.bank;
  const setHeader = (updater: (h: BillHeader) => BillHeader) =>
    onChange({ ...value, header: updater(value.header) });
  const setBillTo = (v: PartyValue) => onChange({ ...value, billTo: v });
  const setShipTo = (v: PartyValue) => onChange({ ...value, shipTo: v });
  const setItems = (updater: (p: InvoiceItem[]) => InvoiceItem[]) =>
    onChange({ ...value, items: updater(value.items) });
  const setBank = (
    next: BankDetails | ((b: BankDetails) => BankDetails),
  ) =>
    onChange({
      ...value,
      bank: typeof next === "function" ? (next as (b: BankDetails) => BankDetails)(value.bank) : next,
    });

  // Note: the measurements → items derivation lives in the parent <Finance>
  // component. Keeping it there means tab-switching (which unmounts and
  // remounts this form) no longer wipes the items list. See the matching
  // useEffect near setBillData in <Finance>.

  function patchItem(id: string, patch: Partial<InvoiceItem>) {
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function removeItem(id: string) {
    setItems((prev) =>
      prev.length === 1 ? [makeInvoiceItem()] : prev.filter((r) => r.id !== id),
    );
  }

  const calc = items.map((it) => {
    const qty = num(it.qty);
    const rate = num(it.rate);
    const amount = qty * rate;
    const taxable = amount;
    const cgstPct = num(it.cgstPct);
    const sgstPct = num(it.sgstPct);
    if (interState) {
      const igstPct = cgstPct + sgstPct;
      const igst = (taxable * igstPct) / 100;
      return { amount, taxable, cgst: 0, sgst: 0, igst, total: taxable + igst };
    }
    const cgst = (taxable * cgstPct) / 100;
    const sgst = (taxable * sgstPct) / 100;
    return { amount, taxable, cgst, sgst, igst: 0, total: taxable + cgst + sgst };
  });

  const totalBeforeTax = calc.reduce((s, c) => s + c.taxable, 0);
  const totalCgst = calc.reduce((s, c) => s + c.cgst, 0);
  const totalSgst = calc.reduce((s, c) => s + c.sgst, 0);
  const totalIgst = calc.reduce((s, c) => s + c.igst, 0);
  const totalTax = totalCgst + totalSgst + totalIgst;
  const grandTotal = totalBeforeTax + totalTax;

  const cell =
    "px-2 py-1 border border-border bg-background text-[12px] outline-none focus:bg-muted/40 w-full";
  const cellNum = cell + " text-right tabular-nums";
  const labelCls = "text-[10px] uppercase tracking-wider text-muted-foreground";
  const inp =
    "w-full px-2 py-1 text-[12px] rounded border border-border bg-background outline-none focus:ring-1 focus:ring-ring";

  return (
    <div className="border border-border rounded-md bg-card overflow-hidden">
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 p-3 border-b border-border">
        <label className="flex items-center gap-2">
          <span className={labelCls + " w-32 shrink-0"}>Invoice No</span>
          <input
            value={header.invoiceNo}
            onChange={(e) =>
              setHeader((h) => ({ ...h, invoiceNo: e.target.value }))
            }
            className={inp}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className={labelCls + " w-32 shrink-0"}>Invoice Date</span>
          <input
            type="date"
            value={header.invoiceDate}
            onChange={(e) =>
              setHeader((h) => ({ ...h, invoiceDate: e.target.value }))
            }
            className={inp}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className={labelCls + " w-32 shrink-0"}>Reverse Charge</span>
          <select
            value={header.reverseCharge}
            onChange={(e) =>
              setHeader((h) => ({ ...h, reverseCharge: e.target.value }))
            }
            className={inp}
          >
            <option value="N">N</option>
            <option value="Y">Y</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className={labelCls + " w-32 shrink-0"}>State</span>
          <input
            value={header.state}
            onChange={(e) =>
              setHeader((h) => ({ ...h, state: e.target.value }))
            }
            className={inp}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 border-b border-border">
        <PartyBlock
          title="Ship to Party"
          value={billTo}
          onChange={setBillTo}
        />
        <div className="border-l border-border">
          <PartyBlock
            title="Bill to Party"
            value={shipTo}
            onChange={setShipTo}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12px]">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="border border-border px-2 py-1 w-10">S.No</th>
              <th className="border border-border px-2 py-1 text-left">
                Job Code
              </th>
              <th className="border border-border px-2 py-1 w-20">HSN Code</th>
              <th className="border border-border px-2 py-1 w-16">UOM</th>
              <th className="border border-border px-2 py-1 w-16">Qty</th>
              <th className="border border-border px-2 py-1 w-20">Rate</th>
              <th className="border border-border px-2 py-1 w-24">Amount</th>
              <th className="border border-border px-2 py-1 w-24">
                Taxable Value
              </th>
              {interState ? (
                <>
                  <th className="border border-border px-2 py-1 w-14">IGST %</th>
                  <th className="border border-border px-2 py-1 w-24">IGST Amt</th>
                </>
              ) : (
                <>
                  <th className="border border-border px-2 py-1 w-14">CGST %</th>
                  <th className="border border-border px-2 py-1 w-24">CGST Amt</th>
                  <th className="border border-border px-2 py-1 w-14">SGST %</th>
                  <th className="border border-border px-2 py-1 w-24">SGST Amt</th>
                </>
              )}
              <th className="border border-border px-2 py-1 w-24">Total</th>
              <th className="border border-border px-2 py-1 w-8"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const c = calc[i];
              return (
                <tr key={it.id}>
                  <td className="border border-border px-2 py-1 text-center">
                    {i + 1}
                  </td>
                  <td className="border border-border p-0">
                    <input
                      value={it.description}
                      onChange={(e) =>
                        patchItem(it.id, { description: e.target.value })
                      }
                      className={cell}
                    />
                  </td>
                  <td className="border border-border p-0">
                    <input
                      value={it.hsn}
                      onChange={(e) => patchItem(it.id, { hsn: e.target.value })}
                      className={cell}
                    />
                  </td>
                  <td className="border border-border p-0">
                    <input
                      value={it.uom}
                      onChange={(e) => patchItem(it.id, { uom: e.target.value })}
                      className={cell}
                    />
                  </td>
                  <td className="border border-border p-0">
                    <input
                      value={it.qty}
                      onChange={(e) => patchItem(it.id, { qty: e.target.value })}
                      className={cellNum}
                    />
                  </td>
                  <td className="border border-border p-0">
                    <input
                      value={it.rate}
                      onChange={(e) =>
                        patchItem(it.id, { rate: e.target.value })
                      }
                      className={cellNum}
                    />
                  </td>
                  <td className="border border-border px-2 py-1 text-right tabular-nums">
                    {c.amount ? c.amount.toFixed(2) : ""}
                  </td>
                  <td className="border border-border px-2 py-1 text-right tabular-nums">
                    {c.taxable ? c.taxable.toFixed(2) : ""}
                  </td>
                  {interState ? (
                    <>
                      <td className="border border-border p-0">
                        <input
                          value={String(
                            (num(it.cgstPct) + num(it.sgstPct)) || "",
                          )}
                          onChange={(e) => {
                            const v = num(e.target.value);
                            const half = (v / 2).toString();
                            patchItem(it.id, { cgstPct: half, sgstPct: half });
                          }}
                          className={cellNum}
                        />
                      </td>
                      <td className="border border-border px-2 py-1 text-right tabular-nums">
                        {c.igst ? c.igst.toFixed(2) : ""}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="border border-border p-0">
                        <input
                          value={it.cgstPct}
                          onChange={(e) =>
                            patchItem(it.id, { cgstPct: e.target.value })
                          }
                          className={cellNum}
                        />
                      </td>
                      <td className="border border-border px-2 py-1 text-right tabular-nums">
                        {c.cgst ? c.cgst.toFixed(2) : ""}
                      </td>
                      <td className="border border-border p-0">
                        <input
                          value={it.sgstPct}
                          onChange={(e) =>
                            patchItem(it.id, { sgstPct: e.target.value })
                          }
                          className={cellNum}
                        />
                      </td>
                      <td className="border border-border px-2 py-1 text-right tabular-nums">
                        {c.sgst ? c.sgst.toFixed(2) : ""}
                      </td>
                    </>
                  )}
                  <td className="border border-border px-2 py-1 text-right tabular-nums font-medium">
                    {c.total ? c.total.toFixed(2) : ""}
                  </td>
                  <td className="border border-border px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2 px-3 py-2 border-y border-border">
        <button
          type="button"
          onClick={() => setItems((p) => [...p, makeInvoiceItem()])}
          className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted"
        >
          + Add row
        </button>
        <button
          type="button"
          onClick={() => setItems(() => [makeInvoiceItem()])}
          className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted"
        >
          Clear all
        </button>
      </div>

      <div className="grid grid-cols-2 gap-0">
        <div className="p-3 border-r border-border">
          <div className={labelCls + " mb-1"}>Total Invoice Amount in Words</div>
          <div className="text-xs italic min-h-[40px] px-2 py-1 rounded border border-border bg-background">
            {grandTotal > 0
              ? `Rupees ${numberToWordsIN(Math.round(grandTotal))} Only`
              : ""}
          </div>

          <div className={labelCls + " mt-4 mb-2"}>Bank Details</div>
          <div className="grid grid-cols-[80px_1fr] gap-y-1 gap-x-2 text-xs">
            {(
              [
                ["NAME", "name"],
                ["A/C NO", "acNo"],
                ["IFSC", "ifsc"],
                ["BANK", "bank"],
                ["BRANCH", "branch"],
              ] as [string, keyof typeof bank][]
            ).map(([lbl, key]) => (
              <Fragment key={key}>
                <span className="text-muted-foreground self-center">{lbl}</span>
                <input
                  value={bank[key]}
                  onChange={(e) =>
                    setBank((b) => ({ ...b, [key]: e.target.value }))
                  }
                  className={inp}
                />
              </Fragment>
            ))}
          </div>
        </div>
        <div className="p-3 flex flex-col gap-1 text-xs">
          <SummaryRow label="Total Amount before Tax" value={totalBeforeTax} />
          {interState ? (
            <SummaryRow label="Add: IGST" value={totalIgst} />
          ) : (
            <>
              <SummaryRow label="Add: CGST" value={totalCgst} />
              <SummaryRow label="Add: SGST" value={totalSgst} />
            </>
          )}
          <SummaryRow label="Total Tax Amount" value={totalTax} />
          <SummaryRow
            label="Total Amount after Tax"
            value={grandTotal}
            bold
          />
          <div className="flex justify-between border-t border-border mt-2 pt-2 text-muted-foreground">
            <span>GST on Reverse Charge</span>
            <span>{header.reverseCharge === "Y" ? "Yes" : "No"}</span>
          </div>
          <div className="mt-auto pt-6 text-right text-muted-foreground italic">
            Authorised signatory
          </div>
        </div>
      </div>
    </div>
  );
}

function PartyBlock({
  title,
  value,
  onChange,
  options,
  optionLabel = "Select",
  onSelectOption,
}: {
  title: string;
  value: {
    name: string;
    address: string;
    pincode: string;
    gstin: string;
    state: string;
    code: string;
  };
  onChange: (v: typeof value) => void;
  options?: PartyOption[];
  optionLabel?: string;
  onSelectOption?: (opt: PartyOption | null) => void;
}) {
  const inp =
    "w-full px-2 py-1 text-[12px] rounded border border-border bg-background outline-none focus:ring-1 focus:ring-ring";
  const gstStates = useGstStates();
  const [selectedId, setSelectedId] = useState("");
  return (
    <div className="p-3 flex flex-col gap-2">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
        {title}
      </div>
      {options && (
        <select
          value={selectedId}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedId(id);
            const opt = options.find((o) => o.id === id) ?? null;
            if (opt) onChange(opt.fill);
            onSelectOption?.(opt);
          }}
          className={inp}
        >
          <option value="">— {optionLabel} —</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      <input
        placeholder="Name"
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        className={inp}
      />
      <textarea
        rows={2}
        placeholder="Address"
        value={value.address}
        onChange={(e) => onChange({ ...value, address: e.target.value })}
        className={inp + " resize-y"}
      />
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground w-[50px]">
          Pincode
        </span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="6 digits"
          value={value.pincode}
          onChange={(e) =>
            onChange({
              ...value,
              pincode: e.target.value.replace(/[^0-9]/g, "").slice(0, 6),
            })
          }
          className={inp + " w-[110px] font-mono tracking-wider"}
        />
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {value.pincode.length}/6
        </span>
      </div>
      <GstNoField
        value={value.gstin}
        onChange={(v) => {
          const next = { ...value, gstin: v };
          const m = lookupStateByGst(v, gstStates);
          if (m) {
            next.state = m.name;
            next.code = m.code;
          }
          onChange(next);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          placeholder="State"
          value={value.state}
          onChange={(e) => onChange({ ...value, state: e.target.value })}
          className={inp}
        />
        <input
          placeholder="Code"
          value={value.code}
          onChange={(e) => onChange({ ...value, code: e.target.value })}
          className={inp}
        />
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
      className={`flex justify-between px-2 py-1 rounded ${
        bold ? "bg-muted/40 font-semibold" : ""
      }`}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value ? value.toFixed(2) : "0.00"}</span>
    </div>
  );
}

type MeasurementRow = {
  id: string;
  jobCode: string;
  floor: string;
  spaceName: string;
  typ: string;
  nos: string;
  length: string;
  width: string;
  height: string;
  remarks: string;
};

function makeMeasurementRow(): MeasurementRow {
  return {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    jobCode: "",
    floor: "",
    spaceName: "",
    typ: "",
    nos: "",
    length: "",
    width: "",
    height: "",
    remarks: "",
  };
}

function num(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function computeQty(r: MeasurementRow): {
  meterQty: number;
  meterUnit: string;
  footQty: number;
  footUnit: string;
} {
  const typ = num(r.typ) || 1;
  const nos = num(r.nos) || 1;
  const dims: number[] = [];
  if (num(r.length) > 0) dims.push(num(r.length));
  if (num(r.width) > 0) dims.push(num(r.width));
  if (num(r.height) > 0) dims.push(num(r.height));
  if (dims.length === 0) {
    const q = num(r.typ) * (num(r.nos) || 0) || num(r.nos) || num(r.typ) || 0;
    return { meterQty: q, meterUnit: "Nos", footQty: q, footUnit: "Nos" };
  }
  const product = dims.reduce((a, b) => a * b, 1);
  const meterQty = typ * nos * product;
  const meterUnit = dims.length === 1 ? "Rmt" : dims.length === 2 ? "Sqm" : "Cum";
  const conv = dims.length === 1 ? 3.28084 : dims.length === 2 ? 10.7639 : 35.3147;
  const footUnit = dims.length === 1 ? "Rft" : dims.length === 2 ? "Sft" : "Cft";
  return { meterQty, meterUnit, footQty: meterQty * conv, footUnit };
}

function fmt(n: number): string {
  if (!n) return "";
  return n.toFixed(2);
}

const DEFAULT_HEADERS = [
  "SL.No",
  "Job Code",
  "Des1",
  "Des2",
  "Typ",
  "Nos",
  "Length",
  "Width",
  "Height",
  "Unit",
  "Qty/Meter",
  "Unit",
  "Qty/Foot",
  "Remarks",
];
const HEADER_WIDTHS = [
  "w-12",
  "min-w-[180px]",
  "w-20",
  "w-28",
  "w-14",
  "w-14",
  "w-20",
  "w-20",
  "w-20",
  "w-14",
  "w-20",
  "w-14",
  "w-20",
  "w-20",
];

export type MeasurementsData = {
  headers: string[];
  rows: MeasurementRow[];
};

export function makeEmptyMeasurements(): MeasurementsData {
  return { headers: DEFAULT_HEADERS, rows: [makeMeasurementRow()] };
}

function MeasurementsTab({
  value,
  onChange,
}: {
  value: MeasurementsData;
  onChange: (v: MeasurementsData) => void;
}) {
  const rows = value.rows;
  const headers = value.headers;
  const setRows = (updater: (p: MeasurementRow[]) => MeasurementRow[]) =>
    onChange({ ...value, rows: updater(value.rows) });
  const setHeaders = (updater: (p: string[]) => string[]) =>
    onChange({ ...value, headers: updater(value.headers) });

  function update(id: string, patch: Partial<MeasurementRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function remove(id: string) {
    setRows((prev) =>
      prev.length === 1 ? [makeMeasurementRow()] : prev.filter((r) => r.id !== id),
    );
  }

  function addRow() {
    setRows((prev) => [...prev, makeMeasurementRow()]);
  }

  const inputCls =
    "w-full bg-transparent px-1.5 py-1 text-[12px] outline-none focus:bg-muted/40 rounded";
  const numCls = inputCls + " text-right";

  return (
    <div className="p-3">
      <div className="overflow-x-auto border border-border rounded-md">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-muted/40 text-muted-foreground">
              {headers.map((label, i) => (
                <th
                  key={i}
                  className={`${HEADER_WIDTHS[i]} text-left font-medium px-1 py-1 border-b border-border whitespace-nowrap`}
                >
                  <input
                    value={label}
                    onChange={(e) =>
                      setHeaders((prev) =>
                        prev.map((h, idx) => (idx === i ? e.target.value : h)),
                      )
                    }
                    className="w-full bg-transparent px-1.5 py-1 text-[12px] font-medium text-muted-foreground outline-none focus:bg-background/60 rounded"
                  />
                </th>
              ))}
              <th className="w-8 border-b border-border" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const q = computeQty(r);
              return (
                <tr
                  key={r.id}
                  className="border-b border-border last:border-b-0 align-top"
                >
                  <td className="px-2 py-1 text-center text-muted-foreground">
                    {idx + 1}
                  </td>
                  <td className="px-1 py-1">
                    <textarea
                      rows={1}
                      value={r.jobCode}
                      onChange={(e) =>
                        update(r.id, { jobCode: e.target.value })
                      }
                      className={inputCls + " resize-y min-h-[28px]"}
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.floor}
                      onChange={(e) => update(r.id, { floor: e.target.value })}
                      className={inputCls}
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.spaceName}
                      onChange={(e) =>
                        update(r.id, { spaceName: e.target.value })
                      }
                      className={inputCls}
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.typ}
                      onChange={(e) => update(r.id, { typ: e.target.value })}
                      className={numCls}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.nos}
                      onChange={(e) => update(r.id, { nos: e.target.value })}
                      className={numCls}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.length}
                      onChange={(e) =>
                        update(r.id, { length: e.target.value })
                      }
                      className={numCls}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.width}
                      onChange={(e) => update(r.id, { width: e.target.value })}
                      className={numCls}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.height}
                      onChange={(e) =>
                        update(r.id, { height: e.target.value })
                      }
                      className={numCls}
                      inputMode="decimal"
                    />
                  </td>
                  <td className="px-2 py-1 text-muted-foreground text-[11px]">
                    {q.meterUnit}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">
                    {fmt(q.meterQty)}
                  </td>
                  <td className="px-2 py-1 text-muted-foreground text-[11px]">
                    {q.footUnit}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">
                    {fmt(q.footQty)}
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.remarks}
                      onChange={(e) =>
                        update(r.id, { remarks: e.target.value })
                      }
                      className={inputCls}
                    />
                  </td>
                  <td className="px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => remove(r.id)}
                      className="text-muted-foreground hover:text-destructive text-sm leading-none"
                      title="Remove row"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex justify-between items-center">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={addRow}
            className="text-xs px-3 py-1.5 rounded border border-border hover:bg-muted"
          >
            + Add row
          </button>
          <button
            type="button"
            onClick={() => setRows(() => [makeMeasurementRow()])}
            className="text-xs px-3 py-1.5 rounded border border-border hover:bg-muted text-muted-foreground"
          >
            Clear all
          </button>
        </div>
        <div className="text-[11px] text-muted-foreground">
          Qty auto-calculated · 1 m = 3.281 ft · 1 sqm = 10.764 sft · 1 cum =
          35.315 cft
        </div>
      </div>
    </div>
  );
}

export function ContractorBillTypesMaster() {
  const [rows, setRows] = useState<{ id: string; name: string }[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function load() {
    const r = await fetch(`${API_BASE}contractor-bill-types`);
    if (r.ok) setRows(await r.json());
  }

  useEffect(() => {
    void load();
  }, []);

  async function add() {
    const n = name.trim();
    if (!n) return;
    const id = `cbt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await fetch(`${API_BASE}contractor-bill-types`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, name: n }),
    });
    setName("");
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const n = editName.trim();
    if (!n) return;
    await fetch(`${API_BASE}contractor-bill-types/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setEditingId(null);
    setEditName("");
    await load();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}contractor-bill-types/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setEditName("");
    }
    await load();
  }

  return (
    <div className="space-y-3">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        Bill Types
      </div>
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void add();
          }}
          placeholder="e.g. Material, Labour, Advance"
          className="flex-1 h-8 px-2 rounded border border-border bg-background text-xs"
        />
        <button
          type="button"
          onClick={() => void add()}
          disabled={!name.trim()}
          className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
        >
          Add
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No bill types yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5"
            >
              {editingId === r.id ? (
                <>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveEdit();
                      if (e.key === "Escape") {
                        setEditingId(null);
                        setEditName("");
                      }
                    }}
                    className="flex-1 h-7 px-2 rounded border border-border bg-background text-xs"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => void saveEdit()}
                    className="text-xs px-2 py-1 rounded border border-border hover:bg-muted"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditName("");
                    }}
                    className="text-xs px-2 py-1 rounded border border-border hover:bg-muted"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm">{r.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(r.id);
                      setEditName(r.name);
                    }}
                    className="text-xs px-2 py-1 rounded border border-border hover:bg-muted"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(r.id)}
                    className="text-xs px-2 py-1 rounded border border-border text-destructive hover:bg-muted"
                  >
                    Delete
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const DEFAULT_GST_STATES: { code: string; name: string }[] = [
  { code: "01", name: "Jammu & Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "25", name: "Daman & Diu" },
  { code: "26", name: "Dadra & Nagar Haveli" },
  { code: "27", name: "Maharashtra" },
  { code: "28", name: "Andhra Pradesh (Old)" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman & Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh (New)" },
  { code: "38", name: "Ladakh" },
];

const GST_STATES_KEY = "xx.gstStates.v1";

export function GstStatesMaster() {
  const [rows, setRows] = useState<{ code: string; name: string }[]>(() => {
    try {
      const raw = localStorage.getItem(GST_STATES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_GST_STATES;
  });
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(GST_STATES_KEY, JSON.stringify(rows));
    } catch {
      // ignore
    }
  }, [rows]);

  function patch(idx: number, p: Partial<{ code: string; name: string }>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...p } : r)));
  }
  function remove(idx: number) {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  }
  function add() {
    const c = newCode.trim();
    const n = newName.trim();
    if (!c || !n) return;
    setRows((prev) => [...prev, { code: c, name: n }]);
    setNewCode("");
    setNewName("");
  }
  function resetDefaults() {
    if (confirm("Reset GST state list to defaults?")) {
      setRows(DEFAULT_GST_STATES);
    }
  }

  const inp =
    "h-8 px-2 rounded border border-border bg-background text-xs outline-none focus:ring-1 focus:ring-ring";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          GST State Codes
        </div>
        <button
          type="button"
          onClick={resetDefaults}
          className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted"
        >
          Reset to defaults
        </button>
      </div>

      <div className="flex gap-2 items-center rounded-md border border-border bg-card p-3">
        <input
          value={newCode}
          onChange={(e) => setNewCode(e.target.value)}
          placeholder="Code"
          className={inp + " w-20"}
        />
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
          placeholder="State name"
          className={inp + " flex-1"}
        />
        <button
          type="button"
          onClick={add}
          disabled={!newCode.trim() || !newName.trim()}
          className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
        >
          Add
        </button>
      </div>

      <div className="border border-border rounded-md overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="text-left px-3 py-2 w-24">Code</th>
              <th className="text-left px-3 py-2">State</th>
              <th className="w-12"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                <td className="px-2 py-1">
                  <input
                    value={r.code}
                    onChange={(e) => patch(i, { code: e.target.value })}
                    className={inp + " w-20"}
                  />
                </td>
                <td className="px-2 py-1">
                  <input
                    value={r.name}
                    onChange={(e) => patch(i, { name: e.target.value })}
                    className={inp + " w-full"}
                  />
                </td>
                <td className="px-2 py-1 text-center">
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    className="text-muted-foreground hover:text-destructive"
                    title="Remove"
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">
                  No states. Click "Reset to defaults" to restore the standard list.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Company = {
  id: string;
  name: string;
  address: string;
  state: string;
  pincode: string;
  panNo: string;
  gstNo: string;
};

const EMPTY_COMPANY: Omit<Company, "id"> = {
  name: "",
  address: "",
  state: "",
  pincode: "",
  panNo: "",
  gstNo: "",
};

export function CompaniesMaster() {
  const [rows, setRows] = useState<Company[]>([]);
  const [draft, setDraft] = useState<Omit<Company, "id">>(EMPTY_COMPANY);
  const [draftGstState, setDraftGstState] = useState("");
  const [draftGstSuffix, setDraftGstSuffix] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Omit<Company, "id">>(EMPTY_COMPANY);
  const [editGstState, setEditGstState] = useState("");
  const [editGstSuffix, setEditGstSuffix] = useState("");
  const indianStates = useGstStates();

  async function load() {
    const r = await fetch(`${API_BASE}companies`);
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data))
        setRows(
          data.map((d: Partial<Company>) => ({
            id: String(d.id ?? ""),
            name: String(d.name ?? ""),
            address: String(d.address ?? ""),
            state: String(d.state ?? ""),
            pincode: String(d.pincode ?? ""),
            panNo: String(d.panNo ?? ""),
            gstNo: String(d.gstNo ?? ""),
          })),
        );
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function add() {
    const name = draft.name.trim();
    if (!name) return;
    const id = `co_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const gstNo = composeGstFromSegments(draftGstState, draft.panNo, draftGstSuffix);
    await fetch(`${API_BASE}companies`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...draft, name, gstNo }),
    });
    setDraft(EMPTY_COMPANY);
    setDraftGstState("");
    setDraftGstSuffix("");
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const name = edit.name.trim();
    if (!name) return;
    const gstNo = composeGstFromSegments(editGstState, edit.panNo, editGstSuffix);
    await fetch(`${API_BASE}companies/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...edit, name, gstNo }),
    });
    setEditingId(null);
    setEdit(EMPTY_COMPANY);
    setEditGstState("");
    setEditGstSuffix("");
    await load();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}companies/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setEdit(EMPTY_COMPANY);
    }
    await load();
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="space-y-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
        Entities
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${inputCls} w-[220px]`}
            placeholder="Name *"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <input
            className={`${inputCls} flex-1 min-w-[260px]`}
            placeholder="Address"
            value={draft.address}
            onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground w-[60px]">
            State
          </span>
          <select
            className={`${inputCls} w-[220px]`}
            value={draft.state}
            onChange={(e) => setDraft({ ...draft, state: e.target.value })}
          >
            <option value="">— Select state —</option>
            {indianStates.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="text-xs font-medium text-muted-foreground ml-3">
            Pincode
          </span>
          <input
            className={`${inputCls} w-[110px] font-mono tracking-wider`}
            placeholder="6 digits"
            value={draft.pincode}
            onChange={(e) =>
              setDraft({
                ...draft,
                pincode: e.target.value.replace(/[^0-9]/g, "").slice(0, 6),
              })
            }
            inputMode="numeric"
            maxLength={6}
          />
          <span className="text-xs text-muted-foreground tabular-nums">
            {draft.pincode.length}/6
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground w-[60px]">
            PAN No.
          </span>
          <PanField
            value={draft.panNo}
            onChange={(v) => setDraft({ ...draft, panNo: v })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground w-[60px]">
            GST No.
          </span>
          <EntityGstField
            state={draftGstState}
            suffix={draftGstSuffix}
            pan={draft.panNo}
            onStateChange={setDraftGstState}
            onSuffixChange={setDraftGstSuffix}
          />
        </div>
        <div>
          <button
            type="button"
            onClick={() => void add()}
            disabled={!draft.name.trim()}
            className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
          >
            Add
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No entities yet.</p>
      ) : (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground w-[60px]">
              Edit
            </span>
            <select
              className={`${inputCls} w-[280px]`}
              value={editingId ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) {
                  setEditingId(null);
                  setEdit(EMPTY_COMPANY);
                  setEditGstState("");
                  setEditGstSuffix("");
                  return;
                }
                const r = rows.find((x) => x.id === id);
                if (!r) return;
                setEditingId(r.id);
                setEdit({
                  name: r.name,
                  address: r.address,
                  state: r.state,
                  pincode: r.pincode,
                  panNo: r.panNo,
                  gstNo: r.gstNo,
                });
                const seg = parseGstSegments(r.gstNo);
                setEditGstState(seg.state);
                setEditGstSuffix(seg.suffix);
              }}
            >
              <option value="">— Select entity to edit —</option>
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          {editingId && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className={`${inputCls} w-[220px]`}
                  placeholder="Name *"
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                />
                <input
                  className={`${inputCls} flex-1 min-w-[260px]`}
                  placeholder="Address"
                  value={edit.address}
                  onChange={(e) =>
                    setEdit({ ...edit, address: e.target.value })
                  }
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground w-[60px]">
                  State
                </span>
                <select
                  className={`${inputCls} w-[220px]`}
                  value={edit.state}
                  onChange={(e) => setEdit({ ...edit, state: e.target.value })}
                >
                  <option value="">— Select state —</option>
                  {indianStates.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-medium text-muted-foreground ml-3">
                  Pincode
                </span>
                <input
                  className={`${inputCls} w-[110px] font-mono tracking-wider`}
                  placeholder="6 digits"
                  value={edit.pincode}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      pincode: e.target.value
                        .replace(/[^0-9]/g, "")
                        .slice(0, 6),
                    })
                  }
                  inputMode="numeric"
                  maxLength={6}
                />
                <span className="text-xs text-muted-foreground tabular-nums">
                  {edit.pincode.length}/6
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground w-[60px]">
                  PAN No.
                </span>
                <PanField
                  value={edit.panNo}
                  onChange={(v) => setEdit({ ...edit, panNo: v })}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground w-[60px]">
                  GST No.
                </span>
                <EntityGstField
                  state={editGstState}
                  suffix={editGstSuffix}
                  pan={edit.panNo}
                  onStateChange={setEditGstState}
                  onSuffixChange={setEditGstSuffix}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  disabled={!edit.name.trim()}
                  className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setEdit(EMPTY_COMPANY);
                    setEditGstState("");
                    setEditGstSuffix("");
                  }}
                  className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => editingId && void remove(editingId)}
                  className="text-xs px-3 py-1 rounded-md border border-border text-destructive hover:bg-muted ml-auto"
                >
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function ContractorBills() {
  return <ContractorBillEntries />;
}

export default function Finance() {
  const [tab, setTab] = useState<FinanceTab>("client");

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-1 mb-5 border-b border-border">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`text-xs px-3 py-2 -mb-px border-b-2 transition-colors ${
                tab === key
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "client" && <ClientPayment />}
        {tab === "contractor" && <ContractorBills />}
        {tab === "misc" && <MiscPayments />}
      </div>
    </div>
  );
}


export function ApprovalFlowMaster() {
  type Step = {
    id: string;
    seq: number;
    employeeId: string;
    label: string;
  };
  type Emp = { id: string; name: string; designation: string };
  const [steps, setSteps] = useState<Step[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [s, e] = await Promise.all([
        fetch(`${API_BASE}approval-flow-steps`).then((r) =>
          r.ok ? r.json() : [],
        ),
        fetch(`${API_BASE}employees`).then((r) => (r.ok ? r.json() : [])),
      ]);
      setSteps(Array.isArray(s) ? s : []);
      setEmployees(Array.isArray(e) ? e : []);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function addStep() {
    const id = `afs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const seq = steps.length > 0 ? Math.max(...steps.map((s) => s.seq)) + 1 : 1;
    await fetch(`${API_BASE}approval-flow-steps`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, seq, employeeId: "", label: "" }),
    });
    await load();
  }

  async function patchStep(id: string, patch: Partial<Step>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    await fetch(`${API_BASE}approval-flow-steps/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  async function removeStep(id: string) {
    await fetch(`${API_BASE}approval-flow-steps/${id}`, { method: "DELETE" });
    await load();
  }

  async function move(id: string, dir: -1 | 1) {
    const sorted = [...steps].sort((a, b) => a.seq - b.seq);
    const idx = sorted.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const a = sorted[idx];
    const b = sorted[swapIdx];
    await Promise.all([
      fetch(`${API_BASE}approval-flow-steps/${a.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seq: b.seq }),
      }),
      fetch(`${API_BASE}approval-flow-steps/${b.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seq: a.seq }),
      }),
    ]);
    await load();
  }

  const sortedSteps = [...steps].sort((a, b) => a.seq - b.seq);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Approval Flow
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Define the ordered list of employees who must sign every contractor
            bill. New bills marked Submitted automatically follow this flow.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void addStep()}
          className="text-xs px-3 py-1 rounded-md border border-foreground bg-foreground text-background"
        >
          + Add step
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : sortedSteps.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No steps yet. Add at least one step to enable bill approvals.
        </p>
      ) : (
        <div className="border border-border rounded overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-muted">
              <tr>
                <th className="text-left px-3 py-2 font-medium w-12">#</th>
                <th className="text-left px-3 py-2 font-medium">Employee</th>
                <th className="text-left px-3 py-2 font-medium">Step Label</th>
                <th className="px-3 py-2 w-32"></th>
              </tr>
            </thead>
            <tbody>
              {sortedSteps.map((s, i) => {
                const emp = employees.find((e) => e.id === s.employeeId);
                return (
                  <tr key={s.id} className="border-t border-border">
                    <td className="px-3 py-2 align-middle font-mono">
                      {s.seq}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <select
                        value={s.employeeId}
                        onChange={(e) =>
                          void patchStep(s.id, { employeeId: e.target.value })
                        }
                        className="h-8 px-2 rounded border border-border bg-background text-xs w-full"
                      >
                        <option value="">— Select employee —</option>
                        {employees.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                            {e.designation ? ` (${e.designation})` : ""}
                          </option>
                        ))}
                      </select>
                      {emp?.designation && (
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {emp.designation}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <input
                        value={s.label}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((x) =>
                              x.id === s.id
                                ? { ...x, label: e.target.value }
                                : x,
                            ),
                          )
                        }
                        onBlur={(e) =>
                          void patchStep(s.id, { label: e.target.value })
                        }
                        placeholder="e.g. Site Verification"
                        className="h-8 px-2 rounded border border-border bg-background text-xs w-full"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex gap-1 justify-end">
                        <button
                          type="button"
                          onClick={() => void move(s.id, -1)}
                          disabled={i === 0}
                          className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => void move(s.id, 1)}
                          disabled={i === sortedSteps.length - 1}
                          className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeStep(s.id)}
                          className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function BillApprovalsPanel({ billId }: { billId: string }) {
  const [rows, setRows] = useState<ApprovalRow[]>([]);
  const [employees, setEmployees] = useState<
    { id: string; name: string; designation: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [a, e] = await Promise.all([
        fetch(`${API_BASE}contractor-bills/${billId}/approvals`).then((r) =>
          r.ok ? r.json() : [],
        ),
        fetch(`${API_BASE}employees`).then((r) => (r.ok ? r.json() : [])),
      ]);
      setRows(Array.isArray(a) ? a : []);
      setEmployees(Array.isArray(e) ? e : []);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [billId]);

  if (loading) return <p className="text-xs text-muted-foreground">Loading approvals…</p>;
  if (rows.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground">
        No approval flow configured. Define one under Masters → Approval Flow.
      </p>
    );
  }
  const empName = (id: string) => employees.find((e) => e.id === id)?.name ?? "—";
  const empDes = (id: string) =>
    employees.find((e) => e.id === id)?.designation ?? "";
  return (
    <div className="border border-border rounded overflow-hidden">
      <table className="w-full text-[11px]">
        <thead className="bg-muted">
          <tr>
            <th className="text-left px-2 py-1 w-8">#</th>
            <th className="text-left px-2 py-1">Step</th>
            <th className="text-left px-2 py-1">Signer</th>
            <th className="text-left px-2 py-1">Status</th>
            <th className="text-left px-2 py-1">Signed At</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className="px-2 py-1 font-mono">{r.seq}</td>
              <td className="px-2 py-1">{r.label || "—"}</td>
              <td className="px-2 py-1">
                <div>{empName(r.employeeId)}</div>
                {empDes(r.employeeId) && (
                  <div className="text-[10px] text-muted-foreground">
                    {empDes(r.employeeId)}
                  </div>
                )}
              </td>
              <td
                className={`px-2 py-1 capitalize ${
                  r.status === "approved"
                    ? "text-green-600"
                    : r.status === "rejected"
                      ? "text-destructive"
                      : "text-muted-foreground"
                }`}
              >
                {r.status}
              </td>
              <td className="px-2 py-1 text-muted-foreground">
                {r.signedAt ? new Date(r.signedAt).toLocaleString() : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
