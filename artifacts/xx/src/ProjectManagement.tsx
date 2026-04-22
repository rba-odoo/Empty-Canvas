import { useEffect, useRef, useState } from "react";

const API_BASE = `${import.meta.env.BASE_URL}api/`;

type PmKind =
  | "type"
  | "location"
  | "phase"
  | "bhk"
  | "designer"
  | "principalDesigner"
  | "projectManager";

const PM_KINDS: { kind: PmKind; label: string }[] = [
  { kind: "type", label: "Type" },
  { kind: "location", label: "Location" },
  { kind: "phase", label: "Phase" },
  { kind: "bhk", label: "BHK" },
  { kind: "designer", label: "Designer" },
  { kind: "principalDesigner", label: "Principal Designer" },
  { kind: "projectManager", label: "Project Manager" },
];

type PmMaster = { id: string; kind: PmKind; name: string; code: string };

const KINDS_REQUIRING_CODE: PmKind[] = ["type", "location", "phase"];
function requiresCode(kind: PmKind) {
  return KINDS_REQUIRING_CODE.includes(kind);
}

type Project = {
  id: string;
  clientFirstName: string;
  clientLastName: string;
  contactNumber1: string;
  relativeFirstName: string;
  relativeLastName: string;
  contactNumber2: string;
  emailAddresses: string[];
  type: string;
  bhk: string;
  location: string;
  designer: string;
  phase: string;
  principalDesigner: string;
  blockNo: string;
  projectManager: string;
  flatNo: string;
};

const EMPTY_PROJECT: Omit<Project, "id"> = {
  clientFirstName: "",
  clientLastName: "",
  contactNumber1: "",
  relativeFirstName: "",
  relativeLastName: "",
  contactNumber2: "",
  emailAddresses: ["", "", ""],
  type: "",
  bhk: "",
  location: "",
  designer: "",
  phase: "",
  principalDesigner: "",
  blockNo: "",
  projectManager: "",
  flatNo: "",
};

type Tab = "newProject" | "projects" | "masters";

export default function ProjectManagement({
  tab: tabProp,
  onTabChange,
  currentUser,
}: {
  tab?: Tab;
  onTabChange?: (t: Tab) => void;
  currentUser?: { name?: string; role?: string } | null;
} = {}) {
  const [tabInternal, setTabInternal] = useState<Tab>("newProject");
  const tab = tabProp ?? tabInternal;
  const setTab = (t: Tab) => {
    if (tabProp === undefined) setTabInternal(t);
    onTabChange?.(t);
  };
  const externallyControlled = tabProp !== undefined;
  const [pmMasters, setPmMasters] = useState<PmMaster[]>([]);
  const [newByKind, setNewByKind] = useState<Record<string, string>>({});
  const [newCodeByKind, setNewCodeByKind] = useState<Record<string, string>>(
    {},
  );
  const [projects, setProjects] = useState<Project[]>([]);
  const [draft, setDraft] = useState<Omit<Project, "id">>(EMPTY_PROJECT);
  const [partError, setPartError] = useState<{ id: string; message: string } | null>(
    null,
  );
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(
    null,
  );

  const patchTimers = useRef<Map<string, number>>(new Map());
  function debouncedPatch(path: string, body: Record<string, unknown>) {
    const existing = patchTimers.current.get(path);
    if (existing) window.clearTimeout(existing);
    const handle = window.setTimeout(() => {
      patchTimers.current.delete(path);
      fetch(`${API_BASE}${path}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => {});
    }, 400);
    patchTimers.current.set(path, handle);
  }

  useEffect(() => {
    fetch(`${API_BASE}pm-masters`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows))
          setPmMasters(
            (rows as Partial<PmMaster>[]).map((r) => ({
              id: String(r.id ?? ""),
              kind: r.kind as PmKind,
              name: String(r.name ?? ""),
              code: String(r.code ?? ""),
            })),
          );
      })
      .catch(() => {});
    fetch(`${API_BASE}projects`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) {
          setProjects(
            (rows as Partial<Project>[]).map((r) => ({
              ...EMPTY_PROJECT,
              ...r,
              id: String(r.id ?? ""),
              emailAddresses:
                Array.isArray(r.emailAddresses) && r.emailAddresses.length > 0
                  ? r.emailAddresses
                  : ["", "", ""],
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  function optionsFor(kind: PmKind) {
    return pmMasters.filter((m) => m.kind === kind);
  }

  function codeFor(kind: PmKind, name: string) {
    if (!name) return "";
    const m = pmMasters.find((x) => x.kind === kind && x.name === name);
    return (m?.code ?? "").trim();
  }

  function buildProjectCode(p: Pick<
    Project,
    "type" | "location" | "phase" | "blockNo" | "flatNo"
  >) {
    const block = (p.blockNo ?? "").trim();
    const flat = (p.flatNo ?? "").trim();
    const blockFlat = `${block}${flat}`;
    return [
      codeFor("type", p.type),
      codeFor("location", p.location),
      codeFor("phase", p.phase),
      blockFlat,
    ]
      .filter((s) => s.length > 0)
      .join("-");
  }

  function addPmMaster(kind: PmKind) {
    const name = (newByKind[kind] ?? "").trim();
    const code = (newCodeByKind[kind] ?? "").trim();
    if (!name) return;
    if (requiresCode(kind) && !code) return;
    const row: PmMaster = {
      id: `pm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      name,
      code,
    };
    setPmMasters((prev) => [...prev, row]);
    setNewByKind((m) => ({ ...m, [kind]: "" }));
    setNewCodeByKind((m) => ({ ...m, [kind]: "" }));
    fetch(`${API_BASE}pm-masters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function renamePmMaster(id: string, name: string) {
    setPmMasters((prev) =>
      prev.map((m) => (m.id === id ? { ...m, name } : m)),
    );
    debouncedPatch(`pm-masters/${id}`, { name });
  }

  function recodePmMaster(id: string, code: string) {
    setPmMasters((prev) =>
      prev.map((m) => (m.id === id ? { ...m, code } : m)),
    );
    debouncedPatch(`pm-masters/${id}`, { code });
  }

  function removePmMaster(id: string) {
    setPmMasters((prev) => prev.filter((m) => m.id !== id));
    fetch(`${API_BASE}pm-masters/${id}`, { method: "DELETE" }).catch(() => {});
  }

  function addProject() {
    const fn = draft.clientFirstName.trim();
    const ln = draft.clientLastName.trim();
    if (!fn && !ln) return;
    const row: Project = {
      ...draft,
      id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setProjects((prev) => [...prev, row]);
    setDraft(EMPTY_PROJECT);
    fetch(`${API_BASE}projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function updateProject<K extends Exclude<keyof Project, "id">>(
    id: string,
    field: K,
    value: Project[K],
  ) {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)),
    );
    debouncedPatch(`projects/${id}`, { [field]: value });
  }

  function addPart2(source: Project) {
    const flat = (source.flatNo ?? "").trim();
    const m = flat.match(/^(.*)-P(\d+)$/);
    const currentPart = m ? parseInt(m[2], 10) : 1;
    const nextPart = currentPart + 1;
    const nextFlat = m ? `${m[1]}-P${nextPart}` : `${flat}-P${nextPart}`;
    const exists = projects.some(
      (p) =>
        p.id !== source.id &&
        (p.flatNo ?? "").trim() === nextFlat &&
        (p.blockNo ?? "").trim() === (source.blockNo ?? "").trim() &&
        (p.type ?? "") === (source.type ?? "") &&
        (p.location ?? "") === (source.location ?? "") &&
        (p.phase ?? "") === (source.phase ?? ""),
    );
    if (exists) {
      setPartError({
        id: source.id,
        message: `P${nextPart} already exists. To create P${nextPart + 1}, click + on the P${nextPart} project instead.`,
      });
      return;
    }
    setPartError(null);
    const row: Project = {
      ...source,
      id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      flatNo: nextFlat,
    };
    setProjects((prev) => [...prev, row]);
    fetch(`${API_BASE}projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function removeProject(id: string) {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (expandedProjectId === id) setExpandedProjectId(null);
    fetch(`${API_BASE}projects/${id}`, { method: "DELETE" }).catch(() => {});
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto">
        {!externallyControlled && (
          <div className="flex items-center gap-1 mb-5 border-b border-border">
            {(
              [
                ["newProject", "New Project"],
                ["projects", "Projects"],
                ["masters", "Masters"],
              ] as [Tab, string][]
            ).map(([key, label]) => (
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
        )}

        {tab === "masters" && (
          <div className="flex flex-col gap-5">
            {PM_KINDS.map(({ kind, label }) => {
              const items = optionsFor(kind);
              const needsCode = requiresCode(kind);
              const nameVal = newByKind[kind] ?? "";
              const codeVal = newCodeByKind[kind] ?? "";
              const canAdd =
                nameVal.trim().length > 0 &&
                (!needsCode || codeVal.trim().length > 0);
              return (
                <section
                  key={kind}
                  className="rounded-md border border-border bg-card p-4"
                >
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
                    {label}
                  </div>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={nameVal}
                      onChange={(e) =>
                        setNewByKind((m) => ({
                          ...m,
                          [kind]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && canAdd) addPmMaster(kind);
                      }}
                      placeholder={`Add ${label.toLowerCase()}…`}
                      className="flex-1 min-w-0 px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    {needsCode && (
                      <input
                        type="text"
                        value={codeVal}
                        onChange={(e) =>
                          setNewCodeByKind((m) => ({
                            ...m,
                            [kind]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && canAdd) addPmMaster(kind);
                        }}
                        placeholder="Code *"
                        className="w-28 shrink-0 px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => addPmMaster(kind)}
                      disabled={!canAdd}
                      className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      Add
                    </button>
                  </div>
                  {needsCode && nameVal.trim() && !codeVal.trim() && (
                    <p className="text-[11px] text-destructive mb-2">
                      Code is required for {label}.
                    </p>
                  )}
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">None yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {items.map((m) => (
                        <li key={m.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={m.name}
                            onChange={(e) =>
                              renamePmMaster(m.id, e.target.value)
                            }
                            className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                          />
                          {needsCode && (
                            <input
                              type="text"
                              value={m.code}
                              onChange={(e) =>
                                recodePmMaster(m.id, e.target.value)
                              }
                              placeholder="Code"
                              className="w-28 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => removePmMaster(m.id)}
                            className="text-xs text-muted-foreground hover:text-destructive"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {tab === "newProject" && (
          <ProjectForm
            draft={draft}
            setDraft={setDraft}
            onSubmit={() => {
              addProject();
              setTab("projects");
            }}
            optionsFor={optionsFor}
            projectCode={buildProjectCode(draft)}
            submitLabel="Create Project"
          />
        )}

        {tab === "projects" && (() => {
          const norm = (s: string | undefined | null) =>
            String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
          const myName = norm(currentUser?.name);
          const role = currentUser?.role;
          const visibleProjects =
            role === "designer" && myName
              ? projects.filter((p) => norm(p.designer) === myName)
              : role === "principalDesigner" && myName
                ? projects.filter(
                    (p) => norm(p.principalDesigner) === myName,
                  )
                : projects;
          const emptyMsg =
            role === "designer"
              ? "No projects assigned to you as Designer."
              : role === "principalDesigner"
                ? "No projects assigned to you as Principal Designer."
                : "No projects yet. Fill in the form above and create one.";
          return (
          <div className="flex flex-col gap-6">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
                Projects ({visibleProjects.length})
              </div>
              {visibleProjects.length === 0 ? (
                <p className="text-xs text-muted-foreground">{emptyMsg}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {visibleProjects.map((p) => {
                    const expanded = expandedProjectId === p.id;
                    const fullName =
                      `${p.clientFirstName} ${p.clientLastName}`.trim() ||
                      "(unnamed client)";
                    const projectCode = buildProjectCode(p);
                    return (
                      <li
                        key={p.id}
                        className="rounded-md border border-border bg-card"
                      >
                        <div className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/40 rounded-t-md">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProjectId(expanded ? null : p.id)
                            }
                            className="flex-1 flex items-center justify-between text-left min-w-0 gap-3"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              {projectCode && (
                                <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted text-foreground shrink-0">
                                  {projectCode}
                                </span>
                              )}
                              <span className="text-sm font-medium truncate">
                                {fullName}
                              </span>
                            </span>
                            <span className="text-xs text-muted-foreground shrink-0">
                              {[p.type, p.bhk, p.location]
                                .filter(Boolean)
                                .join(" · ")}{" "}
                              {expanded ? "▾" : "▸"}
                            </span>
                          </button>
                          <button
                            type="button"
                            title="Create next part"
                            onClick={(e) => {
                              e.stopPropagation();
                              addPart2(p);
                            }}
                            className="ml-2 h-6 w-6 shrink-0 rounded-full border border-border text-sm leading-none flex items-center justify-center hover:bg-muted"
                          >
                            +
                          </button>
                        </div>
                        {partError?.id === p.id && (
                          <div className="px-3 py-2 border-t border-border bg-destructive/10 text-destructive text-xs flex items-start justify-between gap-3">
                            <span>{partError.message}</span>
                            <button
                              type="button"
                              onClick={() => setPartError(null)}
                              className="shrink-0 text-destructive/70 hover:text-destructive"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                        {expanded && (
                          <div className="border-t border-border p-4">
                            <ProjectFormInline
                              project={p}
                              onChange={(field, value) =>
                                updateProject(p.id, field, value)
                              }
                              optionsFor={optionsFor}
                              projectCode={projectCode}
                            />
                            <div className="flex justify-end mt-3">
                              <button
                                type="button"
                                onClick={() => removeProject(p.id)}
                                className="text-xs text-muted-foreground hover:text-destructive"
                              >
                                Remove project
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
          );
        })()}
      </div>
    </div>
  );
}

type ProjectFieldsProps = {
  value: Omit<Project, "id">;
  onField: <K extends Exclude<keyof Project, "id">>(
    field: K,
    value: Project[K],
  ) => void;
  optionsFor: (kind: PmKind) => PmMaster[];
};

function ProjectFields({ value, onField, optionsFor }: ProjectFieldsProps) {
  const isIndividualHouse =
    value.type.trim().toLowerCase().replace(/\s+/g, "") === "individualhouse";
  return (
    <div className="flex flex-col gap-5">
      <FieldGroup title="Client Personal Details">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <TextField
            label="First Name"
            value={value.clientFirstName}
            onChange={(v) => onField("clientFirstName", v)}
          />
          <TextField
            label="Last Name"
            value={value.clientLastName}
            onChange={(v) => onField("clientLastName", v)}
          />
          <TextField
            label="Contact Number 1"
            value={value.contactNumber1}
            onChange={(v) => onField("contactNumber1", v)}
          />
        </div>
      </FieldGroup>

      <FieldGroup title="Relative Details">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <TextField
            label="First Name"
            value={value.relativeFirstName}
            onChange={(v) => onField("relativeFirstName", v)}
          />
          <TextField
            label="Last Name"
            value={value.relativeLastName}
            onChange={(v) => onField("relativeLastName", v)}
          />
          <TextField
            label="Contact Number 2"
            value={value.contactNumber2}
            onChange={(v) => onField("contactNumber2", v)}
          />
        </div>
      </FieldGroup>

      <FieldGroup title="Email Address">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <TextField
              key={i}
              label={`Email Address ${i + 1}`}
              value={value.emailAddresses[i] ?? ""}
              onChange={(v) => {
                const next = [...value.emailAddresses];
                while (next.length < 3) next.push("");
                next[i] = v;
                onField("emailAddresses", next);
              }}
            />
          ))}
        </div>
      </FieldGroup>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
        <SelectField
          label="Type"
          value={value.type}
          onChange={(v) => onField("type", v)}
          options={optionsFor("type")}
        />
        <SelectField
          label="BHK"
          value={isIndividualHouse ? "" : value.bhk}
          onChange={(v) => onField("bhk", v)}
          options={optionsFor("bhk")}
          disabled={isIndividualHouse}
          lockHint={
            isIndividualHouse ? "Not applicable for Individual House" : undefined
          }
        />
        <SelectField
          label="Location"
          value={isIndividualHouse ? "" : value.location}
          onChange={(v) => onField("location", v)}
          options={optionsFor("location")}
          disabled={isIndividualHouse}
          lockHint={
            isIndividualHouse ? "Not applicable for Individual House" : undefined
          }
        />
        <SelectField
          label="Designer"
          value={value.designer}
          onChange={(v) => onField("designer", v)}
          options={optionsFor("designer")}
        />
        <SelectField
          label="Phase"
          value={value.phase}
          onChange={(v) => onField("phase", v)}
          options={optionsFor("phase")}
        />
        <SelectField
          label="Principal Designer"
          value={value.principalDesigner}
          onChange={(v) => onField("principalDesigner", v)}
          options={optionsFor("principalDesigner")}
        />
        <TextField
          label="BlockNo"
          value={isIndividualHouse ? "" : value.blockNo}
          onChange={(v) => onField("blockNo", v)}
          inline
          disabled={isIndividualHouse}
          lockHint={
            isIndividualHouse ? "Not applicable for Individual House" : undefined
          }
        />
        <SelectField
          label="Project Manager"
          value={value.projectManager}
          onChange={(v) => onField("projectManager", v)}
          options={optionsFor("projectManager")}
        />
        <TextField
          label="Flat No / Plot No"
          value={value.flatNo}
          onChange={(v) => onField("flatNo", v)}
          inline
        />
      </div>
    </div>
  );
}

function ProjectCodeBanner({ code }: { code: string }) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded border border-border bg-muted/40 px-3 py-2">
      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
        Project Code
      </span>
      <span className="text-sm font-mono font-semibold">
        {code || <span className="text-muted-foreground">—</span>}
      </span>
    </div>
  );
}

function ProjectForm({
  draft,
  setDraft,
  onSubmit,
  optionsFor,
  projectCode,
  submitLabel,
}: {
  draft: Omit<Project, "id">;
  setDraft: (
    updater: (prev: Omit<Project, "id">) => Omit<Project, "id">,
  ) => void;
  onSubmit: () => void;
  optionsFor: (kind: PmKind) => PmMaster[];
  projectCode: string;
  submitLabel: string;
}) {
  return (
    <div className="rounded-md border border-border bg-card p-5">
      <ProjectCodeBanner code={projectCode} />
      <ProjectFields
        value={draft}
        onField={(field, value) =>
          setDraft((d) => ({ ...d, [field]: value }))
        }
        optionsFor={optionsFor}
      />
      <div className="flex justify-end mt-4">
        <button
          type="button"
          onClick={onSubmit}
          className="text-xs px-4 py-2 rounded-md border border-foreground bg-foreground text-background hover:opacity-90"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

function ProjectFormInline({
  project,
  onChange,
  optionsFor,
  projectCode,
}: {
  project: Project;
  onChange: <K extends Exclude<keyof Project, "id">>(
    field: K,
    value: Project[K],
  ) => void;
  optionsFor: (kind: PmKind) => PmMaster[];
  projectCode: string;
}) {
  return (
    <>
      <ProjectCodeBanner code={projectCode} />
      <ProjectFields
        value={project}
        onField={onChange}
        optionsFor={optionsFor}
      />
    </>
  );
}

function FieldGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[11px] font-semibold tracking-wide text-foreground mb-2">
        {title} :
      </div>
      {children}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  inline = false,
  disabled = false,
  lockHint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  inline?: boolean;
  disabled?: boolean;
  lockHint?: string;
}) {
  const lockedClass = disabled
    ? "bg-muted text-muted-foreground cursor-not-allowed opacity-60"
    : "bg-background";
  if (inline) {
    return (
      <div className="grid grid-cols-[160px_12px_1fr] items-center gap-2">
        <label
          className={`text-xs font-medium ${disabled ? "text-muted-foreground" : ""}`}
        >
          {label}
          {disabled && <span className="ml-1">🔒</span>}
        </label>
        <span className="text-xs text-muted-foreground">:</span>
        <div className="flex flex-col gap-0.5">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            title={lockHint}
            className={`px-2 py-1.5 text-sm rounded border border-border focus:outline-none focus:ring-1 focus:ring-ring ${lockedClass}`}
          />
          {disabled && lockHint && (
            <span className="text-[10px] text-muted-foreground italic">
              {lockHint}
            </span>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <label
        className={`text-[11px] text-muted-foreground ${disabled ? "opacity-60" : ""}`}
      >
        {label}
        {disabled && <span className="ml-1">🔒</span>}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        disabled={disabled}
        title={lockHint}
        className={`px-2 py-1.5 text-sm rounded border border-border focus:outline-none focus:ring-1 focus:ring-ring ${lockedClass}`}
      />
      {disabled && lockHint && (
        <span className="text-[10px] text-muted-foreground italic">
          {lockHint}
        </span>
      )}
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  disabled = false,
  lockHint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: PmMaster[];
  disabled?: boolean;
  lockHint?: string;
}) {
  const lockedClass = disabled
    ? "bg-muted text-muted-foreground cursor-not-allowed opacity-60"
    : "bg-background";
  return (
    <div className="grid grid-cols-[160px_12px_1fr] items-center gap-2">
      <label
        className={`text-xs font-medium ${disabled ? "text-muted-foreground" : ""}`}
      >
        {label}
        {disabled && <span className="ml-1">🔒</span>}
      </label>
      <span className="text-xs text-muted-foreground">:</span>
      <div className="flex flex-col gap-0.5">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          title={lockHint}
          className={`px-2 py-1.5 text-sm rounded border border-border focus:outline-none focus:ring-1 focus:ring-ring ${lockedClass}`}
        >
          <option value="">Select…</option>
          {options.map((o) => (
            <option key={o.id} value={o.name}>
              {o.name}
            </option>
          ))}
        </select>
        {disabled && lockHint && (
          <span className="text-[10px] text-muted-foreground italic">
            {lockHint}
          </span>
        )}
      </div>
    </div>
  );
}
