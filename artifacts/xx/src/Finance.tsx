import { useEffect, useState } from "react";
import Contractors from "./Contractors";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type FinanceTab = "client" | "contractor" | "petty" | "misc";

const TABS: [FinanceTab, string][] = [
  ["client", "Client Payment"],
  ["contractor", "Contractor Bills"],
  ["petty", "Petty Cash"],
  ["misc", "Miscellaneous Payments"],
];

type ClientPaymentType = { id: string; name: string };

function ClientPaymentTypesMaster() {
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
        No projects yet. Create projects in the Project Management tab first.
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

function ClientPayment() {
  const [section, setSection] = useState<ClientPaymentSection>("entries");
  const [mastersTab, setMastersTab] = useState<"types">("types");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 border-b border-border">
        {([
          ["entries", "Entries"],
          ["masters", "Masters"],
        ] as [ClientPaymentSection, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`text-xs px-3 py-2 -mb-px border-b-2 transition-colors ${
              section === key
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "entries" && <ClientPaymentEntries />}

      {section === "masters" && (
        <div className="space-y-4">
          <div className="flex items-center gap-1 border-b border-border">
            {([["types", "Client Payment Type"]] as [
              "types",
              string,
            ][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMastersTab(key)}
                className={`text-[11px] px-3 py-2 -mb-px border-b-2 transition-colors ${
                  mastersTab === key
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {mastersTab === "types" && <ClientPaymentTypesMaster />}
        </div>
      )}
    </div>
  );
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

function MiscPayments() {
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
  | "entities";

type ContractorLite = { id: string; name: string };
type ContractorBill = {
  id: string;
  projectId: string;
  contractorId: string;
  billTypeId: string;
  date: string;
  amount: string;
  notes: string;
};

function ContractorBillEntries() {
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [pmMasters, setPmMasters] = useState<
    { id: string; kind: string; name: string; code: string }[]
  >([]);
  const [contractors, setContractors] = useState<ContractorLite[]>([]);
  const [billTypes, setBillTypes] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [bills, setBills] = useState<ContractorBill[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    date: string;
    amount: string;
    contractorId: string;
    billTypeId: string;
    notes: string;
  }>({ date: "", amount: "", contractorId: "", billTypeId: "", notes: "" });
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    const [pRes, mRes, cRes, btRes, bRes] = await Promise.all([
      fetch(`${API_BASE}projects`),
      fetch(`${API_BASE}pm-masters`),
      fetch(`${API_BASE}contractors`),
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

  function totalFor(projectId: string) {
    return bills
      .filter((b) => b.projectId === projectId)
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

  async function addBill(projectId: string) {
    if (!draft.contractorId) {
      setError("Please select a contractor.");
      return;
    }
    if (!draft.billTypeId) {
      setError("Please select a bill type.");
      return;
    }
    if (!draft.amount || !Number.isFinite(Number(draft.amount))) {
      setError("Please enter a valid amount.");
      return;
    }
    setError(null);
    const id = `cb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await fetch(`${API_BASE}contractor-bills`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, projectId, ...draft }),
    });
    setDraft({
      date: "",
      amount: "",
      contractorId: "",
      billTypeId: "",
      notes: "",
    });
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
        No projects yet. Create projects in the Project Management tab first.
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
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="date"
                    className={`${inputCls} col-span-2`}
                    value={draft.date}
                    onChange={(e) =>
                      setDraft({ ...draft, date: e.target.value })
                    }
                  />
                  <select
                    className={`${inputCls} col-span-3`}
                    value={draft.contractorId}
                    onChange={(e) =>
                      setDraft({ ...draft, contractorId: e.target.value })
                    }
                  >
                    <option value="">Select contractor *</option>
                    {contractors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || "(unnamed)"}
                      </option>
                    ))}
                  </select>
                  <select
                    className={`${inputCls} col-span-2`}
                    value={draft.billTypeId}
                    onChange={(e) =>
                      setDraft({ ...draft, billTypeId: e.target.value })
                    }
                  >
                    <option value="">Bill type *</option>
                    {billTypes.map((t) => (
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
                    onChange={(e) =>
                      setDraft({ ...draft, amount: e.target.value })
                    }
                  />
                  <input
                    placeholder="Notes"
                    className={`${inputCls} col-span-2`}
                    value={draft.notes}
                    onChange={(e) =>
                      setDraft({ ...draft, notes: e.target.value })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => void addBill(p.id)}
                    className="col-span-1 text-xs px-2 py-1 rounded-md border border-foreground bg-foreground text-background"
                  >
                    Add
                  </button>
                </div>
                {error && (
                  <div className="text-[11px] text-destructive">{error}</div>
                )}
                {(contractors.length === 0 || billTypes.length === 0) && (
                  <div className="text-[11px] text-muted-foreground">
                    {contractors.length === 0 &&
                      "Add contractors in Masters → New Contractor. "}
                    {billTypes.length === 0 &&
                      "Add bill types in Masters → Bill Types."}
                  </div>
                )}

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
                          <tr key={b.id} className="border-t border-border">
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
                            <td className="px-3 py-2">{b.notes}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => void removeBill(b.id)}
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

function ContractorBillTypesMaster() {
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

type Company = {
  id: string;
  name: string;
  address: string;
  panNo: string;
  gstNo: string;
};

const EMPTY_COMPANY: Omit<Company, "id"> = {
  name: "",
  address: "",
  panNo: "",
  gstNo: "",
};

function CompaniesMaster() {
  const [rows, setRows] = useState<Company[]>([]);
  const [draft, setDraft] = useState<Omit<Company, "id">>(EMPTY_COMPANY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Omit<Company, "id">>(EMPTY_COMPANY);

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
    await fetch(`${API_BASE}companies`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...draft, name }),
    });
    setDraft(EMPTY_COMPANY);
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const name = edit.name.trim();
    if (!name) return;
    await fetch(`${API_BASE}companies/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...edit, name }),
    });
    setEditingId(null);
    setEdit(EMPTY_COMPANY);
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
        Companies
      </div>

      <div className="grid grid-cols-12 gap-2 rounded-md border border-border bg-card p-3">
        <input
          className={`${inputCls} col-span-3`}
          placeholder="Name *"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        <input
          className={`${inputCls} col-span-4`}
          placeholder="Address"
          value={draft.address}
          onChange={(e) => setDraft({ ...draft, address: e.target.value })}
        />
        <input
          className={`${inputCls} col-span-2`}
          placeholder="PAN No."
          value={draft.panNo}
          onChange={(e) => setDraft({ ...draft, panNo: e.target.value })}
        />
        <input
          className={`${inputCls} col-span-2`}
          placeholder="GST No."
          value={draft.gstNo}
          onChange={(e) => setDraft({ ...draft, gstNo: e.target.value })}
        />
        <button
          type="button"
          onClick={() => void add()}
          disabled={!draft.name.trim()}
          className="col-span-1 text-xs px-2 py-1 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
        >
          Add
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No companies yet.</p>
      ) : (
        <div className="border border-border rounded overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-muted">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Name</th>
                <th className="text-left px-3 py-2 font-medium">Address</th>
                <th className="text-left px-3 py-2 font-medium w-32">
                  PAN No.
                </th>
                <th className="text-left px-3 py-2 font-medium w-32">
                  GST No.
                </th>
                <th className="px-3 py-2 w-32"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isEditing = editingId === r.id;
                return (
                  <tr key={r.id} className="border-t border-border">
                    {isEditing ? (
                      <>
                        <td className="px-2 py-1">
                          <input
                            className={inputCls}
                            value={edit.name}
                            onChange={(e) =>
                              setEdit({ ...edit, name: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            className={inputCls}
                            value={edit.address}
                            onChange={(e) =>
                              setEdit({ ...edit, address: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            className={inputCls}
                            value={edit.panNo}
                            onChange={(e) =>
                              setEdit({ ...edit, panNo: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            className={inputCls}
                            value={edit.gstNo}
                            onChange={(e) =>
                              setEdit({ ...edit, gstNo: e.target.value })
                            }
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <div className="flex gap-1 justify-end">
                            <button
                              type="button"
                              onClick={() => void saveEdit()}
                              className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEdit(EMPTY_COMPANY);
                              }}
                              className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2 font-medium">{r.name}</td>
                        <td className="px-3 py-2">{r.address}</td>
                        <td className="px-3 py-2">{r.panNo}</td>
                        <td className="px-3 py-2">{r.gstNo}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex gap-1 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(r.id);
                                setEdit({
                                  name: r.name,
                                  address: r.address,
                                  panNo: r.panNo,
                                  gstNo: r.gstNo,
                                });
                              }}
                              className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void remove(r.id)}
                              className="text-[11px] px-2 py-1 rounded border border-border text-destructive hover:bg-muted"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </>
                    )}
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

function ContractorBills() {
  const [section, setSection] = useState<ContractorBillsSection>("entries");
  const [mTab, setMTab] = useState<ContractorMastersTab>("new");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 border-b border-border">
        {(
          [
            ["entries", "Entries"],
            ["masters", "Masters"],
          ] as [ContractorBillsSection, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`text-xs px-3 py-2 -mb-px border-b-2 transition-colors ${
              section === key
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "entries" && <ContractorBillEntries />}

      {section === "masters" && (
        <div className="space-y-4">
          <div className="flex items-center gap-1 border-b border-border">
            {(
              [
                ["new", "New Contractor"],
                ["list", "Contractor List"],
                ["billTypes", "Bill Types"],
                ["workOrder", "Work Order"],
                ["entities", "Entities"],
              ] as [ContractorMastersTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMTab(key)}
                className={`text-xs px-3 py-2 -mb-px border-b-2 transition-colors ${
                  mTab === key
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {mTab === "new" && <Contractors mode="form" />}
          {mTab === "list" && <Contractors mode="list" />}
          {mTab === "billTypes" && <ContractorBillTypesMaster />}
          {mTab === "workOrder" && null}
          {mTab === "entities" && <CompaniesMaster />}
        </div>
      )}
    </div>
  );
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
