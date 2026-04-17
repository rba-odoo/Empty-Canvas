import { useRef, useState, useEffect } from "react";
import ProjectManagement from "./ProjectManagement";

type ShapeKind = "square" | "triangle" | "line";

type PlacedShape = {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  dimX: number; // width  (m)
  dimY: number; // depth  (m)  — informational, not visualized in 2D
  dimZ: number; // height (m)
  typeId: string; // references TypeItem.id
  locked: boolean; // pinned in place, ignored by neighbor shifts
  moveZ: number; // Z offset (depth) — informational, used in 3D later
  orientation?: "h" | "v"; // line only — horizontal or vertical
};

type TypeItem = {
  id: string;
  name: string;
  short: string; // 2-letter short form
  dims: { x: boolean; y: boolean; z: boolean };
};

type ShelfFieldKey = "length" | "distance" | "depth";

type ShelfType = {
  id: string;
  name: string;
  short: string; // 2-letter short form
  dims: { length: boolean; distance: boolean; depth: boolean };
  axes: { x: boolean; y: boolean; z: boolean };
};

function getShelfFields(
  name: string,
): { key: ShelfFieldKey; label: string }[] {
  const n = name.trim().toLowerCase();
  const isFull = n.includes("full");
  const isVertical = n.includes("vertical");
  if (isFull) {
    return [
      { key: "distance", label: "Distance" },
      { key: "depth", label: "Depth" },
    ];
  }
  return [
    { key: "length", label: isVertical ? "Height" : "Length" },
    { key: "distance", label: "Distance" },
    { key: "depth", label: "Depth" },
  ];
}

type Contractor = {
  id: string;
  name: string;
  address: string;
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
};

type ContractorTextField = Exclude<
  keyof Contractor,
  "id" | "extraPhones"
>;

const CONTRACTOR_FIELD_DEFS: {
  key: ContractorTextField;
  label: string;
  kind: "text" | "activity";
  photoKey?: "panPhoto" | "gstPhoto" | "aadharPhoto";
}[] = [
  { key: "name", label: "Name", kind: "text" },
  { key: "address", label: "Address", kind: "text" },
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
];

const EMPTY_CONTRACTOR: Omit<Contractor, "id"> = {
  name: "",
  address: "",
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
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

type Activity = {
  id: string;
  name: string;
  subactivities: string[];
  checklist: string[];
};

type DimAxis = "x" | "y" | "z";

type Side = "top" | "bottom" | "left" | "right";

type CopyLine = {
  id: string;
  shapeId: string;
  side: Side;
  sign: "+" | "-";
  shelfTypeId: string;
  length: number; // m, omitted for "full" (uses shape edge length)
  distance: number; // m, offset from side
  depth: number; // m, informational / line thickness
  axes: { x: boolean; y: boolean; z: boolean };
};

const API_BASE = `${import.meta.env.BASE_URL}api/`;

const DEFAULT_SIZE = 80;
const SNAP_DISTANCE = 24;
const SCALE = 100; // px per meter  (e.g. 0.8m → 80px)
const MIN_PX = 24;
const MAX_PX = 600;

const LINE_THIN_PX = 2;
function lineLengthPx(s: PlacedShape) {
  if (s.dimX > 0) return Math.max(MIN_PX, Math.min(MAX_PX, s.dimX * SCALE));
  return DEFAULT_SIZE;
}
function shapeWidth(s: PlacedShape) {
  if (s.kind === "line") {
    const o = s.orientation ?? "h";
    return o === "h" ? lineLengthPx(s) : LINE_THIN_PX;
  }
  if (s.dimX > 0) return Math.max(MIN_PX, Math.min(MAX_PX, s.dimX * SCALE));
  return DEFAULT_SIZE;
}
function shapeHeight(s: PlacedShape) {
  if (s.kind === "line") {
    const o = s.orientation ?? "h";
    return o === "v" ? lineLengthPx(s) : LINE_THIN_PX;
  }
  if (s.dimY > 0) return Math.max(MIN_PX, Math.min(MAX_PX, s.dimY * SCALE));
  return DEFAULT_SIZE;
}

function ShapeGlyph({
  kind,
  width,
  height,
}: {
  kind: ShapeKind;
  width: number;
  height: number;
}) {
  if (kind === "square") {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <rect
          x="2"
          y="2"
          width={width - 4}
          height={height - 4}
          fill="none"
          className="stroke-foreground"
          strokeWidth="2"
        />
      </svg>
    );
  }
  if (kind === "line") {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <rect
          x="0"
          y="0"
          width={width}
          height={height}
          className="fill-foreground"
        />
      </svg>
    );
  }
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polygon
        points={`2,${height - 2} ${width - 2},${height - 2} 2,2`}
        fill="none"
        className="stroke-foreground"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function snapToNeighbors(
  x: number,
  y: number,
  w: number,
  h: number,
  others: PlacedShape[],
  canvasW: number,
  canvasH: number,
): { x: number; y: number } {
  let bestX = x;
  let bestY = y;
  let bestDx = SNAP_DISTANCE + 1;
  let bestDy = SNAP_DISTANCE + 1;

  for (const o of others) {
    const ow = shapeWidth(o);
    const oh = shapeHeight(o);

    const vOverlap = !(y + h <= o.y || y >= o.y + oh);
    if (vOverlap) {
      const dRight = Math.abs(x - (o.x + ow));
      if (dRight < bestDx) {
        bestDx = dRight;
        bestX = o.x + ow;
        bestY = o.y;
      }
      const dLeft = Math.abs(x + w - o.x);
      if (dLeft < bestDx) {
        bestDx = dLeft;
        bestX = o.x - w;
        bestY = o.y;
      }
    }
    const hOverlap = !(x + w <= o.x || x >= o.x + ow);
    if (hOverlap) {
      const dBottom = Math.abs(y - (o.y + oh));
      if (dBottom < bestDy) {
        bestDy = dBottom;
        bestY = o.y + oh;
        bestX = o.x;
      }
      const dTop = Math.abs(y + h - o.y);
      if (dTop < bestDy) {
        bestDy = dTop;
        bestY = o.y - h;
        bestX = o.x;
      }
    }
  }

  bestX = Math.max(0, Math.min(canvasW - w, bestX));
  bestY = Math.max(0, Math.min(canvasH - h, bestY));
  return { x: bestX, y: bestY };
}

function AxesOverlay() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const xTicks: number[] = [];
  const yTicks: number[] = [];
  for (let i = 0; i * SCALE <= size.w; i++) xTicks.push(i);
  for (let i = 0; i * SCALE <= size.h; i++) yTicks.push(i);

  return (
    <div ref={ref} className="absolute inset-0 pointer-events-none">
      {size.w > 0 && size.h > 0 && (
        <svg
          width={size.w}
          height={size.h}
          className="absolute inset-0"
          style={{ overflow: "visible" }}
        >
          <line
            x1={0}
            y1={size.h}
            x2={size.w}
            y2={size.h}
            stroke="#22d3ee"
            strokeWidth={2}
          />
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={size.h}
            stroke="#22c55e"
            strokeWidth={2}
          />
          {xTicks.map((i) => (
            <g key={`x${i}`}>
              <line
                x1={i * SCALE}
                y1={size.h}
                x2={i * SCALE}
                y2={size.h - (i === 0 ? 8 : 5)}
                stroke="#22d3ee"
                strokeWidth={1}
              />
              {i > 0 && (
                <text
                  x={i * SCALE}
                  y={size.h - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  style={{ fontSize: 9 }}
                >
                  {i}m
                </text>
              )}
            </g>
          ))}
          {yTicks.map((i) => (
            <g key={`y${i}`}>
              <line
                x1={0}
                y1={size.h - i * SCALE}
                x2={i === 0 ? 8 : 5}
                y2={size.h - i * SCALE}
                stroke="#22c55e"
                strokeWidth={1}
              />
              {i > 0 && (
                <text
                  x={8}
                  y={size.h - i * SCALE + 3}
                  className="fill-muted-foreground"
                  style={{ fontSize: 9 }}
                >
                  {i}m
                </text>
              )}
            </g>
          ))}
          <text
            x={4}
            y={size.h - 4}
            className="fill-muted-foreground"
            style={{ fontSize: 9 }}
          >
            0
          </text>
        </svg>
      )}
    </div>
  );
}

type Screen = "design" | "masters" | "pm";
type MastersTab = "types" | "shelves" | "contractors" | "activities";

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<Screen>("design");
  const [mastersTab, setMastersTab] = useState<MastersTab>("types");
  const [shapes, setShapes] = useState<PlacedShape[]>([]);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  const [copyLines, setCopyLines] = useState<CopyLine[]>(() => {
    try {
      const raw = localStorage.getItem("xx.copyLines");
      return raw ? (JSON.parse(raw) as CopyLine[]) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("xx.copyLines", JSON.stringify(copyLines));
    } catch {
      /* ignore */
    }
  }, [copyLines]);
  const [linePicker, setLinePicker] = useState<
    | { mode: "create"; shapeId: string; side: Side; sign: "+" | "-" }
    | { mode: "edit"; line: CopyLine }
    | null
  >(null);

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
    if (!canvasRef.current) return;
    const el = canvasRef.current;
    const ro = new ResizeObserver(() =>
      setCanvasSize({ w: el.clientWidth, h: el.clientHeight }),
    );
    ro.observe(el);
    setCanvasSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  function moveShape(id: string, axis: DimAxis, valueMeters: number) {
    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (axis === "x") {
          return { ...s, x: Math.max(0, valueMeters * SCALE) };
        }
        if (axis === "y") {
          const h = shapeHeight(s);
          const screenY = canvasSize.h - valueMeters * SCALE - h;
          return { ...s, y: Math.max(0, screenY) };
        }
        return { ...s, moveZ: Math.max(0, valueMeters) };
      }),
    );
  }
  const [types, setTypes] = useState<TypeItem[]>(() => {
    try {
      const raw = localStorage.getItem("xx.types");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (t) =>
            t &&
            typeof t.id === "string" &&
            typeof t.name === "string" &&
            typeof t.short === "string",
        )
        .map((t) => ({
          id: t.id,
          name: t.name,
          short: t.short,
          dims: {
            x: t?.dims?.x ?? true,
            y: t?.dims?.y ?? true,
            z: t?.dims?.z ?? true,
          },
        }));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("xx.types", JSON.stringify(types));
    } catch {
      // ignore quota / unavailable storage
    }
  }, [types]);

  // Load types from server on mount; server is the source of truth.
  useEffect(() => {
    fetch(`${API_BASE}types`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) setTypes(rows as TypeItem[]);
      })
      .catch(() => {
        // offline — fall back to localStorage cache already loaded
      });
  }, []);

  const [newTypeName, setNewTypeName] = useState("");
  const [newTypeShort, setNewTypeShort] = useState("");

  const [newTypeDims, setNewTypeDims] = useState<{
    x: boolean;
    y: boolean;
    z: boolean;
  }>({ x: true, y: true, z: true });

  const [shelfTypes, setShelfTypes] = useState<ShelfType[]>(() => {
    try {
      const raw = localStorage.getItem("xx.shelfTypes");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (s) =>
            s && typeof s.id === "string" && typeof s.name === "string",
        )
        .map((s) => ({
          id: s.id,
          name: s.name,
          short: typeof s.short === "string" ? s.short : "",
          dims: {
            length: s?.dims?.length ?? true,
            distance: s?.dims?.distance ?? true,
            depth: s?.dims?.depth ?? true,
          },
          axes: {
            x: s?.axes?.x ?? true,
            y: s?.axes?.y ?? true,
            z: s?.axes?.z ?? true,
          },
        }));
    } catch {
      return [];
    }
  });
  const [newShelfName, setNewShelfName] = useState("");
  const [newShelfShort, setNewShelfShort] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("xx.shelfTypes", JSON.stringify(shelfTypes));
    } catch {
      // ignore
    }
  }, [shelfTypes]);

  useEffect(() => {
    fetch(`${API_BASE}shelf-types`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const normalized = rows.map((s: Partial<ShelfType>) => ({
          id: String(s.id ?? ""),
          name: String(s.name ?? ""),
          short: String(s.short ?? ""),
          dims: {
            length: s?.dims?.length ?? true,
            distance: s?.dims?.distance ?? true,
            depth: s?.dims?.depth ?? true,
          },
          axes: {
            x: s?.axes?.x ?? true,
            y: s?.axes?.y ?? true,
            z: s?.axes?.z ?? true,
          },
        }));
        setShelfTypes(normalized);
      })
      .catch(() => {
        // offline — fall back to localStorage cache
      });
  }, []);

  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [expandedContractorId, setExpandedContractorId] = useState<
    string | null
  >(null);
  const [newContractor, setNewContractor] =
    useState<Omit<Contractor, "id">>(EMPTY_CONTRACTOR);

  useEffect(() => {
    fetch(`${API_BASE}contractors`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) {
          setContractors(
            (rows as Partial<Contractor>[]).map((r) => ({
              ...EMPTY_CONTRACTOR,
              ...r,
              id: String(r.id ?? ""),
              extraPhones: Array.isArray(r.extraPhones) ? r.extraPhones : [],
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  function addContractor() {
    const name = newContractor.name.trim();
    if (!name) return;
    const row: Contractor = {
      ...newContractor,
      name,
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setContractors((prev) => [...prev, row]);
    setNewContractor(EMPTY_CONTRACTOR);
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
    fetch(`${API_BASE}contractors/${id}`, { method: "DELETE" }).catch(
      () => {},
    );
  }

  const [activities, setActivities] = useState<Activity[]>([]);
  const [newActivityName, setNewActivityName] = useState("");
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(
    null,
  );
  const [newSubByActivity, setNewSubByActivity] = useState<
    Record<string, string>
  >({});
  const [newChkByActivity, setNewChkByActivity] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    fetch(`${API_BASE}activities`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) {
          setActivities(
            (rows as Partial<Activity>[]).map((r) => ({
              id: String(r.id ?? ""),
              name: String(r.name ?? ""),
              subactivities: Array.isArray(r.subactivities)
                ? r.subactivities
                : [],
              checklist: Array.isArray(r.checklist) ? r.checklist : [],
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  function addActivity() {
    const name = newActivityName.trim();
    if (!name) return;
    const row: Activity = {
      id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      subactivities: [],
      checklist: [],
    };
    setActivities((prev) => [...prev, row]);
    setNewActivityName("");
    fetch(`${API_BASE}activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function renameActivity(id: string, name: string) {
    setActivities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, name } : a)),
    );
    debouncedPatch(`activities/${id}`, { name });
  }

  function removeActivity(id: string) {
    setActivities((prev) => prev.filter((a) => a.id !== id));
    if (expandedActivityId === id) setExpandedActivityId(null);
    fetch(`${API_BASE}activities/${id}`, { method: "DELETE" }).catch(
      () => {},
    );
  }

  function addSubactivity(activityId: string) {
    const v = (newSubByActivity[activityId] ?? "").trim();
    if (!v) return;
    let nextSubs: string[] = [];
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;
        nextSubs = [...a.subactivities, v];
        return { ...a, subactivities: nextSubs };
      }),
    );
    setNewSubByActivity((m) => ({ ...m, [activityId]: "" }));
    fetch(`${API_BASE}activities/${activityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subactivities: nextSubs }),
    }).catch(() => {});
  }

  function removeSubactivity(activityId: string, idx: number) {
    let nextSubs: string[] = [];
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;
        nextSubs = a.subactivities.filter((_, i) => i !== idx);
        return { ...a, subactivities: nextSubs };
      }),
    );
    fetch(`${API_BASE}activities/${activityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subactivities: nextSubs }),
    }).catch(() => {});
  }

  function addChecklistItem(activityId: string) {
    const v = (newChkByActivity[activityId] ?? "").trim();
    if (!v) return;
    let next: string[] = [];
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;
        next = [...a.checklist, v];
        return { ...a, checklist: next };
      }),
    );
    setNewChkByActivity((m) => ({ ...m, [activityId]: "" }));
    fetch(`${API_BASE}activities/${activityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklist: next }),
    }).catch(() => {});
  }

  function removeChecklistItem(activityId: string, idx: number) {
    let next: string[] = [];
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;
        next = a.checklist.filter((_, i) => i !== idx);
        return { ...a, checklist: next };
      }),
    );
    fetch(`${API_BASE}activities/${activityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklist: next }),
    }).catch(() => {});
  }

  function addShelfType() {
    const name = newShelfName.trim();
    const short = newShelfShort.trim().toUpperCase();
    if (!name) return;
    if (short.length !== 2 || !/^[A-Z]{2}$/.test(short)) return;
    const row: ShelfType = {
      id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      short,
      dims: { length: true, distance: true, depth: true },
      axes: { x: true, y: true, z: true },
    };
    setShelfTypes((prev) => [...prev, row]);
    setNewShelfName("");
    setNewShelfShort("");
    fetch(`${API_BASE}shelf-types`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function renameShelfType(id: string, name: string) {
    setShelfTypes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, name } : s)),
    );
    debouncedPatch(`shelf-types/${id}`, { name });
  }

  function setShelfShort(id: string, short: string) {
    const cleaned = short.slice(0, 2).toUpperCase();
    setShelfTypes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, short: cleaned } : s)),
    );
    if (/^[A-Z]{2}$/.test(cleaned)) {
      debouncedPatch(`shelf-types/${id}`, { short: cleaned });
    }
  }

  function removeShelfType(id: string) {
    setShelfTypes((prev) => prev.filter((s) => s.id !== id));
    fetch(`${API_BASE}shelf-types/${id}`, { method: "DELETE" }).catch(
      () => {},
    );
  }

  function toggleShelfDim(id: string, field: ShelfFieldKey) {
    let nextDims: {
      length: boolean;
      distance: boolean;
      depth: boolean;
    } | null = null;
    setShelfTypes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const cur =
          s.dims ?? { length: true, distance: true, depth: true };
        nextDims = { ...cur, [field]: !cur[field] };
        return { ...s, dims: nextDims };
      }),
    );
    if (nextDims) {
      fetch(`${API_BASE}shelf-types/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dims: nextDims }),
      }).catch(() => {});
    }
  }

  function toggleShelfAxis(id: string, axis: DimAxis) {
    let nextAxes: { x: boolean; y: boolean; z: boolean } | null = null;
    setShelfTypes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const cur = s.axes ?? { x: true, y: true, z: true };
        nextAxes = { ...cur, [axis]: !cur[axis] };
        return { ...s, axes: nextAxes };
      }),
    );
    if (nextAxes) {
      fetch(`${API_BASE}shelf-types/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ axes: nextAxes }),
      }).catch(() => {});
    }
  }

  function addType() {
    const name = newTypeName.trim();
    const short = newTypeShort.trim().toUpperCase();
    if (!name) return;
    if (short.length !== 2 || !/^[A-Z]{2}$/.test(short)) return;
    const row: TypeItem = {
      id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      short,
      dims: { ...newTypeDims },
    };
    setTypes((prev) => [...prev, row]);
    setNewTypeName("");
    setNewTypeShort("");
    setNewTypeDims({ x: true, y: true, z: true });
    fetch(`${API_BASE}types`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    }).catch(() => {});
  }

  function toggleTypeDim(id: string, axis: DimAxis) {
    let nextDims: { x: boolean; y: boolean; z: boolean } | null = null;
    setTypes((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        nextDims = { ...t.dims, [axis]: !t.dims[axis] };
        return { ...t, dims: nextDims };
      }),
    );
    if (nextDims) {
      fetch(`${API_BASE}types/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dims: nextDims }),
      }).catch(() => {});
    }
  }

  function removeType(id: string) {
    setTypes((prev) => prev.filter((t) => t.id !== id));
    setShapes((prev) =>
      prev.map((s) => (s.typeId === id ? { ...s, typeId: "" } : s)),
    );
    fetch(`${API_BASE}types/${id}`, { method: "DELETE" }).catch(() => {});
  }

  function renameType(id: string, name: string) {
    setTypes((prev) => prev.map((t) => (t.id === id ? { ...t, name } : t)));
    debouncedPatch(`types/${id}`, { name });
  }

  function setTypeShort(id: string, short: string) {
    const cleaned = short.slice(0, 2).toUpperCase();
    setTypes((prev) =>
      prev.map((t) => (t.id === id ? { ...t, short: cleaned } : t)),
    );
    if (/^[A-Z]{2}$/.test(cleaned)) {
      debouncedPatch(`types/${id}`, { short: cleaned });
    }
  }

  function setShapeType(id: string, typeId: string) {
    setShapes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, typeId } : s)),
    );
  }

  const moveRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(
    null,
  );
  const createRef = useRef<{ kind: ShapeKind } | null>(null);
  const [ghost, setGhost] = useState<{
    kind: ShapeKind;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (moveRef.current && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const id = moveRef.current.id;
        const offX = moveRef.current.offsetX;
        const offY = moveRef.current.offsetY;
        const rawX = e.clientX - rect.left - offX;
        const rawY = e.clientY - rect.top - offY;
        setShapes((prev) => {
          const me = prev.find((s) => s.id === id);
          if (!me) return prev;
          const w = shapeWidth(me);
          const h = shapeHeight(me);
          const others = prev.filter((s) => s.id !== id);
          const snapped = snapToNeighbors(
            rawX,
            rawY,
            w,
            h,
            others,
            rect.width,
            rect.height,
          );
          return prev.map((s) =>
            s.id === id ? { ...s, x: snapped.x, y: snapped.y } : s,
          );
        });
      }
      if (createRef.current) {
        setGhost({
          kind: createRef.current.kind,
          x: e.clientX,
          y: e.clientY,
        });
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (createRef.current && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const kind = createRef.current.kind;
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          const rawX = e.clientX - rect.left - DEFAULT_SIZE / 2;
          const rawY = e.clientY - rect.top - DEFAULT_SIZE / 2;
          setShapes((prev) => {
            const snapped =
              prev.length === 0
                ? { x: 0, y: rect.height - DEFAULT_SIZE }
                : snapToNeighbors(
                    rawX,
                    rawY,
                    DEFAULT_SIZE,
                    DEFAULT_SIZE,
                    prev,
                    rect.width,
                    rect.height,
                  );
            return [
              ...prev,
              {
                id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                kind,
                x: snapped.x,
                y: snapped.y,
                dimX: 0,
                dimY: 0,
                dimZ: 0,
                typeId: "",
                locked: false,
                moveZ: 0,
                ...(kind === "line" ? { orientation: "h" as const } : {}),
              },
            ];
          });
        }
      }
      moveRef.current = null;
      createRef.current = null;
      setGhost(null);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  function startCreateDrag(e: React.PointerEvent, kind: ShapeKind) {
    e.preventDefault();
    createRef.current = { kind };
    setGhost({ kind, x: e.clientX, y: e.clientY });
  }

  function startMoveDrag(e: React.PointerEvent, shape: PlacedShape) {
    if (shape.locked) return;
    e.preventDefault();
    e.stopPropagation();
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    moveRef.current = {
      id: shape.id,
      offsetX: e.clientX - rect.left - shape.x,
      offsetY: e.clientY - rect.top - shape.y,
    };
  }

  function clearCanvas() {
    setShapes([]);
  }

  function addAdjacent(
    srcId: string,
    dir: "left" | "right" | "top" | "bottom",
  ) {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const canvasH = rect.height;
    setShapes((prev) => {
      const src = prev.find((s) => s.id === srcId);
      if (!src) return prev;
      const sw = shapeWidth(src);
      const sh = shapeHeight(src);
      const newW = DEFAULT_SIZE;
      const newH = DEFAULT_SIZE;
      let shifted = prev;
      let newX = src.x;
      let newY = src.y;

      if (dir === "right") {
        newX = src.x + sw;
        newY = src.y + sh - newH; // bottom-aligned with source
      } else if (dir === "left") {
        const desiredX = src.x - newW;
        if (desiredX < 0) {
          const shift = -desiredX;
          shifted = prev.map((s) =>
            s.locked ? s : { ...s, x: s.x + shift },
          );
          newX = 0;
        } else {
          newX = desiredX;
        }
        newY = src.y + sh - newH;
      } else if (dir === "top") {
        newX = src.x;
        newY = src.y - newH;
        if (newY < 0) newY = 0; // keep on canvas
      } else {
        // bottom (negative Y direction)
        newX = src.x;
        const desiredY = src.y + sh;
        if (desiredY + newH > canvasH) {
          const shift = desiredY + newH - canvasH;
          shifted = prev.map((s) =>
            s.locked ? s : { ...s, y: s.y - shift },
          );
          newY = canvasH - newH;
        } else {
          newY = desiredY;
        }
      }

      return [
        ...shifted,
        {
          id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: src.kind,
          x: newX,
          y: newY,
          dimX: 0,
          dimY: 0,
          dimZ: 0,
          typeId: "",
          locked: false,
          moveZ: 0,
          ...(src.kind === "line"
            ? { orientation: src.orientation ?? "h" }
            : {}),
        },
      ];
    });
  }

  function toggleLock(id: string) {
    setShapes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, locked: !s.locked } : s)),
    );
  }

  function toggleOrientation(id: string) {
    setShapes((prev) =>
      prev.map((s) =>
        s.id === id && s.kind === "line"
          ? { ...s, orientation: (s.orientation ?? "h") === "h" ? "v" : "h" }
          : s,
      ),
    );
  }

  function updateDim(id: string, key: "dimX" | "dimY" | "dimZ", value: number) {
    setShapes((prev) => {
      const src = prev.find((s) => s.id === id);
      if (!src) return prev;
      const oldW = shapeWidth(src);
      const oldH = shapeHeight(src);
      const intermediate = { ...src, [key]: value };
      const newW = shapeWidth(intermediate);
      const newH = shapeHeight(intermediate);
      const dW = newW - oldW;
      const dH = newH - oldH;

      // Z is depth — purely informational, no 2D layout effect.
      if (key === "dimZ" || (dW === 0 && dH === 0)) {
        return prev.map((s) => (s.id === id ? intermediate : s));
      }

      const TOL = 2;

      // Find shapes connected to the source's right edge (cascading) BEFORE resize.
      const rightShift = new Set<string>();
      if (dW !== 0) {
        const queue: {
          id: string;
          right: number;
          top: number;
          bottom: number;
        }[] = [
          {
            id: src.id,
            right: src.x + oldW,
            top: src.y,
            bottom: src.y + oldH,
          },
        ];
        while (queue.length) {
          const c = queue.shift()!;
          for (const o of prev) {
            if (o.id === c.id || rightShift.has(o.id) || o.locked) continue;
            const oW = shapeWidth(o);
            const oH = shapeHeight(o);
            const yOverlap = !(o.y + oH <= c.top || o.y >= c.bottom);
            if (yOverlap && Math.abs(o.x - c.right) <= TOL) {
              rightShift.add(o.id);
              queue.push({
                id: o.id,
                right: o.x + oW,
                top: o.y,
                bottom: o.y + oH,
              });
            }
          }
        }
      }

      // Y axis is visually up — growing height anchors the bottom and pushes
      // the top (and anything touching the top edge) upward.
      const topShift = new Set<string>();
      if (dH !== 0) {
        const queue: {
          id: string;
          top: number;
          left: number;
          right: number;
        }[] = [
          {
            id: src.id,
            top: src.y,
            left: src.x,
            right: src.x + oldW,
          },
        ];
        while (queue.length) {
          const c = queue.shift()!;
          for (const o of prev) {
            if (o.id === c.id || topShift.has(o.id) || o.locked) continue;
            const oW = shapeWidth(o);
            const oH = shapeHeight(o);
            const xOverlap = !(o.x + oW <= c.left || o.x >= c.right);
            if (xOverlap && Math.abs(o.y + oH - c.top) <= TOL) {
              topShift.add(o.id);
              queue.push({
                id: o.id,
                top: o.y,
                left: o.x,
                right: o.x + oW,
              });
            }
          }
        }
      }

      // Apply: source anchors at bottom-left, neighbors shift to stay attached.
      return prev.map((s) => {
        if (s.id === src.id) {
          return { ...intermediate, y: src.y - dH };
        }
        let nx = s.x;
        let ny = s.y;
        if (rightShift.has(s.id)) nx += dW;
        if (topShift.has(s.id)) ny -= dH;
        return { ...s, x: nx, y: ny };
      });
    });
  }

  function removeShape(id: string) {
    setShapes((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <div className="h-screen w-full bg-background text-foreground flex flex-col overflow-hidden">
      <header className="border-b border-border px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <h1 className="text-sm font-medium tracking-wide">XX</h1>
          <nav className="flex items-center gap-1">
            {(
              [
                ["design", "Design"],
                ["masters", "Masters"],
                ["pm", "Project Management"],
              ] as [Screen, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScreen(key)}
                className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${
                  screen === key
                    ? "border-foreground bg-foreground text-background"
                    : "border-border hover:bg-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
        {screen === "design" && (
          <button
            type="button"
            onClick={clearCanvas}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
          >
            Clear
          </button>
        )}
      </header>

      {screen === "pm" ? (
        <ProjectManagement />
      ) : screen === "masters" ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center gap-1 mb-5 border-b border-border">
              {(
                [
                  ["types", "Type"],
                  ["shelves", "Shelf Types"],
                  ["activities", "Activity"],
                  ["contractors", "Contractor"],
                ] as [MastersTab, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMastersTab(key)}
                  className={`text-xs px-3 py-2 -mb-px border-b-2 transition-colors ${
                    mastersTab === key
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {mastersTab === "types" && (
              <>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
              Type
            </div>
            <div className="flex flex-col gap-2 mb-4 rounded-md border border-border bg-card p-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addType();
                  }}
                  placeholder="Type name (e.g. Carcas)"
                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <input
                  type="text"
                  value={newTypeShort}
                  onChange={(e) =>
                    setNewTypeShort(e.target.value.slice(0, 2).toUpperCase())
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addType();
                  }}
                  maxLength={2}
                  placeholder="SD"
                  className="w-14 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs">
                  {(["x", "y", "z"] as DimAxis[]).map((ax) => (
                    <label
                      key={ax}
                      className="flex items-center gap-1 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={newTypeDims[ax]}
                        onChange={(e) =>
                          setNewTypeDims((d) => ({
                            ...d,
                            [ax]: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5"
                      />
                      <span className="uppercase">{ax}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addType}
                  disabled={
                    !newTypeName.trim() ||
                    !/^[A-Za-z]{2}$/.test(newTypeShort.trim())
                  }
                  className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                >
                  Add
                </button>
              </div>
              {newTypeName.trim() &&
                !/^[A-Za-z]{2}$/.test(newTypeShort.trim()) && (
                  <p className="text-[11px] text-destructive">
                    Short code must be exactly 2 letters.
                  </p>
                )}
            </div>
            {types.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No types yet. Add some — they'll show up in every B# dropdown
                on the Design screen.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {types.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) => renameType(t.id, e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <input
                        type="text"
                        value={t.short}
                        onChange={(e) => setTypeShort(t.id, e.target.value)}
                        maxLength={2}
                        placeholder="SD"
                        className="w-14 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-xs">
                        {(["x", "y", "z"] as DimAxis[]).map((ax) => (
                          <label
                            key={ax}
                            className="flex items-center gap-1 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={t.dims[ax]}
                              onChange={() => toggleTypeDim(t.id, ax)}
                              className="h-3.5 w-3.5"
                            />
                            <span className="uppercase">{ax}</span>
                          </label>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeType(t.id)}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

              </>
            )}
            {mastersTab === "shelves" && (
              <>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
              Shelf Types
            </div>
            <div className="flex flex-col gap-2 mb-4 rounded-md border border-border bg-card p-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newShelfName}
                  onChange={(e) => setNewShelfName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addShelfType();
                  }}
                  placeholder="Shelf name (e.g. Glass, Wood)"
                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <input
                  type="text"
                  value={newShelfShort}
                  onChange={(e) =>
                    setNewShelfShort(e.target.value.slice(0, 2).toUpperCase())
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addShelfType();
                  }}
                  maxLength={2}
                  placeholder="SH"
                  className="w-14 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={addShelfType}
                  disabled={
                    !newShelfName.trim() ||
                    !/^[A-Za-z]{2}$/.test(newShelfShort.trim())
                  }
                  className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                >
                  Add
                </button>
              </div>
              {newShelfName.trim() &&
                !/^[A-Za-z]{2}$/.test(newShelfShort.trim()) && (
                  <p className="text-[11px] text-destructive">
                    Short code must be exactly 2 letters.
                  </p>
                )}
            </div>
            {shelfTypes.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No shelves yet. Add some — they'll be available to place
                inside boxes later.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {shelfTypes.map((sh) => (
                  <li
                    key={sh.id}
                    className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sh.name}
                        onChange={(e) =>
                          renameShelfType(sh.id, e.target.value)
                        }
                        className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <input
                        type="text"
                        value={sh.short}
                        onChange={(e) => setShelfShort(sh.id, e.target.value)}
                        maxLength={2}
                        placeholder="SH"
                        className="w-14 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-3 text-xs flex-wrap">
                        {getShelfFields(sh.name).map((f) => (
                          <label
                            key={f.key}
                            className="flex items-center gap-1 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={sh.dims?.[f.key] ?? true}
                              onChange={() => toggleShelfDim(sh.id, f.key)}
                              className="h-3.5 w-3.5"
                            />
                            <span>{f.label}</span>
                          </label>
                        ))}
                        <span className="mx-1 text-muted-foreground">|</span>
                        {(["x", "y", "z"] as DimAxis[]).map((ax) => (
                          <label
                            key={ax}
                            className="flex items-center gap-1 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={sh.axes?.[ax] ?? true}
                              onChange={() => toggleShelfAxis(sh.id, ax)}
                              className="h-3.5 w-3.5"
                            />
                            <span className="uppercase">{ax}</span>
                          </label>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeShelfType(sh.id)}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
              </>
            )}
            {mastersTab === "activities" && (
              <>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
                  Activity
                </div>
                <div className="flex gap-2 mb-4 rounded-md border border-border bg-card p-3">
                  <input
                    type="text"
                    value={newActivityName}
                    onChange={(e) => setNewActivityName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") addActivity();
                    }}
                    placeholder="Activity name (e.g. Plumbing)"
                    className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <button
                    type="button"
                    onClick={addActivity}
                    disabled={!newActivityName.trim()}
                    className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  >
                    Add
                  </button>
                </div>
                {activities.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No activities yet. Add one — it'll show up in the
                    Contractor activity dropdown.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activities.map((a) => {
                      const expanded = expandedActivityId === a.id;
                      return (
                        <li
                          key={a.id}
                          className="rounded-md border border-border bg-card"
                        >
                          <div className="flex items-center gap-2 px-3 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedActivityId(
                                  expanded ? null : a.id,
                                )
                              }
                              className="text-xs text-muted-foreground w-4 text-left"
                            >
                              {expanded ? "▾" : "▸"}
                            </button>
                            <input
                              type="text"
                              value={a.name}
                              onChange={(e) =>
                                renameActivity(a.id, e.target.value)
                              }
                              className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                            <span className="text-[11px] text-muted-foreground shrink-0">
                              {a.subactivities.length} sub
                            </span>
                            <button
                              type="button"
                              onClick={() => removeActivity(a.id)}
                              className="text-xs text-muted-foreground hover:text-destructive shrink-0"
                            >
                              Remove
                            </button>
                          </div>
                          {expanded && (
                            <div className="border-t border-border p-3 flex flex-col gap-2">
                              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                Subactivities
                              </div>
                              {a.subactivities.length === 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                  None yet.
                                </p>
                              )}
                              {a.subactivities.map((sub, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center gap-2"
                                >
                                  <span className="text-sm flex-1 px-2 py-1 rounded border border-border bg-background">
                                    {sub}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeSubactivity(a.id, idx)
                                    }
                                    className="text-xs text-muted-foreground hover:text-destructive"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                              <div className="flex gap-2 mt-1">
                                <input
                                  type="text"
                                  value={newSubByActivity[a.id] ?? ""}
                                  onChange={(e) =>
                                    setNewSubByActivity((m) => ({
                                      ...m,
                                      [a.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                      addSubactivity(a.id);
                                  }}
                                  placeholder="Add subactivity"
                                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                                />
                                <button
                                  type="button"
                                  onClick={() => addSubactivity(a.id)}
                                  disabled={
                                    !(newSubByActivity[a.id] ?? "").trim()
                                  }
                                  className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                  Add
                                </button>
                              </div>

                              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mt-3">
                                Checklist
                              </div>
                              {a.checklist.length === 0 && (
                                <p className="text-[11px] text-muted-foreground">
                                  None yet.
                                </p>
                              )}
                              {a.checklist.map((item, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center gap-2"
                                >
                                  <span className="text-sm flex-1 px-2 py-1 rounded border border-border bg-background">
                                    {item}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeChecklistItem(a.id, idx)
                                    }
                                    className="text-xs text-muted-foreground hover:text-destructive"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                              <div className="flex gap-2 mt-1">
                                <input
                                  type="text"
                                  value={newChkByActivity[a.id] ?? ""}
                                  onChange={(e) =>
                                    setNewChkByActivity((m) => ({
                                      ...m,
                                      [a.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                      addChecklistItem(a.id);
                                  }}
                                  placeholder="Add checklist item"
                                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                                />
                                <button
                                  type="button"
                                  onClick={() => addChecklistItem(a.id)}
                                  disabled={
                                    !(newChkByActivity[a.id] ?? "").trim()
                                  }
                                  className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
            {mastersTab === "contractors" && (
              <>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
                  Contractor
                </div>
                <div className="flex flex-col gap-3 mb-4 rounded-md border border-border bg-card p-4">
                  {CONTRACTOR_FIELD_DEFS.map((f) => {
                    const photoData = f.photoKey
                      ? newContractor[f.photoKey]
                      : "";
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
                                      pickPhotoForNew(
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
                  {(newContractor.extraPhones ?? []).map((ph, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-[120px_12px_1fr_auto] items-center gap-2"
                    >
                      <label className="text-xs font-medium">
                        Phone {idx + 2}
                      </label>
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
                            extraPhones: c.extraPhones.filter(
                              (_, i) => i !== idx,
                            ),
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

                {contractors.length === 0 ? (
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
                                const photoData = f.photoKey
                                  ? c[f.photoKey]
                                  : "";
                                return (
                                  <div
                                    key={f.key}
                                    className="flex flex-col gap-1.5"
                                  >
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
                                          <option value="">
                                            Select activity…
                                          </option>
                                          {activities.map((a) => (
                                            <option key={a.id} value={a.name}>
                                              {a.name}
                                            </option>
                                          ))}
                                        </select>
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
                                    onClick={() =>
                                      removeExtraPhone(c.id, idx)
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
                )}
              </>
            )}
          </div>
        </div>
      ) : (

      <div className="flex flex-1 min-h-0">
        <div className="flex-1 p-6 min-h-0">
          <div
            ref={canvasRef}
            className="relative w-full h-full rounded-lg border border-dashed border-border overflow-hidden select-none"
          >
            <AxesOverlay />
            <svg
              className="absolute inset-0 w-full h-full"
              style={{ pointerEvents: "none", zIndex: 30 }}
            >
              {copyLines.map((ln) => {
                const sh = shapes.find((s) => s.id === ln.shapeId);
                if (!sh) return null;
                const w = shapeWidth(sh);
                const h = shapeHeight(sh);
                const shelf = shelfTypes.find((t) => t.id === ln.shelfTypeId);
                const isFull = (shelf?.name ?? "").toLowerCase().includes("full");
                const distPx = ln.distance * SCALE;
                const isHorizontalEdge =
                  ln.side === "top" || ln.side === "bottom";
                const edgeLenPx = isHorizontalEdge ? w : h;
                const lenPx = isFull ? edgeLenPx : ln.length * SCALE;
                const thick = 2;
                const dirSign = ln.sign === "+" ? 1 : -1;
                let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
                if (isHorizontalEdge) {
                  const baseY =
                    ln.side === "top" ? sh.y : sh.y + h;
                  // + always moves in +Y (up on screen)
                  const cy = baseY - dirSign * distPx;
                  const cx = sh.x + w / 2;
                  x1 = cx - lenPx / 2;
                  x2 = cx + lenPx / 2;
                  y1 = y2 = cy;
                } else {
                  const baseX =
                    ln.side === "left" ? sh.x : sh.x + w;
                  // + always moves in +X (right on screen)
                  const cx = baseX + dirSign * distPx;
                  const cy = sh.y + h / 2;
                  y1 = cy - lenPx / 2;
                  y2 = cy + lenPx / 2;
                  x1 = x2 = cx;
                }
                return (
                  <g key={ln.id} style={{ pointerEvents: "auto" }}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="rgba(0,0,0,0.001)"
                      strokeWidth={Math.max(thick + 14, 18)}
                      strokeLinecap="round"
                      pointerEvents="stroke"
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setLinePicker({ mode: "edit", line: ln });
                      }}
                    />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="currentColor"
                      className="text-foreground"
                      strokeWidth={thick}
                      strokeLinecap="round"
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
            </svg>
            {shapes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground pointer-events-none">
                Drag a shape from the right onto this canvas — first one snaps
                to origin (0, 0)
              </div>
            )}
            {(() => {
              const counters: Record<ShapeKind, number> = {
                square: 0,
                triangle: 0,
                line: 0,
              };
              return shapes.map((s) => {
              counters[s.kind] += 1;
              const kindIndex = counters[s.kind];
              const prefix =
                s.kind === "square" ? "B" : s.kind === "line" ? "L" : "T";
              const w = shapeWidth(s);
              const h = shapeHeight(s);
              const type = types.find((t) => t.id === s.typeId);
              const baseLabel = `${prefix}${kindIndex}`;
              const label = type?.short
                ? `${baseLabel} · ${type.short}`
                : baseLabel;
              const isLine = s.kind === "line";
              const lineDir: "right" | "bottom" =
                (s.orientation ?? "h") === "h" ? "right" : "bottom";
              const lineBtnPos =
                "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2";
              const HIT_PAD = 8;
              const isHorizLine = isLine && (s.orientation ?? "h") === "h";
              const isVertLine = isLine && (s.orientation ?? "h") === "v";
              const padX = isVertLine ? HIT_PAD : 0;
              const padY = isHorizLine ? HIT_PAD : 0;
              return (
                <div
                  key={s.id}
                  onPointerDown={(e) => startMoveDrag(e, s)}
                  style={{
                    position: "absolute",
                    left: s.x - padX,
                    top: s.y - padY,
                    width: w + padX * 2,
                    height: h + padY * 2,
                    cursor: s.locked ? "not-allowed" : "grab",
                    touchAction: "none",
                    zIndex: 40,
                    transition:
                      moveRef.current?.id === s.id
                        ? "none"
                        : "width 180ms ease, height 180ms ease",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: padX,
                      top: padY,
                      width: w,
                      height: h,
                    }}
                  >
                    <ShapeGlyph kind={s.kind} width={w} height={h} />
                  </div>
                  {!isLine && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs font-medium text-foreground">
                      {label}
                    </div>
                  )}
                  {isLine && (
                    <div
                      className="absolute pointer-events-none text-[10px] font-medium text-foreground whitespace-nowrap"
                      style={
                        (s.orientation ?? "h") === "h"
                          ? { left: "50%", top: -14, transform: "translateX(-50%)" }
                          : { top: "50%", left: -4, transform: "translate(-100%, -50%)" }
                      }
                    >
                      {label}
                    </div>
                  )}
                  {isLine ? (
                    <>
                      <button
                        type="button"
                        title={`Add ${lineDir}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          addAdjacent(s.id, lineDir);
                        }}
                        className={`absolute ${lineBtnPos} h-5 w-5 rounded-full border border-green-700 bg-green-500 hover:bg-green-600 text-white text-xs leading-none flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity cursor-pointer`}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        title={
                          (s.orientation ?? "h") === "h"
                            ? "Rotate to vertical"
                            : "Rotate to horizontal"
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleOrientation(s.id);
                        }}
                        style={
                          (s.orientation ?? "h") === "h"
                            ? { right: -22, top: "50%", transform: "translateY(-50%)" }
                            : { bottom: -22, left: "50%", transform: "translateX(-50%)" }
                        }
                        className="absolute h-5 w-5 rounded-md border border-green-700 bg-green-500 hover:bg-green-600 text-white text-[11px] leading-none flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        ⟲
                      </button>
                    </>
                  ) : (
                    <>
                      {(
                        [
                          ["top", "left-1/2 -top-3 -translate-x-1/2"],
                          ["bottom", "left-1/2 -bottom-3 -translate-x-1/2"],
                          ["left", "-left-3 top-1/2 -translate-y-1/2"],
                          ["right", "-right-3 top-1/2 -translate-y-1/2"],
                        ] as const
                      ).map(([dir, pos]) => (
                        <button
                          key={dir}
                          type="button"
                          title={`Add ${dir}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            addAdjacent(s.id, dir);
                          }}
                          className={`absolute ${pos} h-5 w-5 rounded-full border border-green-700 bg-green-500 hover:bg-green-600 text-white text-xs leading-none flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity cursor-pointer`}
                        >
                          +
                        </button>
                      ))}
                      {(
                        [
                          ["bottom", "bottom-0.5 left-1/4 -translate-x-1/2 flex-row"],
                          ["left", "left-0.5 top-1/4 -translate-y-1/2 flex-col"],
                        ] as const
                      ).map(([side, pos]) => (
                        <div
                          key={`copy-${side}`}
                          className={`absolute ${pos} flex gap-[2px]`}
                        >
                          {(["+", "-"] as const).map((sign) => (
                            <button
                              key={sign}
                              type="button"
                              title={`${sign === "+" ? "Add" : "Remove"} shelf ${side}`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLinePicker({
                                  mode: "create",
                                  shapeId: s.id,
                                  side,
                                  sign,
                                });
                              }}
                              style={{ height: 9, width: 9, fontSize: 8 }}
                              className="rounded-full bg-green-500 hover:bg-green-600 text-white font-bold leading-none flex items-center justify-center shadow cursor-pointer"
                            >
                              {sign}
                            </button>
                          ))}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              );
              });
            })()}
          </div>
        </div>

        <aside className="w-72 border-l border-border bg-sidebar flex flex-col min-h-0 overflow-y-auto">
          <div className="p-4 border-b border-border">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
              Shapes
            </div>
            <div className="flex flex-col gap-2">
              <PaletteItem
                label="Square"
                kind="square"
                onPointerDown={startCreateDrag}
              />
              <PaletteItem
                label="Line"
                kind="line"
                onPointerDown={startCreateDrag}
              />
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
              Dimensions (m)
            </div>
            {shapes.length === 0 ? (
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Drop shapes onto the canvas to set their X, Y and Z
                dimensions here. Boxes will scale to match.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {(() => {
                  const counters: Record<ShapeKind, number> = {
                    square: 0,
                    triangle: 0,
                    line: 0,
                  };
                  return shapes.map((s) => {
                    counters[s.kind] += 1;
                    const prefix =
                      s.kind === "square"
                        ? "B"
                        : s.kind === "line"
                          ? "L"
                          : "T";
                    return (
                      <DimensionRow
                        key={s.id}
                        label={`${prefix}${counters[s.kind]}`}
                        shape={s}
                        types={types}
                        canvasH={canvasSize.h}
                        onChange={(k, v) => updateDim(s.id, k, v)}
                        onTypeChange={(tid) => setShapeType(s.id, tid)}
                        onToggleLock={() => toggleLock(s.id)}
                        onMove={(ax, v) => moveShape(s.id, ax, v)}
                        onRemove={() => removeShape(s.id)}
                      />
                    );
                  });
                })()}
              </div>
            )}
          </div>
        </aside>
      </div>
      )}

      {ghost && (
        <div
          style={{
            position: "fixed",
            left: ghost.x - DEFAULT_SIZE / 2,
            top: ghost.y - DEFAULT_SIZE / 2,
            width: DEFAULT_SIZE,
            height: DEFAULT_SIZE,
            pointerEvents: "none",
            opacity: 0.8,
            zIndex: 50,
          }}
        >
          <ShapeGlyph
            kind={ghost.kind}
            width={DEFAULT_SIZE}
            height={DEFAULT_SIZE}
          />
        </div>
      )}
      {linePicker && (
        <CopyLinePicker
          picker={linePicker}
          shelfTypes={shelfTypes}
          onClose={() => setLinePicker(null)}
          onConfirm={(line) => {
            setCopyLines((prev) => {
              const idx = prev.findIndex((l) => l.id === line.id);
              if (idx >= 0) {
                const next = prev.slice();
                next[idx] = line;
                return next;
              }
              return [...prev, line];
            });
            setLinePicker(null);
          }}
          onDelete={(id) => {
            setCopyLines((prev) => prev.filter((l) => l.id !== id));
            setLinePicker(null);
          }}
        />
      )}
      {photoPreview && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPhotoPreview(null);
          }}
        >
          <div className="relative max-w-[90vw] max-h-[90vh]">
            <img
              src={photoPreview}
              alt="Preview"
              className="max-w-[90vw] max-h-[90vh] object-contain rounded shadow-lg"
            />
            <button
              type="button"
              onClick={() => setPhotoPreview(null)}
              className="absolute -top-3 -right-3 h-8 w-8 rounded-full bg-background border border-border text-sm shadow"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CopyLinePicker({
  picker,
  shelfTypes,
  onClose,
  onConfirm,
  onDelete,
}: {
  picker:
    | { mode: "create"; shapeId: string; side: Side; sign: "+" | "-" }
    | { mode: "edit"; line: CopyLine };
  shelfTypes: ShelfType[];
  onClose: () => void;
  onConfirm: (line: CopyLine) => void;
  onDelete: (id: string) => void;
}) {
  const isEdit = picker.mode === "edit";
  const existing = isEdit ? picker.line : null;
  const side = isEdit ? picker.line.side : picker.side;
  const sign = isEdit ? picker.line.sign : picker.sign;
  const shapeId = isEdit ? picker.line.shapeId : picker.shapeId;

  const [shelfId, setShelfId] = useState<string>(existing?.shelfTypeId ?? "");
  const [vals, setVals] = useState<{
    length: string;
    distance: string;
    depth: string;
  }>({
    length: existing ? String(existing.length) : "1",
    distance: existing ? String(existing.distance) : "0.5",
    depth: existing ? String(existing.depth) : "0.2",
  });
  const [axes, setAxes] = useState<{ x: boolean; y: boolean; z: boolean }>(
    existing?.axes ?? { x: false, y: false, z: false },
  );

  const shelf = shelfTypes.find((s) => s.id === shelfId);
  const isFull = (shelf?.name ?? "").toLowerCase().includes("full");
  const fields = shelf ? getShelfFields(shelf.name) : [];
  const enabledFields = fields.filter((f) => shelf?.dims?.[f.key] ?? true);
  const enabledAxes = (["x", "y", "z"] as DimAxis[]).filter(
    (a) => shelf?.axes?.[a] ?? true,
  );

  function handleConfirm() {
    if (!shelf) return;
    const length =
      isFull
        ? 0
        : enabledFields.some((f) => f.key === "length")
          ? Number(vals.length) || 0
          : 1;
    const distance = enabledFields.some((f) => f.key === "distance")
      ? Number(vals.distance) || 0
      : 0;
    const depth = enabledFields.some((f) => f.key === "depth")
      ? Number(vals.depth) || 0
      : 0.1;
    if (enabledAxes.length > 0 && !enabledAxes.some((a) => axes[a])) return;
    onConfirm({
      id:
        existing?.id ??
        `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      shapeId,
      side,
      sign,
      shelfTypeId: shelf.id,
      length,
      distance,
      depth,
      axes: { ...axes },
    });
  }

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-sm bg-background rounded-lg border border-border shadow-xl p-5 flex flex-col gap-4"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {isEdit ? "Edit" : sign === "+" ? "Add" : "Remove"} shelf — {side}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
        </div>

        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground uppercase tracking-wider text-[10px]">
            Shelf Type
          </span>
          <select
            value={shelfId}
            onChange={(e) => setShelfId(e.target.value)}
            className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="">Select…</option>
            {shelfTypes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.short})
              </option>
            ))}
          </select>
        </label>

        {shelf && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {enabledFields
                .filter((f) => !(isFull && f.key === "length"))
                .map((f) => (
                <label key={f.key} className="flex flex-col gap-1 text-xs">
                  <span className="text-muted-foreground uppercase tracking-wider text-[10px]">
                    {f.label} (m)
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    value={vals[f.key]}
                    onChange={(e) =>
                      setVals((v) => ({ ...v, [f.key]: e.target.value }))
                    }
                    className="px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </label>
              ))}
            </div>

            {enabledAxes.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground uppercase tracking-wider text-[10px]">
                  Direction
                </span>
                <div className="flex items-center gap-3 text-xs">
                  {enabledAxes.map((ax) => (
                    <label
                      key={ax}
                      className="flex items-center gap-1 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={axes[ax]}
                        onChange={(e) =>
                          setAxes((a) => ({ ...a, [ax]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5"
                      />
                      <span className="uppercase">{ax}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {isEdit && existing && (
              <button
                type="button"
                onClick={() => onDelete(existing.id)}
                className="text-xs px-3 py-1.5 rounded-md border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
              >
                Delete
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={
                !shelf ||
                (enabledAxes.length > 0 && !enabledAxes.some((a) => axes[a]))
              }
              className="text-xs px-3 py-1.5 rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isEdit ? "Save" : "Confirm"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaletteItem({
  label,
  kind,
  onPointerDown,
}: {
  label: string;
  kind: ShapeKind;
  onPointerDown: (e: React.PointerEvent, kind: ShapeKind) => void;
}) {
  return (
    <div
      onPointerDown={(e) => onPointerDown(e, kind)}
      className="flex items-center gap-3 p-3 rounded-md border border-border bg-card hover:bg-muted cursor-grab active:cursor-grabbing select-none"
      style={{ touchAction: "none" }}
    >
      <div className="w-10 h-10 flex items-center justify-center">
        <ShapeGlyph kind={kind} width={36} height={36} />
      </div>
      <span className="text-sm">{label}</span>
    </div>
  );
}

function DimensionRow({
  label,
  shape,
  types,
  canvasH,
  onChange,
  onTypeChange,
  onToggleLock,
  onMove,
  onRemove,
}: {
  label: string;
  shape: PlacedShape;
  types: TypeItem[];
  canvasH: number;
  onChange: (key: "dimX" | "dimY" | "dimZ", value: number) => void;
  onTypeChange: (typeId: string) => void;
  onToggleLock: () => void;
  onMove: (axis: DimAxis, value: number) => void;
  onRemove: () => void;
}) {
  const moveX = +(shape.x / SCALE).toFixed(2);
  const moveY = +(
    (canvasH - shape.y - shapeHeight(shape)) /
    SCALE
  ).toFixed(2);
  const moveZ = shape.moveZ;
  return (
    <div
      className={`rounded-md border bg-card p-3 ${
        shape.locked ? "border-amber-500" : "border-border"
      }`}
    >
      <div className="flex items-center justify-between mb-2 gap-2">
        <span className="text-xs font-medium">{label} (m)</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLock}
            title={shape.locked ? "Unlock position" : "Lock position"}
            aria-pressed={shape.locked}
            className={`text-sm leading-none h-6 w-6 rounded-md border flex items-center justify-center transition-colors ${
              shape.locked
                ? "bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            <span aria-hidden>🔨</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="text-[10px] text-muted-foreground hover:text-foreground"
          >
            Remove
          </button>
        </div>
      </div>
      {shape.kind !== "line" && (
        <label className="flex flex-col gap-1 mb-2">
          <span className="text-[10px] text-muted-foreground">Type</span>
          <select
            value={shape.typeId}
            onChange={(e) => onTypeChange(e.target.value)}
            className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="">— Select type —</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.short ? `${t.short} — ${t.name || "(unnamed)"}` : t.name || "(unnamed)"}
              </option>
            ))}
          </select>
        </label>
      )}
      {shape.kind === "line" ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <DimInput
              label="Length"
              value={shape.dimX}
              onChange={(v) => onChange("dimX", v)}
            />
            <DimInput
              label="Depth"
              value={shape.dimZ}
              onChange={(v) => onChange("dimZ", v)}
            />
          </div>
          <div className="mt-3 pt-3 border-t border-border">
            <div className="text-[10px] uppercase tracking-wider text-red-500 mb-1">
              Move (m)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["x", "y", "z"] as DimAxis[]).map((ax) => {
                const val =
                  ax === "x" ? moveX : ax === "y" ? moveY : moveZ;
                return (
                  <DimInput
                    key={ax}
                    label={ax.toUpperCase()}
                    value={val}
                    onChange={(v) => onMove(ax, v)}
                    tone="danger"
                  />
                );
              })}
            </div>
          </div>
        </>
      ) : (() => {
        const selected = types.find((t) => t.id === shape.typeId);
        if (!selected) {
          return (
            <p className="text-[11px] text-muted-foreground">
              Select a type above to enter dimensions and move values.
            </p>
          );
        }
        const allowed = selected.dims;
        const visible: DimAxis[] = (["x", "y", "z"] as DimAxis[]).filter(
          (ax) => allowed[ax],
        );
        return (
          <>
            {visible.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                This type has no dimensions.
              </p>
            ) : (
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))`,
                }}
              >
                {visible.map((ax) => {
                  const key = (ax === "x"
                    ? "dimX"
                    : ax === "y"
                      ? "dimY"
                      : "dimZ") as "dimX" | "dimY" | "dimZ";
                  return (
                    <DimInput
                      key={ax}
                      label={ax.toUpperCase()}
                      value={shape[key]}
                      onChange={(v) => onChange(key, v)}
                    />
                  );
                })}
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-border">
              <div className="text-[10px] uppercase tracking-wider text-red-500 mb-1">
                Move (m)
              </div>
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${
                    visible.length || 1
                  }, minmax(0, 1fr))`,
                }}
              >
                {visible.map((ax) => {
                  const val =
                    ax === "x" ? moveX : ax === "y" ? moveY : moveZ;
                  return (
                    <DimInput
                      key={ax}
                      label={ax.toUpperCase()}
                      value={val}
                      onChange={(v) => onMove(ax, v)}
                      tone="danger"
                    />
                  );
                })}
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}

function DimInput({
  label,
  value,
  onChange,
  tone = "default",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  tone?: "default" | "danger";
}) {
  const danger = tone === "danger";
  return (
    <label className="flex flex-col gap-1">
      <span
        className={`text-[10px] ${
          danger ? "text-red-500" : "text-muted-foreground"
        }`}
      >
        {label}
      </span>
      <input
        type="number"
        min={0}
        step={0.1}
        value={value === 0 ? "" : value}
        placeholder="0"
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange(Number.isFinite(n) && n >= 0 ? n : 0);
        }}
        className={`w-full px-2 py-1 text-xs rounded border bg-background focus:outline-none focus:ring-1 ${
          danger
            ? "border-red-500 text-red-600 dark:text-red-400 focus:ring-red-500"
            : "border-border focus:ring-ring"
        }`}
      />
    </label>
  );
}

export default App;
