// 동작 데이터를 시간축 위의 키프레임으로 바꾼다.
// 발은 디딤발을 기준으로 다음 위치를 계산하므로 미끄러지지 않는다.
import { Vector3, Quaternion } from 'three';
import { STANCES, TECHNIQUES, KICKS, KNEE_LIFT, ME_BAKKAT_ARMS, HINGE_ARMS, OESAN_KICK_ARMS, SIT_ARMS } from './techniques.js';
import { BODY, SIGN, yawQ, basisQ } from './rig.js';

const D2R = Math.PI / 180;
const DIR = { F: 0, L: 90, B: 180, R: -90, FL: 45, FR: -45, BL: 135, BR: -135 }; // 대각선은 비각에서 쓴다
const other = (s) => (s === 'L' ? 'R' : 'L');
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

const EASE = {
  inOut: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - (1 - t) ** 2.2,
  in: (t) => t ** 1.7,
  snap: (t) => { const e = t ** 1.9; return e * (1.12 - 0.12 * e); }, // 끝으로 갈수록 빨라져 딱 멈춘다
  linear: (t) => t,
};

const lerp = (a, b, t) => a + (b - a) * t;

// ── 트랙: 시간순 구간 목록. 어느 시각이든 바로 계산할 수 있다 ──
class Track {
  constructor(initial, mix) { this.segs = []; this.initial = initial; this.mix = mix; }
  at(t) {
    const s = this.segs;
    let lo = 0, hi = s.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m].t0 <= t) { i = m; lo = m + 1; } else hi = m - 1; }
    if (i < 0) return this.initial;
    const g = s[i];
    if (t >= g.t1) return g.to;
    const u = (t - g.t0) / (g.t1 - g.t0);
    return this.mix(g.from, g.to, EASE[g.ease](u), u, g.opt);
  }
  add(t0, t1, to, ease = 'inOut', opt) { this.segs.push({ t0, t1, from: this.at(t0), to, ease, opt }); }
  get last() { return this.segs.length ? this.segs[this.segs.length - 1].to : this.initial; }
}

const mixNum = (a, b, e) => lerp(a, b, e);
const mixVec = (a, b, e) => a.clone().lerp(b, e);

// 방향 벡터 보간: 정반대면 몸 안쪽을 거쳐 돈다
function mixDir(a, b, e, via) {
  if (a.dot(b) < -0.9) return e < 0.5 ? a.clone().lerp(via, e * 2).normalize() : via.clone().lerp(b, e * 2 - 1).normalize();
  return a.clone().lerp(b, e).normalize();
}
// 여러 점을 부드럽게 잇는 손 궤적. pts = [[시각 0~1, Vector3], …]
function alongPath(pts, u) {
  let i = 0; while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
  const slope = (k) => (k <= 0 || k >= pts.length - 1 ? new Vector3() : pts[k + 1][1].clone().sub(pts[k - 1][1]).divideScalar(pts[k + 1][0] - pts[k - 1][0]));
  const [u0, p0] = pts[i], [u1, p1] = pts[i + 1], d = u1 - u0, x = (u - u0) / d, x2 = x * x, x3 = x2 * x;
  return p0.clone().multiplyScalar(2 * x3 - 3 * x2 + 1).addScaledVector(slope(i), (x3 - 2 * x2 + x) * d)
    .addScaledVector(p1, 3 * x2 - 2 * x3).addScaledVector(slope(i + 1), (x3 - x2) * d);
}
const mixHand = (sign) => (a, b, e, u, opt) => {
  const via = new Vector3(-sign, 0.05, 0);
  const p = a.p.clone().lerp(b.p, e);
  if (opt?.curve) p.copy(a.p).multiplyScalar((1 - e) ** 2).addScaledVector(opt.curve, 2 * e * (1 - e)).addScaledVector(b.p, e * e); // 휘둘러 치는 궤적
  if (opt?.path) p.copy(alongPath([[0, a.p], ...opt.path, [1, b.p]], u));
  // 궤적에 손바닥(3번째)·손끝(4번째) 방향이 적혀 있으면 그 사이를 잇는다
  const along = (k, from, to, def) => {
    const pts = opt?.path?.filter((q) => q[k]);
    if (!pts?.length) return def();
    const all = [[0, from], ...pts.map((q) => [q[0], q[k]]), [1, to]];
    let i = 0; while (i < all.length - 2 && u > all[i + 1][0]) i++;
    return mixDir(all[i][1], all[i + 1][1], EASE.inOut((u - all[i][0]) / (all[i + 1][0] - all[i][0])), via);
  };
  return {
    p, palm: along(2, a.palm, b.palm, () => mixDir(a.palm, b.palm, e, via)), el: mixDir(a.el, b.el, e, new Vector3(sign * 0.7, -0.7, 0)),
    dir: along(3, a.dir, b.dir, () => (a.dirW > 0 && b.dirW > 0 ? mixDir(a.dir, b.dir, e, via) : a.dirW > b.dirW ? a.dir : b.dir)), dirW: lerp(a.dirW, b.dirW, e), open: lerp(a.open, b.open, e),
  };
};
// 발 이동: 디딤발(pivot) 둘레로 휘어 지나간다
function mixFoot(a, b, e, u, opt) {
  const q = a.q.clone().slerp(b.q, e);
  const p = a.p.clone().lerp(b.p, e);
  if (opt?.arc) {
    const { c0, c1, r0, r1, a0, da, dip } = opt.arc;
    const r = lerp(r0, r1, e) * (1 - dip * Math.sin(Math.PI * e));
    const ang = a0 + da * e;
    p.x = lerp(c0.x, c1.x, e) + Math.sin(ang) * r; p.z = lerp(c0.z, c1.z, e) + Math.cos(ang) * r;
  }
  if (opt?.lift) {
    const s = Math.sin(Math.PI * u);
    p.y += opt.lift * s;
    q.multiply(new Quaternion().setFromAxisAngle(X, 0.35 * s * opt.tip));
  }
  return { p, q, air: lerp(a.air, b.air, e) };
}

// 두번지르기: 첫 주먹이 닿자마자 당기면서 바로 둘째 주먹이 나간다(간격 약 0.2초)
const DBL = { gap: 0.02, prep: 0.04, hit: 0.14 };

const rot = (v, yaw) => v.applyAxisAngle(Y, yaw);

const SIT = { pelvis: 0.24, foot: -0.3, lean: 60 }; // 앉아 차기: 골반 높이, 차는 발 높이를 낮추는 정도, 앞으로 숙이는 각도

function buildHand(def, side, frameYaw = 0) {
  const sg = SIGN[side];
  const vec = (a) => rot(new Vector3(a[0] * sg, a[1], a[2]), frameYaw);
  return {
    p: vec(def.p), palm: vec(def.palm).normalize(), el: vec(def.el).normalize(),
    dir: def.dir ? vec(def.dir).normalize() : new Vector3(0, 1, 0), dirW: def.dir ? 1 : 0, open: def.shape === 'open' ? 1 : 0,
  };
}

// 서기에서 각 발의 (진행 방향 좌표) 발목 위치 · 각도
function stanceFoot(st, role, side) {
  const f = STANCES[st][role], sg = SIGN[side];
  return { ankle: new Vector3(f.x * sg, f.y || 0, f.z), yaw: (f.yaw || 0) * D2R * sg, heel: (f.heel || 0) * D2R };
}
function groundFoot(origin, heading, f) {
  const q = new Quaternion().setFromAxisAngle(Y, heading + f.yaw);
  if (f.ankle.y) { // 학다리서기의 든 발: 발끝을 조금 내린다
    q.multiply(new Quaternion().setFromAxisAngle(X, 0.5));
    return { p: rot(f.ankle.clone(), heading).add(BODY.ball.clone().applyQuaternion(q)).add(origin), q, air: 1 };
  }
  const ball = rot(f.ankle.clone(), heading).add(new Vector3(0, 0, BODY.ball.z).applyQuaternion(q)).add(origin);
  ball.y = BODY.ankleH + BODY.ball.y;
  return { p: ball, q: q.multiply(new Quaternion().setFromAxisAngle(X, f.heel)), air: 0 };
}

// 실제로 밟은 자리에서 품새 선(세로 기둥 + 가로줄)을 구한다
function floorLines(spots) {
  const rows = [];
  for (const s of spots.filter((v) => v.side).sort((a, b) => a.z - b.z)) {
    const r = rows[rows.length - 1];
    if (r && s.z - r.z / r.n < 0.75) { r.z += s.z; r.n++; r.x0 = Math.min(r.x0, s.x); r.x1 = Math.max(r.x1, s.x); } else rows.push({ z: s.z, n: 1, x0: s.x, x1: s.x });
  }
  const out = rows.map((r) => ({ a: [Math.min(r.x0, -0.4) - 0.3, r.z / r.n], b: [Math.max(r.x1, 0.4) + 0.3, r.z / r.n] }));
  const zs = [0, ...spots.map((s) => s.z)];
  out.push({ a: [0, Math.min(...zs)], b: [0, Math.max(...zs)] });
  return out;
}

// 품새는 시작한 자리에서 끝난다. 한 번 계산해 끝 위치의 오차를 구하고,
// 디딤발이 어차피 도는 회전 동작들에 회전량만큼 나눠 보정한다(한 번에 10cm 안팎).
export function compileForm(form) {
  const first = compile(form, new Vector3());
  return retime(compile(form, first.end.clone().negate().divideScalar(first.turnSum)), form.tempo || 1);
}

// 고수 시범 영상의 빠르기에 맞춘다. tempo 0.8 이면 품새 전체가 0.8배 시간(더 빠르게).
// 고수마다 다른 건 주로 동작 사이에 멈추는 시간이라, 기술을 뻗는 구간은 조금만 바꾸고
// 멈춤(완성 뒤 ~ 다음 동작)을 주로 늘이고 줄인다. 두번지르기 두 주먹 사이는 그대로 둔다
function retime(c, k) {
  if (k === 1) return c;
  const S = c.steps, segs = []; // [원래 시작, 원래 끝, 종류]
  let at = 0;
  const push = (b, kind) => { if (b > at + 1e-9) segs.push([at, b, kind]); at = Math.max(at, b); };
  S.forEach((s, i) => {
    push(s.t0, 'edge');
    if (s.dbl === 2) { push(s.t1, 'pause'); return; }
    const hit = s.hit ?? s.t1;
    push(hit, (s.sounds || []).some((x) => x.kind === 'rustle') ? 'keep' : 'act'); // 천천히 하는 동작은 정해 둔 실제 초를 지킨다
    push(s.dbl === 1 ? S[i + 1].hit : s.t1, s.dbl === 1 ? 'keep' : 'pause');
  });
  push(c.duration, 'edge');
  // 영상에서 잰 길이는 첫 동작 시작 ~ 마지막 동작 끝(준비·바로 빼고)이라 그 구간을 맞춘다
  const lo = S[1].t0, hi = S[S.length - 2].t1;
  const len = (kind) => segs.filter((g) => g[2] === kind && g[0] >= lo - 1e-9 && g[1] <= hi + 1e-9).reduce((a, g) => a + g[1] - g[0], 0);
  const A = len('act'), P = len('pause'), X = len('keep') + len('edge');
  const m = Math.min(1.12, Math.max(0.85, k));                  // 기술 구간
  const p = Math.max(0.3, (k * (hi - lo) - m * A - X) / P);     // 멈춤 구간
  const rate = { act: m, pause: p, keep: 1, edge: 1 };
  const knots = [[0, 0]];
  for (const [a, b, kind] of segs) knots.push([b, knots[knots.length - 1][1] + (b - a) * rate[kind]]);
  const lerp = (x, i, j) => {
    if (x <= knots[0][i]) return x - knots[0][i] + knots[0][j];
    for (let n = 1; n < knots.length; n++) if (x <= knots[n][i]) { const [a, b] = [knots[n - 1], knots[n]]; return b[i] === a[i] ? b[j] : a[j] + (x - a[i]) * (b[j] - a[j]) / (b[i] - a[i]); }
    const z = knots[knots.length - 1]; return x - z[i] + z[j];
  };
  const f = (x) => lerp(x, 0, 1), g = (x) => lerp(x, 1, 0);
  const sd = (x) => ({ ...x, t: f(x.t), ...(x.dur ? { dur: f(x.t + x.dur) - f(x.t) } : {}) });
  const st = (s) => ({ ...s, t0: f(s.t0), t1: f(s.t1), ...(s.hit !== undefined ? { hit: f(s.hit) } : {}), loop: s.loop.map(f), ...(s.strike ? { strike: f(s.hit) - f(s.hit - s.strike) } : {}), sounds: (s.sounds || []).map(sd) });
  return { ...c, steps: S.map(st), sounds: c.sounds.map(sd), duration: f(c.duration), sample: (time) => c.sample(g(time)) };
}

function compile(form, fixPerDeg) {
  let turnSum = 0;
  const T = {
    heading: new Track(0, mixNum), pelvis: new Track(new Vector3(0, STANCES.naranhi.hip, 0), mixVec),
    pelvisYaw: new Track(0, mixNum), chestYaw: new Track(0, mixNum), pitch: new Track(0, mixNum), roll: new Track(0, mixNum), gaze: new Track(0, mixNum),
    foot: {}, knee: {}, hand: {},
  };
  const origin0 = new Vector3();
  for (const s of ['L', 'R']) {
    T.foot[s] = new Track(groundFoot(origin0, 0, stanceFoot('naranhi', 'F', s)), mixFoot);
    T.knee[s] = new Track(new Vector3(0, 0, 1), mixVec);
    T.hand[s] = new Track(buildHand({ p: [0.27, -0.52, 0.06], palm: [-1, 0, 0], el: [0.4, 0, -1], shape: 'open' }, s), mixHand(SIGN[s]));
  }

  let t = 0.3;                       // 현재 시각
  let heading = 0;                   // 누적 진행 각(도)
  let cur = { f: 'L', st: 'naranhi' };
  let airborne = null;               // 차고 나서 아직 들려 있는 발
  let jumped = false;
  let baseYaw = 0;                   // 서기에 따른 몸통 각
  const steps = [];
  const spots = []; // 바닥 선을 그리기 위한 (위치, 진행 축)

  const kneeFor = (foot) => { const z = new Vector3(0, 0, 1).applyQuaternion(foot.q); z.y = 0; return z.normalize().add(new Vector3(0, 0.1, 0)); };

  const doHands = (move, t0, t1, t2) => {
    const tech = TECHNIQUES[move.tech], a = move.arm, b = other(a), sg = -SIGN[a]; // 오른팔이면 왼쪽(+)으로 튼다
    const fy = tech.body || tech.bodyAll ? baseYaw * D2R : 0;
    const e1 = tech.seconds || tech.slow ? 'inOut' : 'snap';
    if (!move.keep) for (const [side, key] of [[a, 'm'], [b, 's']]) { // keep: 손은 앞 동작 그대로
      const pc = tech.prepCurve?.[key]; // 막기 전에 손을 돌려 오는 길
      T.hand[side].add(t0, t1, buildHand(tech.prep[key], side, tech.bodyAll ? fy : 0), 'inOut', pc ? { curve: new Vector3(pc[0] * SIGN[side], pc[1], pc[2]) } : undefined);
      const c = key === 'm' && tech.curve;
      T.hand[side].add(t1, t2, buildHand(tech.end[key], side, fy), e1, c ? { curve: new Vector3(c[0] * SIGN[side], c[1], c[2]) }
        : tech.path ? { path: tech.path[key].map(([u, x, y, z, palm, dir]) => [u, ...[[x, y, z], palm, dir].map((v, i) => v && (i ? new Vector3(v[0] * SIGN[side], v[1], v[2]).normalize() : new Vector3(v[0] * SIGN[side], v[1], v[2])))]) } : undefined);
    }
    const side = STANCES[cur.st].turn >= 80;
    const pre = side ? 0 : (tech.prepTwist || 0) * sg;
    const end = side ? (move.side ? 12 * sg : 0) : (tech.twist || 0) * sg;
    T.chestYaw.add(t0, t1, (baseYaw * 0.85 + pre) * D2R);
    T.chestYaw.add(t1, t2, (baseYaw * 0.85 + end) * D2R, e1);
    T.pelvisYaw.add(t1, t2, (baseYaw + (side ? 0 : end * 0.35)) * D2R, e1);
    T.pitch.add(t0, t1, 0); T.roll.add(t0, t1, 0);
    const look = (move.look || 0) * D2R, mid = t1 + (t2 - t1) * 0.5;
    if (tech.lookLate) { T.gaze.add(t0, t0 + (t1 - t0) * 0.6, 0); T.gaze.add(mid, t2 - 0.4, look); } // 천천히 막으며 고개를 돌린다
    else T.gaze.add(t0, t0 + (t1 - t0) * (look ? 1 : 0.6), look);
  };

  // 소리가 날 때: 빠른 기술은 도복 소리, 손을 맞대어 치는 기술은 부딪히는 소리까지.
  // 천천히 하는 동작은 움직이는 동안(from → at) 도복이 쓸리는 소리가 이어진다
  const soundsOf = (move, at, from = at) => {
    const tech = TECHNIQUES[move.tech], slow = tech.seconds || tech.slow;
    if (move.keep || move.tech === 'guard') return [];
    return [...(slow ? [{ t: from, kind: 'rustle', power: 1, dur: at - from }] : [{ t: at, kind: 'swish', power: tech.slap ? 0.45 : 1 }]), ...(tech.slap ? [{ t: at, kind: 'slap', power: slow ? 0.7 : 1 }] : [])];
  };

  const record = (move, t0, t1, label, extra = {}) => {
    steps.push({ n: move.n, name: label, t0, t1, kihap: !!move.kihap, note: move.note || '', quick: !!move.quick, dbl: move.dbl || 0, ...extra });
  };

  for (const move of form.moves) {
    const t0 = t;

    if (move.type === 'stance') {
      const st = STANCES[move.st];
      const mv = move.mv || airborne || move.f;
      const pv = other(mv);
      // 회전량
      let delta = ((DIR[move.d] - heading) % 360 + 540) % 360 - 180;     // -180 ≤ delta < 180
      if (Math.abs(delta) === 180) delta = mv === 'L' ? 180 : -180;       // 옮기는 발 쪽으로 돈다
      if (move.spin) delta -= Math.sign(delta) * 360;                     // 270° 는 먼 쪽으로
      if (move.cw && delta > 0) delta -= 360;
      if (move.ccw && delta < 0) delta += 360;
      if (move.full) delta += 360;                                        // 왼쪽으로 한 바퀴
      const h0 = heading * D2R;
      heading += delta;
      const h1 = heading * D2R;

      const tech = TECHNIQUES[move.tech];
      const slow = tech.seconds ? tech.seconds / 0.8 : tech.slow || 0; // seconds: 완성까지 걸리는 실제 초
      const big = Math.abs(delta) > 180;
      const ready = move.st === 'naranhi' || move.st === 'moa';
      const tStep = jumped ? 0.34 : move.quick ? 0.42 : big ? 0.78 : Math.abs(delta) >= 90 ? 0.62 : 0.52;
      const tPrep = Math.max(0.36, tStep - 0.14);
      const tEnd = slow ? tPrep + slow * 0.8 : tPrep + (tech.swing || 0.22);
      const total = slow ? tEnd + (tech.hold || 0.45) : move.flow ? tEnd + 0.05 : move.quick ? tStep + 0.05 : move.dbl === 1 ? tEnd + DBL.gap : tEnd + 0.5;

      // 디딤발 기준으로 새 중심을 구한다
      const roleMv = mv === move.f ? 'F' : 'B', rolePv = mv === move.f ? 'B' : 'F';
      const pvFoot = T.foot[pv].last, mvFoot = T.foot[mv].last;
      const fpv = stanceFoot(move.st, rolePv, pv), fmv = stanceFoot(move.st, roleMv, mv);
      const rel = groundFoot(new Vector3(), h1, fpv);
      const origin = pvFoot.p.clone().sub(rel.p); origin.y = 0;
      if (Math.abs(delta) >= 90) { turnSum += Math.abs(delta); origin.addScaledVector(fixPerDeg, Math.abs(delta)); }
      if (move.adv) origin.add(rot(new Vector3(0, 0, move.adv), h1));
      const newPv = groundFoot(origin, h1, fpv), newMv = groundFoot(origin, h1, fmv);

      // 옮기는 발
      const a = mvFoot.p.clone().sub(pvFoot.p), b = newMv.p.clone().sub(newPv.p);
      const a0 = Math.atan2(a.x, a.z), a1 = Math.atan2(b.x, b.z);
      let da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      if (Math.abs(da) > 2.5 && delta !== 0 && Math.sign(da) !== Math.sign(delta)) da -= Math.sign(da) * Math.PI * 2;
      if (Math.abs(da) > 2.2 && delta === 0) { // 앞으로(뒤로) 딛기: 자기 쪽으로 스쳐 지나간다
        const want = rot(new Vector3(SIGN[mv], 0, 0), h1);
        const mid = a0 + da / 2;
        if (Math.sin(mid) * want.x + Math.cos(mid) * want.z < 0) da -= Math.sign(da) * Math.PI * 2;
      }
      const dist = a.distanceTo(b), moves = dist > 0.02 || mvFoot.air > 0;
      const arc = !move.adv && moves ? { c0: pvFoot.p, c1: newPv.p, r0: Math.hypot(a.x, a.z), r1: Math.hypot(b.x, b.z), a0, da, dip: Math.abs(da) > 1.6 ? 0.62 * Math.min(1, dist / 0.8) : 0.05 } : null;
      const lift = move.stomp ? 0.34 : moves ? (mvFoot.air || newMv.air ? 0 : Math.min(0.055, dist * 0.2)) : 0;
      T.foot[mv].add(t0, t0 + tStep, newMv, 'inOut', { arc, lift, tip: 1 });
      const pvSlide = move.adv ? { lift: jumped ? 0 : 0.09, tip: 1 } : null;
      T.foot[pv].add(t0 + (move.adv ? 0.06 : 0), t0 + tStep, newPv, 'inOut', pvSlide);
      T.knee[mv].add(t0, t0 + tStep, kneeFor(newMv)); T.knee[pv].add(t0, t0 + tStep, kneeFor(newPv));

      const hip = origin.clone(); hip.y = st.hip;
      T.pelvis.add(t0, t0 + tStep, hip, jumped ? 'in' : 'inOut'); // 뛴 뒤에는 떨어지듯 내려선다
      T.heading.add(t0, t0 + tStep * 0.92, h1, 'inOut');
      baseYaw = -SIGN[move.f] * st.turn;
      T.pelvisYaw.add(t0, t0 + tPrep, baseYaw * D2R);

      cur = { f: move.f, st: move.st };
      doHands(move, t0, t0 + tPrep, t0 + tEnd);
      airborne = null; jumped = false;
      t = t0 + total;
      spots.push({ x: hip.x, z: hip.z, side: move.row ?? (move.d === 'L' || move.d === 'R') });
      const foot = move.f === 'L' ? '왼발 앞' : '오른발 앞';
      const armKo = tech.both || move.tech === 'guard' ? '' : move.arm === 'L' ? '왼 ' : '오른 ';
      record(move, t0, t, move.name ? (move.tech === 'jireugi' ? armKo + move.name : move.name) : armKo + tech.ko,
        { stance: move.stanceName || (ready || st.plain ? st.ko : st.one ? `${st.ko} · ${pv === 'L' ? '왼발' : '오른발'}로 선다` : `${st.ko} · ${foot}`), hit: t0 + tEnd, strike: tEnd - tPrep, turn: delta, sounds: soundsOf(move, t0 + tEnd, t0 + tPrep) });
    } else if (move.type === 'hands') {
      const tech = TECHNIQUES[move.tech];
      let p = move.quick ? 0.16 : 0.28, e = p + (move.quick ? 0.17 : 0.2), total = e + (move.quick ? 0.2 : 0.45);
      if (move.dbl === 1) { p = move.fast ? 0.08 : 0.16; e = p + (move.fast ? 0.1 : 0.15); total = e + DBL.gap; } // fast: 십진처럼 몰아서 빠르게
      if (move.dbl === 2) { p = DBL.prep; e = p + (move.fast ? 0.09 : DBL.hit); total = e + 0.5; }
      if (tech.prepSeconds) { p = tech.prepSeconds; e = p + 0.2; total = e + (tech.hold || 0.45); } // 천천히 모았다가 빠르게 친다
      if (tech.seconds) { p = 0.5; e = p + tech.seconds; total = e + (tech.hold || 0.45); }
      doHands(move, t0, t0 + p, t0 + e);
      t = t0 + total;
      const armKo = tech.both ? '' : move.arm === 'L' ? '왼 ' : '오른 ';
      record(move, t0, t, armKo + (move.name || tech.ko), { stance: `${STANCES[cur.st].ko} · ${cur.f === 'L' ? '왼발 앞' : '오른발 앞'}`, hit: t0 + e, turn: 0, sounds: soundsOf(move, t0 + e, t0 + p) });
    } else {
      // ── 차기 ──
      const h1 = heading * D2R;
      const kicks = move.jump ? [move.foot, other(move.foot)] : [move.foot];
      let hit = 0;
      const sounds = [];
      const sup0 = other(move.foot);
      const support = T.foot[sup0].last;
      const supAnkle = support.p.clone().sub(BODY.ball.clone().applyQuaternion(support.q)); supAnkle.y = 0;
      let pelvisXZ = supAnkle.clone().add(rot(new Vector3(0, 0, 0.05), h1));

      kicks.forEach((foot, i) => {
        const lift = move.jump === 'knee' && i === 0; // 차지 않고 무릎만 올리는 발
        const K = lift ? { ...KICKS[move.kick], chamber: KNEE_LIFT } : KICKS[move.kick], sg = SIGN[foot], sup = other(foot), inAir = !!move.jump && i === 1;
        const c0 = t, c1 = t + (move.fold || (inAir ? 0.18 : 0.27)), c2 = lift ? c1 : c1 + (move.out || 0.15), c3 = lift ? c1 : c2 + (move.stay || (inAir ? 0.04 : 0.08)), c4 = c3 + (inAir ? 0.06 : move.jump ? 0 : (move.back || 0.17));
        if (inAir) pelvisXZ = pelvisXZ.clone().add(rot(new Vector3(0, 0, 0.30), h1));
        const jumpY = inAir ? 0.32 : (move.air || 0) + (move.sit ? SIT.foot : 0); // air: 제자리에서 뛰어 돌며 찬다, sit: 낮게 앉아 찬다
        const P = pelvisXZ.clone().add(rot(new Vector3(0, 0, move.sit ? -0.18 : 0), h1)); P.y = move.sit ? SIT.pelvis : 0.9 + jumpY + (move.kick === 'mureup' ? 0.02 : lift ? -0.05 : 0); // 무릎을 올리며 디딤발은 살짝 굽혔다 뛴다
        const footKey = (ph) => {
          const v = rot(new Vector3(ph.p[0] * sg, 0, ph.p[2]), h1).add(pelvisXZ); v.y = ph.p[1] + jumpY;
          const q = basisQ(new Quaternion(), rot(new Vector3(ph.toe[0] * sg, ph.toe[1], ph.toe[2]), h1), rot(new Vector3(ph.up[0] * sg, ph.up[1], ph.up[2]), h1));
          return { p: v.add(BODY.ball.clone().applyQuaternion(q)), q, air: 1 };
        };
        const poleOf = (ph) => rot(new Vector3(ph.pole[0] * sg, ph.pole[1], ph.pole[2]), h1).normalize();
        const ch = footKey(K.chamber), ht = footKey(K.hit);
        let swing = null;
        if (move.turn) { // 뒤돌아 차기: 몸이 turn 쪽으로 돌고(왼쪽 +1) 차는 발은 디딤발 둘레를 돌아 나온다
          heading += 360 * move.turn; T.heading.add(c0, c1, heading * D2R, 'inOut');
          const a = T.foot[foot].last.p.clone().sub(pelvisXZ), b = ch.p.clone().sub(pelvisXZ), a0 = Math.atan2(a.x, a.z), turn = Math.PI * 2;
          const da = move.turn * ((((Math.atan2(b.x, b.z) - a0) * move.turn) % turn + turn) % turn);
          swing = { arc: { c0: pelvisXZ, c1: pelvisXZ, r0: Math.hypot(a.x, a.z), r1: Math.hypot(b.x, b.z), a0, da, dip: 0 } };
        }
        T.foot[foot].add(c0, c1, ch, 'inOut', swing);
        const hitEase = move.slowKick ? 'inOut' : 'snap'; // slowKick: 천천히 뻗는 차기
        if (!lift) { T.foot[foot].add(c1, c2, ht, hitEase); T.foot[foot].add(c3, c3 + 0.17, ch, 'inOut'); }
        T.knee[foot].add(c0, c1, poleOf(K.chamber));
        if (!lift) { T.knee[foot].add(c1, c2, poleOf(K.hit), hitEase); T.knee[foot].add(c3, c3 + 0.17, poleOf(K.chamber)); }

        if (!inAir) { // 디딤발은 앞축으로 바깥을 향해 돈다
          const prev = T.foot[sup].last;
          const q = yawQ(new Quaternion(), h1 + K.support * D2R * SIGN[sup]);
          const g = { p: prev.p.clone().setY(BODY.ankleH + BODY.ball.y), q, air: 0 };
          let s0 = move.air ? c0 + 0.2 : c0; // 뛰어 찰 때는 살짝 앉았다가 뜬다
          if (move.turn) { // 디딤발도 몸과 같은 쪽으로 돈다
            s0 = move.air ? c0 + 0.2 : (c0 + c2) / 2; // 뛸 때는 반쯤 돌고 바로 뛰어오른다
            const half = { ...g, q: yawQ(new Quaternion(), h1 + (K.support * SIGN[sup] - 90 * move.turn) * D2R) };
            T.foot[sup].add(c0, s0, half, 'in'); T.knee[sup].add(c0, s0, kneeFor(half), 'in');
          }
          if (move.air) { // 반쯤 돌며 디딤발로 뛰어오르고 공중에서 접는다
            const v = rot(new Vector3(0.1 * SIGN[sup], 0, -0.02), h1).add(pelvisXZ); v.y = 0.4 + jumpY;
            const qt = basisQ(new Quaternion(), rot(new Vector3(0, -0.7, 0.7), h1), rot(new Vector3(0, 0.7, 0.7), h1));
            const tuck = { p: v.add(BODY.ball.clone().applyQuaternion(qt)), q: qt, air: 1 };
            T.foot[sup].add(s0, c2, tuck, 'out'); T.knee[sup].add(s0, c1, rot(new Vector3(0, 0.3, 1), h1));
          } else {
            T.foot[sup].add(s0, c2, g, move.turn ? 'out' : 'inOut');
            T.knee[sup].add(s0, c2, move.sit ? rot(new Vector3(0.3 * SIGN[sup], 1, 0.5), h1).normalize() : kneeFor(g), move.turn ? 'out' : 'inOut'); // 앉으면 무릎이 위로 접힌다
          }
          if (move.jump) { // 뛰어오르며 디딤발도 뜬다
            T.foot[sup].segs.pop(); T.foot[sup].add(c0, c1, g, 'inOut');
          }
        } else { // 먼저 찬 발은 접어 내린다
          const v = rot(new Vector3(0.08 * SIGN[sup], 0, 0.0), h1).add(pelvisXZ); v.y = 0.42 + jumpY;
          const q = basisQ(new Quaternion(), rot(new Vector3(0, -0.7, 0.7), h1), rot(new Vector3(0, 0.7, 0.7), h1));
          const tuck = { p: v.add(BODY.ball.clone().applyQuaternion(q)), q, air: 1 };
          T.foot[sup].add(c0, c2, tuck, 'inOut'); T.knee[sup].add(c0, c2, rot(new Vector3(0, 0.3, 1), h1));
        }
        if (move.air) { // 살짝 앉았다가 뛰어오른다
          const low = P.clone(); low.y = 0.84;
          T.pelvis.add(c0, c0 + 0.2, low, 'inOut'); T.pelvis.add(c0 + 0.2, c2, P, 'out');
        } else T.pelvis.add(c0, inAir ? c2 : c1, P, inAir ? 'out' : 'inOut');

        const tw = -sg; // 오른발 차기면 골반이 왼쪽(+)으로
        for (const [ta, tb, ph, ez] of [[c0, c1, K.chamber, 'inOut'], [c1, c2, K.hit, hitEase], [c3, c3 + 0.17, K.chamber, 'inOut']].slice(0, lift ? 1 : 3)) {
          T.pelvisYaw.add(ta, tb, ph.yaw * tw * D2R, ez); T.chestYaw.add(ta, tb, ph.yaw * tw * 0.72 * D2R, ez);
          T.pitch.add(ta, tb, ((ph.pitch || 0) + (move.sit ? SIT.lean : 0)) * D2R, ez); T.roll.add(ta, tb, (ph.roll || 0) * sg * D2R, ez);
        }
        const arms = move.sit ? SIT_ARMS : move.oesan ? OESAN_KICK_ARMS : move.me ? ME_BAKKAT_ARMS : move.hinge ? HINGE_ARMS : K.arms, armYaw = move.hinge ? K.hit.yaw * tw * 0.72 * D2R : 0;
        if (K.armsPrep) for (const [s, key] of [[foot, 'm'], [sup, 's']]) T.hand[s].add(c0, c1, buildHand(K.armsPrep[key], s));
        for (const [s, key] of [[foot, 'm'], [sup, 's']]) T.hand[s].add(K.armsPrep ? c1 : c0, c2, buildHand(arms[key], s, armYaw), K.armsPrep || move.me ? 'snap' : 'inOut');
        if (move.slowKick) sounds.push({ t: c0, kind: 'rustle', power: 1, dur: c2 - c0 });
        else if (!lift) sounds.push({ t: c2, kind: 'swish', power: K.slap ? 0.5 : 1.25 }, ...(K.slap ? [{ t: c2, kind: 'slap', power: 1.35 }] : []));
        hit = c2; t = c4;
        airborne = foot;
      });
      jumped = !!(move.jump || move.air);
      if (move.jump) airborne = other(move.foot); // 나중에 찬 발이 앞에 내린다
      const K = KICKS[move.kick];
      record(move, t0, t, move.name || `${move.foot === 'L' ? '왼발' : '오른발'} ${K.ko}`, { stance: '차기', hit, turn: 0, sounds });
    }
  }

  // '이 동작 반복' 구간. 두번지르기는 두 주먹을 한 묶음으로 되풀이한다
  steps.forEach((s, i) => {
    s.loop = [s.dbl === 2 ? steps[i - 1].t0 : s.t0, s.dbl === 1 ? steps[i + 1].t1 : s.t1];
  });

  const sounds = steps.flatMap((s) => s.sounds).sort((a, b) => a.t - b.t);
  const duration = t + 0.6;
  const sample = (time) => ({
    heading: T.heading.at(time), pelvis: T.pelvis.at(time), pelvisYaw: T.pelvisYaw.at(time), chestYaw: T.chestYaw.at(time),
    pitch: T.pitch.at(time), roll: T.roll.at(time), gaze: T.gaze.at(time),
    foot: { L: T.foot.L.at(time), R: T.foot.R.at(time) }, knee: { L: T.knee.L.at(time), R: T.knee.R.at(time) }, hand: { L: T.hand.L.at(time), R: T.hand.R.at(time) },
  });
  const end = T.pelvis.last.clone().setY(0);
  return { form, steps, sounds, duration, sample, lines: floorLines(spots), finalHeading: heading, end, turnSum };
}
