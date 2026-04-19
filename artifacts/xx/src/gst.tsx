import { useEffect, useState } from "react";

export const GST_STATES_KEY = "xx.gstStates.v1";

export type GstState = { code: string; name: string };

export function loadGstStates(): GstState[] {
  try {
    const raw = localStorage.getItem(GST_STATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function useGstStates(): GstState[] {
  const [states, setStates] = useState<GstState[]>(() => loadGstStates());
  useEffect(() => {
    function reload() {
      setStates(loadGstStates());
    }
    function onStorage(e: StorageEvent) {
      if (e.key === GST_STATES_KEY) reload();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", reload);
    };
  }, []);
  return states;
}

export function lookupStateByGst(
  gst: string,
  states: GstState[],
): GstState | null {
  const code = (gst || "").slice(0, 2);
  if (code.length < 2) return null;
  return states.find((s) => s.code === code) ?? null;
}

export function sanitizeGst(v: string): string {
  return v.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
}

export function GstNoField({
  value,
  onChange,
  onEnter,
  onStateMatched,
  className,
  placeholder = "15-char GSTIN",
  showStateName = true,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  onStateMatched?: (state: GstState | null) => void;
  className?: string;
  placeholder?: string;
  showStateName?: boolean;
}) {
  const states = useGstStates();
  const matched = lookupStateByGst(value, states);
  const lastEmitted = matched?.code ?? "";
  useEffect(() => {
    if (onStateMatched) onStateMatched(matched);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEmitted]);
  return (
    <div className={`flex items-center gap-2 flex-wrap ${className ?? ""}`}>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(sanitizeGst(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) onEnter();
        }}
        maxLength={15}
        placeholder={placeholder}
        className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring w-[200px] font-mono uppercase tracking-wider"
      />
      <span className="text-xs text-muted-foreground tabular-nums">
        {value.length}/15
      </span>
      {showStateName && (
        <span
          className={`text-xs ${
            matched ? "text-foreground" : "text-muted-foreground italic"
          }`}
        >
          {matched
            ? matched.name
            : value.length >= 2
              ? `Unknown state code "${value.slice(0, 2)}"`
              : "State will appear here"}
        </span>
      )}
    </div>
  );
}
