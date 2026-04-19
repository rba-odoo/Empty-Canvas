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

function isDigitPos(i: number): boolean {
  // 0-based: positions 0,1 (state), 7-10 (PAN digits), 12 (entity), 14 (check)
  return i === 0 || i === 1 || (i >= 7 && i <= 10) || i === 12 || i === 14;
}

export function sanitizeGst(v: string): string {
  const cleaned = v.toUpperCase().replace(/[^0-9A-Z]/g, "");
  let out = "";
  for (const ch of cleaned) {
    const i = out.length;
    if (i >= 15) break;
    if (isDigitPos(i)) {
      if (/[0-9]/.test(ch)) out += ch;
    } else {
      if (/[A-Z]/.test(ch)) out += ch;
    }
  }
  return out;
}

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export function sanitizePan(v: string): string {
  const cleaned = v.toUpperCase().replace(/[^0-9A-Z]/g, "");
  let out = "";
  for (const ch of cleaned) {
    const i = out.length;
    if (i >= 10) break;
    if (i < 5 || i === 9) {
      if (/[A-Z]/.test(ch)) out += ch;
    } else {
      if (/[0-9]/.test(ch)) out += ch;
    }
  }
  return out;
}

export function isValidPan(v: string): boolean {
  return PAN_REGEX.test(v);
}

export function PanField({
  value,
  onChange,
  onEnter,
  className,
  placeholder = "ABCDE1234F",
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  className?: string;
  placeholder?: string;
}) {
  const valid = isValidPan(value);
  const empty = value.length === 0;
  const incomplete = value.length > 0 && value.length < 10;
  let status: { text: string; tone: "muted" | "ok" | "err" } | null = null;
  if (incomplete) {
    const next = value.length < 5 || value.length === 9 ? "letter" : "digit";
    status = {
      text: `Need ${10 - value.length} more (next: ${next})`,
      tone: "muted",
    };
  } else if (!empty && valid) {
    status = { text: "Valid PAN", tone: "ok" };
  } else if (!empty && !valid) {
    status = { text: "Invalid PAN format", tone: "err" };
  }
  return (
    <div className={`flex items-center gap-2 flex-wrap ${className ?? ""}`}>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(sanitizePan(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) onEnter();
        }}
        maxLength={10}
        placeholder={placeholder}
        className={`px-2 py-1.5 text-sm rounded border bg-background focus:outline-none focus:ring-1 focus:ring-ring w-[150px] font-mono uppercase tracking-wider ${
          !empty && !valid && value.length === 10
            ? "border-red-500"
            : "border-border"
        }`}
      />
      <span className="text-xs text-muted-foreground tabular-nums">
        {value.length}/10
      </span>
      <span className="text-xs text-muted-foreground italic">
        5 letters + 4 digits + 1 letter
      </span>
      {status && (
        <span
          className={`text-xs ${
            status.tone === "err"
              ? "text-red-600"
              : status.tone === "ok"
                ? "text-green-600"
                : "text-muted-foreground italic"
          }`}
        >
          {status.text}
        </span>
      )}
    </div>
  );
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
