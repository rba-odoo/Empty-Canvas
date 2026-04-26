import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type FaceKey3D =
  | "top"
  | "bottom"
  | "front"
  | "back"
  | "left"
  | "right";

type Shape3D = {
  id: string;
  kind: "square" | "triangle" | "line" | "drawer";
  x: number; // px (top-left on 2D canvas)
  y: number; // px (top-left on 2D canvas)
  dimX: number; // m — width  (canvas horizontal → world X)
  dimY: number; // m — height (canvas vertical   → world Z, up)
  dimZ: number; // m — depth  (into screen        → world Y)
  orientation?: "h" | "v";
  rotation?: number; // line only, deg
  label?: string;
  typeName?: string; // resolved Type name from Estimation Master
  faceColors?: Partial<Record<FaceKey3D, string>>;
  faceLamColors?: Partial<Record<FaceKey3D, { in?: string; out?: string }>>;
};

type CarcasMode = "paneling" | "carcasWithBack" | "carcasNoBack" | null;
function classifyCarcas(name: string | undefined): CarcasMode {
  if (!name) return null;
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (n === "paneling") return "paneling";
  if (n === "carcas without back ply" || n === "carcas no back ply")
    return "carcasNoBack";
  if (n === "carcas" || n === "carcas with back ply") return "carcasWithBack";
  return null;
}

export type Shutter3D = {
  id: string;
  boxIds: string[];
  doorCount: number;
  hingeCount: number;
  outColor?: string;
  inColor?: string;
  thicknessM: number;
};

type Props = {
  shapes: Shape3D[];
  shutters?: Shutter3D[];
  scalePxPerMeter: number;
  onClose: () => void;
  onFaceClick?: (
    shapeId: string,
    face: FaceKey3D,
    screen: { x: number; y: number },
  ) => void;
};

const BASE_COLOR = 0x4f9cf9;
const EDGE_COLOR = 0x0b2545;
const DEFAULT_DEPTH = 0.6; // wardrobe depth fallback (m)
const LINE_THICK = 0.04;

export default function Canvas3D({
  shapes,
  shutters,
  scalePxPerMeter,
  onClose,
  onFaceClick,
}: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const isoPolarRef = useRef<number>(Math.PI / 2 - Math.atan(1 / Math.SQRT2));
  const [rotateMode, setRotateMode] = useState<"xy" | "tilt">("xy");
  const rotateModeRef = useRef(rotateMode);
  const onFaceClickRef = useRef(onFaceClick);
  useEffect(() => {
    onFaceClickRef.current = onFaceClick;
  }, [onFaceClick]);

  function applyRotateMode(c: OrbitControls, mode: "xy" | "tilt") {
    if (mode === "xy") {
      // azimuth only — lock polar at iso elevation
      c.minPolarAngle = isoPolarRef.current;
      c.maxPolarAngle = isoPolarRef.current;
      c.minAzimuthAngle = -Infinity;
      c.maxAzimuthAngle = Infinity;
    } else {
      // tilt only — lock azimuth at current angle, allow polar
      const az = c.getAzimuthalAngle();
      c.minAzimuthAngle = az;
      c.maxAzimuthAngle = az;
      c.minPolarAngle = 0.05;
      c.maxPolarAngle = Math.PI - 0.05;
    }
    c.update();
  }

  useEffect(() => {
    rotateModeRef.current = rotateMode;
    const c = controlsRef.current;
    if (!c) return;
    applyRotateMode(c, rotateMode);
  }, [rotateMode]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(
      -aspect,
      aspect,
      1,
      -1,
      -1000,
      1000,
    );
    camera.up.set(0, 0, 1);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(8, 6, 14);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.4);
    dir2.position.set(-6, -4, 8);
    scene.add(dir2);

    // bounds in world meters
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    shapes.forEach((s) => {
      const dims = worldDims(s);
      const wx = s.x / scalePxPerMeter;
      const wzTop = -s.y / scalePxPerMeter; // canvas Y down → world Z up
      xs.push(wx, wx + dims.w);
      ys.push(0, dims.d);
      zs.push(wzTop - dims.h, wzTop);
    });
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 2;
    const minZ = zs.length ? Math.min(...zs) : 0;
    const maxZ = zs.length ? Math.max(...zs) : 2;
    const maxD = ys.length ? Math.max(...ys) : 1;
    const cx = (minX + maxX) / 2;
    const cy = maxD / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, maxD, 2);

    shapes.forEach((s) => addShape(scene, s, scalePxPerMeter));
    shapes.forEach((s) => addLabel(scene, s, scalePxPerMeter));
    if (shutters && shutters.length > 0) {
      addShutters(scene, shutters, shapes, scalePxPerMeter);
    }

    // classic isometric: azimuth 45°, elevation ~35.264° (atan(1/√2))
    const isoElev = Math.atan(1 / Math.SQRT2);
    const isoAz = Math.PI / 4;
    const isoDist = span * 2.5;
    camera.position.set(
      cx + isoDist * Math.cos(isoElev) * Math.cos(isoAz),
      cy + isoDist * Math.cos(isoElev) * Math.sin(isoAz) * -1,
      cz + isoDist * Math.sin(isoElev),
    );

    const frustum = Math.max(span * 0.75, 1.5);
    camera.left = -frustum * aspect;
    camera.right = frustum * aspect;
    camera.top = frustum;
    camera.bottom = -frustum;
    camera.updateProjectionMatrix();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(cx, cy, cz);
    const polar = Math.PI / 2 - isoElev;
    isoPolarRef.current = polar;
    controls.enableDamping = true;
    controls.update();
    controlsRef.current = controls;
    // re-apply current rotate mode (matters when controls are recreated
    // after the user has already toggled to "tilt")
    applyRotateMode(controls, rotateModeRef.current);

    let raf = 0;
    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    // click → face detection (distinguishes click from drag)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const downPos = { x: 0, y: 0, t: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos.x = e.clientX;
      downPos.y = e.clientY;
      downPos.t = performance.now();
    };
    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - downPos.x;
      const dy = e.clientY - downPos.y;
      const dt = performance.now() - downPos.t;
      if (dx * dx + dy * dy > 9 || dt > 500) return; // moved/long-held → drag
      const cb = onFaceClickRef.current;
      if (!cb) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      const hit = hits.find(
        (h) => h.object.userData?.shapeId && (h.object as THREE.Mesh).isMesh,
      );
      if (!hit || !hit.face) return;
      // For carcas wall meshes we tag the wall's identity in userData.face so
      // clicks on inner surfaces don't get misattributed to the opposite wall.
      // Single-mesh boxes (line, drawer, plain square) fall back to the surface
      // normal.
      const taggedFace = hit.object.userData?.face as FaceKey3D | undefined;
      const face = taggedFace ?? worldNormalToFace(hit, camera);
      if (!face) return;
      cb(hit.object.userData.shapeId as string, face, {
        x: e.clientX,
        y: e.clientY,
      });
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      const a = w / h;
      camera.left = -frustum * a;
      camera.right = frustum * a;
      camera.top = frustum;
      camera.bottom = -frustum;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      controlsRef.current = null;
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [shapes, scalePxPerMeter]);

  return (
    <div className="absolute inset-0 z-30 bg-white flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/80">
        <span className="text-xs uppercase tracking-wider text-muted-foreground">
          3D Preview · view only
        </span>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setRotateMode("xy")}
              className={`text-xs px-3 py-1 ${
                rotateMode === "xy"
                  ? "bg-foreground text-background"
                  : "bg-background hover:bg-muted text-foreground"
              }`}
            >
              Rotate XY
            </button>
            <button
              type="button"
              onClick={() => setRotateMode("tilt")}
              className={`text-xs px-3 py-1 border-l border-border ${
                rotateMode === "tilt"
                  ? "bg-foreground text-background"
                  : "bg-background hover:bg-muted text-foreground"
              }`}
            >
              Rotate Tilt
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-3 py-1 rounded border border-border hover:bg-muted text-foreground bg-background"
          >
            Close 3D
          </button>
        </div>
      </div>
      <div ref={mountRef} className="flex-1 min-h-0" />
    </div>
  );
}

// world-space sizes for a shape
// canvas horizontal → world X (width)
// canvas vertical   → world Z (height, up)
// dimZ              → world Y (depth, into screen)
function worldDims(s: Shape3D) {
  if (s.kind === "line") {
    const length = Math.max(s.dimX, 0.05);
    const o = s.orientation ?? "h";
    const w = o === "h" ? length : LINE_THICK;
    const h = o === "v" ? length : LINE_THICK;
    // depth (into screen) comes from the user-entered "Depth" field (dimZ);
    // fall back to LINE_THICK if not set
    const depth = s.dimZ && s.dimZ > 0 ? s.dimZ : LINE_THICK;
    return { w, h, d: depth };
  }
  return {
    w: Math.max(s.dimX, 0.1),
    h: Math.max(s.dimY, 0.1),
    d: Math.max(s.dimZ || DEFAULT_DEPTH, 0.05),
  };
}

function worldNormalToFace(
  hit: THREE.Intersection,
  camera: THREE.Camera,
): FaceKey3D | null {
  if (!hit.face) return null;
  // transform face normal into world space
  const n = hit.face.normal.clone();
  const m = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
  n.applyMatrix3(m).normalize();
  const ax = Math.abs(n.x);
  const ay = Math.abs(n.y);
  const az = Math.abs(n.z);
  if (az >= ax && az >= ay) return n.z > 0 ? "top" : "bottom";
  if (ax >= ay) return n.x > 0 ? "right" : "left";
  // y axis: in our scene depth (y) increases toward back (away from default camera).
  // The camera looks from -Y toward +Y, so +Y normal = back face, -Y = front.
  void camera;
  return n.y > 0 ? "back" : "front";
}

// BoxGeometry material index → world face (matches three.js convention)
// 0:+X(right) 1:-X(left) 2:+Y(back) 3:-Y(front) 4:+Z(top) 5:-Z(bottom)
const BOX_FACE_BY_INDEX: FaceKey3D[] = [
  "right",
  "left",
  "back",
  "front",
  "top",
  "bottom",
];

function makeBoxMaterials(
  faceColors: Partial<Record<FaceKey3D, string>> | undefined,
  opts: { roughness: number; transparent?: boolean; opacity?: number },
): THREE.MeshStandardMaterial[] {
  return BOX_FACE_BY_INDEX.map((face) => {
    const c = faceColors?.[face];
    return new THREE.MeshStandardMaterial({
      color: c ? new THREE.Color(c) : BASE_COLOR,
      roughness: opts.roughness,
      transparent: opts.transparent,
      opacity: opts.opacity,
    });
  });
}

function addShape(scene: THREE.Scene, s: Shape3D, scale: number) {
  const wx = s.x / scale;
  const wzTop = -s.y / scale;
  const dims = worldDims(s);

  if (s.kind === "triangle") {
    // triangular front face standing on XZ plane, extruded along +Y (depth)
    const w = dims.w;
    const h = dims.h;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(w, 0);
    shape.lineTo(w / 2, h);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: dims.d,
      bevelEnabled: false,
    });
    geo.rotateX(Math.PI / 2); // lay extrude into Y depth
    // pick the most-likely "visible" face color: front, then any
    const triColor =
      s.faceColors?.front ??
      s.faceColors?.back ??
      s.faceColors?.top ??
      s.faceColors?.bottom ??
      s.faceColors?.left ??
      s.faceColors?.right;
    const mat = new THREE.MeshStandardMaterial({
      color: triColor ? new THREE.Color(triColor) : BASE_COLOR,
      roughness: 0.6,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx, 0, wzTop - h);
    mesh.userData.shapeId = s.id;
    addEdges(mesh, geo);
    scene.add(mesh);
    return;
  }

  if (s.kind === "line") {
    const geo = new THREE.BoxGeometry(dims.w, dims.d, dims.h);
    const mats = makeBoxMaterials(s.faceColors, { roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mats);
    mesh.userData.shapeId = s.id;
    if (s.rotation) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0, wzTop);
      mesh.position.set(dims.w / 2, dims.d / 2, -dims.h / 2);
      pivot.rotation.y = -(s.rotation * Math.PI) / 180;
      pivot.add(mesh);
      addEdges(mesh, geo);
      scene.add(pivot);
    } else {
      mesh.position.set(wx + dims.w / 2, dims.d / 2, wzTop - dims.h / 2);
      addEdges(mesh, geo);
      scene.add(mesh);
    }
    return;
  }

  // square / drawer → standing wardrobe box
  const carcasMode = s.kind === "square" ? classifyCarcas(s.typeName) : null;
  if (carcasMode) {
    addCarcasBox(scene, dims, wx, wzTop, carcasMode, s.id, s.faceLamColors);
    return;
  }

  const geo = new THREE.BoxGeometry(dims.w, dims.d, dims.h);
  const mats = makeBoxMaterials(s.faceColors, {
    roughness: 0.55,
    transparent: s.kind === "drawer",
    opacity: s.kind === "drawer" ? 0.85 : 1,
  });
  const mesh = new THREE.Mesh(geo, mats);
  mesh.position.set(wx + dims.w / 2, dims.d / 2, wzTop - dims.h / 2);
  mesh.userData.shapeId = s.id;
  scene.add(mesh);
  addEdges(mesh, geo);
}

// Build an open-front box: 4 perimeter walls and (optionally) a back panel.
// World axes: x = width, y = depth (into screen, front=0 → back=d), z = height (up).
// Origin convention matches the regular square box: front-bottom-left of the
// box is at (wx, 0, wzTop - dims.h).
function addCarcasBox(
  scene: THREE.Scene,
  dims: { w: number; h: number; d: number },
  wx: number,
  wzTop: number,
  mode: Exclude<CarcasMode, null>,
  shapeId?: string,
  faceLamColors?: Partial<Record<FaceKey3D, { in?: string; out?: string }>>,
) {
  const wallT = Math.max(
    0.012,
    Math.min(0.018, dims.w * 0.08, dims.h * 0.08, dims.d * 0.4),
  );

  function makeMat(c?: string) {
    return new THREE.MeshStandardMaterial({
      color: c ? new THREE.Color(c) : BASE_COLOR,
      roughness: 0.55,
    });
  }

  // For each wall, supply { outerIdx, innerIdx, face }; remaining sub-faces use base color
  function addWall(
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    face: FaceKey3D,
    outerIdx: number,
    innerIdx: number,
  ) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    const lc = faceLamColors?.[face];
    const mats = [0, 1, 2, 3, 4, 5].map((i) => {
      if (i === outerIdx) return makeMat(lc?.out);
      if (i === innerIdx) return makeMat(lc?.in);
      return makeMat();
    });
    const m = new THREE.Mesh(g, mats);
    m.position.set(px, py, pz);
    if (shapeId) m.userData.shapeId = shapeId;
    // Record the wall's identity so face clicks resolve to this wall regardless of
    // whether the user clicks the outer or inner surface. Without this, clicking
    // the inside of (e.g.) the left wall returns "right" via the surface normal,
    // and the laminate is applied to the wrong wall.
    m.userData.face = face;
    scene.add(m);
    addEdges(m, g);
  }

  const cx = wx + dims.w / 2;
  const cy = dims.d / 2;
  const cz = wzTop - dims.h / 2;

  // BoxGeometry materialIndex map: 0:+X right, 1:-X left, 2:+Y back, 3:-Y front, 4:+Z top, 5:-Z bottom
  // Left wall — outer face is -X (idx 1), inner face is +X (idx 0)
  addWall(wallT, dims.d, dims.h, wx + wallT / 2, cy, cz, "left", 1, 0);
  // Right wall — outer face is +X (idx 0), inner face is -X (idx 1)
  addWall(wallT, dims.d, dims.h, wx + dims.w - wallT / 2, cy, cz, "right", 0, 1);
  // Top wall — outer face is +Z (idx 4), inner face is -Z (idx 5)
  addWall(dims.w, dims.d, wallT, cx, cy, wzTop - wallT / 2, "top", 4, 5);
  // Bottom wall — outer face is -Z (idx 5), inner face is +Z (idx 4)
  addWall(dims.w, dims.d, wallT, cx, cy, wzTop - dims.h + wallT / 2, "bottom", 5, 4);

  if (mode === "paneling" || mode === "carcasWithBack") {
    // Back panel — outer face is +Y (idx 2), inner face is -Y (idx 3)
    addWall(dims.w, wallT, dims.h, cx, dims.d - wallT / 2, cz, "back", 2, 3);
  }

  if (mode === "paneling") {
    // Front panel — outer face is -Y (idx 3), inner face is +Y (idx 2)
    addWall(dims.w, wallT, dims.h, cx, wallT / 2, cz, "front", 3, 2);
  }
}

function addShutters(
  scene: THREE.Scene,
  shutters: Shutter3D[],
  shapes: Shape3D[],
  scale: number,
) {
  const byId: Record<string, Shape3D> = {};
  for (const s of shapes) byId[s.id] = s;
  for (const sh of shutters) {
    const boxes = sh.boxIds.map((id) => byId[id]).filter(Boolean) as Shape3D[];
    if (boxes.length === 0) continue;
    let minX = Infinity,
      maxX = -Infinity,
      minZBot = Infinity,
      maxZTop = -Infinity;
    for (const b of boxes) {
      const dims = worldDims(b);
      const wx = b.x / scale;
      const wzTop = -b.y / scale;
      minX = Math.min(minX, wx);
      maxX = Math.max(maxX, wx + dims.w);
      minZBot = Math.min(minZBot, wzTop - dims.h);
      maxZTop = Math.max(maxZTop, wzTop);
    }
    const totalW = maxX - minX;
    const totalH = maxZTop - minZBot;
    if (totalW <= 0 || totalH <= 0) continue;
    const t = Math.max(0.001, sh.thicknessM);
    const gap = 0.002;
    const dc = Math.max(1, Math.floor(sh.doorCount));
    const usableW = Math.max(0.001, totalW - gap * (dc - 1));
    const doorW = usableW / dc;
    const cz = (minZBot + maxZTop) / 2;
    const standoff = 0.5; // 500mm gap between cabinet front and shutter back
    const cy = -standoff - t / 2;
    const outMatColor = sh.outColor ? new THREE.Color(sh.outColor) : new THREE.Color(BASE_COLOR);
    const inMatColor = sh.inColor ? new THREE.Color(sh.inColor) : new THREE.Color(BASE_COLOR);
    const baseMatColor = new THREE.Color(BASE_COLOR);
    for (let i = 0; i < dc; i++) {
      const cx = minX + i * (doorW + gap) + doorW / 2;
      const geo = new THREE.BoxGeometry(doorW, t, totalH);
      // BoxGeometry materialIndex: 0:+X right, 1:-X left, 2:+Y back (toward cabinet), 3:-Y front (outside), 4:+Z top, 5:-Z bottom
      const mats = [0, 1, 2, 3, 4, 5].map((idx) => {
        let c = baseMatColor;
        if (idx === 3) c = outMatColor; // outside
        else if (idx === 2) c = inMatColor; // inside (toward cabinet interior)
        return new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 });
      });
      const m = new THREE.Mesh(geo, mats);
      m.position.set(cx, cy, cz);
      m.userData.shutterId = sh.id;
      scene.add(m);
      addEdges(m, geo);
    }
  }
}

function addLabel(scene: THREE.Scene, s: Shape3D, scale: number) {
  if (!s.label) return;
  const dims = worldDims(s);
  const wx = s.x / scale;
  const wzTop = -s.y / scale;

  const canvas = document.createElement("canvas");
  const padX = 24;
  const padY = 14;
  const fontPx = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.font = `600 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  const textWidth = ctx.measureText(s.label).width;
  canvas.width = Math.ceil(textWidth + padX * 2);
  canvas.height = fontPx + padY * 2;

  const c = canvas.getContext("2d");
  if (!c) return;
  c.fillStyle = "rgba(255,255,255,0.92)";
  roundRect(c, 0, 0, canvas.width, canvas.height, 16);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = "#0b2545";
  roundRect(c, 2, 2, canvas.width - 4, canvas.height - 4, 14);
  c.stroke();
  c.fillStyle = "#0b2545";
  c.font = `600 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  c.textBaseline = "middle";
  c.textAlign = "center";
  c.fillText(s.label, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const sprite = new THREE.Sprite(mat);
  const worldH = 0.32;
  const worldW = (canvas.width / canvas.height) * worldH;
  sprite.scale.set(worldW, worldH, 1);
  sprite.renderOrder = 999;

  // place at top-front of the shape
  const cxw = wx + dims.w / 2;
  const cyw = dims.d / 2;
  const topZ = wzTop;
  sprite.position.set(cxw, cyw, topZ + worldH * 0.7);
  scene.add(sprite);
}

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function addEdges(mesh: THREE.Mesh, geo: THREE.BufferGeometry) {
  const edges = new THREE.EdgesGeometry(geo);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: EDGE_COLOR }),
  );
  mesh.add(line);
}
