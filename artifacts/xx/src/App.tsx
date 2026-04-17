import { useRef, useState, useEffect } from "react";

type ShapeKind = "square" | "triangle";

type PlacedShape = {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  size: number;
};

const SHAPE_SIZE = 80;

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

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [shapes, setShapes] = useState<PlacedShape[]>([]);

  // Drag state for moving an existing shape on the canvas
  const moveRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(
    null,
  );
  // Drag state for dragging a new shape from the palette onto the canvas
  const createRef = useRef<{
    kind: ShapeKind;
    x: number;
    y: number;
    inside: boolean;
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
        const nx = e.clientX - rect.left - moveRef.current.offsetX;
        const ny = e.clientY - rect.top - moveRef.current.offsetY;
        setShapes((prev) =>
          prev.map((s) =>
            s.id === id
              ? {
                  ...s,
                  x: Math.max(0, Math.min(rect.width - s.size, nx)),
                  y: Math.max(0, Math.min(rect.height - s.size, ny)),
                }
              : s,
          ),
        );
      }
      if (createRef.current) {
        createRef.current.x = e.clientX;
        createRef.current.y = e.clientY;
        if (canvasRef.current) {
          const rect = canvasRef.current.getBoundingClientRect();
          const inside =
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom;
          createRef.current.inside = inside;
        }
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
          const x = e.clientX - rect.left - SHAPE_SIZE / 2;
          const y = e.clientY - rect.top - SHAPE_SIZE / 2;
          const newShape: PlacedShape = {
            id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            kind,
            x: Math.max(0, Math.min(rect.width - SHAPE_SIZE, x)),
            y: Math.max(0, Math.min(rect.height - SHAPE_SIZE, y)),
            size: SHAPE_SIZE,
          };
          setShapes((prev) => [...prev, newShape]);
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
    createRef.current = { kind, x: e.clientX, y: e.clientY, inside: false };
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
        {/* Canvas area */}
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
                  width: s.size,
                  height: s.size,
                  cursor: "grab",
                  touchAction: "none",
                }}
              >
                <ShapeGlyph kind={s.kind} size={s.size} />
              </div>
            ))}
          </div>
        </div>

        {/* Right palette */}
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
            Drag a shape onto the canvas. Drag placed shapes to rearrange.
          </p>
        </aside>
      </div>

      {/* Floating ghost while creating */}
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
