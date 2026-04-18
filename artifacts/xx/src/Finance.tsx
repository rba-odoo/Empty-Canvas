import { useEffect, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type FinanceTab = "client" | "contractor" | "petty" | "misc";

const TABS: [FinanceTab, string][] = [
  ["client", "Client Payment"],
  ["contractor", "Contractor Bills"],
  ["petty", "Petty Cash"],
  ["misc", "Miscellaneous Payments"],
];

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
        {tab === "misc" && <MiscPayments />}
      </div>
    </div>
  );
}
