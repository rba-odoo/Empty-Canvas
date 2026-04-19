import { useEffect, useMemo, useState } from "react";
import type { AuthUser } from "./auth";

const API_BASE = "/api/";

type Approval = {
  id: string;
  billId: string;
  seq: number;
  employeeId: string;
  label: string;
  status: string;
  signedAt: string;
  comments: string;
};

type FeedItem = {
  id: string;
  projectId: string;
  projectCode: string;
  clientName: string;
  contractorName: string;
  amount: number;
  date: string;
  status: "pending" | "approved" | "rejected";
  payload: Record<string, unknown>;
  clientPaymentsTotal: number;
  approvals: Approval[];
};

type AuditEntry = {
  id: string;
  billId: string;
  action: string;
  actorEmployeeId: string;
  actorName: string;
  message: string;
  atTime: string;
};

type LineItem = {
  jobCode?: string;
  code?: string;
  description?: string;
  hsn?: string;
  uom?: string;
  qty?: number | string;
  quantity?: number | string;
  rate?: number | string;
  amount?: number | string;
};

function inr(n: number) {
  if (!Number.isFinite(n)) return "0.00";
  return n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function extractLines(payload: Record<string, unknown>): LineItem[] {
  if (!payload) return [];
  const bill = payload.bill as Record<string, unknown> | undefined;
  const billItems = bill && Array.isArray(bill.items) ? (bill.items as LineItem[]) : null;
  if (billItems) return billItems;
  const candidates = ["items", "lines", "rows", "billItems", "lineItems"];
  for (const key of candidates) {
    const v = payload[key];
    if (Array.isArray(v)) return v as LineItem[];
  }
  for (const v of Object.values(payload)) {
    if (Array.isArray(v) && v.length && typeof v[0] === "object") {
      const sample = v[0] as Record<string, unknown>;
      if (
        "qty" in sample ||
        "quantity" in sample ||
        "rate" in sample ||
        "amount" in sample
      ) {
        return v as LineItem[];
      }
    }
  }
  return [];
}

export default function Billings({ user }: { user: AuthUser }) {
  const [tab, setTab] = useState<"pending" | "approved">("pending");
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}contractor-bills-feed?status=${tab}`);
      if (r.ok) setItems(await r.json());
      else setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [tab]);

  const active = useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId],
  );

  if (active) {
    return (
      <BillDetail
        item={active}
        user={user}
        onBack={() => {
          setActiveId(null);
          void load();
        }}
        onChanged={() => void load()}
      />
    );
  }

  const visibleItems =
    tab === "pending" && user.employeeId
      ? items.filter((i) => {
          const next = i.approvals.find((a) => a.status === "pending");
          return next ? next.employeeId === user.employeeId : false;
        })
      : items;

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-4">
        <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm">
          <button
            type="button"
            onClick={() => setTab("pending")}
            className={`py-1.5 rounded-md font-medium ${
              tab === "pending"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            Pending
          </button>
          <button
            type="button"
            onClick={() => setTab("approved")}
            className={`py-1.5 rounded-md font-medium ${
              tab === "approved"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            Approved
          </button>
        </div>
      </div>

      <div className="flex-1 px-5 pt-4 pb-4 space-y-2 overflow-y-auto">
        {loading ? (
          <div className="text-xs text-slate-400 text-center py-6">
            Loading…
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-6">
            {tab === "pending"
              ? "No bills awaiting your approval."
              : "No approved bills yet."}
          </div>
        ) : (
          visibleItems.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => setActiveId(i.id)}
              className="w-full text-left rounded-xl border border-slate-200 bg-white p-3 active:bg-slate-50"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
                  {i.projectCode || "—"}
                </span>
                <span className="text-sm font-semibold tabular-nums text-slate-900">
                  ₹ {inr(i.amount)}
                </span>
              </div>
              <div className="mt-1 text-sm font-medium text-slate-800 truncate">
                {i.clientName || "(unnamed client)"}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 truncate">
                {i.contractorName || "(no contractor)"}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function BillDetail({
  item,
  user,
  onBack,
  onChanged,
}: {
  item: FeedItem;
  user: AuthUser;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [approvals, setApprovals] = useState<Approval[]>(item.approvals);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [employees, setEmployees] = useState<
    { id: string; name: string; designation: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");

  async function refresh() {
    const [a, l, e] = await Promise.all([
      fetch(`${API_BASE}contractor-bills/${item.id}/approvals`).then((r) =>
        r.ok ? r.json() : [],
      ),
      fetch(`${API_BASE}contractor-bills/${item.id}/audit`).then((r) =>
        r.ok ? r.json() : [],
      ),
      fetch(`${API_BASE}employees`).then((r) => (r.ok ? r.json() : [])),
    ]);
    setApprovals(a);
    setAudit(l);
    setEmployees(e);
  }

  const empById = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees],
  );

  useEffect(() => {
    void refresh();
  }, [item.id]);

  const lines = extractLines(item.payload || {});
  const estimation = 0; // placeholder
  const paid = item.clientPaymentsTotal;
  const pct = estimation > 0 ? (paid / estimation) * 100 : 0;

  const nextPending = approvals.find((a) => a.status === "pending");

  async function approveNext() {
    if (!nextPending) return;
    setBusy(true);
    try {
      const actor = user.employee?.name || user.label || user.username;
      await fetch(`${API_BASE}bill-approvals/${nextPending.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: "approved",
          signedAt: new Date().toISOString(),
          comments: `Approved by ${actor}`,
        }),
      });
      await refresh();
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function resubmit() {
    setBusy(true);
    try {
      const actor = user.employee?.name || user.label || user.username;
      await fetch(`${API_BASE}contractor-bills/${item.id}/resubmit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          reason: reason.trim(),
          actorName: actor,
          actorEmployeeId: user.employeeId,
        }),
      });
      setReason("");
      await refresh();
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-3 pb-2 flex items-center gap-2 border-b border-slate-100">
        <button
          type="button"
          onClick={onBack}
          className="text-slate-500 -ml-2 px-2 py-1 active:text-slate-900"
        >
          ← Back
        </button>
        <div className="ml-auto text-[10px] uppercase tracking-wider text-slate-500">
          {item.projectCode || "—"}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 pb-32">
        <div>
          <div className="text-base font-semibold text-slate-900">
            {item.clientName || "(unnamed client)"}
          </div>
          <div className="text-xs text-slate-500">
            {item.contractorName || "(no contractor)"} · {item.date}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-slate-200 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Estimation
            </div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-slate-700">
              —
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Client Paid
            </div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
              ₹ {inr(paid)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              % Paid
            </div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-slate-700">
              {estimation > 0 ? `${pct.toFixed(1)}%` : "—"}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-3 py-2 text-[11px] uppercase tracking-wider text-slate-500 font-medium">
            Bill Items
          </div>
          {lines.length === 0 ? (
            <div className="p-3 text-xs text-slate-400">No line items.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="text-left px-3 py-2 font-medium">Job</th>
                  <th className="text-right px-3 py-2 font-medium w-12">Qty</th>
                  <th className="text-right px-3 py-2 font-medium w-16">
                    Rate
                  </th>
                  <th className="text-right px-3 py-2 font-medium w-20">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, idx) => {
                  const qty = Number(l.qty ?? l.quantity ?? 0);
                  const rate = Number(l.rate ?? 0);
                  const amt = Number(
                    l.amount ?? (qty * rate || 0),
                  );
                  return (
                    <tr key={idx} className="border-t border-slate-100">
                      <td className="px-3 py-2 text-slate-700">
                        <div className="font-medium truncate">
                          {l.jobCode || l.code || l.description || `#${idx + 1}`}
                        </div>
                        {l.uom && (
                          <div className="text-[10px] text-slate-400">
                            {l.uom}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {qty || "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {rate ? inr(rate) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">
                        {inr(amt)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t border-slate-200 bg-slate-50">
                  <td colSpan={3} className="px-3 py-2 text-slate-500">
                    Bill Total
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">
                    ₹ {inr(item.amount)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-3 py-2 text-[11px] uppercase tracking-wider text-slate-500 font-medium">
            Approval Flow
          </div>
          {approvals.length === 0 ? (
            <div className="p-3 text-xs text-slate-400">
              No approval flow configured.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {approvals.map((a) => {
                const emp = empById.get(a.employeeId);
                return (
                  <li key={a.id} className="px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-5 text-slate-400 tabular-nums">
                        {a.seq}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-slate-800 font-medium truncate">
                          {emp?.name || "(unassigned)"}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {a.label ? a.label : ""}
                          {a.label && emp?.designation ? " · " : ""}
                          {emp?.designation || ""}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider ${
                          a.status === "approved"
                            ? "bg-emerald-100 text-emerald-700"
                            : a.status === "rejected"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    {a.signedAt && (
                      <div className="mt-0.5 ml-7 text-[10px] text-slate-400">
                        {new Date(a.signedAt).toLocaleString()}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-3 py-2 text-[11px] uppercase tracking-wider text-slate-500 font-medium">
            Audit Log
          </div>
          {audit.length === 0 ? (
            <div className="p-3 text-xs text-slate-400">No history yet.</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {audit.map((a) => (
                <li key={a.id} className="px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">
                      {a.action}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(a.atTime || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{a.message}</div>
                  {a.actorName && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      by {a.actorName}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {item.status === "pending" && (
          <div className="space-y-2">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for resubmit (optional)"
              rows={2}
              className="w-full rounded-lg border border-slate-200 p-2 text-xs"
            />
          </div>
        )}
      </div>

      {item.status === "pending" && (
        <div className="fixed bottom-0 inset-x-0 z-50 flex justify-center pointer-events-none">
          <div className="w-full max-w-md pointer-events-auto bg-white border-t border-slate-200 px-5 py-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void resubmit()}
              className="py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium active:bg-slate-50 disabled:opacity-50"
            >
              Resubmit
            </button>
            <button
              type="button"
              disabled={busy || !nextPending}
              onClick={() => void approveNext()}
              className="py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-medium active:bg-emerald-700 disabled:opacity-50"
            >
              {nextPending
                ? `Approve ${nextPending.label || `Step ${nextPending.seq}`}`
                : "All Approved"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
