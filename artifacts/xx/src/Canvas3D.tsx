import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Shape3D = {
  id: string;
  kind: "square" | "triangle" | "line" | "drawer";
  x: number; // px (top-left)
  y: number; // px (top-left)
  dimX: number; // m
  dimY: number; // m
  dimZ: number; // m
  orientation?: "h" | "v";
  rotation?: number; // line only, deg
};

type Props = {
  shapes: Shape3D[];
  scalePxPerMeter: number;
  onClose: () => void;
};

const BASE_COLOR = 0x4f9cf9;
const COLORS = {
  square: BASE_COLOR,
  triangle: BASE_COLOR,
  line: BASE_COLOR,
  drawer: BASE_COLOR,
};
const EDGE_COLOR = 0x0b2545;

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
    const initialFrustum = 6;
    const camera = new THREE.OrthographicCamera(
      -initialFrustum * aspect,
      initialFrustum * aspect,
      initialFrustum,
      -initialFrustum,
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

    // bounds in meters (XY footprint)
    const xs: number[] = [];
    const ys: number[] = [];
    shapes.forEach((s) => {
      const wx = s.x / scalePxPerMeter;
      const wy = -s.y / scalePxPerMeter; // canvas Y down → world Y up
      const fp = footprint(s);
      xs.push(wx, wx + fp.w);
      ys.push(wy - fp.d, wy);
    });
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 2;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxY = ys.length ? Math.max(...ys) : 2;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const span = Math.max(maxX - minX, maxY - minY, 2);

    shapes.forEach((s) => addShape(scene, s, scalePxPerMeter));

    // classic isometric: azimuth 45°, elevation ~35.264° (atan(1/√2))
    const isoDist = span * 2.5;
    const isoElev = Math.atan(1 / Math.SQRT2);
    const isoAz = Math.PI / 4;
    camera.position.set(
      cx + isoDist * Math.cos(isoElev) * Math.cos(isoAz),
      cy + isoDist * Math.cos(isoElev) * Math.sin(isoAz) * -1,
      isoDist * Math.sin(isoElev),
    );
    // size frustum to fit content
    const frustum = Math.max(span * 0.75, 1.5);
    camera.left = -frustum * aspect;
    camera.right = frustum * aspect;
    camera.top = frustum;
    camera.bottom = -frustum;
    camera.updateProjectionMatrix();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(cx, cy, 0.5);
    controls.update();
    controls.enableDamping = true;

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
    <div className="absolute inset-0 z-30 bg-[#0e1116] flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-card/80">
        <span className="text-xs uppercase tracking-wider text-muted-foreground">
          3D Preview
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

function footprint(s: Shape3D) {
  if (s.kind === "line") {
    const length = Math.max(s.dimX, 0.05);
    const thin = 0.04;
    const o = s.orientation ?? "h";
    return o === "h" ? { w: length, d: thin } : { w: thin, d: length };
  }
  return { w: Math.max(s.dimX, 0.1), d: Math.max(s.dimY, 0.1) };
}

function addShape(scene: THREE.Scene, s: Shape3D, scale: number) {
  const wx = s.x / scale;
  const wy = -s.y / scale;
  const height = Math.max(s.dimZ || 0.5, 0.05);
  const color = COLORS[s.kind];
  const fp = footprint(s);

  if (s.kind === "triangle") {
    const w = Math.max(s.dimX, 0.1);
    const d = Math.max(s.dimY, 0.1);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(w, 0);
    shape.lineTo(w / 2, -d);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    });
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx, wy, 0);
    addEdges(mesh, geo);
    scene.add(mesh);
    return;
  }

  if (s.kind === "line") {
    const geo = new THREE.BoxGeometry(fp.w, fp.d, height);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mat);
    if (s.rotation) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, 0);
      mesh.position.set(fp.w / 2, -fp.d / 2, height / 2);
      pivot.rotation.z = -(s.rotation * Math.PI) / 180;
      pivot.add(mesh);
      addEdges(mesh, geo);
      scene.add(pivot);
    } else {
      mesh.position.set(wx + fp.w / 2, wy - fp.d / 2, height / 2);
      addEdges(mesh, geo);
      scene.add(mesh);
    }
    return;
  }

  // square / drawer → box; XY footprint, Z up
  const geo = new THREE.BoxGeometry(fp.w, fp.d, height);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    transparent: s.kind === "drawer",
    opacity: s.kind === "drawer" ? 0.85 : 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(wx + fp.w / 2, wy - fp.d / 2, height / 2);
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
