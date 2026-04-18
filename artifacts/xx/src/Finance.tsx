import { useEffect, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type FinanceEntry = {
  id: string;
  date: string;
  type: string;
  category: string;
  description: string;
  amount: string;
  projectId: string;
  notes: string;
};

const EMPTY: Omit<FinanceEntry, "id"> = {
  date: "",
  type: "expense",
  category: "",
  description: "",
  amount: "",
  projectId: "",
  notes: "",
};

function newId() {
  return `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function Finance() {
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [draft, setDraft] = useState<Omit<FinanceEntry, "id">>({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function load() {
    const r = await fetch(`${API_BASE}finance-entries`);
    if (r.ok) {
      const rows: FinanceEntry[] = await r.json();
      setEntries(
        rows.map((e) => ({
          ...e,
          amount: String(e.amount ?? ""),
        })),
      );
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save() {
    if (!draft.date && !draft.description && !draft.amount) return;
    setSaving(true);
    try {
      if (editingId) {
        await fetch(`${API_BASE}finance-entries/${editingId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        });
      } else {
        await fetch(`${API_BASE}finance-entries`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: newId(), ...draft }),
        });
      }
      setDraft({ ...EMPTY });
      setEditingId(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}finance-entries/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setDraft({ ...EMPTY });
    }
    await load();
  }

  function startEdit(e: FinanceEntry) {
    setEditingId(e.id);
    setDraft({
      date: e.date,
      type: e.type,
      category: e.category,
      description: e.description,
      amount: e.amount,
      projectId: e.projectId,
      notes: e.notes,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft({ ...EMPTY });
  }

  const totalIncome = entries
    .filter((e) => e.type === "income")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalExpense = entries
    .filter((e) => e.type === "expense")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const net = totalIncome - totalExpense;

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <div className="border border-border rounded p-3">
            <div className="text-[10px] uppercase text-muted-foreground">
              Income
            </div>
            <div className="text-lg font-medium text-green-600">
              {totalIncome.toFixed(2)}
            </div>
          </div>
          <div className="border border-border rounded p-3">
            <div className="text-[10px] uppercase text-muted-foreground">
              Expense
            </div>
            <div className="text-lg font-medium text-red-600">
              {totalExpense.toFixed(2)}
            </div>
          </div>
          <div className="border border-border rounded p-3">
            <div className="text-[10px] uppercase text-muted-foreground">
              Net
            </div>
            <div
              className={`text-lg font-medium ${net >= 0 ? "text-green-600" : "text-red-600"}`}
            >
              {net.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="border border-border rounded p-4">
          <div className="text-xs font-medium mb-3">
            {editingId ? "Edit entry" : "Add entry"}
          </div>
          <div className="grid grid-cols-12 gap-2">
            <input
              type="date"
              className={`${inputCls} col-span-2`}
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
            <select
              className={`${inputCls} col-span-2`}
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value })}
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <input
              placeholder="Category"
              className={`${inputCls} col-span-2`}
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
            <input
              placeholder="Description"
              className={`${inputCls} col-span-3`}
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
            />
            <input
              type="number"
              step="0.01"
              placeholder="Amount"
              className={`${inputCls} col-span-2 text-right`}
              value={draft.amount}
              onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
            />
            <input
              placeholder="Project"
              className={`${inputCls} col-span-6`}
              value={draft.projectId}
              onChange={(e) =>
                setDraft({ ...draft, projectId: e.target.value })
              }
            />
            <input
              placeholder="Notes"
              className={`${inputCls} col-span-6`}
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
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
                <th className="text-left px-3 py-2 font-medium">Date</th>
                <th className="text-left px-3 py-2 font-medium">Type</th>
                <th className="text-left px-3 py-2 font-medium">Category</th>
                <th className="text-left px-3 py-2 font-medium">Description</th>
                <th className="text-right px-3 py-2 font-medium">Amount</th>
                <th className="text-left px-3 py-2 font-medium">Project</th>
                <th className="text-left px-3 py-2 font-medium">Notes</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    No entries yet.
                  </td>
                </tr>
              )}
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="px-3 py-2">{e.date}</td>
                  <td className="px-3 py-2">
                    <span
                      className={
                        e.type === "income"
                          ? "text-green-600"
                          : "text-red-600"
                      }
                    >
                      {e.type}
                    </span>
                  </td>
                  <td className="px-3 py-2">{e.category}</td>
                  <td className="px-3 py-2">{e.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {Number(e.amount || 0).toFixed(2)}
                  </td>
                  <td className="px-3 py-2">{e.projectId}</td>
                  <td className="px-3 py-2">{e.notes}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => startEdit(e)}
                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(e.id)}
                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
