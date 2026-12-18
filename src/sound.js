// 동작 소리. 녹음 파일 없이 그때그때 합성한다.
//   swish: 도복 스치는 "슉"   slap: 손을 맞대어 치는 "팍"   kihap: 짧고 힘찬 "얍!"
//   rustle: 천천히 움직이는 동안 도복이 쓸리는 "스르륵"

// "슉" 은 동작이 끝나는 순간보다 이만큼(초) 먼저 시작해 끝나는 순간에 가장 세다
export const SWISH_LEAD = 0.12;

function noiseBuffer(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
// 도장 안의 짧은 울림
function roomBuffer(ctx) {
  const n = Math.floor(ctx.sampleRate * 0.4), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4; }
  return buf;
}

export function createVoice(ctx) {
  const noise = noiseBuffer(ctx);
  const out = ctx.createGain(); out.gain.value = 0.8;
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.08;
  const room = ctx.createConvolver(); room.buffer = roomBuffer(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.16;
  out.connect(limit); out.connect(room).connect(wet).connect(limit); limit.connect(ctx.destination);

  // '팍' 전용 길: 봉우리를 둥글게 눌러, 찢어지지 않으면서 훨씬 크게 들리게 한다
  const hard = ctx.createWaveShaper(), hardOut = ctx.createGain(); hardOut.gain.value = 0.92;
  hard.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.2));
  hard.connect(hardOut).connect(ctx.destination); hardOut.connect(room);

  // 걸러 낸 잡음 한 번. env: [[시각, 크기], …]
  const burst = (t, type, q, freqs, env, to = out) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = type; f.Q.value = q;
    freqs.forEach(([dt, v], i) => (i ? f.frequency.exponentialRampToValueAtTime(v, t + dt) : f.frequency.setValueAtTime(v, t + dt)));
    g.gain.setValueAtTime(0.0001, t);
    env.forEach(([dt, v]) => g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt));
    const end = env[env.length - 1][0] + 0.02;
    src.connect(f).connect(g).connect(to);
    src.start(t, Math.random() * (1 - end)); src.stop(t + end);
  };

  // 목소리: 성대 떨림(톱니파)을 입 모양 울림(포먼트) 세 개에 통과시킨다. "이"에서 "아"로 미끄러지면 "야"
  const kihapOut = ctx.createGain(); kihapOut.gain.value = 1; kihapOut.connect(limit); kihapOut.connect(room);
  const shout = (t, power) => {
    const k = 0.95 + Math.random() * 0.1, dur = 0.42, p = 0.9 * power;
    const src = ctx.createOscillator(), vib = ctx.createOscillator(), vibG = ctx.createGain();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(230 * k, t); src.frequency.exponentialRampToValueAtTime(285 * k, t + 0.07); src.frequency.exponentialRampToValueAtTime(190 * k, t + dur);
    vib.frequency.value = 31; vibG.gain.value = 7; vib.connect(vibG).connect(src.frequency); // 소리가 거칠게 갈라지는 떨림
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(p, t + 0.035); env.gain.setValueAtTime(p, t + 0.2); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(env);
    // [이 → 아 주파수, 크기]
    [[[300, 800], 1, 6], [[2200, 1250], 0.55, 9], [[2900, 2600], 0.3, 12]].forEach(([[a, b], g, q]) => {
      const f = ctx.createBiquadFilter(), fg = ctx.createGain(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(a * k, t); f.frequency.setValueAtTime(a * k, t + 0.03); f.frequency.exponentialRampToValueAtTime(b * k, t + 0.1);
      fg.gain.value = g * 3.2; env.connect(f).connect(fg).connect(kihapOut);
    });
    burst(t, 'bandpass', 1.2, [[0, 1500 * k], [0.1, 1100 * k]], [[0.02, 0.35 * p], [0.12, 0.2 * p], [dur, 0.0001]], kihapOut); // 숨소리
    for (const o of [src, vib]) { o.start(t); o.stop(t + dur + 0.05); }
  };

  // 쓸리는 소리: 잡음을 계속 흘리며 크기와 음색을 천천히 출렁이게 한다. 멈추면 hush 로 끊는다
  const rustling = new Set();
  const rustle = (t, power, dur) => {
    dur = Math.max(dur || 1, 0.4);
    const k = 0.9 + Math.random() * 0.2, p = 0.75 * power, end = t + dur;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), env = ctx.createGain(), wob = ctx.createGain();
    src.buffer = noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; hp.type = 'highpass'; hp.frequency.value = 500;
    // 팔이 지나가는 동안 음색이 올라갔다 내려온다
    f.frequency.setValueAtTime(1100 * k, t); f.frequency.linearRampToValueAtTime(2300 * k, t + dur * 0.45); f.frequency.linearRampToValueAtTime(1400 * k, end);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(p, t + Math.min(0.35, dur * 0.3));
    env.gain.setValueAtTime(p, Math.max(t + 0.35, end - 0.4)); env.gain.exponentialRampToValueAtTime(0.0001, end);
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); // 천이 쓸렸다 놓였다 하는 출렁임
    lfo.frequency.value = 1.6 + Math.random() * 1.4; depth.gain.value = 0.35; wob.gain.value = 0.65;
    lfo.connect(depth).connect(wob.gain);
    src.connect(hp).connect(f).connect(env).connect(wob).connect(out);
    src.start(t, Math.random() * 0.5); lfo.start(t); src.stop(end + 0.05); lfo.stop(end + 0.05);
    const r = { env, nodes: [src, lfo] }; rustling.add(r); src.onended = () => rustling.delete(r);
  };

  return {
    kihap(t, power = 1) { shout(t, power); },
    rustle(t, power = 1, dur = 1) { rustle(t, power, dur); },
    hush() { // 멈추거나 건너뛰면 이어지던 쓸리는 소리를 끊는다
      const now = ctx.currentTime;
      for (const r of rustling) { r.env.gain.cancelScheduledValues(now); r.env.gain.setValueAtTime(r.env.gain.value, now); r.env.gain.linearRampToValueAtTime(0, now + 0.08); r.nodes.forEach((n) => { try { n.stop(now + 0.1); } catch { /* 이미 멈춤 */ } }); }
      rustling.clear();
    },
    swish(t, power = 1) {
      const k = 0.92 + Math.random() * 0.16, p = 1.08 * Math.min(power, 1.1); // 매번 조금씩 다르게
      burst(t, 'bandpass', 0.8, [[0, 600 * k], [0.11, 2600 * k], [0.26, 900 * k]], [[0.04, 0.2 * p], [0.11, p], [0.16, 0.45 * p], [0.28, 0.0001]]);
      burst(t + 0.1, 'highpass', 0.7, [[0, 3200 * k]], [[0.004, 0.45 * p], [0.02, 0.2 * p], [0.07, 0.0001]]); // 소매 끝이 채이는 소리
    },
    slap(t, power = 1) {
      const k = 0.94 + Math.random() * 0.12, p = 2.6 * power;
      burst(t, 'bandpass', 0.7, [[0, 1700 * k], [0.09, 800 * k]], [[0.002, p], [0.035, 0.55 * p], [0.15, 0.0001]], hard);
      burst(t, 'highpass', 0.7, [[0, 3000]], [[0.001, 0.6 * p], [0.03, 0.0001]], hard);
      const o = ctx.createOscillator(), g = ctx.createGain(); // 손바닥이 눌리는 낮은 울림
      o.frequency.setValueAtTime(240 * k, t); o.frequency.exponentialRampToValueAtTime(100, t + 0.09);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * p, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g).connect(hard); o.start(t); o.stop(t + 0.17);
    },
  };
}

// 아이폰은 무음 스위치가 켜져 있으면 Web Audio 소리를 끈다.
// 소리 없는 오디오를 함께 틀어 두면 "미디어 재생"으로 바뀌어 무음 스위치와 상관없이 들린다.
function silentWav() {
  const rate = 8000, n = 800, b = new DataView(new ArrayBuffer(44 + n));
  const str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); str(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}

export function createSound() {
  let ctx = null, voice = null, on = true, keep = null;
  try { on = localStorage.getItem('poomsae-sound') !== 'off'; } catch { /* 저장소를 못 쓰면 켠 채로 시작 */ }
  return {
    get on() { return on; },
    set(v) { on = v; if (!v) { voice?.hush(); keep?.pause(); } try { localStorage.setItem('poomsae-sound', v ? 'on' : 'off'); } catch { /* 이번에만 적용 */ } if (v) this.wake(); },
    // 브라우저는 사용자가 누른 뒤에만 소리를 허용한다. 재생 버튼을 누를 때 부른다
    wake() {
      if (!on || !window.AudioContext) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* 지원하지 않는 브라우저 */ }
      if (!keep) { keep = new Audio(silentWav()); keep.loop = true; keep.setAttribute('playsinline', ''); }
      keep.play()?.catch?.(() => {});
      if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); voice = createVoice(ctx); }
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); // 전화 등으로 끊겼을 때도 다시 켠다
    },
    play(kind, power, dur) { if (on && ctx?.state === 'running') voice[kind](ctx.currentTime + 0.002, power, dur); },
    hush() { voice?.hush(); },
  };
}
