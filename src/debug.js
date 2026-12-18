// 개발용 점검 도구. 모든 동작의 완성 자세를 격자로 그린다.
import { solve } from './rig.js';

export function install(ctx) {
  const { stage, figure, rig, compiled, FORMS, setPlaying } = ctx;
  // angle: 진행 방향 기준 카메라 각(도). 0 = 정면, 90 = 수련생의 왼쪽. times 를 주면 그 시각들을 그린다
  ctx.sheet = (id, angle = 35, { pick, from = 0, to = 99, cols = 8, w = 160, h = 190, times, world } = {}) => {
    setPlaying(false);
    const c = compiled(FORMS[id - 1]);
    const shots = pick ? pick.map(([i, dt = 0.05]) => { const s = c.steps[i]; return { t: Math.min(s.hit + dt, s.t1 - 0.01), label: `${s.n} ${s.name}` }; }) : times ? times.map((t) => ({ t, label: t.toFixed(2) })) : c.steps.slice(from, to).map((s) => ({ t: s.name.includes('차기') && s.stance === '차기' ? s.hit + 0.02 : s.hit + 0.05, label: `${s.n} ${s.name}` }));
    document.getElementById('sheet')?.remove();
    const cv = Object.assign(document.createElement('canvas'), { id: 'sheet', width: cols * w, height: Math.ceil(shots.length / cols) * h });
    cv.style.cssText = `position:fixed;left:0;top:0;z-index:99;width:${cols * w}px`;
    cv.onclick = () => cv.remove();
    const g = cv.getContext('2d'); figure.setBelt(FORMS[id - 1].belt, FORMS[id - 1].half);
    const cam = stage.camera.clone(); cam.aspect = w / h; cam.fov = 30; cam.updateProjectionMatrix();
    const old = stage.renderer.getPixelRatio(); stage.renderer.setPixelRatio(1); stage.renderer.setSize(w * 2, h * 2, false);
    shots.forEach((s, i) => {
      const pose = c.sample(s.t); solve(pose, rig); figure.update(rig, 0); stage.follow(rig.pelvis, 1, true);
      const a = (world ? 0 : pose.heading) + angle * Math.PI / 180;
      cam.position.set(rig.pelvis.x + Math.sin(a) * 4, 1.35, rig.pelvis.z + Math.cos(a) * 4); cam.lookAt(rig.pelvis.x, 0.88, rig.pelvis.z);
      stage.renderer.render(stage.scene, cam);
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      g.drawImage(stage.renderer.domElement, x, y, w, h);
      g.fillStyle = '#111'; g.font = '11px sans-serif'; g.fillText(s.label, x + 4, y + 13);
    });
    document.body.append(cv);
    const b = document.getElementById('stage'); stage.renderer.setPixelRatio(old); stage.resize(b.clientWidth, b.clientHeight);
    return shots.length;
  };
  window.__poomsae = ctx;
}
