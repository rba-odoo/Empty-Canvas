import { useRef, useState, useEffect } from "react";

type ShapeKind = "square" | "triangle";

type PlacedShape = {
  id: string;
  kind: ShapeKind;
};

const SHAPE_SIZE = 80;
const GAP = 12;
const PAD = 16;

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

function computeLayout(count: number, canvasWidth: number) {
  const cols = Math.max(
    1,
    Math.floor((canvasWidth - PAD * 2 + GAP) / (SHAPE_SIZE + GAP)),
  );
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      x: PAD + col * (SHAPE_SIZE + GAP),
      y: PAD + row * (SHAPE_SIZE + GAP),
    };
  });
}

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [shapes, setShapes] = useState<PlacedShape[]>([]);
  const [canvasWidth, setCanvasWidth] = useState(0);

  const createRef = useRef<{ kind: ShapeKind } | null>(null);
  const [ghost, setGhost] = useState<{
    kind: ShapeKind;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const el = canvasRef.current;
    const ro = new ResizeObserver(() => {
      setCanvasWidth(el.clientWidth);
    });
    ro.observe(el);
    setCanvasWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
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
          const newShape: PlacedShape = {
            id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            kind,
          };
          setShapes((prev) => [...prev, newShape]);
        }
      }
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

  function clearCanvas() {
    setShapes([]);
  }

  const layout = computeLayout(shapes.length, canvasWidth);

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
            {shapes.map((s, i) => {
              const pos = layout[i] ?? { x: PAD, y: PAD };
              return (
                <div
                  key={s.id}
                  style={{
                    position: "absolute",
                    left: pos.x,
                    top: pos.y,
                    width: SHAPE_SIZE,
                    height: SHAPE_SIZE,
                    transition: "left 220ms ease, top 220ms ease",
                  }}
                >
                  <ShapeGlyph kind={s.kind} size={SHAPE_SIZE} />
                </div>
              );
            })}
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
            Drag a shape onto the canvas. Shapes snap into place in the order
            you drop them.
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
