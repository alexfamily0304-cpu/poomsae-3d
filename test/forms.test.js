import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FORMS } from '../src/forms.js';
import { compileForm } from '../src/timeline.js';
import { createRig, solve } from '../src/rig.js';

const finite = (v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

for (const form of FORMS) {
  const c = compileForm(form);
  test(`${form.name}: 정면으로 돌아오고 기합은 정해진 곳에만 있다`, () => {
    assert.equal(((c.finalHeading % 360) + 360) % 360, 0);
    assert.equal(c.steps.filter((s) => s.kihap).length, ['sipjin', 'bigak', 'himchari'].includes(form.key) ? 3 : ['nareusya', 'palgwae3', 'palgwae5', 'palgwae7'].includes(form.key) ? 1 : form.id >= 8 ? 2 : 1);
  });
  test(`${form.name}: 두번지르기는 0.25초 안에 이어진다`, () => {
    c.steps.forEach((s, i) => {
      if (s.name.includes('두번지르기 ①')) { assert.ok(c.steps[i + 1].name.includes('두번지르기 ②')); assert.ok(c.steps[i + 1].hit - s.hit < 0.25); }
    });
  });
  test(`${form.name}: 시작한 자리에서 끝난다`, () => {
    const p = c.sample(c.duration).pelvis;
    assert.ok(Math.hypot(p.x, p.z) < 0.05, `끝 위치 (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  });
  test(`${form.name}: 모든 순간의 자세가 유효하다`, () => {
    const rig = createRig();
    let prev = null, maxGap = 0, minY = 9, at = 0;
    for (let t = 0; t < c.duration; t += 1 / 60) {
      const pose = c.sample(t); solve(pose, rig);
      for (const s of ['L', 'R']) {
        assert.ok(finite(rig.arm[s].end) && finite(rig.leg[s].end) && finite(rig.leg[s].mid), `t=${t}`);
        if (pose.foot[s].air === 0) { const g = rig.leg[s].end.distanceTo(rig.ankle[s]); if (g > maxGap) { maxGap = g; at = t; } }
        minY = Math.min(minY, rig.leg[s].mid.y);
      }
      if (prev) assert.ok(prev.distanceTo(rig.pelvis) < 0.12, `골반이 순간이동 t=${t.toFixed(2)} ${prev.distanceTo(rig.pelvis)}`);
      prev = new Vector3().copy(rig.pelvis);
    }
    assert.ok(maxGap < 0.06, `발이 다리에서 떨어짐 ${maxGap.toFixed(3)} t=${at.toFixed(2)} (${c.steps.find((s) => s.t1 > at)?.n})`);
    assert.ok(minY > 0.1, `무릎이 바닥에 닿음 ${minY}`);
  });
}

test('고려: 통밀기준비로 시작하고 끝나며 30품이고 품띠를 맨다', () => {
  const form = FORMS.find((f) => f.key === 'koryo'), c = compileForm(form);
  assert.equal(c.steps[0].name, '통밀기준비'); assert.equal(c.steps.at(-1).name, '통밀기준비');
  assert.equal(new Set(c.steps.filter((s) => /^\d/.test(s.n)).map((s) => s.n)).size, 30);
  assert.deepEqual(c.steps.filter((s) => s.kihap).map((s) => s.n), ['11', '30']);
  assert.ok(form.half && form.beltName === '품띠');
});

for (const [key, count, kihap] of [['keumgang', 27, ['11', '21']], ['taebaek', 26, ['8', '22']], ['pyeongwon', 21, ['9', '17']], ['sipjin', 22, ['4', '9', '18']], ['jitae', 22, ['14', '18']], ['cheonkwon', 21, ['7', '20']], ['hansu', 21, ['12', '20']], ['ilyeo', 12, ['4', '7']], ['bigak', 50, ['12', '38', '50']], ['nareusya', 51, ['51']], ['saebyeol', 59, ['25', '48']], ['himchari', 86, ['12', '49', '86']], ['eoullim', 56, ['41', '56']], ['yamang', 28, ['16', '24']], ['saeara', 27, ['22', '26']], ['hansol', 63, ['8', '61']], ['narae', 25, ['14', '24']], ['onnuri', 44, ['22', '43']], ['palgwae1', 20, ['8', '16']], ['palgwae2', 20, ['8', '16']], ['palgwae3', 22, ['8']], ['palgwae4', 24, ['10', '20']], ['palgwae5', 35, ['27']], ['palgwae6', 19, ['7', '16']], ['palgwae7', 23, ['23']], ['palgwae8', 35, ['10', '35']], ['hanryu', 30, ['13', '28']], ['bikkak', 28, ['18', '26']]]) {
  test(`${key}: ${count}품이고 기합 자리가 맞으며 검은띠를 맨다`, () => {
    const form = FORMS.find((f) => f.key === key), c = compileForm(form);
    assert.equal(new Set(c.steps.filter((s) => /^\d/.test(s.n)).map((s) => s.n)).size, count);
    assert.deepEqual(c.steps.filter((s) => s.kihap).map((s) => s.n), kihap);
    assert.ok(form.palgwae || (form.beltName === '검은띠' && form.belt.length === 1)); // 팔괘는 유급자 띠
  });
}

test('고려: 거듭옆차기는 두 번 합쳐 0.8초다', () => {
  const { steps } = compileForm(FORMS.find((f) => f.key === 'koryo'));
  const pairs = steps.flatMap((s, i) => (s.name.includes('거듭옆차기 ①') ? [steps[i + 1].t1 - s.t0] : []));
  assert.equal(pairs.length, 2);
  for (const d of pairs) assert.ok(Math.abs(d - 0.8) < 0.01, `${d}`);
});

test('소리: 손을 맞대어 치는 동작에만 팍 소리가 나고, 천천히 하는 동작은 쓸리는 소리만 난다', () => {
  for (const form of FORMS) {
    const c = compileForm(form);
    for (const s of c.steps) {
      const kinds = s.sounds.map((v) => v.kind);
      assert.equal(kinds.includes('slap'), /표적(?!잡기)|팔굽거들어/.test(s.name), `${form.name} ${s.n} ${s.name}`);
      if (/준비|헤쳐막기|꼬아서기|내려딛기/.test(s.name) && !/몸통|안팔목|손날|표적잡기/.test(s.name)) assert.ok(!kinds.includes('swish'), `${form.name} ${s.name}`);
      // 천천히 하는 동작은 "슉" 대신 움직이는 내내 쓸리는 소리가 난다
      const rub = s.sounds.find((v) => v.kind === 'rustle');
      if (rub) assert.ok(!kinds.includes('swish') && rub.dur >= 1.5 && rub.t + rub.dur <= s.t1 + 1e-6, `${form.name} ${s.n} ${s.name}`);
      if (s.n === '준비') assert.ok(rub, `${form.name} 준비에 쓸리는 소리`);
    }
  }
});

test('빠르기(tempo): 고수 영상만큼 길이가 바뀌고, 시간 순서와 두번지르기 간격은 그대로다', () => {
  for (const form of FORMS.filter((f) => f.tempo)) {
    const a = compileForm({ ...form, tempo: 1 }), b = compileForm(form);
    const span = (c) => c.steps.at(-2).t1 - c.steps[1].t0;
    assert.ok(Math.abs(span(b) / span(a) - form.tempo) < 0.08, `${form.name} ${span(b) / span(a)}`);
    b.steps.forEach((s, i) => {
      assert.ok(s.t0 <= s.t1 && (!i || b.steps[i - 1].t1 <= s.t0 + 1e-9), `${form.name} ${s.n}`);
      if (s.dbl === 1) assert.ok(Math.abs((b.steps[i + 1].hit - s.hit) - (a.steps[i + 1].hit - a.steps[i].hit)) < 1e-9, `${form.name} ${s.n}`);
    });
  }
});
