// 도장: 조명, 매트, 품새 선, 카메라
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createDojang, WALL } from './dojang.js';

function matTexture() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), N = 2, c = S / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    x.fillStyle = (i + j) % 2 ? '#3b67a8' : '#3561a1'; x.fillRect(i * c, j * c, c, c);
    x.strokeStyle = 'rgba(20,35,70,.4)'; x.lineWidth = 4; x.strokeRect(i * c, j * c, c, c);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function label(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d');
  x.font = '700 64px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#e6efe9'; x.fillText(text, 128, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.8 }));
  m.rotation.set(-Math.PI / 2, 0, 0); m.position.y = 0.006;
  return m;
}

export const VIEWS = {
  front: { ko: '앞에서', dir: [0.75, 0.5, 4.5] },
  back: { ko: '뒤에서 따라하기', dir: [0, 0.8, -4.6] },
  side: { ko: '옆에서', dir: [4.6, 0.5, 0.3] },
  top: { ko: '위에서', dir: [0, 6.2, -0.02] },
};

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(WALL); scene.fog = new THREE.Fog(WALL, 16, 34);
  scene.add(new THREE.HemisphereLight('#fbf5ea', '#8a6a4c', 1.55));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 2.2, bottom: -1.8, near: 0.5, far: 12 });
  const rim = new THREE.DirectionalLight('#d8ebff', 0.9);
  scene.add(sun, sun.target, rim, rim.target);

  const dojang = createDojang(scene);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true; scene.add(mat);
  const border = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 10.5), new THREE.MeshStandardMaterial({ color: '#b8362e', roughness: 0.95 }));
  border.rotation.x = -Math.PI / 2; border.position.y = -0.006; border.receiveShadow = true; scene.add(border);

  // 품새 선
  const guide = new THREE.Group(); scene.add(guide);
  const lineMat = new THREE.MeshBasicMaterial({ color: '#dfe9e2', transparent: true, opacity: 0.42, depthWrite: false });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), new THREE.MeshBasicMaterial({ color: '#f1d9a0', transparent: true, opacity: 0.9, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.005; scene.add(marker);

  const center = new THREE.Vector3();
  const start = label('시작'); start.position.z = -0.7;
  function setPath(lines) {
    guide.clear();
    const ends = lines.flatMap((l) => [l.a, l.b]).map(([x, z]) => new THREE.Vector3(x, 0, z));
    new THREE.Box3().setFromPoints(ends).getCenter(center);
    mat.position.set(center.x, 0, center.z); border.position.set(center.x, -0.006, center.z); dojang.room.position.set(center.x, 0, center.z);
    for (let i = 0; i < ends.length; i += 2) {
      const a = ends[i], b = ends[i + 1], len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.045, len), lineMat);
      m.position.set((a.x + b.x) / 2, 0.004, (a.z + b.z) / 2);
      m.rotation.set(-Math.PI / 2, 0, Math.atan2(b.x - a.x, b.z - a.z)); guide.add(m);
    }
    guide.add(start);
  }

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, enablePan: false, minDistance: 1.6, maxDistance: 9, maxPolarAngle: Math.PI * 0.495 });
  const focus = new THREE.Vector3(0, 0.95, 0); controls.target.copy(focus);
  let fly = null, zoom = 1, near = 1, goal = null; // near: 확대 버튼으로 바꾼 거리 배율

  function setView(name, instant) {
    const to = new THREE.Vector3(...VIEWS[name].dir).multiplyScalar(zoom * near);
    if (instant) { camera.position.copy(controls.target).add(to); controls.update(); fly = null; } else {
      fly = { from: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), to: new THREE.Spherical().setFromVector3(to), t: 0 };
      let d = fly.to.theta - fly.from.theta; d = Math.atan2(Math.sin(d), Math.cos(d)); fly.to.theta = fly.from.theta + d;
    }
  }
  controls.addEventListener('start', () => { fly = null; goal = null; });

  // 확대(+1) · 축소(-1): 보는 방향은 그대로 두고 거리만 부드럽게 바꾼다
  function zoomStep(dir) {
    const now = goal ?? camera.position.distanceTo(controls.target);
    goal = THREE.MathUtils.clamp(now * (dir > 0 ? 0.78 : 1 / 0.78), controls.minDistance, controls.maxDistance);
    near = THREE.MathUtils.clamp(near * (dir > 0 ? 0.78 : 1 / 0.78), 0.3, 2.2);
    if (fly) fly.to.radius = goal;
    return { canIn: goal > controls.minDistance + 0.01, canOut: goal < controls.maxDistance - 0.01 };
  }

  function follow(pelvis, dt, snap) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    const dx = (pelvis.x - controls.target.x) * k, dz = (pelvis.z - controls.target.z) * k;
    controls.target.x += dx; controls.target.z += dz; controls.target.y = focus.y;
    camera.position.x += dx; camera.position.z += dz;
    sun.target.position.set(pelvis.x, 0.6, pelvis.z); sun.position.set(pelvis.x + 2.6, 5.2, pelvis.z + 3.0);
    rim.target.position.copy(sun.target.position); rim.position.set(pelvis.x - 3, 3.2, pelvis.z - 4);
    marker.position.x = pelvis.x; marker.position.z = pelvis.z;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 0.7); const e = fly.t * fly.t * (3 - 2 * fly.t);
      const s = new THREE.Spherical(THREE.MathUtils.lerp(fly.from.radius, fly.to.radius, e), THREE.MathUtils.lerp(fly.from.phi, fly.to.phi, e), THREE.MathUtils.lerp(fly.from.theta, fly.to.theta, e));
      camera.position.setFromSpherical(s).add(controls.target); if (fly.t >= 1) fly = null;
    }
    if (goal != null && !fly) {
      const off = camera.position.clone().sub(controls.target), r = off.length(), nr = r + (goal - r) * (1 - Math.exp(-dt * 9));
      camera.position.copy(controls.target).add(off.multiplyScalar(nr / r)); if (Math.abs(goal - nr) < 0.005) goal = null;
    }
    controls.update();
    start.rotation.z = camera.position.z < controls.target.z ? Math.PI : 0; // 보는 쪽에서 바로 읽히게
  }

  function resize(w, h) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    zoom = Math.max(1, 0.95 / camera.aspect);
  }
  return { renderer, scene, camera, controls, setPath, setView, zoomStep, follow, resize, render: () => renderer.render(scene, camera) };
}
