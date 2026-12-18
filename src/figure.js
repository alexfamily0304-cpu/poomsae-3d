// 도복을 입은 3D 수련생. 매 프레임 관절 위치에 맞춰 소매·바지·몸통 천을 다시 만든다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BODY, SIGN } from './rig.js';

const { Vector3, Quaternion } = THREE;
const SIDES = ['L', 'R'];
const a = new Vector3(), b = new Vector3(), c = new Vector3(), tan = new Vector3(), bin = new Vector3(), n = new Vector3();
const q = new Quaternion();
const lerp = (x, y, t) => x + (y - x) * t;

// [위치 0..1, 반지름] 목록을 부드러운 곡선으로 잇는다(3차 에르미트)
function profile(pts) {
  const m = pts.map((p, i) => {
    const l = pts[Math.max(0, i - 1)], r = pts[Math.min(pts.length - 1, i + 1)];
    return (r[1] - l[1]) / (r[0] - l[0]);
  });
  return (u) => {
    if (u <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) {
      const w = pts[i][0] - pts[i - 1][0], t = (u - pts[i - 1][0]) / w, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * pts[i - 1][1] + (t3 - 2 * t2 + t) * w * m[i - 1] + (3 * t2 - 2 * t3) * pts[i][1] + (t3 - t2) * w * m[i];
    }
    return pts[pts.length - 1][1];
  };
}

/** 두 마디를 따라 굽는 통(소매, 바지, 피부) */
class Limb {
  constructor(mat, l1, l2, radius, { from = 0, to = 1, bend = 0.09, rings = 30, segs = 20, fold = 0 } = {}) {
    Object.assign(this, { l1, l2, radius, from, to, bend, rings, segs, fold });
    const g = this.geo = new THREE.BufferGeometry();
    const count = (rings + 1) * (segs + 1);
    this.pos = new Float32Array(count * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const p = i * (segs + 1) + j;
      idx.push(p, p + 1, p + segs + 1, p + 1, p + segs + 2, p + segs + 1);
    }
    g.setIndex(idx);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.nor = g.attributes.normal.array;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  update(bone) {
    const { l1, l2, rings, segs, bend, pos, nor } = this, total = l1 + l2;
    const { root: A, mid: B, end: C, normal: N } = bone;
    const d1 = a.subVectors(B, A).normalize(), d2 = b.subVectors(C, B).normalize();
    const flex = 1 - Math.max(0, d1.dot(d2));
    let o = 0;
    for (let i = 0; i <= rings; i++) {
      const u = lerp(this.from, this.to, i / rings), s = u * total - l1;
      if (s <= -bend) { c.copy(B).addScaledVector(d1, s); tan.copy(d1); }
      else if (s >= bend) { c.copy(B).addScaledVector(d2, s); tan.copy(d2); }
      else {
        const t = (s + bend) / (2 * bend);
        c.copy(B).addScaledVector(d1, -bend * (1 - t) ** 2).addScaledVector(d2, bend * t * t);
        tan.copy(d1).lerp(d2, t).normalize();
      }
      bin.crossVectors(tan, N).normalize();
      let r = this.radius(u);
      // 굽힌 관절 안쪽과 끝단의 천 주름
      const crease = this.fold * Math.exp(-((s / 0.1) ** 2)) * flex;
      const r1 = this.radius(Math.min(1, u + 0.01)), slope = -(r1 - r) / (0.01 * total);
      for (let j = 0; j <= segs; j++) {
        const th = (j / segs) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
        const w = this.fold ? 1 + this.fold * 0.09 * Math.sin(th * 3 + u * 9) * u + crease * 0.5 * Math.sin(u * 95) * 0.35 : 1;
        const x = N.x * cs + bin.x * sn, y = N.y * cs + bin.y * sn, z = N.z * cs + bin.z * sn;
        pos[o] = c.x + x * r * w; pos[o + 1] = c.y + y * r * w; pos[o + 2] = c.z + z * r * w;
        n.set(x + tan.x * slope, y + tan.y * slope, z + tan.z * slope).normalize();
        nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
        o += 3;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    if (this.fold) this.geo.computeVertexNormals(); else this.geo.attributes.normal.needsUpdate = true;
  }
}

function uniformTexture(base = '#ffffff', ink = '#2c3440') {
  const W = 2048, H = 1024, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  // u: 0.25 = 정면, 0.75 = 등. v: 0 = 허리 아래, 1 = 목
  const fx = W * 0.25, top = 0, tip = H * 0.36, half = W * 0.115;
  x.fillStyle = '#d9a281';
  x.beginPath(); x.moveTo(fx - half, top); x.lineTo(fx, tip); x.lineTo(fx + half, top); x.fill();
  x.lineJoin = 'miter'; x.lineWidth = 34; x.strokeStyle = ink;
  x.beginPath(); x.moveTo(fx - half - 8, top - 10); x.lineTo(fx, tip + 6); x.lineTo(fx + half + 8, top - 10); x.stroke();
  // 등판 글씨
  x.save(); x.translate(W * 0.75, H * 0.40); x.scale(1, 0.92);
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '800 118px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  x.fillText('태권도', 0, 0); x.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** 골반에서 목까지의 몸통 천 */
class Torso {
  constructor(mat) {
    this.rings = 36; this.segs = 48;
    const { rings, segs } = this, count = (rings + 1) * (segs + 1);
    this.rx = profile([[0, 0.158], [0.22, 0.146], [0.55, 0.172], [0.74, 0.190], [0.85, 0.186], [0.93, 0.128], [0.975, 0.078], [1, 0.064]]);
    this.rz = profile([[0, 0.122], [0.22, 0.110], [0.55, 0.126], [0.74, 0.122], [0.85, 0.102], [0.93, 0.082], [0.975, 0.070], [1, 0.060]]);
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2), idx = [];
    for (let i = 0, o = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) { uv[o++] = j / segs; uv[o++] = i / rings; }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const p = i * (segs + 1) + j; idx.push(p, p + 1, p + segs + 1, p + 1, p + segs + 2, p + segs + 1);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  // 척추 위 v(0..1) 지점의 중심과 방향
  frame(rig, v, outP, outQ) {
    const e = v < 0.12 ? 0 : v > 0.7 ? 1 : ((v - 0.12) / 0.58) ** 2 * (3 - 2 * (v - 0.12) / 0.58);
    outQ.copy(rig.pelvisQ).slerp(rig.chestQ, e);
    const L = 0.56 * v;
    if (L < BODY.spineLow) outP.set(0, L, 0).applyQuaternion(rig.pelvisQ).add(rig.pelvis);
    else outP.set(0, L - BODY.spineLow, 0).applyQuaternion(rig.chestQ).add(rig.chest);
  }
  update(rig) {
    const { rings, segs, pos } = this;
    let o = 0;
    for (let i = 0; i <= rings; i++) {
      const v = i / rings;
      this.frame(rig, v, c, q);
      const rx = this.rx(v), rz = this.rz(v);
      for (let j = 0; j <= segs; j++) {
        // j/segs = 0.25 → 정면(+z), 0 → 왼쪽(+x)... 글씨가 거울상이 되지 않게 방향을 맞춘다
        const th = (j / segs) * Math.PI * 2;
        a.set(-Math.cos(th) * rx, 0, Math.sin(th) * rz).applyQuaternion(q);
        pos[o++] = c.x + a.x; pos[o++] = c.y + a.y; pos[o++] = c.z + a.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    // 이음매 법선 맞추기
    const nr = this.geo.attributes.normal.array;
    for (let i = 0; i <= rings; i++) {
      const p = i * (segs + 1) * 3, e = p + segs * 3;
      for (let k = 0; k < 3; k++) { const m = (nr[p + k] + nr[e + k]) / 2; nr[p + k] = nr[e + k] = m; }
    }
  }
}

/** 띠 아래 저고리 자락: 왼쪽 절반은 왼 허벅지, 오른쪽 절반은 오른 허벅지를 따라간다 */
class Skirt {
  constructor(mat) {
    this.rings = 12; this.segs = 48;
    const { rings, segs } = this, count = (rings + 1) * (segs + 1), g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    const idx = [];
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const p = i * (segs + 1) + j; idx.push(p, p + segs + 1, p + 1, p + 1, p + segs + 1, p + segs + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.tq = { L: new Quaternion(), R: new Quaternion() };
  }
  update(rig) {
    const { rings, segs, pos, tq } = this, inv = q.copy(rig.pelvisQ).invert();
    const seg = {};
    for (const s of SIDES) {
      const l = rig.leg[s];
      a.subVectors(l.mid, l.root).normalize().applyQuaternion(inv);
      tq[s].setFromUnitVectors(b.set(0, -1, 0), a);
      seg[s] = { r: a.clone().multiplyScalar(BODY.thigh), o: new Vector3(SIGN[s] * BODY.hipW, 0, 0) };
    }
    let o = 0;
    for (let i = 0; i <= rings; i++) {
      const v = i / rings, y = lerp(0.085, -0.19, v);
      const rx = lerp(0.152, 0.205, v ** 0.8), rz = lerp(0.116, 0.158, v ** 0.8);
      for (let j = 0; j <= segs; j++) {
        const th = (j / segs) * Math.PI * 2;
        const x = -Math.cos(th) * rx, z = Math.sin(th) * rz;
        c.set(0, 0, 0);
        const side = Math.max(0, Math.min(1, 0.5 + x / 0.16)); // 1 = 왼쪽
        const w = Math.min(1, Math.max(0, (0.06 - y) / 0.2)) ** 1.1 * 0.82;
        for (const s of SIDES) {
          const k = s === 'L' ? side : 1 - side;
          a.set(x, y, z).sub(seg[s].o).applyQuaternion(tq[s]).add(seg[s].o);
          c.addScaledVector(a, k * w);
        }
        c.addScaledVector(b.set(x, y, z), 1 - w);
        // 허벅지가 천을 뚫지 않게 밀어낸다
        for (const s of SIDES) {
          a.subVectors(c, seg[s].o);
          const t = Math.max(0.12, Math.min(1, a.dot(seg[s].r) / seg[s].r.lengthSq()));
          a.addScaledVector(seg[s].r, -t);
          const d = a.length(), R = 0.104 - 0.014 * t;
          if (d < R && d > 1e-4) c.addScaledVector(a, (R - d) / d);
        }
        c.applyQuaternion(rig.pelvisQ).add(rig.pelvis);
        pos[o++] = c.x; pos[o++] = c.y; pos[o++] = c.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

function sphere(mat, r, sx = 1, sy = 1, sz = 1, seg = 24) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), mat);
  m.scale.set(sx, sy, sz); m.castShadow = true; return m;
}
function capsule(mat, r, len) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 10), mat); m.castShadow = true; return m; }
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

// 손: z = 손끝, y = 손등, x = 엄지 쪽(오른손 기준. 왼손은 뒤집는다)
function makeHand(skin, crease) {
  const root = new THREE.Group(), fist = new THREE.Group(), palm = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.062, 0.078, 4, 0.024), skin);
  body.castShadow = true; fist.add(at(body, 0, 0, 0.048));
  for (let i = 0; i < 4; i++) {
    const f = capsule(skin, 0.0125, 0.034); fist.add(at(f, 0.03 - i * 0.02, -0.004, 0.088));
    const g = capsule(skin, 0.0115, 0.03); g.rotation.x = Math.PI / 2; fist.add(at(g, 0.03 - i * 0.02, -0.032, 0.066));
  }
  const th = capsule(skin, 0.0135, 0.045); th.rotation.z = Math.PI / 2 - 0.2; th.rotation.y = 0.35; fist.add(at(th, 0.02, -0.036, 0.082));

  const p = new THREE.Mesh(new RoundedBoxGeometry(0.078, 0.028, 0.092, 4, 0.013), skin);
  p.castShadow = true; palm.add(at(p, 0, 0, 0.05));
  [0.062, 0.07, 0.066, 0.052].forEach((len, i) => {
    const f = capsule(skin, 0.0105, len); f.rotation.x = Math.PI / 2 + 0.08; palm.add(at(f, 0.0285 - i * 0.019, -0.002, 0.095 + len / 2));
  });
  const t2 = capsule(skin, 0.012, 0.042); t2.rotation.x = Math.PI / 2; t2.rotation.z = -0.35; palm.add(at(t2, 0.036, -0.014, 0.078));
  root.add(fist, palm, sphere(skin, 0.033, 1, 0.85, 1, 16));
  return { root, fist, palm };
}

function makeFoot(skin) {
  const g = new THREE.Group();
  g.add(
    at(sphere(skin, 0.04, 0.95, 1, 1.05), 0, -0.042, -0.038),
    at(sphere(skin, 0.045, 0.88, 1.15, 1.1), 0, -0.018, 0.005),
    at(sphere(skin, 0.05, 0.84, 0.72, 1.75), 0, -0.04, 0.055),
    at(sphere(skin, 0.05, 0.98, 0.5, 0.95), 0, -0.056, 0.118),
  );
  [[0.033, 0.0165, 0.168], [0.013, 0.0125, 0.172], [-0.005, 0.012, 0.167], [-0.021, 0.011, 0.159], [-0.036, 0.0105, 0.148]]
    .forEach(([x, r, z]) => g.add(at(sphere(skin, r, 1, 0.85, 1.5, 14), x, -0.08 + r * 0.9, z)));
  return g;
}

// 머리: 구 하나를 턱 쪽으로 좁혀 이음새 없이 만든다. 이목구비는 그 표면 위에 놓는다
const HEAD = { x: 0.092, y: 0.123, z: 0.1, cy: 0.112 };
const taperX = (uy) => (uy < 0 ? 1 - 0.30 * (-uy) ** 1.6 : 1);
const taperZ = (uy, front) => (uy < 0 ? 1 - (front ? 0.06 : 0.34) * (-uy) ** 1.3 : 1);
const faceZ = (x, y) => {
  const uy = (y - HEAD.cy) / HEAD.y, ux = x / (HEAD.x * taperX(uy));
  return HEAD.z * taperZ(uy, true) * Math.sqrt(Math.max(0, 1 - uy * uy - ux * ux));
};
function headGeometry(scale) {
  const g = new THREE.SphereGeometry(1, 96, 72), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = scale(x, y, z);
    p.setXYZ(i, x * HEAD.x * taperX(y) * k, y * HEAD.y * k + HEAD.cy, z * HEAD.z * taperZ(y, z > 0) * k);
  }
  g.computeVertexNormals(); return g;
}
function makeHead(skin) {
  const g = new THREE.Group();
  const hair = new THREE.MeshStandardMaterial({ color: '#211d1f', roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#201b1b', roughness: 0.3 });
  const lip = new THREE.MeshStandardMaterial({ color: '#b0644f', roughness: 0.8 });
  const face = new THREE.Mesh(headGeometry(() => 1), skin); face.castShadow = true;
  // 머리카락: 머리선 위쪽만 피부 밖으로 부풀고 아래는 피부 속에 숨는다
  const hairline = (x, z) => {
    const a = Math.abs(Math.atan2(x, z)); // 0 = 정면, π = 뒤
    const pts = [[0, 0.50], [0.75, 0.46], [1.05, 0.22], [1.3, -0.08], [1.5, 0.04], [1.75, 0.06], [2.1, -0.35], [Math.PI, -0.55]];
    for (let i = 1; i < pts.length; i++) if (a <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (a - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
    return -0.55;
  };
  const cap = new THREE.Mesh(headGeometry((x, y, z) => {
    const t = Math.max(0, Math.min(1, (y - hairline(x, z) + 0.05) / 0.09));
    return 0.95 + 0.125 * t * t * (3 - 2 * t);
  }), hair); cap.castShadow = true;
  g.add(face, cap);
  for (const s of [-1, 1]) {
    g.add(at(sphere(skin, 0.021, 0.5, 1.15, 0.8, 18), s * 0.0905, 0.104, -0.004));
    const eye = sphere(dark, 0.0098, 0.95, 1.2, 0.5, 20); g.add(at(eye, s * 0.034, 0.112, faceZ(0.034, 0.112)));
    const brow = capsule(hair, 0.0034, 0.022); brow.rotation.set(0, s * 0.42, Math.PI / 2 + s * 0.07, 'YXZ');
    g.add(at(brow, s * 0.036, 0.137, faceZ(0.036, 0.137)));
  }
  g.add(at(sphere(skin, 0.0115, 0.95, 1.15, 1.1, 18), 0, 0.088, faceZ(0, 0.088) + 0.002));
  const mouth = capsule(lip, 0.0028, 0.02); mouth.rotation.z = Math.PI / 2; g.add(at(mouth, 0, 0.058, faceZ(0, 0.058) - 0.0005));
  return g;
}

export class Figure {
  constructor() {
    this.group = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: '#f7f4ec', roughness: 0.92, side: THREE.DoubleSide });
    const top = new THREE.MeshStandardMaterial({ color: '#f7f4ec', roughness: 0.92, map: uniformTexture(), side: THREE.DoubleSide });
    this.cloth = cloth; this.top = top; this.maps = { white: top.map };
    const skin = new THREE.MeshStandardMaterial({ color: '#dda988', roughness: 0.62 });
    // 띠 색: 폭 방향 무늬. 줄이 가늘어 멀리서도 깜빡이지 않게 밉맵을 쓴다
    this.beltMap = new THREE.DataTexture(new Uint8Array(64 * 64 * 4).fill(255), 64, 64);
    Object.assign(this.beltMap, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
    this.beltMat = new THREE.MeshStandardMaterial({ map: this.beltMap, roughness: 0.8, side: THREE.DoubleSide });

    const sleeve = profile([[0, 0.066], [0.1, 0.07], [0.3, 0.064], [0.52, 0.058], [0.75, 0.06], [1, 0.072]]);
    const fore = profile([[0, 0.044], [0.55, 0.039], [0.7, 0.038], [1, 0.028]]);
    const pants = profile([[0, 0.098], [0.12, 0.101], [0.35, 0.088], [0.5, 0.077], [0.7, 0.078], [1, 0.094]]);
    const shin = profile([[0, 0.06], [0.5, 0.05], [0.68, 0.054], [0.9, 0.037], [1, 0.036]]);
    this.limbs = [];
    for (const s of SIDES) {
      this.limbs.push([s, 'arm', new Limb(cloth, BODY.upper, BODY.fore, sleeve, { from: -0.02, to: 0.87, fold: 0.55 })]);
      this.limbs.push([s, 'arm', new Limb(skin, BODY.upper, BODY.fore, fore, { from: 0.6, to: 1, rings: 14, segs: 14, bend: 0.06 })]);
      this.limbs.push([s, 'leg', new Limb(cloth, BODY.thigh, BODY.shin, pants, { from: -0.01, to: 0.9, bend: 0.12, fold: 0.6, segs: 24 })]);
      this.limbs.push([s, 'leg', new Limb(skin, BODY.thigh, BODY.shin, shin, { from: 0.62, to: 1, rings: 14, segs: 14 })]);
    }
    for (const [, , l] of this.limbs) this.group.add(l.mesh);
    this.torso = new Torso(top); this.skirt = new Skirt(cloth);
    this.group.add(this.torso.mesh, this.skirt.mesh);

    this.caps = {}; this.hips = {}; this.hands = {}; this.feet = {};
    for (const s of SIDES) {
      this.caps[s] = sphere(cloth, 0.0675, 1, 1, 1, 24);
      this.hips[s] = sphere(cloth, 0.098, 1, 1, 1, 24);
      this.hands[s] = makeHand(skin);
      if (s === 'L') this.hands[s].root.scale.x = -1;
      this.feet[s] = makeFoot(skin);
      if (s === 'R') this.feet[s].scale.x = 1; else this.feet[s].scale.x = -1;
      this.group.add(this.caps[s], this.hips[s], this.hands[s].root, this.feet[s]);
    }
    this.head = makeHead(skin);
    this.neck = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.058, 0.13, 24), skin); this.neck.castShadow = true;
    this.group.add(this.head, this.neck);

    // 띠
    this.belt = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.044, 56, 1, true), this.beltMat);
    band.scale.set(0.162, 1, 0.126); band.castShadow = true;
    const knot = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.042, 0.032, 3, 0.012), this.beltMat); knot.position.set(0, 0, 0.134); knot.castShadow = true;
    this.belt.add(band, knot); this.group.add(this.belt);
    this.tails = [-1, 1].map((s) => this.makeTail(s));
  }

  makeTail(side) {
    const N = 7, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), idx = [];
    for (let i = 0; i < N - 1; i++) { const p = i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: N * 4 }, (_, i) => (i % 4 === 3 ? 1 : 0)), 2));
    const mesh = new THREE.Mesh(geo, this.beltMat); mesh.castShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
    return { side, N, geo, pos, p: Array.from({ length: N }, () => new Vector3()), o: Array.from({ length: N }, () => new Vector3()), ready: false };
  }

  updateTails(rig, dt) {
    const L = 0.046, front = new Vector3(0, 0, 1).applyQuaternion(rig.pelvisQ), right = new Vector3(1, 0, 0).applyQuaternion(rig.pelvisQ), up = new Vector3(0, 1, 0).applyQuaternion(rig.pelvisQ);
    for (const T of this.tails) {
      const root = new Vector3(T.side * 0.014, 0.065, 0.146).applyQuaternion(rig.pelvisQ).add(rig.pelvis);
      const jump = !T.ready || root.distanceTo(T.p[0]) > 0.25 || dt <= 0 || dt > 0.1;
      if (jump) for (let i = 0; i < T.N; i++) { T.p[i].copy(root).addScaledVector(right, T.side * 0.012 * i).addScaledVector(front, 0.004 * i); T.p[i].y -= L * i; T.o[i].copy(T.p[i]); }
      T.ready = true;
      const iters = jump ? 30 : 1, step = jump ? 1 / 60 : dt;
      for (let k = 0; k < iters; k++) {
        for (let i = 1; i < T.N; i++) {
          a.subVectors(T.p[i], T.o[i]).multiplyScalar(jump ? 0.6 : 0.93); T.o[i].copy(T.p[i]);
          T.p[i].add(a); T.p[i].y -= 9.8 * step * step;
        }
        for (let r = 0; r < 6; r++) {
          T.p[0].copy(root);
          for (let i = 1; i < T.N; i++) {
            a.subVectors(T.p[i], T.p[i - 1]); const d = a.length() || 1e-4, f = (d - L) / d;
            if (i > 1) { T.p[i - 1].addScaledVector(a, f * 0.5); T.p[i].addScaledVector(a, -f * 0.5); } else T.p[i].addScaledVector(a, -f);
            for (const s of SIDES) { // 허벅지와 몸 앞면 밖으로
              const l = rig.leg[s]; b.subVectors(l.mid, l.root); c.subVectors(T.p[i], l.root);
              const t = Math.max(0, Math.min(1, c.dot(b) / b.lengthSq())); c.addScaledVector(b, -t);
              const dd = c.length(); if (dd < 0.118 && dd > 1e-4) T.p[i].addScaledVector(c, (0.118 - dd) / dd);
            }
            c.subVectors(T.p[i], rig.pelvis); const z = c.dot(front);
            const drop = Math.max(0, Math.min(1, (0.085 - c.dot(up)) / 0.275)), min = Math.max(0.148, lerp(0.116, 0.158, drop ** 0.8) + 0.016); // 저고리 자락 바깥
            if (z < min) T.p[i].addScaledVector(front, min - z);
          }
        }
      }
      for (let i = 0; i < T.N; i++) {
        const w = 0.017;
        for (const [k, sg] of [[0, -1], [1, 1]]) {
          const o = (i * 2 + k) * 3;
          T.pos[o] = T.p[i].x + right.x * w * sg; T.pos[o + 1] = T.p[i].y + right.y * w * sg; T.pos[o + 2] = T.p[i].z + right.z * w * sg;
        }
      }
      T.geo.attributes.position.needsUpdate = true; T.geo.computeVertexNormals();
    }
  }

  setDobok(kind = 'white') { // white·black·green·orange. 색 도복은 깃과 등판 글씨가 밝다
    const color = { white: '#f7f4ec', black: '#1e1e23', green: '#2f8a4e', orange: '#e8792b' }[kind] || '#f7f4ec';
    this.maps.light ||= uniformTexture('#ffffff', '#f2efe6');
    this.cloth.color.set(color); this.top.color.set(color);
    this.top.map = kind === 'white' ? this.maps.white : this.maps.light; this.top.needsUpdate = true;
  }

  setBelt([base, stripe = base], half) { // half: 위·아래 반반인 품띠
    const rgb = [base, stripe].map((c) => { const h = new THREE.Color(c).getHex(THREE.SRGBColorSpace); return [h >> 16, (h >> 8) & 255, h & 255, 255]; });
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) this.beltMap.image.data.set(rgb[(half ? y < 32 : Math.abs(y - 31.5) < 5.5) ? 1 : 0], (y * 64 + x) * 4); // 폭의 약 17%
    this.beltMap.needsUpdate = true;
  }

  update(rig, dt = 0) {
    for (const [s, kind, l] of this.limbs) l.update(rig[kind][s]);
    this.torso.update(rig); this.skirt.update(rig);
    for (const s of SIDES) {
      this.caps[s].position.copy(rig.arm[s].root); this.hips[s].position.copy(rig.leg[s].root);
      const H = this.hands[s];
      H.root.position.copy(rig.arm[s].end); H.root.quaternion.copy(rig.handQ[s]);
      const op = rig.open[s];
      H.fist.visible = op < 0.5; H.palm.visible = op >= 0.5;
      this.feet[s].position.copy(rig.leg[s].end); this.feet[s].quaternion.copy(rig.footQ[s]);
    }
    this.torso.frame(rig, 0.15, this.belt.position, this.belt.quaternion);
    this.neck.position.set(0, 0.10, 0.004).applyQuaternion(rig.chestQ).add(rig.shoulders); this.neck.quaternion.copy(rig.chestQ);
    this.head.position.set(0, 0.102, 0.010).applyQuaternion(rig.chestQ).add(rig.shoulders);
    this.head.quaternion.copy(rig.headQ);
    this.updateTails(rig, dt);
  }
}
