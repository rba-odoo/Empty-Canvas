import { useEffect, useState, type ReactElement } from "react";
import Billings from "./Billings";
import { AuthProvider, LoginScreen, useAuth, type AuthUser } from "./auth";

type Employee = { id: string; name: string; designation: string };

const IS_DEV = import.meta.env.DEV;

function DevUserSwitcher({
  current,
  onPick,
}: {
  current: AuthUser | null;
  onPick: (e: Employee) => void;
}) {
  const [open, setOpen] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);

  const refetch = () => {
    if (!IS_DEV) return;
    setLoading(true);
    fetch("/api/employees", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Employee[]) => setEmployees(list))
      .catch(() => setEmployees([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refetch();
  }, []);

  useEffect(() => {
    if (open) refetch();
  }, [open]);

  if (!IS_DEV) return null;

  const grouped = employees.reduce<Record<string, Employee[]>>((acc, e) => {
    const key = e.designation || "Other";
    (acc[key] ||= []).push(e);
    return acc;
  }, {});

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="px-2 py-1 rounded-md bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-800 uppercase tracking-wider"
      >
        Dev: Switch
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full mt-1 z-50 w-64 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            <div className="px-3 py-2 border-b border-slate-100 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Quick switch user
            </div>
            {employees.length === 0 ? (
              <div className="p-3 text-xs text-slate-400">
                Loading employees…
              </div>
            ) : (
              Object.entries(grouped).map(([designation, list]) => (
                <div key={designation}>
                  <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-slate-400">
                    {designation}
                  </div>
                  {list.map((e) => {
                    const isMe = current?.employeeId === e.id;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => {
                          onPick(e);
                          setOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 ${
                          isMe
                            ? "bg-slate-50 font-semibold text-slate-900"
                            : "text-slate-700"
                        }`}
                      >
                        {e.name}
                        {isMe && (
                          <span className="ml-2 text-[10px] text-emerald-600">
                            ● current
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

type TabKey = "billings" | "projects";

const TABS: { key: TabKey; label: string; icon: ReactElement }[] = [
  {
    key: "billings",
    label: "Billing",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18" />
        <path d="M7 15h4" />
        <path d="M15 15h2" />
      </svg>
    ),
  },
  {
    key: "projects",
    label: "Project Management",
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M8 13h8" />
        <path d="M8 17h5" />
      </svg>
    ),
  },
];

function HomeScreen() {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <div className="flex-1 flex flex-col px-5 pt-6">
      <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
        {today}
      </div>
      <h2 className="mt-1 text-2xl font-semibold text-slate-900">
        Welcome back
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Your workspace is ready. Pick a section from the menu below to get
        started.
      </p>

      <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center">
        <div className="mx-auto h-12 w-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#64748b"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
        </div>
        <div className="mt-3 text-sm font-medium text-slate-700">
          Nothing here yet
        </div>
        <div className="mt-1 text-xs text-slate-500">
          Content for this screen will appear here.
        </div>
      </div>
    </div>
  );
}

const PM_ITEMS: string[] = [
  "Site Progress",
  "NMR",
  "Daily Labour Report",
  "Material List",
  "QC",
];

function NMRAddForm({ onBack }: { onBack: () => void }) {
  const [fixedRows, setFixedRows] = useState<
    { name: string; count: number; description: string; qty: string }[]
  >([]);

  useEffect(() => {
    fetch("/api/labour", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { id: string; name: string }[]) => {
        setFixedRows(
          (Array.isArray(list) ? list : []).map((l) => ({
            name: l.name,
            count: 0,
            description: "",
            qty: "",
          })),
        );
      })
      .catch(() => setFixedRows([]));
  }, []);
  const [extraRows, setExtraRows] = useState([
    { labourName: "", labour: "", faceviz: "", start: "", end: "", ot: "" },
    { labourName: "", labour: "", faceviz: "", start: "", end: "", ot: "" },
  ]);

  function addRow() {
    setExtraRows((rs) => [
      ...rs,
      { labourName: "", labour: "", faceviz: "", start: "", end: "", ot: "" },
    ]);
  }

  return (
    <div className="flex-1 flex flex-col bg-white">
      <div className="bg-slate-100 rounded-b-3xl px-4 pt-3 pb-5 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="px-2 py-1 text-slate-700 active:text-slate-900 text-lg"
        >
          ←
        </button>
        <div className="flex-1 text-center pr-8 text-base font-semibold text-slate-900">
          NMR Report
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 space-y-4">
        <div className="space-y-3">
          <div className="grid grid-cols-[110px_10px_1fr] items-center gap-2">
            <label className="text-sm font-semibold text-slate-800">
              Project
            </label>
            <span className="text-slate-700">:</span>
            <select className="h-9 px-2 rounded bg-slate-100 text-sm outline-none">
              <option value=""></option>
            </select>
          </div>
          <div className="grid grid-cols-[110px_10px_1fr] items-center gap-2">
            <label className="text-sm font-semibold text-slate-800">
              Contractor Name
            </label>
            <span className="text-slate-700">:</span>
            <select className="h-9 px-2 rounded bg-slate-100 text-sm outline-none">
              <option value=""></option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-xs min-w-[460px]">
            <thead>
              <tr className="text-slate-700 bg-slate-50 border-y border-slate-200">
                <th className="text-left font-semibold px-2 py-2">Labour</th>
                <th className="text-center font-semibold px-2 py-2">Count</th>
                <th className="text-center font-semibold px-2 py-2">
                  Description
                </th>
                <th className="text-center font-semibold px-2 py-2">
                  Qty With Unit
                </th>
              </tr>
            </thead>
            <tbody>
              {fixedRows.map((r, idx) => (
                <tr key={r.name} className="border-b border-slate-100">
                  <td className="px-2 py-2 text-slate-800 whitespace-nowrap">
                    {r.name}
                  </td>
                  <td className="px-1 py-1 w-20">
                    <input
                      type="number"
                      value={r.count}
                      onChange={(e) =>
                        setFixedRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, count: Number(e.target.value) || 0 }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 text-center bg-slate-100 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.description}
                      onChange={(e) =>
                        setFixedRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, description: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-slate-100 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.qty}
                      onChange={(e) =>
                        setFixedRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, qty: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-slate-100 rounded text-sm outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#2563eb] text-white text-xs font-semibold shadow-sm active:bg-[#1d4ed8]"
          >
            <span className="text-base leading-none">+</span>
            <span className="uppercase tracking-wider">Add Row</span>
          </button>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-xs min-w-[640px]">
            <thead>
              <tr className="text-slate-800 border-b border-slate-200">
                <th className="text-left font-semibold px-2 py-2 w-24">
                  Labour
                  <br />
                  Name
                </th>
                <th className="text-left font-semibold px-2 py-2 w-28">
                  Labour
                </th>
                <th className="text-left font-semibold px-2 py-2 w-24">
                  Faceviz id
                </th>
                <th className="text-left font-semibold px-2 py-2 w-24">
                  Start Time
                </th>
                <th className="text-left font-semibold px-2 py-2 w-24">
                  End Time
                </th>
                <th className="text-left font-semibold px-2 py-2 w-24">
                  OT(Hours)
                </th>
                <th className="px-1 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {extraRows.map((r, idx) => (
                <tr key={idx} className="border-b border-slate-100">
                  <td className="px-1 py-1">
                    <input
                      value={r.labourName}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, labourName: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-slate-100 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <select
                      value={r.labour}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, labour: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-sm outline-none"
                    >
                      <option value=""></option>
                    </select>
                  </td>
                  <td className="px-1 py-1">
                    <input
                      value={r.faceviz}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, faceviz: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-slate-100 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      type="time"
                      value={r.start}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, start: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <input
                      type="time"
                      value={r.end}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx
                              ? { ...row, end: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-sm outline-none"
                    />
                  </td>
                  <td className="px-1 py-1">
                    <select
                      value={r.ot}
                      onChange={(e) =>
                        setExtraRows((rs) =>
                          rs.map((row, i) =>
                            i === idx ? { ...row, ot: e.target.value } : row,
                          ),
                        )
                      }
                      className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-sm outline-none"
                    >
                      <option value=""></option>
                    </select>
                  </td>
                  <td className="px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setExtraRows((rs) => rs.filter((_, i) => i !== idx))
                      }
                      aria-label="Delete row"
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 active:bg-rose-100"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-30 flex justify-center pointer-events-none">
        <div className="w-full max-w-md pointer-events-auto px-6 py-3 bg-white border-t border-slate-100">
          <button
            type="button"
            className="w-full h-11 rounded-md bg-[#16a34a] text-white text-sm font-semibold shadow-sm active:bg-[#15803d] inline-flex items-center justify-center gap-2"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function NMRScreen({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const [tab, setTab] = useState<"completed" | "pending">("completed");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);

  if (adding) {
    return <NMRAddForm onBack={() => setAdding(false)} />;
  }
  const displayName =
    user?.employee?.name || user?.label || user?.username || "";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-4 pt-3 pb-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 px-2 py-1 text-slate-700 active:text-slate-900 text-lg"
        >
          ←
        </button>
        <div className="flex-1 text-base font-semibold text-slate-900 truncate">
          Welcome {displayName || "User"}
        </div>
        <div className="flex flex-col items-center">
          <div className="h-9 w-9 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-semibold">
            {initials || "U"}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-500 flex items-center gap-0.5 max-w-[80px] truncate">
            <span className="truncate">{displayName || "User"}</span>
            <span>⌄</span>
          </div>
        </div>
      </div>

      <div className="px-4 pb-2">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Project"
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-slate-100 text-sm placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-slate-200"
          />
        </div>
      </div>

      <div className="px-4 pt-1 pb-2 flex justify-end">
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#2563eb] text-white text-xs font-semibold shadow-sm active:bg-[#1d4ed8]"
        >
          <span className="text-base leading-none">+</span>
          <span className="uppercase tracking-wider">Add</span>
        </button>
      </div>

      <div className="px-4 border-b border-slate-200">
        <div className="flex gap-6 text-sm">
          <button
            type="button"
            onClick={() => setTab("completed")}
            className={`pb-2 -mb-px font-medium ${
              tab === "completed"
                ? "text-slate-900 border-b-2 border-slate-900"
                : "text-slate-500"
            }`}
          >
            Completed
          </button>
          <button
            type="button"
            onClick={() => setTab("pending")}
            className={`pb-2 -mb-px font-medium ${
              tab === "pending"
                ? "text-slate-900 border-b-2 border-slate-900"
                : "text-slate-500"
            }`}
          >
            Pending
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="text-xs text-slate-400 text-center py-6">
          No {tab} entries yet.
        </div>
      </div>
    </div>
  );
}

function ProjectManagement() {
  const [openItem, setOpenItem] = useState<string | null>(null);

  if (openItem === "NMR") {
    return <NMRScreen onBack={() => setOpenItem(null)} />;
  }

  if (openItem) {
    return (
      <div className="flex-1 flex flex-col">
        <div className="px-5 pt-3 pb-2 flex items-center gap-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setOpenItem(null)}
            className="text-slate-500 -ml-2 px-2 py-1 active:text-slate-900 text-sm"
          >
            ← Back
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </div>
          <div className="text-base font-semibold text-slate-800">
            {openItem}
          </div>
          <div className="text-xs text-slate-500 mt-1 max-w-[260px]">
            This screen is empty for now. Content will be added here.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col px-6 pt-5 pb-6 space-y-3 overflow-y-auto">
      {PM_ITEMS.map((label) => (
        <button
          key={label}
          type="button"
          onClick={() => setOpenItem(label)}
          className="w-full py-3 rounded-full bg-[#1a2a78] text-white text-sm font-semibold shadow-sm active:bg-[#152266] transition-colors"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function EmptyTab({ title }: { title: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
      </div>
      <div className="text-base font-semibold text-slate-800">{title}</div>
      <div className="text-xs text-slate-500 mt-1 max-w-[260px]">
        This screen is empty for now. Content will be added here.
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

function Shell() {
  const { user, loginAs, logout } = useAuth();
  const [active, setActive] = useState<TabKey>("billings");

  const designation = (user?.employee?.designation || "").trim().toLowerCase();
  const isSiteEngineer = designation === "site engineer";

  const visibleTabs = isSiteEngineer
    ? TABS.filter((t) => t.key !== "billings")
    : TABS;

  useEffect(() => {
    if (!visibleTabs.find((t) => t.key === active)) {
      setActive(visibleTabs[0]?.key ?? "projects");
    }
  }, [visibleTabs, active]);

  const activeTab =
    visibleTabs.find((t) => t.key === active) ?? visibleTabs[0]!;

  if (!user) {
    return (
      <>
        <LoginScreen />
        {IS_DEV && (
          <div className="fixed top-3 right-3 z-50">
            <DevUserSwitcher current={null} onPick={loginAs} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center">
      <div className="w-full max-w-md flex flex-col min-h-screen bg-white shadow-sm">
        <header className="px-5 pt-5 pb-3 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
              XX
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
              {activeTab.label}
            </h1>
          </div>
          <div className="text-right flex flex-col items-end gap-1">
            <DevUserSwitcher current={user} onPick={loginAs} />
            <div className="text-xs font-medium text-slate-700 truncate max-w-[160px]">
              {user.employee?.name || user.label || user.username}
            </div>
            {user.employee?.designation && (
              <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                {user.employee.designation}
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              className="text-[10px] text-slate-500 underline underline-offset-2"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-24">
          {active === "billings" && !isSiteEngineer ? (
            <Billings user={user} />
          ) : active === "projects" ? (
            <ProjectManagement />
          ) : (
            <EmptyTab title={activeTab.label} />
          )}
        </main>

        <nav className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none">
          <div
            className="w-full max-w-md pointer-events-auto bg-white border-t border-slate-200 grid"
            style={{
              gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))`,
            }}
          >
            {visibleTabs.map((tab) => {
              const isActive = tab.key === active;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActive(tab.key)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-3 text-[11px] font-medium transition-colors ${
                    isActive ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <span
                    className={
                      isActive ? "text-slate-900" : "text-slate-400"
                    }
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                  <span
                    className={`mt-0.5 h-0.5 w-8 rounded-full ${
                      isActive ? "bg-slate-900" : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
