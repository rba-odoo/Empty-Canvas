import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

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
};

type Props = {
  shapes: Shape3D[];
  scalePxPerMeter: number;
  onClose: () => void;
};

const BASE_COLOR = 0x4f9cf9;
const EDGE_COLOR = 0x0b2545;
const DEFAULT_DEPTH = 0.6; // wardrobe depth fallback (m)
const LINE_THICK = 0.04;

export default function Canvas3D({ shapes, scalePxPerMeter, onClose }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);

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
    // lock vertical tilt — only azimuthal rotation around the up axis (Z)
    const polar = Math.PI / 2 - isoElev;
    controls.minPolarAngle = polar;
    controls.maxPolarAngle = polar;
    controls.enableDamping = true;
    controls.update();

    let raf = 0;
    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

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
        <button
          type="button"
          onClick={onClose}
          className="text-xs px-3 py-1 rounded border border-border hover:bg-muted text-foreground bg-background"
        >
          Close 3D
        </button>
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
    return { w, h, d: LINE_THICK };
  }
  return {
    w: Math.max(s.dimX, 0.1),
    h: Math.max(s.dimY, 0.1),
    d: Math.max(s.dimZ || DEFAULT_DEPTH, 0.05),
  };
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
    const mat = new THREE.MeshStandardMaterial({
      color: BASE_COLOR,
      roughness: 0.6,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx, 0, wzTop - h);
    addEdges(mesh, geo);
    scene.add(mesh);
    return;
  }

  if (s.kind === "line") {
    const geo = new THREE.BoxGeometry(dims.w, dims.d, dims.h);
    const mat = new THREE.MeshStandardMaterial({
      color: BASE_COLOR,
      roughness: 0.6,
    });
    const mesh = new THREE.Mesh(geo, mat);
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
  const geo = new THREE.BoxGeometry(dims.w, dims.d, dims.h);
  const mat = new THREE.MeshStandardMaterial({
    color: BASE_COLOR,
    roughness: 0.55,
    transparent: s.kind === "drawer",
    opacity: s.kind === "drawer" ? 0.85 : 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(wx + dims.w / 2, dims.d / 2, wzTop - dims.h / 2);
  scene.add(mesh);
  addEdges(mesh, geo);
}

function addEdges(mesh: THREE.Mesh, geo: THREE.BufferGeometry) {
  const edges = new THREE.EdgesGeometry(geo);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: EDGE_COLOR }),
  );
  mesh.add(line);
}
