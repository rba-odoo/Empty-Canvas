import { useEffect, useRef, useState } from "react";
import {
  PanField,
  IndianStateSelect,
  PincodeInput,
  EntityGstField,
  parseGstSegments,
  composeGstFromSegments,
  useGstStates,
  lookupStateByGst,
} from "./gst";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type Contractor = {
  id: string;
  name: string;
  address: string;
  state: string;
  pincode: string;
  panNo: string;
  panPhoto: string;
  gstNo: string;
  gstPhoto: string;
  aadharNo: string;
  aadharPhoto: string;
  activity: string;
  email: string;
  phoneNumber: string;
  extraPhones: string[];
  bankAccountName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankName: string;
  bankBranch: string;
};

type ContractorTextField = Exclude<keyof Contractor, "id" | "extraPhones">;

const CONTRACTOR_FIELD_DEFS: {
  key: ContractorTextField;
  label: string;
  kind: "text" | "activity" | "state" | "pincode";
  photoKey?: "panPhoto" | "gstPhoto" | "aadharPhoto";
}[] = [
  { key: "name", label: "Name", kind: "text" },
  { key: "address", label: "Address", kind: "text" },
  { key: "state", label: "State", kind: "state" },
  { key: "pincode", label: "Pincode", kind: "pincode" },
  { key: "panNo", label: "PanNo", kind: "text", photoKey: "panPhoto" },
  { key: "gstNo", label: "GstNo", kind: "text", photoKey: "gstPhoto" },
  {
    key: "aadharNo",
    label: "AadharNo",
    kind: "text",
    photoKey: "aadharPhoto",
  },
  { key: "activity", label: "Activity", kind: "activity" },
  { key: "email", label: "Email", kind: "text" },
  { key: "phoneNumber", label: "PhoneNumber", kind: "text" },
  { key: "bankAccountName", label: "A/C Holder Name", kind: "text" },
  { key: "bankAccountNo", label: "Account No", kind: "text" },
  { key: "bankIfsc", label: "IFSC Code", kind: "text" },
  { key: "bankName", label: "Bank Name", kind: "text" },
  { key: "bankBranch", label: "Branch", kind: "text" },
];

const EMPTY_CONTRACTOR: Omit<Contractor, "id"> = {
  name: "",
  address: "",
  state: "",
  pincode: "",
  panNo: "",
  panPhoto: "",
  gstNo: "",
  gstPhoto: "",
  aadharNo: "",
  aadharPhoto: "",
  activity: "",
  email: "",
  phoneNumber: "",
  extraPhones: [],
  bankAccountName: "",
  bankAccountNo: "",
  bankIfsc: "",
  bankName: "",
  bankBranch: "",
};

type Activity = { id: string; name: string };

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function Contractors({
  mode = "all",
}: {
  mode?: "form" | "list" | "all";
} = {}) {
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [expandedContractorId, setExpandedContractorId] = useState<
    string | null
  >(null);
  const [newContractor, setNewContractor] =
    useState<Omit<Contractor, "id">>(EMPTY_CONTRACTOR);
  const [newGstState, setNewGstState] = useState("");
  const [newGstSuffix, setNewGstSuffix] = useState("");
  const [gstSegs, setGstSegs] = useState<
    Record<string, { state: string; suffix: string }>
  >({});
  const gstStates = useGstStates();

  // Auto-fill the new contractor's State from the GSTIN's first 2 digits.
  useEffect(() => {
    const matched = lookupStateByGst(newGstState, gstStates);
    if (matched && newContractor.state !== matched.name) {
      setNewContractor((c) => ({ ...c, state: matched.name }));
    }
  }, [newGstState, gstStates, newContractor.state]);

  const patchTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  function debouncedPatch(path: string, body: Record<string, unknown>) {
    const key = path;
    const existing = patchTimers.current.get(key);
    if (existing) clearTimeout(existing);
    const t = setTimeout(() => {
      patchTimers.current.delete(key);
      fetch(`${API_BASE}${path}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => {});
    }, 400);
    patchTimers.current.set(key, t);
  }

  useEffect(() => {
    fetch(`${API_BASE}contractors`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) {
          const list = (rows as Partial<Contractor>[]).map((r) => ({
            ...EMPTY_CONTRACTOR,
            ...r,
            id: String(r.id ?? ""),
            extraPhones: Array.isArray(r.extraPhones) ? r.extraPhones : [],
          }));
          setContractors(list);
          const segs: Record<string, { state: string; suffix: string }> = {};
          for (const c of list) segs[c.id] = parseGstSegments(c.gstNo);
          setGstSegs(segs);
        }
      })
      .catch(() => {});
    fetch(`${API_BASE}activities`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows))
          setActivities(
            (rows as Partial<Activity>[]).map((r) => ({
              id: String(r.id ?? ""),
              name: String(r.name ?? ""),
            })),
          );
      })
      .catch(() => {});
  }, []);

  function addContractor() {
    const name = newContractor.name.trim();
    if (!name) return;
    const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const gstNo = composeGstFromSegments(
      newGstState,
      newContractor.panNo,
      newGstSuffix,
    );
    const row: Contractor = {
      ...newContractor,
      gstNo,
      name,
      id,
    };
    setContractors((prev) => [...prev, row]);
    setGstSegs((prev) => ({
      ...prev,
      [id]: { state: newGstState, suffix: newGstSuffix },
    }));
    setNewContractor(EMPTY_CONTRACTOR);
    setNewGstState("");
    setNewGstSuffix("");
    fetch(`${API_BASE}contractors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function updateContractor<K extends Exclude<keyof Contractor, "id">>(
    id: string,
    field: K,
    value: Contractor[K],
  ) {
    setContractors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)),
    );
    debouncedPatch(`contractors/${id}`, { [field]: value });
  }

  function addExtraPhone(id: string) {
    const target = contractors.find((c) => c.id === id);
    if (!target) return;
    updateContractor(id, "extraPhones", [...target.extraPhones, ""]);
  }

  function setExtraPhone(id: string, idx: number, value: string) {
    const target = contractors.find((c) => c.id === id);
    if (!target) return;
    const next = target.extraPhones.map((p, i) => (i === idx ? value : p));
    updateContractor(id, "extraPhones", next);
  }

  function removeExtraPhone(id: string, idx: number) {
    const target = contractors.find((c) => c.id === id);
    if (!target) return;
    updateContractor(
      id,
      "extraPhones",
      target.extraPhones.filter((_, i) => i !== idx),
    );
  }

  async function pickPhotoForNew(
    field: "panPhoto" | "gstPhoto" | "aadharPhoto",
    file: File | null | undefined,
  ) {
    if (!file) return;
    const data = await readFileAsDataUrl(file);
    setNewContractor((c) => ({ ...c, [field]: data }));
  }

  async function pickPhotoForExisting(
    id: string,
    field: "panPhoto" | "gstPhoto" | "aadharPhoto",
    file: File | null | undefined,
  ) {
    if (!file) return;
    const data = await readFileAsDataUrl(file);
    updateContractor(id, field, data);
  }

  function removeContractor(id: string) {
    setContractors((prev) => prev.filter((c) => c.id !== id));
    if (expandedContractorId === id) setExpandedContractorId(null);
    fetch(`${API_BASE}contractors/${id}`, { method: "DELETE" }).catch(() => {});
  }

  return (
    <>
      {mode !== "list" && (
        <>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
        Contractor
      </div>
      <div className="flex flex-col gap-3 mb-4 rounded-md border border-border bg-card p-4">
        {CONTRACTOR_FIELD_DEFS.map((f) => {
          const photoData = f.photoKey ? newContractor[f.photoKey] : "";
          return (
            <div key={f.key} className="flex flex-col gap-1.5">
              <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
                <label className="text-xs font-medium">{f.label}</label>
                <span className="text-xs text-muted-foreground">:</span>
                {f.kind === "activity" ? (
                  <select
                    value={newContractor[f.key]}
                    onChange={(e) =>
                      setNewContractor((c) => ({
                        ...c,
                        [f.key]: e.target.value,
                      }))
                    }
                    className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="">Select activity…</option>
                    {activities.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                ) : f.kind === "state" ? (
                  <IndianStateSelect
                    value={newContractor.state}
                    onChange={(v) =>
                      setNewContractor((c) => ({ ...c, state: v }))
                    }
                  />
                ) : f.kind === "pincode" ? (
                  <PincodeInput
                    value={newContractor.pincode}
                    onChange={(v) =>
                      setNewContractor((c) => ({ ...c, pincode: v }))
                    }
                  />
                ) : f.key === "gstNo" ? (
                  <EntityGstField
                    state={newGstState}
                    suffix={newGstSuffix}
                    pan={newContractor.panNo}
                    onStateChange={setNewGstState}
                    onSuffixChange={setNewGstSuffix}
                  />
                ) : f.key === "panNo" ? (
                  <PanField
                    value={newContractor.panNo}
                    onChange={(v) =>
                      setNewContractor((c) => ({ ...c, panNo: v }))
                    }
                    onEnter={addContractor}
                  />
                ) : (
                  <input
                    type="text"
                    value={newContractor[f.key]}
                    onChange={(e) =>
                      setNewContractor((c) => ({
                        ...c,
                        [f.key]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") addContractor();
                    }}
                    className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                )}
              </div>
              {f.photoKey && (
                <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
                  <span />
                  <span />
                  <div className="flex items-center gap-2 flex-wrap">
                    {photoData ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setPhotoPreview(photoData)}
                          className="h-12 w-12 rounded border border-border overflow-hidden hover:opacity-80"
                          title="Click to view"
                        >
                          <img
                            src={photoData}
                            alt={`${f.label} photo`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoPreview(photoData)}
                          className="text-xs text-primary underline"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNewContractor((c) => ({
                              ...c,
                              [f.photoKey!]: "",
                            }))
                          }
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <label className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted cursor-pointer">
                        Attach photo
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            pickPhotoForNew(f.photoKey!, e.target.files?.[0])
                          }
                        />
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {(newContractor.extraPhones ?? []).map((ph, idx) => (
          <div
            key={idx}
            className="grid grid-cols-[120px_12px_1fr_auto] items-center gap-2"
          >
            <label className="text-xs font-medium">Phone {idx + 2}</label>
            <span className="text-xs text-muted-foreground">:</span>
            <input
              type="text"
              value={ph}
              onChange={(e) =>
                setNewContractor((c) => ({
                  ...c,
                  extraPhones: c.extraPhones.map((p, i) =>
                    i === idx ? e.target.value : p,
                  ),
                }))
              }
              className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              type="button"
              onClick={() =>
                setNewContractor((c) => ({
                  ...c,
                  extraPhones: c.extraPhones.filter((_, i) => i !== idx),
                }))
              }
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Remove
            </button>
          </div>
        ))}
        <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
          <span />
          <span />
          <button
            type="button"
            onClick={() =>
              setNewContractor((c) => ({
                ...c,
                extraPhones: [...c.extraPhones, ""],
              }))
            }
            className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted self-start w-fit"
          >
            + Add phone number
          </button>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={addContractor}
            disabled={!newContractor.name.trim()}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            Add
          </button>
        </div>
      </div>
        </>
      )}

      {mode !== "form" && (contractors.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No contractors yet. Fill in the form above and click Add.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {contractors.map((c) => {
            const expanded = expandedContractorId === c.id;
            return (
              <li
                key={c.id}
                className="rounded-md border border-border bg-card"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedContractorId(expanded ? null : c.id)
                  }
                  className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-muted/40 rounded-t-md"
                >
                  <span className="text-sm font-medium">
                    {c.name || "(unnamed)"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {expanded ? "▾" : "▸"}
                  </span>
                </button>
                {expanded && (
                  <div className="border-t border-border p-4 flex flex-col gap-3">
                    {CONTRACTOR_FIELD_DEFS.map((f) => {
                      const photoData = f.photoKey ? c[f.photoKey] : "";
                      return (
                        <div key={f.key} className="flex flex-col gap-1.5">
                          <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
                            <label className="text-xs font-medium">
                              {f.label}
                            </label>
                            <span className="text-xs text-muted-foreground">
                              :
                            </span>
                            {f.kind === "activity" ? (
                              <select
                                value={c[f.key]}
                                onChange={(e) =>
                                  updateContractor(
                                    c.id,
                                    f.key,
                                    e.target.value,
                                  )
                                }
                                className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                              >
                                <option value="">Select activity…</option>
                                {activities.map((a) => (
                                  <option key={a.id} value={a.name}>
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                            ) : f.kind === "state" ? (
                              <IndianStateSelect
                                value={c.state}
                                onChange={(v) =>
                                  updateContractor(c.id, "state", v)
                                }
                              />
                            ) : f.kind === "pincode" ? (
                              <PincodeInput
                                value={c.pincode}
                                onChange={(v) =>
                                  updateContractor(c.id, "pincode", v)
                                }
                              />
                            ) : f.key === "gstNo" ? (
                              (() => {
                                const seg = gstSegs[c.id] ?? {
                                  state: "",
                                  suffix: "",
                                };
                                return (
                                  <EntityGstField
                                    state={seg.state}
                                    suffix={seg.suffix}
                                    pan={c.panNo}
                                    onStateChange={(v) => {
                                      const next = { ...seg, state: v };
                                      setGstSegs((p) => ({
                                        ...p,
                                        [c.id]: next,
                                      }));
                                      const gstNo = composeGstFromSegments(
                                        v,
                                        c.panNo,
                                        seg.suffix,
                                      );
                                      setContractors((prev) =>
                                        prev.map((x) =>
                                          x.id === c.id ? { ...x, gstNo } : x,
                                        ),
                                      );
                                      debouncedPatch(`contractors/${c.id}`, {
                                        gstNo,
                                      });
                                    }}
                                    onSuffixChange={(v) => {
                                      const next = { ...seg, suffix: v };
                                      setGstSegs((p) => ({
                                        ...p,
                                        [c.id]: next,
                                      }));
                                      const gstNo = composeGstFromSegments(
                                        seg.state,
                                        c.panNo,
                                        v,
                                      );
                                      setContractors((prev) =>
                                        prev.map((x) =>
                                          x.id === c.id ? { ...x, gstNo } : x,
                                        ),
                                      );
                                      debouncedPatch(`contractors/${c.id}`, {
                                        gstNo,
                                      });
                                    }}
                                  />
                                );
                              })()
                            ) : f.key === "panNo" ? (
                              <PanField
                                value={c.panNo}
                                onChange={(v) => {
                                  const seg = gstSegs[c.id] ?? {
                                    state: "",
                                    suffix: "",
                                  };
                                  const gstNo = composeGstFromSegments(
                                    seg.state,
                                    v,
                                    seg.suffix,
                                  );
                                  setContractors((prev) =>
                                    prev.map((x) =>
                                      x.id === c.id
                                        ? { ...x, panNo: v, gstNo }
                                        : x,
                                    ),
                                  );
                                  debouncedPatch(`contractors/${c.id}`, {
                                    panNo: v,
                                    gstNo,
                                  });
                                }}
                              />
                            ) : (
                              <input
                                type="text"
                                value={c[f.key]}
                                onChange={(e) =>
                                  updateContractor(
                                    c.id,
                                    f.key,
                                    e.target.value,
                                  )
                                }
                                className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                              />
                            )}
                          </div>
                          {f.photoKey && (
                            <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
                              <span />
                              <span />
                              <div className="flex items-center gap-2 flex-wrap">
                                {photoData ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPhotoPreview(photoData)
                                      }
                                      className="h-12 w-12 rounded border border-border overflow-hidden hover:opacity-80"
                                      title="Click to view"
                                    >
                                      <img
                                        src={photoData}
                                        alt={`${f.label} photo`}
                                        className="h-full w-full object-cover"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPhotoPreview(photoData)
                                      }
                                      className="text-xs text-primary underline"
                                    >
                                      View
                                    </button>
                                    <label className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted cursor-pointer">
                                      Replace
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) =>
                                          pickPhotoForExisting(
                                            c.id,
                                            f.photoKey!,
                                            e.target.files?.[0],
                                          )
                                        }
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateContractor(
                                          c.id,
                                          f.photoKey!,
                                          "",
                                        )
                                      }
                                      className="text-xs text-muted-foreground hover:text-destructive"
                                    >
                                      Remove
                                    </button>
                                  </>
                                ) : (
                                  <label className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted cursor-pointer">
                                    Attach photo
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) =>
                                        pickPhotoForExisting(
                                          c.id,
                                          f.photoKey!,
                                          e.target.files?.[0],
                                        )
                                      }
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(c.extraPhones ?? []).map((ph, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-[120px_12px_1fr_auto] items-center gap-2"
                      >
                        <label className="text-xs font-medium">
                          Phone {idx + 2}
                        </label>
                        <span className="text-xs text-muted-foreground">
                          :
                        </span>
                        <input
                          type="text"
                          value={ph}
                          onChange={(e) =>
                            setExtraPhone(c.id, idx, e.target.value)
                          }
                          className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={() => removeExtraPhone(c.id, idx)}
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <div className="grid grid-cols-[120px_12px_1fr] items-center gap-2">
                      <span />
                      <span />
                      <button
                        type="button"
                        onClick={() => addExtraPhone(c.id)}
                        className="text-xs px-2 py-1 rounded-md border border-border hover:bg-muted self-start w-fit"
                      >
                        + Add phone number
                      </button>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeContractor(c.id)}
                        className="text-xs text-muted-foreground hover:text-destructive"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ))}

      {photoPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPhotoPreview(null);
          }}
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img
              src={photoPreview}
              alt="Preview"
              className="max-w-full max-h-[90vh] rounded shadow-lg"
            />
            <button
              type="button"
              onClick={() => setPhotoPreview(null)}
              className="absolute top-2 right-2 h-8 w-8 rounded-full bg-background/90 text-foreground border border-border flex items-center justify-center hover:bg-background"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
