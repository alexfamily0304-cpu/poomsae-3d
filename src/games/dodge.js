// 피구 게임: 코트 바깥에서 던지는 공을 피하고, 타이밍 맞춰 잡으면 점수가 더 오른다.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const W = 720, H = 440, COURT = { x: 80, y: 60, w: 560, h: 320 };
const BEST_KEY = 'poomsae-dodge-best';

export function dodgeGame(root, { sound } = {}) {
  const canvas = el('canvas', { className: 'dg-canvas', width: W, height: H });
  canvas.setAttribute('aria-label', '피구 코트. 화살표 키나 손가락으로 움직이고 스페이스로 공을 잡는다');
  const hud = el('div', { className: 'dg-hud' });
  const catchBtn = el('button', { type: 'button', className: 'chip dg-catch', textContent: '잡기 (스페이스)' });
  const startBtn = el('button', { type: 'button', className: 'chip dg-start', textContent: '시작' });
  const help = el('p', { className: 'dg-help', textContent: '화살표 키(또는 손가락으로 끌기)로 움직여 공을 피하세요. 공이 가까이 왔을 때 스페이스(잡기)를 누르면 잡아서 점수가 3점 올라요. 공에 3번 맞으면 끝!' });
  root.append(help, el('div', { className: 'dg-wrap' }, canvas), el('div', { className: 'dg-bar' }, hud, catchBtn, startBtn));
  const g = canvas.getContext('2d');

  let st, raf = 0, last = 0;
  const keys = new Set();
  const best = () => +(localStorage.getItem(BEST_KEY) || 0);

  function reset() {
    st = { on: false, over: false, t: 0, score: 0, lives: 3, balls: [], spawn: 1.5, hurt: 0, grab: 0, grabFx: 0, msg: '', msgT: 0,
      p: { x: COURT.x + COURT.w / 2, y: COURT.y + COURT.h / 2, r: 16, face: 1 }, target: null, level: 1 };
  }
  const level = () => 1 + Math.floor(st.t / 10);

  function throwBall() {
    // 코트 바깥 네 변 중 하나에서 수련생 쪽으로 던진다
    const side = Math.floor(Math.random() * 4), p = st.p;
    const from = side === 0 ? { x: COURT.x + Math.random() * COURT.w, y: COURT.y - 34 }
      : side === 1 ? { x: COURT.x + COURT.w + 34, y: COURT.y + Math.random() * COURT.h }
        : side === 2 ? { x: COURT.x + Math.random() * COURT.w, y: COURT.y + COURT.h + 34 }
          : { x: COURT.x - 34, y: COURT.y + Math.random() * COURT.h };
    const lv = level(), aim = 40 - Math.min(30, lv * 3); // 레벨이 오를수록 더 정확하다
    const tx = p.x + (Math.random() - 0.5) * aim * 2, ty = p.y + (Math.random() - 0.5) * aim * 2;
    const d = Math.hypot(tx - from.x, ty - from.y) || 1, sp = 150 + lv * 26 + Math.random() * 40;
    st.balls.push({ x: from.x, y: from.y, vx: (tx - from.x) / d * sp, vy: (ty - from.y) / d * sp, r: 11, from, spin: 0 });
    sound?.play?.('swish', 0.35);
  }

  function tryCatch() {
    if (!st.on || st.grab > 0) return;
    st.grab = 0.45; st.grabFx = 0.25;
    const p = st.p;
    const i = st.balls.findIndex((b) => Math.hypot(b.x - p.x, b.y - p.y) < p.r + b.r + 26);
    if (i >= 0) {
      st.balls.splice(i, 1); st.score += 3; st.msg = '잡았다! +3'; st.msgT = 1;
      sound?.play?.('slap', 0.8);
    }
  }

  function step(dt) {
    st.t += dt; st.score += dt; st.grab = Math.max(0, st.grab - dt); st.grabFx = Math.max(0, st.grabFx - dt);
    st.hurt = Math.max(0, st.hurt - dt); st.msgT = Math.max(0, st.msgT - dt);
    const lv = level();
    if (lv !== st.level) { st.level = lv; st.msg = `레벨 ${lv}!`; st.msgT = 1.2; }
    // 움직이기: 키보드 또는 손가락 목표
    const p = st.p, speed = 260;
    let dx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    let dy = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (!dx && !dy && st.target) { const ex = st.target.x - p.x, ey = st.target.y - p.y, d = Math.hypot(ex, ey); if (d > 4) { dx = ex / d; dy = ey / d; } }
    const n = Math.hypot(dx, dy); if (n) { p.x += dx / n * speed * dt; p.y += dy / n * speed * dt; if (dx) p.face = Math.sign(dx); }
    p.x = Math.max(COURT.x + p.r, Math.min(COURT.x + COURT.w - p.r, p.x));
    p.y = Math.max(COURT.y + p.r, Math.min(COURT.y + COURT.h - p.r, p.y));
    // 공 던지기
    st.spawn -= dt;
    if (st.spawn <= 0) { throwBall(); if (lv >= 4 && Math.random() < 0.3) throwBall(); st.spawn = Math.max(0.45, 1.6 - lv * 0.11) * (0.7 + Math.random() * 0.6); }
    // 공 움직이기와 맞기
    for (const b of st.balls) { b.x += b.vx * dt; b.y += b.vy * dt; b.spin += dt * 10; }
    for (let i = st.balls.length - 1; i >= 0; i--) {
      const b = st.balls[i];
      if (st.hurt <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < p.r + b.r - 2) {
        st.balls.splice(i, 1); st.lives--; st.hurt = 1.2; st.msg = '아야!'; st.msgT = 0.8; sound?.play?.('slap', 1);
        if (st.lives <= 0) { gameOver(); return; }
      } else if (b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) st.balls.splice(i, 1);
    }
  }

  function gameOver() {
    st.on = false; st.over = true;
    const sc = Math.floor(st.score), prev = best();
    if (sc > prev) localStorage.setItem(BEST_KEY, sc);
    st.msg = sc > prev ? '새 최고 점수!' : ''; startBtn.textContent = '다시 하기'; startBtn.hidden = false; startBtn.focus();
  }

  // ── 그리기 ──
  function kid(x, y, face, hurt, grab) {
    g.save(); g.translate(x, y);
    if (hurt > 0 && Math.floor(hurt * 10) % 2) g.globalAlpha = 0.4;
    g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(0, 18, 16, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbf9f3'; g.strokeStyle = '#b8b09d'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(-13, -8, 26, 26, 7); g.fill(); g.stroke(); // 도복
    g.fillStyle = '#1b1a1d'; g.fillRect(-13, 4, 26, 4); // 띠
    const arm = grab > 0 ? 20 : 15;
    g.strokeStyle = '#fbf9f3'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-10, -2); g.lineTo(-arm, grab > 0 ? -12 : 6); g.moveTo(10, -2); g.lineTo(arm, grab > 0 ? -12 : 6); g.stroke();
    g.fillStyle = '#e2b493'; g.beginPath(); g.arc(0, -18, 11, 0, Math.PI * 2); g.fill(); // 얼굴
    g.fillStyle = '#2a2420'; g.beginPath(); g.arc(0, -21, 11, Math.PI, 0); g.fill(); // 머리카락
    g.fillStyle = '#2a2420'; g.fillRect(face * 3 - 1.5, -18, 3, 3);
    g.restore();
  }
  function thrower(x, y) {
    g.fillStyle = '#2f66b8'; g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e2b493'; g.beginPath(); g.arc(x, y - 3, 6, 0, Math.PI * 2); g.fill();
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#cfe0d6'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e9c98f'; g.fillRect(COURT.x, COURT.y, COURT.w, COURT.h);
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(COURT.x, COURT.y, COURT.w, COURT.h);
    g.beginPath(); g.arc(COURT.x + COURT.w / 2, COURT.y + COURT.h / 2, 46, 0, Math.PI * 2); g.stroke();
    for (const [x, y] of [[200, 30], [360, 30], [520, 30], [690, 150], [690, 290], [200, 410], [360, 410], [520, 410], [30, 150], [30, 290]]) thrower(x, y);
    for (const b of st.balls) {
      g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(b.x + 3, b.y + 8, b.r, b.r * 0.4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d6452f'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff6'; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y, b.r * 0.6, b.spin, b.spin + 2); g.stroke();
    }
    if (st.grabFx > 0) { g.strokeStyle = `rgba(63,147,80,${st.grabFx * 3})`; g.lineWidth = 3; g.beginPath(); g.arc(st.p.x, st.p.y, st.p.r + 30, 0, Math.PI * 2); g.stroke(); }
    kid(st.p.x, st.p.y, st.p.face, st.hurt, st.grab);
    if (st.msgT > 0) { g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#1f2a2a'; g.fillText(st.msg, W / 2, COURT.y + 44); }
    if (!st.on) {
      g.fillStyle = 'rgba(244,239,226,.88)'; g.fillRect(COURT.x + 80, COURT.y + 80, COURT.w - 160, COURT.h - 160);
      g.textAlign = 'center'; g.fillStyle = '#1f2a2a'; g.font = 'bold 30px sans-serif';
      g.fillText(st.over ? `${Math.floor(st.score)}점!` : '피구', W / 2, H / 2 - 8);
      g.font = '16px sans-serif';
      g.fillText(st.over ? (st.msg || `최고 점수 ${best()}점`) : '시작을 누르세요', W / 2, H / 2 + 24);
    }
    hud.textContent = `${'♥'.repeat(Math.max(0, st.lives))}${'♡'.repeat(3 - Math.max(0, st.lives))}  ·  ${Math.floor(st.score)}점  ·  레벨 ${level()}  ·  최고 ${best()}점`;
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (st.on) step(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }

  // ── 입력 ──
  const onKey = (e) => {
    const k = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'].includes(k)) {
      if (e.target.tagName === 'BUTTON' && k === 'Space' && !st.on) return; // 버튼 누르기는 그대로
      e.preventDefault();
      if (e.type === 'keydown') { if (k === 'Space') tryCatch(); else keys.add(k); } else keys.delete(k);
    }
  };
  const toCourt = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  canvas.addEventListener('pointerdown', (e) => { st.target = toCourt(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (st.target) st.target = toCourt(e); });
  const up = () => { st.target = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  catchBtn.onclick = () => tryCatch();
  startBtn.onclick = () => { sound?.wake?.(); reset(); st.on = true; startBtn.hidden = true; canvas.focus?.(); };

  reset(); last = performance.now(); raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); };
}
