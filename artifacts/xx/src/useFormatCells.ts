import { useCallback, useEffect, useRef, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;
const ENDPOINT = `${API_BASE}payment-cert-template`;
const DEBOUNCE_MS = 600;

export type SaveState = "idle" | "saving" | "saved" | "error";

type Cells = Record<string, string>;

/**
 * Persistence hook for a contractor-bill-master format.
 *
 * Each format owns a single top-level namespace inside the shared
 * payment-cert-template config blob (e.g. `pcCells`, `billCells`). The hook:
 *
 *   - Loads only the namespace's cells on mount.
 *   - Debounces edits (600ms) and PATCHes only that namespace, so concurrent
 *     edits in different formats never overwrite each other.
 *   - Flushes the pending save immediately if the component unmounts (e.g.
 *     when switching tabs).
 *   - Flushes on page hide / before-unload via sendBeacon so closing the
 *     browser tab mid-debounce does not lose the latest edit.
 */
export function useFormatCells(namespace: string) {
  const [overrides, setOverrides] = useState<Cells>({});
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const pendingRef = useRef<Cells | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const idleResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- network ---------------------------------------------------------
  const performSave = useCallback(
    async (cells: Cells) => {
      inFlightRef.current = true;
      setSaveState("saving");
      try {
        const res = await fetch(ENDPOINT, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patch: { [namespace]: cells } }),
        });
        if (!res.ok) {
          setSaveState("error");
        } else {
          setSaveState("saved");
          if (idleResetRef.current) clearTimeout(idleResetRef.current);
          idleResetRef.current = setTimeout(() => {
            setSaveState((s) => (s === "saved" ? "idle" : s));
          }, 1200);
        }
      } catch {
        setSaveState("error");
      } finally {
        inFlightRef.current = false;
        // If new edits arrived while we were saving, schedule another save.
        if (pendingRef.current) {
          const next = pendingRef.current;
          pendingRef.current = null;
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            void performSave(next);
          }, DEBOUNCE_MS);
        }
      }
    },
    [namespace],
  );

  const flushNow = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const cells = pendingRef.current;
    if (cells) {
      pendingRef.current = null;
      void performSave(cells);
    }
  }, [performSave]);

  // ---- load on mount ---------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    fetch(ENDPOINT)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const raw = data?.config;
        if (raw) {
          try {
            const cfg = typeof raw === "string" ? JSON.parse(raw) : raw;
            if (cfg && typeof cfg === "object") {
              const ns = (cfg as Record<string, unknown>)[namespace];
              if (ns && typeof ns === "object" && !Array.isArray(ns)) {
                setOverrides(ns as Cells);
              }
            }
          } catch {
            /* ignore */
          }
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [namespace]);

  // ---- flush on page hide / unload ------------------------------------
  useEffect(() => {
    const onUnload = () => {
      const cells = pendingRef.current;
      if (!cells) return;
      // Best-effort synchronous send. The browser may abort an in-flight
      // fetch when the page unloads, so use sendBeacon if available.
      try {
        const body = JSON.stringify({ patch: { [namespace]: cells } });
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.sendBeacon === "function"
        ) {
          const blob = new Blob([body], { type: "application/json" });
          navigator.sendBeacon(ENDPOINT, blob);
        } else {
          void fetch(ENDPOINT, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: true,
          });
        }
      } catch {
        /* swallow — page is going away */
      }
    };
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [namespace]);

  // ---- flush on unmount (tab switch) ----------------------------------
  useEffect(() => {
    return () => {
      flushNow();
    };
  }, [flushNow]);

  // ---- public api ------------------------------------------------------
  const setCell = useCallback(
    (key: string, value: string) => {
      setOverrides((prev) => {
        if (prev[key] === value) return prev;
        const next = { ...prev, [key]: value };
        pendingRef.current = next;
        if (timerRef.current) clearTimeout(timerRef.current);
        // If a save is currently in flight, defer scheduling — the tail of
        // performSave will pick up pendingRef once it completes.
        if (!inFlightRef.current) {
          setSaveState("saving");
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            const cells = pendingRef.current;
            if (cells) {
              pendingRef.current = null;
              void performSave(cells);
            }
          }, DEBOUNCE_MS);
        }
        return next;
      });
    },
    [performSave],
  );

  const cell = useCallback(
    (key: string, def = "") => overrides[key] ?? def,
    [overrides],
  );

  return { overrides, loaded, saveState, setCell, cell, flushNow };
}

export function saveStateLabel(loaded: boolean, s: SaveState): string {
  if (!loaded) return "Loading…";
  switch (s) {
    case "saving":
      return "Saving…";
    case "saved":
      return "Saved";
    case "error":
      return "Save failed";
    default:
      return "Click any text to edit";
  }
}
