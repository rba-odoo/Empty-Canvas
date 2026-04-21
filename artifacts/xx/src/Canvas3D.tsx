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

const COLORS = {
  square: 0x4f9cf9,
  triangle: 0xf08a4b,
  line: 0x6e7b8b,
  drawer: 0xa97cf2,
};

export default function Canvas3D({ shapes, scalePxPerMeter, onClose }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e1116);

    const camera = new THREE.PerspectiveCamera(
      55,
      width / height,
      0.05,
      1000,
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(8, 14, 6);
    scene.add(dir);

    // compute footprint bounds in meters
    const xs: number[] = [];
    const zs: number[] = [];
    shapes.forEach((s) => {
      const wx = s.x / scalePxPerMeter;
      const wz = s.y / scalePxPerMeter;
      const wPx = s.kind === "line" ? lineFootprint(s) : { w: s.dimX, d: s.dimY };
      xs.push(wx, wx + wPx.w);
      zs.push(wz, wz + wPx.d);
    });
    const minX = Math.min(0, ...xs);
    const maxX = Math.max(2, ...xs);
    const minZ = Math.min(0, ...zs);
    const maxZ = Math.max(2, ...zs);
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, 2);

    // floor / grid
    const gridSize = Math.ceil(span * 1.5);
    const grid = new THREE.GridHelper(gridSize, gridSize, 0x444444, 0x222a33);
    grid.position.set(cx, 0, cz);
    scene.add(grid);

    const floorGeo = new THREE.PlaneGeometry(gridSize, gridSize);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f26,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, -0.001, cz);
    scene.add(floor);

    // shapes
    shapes.forEach((s) => addShape(scene, s, scalePxPerMeter));

    camera.position.set(cx + span * 0.9, span * 1.1, cz + span * 1.3);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(cx, 0.5, cz);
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
      camera.aspect = w / h;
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

function lineFootprint(s: Shape3D) {
  const length = Math.max(s.dimX, 0.05);
  const thin = 0.04;
  const o = s.orientation ?? "h";
  return o === "h" ? { w: length, d: thin } : { w: thin, d: length };
}

function addShape(
  scene: THREE.Scene,
  s: Shape3D,
  scale: number,
) {
  const wx = s.x / scale;
  const wz = s.y / scale;
  const height = Math.max(s.dimZ || 0.5, 0.05);
  const color = COLORS[s.kind];

  if (s.kind === "triangle") {
    const w = Math.max(s.dimX, 0.1);
    const d = Math.max(s.dimY, 0.1);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(w, 0);
    shape.lineTo(w / 2, d);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx, 0, wz);
    addEdges(mesh, geo);
    scene.add(mesh);
    return;
  }

  if (s.kind === "line") {
    const fp = lineFootprint(s);
    const geo = new THREE.BoxGeometry(fp.w, height, fp.d);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx + fp.w / 2, height / 2, wz + fp.d / 2);
    if (s.rotation) {
      // rotate around the line's start corner about Y
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0, wz);
      mesh.position.set(fp.w / 2, height / 2, fp.d / 2);
      pivot.rotation.y = -(s.rotation * Math.PI) / 180;
      pivot.add(mesh);
      scene.add(pivot);
    } else {
      scene.add(mesh);
    }
    addEdges(mesh, geo);
    return;
  }

  // square / drawer → box
  const w = Math.max(s.dimX, 0.1);
  const d = Math.max(s.dimY, 0.1);
  const geo = new THREE.BoxGeometry(w, height, d);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    transparent: s.kind === "drawer",
    opacity: s.kind === "drawer" ? 0.85 : 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(wx + w / 2, height / 2, wz + d / 2);
  scene.add(mesh);
  addEdges(mesh, geo);
}

function addEdges(mesh: THREE.Mesh, geo: THREE.BufferGeometry) {
  const edges = new THREE.EdgesGeometry(geo);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x000000, opacity: 0.4, transparent: true }),
  );
  mesh.add(line);
}
