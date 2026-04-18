import { useState } from "react";

type FinanceTab = "client" | "contractor" | "petty";

const TABS: [FinanceTab, string][] = [
  ["client", "Client Payment"],
  ["contractor", "Contractor Bills"],
  ["petty", "Petty Cash"],
];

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
      </div>
    </div>
  );
}
