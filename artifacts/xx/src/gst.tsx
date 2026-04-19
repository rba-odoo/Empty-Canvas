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

export function IndianStateSelect({
  value,
  onChange,
  className,
  placeholder = "— Select state —",
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const states = useGstStates();
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={
        className ??
        "px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
      }
    >
      <option value="">{placeholder}</option>
      {states.map((s) => (
        <option key={s.code} value={s.name}>
          {s.name}
        </option>
      ))}
    </select>
  );
}

const plainInputCls =
  "px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring";

export function PincodeInput({
  value,
  onChange,
  className,
  placeholder = "Pincode",
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={className ?? `${plainInputCls} w-[140px]`}
    />
  );
}

export function parseGstSegments(gstNo: string): {
  state: string;
  suffix: string;
} {
  // Single-box mode: keep whole value in `state`, leave suffix empty.
  return { state: gstNo || "", suffix: "" };
}

export function composeGstFromSegments(
  state: string,
  pan: string,
  suffix: string,
): string {
  const s = state || "";
  // Single-box mode: when "state" holds the entire GSTIN, use it as-is.
  if (s.length > 2) return s;
  return `${s}${pan || ""}${suffix || ""}`;
}

export function EntityGstField({
  state,
  suffix,
  onStateChange,
  onSuffixChange,
}: {
  state: string;
  suffix: string;
  pan: string;
  onStateChange: (v: string) => void;
  onSuffixChange: (v: string) => void;
}) {
  // Combine any legacy split values for display, then store everything in `state`.
  const combined = (state || "").length > 2 ? state : `${state || ""}${suffix || ""}`;
  return (
    <input
      value={combined}
      onChange={(e) => {
        onStateChange(e.target.value);
        onSuffixChange("");
      }}
      placeholder="GSTIN"
      className={`${plainInputCls} w-[260px]`}
    />
  );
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
  return v;
}

export function sanitizePan(v: string): string {
  return v;
}

export function isValidPan(_v: string): boolean {
  return true;
}

export function PanField({
  value,
  onChange,
  onEnter,
  className,
  placeholder = "PAN",
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  className?: string;
  placeholder?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && onEnter) onEnter();
      }}
      placeholder={placeholder}
      className={className ?? `${plainInputCls} w-[180px]`}
    />
  );
}

export function GstNoField({
  value,
  onChange,
  onEnter,
  onStateMatched,
  className,
  placeholder = "GSTIN",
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
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && onEnter) onEnter();
      }}
      placeholder={placeholder}
      className={className ?? `${plainInputCls} w-[220px]`}
    />
  );
}
