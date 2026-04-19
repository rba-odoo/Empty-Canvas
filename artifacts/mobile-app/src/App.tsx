import { useState, type ReactElement } from "react";
import Billings from "./Billings";
import { AuthProvider, LoginScreen, useAuth } from "./auth";

type TabKey = "billings" | "projects";

const TABS: { key: TabKey; label: string; icon: ReactElement }[] = [
  {
    key: "billings",
    label: "Billings",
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
  const { user, logout } = useAuth();
  const [active, setActive] = useState<TabKey>("billings");
  const activeTab = TABS.find((t) => t.key === active)!;

  if (!user) return <LoginScreen />;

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
          <div className="text-right">
            <div className="text-xs font-medium text-slate-700 truncate max-w-[140px]">
              {user.employee?.name || user.label || user.username}
            </div>
            {user.employee?.designation && (
              <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                {user.employee.designation}
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              className="mt-1 text-[10px] text-slate-500 underline underline-offset-2"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 flex flex-col pb-24">
          {active === "billings" ? (
            <Billings user={user} />
          ) : (
            <EmptyTab title={activeTab.label} />
          )}
        </main>

        <nav className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none">
          <div className="w-full max-w-md pointer-events-auto bg-white border-t border-slate-200 grid grid-cols-2">
            {TABS.map((tab) => {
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
