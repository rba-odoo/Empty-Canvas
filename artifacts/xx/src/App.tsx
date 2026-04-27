import { Fragment, useRef, useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import ProjectManagement from "./ProjectManagement";
import Finance, {
  ApprovalFlowMaster,
  ClientPayment,
  ClientPaymentTypesMaster,
  ContractorBills,
  ContractorBillTypesMaster,
  CompaniesMaster,
  GstStatesMaster,
  MiscPayments,
  PaymentCertTemplateMaster,
} from "./Finance";
import Contractors from "./Contractors";
import Canvas3D, { type Shutter3D } from "./Canvas3D";
import { DrawingTemplateMaster } from "./DrawingTemplate";
import { downloadCutSheetPdf } from "./cutSheetPdf";

type ShapeKind = "square" | "triangle" | "line" | "drawer";

function Canvas3DPreview({
  shapes,
  shutters,
  types,
  laminateTypes,
  numLaminates,
  numVeneers,
  colorForLamId,
  onClose,
  onFaceLaminateChange,
}: {
  shapes: PlacedShape[];
  shutters: Shutter[];
  types: TypeItem[];
  laminateTypes: { id: string; name: string; code: string; category: "external" | "internal" }[];
  numLaminates: number;
  numVeneers: number;
  colorForLamId: (lamId: string | null | undefined) => string | null;
  onClose: () => void;
  onFaceLaminateChange: (
    shapeId: string,
    face: FaceKey,
    side: "in" | "out",
    lamId: string | null,
  ) => void;
}) {
  const mapped = useMemo(() => {
    const counters: Record<ShapeKind, number> = {
      square: 0,
      triangle: 0,
      line: 0,
      drawer: 0,
    };
    return shapes.map((s) => {
      counters[s.kind] += 1;
      const prefix =
        s.kind === "square"
          ? "B"
          : s.kind === "line"
            ? "L"
            : s.kind === "drawer"
              ? "D"
              : "T";
      const baseLabel = `${prefix}${counters[s.kind]}`;
      const type = types.find((t) => t.id === s.typeId);
      const label = type?.short
        ? `${baseLabel} · ${type.short}`
        : baseLabel;
      const faceColors: Partial<Record<FaceKey, string>> = {};
      const faceLamColors: Partial<Record<FaceKey, { in?: string; out?: string }>> = {};
      if (s.faceLaminates) {
        for (const f of FACE_KEYS) {
          const fl = s.faceLaminates[f];
          if (!fl) continue;
          const outC = colorForLamId(fl.out) ?? undefined;
          const inC = colorForLamId(fl.in) ?? undefined;
          if (outC || inC) faceLamColors[f] = { in: inC, out: outC };
          const c = outC ?? inC;
          if (c) faceColors[f] = c;
        }
      }
      return {
        id: s.id,
        kind: s.kind,
        x: s.x,
        y: s.y,
        dimX: s.dimX,
        dimY: s.dimY,
        dimZ: s.dimZ,
        orientation: s.orientation,
        rotation: s.rotation,
        label,
        typeName: type?.name,
        faceColors,
        faceLamColors,
      };
    });
  }, [shapes, types, colorForLamId]);
  const mappedShutters: Shutter3D[] = useMemo(
    () =>
      shutters.map((sh) => ({
        id: sh.id,
        boxIds: sh.boxIds,
        doorCount: sh.doorCount,
        hingeCount: sh.hingeCount,
        outColor: colorForLamId(sh.laminateOut) ?? undefined,
        inColor: colorForLamId(sh.laminateIn) ?? undefined,
        thicknessM: 0.018,
      })),
    [shutters, colorForLamId],
  );
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [popup, setPopup] = useState<{
    shapeId: string;
    face: FaceKey;
    x: number;
    y: number;
  } | null>(null);
  const popupShape = popup ? shapes.find((s) => s.id === popup.shapeId) : null;
  const synthLam = Array.from({ length: numLaminates }, (_, i) => ({
    value: `synth:L${i + 1}`,
    label: `L${i + 1}`,
  }));
  const synthVen = Array.from({ length: numVeneers }, (_, i) => ({
    value: `synth:V${i + 1}`,
    label: `V${i + 1}`,
  }));
  const renderOpts = () => (
    <>
      {synthLam.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {synthVen.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {laminateTypes.length > 0 && (synthLam.length > 0 || synthVen.length > 0) && (
        <option disabled value="__sep__">────────</option>
      )}
      {laminateTypes.map((l) => (
        <option key={l.id} value={l.id}>
          {l.code}
          {l.name ? ` — ${l.name}` : ""}
        </option>
      ))}
    </>
  );
  return (
    <div ref={wrapperRef} className="relative w-full h-full">
      <Canvas3D
        shapes={mapped}
        shutters={mappedShutters}
        scalePxPerMeter={SCALE}
        onClose={onClose}
        onFaceClick={(shapeId, face, screen) => {
          const s = shapes.find((x) => x.id === shapeId);
          if (!s || s.kind === "drawer") {
            setPopup(null);
            return;
          }
          const rect = wrapperRef.current?.getBoundingClientRect();
          const px = rect ? screen.x - rect.left : screen.x;
          const py = rect ? screen.y - rect.top : screen.y;
          setPopup({ shapeId, face, x: px, y: py });
        }}
      />
      {popup && popupShape && (
        <div
          className="absolute z-20 bg-card border border-border rounded shadow-lg p-3 text-xs"
          style={{
            left: Math.min(popup.x + 8, (wrapperRef.current?.clientWidth ?? 800) - 280),
            top: Math.min(popup.y + 8, (wrapperRef.current?.clientHeight ?? 600) - 200),
            width: 260,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="font-medium">
              {FACE_LABELS[popup.face]} face
            </span>
            <button
              type="button"
              onClick={() => setPopup(null)}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <label className="flex flex-col gap-1 mb-2">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Outside
            </span>
            <select
              value={popupShape.faceLaminates?.[popup.face]?.out ?? ""}
              onChange={(e) =>
                onFaceLaminateChange(
                  popup.shapeId,
                  popup.face,
                  "out",
                  e.target.value || null,
                )
              }
              className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">— None —</option>
              {renderOpts()}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Inside
            </span>
            <select
              value={popupShape.faceLaminates?.[popup.face]?.in ?? ""}
              onChange={(e) =>
                onFaceLaminateChange(
                  popup.shapeId,
                  popup.face,
                  "in",
                  e.target.value || null,
                )
              }
              className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">— None —</option>
              {renderOpts()}
            </select>
          </label>
          {synthLam.length === 0 && synthVen.length === 0 && laminateTypes.length === 0 && (
            <p className="mt-2 text-[10px] text-muted-foreground">
              Set No. of Laminates / No. of Veneer in the canvas header to populate these.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

type FaceKey = "top" | "bottom" | "front" | "back" | "left" | "right";
const FACE_KEYS: FaceKey[] = [
  "top",
  "bottom",
  "front",
  "back",
  "left",
  "right",
];
const FACE_LABELS: Record<FaceKey, string> = {
  top: "Top",
  bottom: "Bottom",
  front: "Front",
  back: "Back",
  left: "Left",
  right: "Right",
};
type FaceLaminate = { in?: string | null; out?: string | null };
type FaceLaminates = Partial<Record<FaceKey, FaceLaminate>>;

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
  rotation?: number; // line only — rotation in degrees (0-359, clockwise)
  plyMaterialId?: number | null; // square only — links to materials.id (PLY)
  faceLaminates?: FaceLaminates; // per-side laminate IDs (LaminateType.id)
};

type Shutter = {
  id: string;
  boxIds: string[]; // shape ids this shutter covers (square/drawer)
  doorCount: number;
  hingeCount: number;
  laminateOut: string | null; // synth:Lx / synth:Vy / master id
  laminateIn: string | null;
  plyMaterialId: number | null; // links to materials.id (PLY)
};

type TypeItem = {
  id: string;
  name: string;
  short: string; // 2-letter short form
  dims: { x: boolean; y: boolean; z: boolean };
};

type Activity = {
  id: string;
  name: string;
  subactivities: string[];
  checklist: string[];
};

type DimAxis = "x" | "y" | "z";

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
    const thick = 2;
    const vertical = height > width;
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {vertical ? (
          <rect
            x={(width - thick) / 2}
            y="0"
            width={thick}
            height={height}
            className="fill-foreground"
          />
        ) : (
          <rect
            x="0"
            y={(height - thick) / 2}
            width={width}
            height={thick}
            className="fill-foreground"
          />
        )}
      </svg>
    );
  }
  if (kind === "drawer") {
    const dh = Math.min(width, height) * 0.15;
    const dw = dh * 0.7;
    const cx = width / 2;
    const cy = height / 2;
    const x1 = cx - dw / 2;
    const y1 = cy - dh / 2;
    const y2 = cy + dh / 2;
    const rx = dw;
    const ry = dh / 2;
    const d = `M ${x1} ${y1} L ${x1} ${y2} A ${rx} ${ry} 0 0 0 ${x1} ${y1} Z`;
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <path
          d={d}
          fill="none"
          className="stroke-foreground"
          strokeWidth="2"
          strokeLinejoin="round"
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
  movingKind?: ShapeKind,
  movingOrientation?: "h" | "v",
): { x: number; y: number } {
  let bestX = x;
  let bestY = y;
  let bestDx = SNAP_DISTANCE + 1;
  let bestDy = SNAP_DISTANCE + 1;

  if (movingKind === "line") {
    const orient = movingOrientation ?? "h";
    for (const o of others) {
      if (o.kind !== "square") continue;
      const ow = shapeWidth(o);
      const oh = shapeHeight(o);
      if (orient === "h") {
        const xOverlap = !(x + w <= o.x - SNAP_DISTANCE || x >= o.x + ow + SNAP_DISTANCE);
        if (!xOverlap) continue;
        const dTop = Math.abs(y + h / 2 - o.y);
        if (dTop < bestDy) {
          bestDy = dTop;
          bestY = o.y - h / 2;
          bestX = Math.max(o.x, Math.min(o.x + ow - w, x));
        }
        const dBot = Math.abs(y + h / 2 - (o.y + oh));
        if (dBot < bestDy) {
          bestDy = dBot;
          bestY = o.y + oh - h / 2;
          bestX = Math.max(o.x, Math.min(o.x + ow - w, x));
        }
      } else {
        const yOverlap = !(y + h <= o.y - SNAP_DISTANCE || y >= o.y + oh + SNAP_DISTANCE);
        if (!yOverlap) continue;
        const dLeft = Math.abs(x + w / 2 - o.x);
        if (dLeft < bestDx) {
          bestDx = dLeft;
          bestX = o.x - w / 2;
          bestY = Math.max(o.y, Math.min(o.y + oh - h, y));
        }
        const dRight = Math.abs(x + w / 2 - (o.x + ow));
        if (dRight < bestDx) {
          bestDx = dRight;
          bestX = o.x + ow - w / 2;
          bestY = Math.max(o.y, Math.min(o.y + oh - h, y));
        }
      }
    }
    if (bestDx <= SNAP_DISTANCE || bestDy <= SNAP_DISTANCE) {
      bestX = Math.max(0, Math.min(canvasW - w, bestX));
      bestY = Math.max(0, Math.min(canvasH - h, bestY));
      return { x: bestX, y: bestY };
    }
  }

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

type Screen = "design" | "masters";

type ModuleKey = "qs" | "designer" | "mobileApp" | "finance" | "pm" | "store";

type ModuleTab = { key: string; label: string; subtabs?: { key: string; label: string }[] };

type ModuleDef = { key: ModuleKey; label: string; tabs: ModuleTab[] };

const MODULES: ModuleDef[] = [
  {
    key: "qs",
    label: "QS Module",
    tabs: [
      { key: "qs.estimation", label: "Estimation" },
      { key: "qs.client", label: "Client Payment" },
      { key: "qs.contractor", label: "Contractor Bills" },
      { key: "qs.petty", label: "Petty Cash" },
      { key: "qs.misc", label: "Miscellaneous Payments" },
      {
        key: "qs.masters",
        label: "Masters",
        subtabs: [
          { key: "types", label: "Estimation Master" },
          { key: "contractorNew", label: "New Contractor" },
          { key: "contractorList", label: "Contractor List" },
          { key: "activities", label: "Activity" },
          { key: "contractorBillTypes", label: "Bill Types" },
          { key: "contractorBill", label: "Bill" },
          { key: "contractorWorkOrder", label: "Work Order" },
          { key: "contractorGst", label: "GST" },
          { key: "companies", label: "Entities" },
          { key: "approvalFlow", label: "Approval Flow" },
        ],
      },
    ],
  },
  {
    key: "designer",
    label: "Designer Module",
    tabs: [],
  },
  {
    key: "store",
    label: "Store Module",
    tabs: [
      {
        key: "store.master",
        label: "Master",
        subtabs: [
          { key: "storeCategoryMaster", label: "Category and Sub Category Master" },
        ],
      },
      { key: "store.materialList", label: "Material List" },
      { key: "store.indent", label: "Indent" },
    ],
  },
  {
    key: "mobileApp",
    label: "Mobile App",
    tabs: [{ key: "mobileCredentials", label: "Credentials" }],
  },
  {
    key: "finance",
    label: "Finance Module",
    tabs: [
      {
        key: "finance.masters",
        label: "Masters",
        subtabs: [
          { key: "clientPaymentTypes", label: "Client Payment Type" },
        ],
      },
    ],
  },
  {
    key: "pm",
    label: "Project Management Module",
    tabs: [
      { key: "pm.newProject", label: "New Project" },
      { key: "pm.projects", label: "Projects" },
      {
        key: "pm.masters",
        label: "Masters",
        subtabs: [
          { key: "pmProjectMasters", label: "Project Masters" },
          { key: "employees", label: "Employee Master" },
          { key: "designations", label: "Designation" },
          { key: "designerCredentials", label: "Designer Credentials" },
          { key: "labourMaster", label: "Labour Master" },
          { key: "drawingTemplate", label: "Drawing Template" },
        ],
      },
    ],
  },
];
type MastersTab =
  | "types"
  | "laminateTypes"
  | "activities"
  | "contractorNew"
  | "contractorList"
  | "contractorBillTypes"
  | "contractorBill"
  | "contractorWorkOrder"
  | "contractorGst"
  | "companies"
  | "paymentCert"
  | "clientPaymentTypes"
  | "mobileCredentials"
  | "employees"
  | "designations"
  | "designerCredentials"
  | "labourMaster"
  | "approvalFlow";

type MastersGroup = {
  label: string;
  tabs: { key: MastersTab; label: string }[];
};

const MASTERS_GROUPS: MastersGroup[] = [
  {
    label: "General",
    tabs: [
      { key: "types", label: "Type" },
      { key: "laminateTypes", label: "Finishing Types" },
    ],
  },
  {
    label: "Contractors",
    tabs: [],
  },
  {
    label: "Finance",
    tabs: [],
  },
];

type SessionUser = {
  id: string;
  username: string;
  name: string;
  designation: string;
  role: "designer" | "principalDesigner";
};
type AccessMode = "designer" | "public";

function isPrincipalDesignation(d: string) {
  return /principal\s*designer/i.test(d);
}
function isDesignerDesignation(d: string) {
  return /designer/i.test(d);
}

function AccessGate({
  onPublic,
  onLoginSuccess,
}: {
  onPublic: () => void;
  onLoginSuccess: (u: SessionUser) => void;
}) {
  const [mode, setMode] = useState<"choose" | "login">("choose");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Username and password required");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: {
          id: string;
          username: string;
          employee?: { id: string; name: string; designation: string } | null;
        };
      };
      if (!res.ok || !j.ok || !j.user) {
        throw new Error(j.error || "Invalid credentials");
      }
      const emp = j.user.employee;
      if (!emp || !isDesignerDesignation(emp.designation)) {
        throw new Error(
          "This account is not a Designer or Principal Designer.",
        );
      }
      const role: SessionUser["role"] = isPrincipalDesignation(emp.designation)
        ? "principalDesigner"
        : "designer";
      onLoginSuccess({
        id: j.user.id,
        username: j.user.username,
        name: emp.name,
        designation: emp.designation,
        role,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-screen w-full bg-background text-foreground flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-sm">
        <h1 className="text-lg font-semibold tracking-wide">XX</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Sign in as a Designer or Principal Designer to access the Designer and
          Project Management modules. Other modules are open without sign-in.
        </p>
        {mode === "choose" ? (
          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-sm px-3 py-2 rounded-md border border-foreground bg-foreground text-background"
            >
              Designer Login
            </button>
            <button
              type="button"
              onClick={onPublic}
              className="w-full text-sm px-3 py-2 rounded-md border border-border hover:bg-muted"
            >
              Continue without login
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                Username
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full h-9 px-2 rounded border border-border bg-background text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full h-9 px-2 rounded border border-border bg-background text-sm"
              />
            </div>
            {error && (
              <div className="text-[11px] text-red-600">{error}</div>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 text-sm px-3 py-2 rounded-md border border-foreground bg-foreground text-background disabled:opacity-50"
              >
                {loading ? "Signing in…" : "Sign in"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("choose");
                  setError(null);
                }}
                className="text-sm px-3 py-2 rounded-md border border-border hover:bg-muted"
              >
                Back
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// Anchor-button + body-portal popover. Used for the toolbar "Colors" dropdown
// so the panel never gets clipped or hidden behind sibling panels (3D canvas,
// dimension panel, etc).
function ColorsPopover({
  open,
  onToggle,
  onClose,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      setPos({
        top: r.bottom + 4,
        right: Math.max(8, window.innerWidth - r.right),
      });
    };
    updatePos();
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, onClose]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={onToggle}
        className="text-[11px] px-2 py-1 rounded border border-border bg-background hover:bg-muted text-muted-foreground"
      >
        Colors {open ? "▲" : "▼"}
      </button>
      {open && pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              top: pos.top,
              right: pos.right,
              zIndex: 9999,
            }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<Screen>("design");
  const [mastersTab, setMastersTab] = useState<MastersTab>("types");
  const [accessMode, setAccessMode] = useState<AccessMode | null>(() => {
    try {
      const m = localStorage.getItem("xx.accessMode");
      return m === "designer" || m === "public" ? m : null;
    } catch {
      return null;
    }
  });
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(() => {
    try {
      const raw = localStorage.getItem("xx.sessionUser");
      if (!raw) return null;
      const u = JSON.parse(raw);
      if (
        u &&
        typeof u.id === "string" &&
        typeof u.username === "string" &&
        (u.role === "designer" || u.role === "principalDesigner")
      ) {
        return u as SessionUser;
      }
      return null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (accessMode) localStorage.setItem("xx.accessMode", accessMode);
      else localStorage.removeItem("xx.accessMode");
    } catch {}
  }, [accessMode]);
  useEffect(() => {
    try {
      if (sessionUser)
        localStorage.setItem("xx.sessionUser", JSON.stringify(sessionUser));
      else localStorage.removeItem("xx.sessionUser");
    } catch {}
  }, [sessionUser]);
  function signOut() {
    setSessionUser(null);
    setAccessMode(null);
    setActiveModule(null);
    setActiveTab1(null);
    setActiveTab2(null);
  }
  const [activeModule, setActiveModule] = useState<ModuleKey | null>(null);
  const [sidebarsCollapsed, setSidebarsCollapsed] = useState(false);
  const [activeTab1, setActiveTab1] = useState<string | null>(null);
  const [activeTab2, setActiveTab2] = useState<string | null>(null);
  const [designerProjects, setDesignerProjects] = useState<DesignerProject[]>(
    [],
  );
  const [designerPmMasters, setDesignerPmMasters] = useState<
    { kind: string; name: string; code: string }[]
  >([]);
  const [designerProjectView, setDesignerProjectView] = useState<
    "units" | "rooms"
  >("units");
  const [designerProjectId, setDesignerProjectId] = useState<string | null>(
    null,
  );
  const [designerView, setDesignerView] = useState<"projects" | "drawingTemplate">(
    "projects",
  );
  const [designerSubtab, setDesignerSubtab] = useState<"status" | "summary">(
    "status",
  );
  const [designerStatusTab, setDesignerStatusTab] = useState<
    "pending" | "approved"
  >("pending");
  const [designerNoUploadCounts, setDesignerNoUploadCounts] = useState<
    Record<string, { total: number; noUpload: number; awaiting: number }>
  >({});

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch(`${API_BASE}designer-projects-no-upload-counts`)
        .then((r) => (r.ok ? r.json() : { counts: {} }))
        .then((d) => {
          if (cancelled) return;
          setDesignerNoUploadCounts(d?.counts ?? {});
        })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}projects`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        setDesignerProjects(
          rows
            .map((r) => ({
              id: String(r?.id ?? ""),
              clientFirstName: String(r?.clientFirstName ?? ""),
              clientLastName: String(r?.clientLastName ?? ""),
              type: String(r?.type ?? ""),
              bhk: String(r?.bhk ?? ""),
              location: String(r?.location ?? ""),
              phase: String(r?.phase ?? ""),
              blockNo: String(r?.blockNo ?? ""),
              flatNo: String(r?.flatNo ?? ""),
              designer: String(r?.designer ?? ""),
              principalDesigner: String(r?.principalDesigner ?? ""),
            }))
            .filter((p) => p.id),
        );
      })
      .catch(() => {});
    fetch(`${API_BASE}pm-masters`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        setDesignerPmMasters(
          rows.map((r) => ({
            kind: String(r?.kind ?? ""),
            name: String(r?.name ?? ""),
            code: String(r?.code ?? ""),
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function designerCodeFor(kind: string, name: string) {
    if (!name) return "";
    const m = designerPmMasters.find((x) => x.kind === kind && x.name === name);
    return (m?.code ?? "").trim();
  }
  function buildDesignerProjectCode(p: DesignerProject) {
    const block = (p.blockNo ?? "").trim();
    const flat = (p.flatNo ?? "").trim();
    const blockFlat = `${block}${flat}`;
    return [
      designerCodeFor("type", p.type),
      designerCodeFor("location", p.location),
      designerCodeFor("phase", p.phase),
      blockFlat,
    ]
      .filter((s) => s.length > 0)
      .join("-");
  }
  const designerActiveProject =
    designerProjects.find((p) => p.id === designerProjectId) ?? null;
  const [shapes, setShapes] = useState<PlacedShape[]>([]);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });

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
    const v = Math.max(0, valueMeters); // origin (0,0) is bottom-left — never negative
    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (axis === "x") {
          return { ...s, x: Math.max(0, v * SCALE) };
        }
        if (axis === "y") {
          const h = shapeHeight(s);
          const screenY = canvasSize.h - v * SCALE - h;
          return { ...s, y: Math.max(0, Math.min(canvasSize.h - h, screenY)) };
        }
        return { ...s, moveZ: v };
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

  // Materials list — used to populate the PLY material picker in the
  // Shapes palette. Loaded on mount so the dropdown is ready immediately.
  const [plyMaterials, setPlyMaterials] = useState<MaterialRow[]>([]);
  useEffect(() => {
    fetch(`${API_BASE}materials`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: unknown) => {
        if (!Array.isArray(rows)) return;
        const filtered = (rows as MaterialRow[]).filter(
          (m) => (m.category ?? "").toUpperCase() === "PLY",
        );
        setPlyMaterials(filtered);
      })
      .catch(() => {});
  }, []);

  const [newTypeName, setNewTypeName] = useState("");
  const [newTypeShort, setNewTypeShort] = useState("");
  const [estimationMasterTab, setEstimationMasterTab] = useState<
    "type" | "laminate" | "shutter" | "drawer"
  >("type");

  type ShutterType = { id: string; name: string; code: string };
  const [shutterTypes, setShutterTypes] = useState<ShutterType[]>([]);
  const [newShutterName, setNewShutterName] = useState("");
  const [newShutterCode, setNewShutterCode] = useState("");
  function addShutterType() {
    const code = newShutterCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return;
    const id = `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setShutterTypes((prev) => [...prev, { id, name: newShutterName.trim(), code }]);
    setNewShutterName("");
    setNewShutterCode("");
  }
  function updateShutterType(id: string, patch: Partial<ShutterType>) {
    setShutterTypes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  }
  function removeShutterType(id: string) {
    setShutterTypes((prev) => prev.filter((s) => s.id !== id));
  }

  type DrawerType = { id: string; name: string; code: string };
  const [drawerTypes, setDrawerTypes] = useState<DrawerType[]>([]);
  const [newDrawerName, setNewDrawerName] = useState("");
  const [newDrawerCode, setNewDrawerCode] = useState("");
  function addDrawerType() {
    const code = newDrawerCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return;
    const id = `dt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setDrawerTypes((prev) => [...prev, { id, name: newDrawerName.trim(), code }]);
    setNewDrawerName("");
    setNewDrawerCode("");
  }
  function updateDrawerType(id: string, patch: Partial<DrawerType>) {
    setDrawerTypes((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    );
  }
  function removeDrawerType(id: string) {
    setDrawerTypes((prev) => prev.filter((d) => d.id !== id));
  }

  type LaminateCategory = "external" | "internal";
  type LaminateType = {
    id: string;
    name: string;
    code: string;
    category: LaminateCategory;
  };
  const [laminateTypes, setLaminateTypes] = useState<LaminateType[]>([]);
  const [newLamName, setNewLamName] = useState("");
  const [newLamCode, setNewLamCode] = useState("");
  const [finishingTab, setFinishingTab] = useState<LaminateCategory>("external");
  useEffect(() => {
    fetch(`${API_BASE}laminate-types`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: unknown) => {
        if (Array.isArray(rows)) {
          setLaminateTypes(
            rows
              .filter((r): r is LaminateType => {
                if (!r || typeof r !== "object") return false;
                const o = r as Record<string, unknown>;
                return (
                  typeof o.id === "string" &&
                  typeof o.code === "string"
                );
              })
              .map((r) => ({
                id: r.id,
                name: r.name ?? "",
                code: r.code,
                category:
                  (r as unknown as { category?: string }).category ===
                  "internal"
                    ? "internal"
                    : "external",
              })),
          );
        }
      })
      .catch(() => {});
  }, []);
  async function addLaminateType() {
    const name = newLamName.trim();
    const code = newLamCode.trim().toUpperCase();
    if (!/^[A-Za-z]{2}$/.test(code)) return;
    if (
      laminateTypes.some(
        (l) => l.code === code && l.category === finishingTab,
      )
    ) {
      alert(`Code ${code} already exists in ${finishingTab}.`);
      return;
    }
    const id = `lam_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const row: LaminateType = { id, name, code, category: finishingTab };
    const res = await fetch(`${API_BASE}laminate-types`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    });
    if (!res.ok) {
      alert("Failed to save laminate type.");
      return;
    }
    setLaminateTypes((p) => [...p, row]);
    setNewLamName("");
    setNewLamCode("");
  }
  async function removeLaminateType(id: string) {
    await fetch(`${API_BASE}laminate-types/${id}`, { method: "DELETE" });
    setLaminateTypes((p) => p.filter((l) => l.id !== id));
  }
  async function updateLaminateType(
    id: string,
    patch: Partial<{ name: string; code: string; category: LaminateCategory }>,
  ) {
    const body: Record<string, string> = {};
    if (patch.name !== undefined) body.name = patch.name;
    if (patch.code !== undefined) body.code = patch.code.toUpperCase();
    if (patch.category !== undefined) body.category = patch.category;
    setLaminateTypes((p) =>
      p.map((l) => (l.id === id ? { ...l, ...body } as LaminateType : l)),
    );
    await fetch(`${API_BASE}laminate-types/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  const [newTypeDims, setNewTypeDims] = useState<{
    x: boolean;
    y: boolean;
    z: boolean;
  }>({ x: true, y: true, z: true });


  const [activities, setActivities] = useState<Activity[]>([]);
  const [newActivityName, setNewActivityName] = useState("");
  const [showNewActivityModal, setShowNewActivityModal] = useState(false);
  const [draftActivityName, setDraftActivityName] = useState("");
  const [draftSubs, setDraftSubs] = useState<string[]>([]);
  const [draftSubInput, setDraftSubInput] = useState("");
  const [draftChecklist, setDraftChecklist] = useState<string[]>([]);
  const [draftChkInput, setDraftChkInput] = useState("");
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

  function openNewActivityModal() {
    setDraftActivityName("");
    setDraftSubs([]);
    setDraftSubInput("");
    setDraftChecklist([]);
    setDraftChkInput("");
    setShowNewActivityModal(true);
  }

  function saveDraftActivity() {
    const name = draftActivityName.trim();
    if (!name) return;
    const row: Activity = {
      id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      subactivities: draftSubs,
      checklist: draftChecklist,
    };
    setActivities((prev) => [...prev, row]);
    setShowNewActivityModal(false);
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
  const createRef = useRef<{
    kind: ShapeKind;
    plyMaterialId: number | null;
  } | null>(null);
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
            me.kind,
            me.orientation,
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
        const plyId = createRef.current.plyMaterialId;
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
                ...(kind === "line"
                  ? { orientation: "h" as const, rotation: 0 }
                  : {}),
                plyMaterialId: plyId,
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
    createRef.current = {
      kind,
      plyMaterialId: null,
    };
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

  const [baking, setBaking] = useState(false);
  const [bakeStatus, setBakeStatus] = useState("");
  const [cutPdfBusy, setCutPdfBusy] = useState(false);
  const [numFinishes, setNumFinishes] = useState("");
  const [numVeneers, setNumVeneers] = useState("");
  const [finishColors, setFinishColors] = useState<Record<string, string>>({});
  // Per-laminate "apply timing" — "before" = laminate the whole 8'x4' ply sheet
  // before cutting (sheet-shared); "after" = paste laminate on individual cut
  // pieces. Drives the cutting-PDF nesting logic. Default = "before".
  const [finishApply, setFinishApply] = useState<
    Record<string, "before" | "after">
  >({});
  const finishApplyFor = useCallback(
    (slot: string): "before" | "after" => finishApply[slot] ?? "before",
    [finishApply],
  );
  const [showFinishColors, setShowFinishColors] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shutters, setShutters] = useState<Shutter[]>([]);
  function toggleShapeSelection(id: string, additive: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (additive) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      } else {
        next.clear();
        next.add(id);
      }
      return next;
    });
  }
  function clearSelection() {
    setSelectedIds(new Set());
  }
  function addShutter() {
    const ids = Array.from(selectedIds).filter((id) =>
      shapes.some((s) => s.id === id && (s.kind === "square" || s.kind === "drawer")),
    );
    if (ids.length === 0) return;
    const sh: Shutter = {
      id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      boxIds: ids,
      doorCount: 1,
      hingeCount: 2,
      laminateOut: null,
      laminateIn: null,
      plyMaterialId: null,
    };
    setShutters((prev) => [...prev, sh]);
    clearSelection();
  }
  function updateShutter(id: string, patch: Partial<Shutter>) {
    setShutters((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  }
  function removeShutter(id: string) {
    setShutters((prev) => prev.filter((s) => s.id !== id));
  }
  const colorForLamId = useCallback(
    (lamId: string | null | undefined): string | null => {
      if (!lamId) return null;
      if (!lamId.startsWith("synth:")) return null;
      const slot = lamId.slice(6);
      if (finishColors[slot]) return finishColors[slot];
      // deterministic default
      const m = slot.match(/^([LV])(\d+)$/);
      if (!m) return "#4f9cf9";
      const n = parseInt(m[2], 10);
      const baseHue = m[1] === "L" ? 25 : 180;
      const hue = (baseHue + (n - 1) * 47) % 360;
      const sat = m[1] === "L" ? 65 : 45;
      return `hsl(${hue}, ${sat}%, 55%)`;
    },
    [finishColors],
  );
  const colorForSlot = (slot: string): string =>
    colorForLamId(`synth:${slot}`) ?? "#4f9cf9";
  type PresetRow = {
    id: number;
    name: string;
    description: string;
    shapes: PlacedShape[];
    shutters: Shutter[];
    createdAt: string;
  };
  const [presets, setPresets] = useState<PresetRow[]>([]);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [savePresetOpen, setSavePresetOpen] = useState(false);
  const [savePresetName, setSavePresetName] = useState("");
  const [savePresetDesc, setSavePresetDesc] = useState("");
  const [savingPreset, setSavingPreset] = useState(false);
  async function loadPresets() {
    try {
      const r = await fetch(`${API_BASE}presets`);
      if (r.ok) setPresets(await r.json());
    } catch {
      /* ignore */
    }
  }
  useEffect(() => {
    void loadPresets();
  }, []);
  function openSavePreset() {
    if (shapes.length === 0) return;
    setSavePresetName("");
    setSavePresetDesc("");
    setSavePresetOpen(true);
  }
  async function savePreset() {
    const name = savePresetName.trim();
    if (!name) return;
    setSavingPreset(true);
    try {
      const r = await fetch(`${API_BASE}presets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: savePresetDesc.trim(),
          shapes,
          shutters,
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setSavePresetOpen(false);
      setSavePresetName("");
      setSavePresetDesc("");
      void loadPresets();
    } catch (e) {
      alert(`Save preset failed: ${(e as Error).message}`);
    } finally {
      setSavingPreset(false);
    }
  }
  async function deletePreset(id: number) {
    if (!window.confirm("Delete this preset?")) return;
    try {
      await fetch(`${API_BASE}presets/${id}`, { method: "DELETE" });
      void loadPresets();
    } catch {
      /* ignore */
    }
  }
  function loadPreset(p: PresetRow) {
    const presetShapes = Array.isArray(p.shapes) ? p.shapes : [];
    const presetShutters = Array.isArray(p.shutters) ? p.shutters : [];
    if (presetShapes.length === 0) return;
    const widthOf = (s: PlacedShape) =>
      Math.max(20, (s.dimX || 0.5) * SCALE);
    const maxCurrentX =
      shapes.length === 0
        ? 0
        : Math.max(...shapes.map((s) => s.x + widthOf(s)));
    const minPresetX = Math.min(...presetShapes.map((s) => s.x));
    const offsetX =
      shapes.length === 0 ? 0 : maxCurrentX - minPresetX + 50;
    const idMap: Record<string, string> = {};
    const now = Date.now();
    const newShapes: PlacedShape[] = presetShapes.map((s, i) => {
      const newId = `s_${now}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      idMap[s.id] = newId;
      return { ...s, id: newId, x: s.x + offsetX };
    });
    const newShutters: Shutter[] = presetShutters
      .map((sh, i) => ({
        ...sh,
        id: `sh_${now}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        boxIds: sh.boxIds.map((b) => idMap[b]).filter(Boolean) as string[],
      }))
      .filter((sh) => sh.boxIds.length > 0);
    setShapes((prev) => [...prev, ...newShapes]);
    setShutters((prev) => [...prev, ...newShutters]);
    setPresetsOpen(false);
  }
  async function bakeShapes() {
    if (shapes.length === 0) return;
    setBaking(true);
    setBakeStatus("");
    try {
      const res = await fetch(`${API_BASE}baked-layouts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Bake @ ${new Date().toLocaleString()}`,
          shapes,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const row = await res.json();
      setBakeStatus(`Saved #${row.id}`);
      setTimeout(() => setBakeStatus(""), 4000);
    } catch (e) {
      setBakeStatus(`Failed: ${(e as Error).message}`);
    } finally {
      setBaking(false);
    }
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
          ...src,
          id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          x: newX,
          y: newY,
          locked: false,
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
    setShutters((prev) =>
      prev
        .map((sh) => ({ ...sh, boxIds: sh.boxIds.filter((b) => b !== id) }))
        .filter((sh) => sh.boxIds.length > 0),
    );
  }

  function updateFaceLaminate(
    id: string,
    face: FaceKey,
    side: "in" | "out",
    lamId: string | null,
  ) {
    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const cur = s.faceLaminates ?? {};
        const curFace = cur[face] ?? {};
        return {
          ...s,
          faceLaminates: {
            ...cur,
            [face]: { ...curFace, [side]: lamId },
          },
        };
      }),
    );
  }

  const visibleModules: ModuleDef[] = (() => {
    if (accessMode === "designer") {
      return MODULES.filter((m) => m.key === "designer");
    }
    if (accessMode === "public") {
      return MODULES.filter((m) => m.key !== "designer");
    }
    return MODULES;
  })();
  const activeModuleDef =
    visibleModules.find((m) => m.key === activeModule) ?? null;
  const activeTab1Def =
    activeModuleDef?.tabs.find((t) => t.key === activeTab1) ?? null;

  const typesPanel = (
    <>
      <div className="flex items-center gap-2 mb-4 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setEstimationMasterTab("type")}
          className={`text-xs px-3 py-1.5 rounded-md border ${
            estimationMasterTab === "type"
              ? "border-foreground bg-foreground text-background"
              : "border-border hover:bg-muted"
          }`}
        >
          Type
        </button>
        <button
          type="button"
          onClick={() => setEstimationMasterTab("laminate")}
          className={`text-xs px-3 py-1.5 rounded-md border ${
            estimationMasterTab === "laminate"
              ? "border-foreground bg-foreground text-background"
              : "border-border hover:bg-muted"
          }`}
        >
          Finishing Types
        </button>
        <button
          type="button"
          onClick={() => setEstimationMasterTab("shutter")}
          className={`text-xs px-3 py-1.5 rounded-md border ${
            estimationMasterTab === "shutter"
              ? "border-foreground bg-foreground text-background"
              : "border-border hover:bg-muted"
          }`}
        >
          Shutter Types
        </button>
        <button
          type="button"
          onClick={() => setEstimationMasterTab("drawer")}
          className={`text-xs px-3 py-1.5 rounded-md border ${
            estimationMasterTab === "drawer"
              ? "border-foreground bg-foreground text-background"
              : "border-border hover:bg-muted"
          }`}
        >
          Drawer Types
        </button>
      </div>
      {estimationMasterTab === "laminate"
        ? LaminateTypesPanelInner()
        : estimationMasterTab === "shutter"
          ? ShutterTypesPanelInner()
          : estimationMasterTab === "drawer"
            ? DrawerTypesPanelInner()
            : TypePanelInner()}
    </>
  );

  function TypePanelInner() {
    return (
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
    );
  }

  function LaminateTypesPanelInner() {
    const visible = laminateTypes.filter((l) => l.category === finishingTab);
    return (
    <>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
        Finishing Types
      </div>
      <div className="flex items-center gap-2 mb-3">
        {(["external", "internal"] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFinishingTab(c)}
            className={`text-xs px-3 py-1 rounded-md border capitalize ${
              finishingTab === c
                ? "border-foreground bg-foreground text-background"
                : "border-border hover:bg-muted"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 mb-4 rounded-md border border-border bg-card p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={newLamName}
            onChange={(e) => setNewLamName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addLaminateType();
            }}
            placeholder={`${finishingTab === "external" ? "External" : "Internal"} finish name (optional)`}
            className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <input
            type="text"
            value={newLamCode}
            onChange={(e) =>
              setNewLamCode(e.target.value.slice(0, 2).toUpperCase())
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") void addLaminateType();
            }}
            maxLength={2}
            placeholder="LM*"
            className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
          />
          <button
            type="button"
            onClick={() => void addLaminateType()}
            disabled={!/^[A-Za-z]{2}$/.test(newLamCode.trim())}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            Add
          </button>
        </div>
        {!/^[A-Za-z]{2}$/.test(newLamCode.trim()) && (
          <p className="text-[11px] text-destructive">
            Code is mandatory and must be exactly 2 letters.
          </p>
        )}
      </div>
      {visible.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No {finishingTab} finishing types yet. Add one above.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((l) => (
            <li
              key={l.id}
              className="flex items-center gap-2 rounded-md border border-border bg-card p-3"
            >
              <input
                type="text"
                value={l.name}
                onChange={(e) =>
                  updateLaminateType(l.id, { name: e.target.value })
                }
                placeholder="Finish name (optional)"
                className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <input
                type="text"
                value={l.code}
                onChange={(e) =>
                  updateLaminateType(l.id, {
                    code: e.target.value.slice(0, 2).toUpperCase(),
                  })
                }
                maxLength={2}
                className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
              />
              <button
                type="button"
                onClick={() => void removeLaminateType(l.id)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
    );
  }

  function ShutterTypesPanelInner() {
    return (
      <>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
          Shutter Types
        </div>
        <div className="flex flex-col gap-2 mb-4 rounded-md border border-border bg-card p-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newShutterName}
              onChange={(e) => setNewShutterName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addShutterType();
              }}
              placeholder="Shutter name (optional)"
              className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <input
              type="text"
              value={newShutterCode}
              onChange={(e) =>
                setNewShutterCode(e.target.value.slice(0, 2).toUpperCase())
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") addShutterType();
              }}
              maxLength={2}
              placeholder="SH"
              className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
            />
            <button
              type="button"
              onClick={addShutterType}
              disabled={!/^[A-Za-z]{2}$/.test(newShutterCode.trim())}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              Add
            </button>
          </div>
          {!/^[A-Za-z]{2}$/.test(newShutterCode.trim()) && (
            <p className="text-[11px] text-destructive">
              Code is mandatory and must be exactly 2 letters.
            </p>
          )}
        </div>
        {shutterTypes.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No shutter types yet. Add one above.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shutterTypes.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-2 rounded-md border border-border bg-card p-3"
              >
                <input
                  type="text"
                  value={s.name}
                  onChange={(e) =>
                    updateShutterType(s.id, { name: e.target.value })
                  }
                  placeholder="Shutter name (optional)"
                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <input
                  type="text"
                  value={s.code}
                  onChange={(e) =>
                    updateShutterType(s.id, {
                      code: e.target.value.slice(0, 2).toUpperCase(),
                    })
                  }
                  maxLength={2}
                  className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                />
                <button
                  type="button"
                  onClick={() => removeShutterType(s.id)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  function DrawerTypesPanelInner() {
    return (
      <>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
          Drawer Types
        </div>
        <div className="flex flex-col gap-2 mb-4 rounded-md border border-border bg-card p-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newDrawerName}
              onChange={(e) => setNewDrawerName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addDrawerType();
              }}
              placeholder="Drawer name (optional)"
              className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <input
              type="text"
              value={newDrawerCode}
              onChange={(e) =>
                setNewDrawerCode(e.target.value.slice(0, 2).toUpperCase())
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") addDrawerType();
              }}
              maxLength={2}
              placeholder="DR"
              className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
            />
            <button
              type="button"
              onClick={addDrawerType}
              disabled={!/^[A-Za-z]{2}$/.test(newDrawerCode.trim())}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              Add
            </button>
          </div>
          {!/^[A-Za-z]{2}$/.test(newDrawerCode.trim()) && (
            <p className="text-[11px] text-destructive">
              Code is mandatory and must be exactly 2 letters.
            </p>
          )}
        </div>
        {drawerTypes.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No drawer types yet. Add one above.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {drawerTypes.map((d) => (
              <li
                key={d.id}
                className="flex items-center gap-2 rounded-md border border-border bg-card p-3"
              >
                <input
                  type="text"
                  value={d.name}
                  onChange={(e) =>
                    updateDrawerType(d.id, { name: e.target.value })
                  }
                  placeholder="Drawer name (optional)"
                  className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <input
                  type="text"
                  value={d.code}
                  onChange={(e) =>
                    updateDrawerType(d.id, {
                      code: e.target.value.slice(0, 2).toUpperCase(),
                    })
                  }
                  maxLength={2}
                  className="w-16 shrink-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring uppercase tracking-wider text-center"
                />
                <button
                  type="button"
                  onClick={() => removeDrawerType(d.id)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  const activitiesPanel = (
    <>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
        Activity
      </div>
      <div className="mb-4">
        <button
          type="button"
          onClick={openNewActivityModal}
          className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
        >
          + Add new
        </button>
      </div>
      {activities.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No activities yet. Add one — it'll show up in the Contractor activity dropdown.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {activities.map((a) => {
            const expanded = expandedActivityId === a.id;
            return (
              <li key={a.id} className="rounded-md border border-border bg-card">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setExpandedActivityId(expanded ? null : a.id)}
                    className="text-xs text-muted-foreground w-4 text-left"
                  >
                    {expanded ? "▾" : "▸"}
                  </button>
                  <input
                    type="text"
                    value={a.name}
                    onChange={(e) => renameActivity(a.id, e.target.value)}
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
                      <p className="text-[11px] text-muted-foreground">None yet.</p>
                    )}
                    {a.subactivities.map((sub, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-sm flex-1 px-2 py-1 rounded border border-border bg-background">
                          {sub}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSubactivity(a.id, idx)}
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
                          setNewSubByActivity((m) => ({ ...m, [a.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addSubactivity(a.id);
                        }}
                        placeholder="Add subactivity"
                        className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <button
                        type="button"
                        onClick={() => addSubactivity(a.id)}
                        disabled={!(newSubByActivity[a.id] ?? "").trim()}
                        className="text-xs px-3 py-1 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      >
                        Add
                      </button>
                    </div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground mt-3">
                      Checklist
                    </div>
                    {a.checklist.length === 0 && (
                      <p className="text-[11px] text-muted-foreground">None yet.</p>
                    )}
                    {a.checklist.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-sm flex-1 px-2 py-1 rounded border border-border bg-background">
                          {item}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeChecklistItem(a.id, idx)}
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
                          setNewChkByActivity((m) => ({ ...m, [a.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addChecklistItem(a.id);
                        }}
                        placeholder="Add checklist item"
                        className="flex-1 min-w-0 px-2 py-1 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <button
                        type="button"
                        onClick={() => addChecklistItem(a.id)}
                        disabled={!(newChkByActivity[a.id] ?? "").trim()}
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
  );

  const designPanel = (

      <div className="flex flex-1 min-h-0">
        <div className="flex-1 p-6 min-h-0 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Canvas
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span>No. of Veneer</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={numVeneers}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || /^[0-9]+$/.test(v)) setNumVeneers(v);
                  }}
                  placeholder="0"
                  className="w-16 px-2 py-1 text-xs rounded border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring text-center"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span>No. of Laminates</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={numFinishes}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || /^[0-9]+$/.test(v)) setNumFinishes(v);
                  }}
                  placeholder="0"
                  className="w-16 px-2 py-1 text-xs rounded border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring text-center"
                />
              </label>
              {(() => {
                const nL = Math.max(0, parseInt(numFinishes, 10) || 0);
                const nV = Math.max(0, parseInt(numVeneers, 10) || 0);
                if (nL === 0 && nV === 0) return null;
                return (
                  <ColorsPopover
                    open={showFinishColors}
                    onToggle={() => setShowFinishColors((v) => !v)}
                    onClose={() => setShowFinishColors(false)}
                  >
                    <div className="bg-card border border-border rounded shadow-lg p-3 w-80 max-h-96 overflow-auto">
                        <div className="flex items-baseline justify-between mb-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Finishes
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            colour · apply
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          {Array.from({ length: nL }, (_, i) => `L${i + 1}`)
                            .concat(Array.from({ length: nV }, (_, i) => `V${i + 1}`))
                            .map((slot) => {
                              const apply = finishApplyFor(slot);
                              return (
                                <div
                                  key={slot}
                                  className="flex items-center gap-2 text-[11px]"
                                >
                                  <input
                                    type="color"
                                    value={(() => {
                                      const c = colorForSlot(slot);
                                      if (c.startsWith("#")) return c;
                                      const ctx = document
                                        .createElement("canvas")
                                        .getContext("2d");
                                      if (!ctx) return "#4f9cf9";
                                      ctx.fillStyle = c;
                                      return ctx.fillStyle as string;
                                    })()}
                                    onChange={(e) =>
                                      setFinishColors((prev) => ({
                                        ...prev,
                                        [slot]: e.target.value,
                                      }))
                                    }
                                    className="w-6 h-6 p-0 border border-border rounded cursor-pointer flex-none"
                                  />
                                  <span className="font-medium w-7">{slot}</span>
                                  {finishColors[slot] && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFinishColors((prev) => {
                                          const next = { ...prev };
                                          delete next[slot];
                                          return next;
                                        })
                                      }
                                      title="Reset colour to default"
                                      className="text-[10px] text-muted-foreground hover:text-foreground"
                                    >
                                      ↺
                                    </button>
                                  )}
                                  <div
                                    className="ml-auto inline-flex rounded border border-border overflow-hidden"
                                    title="When is this laminate applied? Before cut = the whole 8'×4' ply sheet is laminated, then cut. After cut = laminate is pasted onto each cut piece individually."
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFinishApply((prev) => ({
                                          ...prev,
                                          [slot]: "before",
                                        }))
                                      }
                                      className={
                                        "px-2 py-0.5 text-[10px] " +
                                        (apply === "before"
                                          ? "bg-primary text-primary-foreground"
                                          : "bg-background hover:bg-muted")
                                      }
                                    >
                                      Before
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFinishApply((prev) => ({
                                          ...prev,
                                          [slot]: "after",
                                        }))
                                      }
                                      className={
                                        "px-2 py-0.5 text-[10px] border-l border-border " +
                                        (apply === "after"
                                          ? "bg-primary text-primary-foreground"
                                          : "bg-background hover:bg-muted")
                                      }
                                    >
                                      After
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                        <div className="mt-3 pt-2 border-t border-border text-[10px] text-muted-foreground leading-snug">
                          <b>Before cut</b>: glued to the full ply sheet first,
                          then cut along with the ply. <b>After cut</b>: pasted
                          on individual cut panels later. Affects how cutting
                          sheets are grouped.
                        </div>
                      </div>
                  </ColorsPopover>
                );
              })()}
              <span className="text-[11px] text-muted-foreground">
                {bakeStatus}
              </span>
              <button
                type="button"
                onClick={addShutter}
                disabled={selectedIds.size === 0}
                title="Create a shutter covering the selected box(es). Shift-click boxes on the canvas to multi-select."
                className="text-xs px-3 py-1 rounded border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + Shutter ({selectedIds.size})
              </button>
              <button
                type="button"
                onClick={() => setShow3D(true)}
                disabled={shapes.length === 0}
                className="text-xs px-3 py-1 rounded border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                3D
              </button>
              <button
                type="button"
                onClick={() => setPresetsOpen(true)}
                title="Browse and load saved presets"
                className="text-xs px-3 py-1 rounded border border-border bg-background hover:bg-muted"
              >
                Presets ({presets.length})
              </button>
              <button
                type="button"
                onClick={openSavePreset}
                disabled={shapes.length === 0}
                title="Save the current shapes + shutters as a reusable preset"
                className="text-xs px-3 py-1 rounded border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Save Preset
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (cutPdfBusy || shapes.length === 0) return;
                  setCutPdfBusy(true);
                  try {
                    await downloadCutSheetPdf(
                      {
                        bakeName: `Cut Sheet @ ${new Date().toLocaleString()}`,
                        shapes: shapes.map((s) => ({
                          id: s.id,
                          kind: s.kind,
                          dimX: s.dimX,
                          dimY: s.dimY,
                          dimZ: s.dimZ,
                          typeId: s.typeId,
                          plyMaterialId: s.plyMaterialId ?? null,
                          orientation: s.orientation,
                        })),
                        types: types.map((t) => ({
                          id: t.id,
                          name: t.name,
                          short: t.short,
                        })),
                        materials: plyMaterials.map((m) => ({
                          id: m.id,
                          category: m.category,
                          subCategory: m.subCategory,
                          material: m.material,
                          uom: m.uom,
                          brand: m.brand,
                          rate: m.rate,
                        })),
                      },
                      `cut-sheet-${Date.now()}.pdf`,
                    );
                  } catch (e) {
                    setBakeStatus(`PDF failed: ${(e as Error).message}`);
                    setTimeout(() => setBakeStatus(""), 4000);
                  } finally {
                    setCutPdfBusy(false);
                  }
                }}
                disabled={cutPdfBusy || shapes.length === 0}
                title="Download cutting drawings (per panel + per sheet) as PDF"
                className="text-xs px-3 py-1 rounded border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {cutPdfBusy ? "Building…" : "Cut PDF"}
              </button>
              <button
                type="button"
                onClick={() => void bakeShapes()}
                disabled={baking || shapes.length === 0}
                className="text-xs px-3 py-1 rounded border border-foreground bg-foreground text-background hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {baking ? "Baking…" : "Bake"}
              </button>
            </div>
          </div>
          {presetsOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
              onClick={() => setPresetsOpen(false)}
            >
              <div
                className="bg-card border border-border rounded-lg shadow-lg w-full max-w-md max-h-[80vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-border p-3">
                  <h2 className="text-sm font-semibold">Presets</h2>
                  <button
                    type="button"
                    onClick={() => setPresetsOpen(false)}
                    className="text-muted-foreground hover:text-foreground text-sm"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  {presets.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No presets saved yet. Use “Save Preset” to store the
                      current canvas.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {presets.map((p) => {
                        const sCount = Array.isArray(p.shapes)
                          ? p.shapes.length
                          : 0;
                        const shCount = Array.isArray(p.shutters)
                          ? p.shutters.length
                          : 0;
                        return (
                          <li
                            key={p.id}
                            className="flex items-center gap-2 rounded border border-border p-2"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-medium truncate">
                                {p.name}
                              </div>
                              {p.description ? (
                                <div className="text-[11px] text-foreground/80 mt-0.5 whitespace-pre-wrap break-words">
                                  {p.description}
                                </div>
                              ) : null}
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                {sCount} shape{sCount === 1 ? "" : "s"}
                                {shCount > 0
                                  ? ` · ${shCount} shutter${shCount === 1 ? "" : "s"}`
                                  : ""}
                                {" · "}
                                {new Date(p.createdAt).toLocaleString()}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => loadPreset(p)}
                              className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background hover:opacity-90"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => void deletePreset(p.id)}
                              className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-muted-foreground"
                            >
                              Delete
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
          {savePresetOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
              onClick={() => !savingPreset && setSavePresetOpen(false)}
            >
              <form
                className="bg-card border border-border rounded-lg shadow-lg w-full max-w-md flex flex-col"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  void savePreset();
                }}
              >
                <div className="flex items-center justify-between border-b border-border p-3">
                  <h2 className="text-sm font-semibold">Save Preset</h2>
                  <button
                    type="button"
                    onClick={() => setSavePresetOpen(false)}
                    disabled={savingPreset}
                    className="text-muted-foreground hover:text-foreground text-sm disabled:opacity-40"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>
                <div className="p-3 flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium">Unit name</span>
                    <input
                      type="text"
                      value={savePresetName}
                      onChange={(e) => setSavePresetName(e.target.value)}
                      autoFocus
                      placeholder="e.g. Tall Wardrobe Unit"
                      className="w-full px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium">Description</span>
                    <textarea
                      value={savePresetDesc}
                      onChange={(e) => setSavePresetDesc(e.target.value)}
                      rows={4}
                      placeholder="Notes about this preset (optional)"
                      className="w-full px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-2 focus:ring-ring resize-y"
                    />
                  </label>
                  <div className="text-[10px] text-muted-foreground">
                    Saving {shapes.length} shape
                    {shapes.length === 1 ? "" : "s"}
                    {shutters.length > 0
                      ? ` and ${shutters.length} shutter${shutters.length === 1 ? "" : "s"}`
                      : ""}
                    .
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-border p-3">
                  <button
                    type="button"
                    onClick={() => setSavePresetOpen(false)}
                    disabled={savingPreset}
                    className="text-xs px-3 py-1 rounded border border-border hover:bg-muted disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPreset || !savePresetName.trim()}
                    className="text-xs px-3 py-1 rounded border border-foreground bg-foreground text-background hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {savingPreset ? "Saving…" : "Save"}
                  </button>
                </div>
              </form>
            </div>
          )}
          <div
            ref={canvasRef}
            onClick={(e) => {
              if (e.target === e.currentTarget) clearSelection();
            }}
            className="relative w-full flex-1 rounded-lg border border-dashed border-border overflow-hidden select-none"
          >
            {show3D ? (
              <Canvas3DPreview
                shapes={shapes}
                shutters={shutters}
                types={types}
                laminateTypes={laminateTypes}
                numLaminates={Math.max(0, parseInt(numFinishes, 10) || 0)}
                numVeneers={Math.max(0, parseInt(numVeneers, 10) || 0)}
                colorForLamId={colorForLamId}
                onClose={() => setShow3D(false)}
                onFaceLaminateChange={updateFaceLaminate}
              />
            ) : (
              <>
            <AxesOverlay />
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
                drawer: 0,
              };
              return shapes.map((s) => {
              counters[s.kind] += 1;
              const kindIndex = counters[s.kind];
              const prefix =
                s.kind === "square"
                  ? "B"
                  : s.kind === "line"
                    ? "L"
                    : s.kind === "drawer"
                      ? "D"
                      : "T";
              const w = shapeWidth(s);
              const h = shapeHeight(s);
              const type = types.find((t) => t.id === s.typeId);
              const baseLabel = `${prefix}${kindIndex}`;
              const label = type?.short
                ? `${baseLabel} · ${type.short}`
                : baseLabel;
              const isLine = s.kind === "line";
              const isDrawer = s.kind === "drawer";
              const lineDir: "right" | "bottom" =
                (s.orientation ?? "h") === "h" ? "right" : "bottom";
              const centerBtnPos =
                "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2";
              const HIT_PAD = 14;
              const isHorizLine = isLine && (s.orientation ?? "h") === "h";
              const isVertLine = isLine && (s.orientation ?? "h") === "v";
              const padX = isVertLine ? HIT_PAD : 0;
              const padY = isHorizLine ? HIT_PAD : 0;
              const isSelected = selectedIds.has(s.id);
              return (
                <div
                  key={s.id}
                  onPointerDown={(e) => startMoveDrag(e, s)}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleShapeSelection(s.id, e.shiftKey);
                  }}
                  style={{
                    position: "absolute",
                    left: s.x - padX,
                    top: s.y - padY,
                    width: w + padX * 2,
                    height: h + padY * 2,
                    cursor: s.locked ? "not-allowed" : "grab",
                    touchAction: "none",
                    zIndex: 40,
                    outline: isSelected ? "2px solid #2563eb" : undefined,
                    outlineOffset: isSelected ? "2px" : undefined,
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
                      transform:
                        isLine && s.rotation
                          ? `rotate(${s.rotation}deg)`
                          : undefined,
                      transformOrigin: "center center",
                    }}
                  >
                    <ShapeGlyph kind={s.kind} width={w} height={h} />
                  </div>
                  {!isLine && !isDrawer && (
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
                  {isDrawer ? (
                    <button
                      type="button"
                      title="Add right"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        addAdjacent(s.id, "right");
                      }}
                      style={{ right: -22, top: "50%", transform: "translateY(-50%)" }}
                      className="absolute h-2.5 w-2.5 rounded-full border border-green-700 bg-green-500 hover:bg-green-600 text-white text-[8px] leading-none flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      +
                    </button>
                  ) : isLine ? (
                    <>
                      <button
                        type="button"
                        title={`Add ${lineDir}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          addAdjacent(s.id, lineDir);
                        }}
                        style={{ zIndex: 50 }}
                        className={`absolute ${centerBtnPos} h-6 w-6 rounded-full border-2 border-green-700 bg-green-500 hover:bg-green-600 text-white text-sm font-bold leading-none flex items-center justify-center shadow-md opacity-90 hover:opacity-100 transition-opacity cursor-pointer`}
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
                          className={`absolute ${pos} h-2.5 w-2.5 rounded-full border border-green-700 bg-green-500 hover:bg-green-600 text-white text-[8px] leading-none flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity cursor-pointer`}
                        >
                          +
                        </button>
                      ))}
                    </>
                  )}
                </div>
              );
              });
            })()}
              </>
            )}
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
              <PaletteItem
                label="Drawer"
                kind="drawer"
                onPointerDown={startCreateDrag}
              />
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
              Dimensions (m)
            </div>
            {shutters.length > 0 && (
              <div className="mb-4">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
                  Shutters ({shutters.length})
                </div>
                <div className="flex flex-col gap-2">
                  {shutters.map((sh, i) => (
                    <ShutterRow
                      key={sh.id}
                      label={`SH${i + 1}`}
                      shutter={sh}
                      shapes={shapes}
                      laminateTypes={laminateTypes}
                      numLaminates={Math.max(0, parseInt(numFinishes, 10) || 0)}
                      numVeneers={Math.max(0, parseInt(numVeneers, 10) || 0)}
                      plyMaterials={plyMaterials}
                      onUpdate={(patch) => updateShutter(sh.id, patch)}
                      onRemove={() => removeShutter(sh.id)}
                    />
                  ))}
                </div>
              </div>
            )}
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
                    drawer: 0,
                  };
                  return shapes.map((s) => {
                    counters[s.kind] += 1;
                    const prefix =
                      s.kind === "square"
                        ? "B"
                        : s.kind === "line"
                          ? "L"
                          : s.kind === "drawer"
                            ? "D"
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
                        plyMaterials={plyMaterials}
                        onPlyMaterialChange={(mid) =>
                          setShapes((prev) =>
                            prev.map((sh) =>
                              sh.id === s.id
                                ? { ...sh, plyMaterialId: mid }
                                : sh,
                            ),
                          )
                        }
                        onRotationChange={(deg) =>
                          setShapes((prev) =>
                            prev.map((sh) =>
                              sh.id === s.id ? { ...sh, rotation: deg } : sh,
                            ),
                          )
                        }
                        laminateTypes={laminateTypes}
                        numLaminates={Math.max(0, parseInt(numFinishes, 10) || 0)}
                        numVeneers={Math.max(0, parseInt(numVeneers, 10) || 0)}
                        onFaceLaminateChange={(face, side, lamId) =>
                          updateFaceLaminate(s.id, face, side, lamId)
                        }
                      />
                    );
                  });
                })()}
              </div>
            )}
          </div>
        </aside>
      </div>
  );

  if (accessMode === null) {
    return (
      <AccessGate
        onPublic={() => setAccessMode("public")}
        onLoginSuccess={(u) => {
          setSessionUser(u);
          setAccessMode("designer");
        }}
      />
    );
  }

  return (
    <div className="h-screen w-full bg-background text-foreground flex overflow-hidden">
      {/* Collapse rail */}
      <div className="w-7 shrink-0 border-r border-border bg-sidebar flex flex-col items-center pt-2">
        <button
          type="button"
          onClick={() => setSidebarsCollapsed((v) => !v)}
          title={sidebarsCollapsed ? "Expand sidebars" : "Collapse sidebars"}
          aria-label={sidebarsCollapsed ? "Expand sidebars" : "Collapse sidebars"}
          className="h-7 w-7 rounded-md border border-border bg-background hover:bg-muted flex items-center justify-center text-xs"
        >
          {sidebarsCollapsed ? "»" : "«"}
        </button>
      </div>
      {!sidebarsCollapsed && (
      <>
      {/* Modules column */}
      <aside className="w-44 shrink-0 border-r border-border flex flex-col">
        <div className="px-3 py-3 border-b border-border">
          <h1 className="text-sm font-medium tracking-wide">XX</h1>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">
            Modules
          </div>
          {accessMode === "designer" && sessionUser && (
            <div className="mt-2 text-[10px] text-muted-foreground leading-snug">
              <div className="font-medium text-foreground truncate">
                {sessionUser.name}
              </div>
              <div className="truncate">{sessionUser.designation}</div>
            </div>
          )}
          {accessMode === "public" && (
            <div className="mt-2 text-[10px] text-muted-foreground">
              Public view
            </div>
          )}
          <button
            type="button"
            onClick={signOut}
            className="mt-2 w-full text-[10px] px-2 py-1 rounded border border-border hover:bg-muted"
          >
            {accessMode === "designer" ? "Sign out" : "Switch view"}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {visibleModules.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setActiveModule(m.key);
                setActiveTab1(null);
                setActiveTab2(null);
              }}
              className={`w-full text-left text-xs px-2 py-1.5 rounded-md border transition-colors ${
                activeModule === m.key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border hover:bg-muted"
              }`}
            >
              {m.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setActiveModule(null);
              setActiveTab1(null);
              setActiveTab2(null);
            }}
            className={`w-full text-left text-[11px] px-2 py-1.5 mt-3 rounded-md border transition-colors ${
              activeModule === null
                ? "border-foreground bg-foreground text-background"
                : "border-dashed border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            Legacy view
          </button>
        </nav>
      </aside>

      {/* Tabs column 1 */}
      {activeModuleDef && (
        <aside className="w-44 shrink-0 border-r border-border flex flex-col">
          <div className="px-3 py-3 border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
            {activeModule === "designer" ? "Projects" : "Tabs"}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {activeModule === "designer" ? (
              <>
                {sessionUser?.role === "principalDesigner" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDesignerView("drawingTemplate");
                      setDesignerProjectId(null);
                    }}
                    className={`w-full text-left text-xs px-2 py-1.5 rounded-md border transition-colors mb-1 ${
                      designerView === "drawingTemplate"
                        ? "border-foreground bg-foreground text-background"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    Drawing Template
                  </button>
                )}
                {(
                  [
                    { key: "status", label: "Status" },
                    { key: "summary", label: "Summary" },
                  ] as { key: "status" | "summary"; label: string }[]
                ).map((s) => {
                  const active =
                    designerView === "projects" && designerSubtab === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => {
                        setDesignerView("projects");
                        setDesignerSubtab(s.key);
                      }}
                      className={`w-full text-left text-xs px-2 py-1.5 rounded-md border transition-colors ${
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}

                {(() => {
                  const norm = (s: string | undefined | null) =>
                    String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
                  const myName = norm(sessionUser?.name ?? "");
                  const filteredProjects =
                    sessionUser && myName
                      ? designerProjects.filter((p) =>
                          sessionUser.role === "principalDesigner"
                            ? norm(p.principalDesigner) === myName
                            : norm(p.designer) === myName,
                        )
                      : designerProjects;
                  if (filteredProjects.length === 0) {
                    return (
                      <div className="text-[11px] text-muted-foreground px-2 py-3">
                        {sessionUser
                          ? sessionUser.role === "principalDesigner"
                            ? "No projects assigned to you as Principal Designer."
                            : "No projects assigned to you as Designer."
                          : "No projects yet."}
                      </div>
                    );
                  }
                  return filteredProjects.map((p) => {
                    const code =
                      buildDesignerProjectCode(p) || "(no code)";
                    const clientName =
                      `${p.clientFirstName} ${p.clientLastName}`.trim() ||
                      "(unnamed)";
                    const active = designerProjectId === p.id;
                    const cnt = designerNoUploadCounts[p.id];
                    const isPrincipalView =
                      sessionUser?.role === "principalDesigner";
                    const total = cnt?.total ?? 0;
                    const noUpload = cnt?.noUpload ?? 0;
                    const awaiting = cnt?.awaiting ?? 0;
                    const badgeCount = isPrincipalView ? awaiting : noUpload;
                    const badgeTitle = isPrincipalView
                      ? `${awaiting} of ${total} units awaiting your review`
                      : `${noUpload} of ${total} units have no designer upload`;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setDesignerProjectId(p.id);
                          setDesignerProjectView("units");
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-md border transition-colors flex flex-col gap-0.5 ${
                          active
                            ? "border-foreground bg-foreground text-background"
                            : "border-border hover:bg-muted"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-mono truncate flex-1 min-w-0">
                            {code}
                          </span>
                          {total > 0 && badgeCount > 0 && (
                            <span
                              title={badgeTitle}
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                isPrincipalView
                                  ? active
                                    ? "bg-blue-200 text-blue-900"
                                    : "bg-blue-500 text-white"
                                  : active
                                    ? "bg-red-200 text-red-900"
                                    : "bg-red-500 text-white"
                              }`}
                            >
                              {badgeCount}
                            </span>
                          )}
                          {total > 0 && badgeCount === 0 && (
                            <span
                              title={
                                isPrincipalView
                                  ? "Nothing awaiting your review"
                                  : "All units uploaded"
                              }
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                active
                                  ? "bg-green-200 text-green-900"
                                  : "bg-green-600 text-white"
                              }`}
                            >
                              ✓
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[10px] truncate ${
                            active
                              ? "text-background/80"
                              : "text-muted-foreground"
                          }`}
                        >
                          {clientName}
                        </span>
                      </button>
                    );
                  });
                })()}
              </>
            ) : activeModuleDef.tabs.length === 0 ? (
              <div className="text-[11px] text-muted-foreground px-2 py-3">
                No tabs yet. Tell the assistant what to move into <span className="font-medium">{activeModuleDef.label}</span>.
              </div>
            ) : (
              activeModuleDef.tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setActiveTab1(t.key);
                    setActiveTab2(null);
                  }}
                  className={`w-full text-left text-xs px-2 py-1.5 rounded-md border transition-colors ${
                    activeTab1 === t.key
                      ? "border-foreground bg-foreground text-background"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  {t.label}
                </button>
              ))
            )}
          </div>
        </aside>
      )}
      </>
      )}

      {/* Tabs column 2 */}
      {activeModule !== "designer" && activeModuleDef && activeTab1Def && (activeTab1Def.subtabs ?? []).length > 0 && (
        <aside className="w-44 shrink-0 border-r border-border flex flex-col">
          <div className="px-3 py-3 border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
            Tabs
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {activeTab1Def.subtabs!.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setActiveTab2(s.key)}
                className={`w-full text-left text-xs px-2 py-1.5 rounded-md border transition-colors ${
                  activeTab2 === s.key
                    ? "border-foreground bg-foreground text-background"
                    : "border-border hover:bg-muted"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* Content area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      {
        activeModule === "qs" && activeTab1 === "qs.estimation" ? (
          designPanel
        ) : activeModule === "qs" && activeTab1 === "qs.client" ? (
          <ClientPayment />
        ) : activeModule === "qs" && activeTab1 === "qs.contractor" ? (
          <ContractorBills />
        ) : activeModule === "qs" && activeTab1 === "qs.misc" ? (
          <MiscPayments />
        ) : activeModule === "qs" && activeTab1 === "qs.petty" ? (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-muted-foreground">
            Petty Cash — coming soon.
          </div>
        ) : activeModule === "qs" && activeTab1 === "qs.masters" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-5xl mx-auto">
              {activeTab2 === "types" && typesPanel}
              {activeTab2 === "contractorNew" && <Contractors mode="form" />}
              {activeTab2 === "contractorList" && <Contractors mode="list" />}
              {activeTab2 === "activities" && activitiesPanel}
              {activeTab2 === "contractorBillTypes" && <ContractorBillTypesMaster />}
              {activeTab2 === "contractorBill" && (
                <div className="text-xs text-muted-foreground">
                  Bill master — coming soon.
                </div>
              )}
              {activeTab2 === "contractorWorkOrder" && (
                <div className="text-xs text-muted-foreground">
                  Work Order master — coming soon.
                </div>
              )}
              {activeTab2 === "contractorGst" && <GstStatesMaster />}
              {activeTab2 === "companies" && <CompaniesMaster />}
              {activeTab2 === "paymentCert" && <PaymentCertTemplateMaster />}
              {activeTab2 === "approvalFlow" && <ApprovalFlowMaster />}
              {activeTab2 === null && (
                <div className="text-xs text-muted-foreground">
                  Select a master from the left.
                </div>
              )}
            </div>
          </div>
        ) : activeModule === "finance" && activeTab1 === "finance.masters" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-5xl mx-auto">
              {activeTab2 === "clientPaymentTypes" && <ClientPaymentTypesMaster />}
              {activeTab2 === null && (
                <div className="text-xs text-muted-foreground">
                  Select a master from the left.
                </div>
              )}
            </div>
          </div>
        ) : activeModule === "store" && activeTab1 === "store.materialList" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-6xl mx-auto">
              <MaterialListPanel />
            </div>
          </div>
        ) : activeModule === "store" && activeTab1 === "store.indent" ? (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-muted-foreground">
            Indent — coming soon.
          </div>
        ) : activeModule === "store" && activeTab1 === "store.master" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-5xl mx-auto">
              {activeTab2 === "storeCategoryMaster" && <StoreCategoryMaster />}
              {activeTab2 === null && (
                <div className="text-xs text-muted-foreground">
                  Select a master from the left.
                </div>
              )}
            </div>
          </div>
        ) : activeModule === "designer" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-5xl mx-auto">
              {designerView === "drawingTemplate" &&
              sessionUser?.role === "principalDesigner" ? (
                <DrawingTemplateMaster userId={sessionUser.id} />
              ) : designerProjectId ? (
                designerProjectView === "rooms" ? (
                  <RoomsUnitsForProject
                    project={designerActiveProject}
                    projectId={designerProjectId}
                    onBack={() => setDesignerProjectView("units")}
                  />
                ) : (
                  <DesignerProjectUnitsTable
                    project={designerActiveProject}
                    projectId={designerProjectId}
                    sessionUser={sessionUser}
                    onCountsChanged={() => {
                      fetch(`${API_BASE}designer-projects-no-upload-counts`)
                        .then((r) => (r.ok ? r.json() : { counts: {} }))
                        .then((d) =>
                          setDesignerNoUploadCounts(d?.counts ?? {}),
                        )
                        .catch(() => {});
                    }}
                    onBack={() => {
                      setDesignerProjectId(null);
                      setDesignerProjectView("units");
                    }}
                    onManageRooms={() => setDesignerProjectView("rooms")}
                  />
                )
              ) : designerSubtab === "summary" ? (
                <div className="text-xs text-muted-foreground">
                  Summary — coming soon.
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Select a project from the left to add rooms and units.
                </div>
              )}
            </div>
          </div>
        ) : activeModule === "mobileApp" && activeTab1 === "mobileCredentials" ? (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
            <div className="max-w-5xl mx-auto">
              <CredentialsTab />
            </div>
          </div>
        ) : activeModule === "pm" && activeTab1 === "pm.masters" ? (
          activeTab2 === "employees" ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
              <div className="max-w-5xl mx-auto">
                <EmployeeMaster />
              </div>
            </div>
          ) : activeTab2 === "designations" ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
              <div className="max-w-5xl mx-auto">
                <DesignationsMaster />
              </div>
            </div>
          ) : activeTab2 === "designerCredentials" ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
              <div className="max-w-5xl mx-auto">
                <DesignerCredentialsTab />
              </div>
            </div>
          ) : activeTab2 === "labourMaster" ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
              <div className="max-w-5xl mx-auto">
                <LabourMaster />
              </div>
            </div>
          ) : activeTab2 === "drawingTemplate" &&
            sessionUser?.role === "principalDesigner" ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
              <div className="max-w-5xl mx-auto">
                <DrawingTemplateMaster userId={sessionUser.id} />
              </div>
            </div>
          ) : (
            <ProjectManagement tab="masters" />
          )
        ) : activeModule === "pm" ? (
          <ProjectManagement
            tab={activeTab1 === "pm.projects" ? "projects" : "newProject"}
            onTabChange={(t) =>
              setActiveTab1(
                t === "projects"
                  ? "pm.projects"
                  : t === "masters"
                  ? "pm.masters"
                  : "pm.newProject",
              )
            }
            currentUser={sessionUser}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-muted-foreground">
            <div className="max-w-md text-center">
              <div className="text-base font-medium text-foreground mb-1">
                {activeModuleDef?.label}
              </div>
              <p>
                {activeModuleDef && activeModuleDef.tabs.length > 0
                  ? "Select a tab on the left."
                  : "This module is empty. Tell the assistant which existing tabs to shift into it."}
              </p>
            </div>
          </div>
        )
      }
      </div>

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

function ShutterRow({
  label,
  shutter,
  shapes,
  laminateTypes,
  numLaminates,
  numVeneers,
  plyMaterials,
  onUpdate,
  onRemove,
}: {
  label: string;
  shutter: Shutter;
  shapes: PlacedShape[];
  laminateTypes: { id: string; name: string; code: string; category: "external" | "internal" }[];
  numLaminates: number;
  numVeneers: number;
  plyMaterials: MaterialRow[];
  onUpdate: (patch: Partial<Shutter>) => void;
  onRemove: () => void;
}) {
  const boxLabels = (() => {
    const counters: Record<ShapeKind, number> = { square: 0, line: 0, drawer: 0, triangle: 0 };
    const map: Record<string, string> = {};
    for (const s of shapes) {
      counters[s.kind] += 1;
      const prefix = s.kind === "square" ? "B" : s.kind === "drawer" ? "D" : s.kind === "line" ? "L" : "T";
      map[s.id] = `${prefix}${counters[s.kind]}`;
    }
    return shutter.boxIds.map((id) => map[id] ?? id.slice(0, 4)).join(", ");
  })();
  function lamSelect(side: "out" | "in") {
    const value = side === "out" ? shutter.laminateOut ?? "" : shutter.laminateIn ?? "";
    return (
      <select
        value={value}
        onChange={(e) =>
          onUpdate(
            side === "out"
              ? { laminateOut: e.target.value || null }
              : { laminateIn: e.target.value || null },
          )
        }
        className="w-full px-1.5 py-0.5 text-[10px] rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="">— None —</option>
        {Array.from({ length: numLaminates }, (_, i) => i + 1).map((n) => (
          <option key={`L${n}`} value={`synth:L${n}`}>L{n}</option>
        ))}
        {Array.from({ length: numVeneers }, (_, i) => i + 1).map((n) => (
          <option key={`V${n}`} value={`synth:V${n}`}>V{n}</option>
        ))}
        {laminateTypes.length > 0 && (numLaminates > 0 || numVeneers > 0) && (
          <option disabled value="__sep__">────────</option>
        )}
        {laminateTypes.map((l) => (
          <option key={l.id} value={l.id}>
            {l.code}{l.name ? ` — ${l.name}` : ""}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="rounded border border-border p-2">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">{label}</span>
          <span className="text-[10px] text-muted-foreground">{boxLabels}</span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="text-[10px] text-muted-foreground hover:text-foreground"
          title="Remove shutter"
        >
          ✕
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <label className="text-[10px] text-muted-foreground">
          Doors
          <select
            value={shutter.doorCount}
            onChange={(e) => onUpdate({ doorCount: parseInt(e.target.value, 10) || 1 })}
            className="mt-0.5 w-full px-1.5 py-0.5 text-[10px] rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="text-[10px] text-muted-foreground">
          Hinges
          <input
            type="number"
            min={0}
            step={1}
            value={shutter.hingeCount}
            onChange={(e) =>
              onUpdate({ hingeCount: Math.max(0, parseInt(e.target.value, 10) || 0) })
            }
            className="mt-0.5 w-full px-1.5 py-0.5 text-[10px] rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <label className="text-[10px] text-muted-foreground">
          Outside
          {lamSelect("out")}
        </label>
        <label className="text-[10px] text-muted-foreground">
          Inside
          {lamSelect("in")}
        </label>
      </div>
      <label className="text-[10px] text-muted-foreground block">
        PLY Material
        <select
          value={shutter.plyMaterialId ?? ""}
          onChange={(e) =>
            onUpdate({
              plyMaterialId: e.target.value === "" ? null : Number(e.target.value),
            })
          }
          className="mt-0.5 w-full px-1.5 py-0.5 text-[10px] rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">
            {plyMaterials.length === 0 ? "— No PLY materials —" : "— None —"}
          </option>
          {plyMaterials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.subCategory} — {m.material}
              {m.brand ? ` (${m.brand})` : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function FaceLaminatePanel({
  shape,
  typeName,
  laminateTypes,
  numLaminates,
  numVeneers,
  onChange,
}: {
  shape: PlacedShape;
  typeName?: string;
  laminateTypes: { id: string; name: string; code: string; category: "external" | "internal" }[];
  numLaminates: number;
  numVeneers: number;
  onChange: (face: FaceKey, side: "in" | "out", lamId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const carcasMode = (() => {
    if (shape.kind !== "square" || !typeName) return null;
    const n = typeName.trim().toLowerCase().replace(/\s+/g, " ");
    if (n === "paneling") return "paneling" as const;
    if (n === "carcas without back ply" || n === "carcas no back ply")
      return "carcasNoBack" as const;
    if (n === "carcas" || n === "carcas with back ply")
      return "carcasWithBack" as const;
    return null;
  })();
  const visibleFaces: FaceKey[] = (() => {
    if (shape.kind === "line") return ["top", "bottom"];
    if (carcasMode === "carcasNoBack")
      return ["top", "bottom", "left", "right"];
    if (carcasMode === "carcasWithBack" || carcasMode === "paneling")
      return ["top", "bottom", "left", "right", "back"];
    return FACE_KEYS;
  })();
  const totalSlots = visibleFaces.length * 2;
  const filled = (() => {
    const f = shape.faceLaminates ?? {};
    let n = 0;
    for (const k of visibleFaces) {
      if (f[k]?.in) n += 1;
      if (f[k]?.out) n += 1;
    }
    return n;
  })();
  function lamSelect(face: FaceKey, side: "in" | "out") {
    const value = shape.faceLaminates?.[face]?.[side] ?? "";
    return (
      <select
        value={value}
        onChange={(e) => onChange(face, side, e.target.value || null)}
        className="w-full px-1.5 py-0.5 text-[10px] rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="">— None —</option>
        {Array.from({ length: numLaminates }, (_, i) => i + 1).map((n) => (
          <option key={`L${n}`} value={`synth:L${n}`}>
            L{n}
          </option>
        ))}
        {Array.from({ length: numVeneers }, (_, i) => i + 1).map((n) => (
          <option key={`V${n}`} value={`synth:V${n}`}>
            V{n}
          </option>
        ))}
        {laminateTypes.length > 0 && (numLaminates > 0 || numVeneers > 0) && (
          <option disabled value="__sep__">────────</option>
        )}
        {laminateTypes.map((l) => (
          <option key={l.id} value={l.id}>
            {l.code}
            {l.name ? ` — ${l.name}` : ""}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="mb-2 rounded border border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground hover:bg-muted"
      >
        <span>Per-side Laminates</span>
        <span className="normal-case tracking-normal text-[10px]">
          {filled}/{totalSlots} set {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div className="p-2 border-t border-border">
          <div className="grid grid-cols-[auto_1fr_1fr] gap-1.5 items-center">
            <span className="text-[10px] text-muted-foreground" />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground text-center">
              Outside
            </span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground text-center">
              Inside
            </span>
            {visibleFaces.map((face) => (
              <Fragment key={face}>
                <span className="text-[10px] font-medium">
                  {FACE_LABELS[face]}
                </span>
                {lamSelect(face, "out")}
                {lamSelect(face, "in")}
              </Fragment>
            ))}
          </div>
          {laminateTypes.length === 0 && (
            <p className="mt-2 text-[10px] text-muted-foreground">
              Add Finishing Types in the Estimation master to populate these dropdowns.
            </p>
          )}
        </div>
      )}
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
  plyMaterials,
  onPlyMaterialChange,
  onRotationChange,
  laminateTypes,
  numLaminates,
  numVeneers,
  onFaceLaminateChange,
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
  plyMaterials: MaterialRow[];
  onPlyMaterialChange: (id: number | null) => void;
  onRotationChange: (deg: number) => void;
  laminateTypes: { id: string; name: string; code: string; category: "external" | "internal" }[];
  numLaminates: number;
  numVeneers: number;
  onFaceLaminateChange: (face: FaceKey, side: "in" | "out", lamId: string | null) => void;
}) {
  const moveX = +Math.max(0, shape.x / SCALE).toFixed(2);
  const moveY = +Math.max(
    0,
    (canvasH - shape.y - shapeHeight(shape)) / SCALE,
  ).toFixed(2);
  const moveZ = Math.max(0, shape.moveZ);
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
      <label className="flex flex-col gap-1 mb-2">
        <span className="text-[10px] text-muted-foreground">
          PLY Material
        </span>
        <select
          value={shape.plyMaterialId ?? ""}
          onChange={(e) =>
            onPlyMaterialChange(
              e.target.value === "" ? null : Number(e.target.value),
            )
          }
          className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">
            {plyMaterials.length === 0
              ? "— No PLY materials —"
              : "— None —"}
          </option>
          {plyMaterials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.subCategory} — {m.material}
              {m.brand ? ` (${m.brand})` : ""}
            </option>
          ))}
        </select>
      </label>
      {shape.kind !== "drawer" && (
        <FaceLaminatePanel
          shape={shape}
          typeName={types.find((t) => t.id === shape.typeId)?.name}
          laminateTypes={laminateTypes}
          numLaminates={numLaminates}
          numVeneers={numVeneers}
          onChange={onFaceLaminateChange}
        />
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
          <div className="mt-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted-foreground">
                Rotation (° clockwise)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={360}
                  step={1}
                  value={shape.rotation ?? 0}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const norm = ((raw % 360) + 360) % 360;
                    onRotationChange(norm);
                  }}
                  className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <button
                  type="button"
                  title="Rotate 90° clockwise"
                  onClick={() =>
                    onRotationChange(((shape.rotation ?? 0) + 90) % 360)
                  }
                  className="px-2 py-1 text-xs rounded border border-border bg-background hover:bg-accent"
                >
                  +90°
                </button>
                <button
                  type="button"
                  title="Reset rotation"
                  onClick={() => onRotationChange(0)}
                  className="px-2 py-1 text-xs rounded border border-border bg-background hover:bg-accent"
                >
                  0°
                </button>
              </div>
            </label>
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
        className={`text-xs font-medium ${
          danger ? "text-red-500" : "text-foreground"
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
        className={`w-full px-2 py-1.5 text-sm rounded border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 ${
          danger
            ? "border-red-500 text-red-600 dark:text-red-400 focus:ring-red-500"
            : "border-border focus:ring-ring focus:border-ring"
        }`}
      />
    </label>
  );
}

type Employee = {
  id: string;
  name: string;
  designation: string;
  phone: string;
  email: string;
  officialEmail: string;
  personalEmail: string;
  address: string;
  joinDate: string;
  notes: string;
};

type Designation = { id: string; name: string };

function DesignationsMaster() {
  const [rows, setRows] = useState<Designation[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function load() {
    const r = await fetch(`${API_BASE}designations`);
    if (r.ok) setRows(await r.json());
  }
  useEffect(() => {
    void load();
  }, []);

  async function add() {
    const n = name.trim();
    if (!n) return;
    await fetch(`${API_BASE}designations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setName("");
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const n = editName.trim();
    if (!n) return;
    await fetch(`${API_BASE}designations/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setEditingId(null);
    setEditName("");
    await load();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}designations/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setEditName("");
    }
    await load();
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="space-y-4">
      <div className="border border-border rounded p-4">
        <div className="text-xs font-medium mb-3">Add Designation</div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="e.g. Site Engineer, Project Manager"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
            }}
          />
          <button
            type="button"
            onClick={() => void add()}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background whitespace-nowrap"
          >
            Add
          </button>
        </div>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={2}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No designations yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">
                  {editingId === r.id ? (
                    <input
                      autoFocus
                      className={inputCls}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveEdit();
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setEditName("");
                        }
                      }}
                    />
                  ) : (
                    r.name
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {editingId === r.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background mr-1"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditName("");
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(r.id);
                          setEditName(r.name);
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(r.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Labour = { id: string; name: string };

function LabourMaster() {
  const [rows, setRows] = useState<Labour[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function load() {
    const r = await fetch(`${API_BASE}labour`);
    if (r.ok) setRows(await r.json());
  }
  useEffect(() => {
    void load();
  }, []);

  async function add() {
    const n = name.trim();
    if (!n) return;
    await fetch(`${API_BASE}labour`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setName("");
    await load();
  }

  async function saveEdit() {
    if (!editingId) return;
    const n = editName.trim();
    if (!n) return;
    await fetch(`${API_BASE}labour/${editingId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setEditingId(null);
    setEditName("");
    await load();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}labour/${id}`, { method: "DELETE" });
    if (editingId === id) {
      setEditingId(null);
      setEditName("");
    }
    await load();
  }

  const inputCls =
    "h-8 px-2 rounded border border-border bg-background text-xs w-full";

  return (
    <div className="space-y-4">
      <div className="border border-border rounded p-4">
        <div className="text-xs font-medium mb-3">Add Labour</div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="e.g. Ramesh, Suresh"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
            }}
          />
          <button
            type="button"
            onClick={() => void add()}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background whitespace-nowrap"
          >
            Add
          </button>
        </div>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={2}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No labour yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">
                  {editingId === r.id ? (
                    <input
                      autoFocus
                      className={inputCls}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveEdit();
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setEditName("");
                        }
                      }}
                    />
                  ) : (
                    r.name
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {editingId === r.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background mr-1"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditName("");
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(r.id);
                          setEditName(r.name);
                        }}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(r.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EmployeeMaster() {
  const [rows, setRows] = useState<Employee[]>([]);
  const [form, setForm] = useState<Omit<Employee, "id">>({
    name: "",
    designation: "",
    phone: "",
    email: "",
    officialEmail: "",
    personalEmail: "",
    address: "",
    joinDate: "",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [designations, setDesignations] = useState<Designation[]>([]);

  useEffect(() => {
    fetch(`${API_BASE}designations`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (Array.isArray(d)) setDesignations(d as Designation[]);
      })
      .catch(() => {});
  }, []);

  function refresh() {
    fetch(`${API_BASE}employees`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setRows(data as Employee[]);
      })
      .catch(() => {});
  }
  useEffect(() => {
    refresh();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError("Name is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}employees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error("Failed to add");
      setForm({
        name: "",
        designation: "",
        phone: "",
        email: "",
        officialEmail: "",
        personalEmail: "",
        address: "",
        joinDate: "",
        notes: "",
      });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function update(id: string, patch: Partial<Employee>) {
    await fetch(`${API_BASE}employees/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    refresh();
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}employees/${id}`, { method: "DELETE" });
    refresh();
  }

  const fieldDefs: { key: keyof Omit<Employee, "id">; label: string; type?: string }[] = [
    { key: "name", label: "Name" },
    { key: "phone", label: "Phone" },
    { key: "officialEmail", label: "Official email", type: "email" },
    { key: "personalEmail", label: "Personal email", type: "email" },
    { key: "joinDate", label: "Join date", type: "date" },
    { key: "address", label: "Address" },
  ];

  return (
    <div className="space-y-6">
      <form
        onSubmit={add}
        className="rounded-md border border-border bg-card p-4 space-y-3"
      >
        <div className="text-sm font-medium">Add new employee</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Designation
            </span>
            <select
              value={form.designation}
              onChange={(e) =>
                setForm((s) => ({ ...s, designation: e.target.value }))
              }
              className="h-9 px-2 rounded border border-border bg-background text-sm"
            >
              <option value="">— Select —</option>
              {designations.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {fieldDefs.map((f) => (
            <label key={f.key} className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {f.label}
              </span>
              <input
                type={f.type ?? "text"}
                value={form[f.key]}
                onChange={(e) =>
                  setForm((s) => ({ ...s, [f.key]: e.target.value }))
                }
                className="h-9 px-2 rounded border border-border bg-background text-sm"
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 sm:col-span-3">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Notes
            </span>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
              rows={2}
              className="px-2 py-1.5 rounded border border-border bg-background text-sm"
            />
          </label>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="text-sm px-4 py-2 rounded-md border border-foreground bg-foreground text-background hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Adding…" : "Add employee"}
          </button>
        </div>
      </form>

      <div className="border border-border rounded-md overflow-x-auto">
        <table className="w-full text-sm min-w-[1100px]">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Name</th>
              <th className="text-left px-3 py-2 font-medium">Designation</th>
              <th className="text-left px-3 py-2 font-medium">Phone</th>
              <th className="text-left px-3 py-2 font-medium">Official email</th>
              <th className="text-left px-3 py-2 font-medium">Personal email</th>
              <th className="text-left px-3 py-2 font-medium">Join date</th>
              <th className="text-left px-3 py-2 font-medium">Address</th>
              <th className="text-left px-3 py-2 font-medium">Notes</th>
              <th className="px-3 py-2 w-20"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-6 text-center text-muted-foreground text-xs"
                >
                  No employees yet.
                </td>
              </tr>
            ) : (
              rows.map((emp) => (
                <tr key={emp.id} className="border-t border-border align-top">
                  <td className="px-2 py-1">
                    <input
                      defaultValue={emp.name}
                      onBlur={(e) => {
                        const v = e.target.value;
                        if (v !== emp.name) update(emp.id, { name: v });
                      }}
                      className="w-full h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <select
                      value={emp.designation}
                      onChange={(e) =>
                        update(emp.id, { designation: e.target.value })
                      }
                      className="w-full h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm"
                    >
                      <option value="">—</option>
                      {designations.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                      {emp.designation &&
                        !designations.some((d) => d.name === emp.designation) && (
                          <option value={emp.designation}>
                            {emp.designation}
                          </option>
                        )}
                    </select>
                  </td>
                  {(
                    [
                      "phone",
                      "officialEmail",
                      "personalEmail",
                      "joinDate",
                      "address",
                      "notes",
                    ] as (keyof Omit<Employee, "id">)[]
                  ).map((k) => (
                    <td key={k} className="px-2 py-1">
                      <input
                        type={
                          k === "joinDate"
                            ? "date"
                            : k === "officialEmail" || k === "personalEmail"
                              ? "email"
                              : "text"
                        }
                        defaultValue={emp[k]}
                        onBlur={(e) => {
                          const v = e.target.value;
                          if (v !== emp[k]) update(emp.id, { [k]: v });
                        }}
                        className="w-full h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm"
                      />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => void remove(emp.id)}
                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type MobileUser = {
  id: string;
  username: string;
  password: string;
  label: string;
};

function MobileAppScreen() {
  const [tab, setTab] = useState<"credentials">("credentials");
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-2 mb-5 border-b border-border pb-3">
          {(
            [["credentials", "Credentials"]] as [typeof tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${
                tab === key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "credentials" && <CredentialsTab />}
      </div>
    </div>
  );
}

function defaultUsername(name: string): string {
  const clean = name.replace(/\s+/g, "");
  return clean ? `${clean}INT` : "";
}

type EmpCred = {
  username: string;
  password: string;
  dirty: boolean;
  saving: boolean;
  editing: boolean;
  error?: string;
};

type StoreCategory = {
  id: string;
  name: string;
  subCategories: string[];
};

function StoreCategoryMaster() {
  const [rows, setRows] = useState<StoreCategory[]>([]);
  const [name, setName] = useState("");
  const [subInput, setSubInput] = useState("");
  const [subs, setSubs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    const r = await fetch(`${API_BASE}store-categories`);
    if (r.ok) setRows(await r.json());
  }

  useEffect(() => {
    void load();
  }, []);

  function addSub() {
    const v = subInput.trim().toUpperCase();
    if (!v) return;
    if (/[A-Z]/i.test(v) === false && /[a-z]/.test(subInput)) {
      // never reached — guard below covers it
    }
    if (/[a-z]/.test(v)) {
      setError("Letters must be in CAPITAL only.");
      return;
    }
    if (subs.includes(v)) {
      setError(`Sub-category "${v}" already added.`);
      setSubInput("");
      return;
    }
    setError(null);
    setSubs((s) => [...s, v]);
    setSubInput("");
  }

  function removeSub(idx: number) {
    setSubs((s) => s.filter((_, i) => i !== idx));
  }

  async function save() {
    setError(null);
    const cleanName = name.trim().toUpperCase();
    if (!cleanName) {
      setError("Category name is required.");
      return;
    }
    if (/[a-z]/.test(name)) {
      setError("Letters must be in CAPITAL only.");
      return;
    }
    let allSubs = subs;
    const pending = subInput.trim().toUpperCase();
    if (pending) {
      if (/[a-z]/.test(subInput)) {
        setError("Letters must be in CAPITAL only.");
        return;
      }
      if (!allSubs.includes(pending)) {
        allSubs = [...allSubs, pending];
        setSubs(allSubs);
        setSubInput("");
      }
    }
    if (allSubs.length === 0) {
      setError("Add at least one sub-category.");
      return;
    }
    if (
      rows.some((r) => r.name.toUpperCase() === cleanName)
    ) {
      setError(`Category "${cleanName}" already exists.`);
      return;
    }
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}store-categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, subCategories: allSubs }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? "Failed to save");
      }
      setName("");
      setSubs([]);
      setSubInput("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}store-categories/${id}`, { method: "DELETE" });
    await load();
  }

  const canSave = name.trim().length > 0 && subs.length > 0 && !saving;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
          Add Category &amp; Sub Categories
        </div>
        <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Category Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.toUpperCase())}
              placeholder="e.g. CEMENT"
              className="px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Sub Categories <span className="text-destructive">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={subInput}
                onChange={(e) => setSubInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSub();
                  }
                }}
                placeholder="e.g. OPC 53"
                className="flex-1 min-w-0 px-2 py-1.5 text-sm rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <button
                type="button"
                onClick={addSub}
                disabled={!subInput.trim()}
                className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                Add Sub
              </button>
            </div>
            {subs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {subs.map((s, i) => (
                  <span
                    key={`${s}-${i}`}
                    className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border border-border bg-muted"
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() => removeSub(i)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Remove"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              Both a category name and at least one sub-category are required.
              Letters must be CAPITAL and entries must be unique.
            </p>
          </div>
          {error && (
            <p className="text-[11px] text-destructive">{error}</p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "Saving…" : "Add Category"}
            </button>
          </div>
        </div>
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-3">
          Categories
        </div>
        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">No categories yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium">{r.name}</div>
                  <button
                    type="button"
                    onClick={() => remove(r.id)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.subCategories.map((s, i) => (
                    <span
                      key={`${s}-${i}`}
                      className="text-[11px] px-2 py-0.5 rounded-full border border-border bg-muted"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type MaterialRow = {
  id: number;
  category: string;
  subCategory: string;
  material: string;
  uom: string;
  brand: string;
  rate: string;
};

function MaterialListPanel() {
  const [rows, setRows] = useState<MaterialRow[]>([]);
  const [cats, setCats] = useState<StoreCategory[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    category: "",
    subCategory: "",
    material: "",
    uom: "",
    brand: "",
    rate: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [uploadOk, setUploadOk] = useState(true);
  const [errorReport, setErrorReport] = useState<{
    fileName: string;
    headers: string[];
    rows: { values: string[]; badCols: number[]; reasons: string[] }[];
    totalRows: number;
    badRowCount: number;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const [m, c] = await Promise.all([
      fetch(`${API_BASE}materials`).then((r) => (r.ok ? r.json() : [])),
      fetch(`${API_BASE}store-categories`).then((r) => (r.ok ? r.json() : [])),
    ]);
    setRows(m);
    setCats(c);
  }
  useEffect(() => {
    void load();
  }, []);

  const subOptions =
    cats.find((c) => c.name === form.category)?.subCategories ?? [];

  async function addOne() {
    setError(null);
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}materials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: form.category,
          subCategory: form.subCategory,
          material: form.material,
          uom: form.uom,
          brand: form.brand,
          rate: form.rate || "0",
        }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? "Failed to save");
      }
      setForm({
        category: "",
        subCategory: "",
        material: "",
        uom: "",
        brand: "",
        rate: "",
      });
      setShowAdd(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    if (!confirm(`Delete material #${id}?`)) return;
    await fetch(`${API_BASE}materials/${id}`, { method: "DELETE" });
    await load();
  }

  function downloadTemplate() {
    window.location.href = `${API_BASE}materials/template`;
  }

  async function downloadErrorReport() {
    if (!errorReport) return;
    const XLSX = await import("xlsx-js-style");
    const headerRow = errorReport.headers;
    const errCol = headerRow.length;
    const aoa: (string | number)[][] = [
      [...headerRow, "Error"],
      ...errorReport.rows.map((r) => [...r.values, r.reasons.join("; ")]),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    const red = {
      fill: { patternType: "solid", fgColor: { rgb: "FFC7CE" } },
      font: { color: { rgb: "9C0006" }, bold: true },
    };
    const headerStyle = {
      font: { bold: true },
      fill: { patternType: "solid", fgColor: { rgb: "D9E1F2" } },
    };
    for (let c = 0; c <= errCol; c++) {
      const ref = XLSX.utils.encode_cell({ r: 0, c });
      if (sheet[ref]) sheet[ref].s = headerStyle;
    }
    errorReport.rows.forEach((r, i) => {
      r.badCols.forEach((c) => {
        const ref = XLSX.utils.encode_cell({ r: i + 1, c });
        if (!sheet[ref]) sheet[ref] = { t: "s", v: "" };
        sheet[ref].s = red;
      });
      if (r.reasons.length > 0) {
        const ref = XLSX.utils.encode_cell({ r: i + 1, c: errCol });
        if (sheet[ref]) sheet[ref].s = red;
      }
    });
    sheet["!cols"] = [
      { wch: 18 },
      { wch: 18 },
      { wch: 28 },
      { wch: 10 },
      { wch: 18 },
      { wch: 10 },
      { wch: 40 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Materials");
    const base = errorReport.fileName.replace(/\.[^.]+$/, "");
    XLSX.writeFile(wb, `${base}-errors.xlsx`);
  }

  async function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadInfo(null);
    setUploadOk(true);
    setErrorReport(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await f.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName =
        wb.SheetNames.find((n) => n.toLowerCase() === "materials") ??
        wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      const headers = ["Category", "SubCategory", "Material", "UOM", "Brand", "Rate"];
      const keyAliases: Record<string, string[]> = {
        Category: ["Category"],
        SubCategory: ["SubCategory", "Sub Category"],
        Material: ["Material"],
        UOM: ["UOM", "Unit"],
        Brand: ["Brand"],
        Rate: ["Rate", "Price"],
      };
      const getCell = (r: Record<string, unknown>, col: string) => {
        for (const k of keyAliases[col]) {
          const found = Object.keys(r).find(
            (rk) => rk.trim().toLowerCase() === k.toLowerCase(),
          );
          if (found) return String(r[found] ?? "").trim();
        }
        return "";
      };
      if (json.length === 0) {
        setUploadOk(false);
        setUploadInfo("The Materials sheet is empty.");
        return;
      }

      const catList = cats.map((c) => ({
        name: c.name.toUpperCase(),
        subs: c.subCategories.map((s) => s.toUpperCase()),
      }));

      type Checked = {
        values: string[];
        badCols: number[];
        reasons: string[];
      };
      const checked: Checked[] = json.map((r) => {
        const values = headers.map((h) => getCell(r, h));
        const badCols: number[] = [];
        const reasons: string[] = [];
        headers.forEach((h, i) => {
          if (!values[i]) {
            badCols.push(i);
            reasons.push(`${h} is empty`);
          }
        });
        const rateNum = Number(values[5]);
        if (values[5] && (!Number.isFinite(rateNum) || rateNum < 0)) {
          if (!badCols.includes(5)) badCols.push(5);
          reasons.push("Rate must be a non-negative number");
        }
        const catU = values[0].toUpperCase();
        const subU = values[1].toUpperCase();
        if (values[0]) {
          const cat = catList.find((c) => c.name === catU);
          if (!cat) {
            if (!badCols.includes(0)) badCols.push(0);
            reasons.push(`Category "${values[0]}" not in system`);
          } else if (values[1] && !cat.subs.includes(subU)) {
            if (!badCols.includes(1)) badCols.push(1);
            reasons.push(
              `Sub Category "${values[1]}" not under "${values[0]}"`,
            );
          }
        }
        return { values, badCols, reasons };
      });

      const badRows = checked.filter((c) => c.badCols.length > 0);
      const goodRows = checked.filter((c) => c.badCols.length === 0);

      if (badRows.length > 0) {
        setUploadOk(false);
        setUploadInfo(
          `Upload rejected. ${goodRows.length} correct, ${badRows.length} with errors. No materials were added.`,
        );
        setErrorReport({
          fileName: f.name,
          headers,
          rows: checked,
          totalRows: checked.length,
          badRowCount: badRows.length,
        });
        return;
      }

      const payload = checked.map((c) => ({
        category: c.values[0],
        subCategory: c.values[1],
        material: c.values[2],
        uom: c.values[3],
        brand: c.values[4],
        rate: c.values[5],
      }));
      const r = await fetch(`${API_BASE}materials/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: payload }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        error?: string;
        inserted?: number;
      };
      if (!r.ok) {
        setUploadOk(false);
        setUploadInfo(j.error ?? "Upload failed");
      } else {
        setUploadOk(true);
        setUploadInfo(
          `${j.inserted ?? 0} material${(j.inserted ?? 0) === 1 ? "" : "s"} successfully added.`,
        );
        await load();
      }
    } catch (err) {
      setUploadOk(false);
      setUploadInfo(
        `Could not read file: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const canAdd =
    form.category && form.subCategory && form.material && form.uom;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="text-sm font-medium">Material List</div>
          <div className="text-[11px] text-muted-foreground">
            Material IDs are fixed and never reused.
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={downloadTemplate}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
          >
            Download Template
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
          >
            Bulk Upload (Excel)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => void onFileChosen(e)}
          />
          <button
            type="button"
            onClick={() => {
              setShowAdd((s) => !s);
              setError(null);
            }}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background"
          >
            {showAdd ? "Close" : "Add Material"}
          </button>
        </div>
      </div>

      {uploadInfo && (
        <div
          className={`text-xs rounded border p-3 flex items-center justify-between gap-3 flex-wrap ${
            uploadOk
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <div>{uploadInfo}</div>
          {errorReport && (
            <button
              type="button"
              onClick={() => void downloadErrorReport()}
              className="text-xs px-3 py-1.5 rounded-md border border-destructive bg-background text-destructive hover:bg-destructive hover:text-background"
            >
              Download Error Report
            </button>
          )}
        </div>
      )}

      {showAdd && (
        <div className="rounded-md border border-border bg-card p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Field label="Category">
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value,
                    subCategory: "",
                  })
                }
                className="px-2 py-1.5 text-sm rounded border border-border bg-background"
              >
                <option value="">— select —</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sub Category">
              <select
                value={form.subCategory}
                onChange={(e) =>
                  setForm({ ...form, subCategory: e.target.value })
                }
                disabled={!form.category}
                className="px-2 py-1.5 text-sm rounded border border-border bg-background disabled:opacity-50"
              >
                <option value="">— select —</option>
                {subOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Material">
              <input
                type="text"
                value={form.material}
                onChange={(e) =>
                  setForm({ ...form, material: e.target.value.toUpperCase() })
                }
                className="px-2 py-1.5 text-sm rounded border border-border bg-background"
              />
            </Field>
            <Field label="UOM">
              <input
                type="text"
                value={form.uom}
                onChange={(e) =>
                  setForm({ ...form, uom: e.target.value.toUpperCase() })
                }
                placeholder="e.g. NOS, KG, BAG"
                className="px-2 py-1.5 text-sm rounded border border-border bg-background"
              />
            </Field>
            <Field label="Brand">
              <input
                type="text"
                value={form.brand}
                onChange={(e) =>
                  setForm({ ...form, brand: e.target.value.toUpperCase() })
                }
                className="px-2 py-1.5 text-sm rounded border border-border bg-background"
              />
            </Field>
            <Field label="Rate">
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.rate}
                onChange={(e) => setForm({ ...form, rate: e.target.value })}
                className="px-2 py-1.5 text-sm rounded border border-border bg-background"
              />
            </Field>
          </div>
          {error && <p className="text-[11px] text-destructive">{error}</p>}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addOne}
              disabled={!canAdd || saving}
              className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-md border border-border overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left px-2 py-1.5 w-16">ID</th>
              <th className="text-left px-2 py-1.5">Category</th>
              <th className="text-left px-2 py-1.5">Sub Category</th>
              <th className="text-left px-2 py-1.5">Material</th>
              <th className="text-left px-2 py-1.5">UOM</th>
              <th className="text-left px-2 py-1.5">Brand</th>
              <th className="text-right px-2 py-1.5">Rate</th>
              <th className="px-2 py-1.5 w-16"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  No materials yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-2 py-1.5 font-mono">{r.id}</td>
                  <td className="px-2 py-1.5">{r.category}</td>
                  <td className="px-2 py-1.5">{r.subCategory}</td>
                  <td className="px-2 py-1.5">{r.material}</td>
                  <td className="px-2 py-1.5">{r.uom}</td>
                  <td className="px-2 py-1.5">{r.brand}</td>
                  <td className="px-2 py-1.5 text-right">{r.rate}</td>
                  <td className="px-2 py-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => void remove(r.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

function CredentialsTab() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [creds, setCreds] = useState<Record<string, EmpCred>>({});
  const [showPw, setShowPw] = useState<Record<string, boolean>>({});

  async function load() {
    const [empRes, credRes] = await Promise.all([
      fetch(`${API_BASE}employees`).then((r) => (r.ok ? r.json() : [])),
      fetch(`${API_BASE}mobile-users`).then((r) => (r.ok ? r.json() : [])),
    ]);
    const emps = Array.isArray(empRes) ? (empRes as Employee[]) : [];
    const users = Array.isArray(credRes)
      ? (credRes as (MobileUser & { employeeId?: string })[])
      : [];
    setEmployees(emps);
    const next: Record<string, EmpCred> = {};
    for (const e of emps) {
      const u = users.find((x) => x.employeeId === e.id);
      const desired = defaultUsername(e.name);
      const usernameMismatch = !!u && u.username !== desired;
      next[e.id] = {
        username: u?.username ?? desired,
        password: u?.password ?? "",
        dirty: !u || usernameMismatch,
        saving: false,
        editing: false,
      };
    }
    setCreds(next);
  }

  useEffect(() => {
    void load();
  }, []);

  function setField(empId: string, field: "username" | "password", value: string) {
    setCreds((s) => ({
      ...s,
      [empId]: { ...s[empId], [field]: value, dirty: true, error: undefined },
    }));
  }

  async function save(empId: string) {
    const c = creds[empId];
    if (!c) return;
    if (!c.username.trim() || !c.password) {
      setCreds((s) => ({
        ...s,
        [empId]: { ...s[empId], error: "Username and password required" },
      }));
      return;
    }
    setCreds((s) => ({ ...s, [empId]: { ...s[empId], saving: true } }));
    try {
      const res = await fetch(
        `${API_BASE}mobile-users/by-employee/${empId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: c.username.trim(),
            password: c.password,
          }),
        },
      );
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "Failed to save");
      }
      setCreds((s) => ({
        ...s,
        [empId]: { ...s[empId], saving: false, dirty: false },
      }));
    } catch (err) {
      setCreds((s) => ({
        ...s,
        [empId]: {
          ...s[empId],
          saving: false,
          error: err instanceof Error ? err.message : "Failed",
        },
      }));
    }
  }

  async function clearCred(empId: string) {
    await fetch(`${API_BASE}mobile-users/by-employee/${empId}`, {
      method: "DELETE",
    });
    setCreds((s) => ({
      ...s,
      [empId]: {
        username: defaultUsername(
          employees.find((e) => e.id === empId)?.name ?? "",
        ),
        password: "",
        dirty: false,
        saving: false,
        editing: false,
      },
    }));
  }

  return (
    <div className="space-y-4">
      <div className="text-xs text-muted-foreground">
        Set a mobile login username and password for each employee. Leave blank
        for employees who don't need access.
      </div>
      <div className="border border-border rounded-md overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Employee</th>
              <th className="text-left px-3 py-2 font-medium">Designation</th>
              <th className="text-left px-3 py-2 font-medium">Username</th>
              <th className="text-left px-3 py-2 font-medium">Password</th>
              <th className="px-3 py-2 w-44"></th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-muted-foreground text-xs"
                >
                  No employees yet. Add employees in Masters → Employee Master.
                </td>
              </tr>
            ) : (
              employees.map((emp) => {
                const c = creds[emp.id] ?? {
                  username: "",
                  password: "",
                  dirty: false,
                  saving: false,
                };
                return (
                  <tr key={emp.id} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-medium">{emp.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {emp.designation || "—"}
                    </td>
                    <td className="px-2 py-1">
                      {c.editing ? (
                        <input
                          value={c.username}
                          onChange={(e) =>
                            setField(emp.id, "username", e.target.value)
                          }
                          autoComplete="off"
                          className="w-full h-8 px-2 rounded border border-border bg-background text-sm font-mono"
                        />
                      ) : (
                        <div className="h-8 px-2 flex items-center rounded border border-border bg-muted/40 text-sm font-mono">
                          {c.username || defaultUsername(emp.name) || "—"}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-2">
                        <input
                          type={showPw[emp.id] ? "text" : "password"}
                          value={c.password}
                          onChange={(e) =>
                            setField(emp.id, "password", e.target.value)
                          }
                          autoComplete="off"
                          className="flex-1 h-8 px-2 rounded border border-border bg-background text-sm font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowPw((s) => ({ ...s, [emp.id]: !s[emp.id] }))
                          }
                          className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                        >
                          {showPw[emp.id] ? "Hide" : "Show"}
                        </button>
                      </div>
                      {c.error && (
                        <div className="text-[11px] text-red-600 mt-1">
                          {c.error}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setCreds((s) => ({
                            ...s,
                            [emp.id]: { ...s[emp.id], editing: !s[emp.id].editing },
                          }))
                        }
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                      >
                        {c.editing ? "Lock" : "Edit"}
                      </button>
                      <button
                        type="button"
                        disabled={!c.dirty || c.saving}
                        onClick={() => void save(emp.id)}
                        className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background mr-1 disabled:opacity-40"
                      >
                        {c.saving ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void clearCred(emp.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Clear
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type DUnit = { id: string; name: string };
type DRoom = { id: string; name: string; units: DUnit[] };

type DesignerProject = {
  id: string;
  clientFirstName: string;
  clientLastName: string;
  type: string;
  bhk: string;
  location: string;
  phase: string;
  blockNo: string;
  flatNo: string;
  designer: string;
  principalDesigner: string;
};

function roomsKey(projectId: string) {
  return `xx.designerRooms.${projectId}`;
}

function loadRooms(projectId: string): DRoom[] {
  try {
    const raw = localStorage.getItem(roomsKey(projectId));
    if (!raw) return [];
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (r) =>
          r &&
          typeof r.id === "string" &&
          typeof r.name === "string" &&
          Array.isArray(r.units),
      )
      .map((r) => ({
        id: r.id,
        name: r.name,
        units: r.units
          .filter(
            (u: unknown) =>
              !!u &&
              typeof (u as DUnit).id === "string" &&
              typeof (u as DUnit).name === "string",
          )
          .map((u: DUnit) => ({ id: u.id, name: u.name })),
      }));
  } catch {
    return [];
  }
}

type DesignerSubTab = "pending" | "approved" | "summary";

function RoomsUnitsBuilder() {
  const [projects, setProjects] = useState<DesignerProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null,
  );
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [subTab, setSubTab] = useState<DesignerSubTab>("pending");
  const [noUploadCounts, setNoUploadCounts] = useState<
    Record<string, { total: number; noUpload: number }>
  >({});

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch(`${API_BASE}designer-projects-no-upload-counts`)
        .then((r) => (r.ok ? r.json() : { counts: {} }))
        .then((d) => {
          if (cancelled) return;
          setNoUploadCounts(d?.counts ?? {});
        })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}projects`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (cancelled) return;
        const list: DesignerProject[] = Array.isArray(rows)
          ? rows.map((r) => ({
              id: String(r?.id ?? ""),
              clientFirstName: String(r?.clientFirstName ?? ""),
              clientLastName: String(r?.clientLastName ?? ""),
              type: String(r?.type ?? ""),
              bhk: String(r?.bhk ?? ""),
              location: String(r?.location ?? ""),
              phase: String(r?.phase ?? ""),
              blockNo: String(r?.blockNo ?? ""),
              flatNo: String(r?.flatNo ?? ""),
              designer: String(r?.designer ?? ""),
              principalDesigner: String(r?.principalDesigner ?? ""),
            }))
          : [];
        setProjects(list.filter((p) => p.id));
        setLoadingProjects(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadingProjects(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (selectedProjectId) {
    const project = projects.find((p) => p.id === selectedProjectId);
    return (
      <RoomsUnitsForProject
        project={project ?? null}
        projectId={selectedProjectId}
        onBack={() => setSelectedProjectId(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">Projects</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Select a project to add rooms and units.
        </p>
      </div>

      {loadingProjects ? (
        <div className="text-xs text-muted-foreground">Loading projects…</div>
      ) : projects.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
          No projects yet. Create one in PM Module → New Project.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {projects.map((p) => {
            const fullName =
              `${p.clientFirstName} ${p.clientLastName}`.trim() ||
              "(unnamed client)";
            const meta = [p.type, p.bhk, p.location]
              .filter(Boolean)
              .join(" · ");
            const code = [p.location, p.phase, p.flatNo]
              .map((s) => (s ?? "").trim())
              .filter(Boolean)
              .join(" ");
            const c = noUploadCounts[p.id];
            const noUpload = c?.noUpload ?? 0;
            const total = c?.total ?? 0;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedProjectId(p.id)}
                  className="w-full rounded-md border border-border bg-card px-3 py-2.5 hover:bg-muted/40 text-left flex items-center justify-between gap-3"
                >
                  <span className="min-w-0 flex flex-col gap-0.5">
                    <span className="text-sm font-medium truncate">
                      {fullName}
                    </span>
                    <span className="flex items-center gap-2 flex-wrap">
                      {code && (
                        <span className="text-[11px] font-mono text-foreground">
                          {code}
                        </span>
                      )}
                      <span
                        title={`${noUpload} of ${total} units have no upload`}
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          total === 0
                            ? "bg-muted text-muted-foreground"
                            : noUpload > 0
                              ? "bg-red-100 text-red-700"
                              : "bg-green-100 text-green-700"
                        }`}
                      >
                        {total === 0
                          ? "no units"
                          : noUpload > 0
                            ? `${noUpload} no upload`
                            : "all uploaded"}
                      </span>
                    </span>
                    {meta && (
                      <span className="text-[11px] text-muted-foreground truncate">
                        {meta}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    Open ▸
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="pt-4 border-t border-border">
        <div className="flex items-center gap-1 border-b border-border">
          {(
            [
              { key: "pending", label: "Pending" },
              { key: "approved", label: "Approved" },
              { key: "summary", label: "Summary" },
            ] as { key: DesignerSubTab; label: string }[]
          ).map((t) => {
            const active = subTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-2 text-xs -mb-px border-b-2 ${
                  active
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="py-6 text-xs text-muted-foreground">
          {subTab === "pending" && <div>No pending items.</div>}
          {subTab === "approved" && <div>No approved items.</div>}
          {subTab === "summary" && <div>No summary available.</div>}
        </div>
      </div>
    </div>
  );
}

function RoomsUnitsForProject({
  project,
  projectId,
  onBack,
}: {
  project: DesignerProject | null;
  projectId: string;
  onBack: () => void;
}) {
  const [rooms, setRooms] = useState<DRoom[]>(() => loadRooms(projectId));
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load from server on mount / project change
  useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    fetch(`${API_BASE}designer-rooms/${encodeURIComponent(projectId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.rooms)) {
          const sanitized: DRoom[] = data.rooms
            .filter(
              (r: unknown) =>
                !!r &&
                typeof (r as DRoom).id === "string" &&
                typeof (r as DRoom).name === "string",
            )
            .map((r: DRoom) => ({
              id: r.id,
              name: r.name,
              units: Array.isArray(r.units)
                ? r.units
                    .filter(
                      (u: unknown) =>
                        !!u &&
                        typeof (u as DUnit).id === "string" &&
                        typeof (u as DUnit).name === "string",
                    )
                    .map((u: DUnit) => ({ id: u.id, name: u.name }))
                : [],
            }));
          setRooms(sanitized);
          try {
            localStorage.setItem(
              roomsKey(projectId),
              JSON.stringify(sanitized),
            );
          } catch {}
        }
        setHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Persist locally + debounced server save
  useEffect(() => {
    try {
      localStorage.setItem(roomsKey(projectId), JSON.stringify(rooms));
    } catch {}
    if (!hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaving("saving");
    saveTimer.current = setTimeout(() => {
      fetch(`${API_BASE}designer-rooms/${encodeURIComponent(projectId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rooms }),
      })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          setSaving("saved");
          setTimeout(() => setSaving("idle"), 1200);
        })
        .catch(() => setSaving("error"));
    }, 500);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [rooms, projectId, hydrated]);

  const clientName = project
    ? `${project.clientFirstName} ${project.clientLastName}`.trim() ||
      "(unnamed client)"
    : "Project";
  const meta = project
    ? [project.type, project.bhk, project.location].filter(Boolean).join(" · ")
    : "";

  function addRoom() {
    const id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setRooms((r) => [
      ...r,
      { id, name: `Room ${r.length + 1}`, units: [] },
    ]);
  }
  function removeRoom(id: string) {
    setRooms((r) => r.filter((x) => x.id !== id));
  }
  function renameRoom(id: string, name: string) {
    setRooms((r) => r.map((x) => (x.id === id ? { ...x, name } : x)));
  }
  function addUnit(roomId: string) {
    setRooms((r) =>
      r.map((x) =>
        x.id === roomId
          ? {
              ...x,
              units: [
                ...x.units,
                {
                  id: `unit_${Date.now()}_${Math.random()
                    .toString(36)
                    .slice(2, 7)}`,
                  name: `Unit ${x.units.length + 1}`,
                },
              ],
            }
          : x,
      ),
    );
  }
  function removeUnit(roomId: string, unitId: string) {
    setRooms((r) =>
      r.map((x) =>
        x.id === roomId
          ? { ...x, units: x.units.filter((u) => u.id !== unitId) }
          : x,
      ),
    );
  }
  function renameUnit(roomId: string, unitId: string, name: string) {
    setRooms((r) =>
      r.map((x) =>
        x.id === roomId
          ? {
              ...x,
              units: x.units.map((u) =>
                u.id === unitId ? { ...u, name } : u,
              ),
            }
          : x,
      ),
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="text-[11px] text-muted-foreground hover:text-foreground"
      >
        ◂ Back to projects
      </button>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold truncate">{clientName}</h2>
          {meta && (
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {meta}
            </p>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Add as many rooms as needed. Inside each room, add as many units as
            required.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-muted-foreground min-w-[60px] text-right">
            {!hydrated
              ? "Loading…"
              : saving === "saving"
                ? "Saving…"
                : saving === "saved"
                  ? "Saved"
                  : saving === "error"
                    ? "Save failed"
                    : ""}
          </span>
          <button
            type="button"
            onClick={addRoom}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background"
          >
            + Add Room
          </button>
        </div>
      </div>

      {rooms.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
          No rooms yet. Click <span className="font-medium">+ Add Room</span> to
          start.
        </div>
      ) : (
        <div className="space-y-3">
          {rooms.map((room, i) => (
            <div
              key={room.id}
              className="rounded-md border border-border bg-card p-4"
            >
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground w-12">
                  Room {i + 1}
                </span>
                <input
                  value={room.name}
                  onChange={(e) => renameRoom(room.id, e.target.value)}
                  className="flex-1 h-8 px-2 rounded border border-border bg-background text-sm"
                />
                <button
                  type="button"
                  onClick={() => addUnit(room.id)}
                  className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                >
                  + Unit
                </button>
                <button
                  type="button"
                  onClick={() => removeRoom(room.id)}
                  className="text-[11px] px-2 py-1 rounded border border-red-500 text-red-600 hover:bg-red-50"
                >
                  Delete Room
                </button>
              </div>

              {room.units.length === 0 ? (
                <div className="mt-3 ml-14 text-[11px] text-muted-foreground">
                  No units. Click + Unit.
                </div>
              ) : (
                <div className="mt-3 ml-14 space-y-2">
                  {room.units.map((u, j) => (
                    <div key={u.id} className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground w-12">
                        Unit {j + 1}
                      </span>
                      <input
                        value={u.name}
                        onChange={(e) =>
                          renameUnit(room.id, u.id, e.target.value)
                        }
                        className="flex-1 h-7 px-2 rounded border border-border bg-background text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => removeUnit(room.id, u.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

type DSubmission = {
  id: string;
  projectId: string;
  roomId: string;
  unitId: string;
  fileName: string | null;
  fileType: string | null;
  status: "none" | "pending" | "approved" | "resubmit" | string;
  resubmitCount: number;
  uploadedAt: string | null;
  uploadedById: string | null;
  uploadedByName: string | null;
  decisionAt: string | null;
  decisionById: string | null;
  decisionByName: string | null;
  decisionNote: string | null;
  reviewFileName: string | null;
  reviewFileType: string | null;
  reviewRemarks: string | null;
  clientApprovalStatus: string | null;
  clientApprovalAt: string | null;
  clientApprovalById: string | null;
  clientApprovalByName: string | null;
  updatedAt: string;
};

function DesignerProjectUnitsTable({
  project,
  projectId,
  sessionUser,
  onBack,
  onManageRooms,
  onCountsChanged,
}: {
  project: DesignerProject | null;
  projectId: string;
  sessionUser: SessionUser | null;
  onBack: () => void;
  onManageRooms: () => void;
  onCountsChanged?: () => void;
}) {
  const [rooms, setRooms] = useState<DRoom[]>(() => loadRooms(projectId));
  const [hydrated, setHydrated] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [addingRoom, setAddingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [addUnitForRoom, setAddUnitForRoom] = useState<string | null>(null);
  const [newUnitName, setNewUnitName] = useState("");
  const [submissions, setSubmissions] = useState<Record<string, DSubmission>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [clientApprovalBusy, setClientApprovalBusy] = useState(false);
  const [historyFor, setHistoryFor] = useState<{
    roomId: string;
    roomName: string;
    unitId: string;
    unitName: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadKey = useRef<{ roomId: string; unitId: string } | null>(
    null,
  );

  async function loadSubmissions() {
    try {
      const r = await fetch(
        `${API_BASE}designer-submissions/${encodeURIComponent(projectId)}`,
      );
      if (!r.ok) return;
      const j = (await r.json()) as { submissions: DSubmission[] };
      const map: Record<string, DSubmission> = {};
      for (const s of j.submissions || []) {
        map[`${s.roomId}__${s.unitId}`] = s;
      }
      setSubmissions(map);
    } catch {}
  }

  useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    fetch(`${API_BASE}designer-rooms/${encodeURIComponent(projectId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.rooms)) {
          setRooms(data.rooms as DRoom[]);
        }
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) setHydrated(true);
      });
    void loadSubmissions();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  function fileUrl(roomId: string, unitId: string, download = false) {
    // Serve the auto-stamped PDF (title block + GFE logo + QR if client approved).
    // Falls back to original automatically inside the endpoint.
    const base = `${API_BASE}designer-submissions/${encodeURIComponent(
      projectId,
    )}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/stamped`;
    return download ? `${base}?download=1` : base;
  }

  function reviewFileUrl(roomId: string, unitId: string, download = false) {
    const base = `${API_BASE}designer-submissions/${encodeURIComponent(
      projectId,
    )}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/review-file`;
    return download ? `${base}?download=1` : base;
  }

  function triggerUpload(roomId: string, unitId: string) {
    pendingUploadKey.current = { roomId, unitId };
    fileInputRef.current?.click();
  }

  async function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const target = pendingUploadKey.current;
    e.target.value = "";
    if (!file || !target) return;
    const key = `${target.roomId}__${target.unitId}`;
    setBusyKey(key);
    try {
      const dataUrl: string = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = () => reject(fr.error);
        fr.onload = () => resolve(String(fr.result || ""));
        fr.readAsDataURL(file);
      });
      const base64 = dataUrl.split(",")[1] || "";
      const r = await fetch(
        `${API_BASE}designer-submissions/${encodeURIComponent(
          projectId,
        )}/${encodeURIComponent(target.roomId)}/${encodeURIComponent(
          target.unitId,
        )}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type || "application/octet-stream",
            fileData: base64,
            uploadedById: sessionUser?.id ?? null,
            uploadedByName: sessionUser?.name ?? null,
          }),
        },
      );
      if (!r.ok) throw new Error(String(r.status));
      await loadSubmissions();
      onCountsChanged?.();
    } catch {
      // ignore
    } finally {
      setBusyKey(null);
      pendingUploadKey.current = null;
    }
  }

  async function decide(
    roomId: string,
    unitId: string,
    action: "approve" | "resubmit",
    extras?: {
      remarks?: string;
      reviewFile?: {
        name: string;
        type: string;
        dataBase64: string;
      } | null;
    },
  ) {
    const key = `${roomId}__${unitId}`;
    setBusyKey(key);
    try {
      const r = await fetch(
        `${API_BASE}designer-submissions/${encodeURIComponent(
          projectId,
        )}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/decision`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            decisionById: sessionUser?.id ?? null,
            decisionByName: sessionUser?.name ?? null,
            note: extras?.remarks ?? null,
            reviewRemarks: extras?.remarks ?? null,
            reviewFileName: extras?.reviewFile?.name ?? null,
            reviewFileType: extras?.reviewFile?.type ?? null,
            reviewFileData: extras?.reviewFile?.dataBase64 ?? null,
          }),
        },
      );
      if (!r.ok) throw new Error(String(r.status));
      await loadSubmissions();
      onCountsChanged?.();
    } catch {
      // ignore
    } finally {
      setBusyKey(null);
    }
  }

  async function persist(next: DRoom[]) {
    setRooms(next);
    try {
      localStorage.setItem(roomsKey(projectId), JSON.stringify(next));
    } catch {}
    setSaving("saving");
    try {
      const r = await fetch(
        `${API_BASE}designer-rooms/${encodeURIComponent(projectId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rooms: next }),
        },
      );
      if (!r.ok) throw new Error(String(r.status));
      setSaving("saved");
      setTimeout(() => setSaving("idle"), 1200);
    } catch {
      setSaving("error");
    }
  }

  async function addRoom() {
    const name = newRoomName.trim();
    if (!name) return;
    const id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await persist([...rooms, { id, name, units: [] }]);
    setNewRoomName("");
    setAddingRoom(false);
  }

  async function addUnit(roomId: string) {
    const name = newUnitName.trim();
    if (!name) return;
    const next = rooms.map((r) =>
      r.id === roomId
        ? {
            ...r,
            units: [
              ...r.units,
              {
                id: `unit_${Date.now()}_${Math.random()
                  .toString(36)
                  .slice(2, 7)}`,
                name,
              },
            ],
          }
        : r,
    );
    await persist(next);
    setNewUnitName("");
    setAddUnitForRoom(null);
  }

  const clientName = project
    ? `${project.clientFirstName} ${project.clientLastName}`.trim() ||
      "(unnamed client)"
    : "Project";
  const meta = project
    ? [project.type, project.bhk, project.location].filter(Boolean).join(" · ")
    : "";

  const rows: { key: string; room: string; unit: string }[] = [];
  for (const r of rooms) {
    if (!r.units || r.units.length === 0) continue;
    for (const u of r.units) {
      rows.push({
        key: `${r.id}__${u.id}`,
        room: r.name,
        unit: u.name,
      });
    }
  }

  const allChecked =
    rows.length > 0 && rows.every((row) => selected[row.key]);

  function toggleAll() {
    if (allChecked) {
      setSelected({});
    } else {
      const next: Record<string, boolean> = {};
      for (const r of rows) next[r.key] = true;
      setSelected(next);
    }
  }

  const isDesignerRole = sessionUser?.role === "designer";
  const isPrincipalRole = sessionUser?.role === "principalDesigner";
  const otherStatusColumns: {
    key: string;
    label: string;
    tone: "red" | "blue";
  }[] = isPrincipalRole
    ? [{ key: "client", label: "Client Approval Status", tone: "blue" }]
    : [];
  const totalStatusCols = 2 + otherStatusColumns.length;

  const selectedKeys = rows.filter((r) => selected[r.key]).map((r) => r.key);
  const selectedSubs = selectedKeys
    .map((k) => submissions[k])
    .filter((s): s is DSubmission => !!s);
  const selectedApprovedSubs = selectedSubs.filter(
    (s) => s.status === "approved",
  );
  const selectedAlreadyClientApproved = selectedApprovedSubs.filter(
    (s) => s.clientApprovalStatus === "approved",
  );

  async function bulkClientApproval(action: "approve" | "clear") {
    if (selectedKeys.length === 0) return;
    const units = selectedKeys
      .map((k) => {
        const [roomId, unitId] = k.split("__");
        return { roomId, unitId };
      })
      .filter((u) => u.roomId && u.unitId);
    if (units.length === 0) return;
    if (action === "approve" && selectedApprovedSubs.length === 0) {
      alert(
        "Only drawings with Principal Designer 'Approved' status can be sent for client approval.",
      );
      return;
    }
    setClientApprovalBusy(true);
    try {
      const r = await fetch(
        `${API_BASE}designer-submissions/${encodeURIComponent(projectId)}/client-approval`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            units,
            byId: sessionUser?.id ?? null,
            byName: sessionUser?.name ?? null,
          }),
        },
      );
      if (!r.ok) {
        alert("Failed to update client approval");
        return;
      }
      await loadSubmissions();
      setSelected({});
    } catch {
      alert("Failed to update client approval");
    } finally {
      setClientApprovalBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.dwg,.dxf,.png,.jpg,.jpeg,.gif,.webp,image/*,application/pdf"
        className="hidden"
        onChange={(e) => void onFileChosen(e)}
      />
      <button
        type="button"
        onClick={onBack}
        className="text-[11px] text-muted-foreground hover:text-foreground"
      >
        ◂ Back to projects
      </button>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold truncate">{clientName}</h2>
          {meta && (
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {meta}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-muted-foreground min-w-[60px] text-right">
            {saving === "saving"
              ? "Saving…"
              : saving === "saved"
                ? "Saved"
                : saving === "error"
                  ? "Save failed"
                  : ""}
          </span>
          <button
            type="button"
            onClick={onManageRooms}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
          >
            Manage
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingRoom(true);
              setAddUnitForRoom(null);
            }}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background"
          >
            + Add Room
          </button>
        </div>
      </div>

      {isPrincipalRole && selectedKeys.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-blue-300 bg-blue-50 dark:bg-blue-950/30 px-3 py-2">
          <div className="text-[11px] text-blue-900 dark:text-blue-200">
            <span className="font-semibold">{selectedKeys.length}</span> selected
            {" · "}
            <span className="font-medium">
              {selectedApprovedSubs.length}
            </span>{" "}
            eligible (Principal-Approved)
            {selectedAlreadyClientApproved.length > 0 && (
              <>
                {" · "}
                <span className="font-medium">
                  {selectedAlreadyClientApproved.length}
                </span>{" "}
                already client-approved
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={
                clientApprovalBusy || selectedApprovedSubs.length === 0
              }
              onClick={() => void bulkClientApproval("approve")}
              className="text-xs px-3 py-1.5 rounded-md border border-blue-600 bg-blue-600 text-white disabled:opacity-50"
            >
              {clientApprovalBusy
                ? "Saving…"
                : `Mark Client Approved (${selectedApprovedSubs.length})`}
            </button>
            {selectedAlreadyClientApproved.length > 0 && (
              <button
                type="button"
                disabled={clientApprovalBusy}
                onClick={() => void bulkClientApproval("clear")}
                className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted disabled:opacity-50"
              >
                Clear Client Approval
              </button>
            )}
          </div>
        </div>
      )}

      {addingRoom && (
        <div className="flex items-center gap-2 rounded-md border border-border bg-card p-3">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
            New Room
          </span>
          <input
            autoFocus
            value={newRoomName}
            onChange={(e) => setNewRoomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addRoom();
              if (e.key === "Escape") {
                setAddingRoom(false);
                setNewRoomName("");
              }
            }}
            placeholder="e.g. Master Bedroom"
            className="flex-1 h-8 px-2 rounded border border-border bg-background text-sm"
          />
          <button
            type="button"
            onClick={() => void addRoom()}
            className="text-xs px-3 py-1.5 rounded-md border border-foreground bg-foreground text-background"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingRoom(false);
              setNewRoomName("");
            }}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
          >
            Cancel
          </button>
        </div>
      )}

      {!hydrated ? (
        <div className="text-xs text-muted-foreground py-6">Loading…</div>
      ) : rooms.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
          No rooms yet. Click <span className="font-medium">+ Add Room</span> to start.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-muted/40 text-left">
                <th className="px-3 py-2 w-10">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5"
                  />
                </th>
                <th className="px-3 py-2 font-medium">Room</th>
                <th className="px-3 py-2 font-medium">Unit</th>
                <th className="px-3 py-2 font-medium text-center">
                  Resubmit Count
                </th>
                <th className="px-3 py-2 font-medium text-center">
                  Redesign Count
                </th>
                <th className="px-3 py-2 font-medium text-center whitespace-nowrap">
                  Designer Status
                </th>
                <th className="px-3 py-2 font-medium text-center whitespace-nowrap">
                  Principal Designer Status
                </th>
                {otherStatusColumns.map((c) => (
                  <th
                    key={c.key}
                    className="px-3 py-2 font-medium text-center whitespace-nowrap"
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => {
                const totalCols = 5 + totalStatusCols;
                return (
                  <Fragment key={room.id}>
                    {room.units.map((u) => {
                      const key = `${room.id}__${u.id}`;
                      const sub = submissions[key];
                      const busy = busyKey === key;
                      return (
                        <tr
                          key={key}
                          className="border-t border-border hover:bg-muted/20"
                        >
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={!!selected[key]}
                              onChange={(e) =>
                                setSelected((s) => ({
                                  ...s,
                                  [key]: e.target.checked,
                                }))
                              }
                              className="h-3.5 w-3.5"
                            />
                          </td>
                          <td className="px-3 py-2 uppercase tracking-wide text-[11px] font-medium whitespace-nowrap">
                            {room.name}
                          </td>
                          <td className="px-3 py-2 uppercase tracking-wide text-[11px] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryFor({
                                  roomId: room.id,
                                  roomName: room.name,
                                  unitId: u.id,
                                  unitName: u.name,
                                })
                              }
                              className="text-blue-700 hover:underline focus:outline-none"
                              title="View history"
                            >
                              {u.name}
                            </button>
                          </td>
                          <td className="px-3 py-2 text-center">
                            {sub?.resubmitCount ?? 0}
                          </td>
                          <td className="px-3 py-2 text-center">0</td>
                          <td className="px-3 py-2">
                            <DesignerStatusCell
                              sub={sub}
                              busy={busy}
                              canUpload={isDesignerRole}
                              onUpload={() => triggerUpload(room.id, u.id)}
                              viewUrl={
                                sub?.fileName
                                  ? fileUrl(room.id, u.id, false)
                                  : null
                              }
                              downloadUrl={
                                sub?.fileName
                                  ? fileUrl(room.id, u.id, true)
                                  : null
                              }
                              reviewViewUrl={
                                sub?.reviewFileName
                                  ? reviewFileUrl(room.id, u.id, false)
                                  : null
                              }
                              reviewDownloadUrl={
                                sub?.reviewFileName
                                  ? reviewFileUrl(room.id, u.id, true)
                                  : null
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <PrincipalStatusCell
                              sub={sub}
                              busy={busy}
                              canDecide={isPrincipalRole}
                              onApprove={(extras) =>
                                void decide(room.id, u.id, "approve", extras)
                              }
                              onResubmit={(extras) =>
                                void decide(room.id, u.id, "resubmit", extras)
                              }
                              viewUrl={
                                sub?.fileName
                                  ? fileUrl(room.id, u.id, false)
                                  : null
                              }
                              downloadUrl={
                                sub?.fileName
                                  ? fileUrl(room.id, u.id, true)
                                  : null
                              }
                              reviewViewUrl={
                                sub?.reviewFileName
                                  ? reviewFileUrl(room.id, u.id, false)
                                  : null
                              }
                              reviewDownloadUrl={
                                sub?.reviewFileName
                                  ? reviewFileUrl(room.id, u.id, true)
                                  : null
                              }
                            />
                          </td>
                          {otherStatusColumns.map((c) => (
                            <td key={c.key} className="px-3 py-2">
                              {c.key === "client" ? (
                                <ClientApprovalCell sub={sub} />
                              ) : (
                                <StatusPill tone={c.tone} />
                              )}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                    <tr className="border-t border-border bg-muted/10">
                      <td colSpan={totalCols + 1} className="px-3 py-1.5">
                        {addUnitForRoom === room.id ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              {room.name} · New Unit
                            </span>
                            <input
                              autoFocus
                              value={newUnitName}
                              onChange={(e) => setNewUnitName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void addUnit(room.id);
                                if (e.key === "Escape") {
                                  setAddUnitForRoom(null);
                                  setNewUnitName("");
                                }
                              }}
                              placeholder="e.g. Wardrobe"
                              className="flex-1 h-7 px-2 rounded border border-border bg-background text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void addUnit(room.id)}
                              className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddUnitForRoom(null);
                                setNewUnitName("");
                              }}
                              className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAddUnitForRoom(room.id);
                              setNewUnitName("");
                              setAddingRoom(false);
                            }}
                            className="text-[11px] text-muted-foreground hover:text-foreground"
                          >
                            + Add Unit to {room.name}
                          </button>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {historyFor && (
        <UnitHistoryModal
          projectId={projectId}
          roomId={historyFor.roomId}
          roomName={historyFor.roomName}
          unitId={historyFor.unitId}
          unitName={historyFor.unitName}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </div>
  );
}

type UnitEvent = {
  id: string;
  eventType: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  fileName: string | null;
  fileType: string | null;
  createdAt: string;
};

function UnitHistoryModal({
  projectId,
  roomId,
  roomName,
  unitId,
  unitName,
  onClose,
}: {
  projectId: string;
  roomId: string;
  roomName: string;
  unitId: string;
  unitName: string;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<UnitEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `${API_BASE}designer-submissions/${encodeURIComponent(projectId)}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/events`,
    )
      .then((r) => r.json() as Promise<{ events: UnitEvent[] }>)
      .then((j) => {
        if (cancelled) return;
        setEvents(Array.isArray(j.events) ? j.events : []);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load history");
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, roomId, unitId]);

  function eventMeta(t: string): {
    label: string;
    color: string;
    dot: string;
  } {
    switch (t) {
      case "upload":
        return {
          label: "Drawing Uploaded",
          color: "text-blue-800 bg-blue-50 border-blue-200",
          dot: "bg-blue-500",
        };
      case "approved":
        return {
          label: "Approved by Principal Designer",
          color: "text-green-800 bg-green-50 border-green-200",
          dot: "bg-green-500",
        };
      case "resubmit_requested":
        return {
          label: "Resubmit Requested",
          color: "text-red-800 bg-red-50 border-red-200",
          dot: "bg-red-500",
        };
      case "client_approved":
        return {
          label: "Client Approved",
          color: "text-emerald-800 bg-emerald-50 border-emerald-200",
          dot: "bg-emerald-500",
        };
      case "client_approval_cleared":
        return {
          label: "Client Approval Cleared",
          color: "text-slate-700 bg-slate-50 border-slate-200",
          dot: "bg-slate-500",
        };
      default:
        return {
          label: t,
          color: "text-slate-700 bg-slate-50 border-slate-200",
          dot: "bg-slate-400",
        };
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden bg-background border border-border rounded-lg shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Audit Trail
            </div>
            <h3 className="text-base font-semibold truncate">
              {roomName} · {unitName}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`${API_BASE}designer-submissions/${encodeURIComponent(
                projectId,
              )}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/stamped`}
              target="_blank"
              rel="noreferrer"
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
              title="Generate stamped PDF (title block + logo + QR if client-approved)"
            >
              View Stamped
            </a>
            <a
              href={`${API_BASE}designer-submissions/${encodeURIComponent(
                projectId,
              )}/${encodeURIComponent(roomId)}/${encodeURIComponent(unitId)}/stamped?download=1`}
              className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
            >
              Download Stamped
            </a>
            <button
              type="button"
              onClick={onClose}
              className="text-sm text-muted-foreground hover:text-foreground px-2"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4">
          {error ? (
            <div className="text-sm text-red-600">{error}</div>
          ) : events === null ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : events.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No history yet for this unit. Once a drawing is uploaded or
              reviewed, the activity will appear here.
            </div>
          ) : (
            <ol className="relative border-l border-border ml-2 space-y-4">
              {events.map((ev) => {
                const meta = eventMeta(ev.eventType);
                const when = new Date(ev.createdAt);
                return (
                  <li key={ev.id} className="ml-4">
                    <span
                      className={`absolute -left-[7px] mt-1.5 inline-block h-3 w-3 rounded-full ${meta.dot} ring-2 ring-background`}
                    />
                    <div
                      className={`rounded-md border px-3 py-2 ${meta.color}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">
                          {meta.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {when.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] mt-1 text-foreground/80">
                        {ev.actorName ? (
                          <span>
                            By{" "}
                            <span className="font-medium">
                              {ev.actorName}
                            </span>
                            {ev.actorRole ? (
                              <span className="text-muted-foreground">
                                {" "}
                                ·{" "}
                                {ev.actorRole === "principalDesigner"
                                  ? "Principal Designer"
                                  : ev.actorRole === "designer"
                                    ? "Designer"
                                    : ev.actorRole}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            System
                          </span>
                        )}
                      </div>
                      {ev.note && (
                        <div className="mt-1 text-[11px] whitespace-pre-wrap">
                          <span className="text-muted-foreground">Remarks: </span>
                          {ev.note}
                        </div>
                      )}
                      {ev.fileName && (
                        <div className="mt-1 text-[11px] text-muted-foreground">
                          File: {ev.fileName}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="px-5 py-3 border-t border-border flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function statusBadge(status: string | undefined): {
  label: string;
  bg: string;
  fg: string;
} {
  switch (status) {
    case "approved":
      return {
        label: "Approved",
        bg: "bg-green-50",
        fg: "text-green-700",
      };
    case "pending":
      return {
        label: "Pending Review",
        bg: "bg-amber-50",
        fg: "text-amber-700",
      };
    case "resubmit":
      return {
        label: "Resubmit",
        bg: "bg-red-50",
        fg: "text-red-700",
      };
    default:
      return {
        label: "No Upload",
        bg: "bg-muted",
        fg: "text-muted-foreground",
      };
  }
}

function FileLinks({
  viewUrl,
  downloadUrl,
  fg,
}: {
  viewUrl: string | null;
  downloadUrl: string | null;
  fg: string;
}) {
  return (
    <div className={`flex items-center gap-1 ${fg}`}>
      {viewUrl && (
        <a
          href={viewUrl}
          target="_blank"
          rel="noreferrer"
          title="View"
          className="hover:opacity-70"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </a>
      )}
      {downloadUrl && (
        <a
          href={downloadUrl}
          title="Download"
          className="hover:opacity-70"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </a>
      )}
    </div>
  );
}

function DesignerStatusCell({
  sub,
  busy,
  canUpload,
  onUpload,
  viewUrl,
  downloadUrl,
  reviewViewUrl,
  reviewDownloadUrl,
}: {
  sub: DSubmission | undefined;
  busy: boolean;
  canUpload: boolean;
  onUpload: () => void;
  viewUrl: string | null;
  downloadUrl: string | null;
  reviewViewUrl: string | null;
  reviewDownloadUrl: string | null;
}) {
  const status = sub?.status;
  const badge = statusBadge(status);
  const buttonLabel =
    status === "approved"
      ? "Replace"
      : status === "pending"
        ? "Replace"
        : status === "resubmit"
          ? "Re-upload"
          : "Upload";

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full ${badge.bg} ${badge.fg}`}
      >
        <span className="text-[10px] font-semibold whitespace-nowrap">
          {badge.label}
        </span>
        <FileLinks viewUrl={viewUrl} downloadUrl={downloadUrl} fg={badge.fg} />
      </div>
      {canUpload && (
        <button
          type="button"
          onClick={onUpload}
          disabled={busy}
          className="text-[10px] px-2 py-0.5 rounded border border-border hover:bg-muted disabled:opacity-50"
        >
          {busy ? "…" : buttonLabel}
        </button>
      )}
      {sub?.fileName && (
        <span
          className="text-[9px] text-muted-foreground max-w-[140px] truncate"
          title={sub.fileName}
        >
          {sub.fileName}
        </span>
      )}
      {(sub?.reviewFileName || sub?.reviewRemarks) && (
        <div className="mt-1 w-full max-w-[180px] rounded border border-amber-300 bg-amber-50 px-2 py-1 text-left">
          <div className="text-[9px] font-semibold text-amber-800 uppercase tracking-wide">
            Principal Review
          </div>
          {sub?.reviewRemarks && (
            <div
              className="text-[10px] text-amber-900 whitespace-pre-wrap break-words"
              title={sub.reviewRemarks}
            >
              {sub.reviewRemarks}
            </div>
          )}
          {sub?.reviewFileName && reviewViewUrl && (
            <div className="flex items-center gap-1 mt-0.5">
              <a
                href={reviewViewUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[9px] text-amber-900 underline truncate"
                title={sub.reviewFileName}
              >
                {sub.reviewFileName}
              </a>
              {reviewDownloadUrl && (
                <a
                  href={reviewDownloadUrl}
                  className="text-[9px] text-amber-900"
                  title="Download"
                >
                  ↓
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PrincipalStatusCell({
  sub,
  busy,
  canDecide,
  onApprove,
  onResubmit,
  viewUrl,
  downloadUrl,
  reviewViewUrl,
  reviewDownloadUrl,
}: {
  sub: DSubmission | undefined;
  busy: boolean;
  canDecide: boolean;
  onApprove: (extras: {
    remarks: string;
    reviewFile: { name: string; type: string; dataBase64: string } | null;
  }) => void;
  onResubmit: (extras: {
    remarks: string;
    reviewFile: { name: string; type: string; dataBase64: string } | null;
  }) => void;
  viewUrl: string | null;
  downloadUrl: string | null;
  reviewViewUrl: string | null;
  reviewDownloadUrl: string | null;
}) {
  const status = sub?.status;
  const badge =
    status === "approved"
      ? statusBadge("approved")
      : status === "pending"
        ? { label: "Awaiting", bg: "bg-blue-50", fg: "text-blue-700" }
        : status === "resubmit"
          ? statusBadge("resubmit")
          : { label: "—", bg: "bg-muted", fg: "text-muted-foreground" };

  const [showForm, setShowForm] = useState<"approve" | "resubmit" | null>(null);
  const [remarks, setRemarks] = useState("");
  const [reviewFile, setReviewFile] = useState<{
    name: string;
    type: string;
    dataBase64: string;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  function reset() {
    setShowForm(null);
    setRemarks("");
    setReviewFile(null);
    setFileError(null);
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setFileError("File too large (max 10MB)");
      return;
    }
    const buf = await f.arrayBuffer();
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++)
      bin += String.fromCharCode(bytes[i]);
    setReviewFile({
      name: f.name,
      type: f.type || "application/octet-stream",
      dataBase64: btoa(bin),
    });
    setFileError(null);
  }

  function submit() {
    const extras = { remarks: remarks.trim(), reviewFile };
    if (showForm === "approve") onApprove(extras);
    else if (showForm === "resubmit") onResubmit(extras);
    reset();
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full ${badge.bg} ${badge.fg}`}
      >
        <span className="text-[10px] font-semibold whitespace-nowrap">
          {badge.label}
        </span>
        <FileLinks viewUrl={viewUrl} downloadUrl={downloadUrl} fg={badge.fg} />
      </div>
      {canDecide && status === "pending" && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowForm("approve")}
            disabled={busy}
            className="text-[10px] px-2 py-0.5 rounded border border-green-600 text-green-700 hover:bg-green-50 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={() => setShowForm("resubmit")}
            disabled={busy}
            className="text-[10px] px-2 py-0.5 rounded border border-red-600 text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Resubmit
          </button>
        </div>
      )}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) reset();
          }}
        >
          <div className="w-full max-w-2xl bg-background rounded-lg border border-border shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-bold uppercase tracking-wide px-2 py-0.5 rounded ${
                    showForm === "approve"
                      ? "bg-green-100 text-green-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {showForm === "approve" ? "Approve" : "Resubmit"}
                </span>
                <h2 className="text-sm font-semibold">
                  Add review remarks &amp; reference file
                </h2>
              </div>
              <button
                type="button"
                onClick={reset}
                disabled={busy}
                className="text-muted-foreground hover:text-foreground text-lg leading-none disabled:opacity-50"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">
                  Remarks {showForm === "resubmit" ? "" : "(optional)"}
                </label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={
                    showForm === "approve"
                      ? "Any notes for the designer (optional)…"
                      : "Explain what needs to change so the designer can revise…"
                  }
                  rows={6}
                  autoFocus
                  className="text-sm border border-border rounded-md px-3 py-2 resize-y min-h-[120px] focus:outline-none focus:ring-2 focus:ring-foreground/20"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">
                  Reference file (optional) — PDF, image, or CAD
                </label>
                <label className="cursor-pointer border-2 border-dashed border-border rounded-md px-4 py-6 text-center hover:bg-muted/50 transition-colors">
                  {reviewFile ? (
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-2xl">📎</span>
                      <span
                        className="text-sm font-medium truncate max-w-full"
                        title={reviewFile.name}
                      >
                        {reviewFile.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Click to choose a different file
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-2xl">⬆</span>
                      <span className="text-sm text-muted-foreground">
                        Click to attach a file
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        PDF, JPG/PNG, DWG/DXF/DWF, STEP/IGES, SKP, OBJ/STL · max 10MB
                      </span>
                    </div>
                  )}
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,image/*,.dwg,.dxf,.dwf,.step,.stp,.iges,.igs,.skp,.3ds,.obj,.stl"
                    onChange={onPickFile}
                  />
                </label>
                {reviewFile && (
                  <button
                    type="button"
                    onClick={() => setReviewFile(null)}
                    className="self-start text-[11px] text-muted-foreground hover:text-foreground underline"
                  >
                    Remove file
                  </button>
                )}
                {fileError && (
                  <div className="text-xs text-red-600">{fileError}</div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border">
              <button
                type="button"
                onClick={reset}
                disabled={busy}
                className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={busy}
                className={`text-sm px-4 py-2 rounded-md text-white font-medium disabled:opacity-50 ${
                  showForm === "approve"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {busy
                  ? "Saving…"
                  : showForm === "approve"
                    ? "Confirm Approve"
                    : "Confirm Resubmit"}
              </button>
            </div>
          </div>
        </div>
      )}
      {(sub?.reviewFileName || sub?.reviewRemarks) && (
        <div className="mt-1 w-full max-w-[200px] rounded border border-amber-300 bg-amber-50 px-2 py-1 text-left">
          <div className="text-[9px] font-semibold text-amber-800 uppercase tracking-wide">
            My Review
          </div>
          {sub?.reviewRemarks && (
            <div className="text-[10px] text-amber-900 whitespace-pre-wrap break-words">
              {sub.reviewRemarks}
            </div>
          )}
          {sub?.reviewFileName && reviewViewUrl && (
            <div className="flex items-center gap-1 mt-0.5">
              <a
                href={reviewViewUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[9px] text-amber-900 underline truncate"
                title={sub.reviewFileName}
              >
                {sub.reviewFileName}
              </a>
              {reviewDownloadUrl && (
                <a
                  href={reviewDownloadUrl}
                  className="text-[9px] text-amber-900"
                  title="Download"
                >
                  ↓
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ClientApprovalCell({ sub }: { sub: DSubmission | undefined }) {
  if (!sub || sub.status !== "approved") {
    return (
      <div className="flex items-center justify-center text-[10px] text-muted-foreground">
        —
      </div>
    );
  }
  if (sub.clientApprovalStatus === "approved") {
    const when = sub.clientApprovalAt
      ? new Date(sub.clientApprovalAt).toLocaleDateString()
      : "";
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-800 border border-green-300">
          Client Approved
        </span>
        {(sub.clientApprovalByName || when) && (
          <span className="text-[9px] text-muted-foreground">
            {sub.clientApprovalByName || ""}
            {sub.clientApprovalByName && when ? " · " : ""}
            {when}
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-300">
        Pending Client
      </span>
    </div>
  );
}

function StatusPill({ tone }: { tone: "red" | "blue" }) {
  const bg = tone === "red" ? "bg-red-50" : "bg-blue-50";
  const fg = tone === "red" ? "text-red-600" : "text-blue-600";
  return (
    <div
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full ${bg} ${fg}`}
    >
      <span className="text-[11px] font-semibold">P</span>
      <button
        type="button"
        title="View"
        className="hover:opacity-70"
        onClick={(e) => e.preventDefault()}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button
        type="button"
        title="Download"
        className="hover:opacity-70"
        onClick={(e) => e.preventDefault()}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>
    </div>
  );
}

function DesignerCredentialsTab() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [creds, setCreds] = useState<Record<string, EmpCred>>({});
  const [showPw, setShowPw] = useState<Record<string, boolean>>({});

  async function load() {
    const [empRes, credRes] = await Promise.all([
      fetch(`${API_BASE}employees`).then((r) => (r.ok ? r.json() : [])),
      fetch(`${API_BASE}mobile-users`).then((r) => (r.ok ? r.json() : [])),
    ]);
    const all = Array.isArray(empRes) ? (empRes as Employee[]) : [];
    const designers = all.filter((e) =>
      (e.designation || "").toLowerCase().includes(designationKeyword),
    );
    const users = Array.isArray(credRes)
      ? (credRes as (MobileUser & { employeeId?: string })[])
      : [];
    setEmployees(designers);
    const next: Record<string, EmpCred> = {};
    for (const e of designers) {
      const u = users.find((x) => x.employeeId === e.id);
      const desired = defaultUsername(e.name);
      const usernameMismatch = !!u && u.username !== desired;
      next[e.id] = {
        username: u?.username ?? desired,
        password: u?.password ?? "",
        dirty: !u || usernameMismatch,
        saving: false,
        editing: false,
      };
    }
    setCreds(next);
  }

  useEffect(() => {
    void load();
  }, []);

  function setField(empId: string, field: "username" | "password", value: string) {
    setCreds((s) => ({
      ...s,
      [empId]: { ...s[empId], [field]: value, dirty: true, error: undefined },
    }));
  }

  async function save(empId: string) {
    const c = creds[empId];
    if (!c) return;
    if (!c.username.trim() || !c.password) {
      setCreds((s) => ({
        ...s,
        [empId]: { ...s[empId], error: "Username and password required" },
      }));
      return;
    }
    setCreds((s) => ({ ...s, [empId]: { ...s[empId], saving: true } }));
    try {
      const res = await fetch(
        `${API_BASE}mobile-users/by-employee/${empId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: c.username.trim(),
            password: c.password,
          }),
        },
      );
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "Failed to save");
      }
      setCreds((s) => ({
        ...s,
        [empId]: { ...s[empId], saving: false, dirty: false },
      }));
    } catch (err) {
      setCreds((s) => ({
        ...s,
        [empId]: {
          ...s[empId],
          saving: false,
          error: err instanceof Error ? err.message : "Failed",
        },
      }));
    }
  }

  async function clearCred(empId: string) {
    await fetch(`${API_BASE}mobile-users/by-employee/${empId}`, {
      method: "DELETE",
    });
    setCreds((s) => ({
      ...s,
      [empId]: {
        username: defaultUsername(
          employees.find((e) => e.id === empId)?.name ?? "",
        ),
        password: "",
        dirty: false,
        saving: false,
        editing: false,
      },
    }));
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </div>
      <div className="border border-border rounded-md overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">{columnLabel}</th>
              <th className="text-left px-3 py-2 font-medium">Designation</th>
              <th className="text-left px-3 py-2 font-medium">Username</th>
              <th className="text-left px-3 py-2 font-medium">Password</th>
              <th className="px-3 py-2 w-44"></th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-muted-foreground text-xs"
                >
                  No {roleNoun} yet. Add employees with a matching designation
                  in Masters → Employee Master.
                </td>
              </tr>
            ) : (
              employees.map((emp) => {
                const c = creds[emp.id] ?? {
                  username: "",
                  password: "",
                  dirty: false,
                  saving: false,
                };
                return (
                  <tr key={emp.id} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-medium">{emp.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {emp.designation || "—"}
                    </td>
                    <td className="px-2 py-1">
                      {c.editing ? (
                        <input
                          value={c.username}
                          onChange={(e) =>
                            setField(emp.id, "username", e.target.value)
                          }
                          autoComplete="off"
                          className="w-full h-8 px-2 rounded border border-border bg-background text-sm font-mono"
                        />
                      ) : (
                        <div className="h-8 px-2 flex items-center rounded border border-border bg-muted/40 text-sm font-mono">
                          {c.username || defaultUsername(emp.name) || "—"}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-2">
                        <input
                          type={showPw[emp.id] ? "text" : "password"}
                          value={c.password}
                          onChange={(e) =>
                            setField(emp.id, "password", e.target.value)
                          }
                          autoComplete="off"
                          className="flex-1 h-8 px-2 rounded border border-border bg-background text-sm font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowPw((s) => ({ ...s, [emp.id]: !s[emp.id] }))
                          }
                          className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                        >
                          {showPw[emp.id] ? "Hide" : "Show"}
                        </button>
                      </div>
                      {c.error && (
                        <div className="text-[11px] text-red-600 mt-1">
                          {c.error}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setCreds((s) => ({
                            ...s,
                            [emp.id]: {
                              ...s[emp.id],
                              editing: !s[emp.id].editing,
                            },
                          }))
                        }
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted mr-1"
                      >
                        {c.editing ? "Lock" : "Edit"}
                      </button>
                      <button
                        type="button"
                        disabled={!c.dirty || c.saving}
                        onClick={() => void save(emp.id)}
                        className="text-[11px] px-2 py-1 rounded border border-foreground bg-foreground text-background mr-1 disabled:opacity-40"
                      >
                        {c.saving ? "Saving…" : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void clearCred(emp.id)}
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        Clear
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function _LegacyCredentialsTab() {
  const [users, setUsers] = useState<MobileUser[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState<Record<string, boolean>>({});

  function refresh() {
    fetch(`${API_BASE}mobile-users`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) setUsers(rows as MobileUser[]);
      })
      .catch(() => {});
  }

  useEffect(() => {
    refresh();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Username and password are required");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}mobile-users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          label: label.trim(),
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(j.error || "Failed to add user");
      }
      setUsername("");
      setPassword("");
      setLabel("");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: string) {
    await fetch(`${API_BASE}mobile-users/${id}`, { method: "DELETE" });
    refresh();
  }

  async function update(id: string, patch: Partial<MobileUser>) {
    await fetch(`${API_BASE}mobile-users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    refresh();
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={add}
        className="rounded-md border border-border bg-card p-4 space-y-3"
      >
        <div className="text-sm font-medium">Add new credential</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Username
            </span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              className="h-9 px-2 rounded border border-border bg-background text-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Password
            </span>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="off"
              className="h-9 px-2 rounded border border-border bg-background text-sm"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Label (optional)
            </span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Site engineer"
              className="h-9 px-2 rounded border border-border bg-background text-sm"
            />
          </label>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="text-sm px-4 py-2 rounded-md border border-foreground bg-foreground text-background hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Adding…" : "Add user"}
          </button>
        </div>
      </form>

      <div className="border border-border rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Username</th>
              <th className="text-left px-3 py-2 font-medium">Password</th>
              <th className="text-left px-3 py-2 font-medium">Label</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-3 py-6 text-center text-muted-foreground text-xs"
                >
                  No credentials yet.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="px-3 py-2">
                    <input
                      defaultValue={u.username}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== u.username) update(u.id, { username: v });
                      }}
                      className="w-full h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <input
                        type={showPw[u.id] ? "text" : "password"}
                        defaultValue={u.password}
                        onBlur={(e) => {
                          const v = e.target.value;
                          if (v && v !== u.password)
                            update(u.id, { password: v });
                        }}
                        className="flex-1 h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPw((s) => ({ ...s, [u.id]: !s[u.id] }))
                        }
                        className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted"
                      >
                        {showPw[u.id] ? "Hide" : "Show"}
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      defaultValue={u.label}
                      onBlur={(e) => {
                        const v = e.target.value;
                        if (v !== u.label) update(u.id, { label: v });
                      }}
                      className="w-full h-8 px-2 rounded border border-transparent hover:border-border focus:border-border bg-transparent text-sm"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => void remove(u.id)}
                      className="text-[11px] px-2 py-1 rounded border border-border hover:bg-muted text-destructive"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default App;
