import type { CSSProperties, FC } from "react";

export type CutSheetShape = {
  id: string;
  kind: "square" | "line" | "triangle" | "drawer";
  dimX: number;
  dimY: number;
  dimZ: number;
  typeId: string;
  plyMaterialId: number | null;
  orientation?: "h" | "v";
};

export type CutSheetType = { id: string; name: string; short: string };

export type CutSheetMaterial = {
  id: number;
  category: string;
  subCategory: string;
  material: string;
  uom: string;
  brand: string;
  rate: string;
};

export type CutSheetPayload = {
  bakeName: string;
  shapes: CutSheetShape[];
  types: CutSheetType[];
  materials: CutSheetMaterial[];
};

type Panel = {
  label: string;
  w: number;
  h: number;
  shapeIndex: number;
  shapeLabel: string;
  materialId: number | null;
};

const SHEET_W_M = 2.44;
const SHEET_H_M = 1.22;

function materialLabel(m: CutSheetMaterial | undefined): string {
  if (!m) return "Unassigned PLY";
  return `${m.subCategory} ${m.material} (${m.brand}, ${m.category})`;
}

function shortMaterial(m: CutSheetMaterial | undefined): string {
  if (!m) return "Unassigned";
  return `${m.subCategory} ${m.material}`;
}

function panelsForShape(
  shape: CutSheetShape,
  shapeIndex: number,
  type: CutSheetType | undefined,
): Panel[] {
  const W = shape.dimX;
  const H = shape.dimY;
  const D = shape.dimZ;
  const matId = shape.plyMaterialId ?? null;
  const typeName = type?.name ?? "";
  const isCarcasNoBack = /without back/i.test(typeName);
  const isPaneling = /paneling/i.test(typeName);
  const shapeLabel = `Unit ${shapeIndex}`;

  if (shape.kind === "line") {
    return [
      {
        label: "Panel",
        w: shape.dimX,
        h: shape.dimZ,
        shapeIndex,
        shapeLabel,
        materialId: matId,
      },
    ];
  }

  if (isPaneling || shape.kind === "triangle") {
    return [
      { label: "Panel", w: W, h: H, shapeIndex, shapeLabel, materialId: matId },
    ];
  }

  const panels: Panel[] = [
    { label: "Top", w: W, h: D, shapeIndex, shapeLabel, materialId: matId },
    { label: "Bottom", w: W, h: D, shapeIndex, shapeLabel, materialId: matId },
    { label: "Side L", w: H, h: D, shapeIndex, shapeLabel, materialId: matId },
    { label: "Side R", w: H, h: D, shapeIndex, shapeLabel, materialId: matId },
  ];
  if (!isCarcasNoBack) {
    panels.push({
      label: "Back",
      w: W,
      h: H,
      shapeIndex,
      shapeLabel,
      materialId: matId,
    });
  }
  return panels;
}

type Placement = {
  panel: Panel;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
};

type Sheet = {
  placements: Placement[];
  shelves: { y: number; height: number; usedWidth: number }[];
};

function tryPlace(
  sheet: Sheet,
  panel: Panel,
  fitsAsIs: boolean,
  fitsRotated: boolean,
): boolean {
  const opts: { w: number; h: number; rotated: boolean }[] = [];
  if (fitsAsIs) opts.push({ w: panel.w, h: panel.h, rotated: false });
  if (fitsRotated) opts.push({ w: panel.h, h: panel.w, rotated: true });
  opts.sort((a, b) => a.h - b.h);

  for (const opt of opts) {
    for (const shelf of sheet.shelves) {
      if (
        opt.h <= shelf.height &&
        shelf.usedWidth + opt.w <= SHEET_W_M + 1e-6
      ) {
        sheet.placements.push({
          panel,
          x: shelf.usedWidth,
          y: shelf.y,
          w: opt.w,
          h: opt.h,
          rotated: opt.rotated,
        });
        shelf.usedWidth += opt.w;
        return true;
      }
    }
    const usedY = sheet.shelves.reduce((sum, s) => sum + s.height, 0);
    if (usedY + opt.h <= SHEET_H_M + 1e-6) {
      const newShelf = { y: usedY, height: opt.h, usedWidth: opt.w };
      sheet.shelves.push(newShelf);
      sheet.placements.push({
        panel,
        x: 0,
        y: usedY,
        w: opt.w,
        h: opt.h,
        rotated: opt.rotated,
      });
      return true;
    }
  }
  return false;
}

function packPanelsOnSheets(panels: Panel[]): {
  sheets: Sheet[];
  oversized: Panel[];
} {
  const sheets: Sheet[] = [];
  const oversized: Panel[] = [];
  const sorted = [...panels].sort(
    (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h),
  );

  for (const panel of sorted) {
    const fitsAsIs = panel.w <= SHEET_W_M && panel.h <= SHEET_H_M;
    const fitsRotated = panel.h <= SHEET_W_M && panel.w <= SHEET_H_M;
    if (!fitsAsIs && !fitsRotated) {
      oversized.push(panel);
      continue;
    }

    let placed = false;
    for (const sheet of sheets) {
      placed = tryPlace(sheet, panel, fitsAsIs, fitsRotated);
      if (placed) break;
    }
    if (!placed) {
      const newSheet: Sheet = { placements: [], shelves: [] };
      sheets.push(newSheet);
      tryPlace(newSheet, panel, fitsAsIs, fitsRotated);
    }
  }

  return { sheets, oversized };
}

const PAGE_STYLE: CSSProperties = {
  width: "794px",
  minHeight: "1123px",
  background: "#ffffff",
  color: "#111827",
  padding: "32px",
  fontFamily: "Arial, sans-serif",
  boxSizing: "border-box",
};

function cell(): CSSProperties {
  return { border: "1px solid #d1d5db", padding: "6px 10px" };
}

export const CutSheetDocument: FC<{ payload: CutSheetPayload }> = ({
  payload,
}) => {
  const { shapes, types, materials, bakeName } = payload;
  const matById = new Map(materials.map((m) => [m.id, m]));
  const typeById = new Map(types.map((t) => [t.id, t]));

  const allPanels: Panel[] = [];
  shapes.forEach((s, idx) => {
    allPanels.push(...panelsForShape(s, idx + 1, typeById.get(s.typeId)));
  });

  const byMaterial = new Map<number | null, Panel[]>();
  for (const p of allPanels) {
    const k = p.materialId;
    if (!byMaterial.has(k)) byMaterial.set(k, []);
    byMaterial.get(k)!.push(p);
  }

  return (
    <div>
      <div className="pdf-page" style={PAGE_STYLE}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Cutting Drawings</h1>
        <p style={{ margin: "8px 0 24px", color: "#374151" }}>{bakeName}</p>

        <h2 style={{ fontSize: 18, margin: "16px 0 8px" }}>Material Summary</h2>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 13,
          }}
        >
          <thead>
            <tr style={{ background: "#f3f4f6", textAlign: "left" }}>
              <th style={cell()}>Material</th>
              <th style={cell()}>Panels</th>
              <th style={cell()}>Total area (m²)</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(byMaterial.entries()).map(([mid, panels]) => {
              const area = panels.reduce((s, p) => s + p.w * p.h, 0);
              return (
                <tr key={String(mid)}>
                  <td style={cell()}>
                    {materialLabel(
                      mid != null ? matById.get(mid) : undefined,
                    )}
                  </td>
                  <td style={cell()}>{panels.length}</td>
                  <td style={cell()}>{area.toFixed(3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <h2 style={{ fontSize: 18, margin: "24px 0 8px" }}>Units</h2>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 13,
          }}
        >
          <thead>
            <tr style={{ background: "#f3f4f6", textAlign: "left" }}>
              <th style={cell()}>#</th>
              <th style={cell()}>Type</th>
              <th style={cell()}>W × H × D (m)</th>
              <th style={cell()}>Material</th>
            </tr>
          </thead>
          <tbody>
            {shapes.map((s, i) => (
              <tr key={s.id}>
                <td style={cell()}>U{i + 1}</td>
                <td style={cell()}>
                  {typeById.get(s.typeId)?.name || s.kind}
                </td>
                <td style={cell()}>
                  {s.dimX} × {s.dimY} × {s.dimZ}
                </td>
                <td style={cell()}>
                  {shortMaterial(
                    s.plyMaterialId != null
                      ? matById.get(s.plyMaterialId)
                      : undefined,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p
          style={{
            marginTop: 24,
            fontSize: 11,
            color: "#6b7280",
            fontStyle: "italic",
          }}
        >
          Convention: dimX = Width, dimY = Height, dimZ = Depth. Standard sheet
          = 2.44 × 1.22 m (8'×4'). No kerf or edge-banding deductions applied.
        </p>
      </div>

      {shapes.map((s, i) => {
        const panels = panelsForShape(s, i + 1, typeById.get(s.typeId));
        const mat =
          s.plyMaterialId != null ? matById.get(s.plyMaterialId) : undefined;
        return (
          <ShapePage
            key={s.id}
            index={i + 1}
            shape={s}
            type={typeById.get(s.typeId)}
            panels={panels}
            materialLabel={materialLabel(mat)}
          />
        );
      })}

      {Array.from(byMaterial.entries()).map(([mid, panels]) => {
        const mat = mid != null ? matById.get(mid) : undefined;
        const { sheets, oversized } = packPanelsOnSheets(panels);
        return (
          <NestingPages
            key={String(mid)}
            materialLabel={materialLabel(mat)}
            sheets={sheets}
            oversized={oversized}
          />
        );
      })}
    </div>
  );
};

const ShapePage: FC<{
  index: number;
  shape: CutSheetShape;
  type: CutSheetType | undefined;
  panels: Panel[];
  materialLabel: string;
}> = ({ index, shape, type, panels, materialLabel: matLabel }) => {
  const gap = 0.08;
  const totalW = panels.reduce((s, p) => s + p.w, 0) + (panels.length - 1) * gap;
  const maxH = Math.max(...panels.map((p) => p.h), 0.001);
  const drawW = 730;
  const drawH = 600;
  const scale = Math.min(drawW / totalW, drawH / maxH, 220);
  let cursorX = 0;

  return (
    <div className="pdf-page" style={PAGE_STYLE}>
      <h2 style={{ fontSize: 18, margin: 0 }}>
        Unit U{index} — {type?.name || shape.kind}
      </h2>
      <p style={{ margin: "4px 0 16px", color: "#374151", fontSize: 13 }}>
        {shape.dimX} × {shape.dimY} × {shape.dimZ} m (W × H × D) • {matLabel}
      </p>

      <svg width={drawW} height={maxH * scale + 50}>
        {panels.map((p, i) => {
          const w = p.w * scale;
          const h = p.h * scale;
          const x = cursorX;
          cursorX += w + gap * scale;
          return (
            <g key={i} transform={`translate(${x},10)`}>
              <rect
                width={w}
                height={h}
                fill="#fef3c7"
                stroke="#92400e"
                strokeWidth={1.5}
              />
              <text
                x={w / 2}
                y={h / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={Math.min(13, w / 4, h / 2)}
                fontWeight="bold"
              >
                {p.label}
              </text>
              <text
                x={w / 2}
                y={h + 18}
                textAnchor="middle"
                fontSize={11}
              >
                {p.w.toFixed(3)} × {p.h.toFixed(3)} m
              </text>
            </g>
          );
        })}
      </svg>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 13,
          marginTop: 16,
        }}
      >
        <thead>
          <tr style={{ background: "#f3f4f6", textAlign: "left" }}>
            <th style={cell()}>Panel</th>
            <th style={cell()}>Qty</th>
            <th style={cell()}>Width (m)</th>
            <th style={cell()}>Height (m)</th>
          </tr>
        </thead>
        <tbody>
          {panels.map((p, i) => (
            <tr key={i}>
              <td style={cell()}>{p.label}</td>
              <td style={cell()}>1</td>
              <td style={cell()}>{p.w.toFixed(3)}</td>
              <td style={cell()}>{p.h.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const NestingPages: FC<{
  materialLabel: string;
  sheets: Sheet[];
  oversized: Panel[];
}> = ({ materialLabel: matLabel, sheets, oversized }) => (
  <>
    {sheets.map((sheet, idx) => (
      <SheetPage
        key={idx}
        materialLabel={matLabel}
        sheet={sheet}
        sheetIndex={idx + 1}
        totalSheets={sheets.length}
      />
    ))}
    {oversized.length > 0 && (
      <OversizedPage materialLabel={matLabel} oversized={oversized} />
    )}
  </>
);

const SheetPage: FC<{
  materialLabel: string;
  sheet: Sheet;
  sheetIndex: number;
  totalSheets: number;
}> = ({ materialLabel: matLabel, sheet, sheetIndex, totalSheets }) => {
  const scale = 280;
  const sheetWpx = SHEET_W_M * scale;
  const sheetHpx = SHEET_H_M * scale;
  const usedArea = sheet.placements.reduce((s, p) => s + p.w * p.h, 0);
  const utilization = ((usedArea / (SHEET_W_M * SHEET_H_M)) * 100).toFixed(1);

  return (
    <div className="pdf-page" style={PAGE_STYLE}>
      <h2 style={{ fontSize: 18, margin: 0 }}>
        Sheet {sheetIndex} of {totalSheets}
      </h2>
      <p style={{ margin: "4px 0 16px", color: "#374151", fontSize: 13 }}>
        {matLabel} • Sheet 8'×4' (2.44 × 1.22 m) • Utilization: {utilization}%
      </p>

      <svg width={sheetWpx + 20} height={sheetHpx + 20}>
        <g transform="translate(10,10)">
          <rect
            width={sheetWpx}
            height={sheetHpx}
            fill="#ffffff"
            stroke="#0ea5e9"
            strokeWidth={2}
            strokeDasharray="6,4"
          />
          {sheet.placements.map((pl, i) => {
            const x = pl.x * scale;
            const y = pl.y * scale;
            const w = pl.w * scale;
            const h = pl.h * scale;
            return (
              <g key={i} transform={`translate(${x},${y})`}>
                <rect
                  width={w}
                  height={h}
                  fill="#fef3c7"
                  stroke="#92400e"
                  strokeWidth={1}
                />
                <text
                  x={w / 2}
                  y={h / 2 - 6}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.min(11, w / 6, h / 4)}
                  fontWeight="bold"
                >
                  U{pl.panel.shapeIndex} {pl.panel.label}
                  {pl.rotated ? " ↻" : ""}
                </text>
                <text
                  x={w / 2}
                  y={h / 2 + 8}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.min(10, w / 7, h / 5)}
                >
                  {pl.panel.w.toFixed(3)} × {pl.panel.h.toFixed(3)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          marginTop: 16,
        }}
      >
        <thead>
          <tr style={{ background: "#f3f4f6", textAlign: "left" }}>
            <th style={cell()}>Unit</th>
            <th style={cell()}>Panel</th>
            <th style={cell()}>Size (m)</th>
            <th style={cell()}>Position (x, y) m</th>
            <th style={cell()}>Rotated</th>
          </tr>
        </thead>
        <tbody>
          {sheet.placements.map((pl, i) => (
            <tr key={i}>
              <td style={cell()}>U{pl.panel.shapeIndex}</td>
              <td style={cell()}>{pl.panel.label}</td>
              <td style={cell()}>
                {pl.panel.w.toFixed(3)} × {pl.panel.h.toFixed(3)}
              </td>
              <td style={cell()}>
                ({pl.x.toFixed(3)}, {pl.y.toFixed(3)})
              </td>
              <td style={cell()}>{pl.rotated ? "Yes" : "No"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const OversizedPage: FC<{
  materialLabel: string;
  oversized: Panel[];
}> = ({ materialLabel: matLabel, oversized }) => (
  <div className="pdf-page" style={PAGE_STYLE}>
    <h2 style={{ fontSize: 18, margin: 0, color: "#991b1b" }}>
      Oversized panels — needs join
    </h2>
    <p style={{ margin: "4px 0 16px", color: "#374151", fontSize: 13 }}>
      {matLabel} • These panels exceed a single 8'×4' (2.44 × 1.22 m) sheet.
    </p>
    <table
      style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}
    >
      <thead>
        <tr style={{ background: "#fef2f2", textAlign: "left" }}>
          <th style={cell()}>Unit</th>
          <th style={cell()}>Panel</th>
          <th style={cell()}>Size (m)</th>
        </tr>
      </thead>
      <tbody>
        {oversized.map((p, i) => (
          <tr key={i}>
            <td style={cell()}>U{p.shapeIndex}</td>
            <td style={cell()}>{p.label}</td>
            <td style={cell()}>
              {p.w.toFixed(3)} × {p.h.toFixed(3)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
