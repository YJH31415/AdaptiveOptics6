import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type Props = { values: Float64Array; title: string; unit: string };

export default function Surface3D({ values, title, unit }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      el.innerHTML = '<p class="webgl-warning">이 브라우저에서는 WebGL을 사용할 수 없습니다.</p>';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth, 250);
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / 250, 0.1, 100);
    camera.position.set(1.7, 1.45, 2.1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 1.5;
    controls.maxDistance = 5;
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(2, 3, 2); scene.add(light);

    const segments = 40;
    const geometry = new THREE.PlaneGeometry(2, 2, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({ color: title.includes('거울') ? 0x54c6b2 : 0x5688df, roughness: 0.48, metalness: 0.12, side: THREE.DoubleSide, wireframe: false });
    const mesh = new THREE.Mesh(geometry, material);
    meshRef.current = mesh;
    scene.add(mesh);
    const grid = new THREE.GridHelper(2, 10, 0x44617e, 0x26384c);
    grid.position.y = -0.18; scene.add(grid);
    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();
    const resize = () => {
      if (!host.current) return;
      const w = host.current.clientWidth;
      renderer.setSize(w, 250);
      camera.aspect = w / 250; camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); controls.dispose();
      geometry.dispose(); material.dispose(); renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      meshRef.current = null; rendererRef.current = null;
    };
  }, [title]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const side = Math.round(Math.sqrt(values.length));
    let max = 0;
    for (let i = 0; i < values.length; i++) max = Math.max(max, Math.abs(values[i]));
    const scale = max > 0 ? 0.42 / max : 1;
    for (let iy = 0; iy <= 40; iy++) for (let ix = 0; ix <= 40; ix++) {
      const sx = Math.min(side - 1, Math.round(ix / 40 * (side - 1)));
      const sy = Math.min(side - 1, Math.round(iy / 40 * (side - 1)));
      const value = values[sy * side + sx] ?? 0;
      position.setY(iy * 41 + ix, value * scale);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }, [values]);

  return <div className="surface-wrap"><div className="surface-caption"><strong>{title}</strong><span>표면 높이 정규화 · {unit}</span></div><div className="surface-canvas" ref={host} /></div>;
}