// 자세 값(골반·발·손 목표)을 관절 위치로 바꾸는 역운동학(IK). 화면과 무관한 순수 계산.
import { Vector3, Quaternion, Matrix4 } from 'three';

export const BODY = {
  thigh: 0.44, shin: 0.43, ankleH: 0.08, hipW: 0.095,
  upper: 0.285, fore: 0.265, shoulderW: 0.185,
  ball: new Vector3(0, -0.055, 0.125), // 발목에서 본 앞축 위치
  spineLow: 0.22, spineHigh: 0.28,
};
const LEG = BODY.thigh + BODY.shin - 0.004;
const Y = new Vector3(0, 1, 0);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();
const m4 = new Matrix4();

export function yawQ(out, rad) { return out.setFromAxisAngle(Y, rad); }

/** z축=dir, y축≈up 이 되는 회전 */
export function basisQ(out, dir, up) {
  const z = v1.copy(dir).normalize();
  const x = v2.crossVectors(up, z);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(z, -z.x);
  x.normalize();
  const y = v3.crossVectors(z, x);
  return out.setFromRotationMatrix(m4.makeBasis(x, y, z));
}

/** 두 마디 IK. mid, end 를 채우고 굽힘 평면의 법선(normal)도 돌려준다 */
export function twoBone(root, target, pole, l1, l2, out) {
  const d = out._d.subVectors(target, root);
  let len = d.length();
  if (len < 1e-5) { d.set(0, -1, 0); len = 1; }
  d.divideScalar(len);
  const L = Math.min(Math.max(len, Math.abs(l1 - l2) + 0.06), l1 + l2 - 0.002);
  const p = out._p.copy(pole).addScaledVector(d, -pole.dot(d));
  if (p.lengthSq() < 1e-6) p.set(0.01, 0, 1).addScaledVector(d, -(0.01 * d.x + d.z));
  p.normalize();
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  out.root.copy(root);
  out.mid.copy(root).addScaledVector(d, a).addScaledVector(p, hgt);
  out.end.copy(root).addScaledVector(d, L);
  out.normal.crossVectors(d, p).normalize();
  return out;
}
const bone = () => ({ root: new Vector3(), mid: new Vector3(), end: new Vector3(), normal: new Vector3(), _d: new Vector3(), _p: new Vector3() });

export function createRig() {
  return {
    pelvis: new Vector3(), pelvisQ: new Quaternion(), chestQ: new Quaternion(), headQ: new Quaternion(), headingQ: new Quaternion(),
    chest: new Vector3(), shoulders: new Vector3(),
    leg: { L: bone(), R: bone() }, arm: { L: bone(), R: bone() },
    footQ: { L: new Quaternion(), R: new Quaternion() }, ankle: { L: new Vector3(), R: new Vector3() },
    handQ: { L: new Quaternion(), R: new Quaternion() }, open: { L: 0, R: 0 },
  };
}

const q1 = new Quaternion(), ax = new Vector3(), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), t4 = new Vector3();
const SIDES = ['L', 'R'];
export const SIGN = { L: 1, R: -1 };

export function solve(pose, rig) {
  yawQ(rig.headingQ, pose.heading);
  yawQ(rig.pelvisQ, pose.heading + pose.pelvisYaw);
  rig.pelvisQ.multiply(q1.setFromAxisAngle(ax.set(1, 0, 0), pose.pitch * 0.45)).multiply(q1.setFromAxisAngle(ax.set(0, 0, 1), pose.roll * 0.6));
  yawQ(rig.chestQ, pose.heading + pose.chestYaw);
  rig.chestQ.multiply(q1.setFromAxisAngle(ax.set(1, 0, 0), pose.pitch)).multiply(q1.setFromAxisAngle(ax.set(0, 0, 1), pose.roll));

  // 발목
  for (const s of SIDES) {
    rig.footQ[s].copy(pose.foot[s].q);
    rig.ankle[s].copy(pose.foot[s].p).sub(t1.copy(BODY.ball).applyQuaternion(rig.footQ[s]));
  }
  // 디딘 발이 바닥에서 떨어지지 않도록 필요한 만큼 골반을 낮춘다
  rig.pelvis.copy(pose.pelvis);
  for (const s of SIDES) {
    const w = 1 - pose.foot[s].air;
    if (w <= 0) continue;
    t1.set(SIGN[s] * BODY.hipW, 0, 0).applyQuaternion(rig.pelvisQ).add(rig.pelvis);
    const a = rig.ankle[s];
    const dh2 = (t1.x - a.x) ** 2 + (t1.z - a.z) ** 2;
    const maxY = a.y + Math.sqrt(Math.max(0.09, LEG * LEG - dh2));
    if (t1.y > maxY) rig.pelvis.y -= (t1.y - maxY) * w;
  }

  // 다리
  for (const s of SIDES) {
    t1.set(SIGN[s] * BODY.hipW, 0, 0).applyQuaternion(rig.pelvisQ).add(rig.pelvis);
    twoBone(t1, rig.ankle[s], pose.knee[s], BODY.thigh, BODY.shin, rig.leg[s]);
  }

  // 몸통
  rig.chest.copy(rig.pelvis).add(t1.set(0, BODY.spineLow, 0).applyQuaternion(rig.pelvisQ));
  rig.shoulders.copy(rig.chest).add(t1.set(0, BODY.spineHigh, 0).applyQuaternion(rig.chestQ));

  // 팔
  for (const s of SIDES) {
    const hd = pose.hand[s];
    t2.copy(hd.p).applyQuaternion(rig.headingQ).add(rig.shoulders); // 손목 목표
    t1.set(SIGN[s] * BODY.shoulderW, -0.04, 0).applyQuaternion(rig.chestQ).add(rig.shoulders);
    // 뻗을 때 어깨가 조금 따라 나간다
    t3.subVectors(t2, t1);
    const reach = t3.length();
    t1.addScaledVector(t3.normalize(), 0.035 * Math.min(1, Math.max(0, (reach - 0.3) / 0.25)));
    t3.copy(hd.el).applyQuaternion(rig.headingQ);
    twoBone(t1, t2, t3, BODY.upper, BODY.fore, rig.arm[s]);
    // 손 방향: 기본은 아래팔 방향, dirW 만큼 지정 방향
    t3.subVectors(rig.arm[s].end, rig.arm[s].mid).normalize();
    if (hd.dirW > 0.001) t3.lerp(t4.copy(hd.dir).applyQuaternion(rig.headingQ).normalize(), hd.dirW).normalize();
    t4.copy(hd.palm).applyQuaternion(rig.headingQ).negate();
    basisQ(rig.handQ[s], t3, t4);
    rig.open[s] = hd.open;
  }

  // 머리: 시선은 진행 방향, 목이 돌아가는 한계 안에서
  let rel = pose.gaze - pose.chestYaw;
  rel = Math.max(-1.35, Math.min(1.35, rel));
  yawQ(rig.headQ, pose.heading + pose.chestYaw + rel);
  return rig;
}
