import { useState } from "react";

type TabKey = "billings" | "projects";

const TABS: { key: TabKey; label: string; icon: JSX.Element }[] = [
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
  const [active, setActive] = useState<TabKey>("billings");
  const activeTab = TABS.find((t) => t.key === active)!;

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center">
      <div className="w-full max-w-md flex flex-col min-h-screen bg-white shadow-sm">
        <header className="px-5 pt-5 pb-3 border-b border-slate-100">
          <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
            XX
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mt-0.5">
            {activeTab.label}
          </h1>
        </header>

        <main className="flex-1 flex flex-col pb-24">
          <EmptyTab title={activeTab.label} />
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
