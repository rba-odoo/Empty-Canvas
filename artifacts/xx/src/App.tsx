import { useRef, useState, useEffect } from "react";

type ShapeKind = "square" | "triangle";

type PlacedShape = {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
};

const SHAPE_SIZE = 80;
const SNAP_DISTANCE = 24;

function ShapeGlyph({ kind, size = SHAPE_SIZE }: { kind: ShapeKind; size?: number }) {
  if (kind === "square") {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100">
        <rect
          x="4"
          y="4"
          width="92"
          height="92"
          fill="none"
          className="stroke-foreground"
          strokeWidth="4"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <polygon
        points="4,96 96,96 4,4"
        fill="none"
        className="stroke-foreground"
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Snap a candidate (x, y) position to the nearest edge of any other shape.
 * Returns the snapped position. The shape is treated as a SHAPE_SIZE x SHAPE_SIZE box.
 */
function snapToNeighbors(
  x: number,
  y: number,
  others: PlacedShape[],
  canvasW: number,
  canvasH: number,
): { x: number; y: number } {
  let bestX = x;
  let bestY = y;
  let bestDx = SNAP_DISTANCE + 1;
  let bestDy = SNAP_DISTANCE + 1;

  for (const o of others) {
    // Vertical overlap → can snap horizontally to left/right edge
    const vOverlap = !(y + SHAPE_SIZE <= o.y || y >= o.y + SHAPE_SIZE);
    if (vOverlap) {
      // candidate left == o.right
      const dRight = Math.abs(x - (o.x + SHAPE_SIZE));
      if (dRight < bestDx) {
        bestDx = dRight;
        bestX = o.x + SHAPE_SIZE;
        bestY = o.y; // also align Y
      }
      // candidate right == o.left  → x = o.x - SHAPE_SIZE
      const dLeft = Math.abs(x + SHAPE_SIZE - o.x);
      if (dLeft < bestDx) {
        bestDx = dLeft;
        bestX = o.x - SHAPE_SIZE;
        bestY = o.y;
      }
    }
    // Horizontal overlap → can snap vertically to top/bottom edge
    const hOverlap = !(x + SHAPE_SIZE <= o.x || x >= o.x + SHAPE_SIZE);
    if (hOverlap) {
      const dBottom = Math.abs(y - (o.y + SHAPE_SIZE));
      if (dBottom < bestDy) {
        bestDy = dBottom;
        bestY = o.y + SHAPE_SIZE;
        bestX = o.x;
      }
      const dTop = Math.abs(y + SHAPE_SIZE - o.y);
      if (dTop < bestDy) {
        bestDy = dTop;
        bestY = o.y - SHAPE_SIZE;
        bestX = o.x;
      }
    }
  }

  // clamp to canvas
  bestX = Math.max(0, Math.min(canvasW - SHAPE_SIZE, bestX));
  bestY = Math.max(0, Math.min(canvasH - SHAPE_SIZE, bestY));
  return { x: bestX, y: bestY };
}

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [shapes, setShapes] = useState<PlacedShape[]>([]);

  // Drag state for moving an existing shape
  const moveRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(
    null,
  );
  // Drag state for dragging a new shape from the palette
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
          const others = prev.filter((s) => s.id !== id);
          const snapped = snapToNeighbors(
            rawX,
            rawY,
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
          const rawX = e.clientX - rect.left - SHAPE_SIZE / 2;
          const rawY = e.clientY - rect.top - SHAPE_SIZE / 2;
          setShapes((prev) => {
            const snapped = snapToNeighbors(
              rawX,
              rawY,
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

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col">
      <header className="border-b border-border px-6 py-3 flex items-center justify-between">
        <h1 className="text-sm font-medium tracking-wide">XX</h1>
        <button
          type="button"
          onClick={clearCanvas}
          className="text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
        >
          Clear
        </button>
      </header>

      <div className="flex flex-1 min-h-0">
        <div className="flex-1 p-6 min-h-0">
          <div
            ref={canvasRef}
            className="relative w-full h-full rounded-lg border border-dashed border-border bg-muted/30 overflow-hidden select-none"
            style={{
              backgroundImage:
                "radial-gradient(hsl(var(--border)) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          >
            {shapes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground pointer-events-none">
                Drag a shape from the right onto this canvas
              </div>
            )}
            {shapes.map((s) => (
              <div
                key={s.id}
                onPointerDown={(e) => startMoveDrag(e, s)}
                style={{
                  position: "absolute",
                  left: s.x,
                  top: s.y,
                  width: SHAPE_SIZE,
                  height: SHAPE_SIZE,
                  cursor: "grab",
                  touchAction: "none",
                }}
              >
                <ShapeGlyph kind={s.kind} size={SHAPE_SIZE} />
              </div>
            ))}
          </div>
        </div>

        <aside className="w-56 border-l border-border bg-sidebar p-4 flex flex-col gap-4">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Shapes
          </div>
          <PaletteItem
            label="Square"
            kind="square"
            onPointerDown={startCreateDrag}
          />
          <PaletteItem
            label="Right Triangle"
            kind="triangle"
            onPointerDown={startCreateDrag}
          />
          <p className="text-[11px] text-muted-foreground mt-auto leading-relaxed">
            Drop a shape near another to snap it to that edge. Drag placed
            shapes to rearrange.
          </p>
        </aside>
      </div>

      {ghost && (
        <div
          style={{
            position: "fixed",
            left: ghost.x - SHAPE_SIZE / 2,
            top: ghost.y - SHAPE_SIZE / 2,
            width: SHAPE_SIZE,
            height: SHAPE_SIZE,
            pointerEvents: "none",
            opacity: 0.8,
            zIndex: 50,
          }}
        >
          <ShapeGlyph kind={ghost.kind} size={SHAPE_SIZE} />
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
        <ShapeGlyph kind={kind} size={36} />
      </div>
      <span className="text-sm">{label}</span>
    </div>
  );
}

export default App;
