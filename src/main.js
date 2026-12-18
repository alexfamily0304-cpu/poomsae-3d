import { FORMS } from './forms.js';
import { compileForm } from './timeline.js';
import { createRig, solve } from './rig.js';
import { Figure } from './figure.js';
import { createStage, VIEWS } from './scene.js';
import { createSound, SWISH_LEAD } from './sound.js';
import { createGames } from './games.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const gwae = (lines) => { // lines 는 아래에서 위로. 화면에는 위부터 그린다
  const g = el('span', { className: 'gwae', ariaHidden: 'true' });
  for (const v of [...lines].reverse()) g.append(el('i', { className: v ? '' : 'yin' }));
  return g;
};
const markOf = (f) => (f.mark ? el('span', { className: 'mark', ariaHidden: 'true', textContent: f.mark }) : gwae(f.lines)); // 유단자 품새는 괘 대신 한자
const keyOf = (f) => f.key || String(f.id);
const beltCss = ([a, b = a], half) => (half ? `linear-gradient(${a} 50%, ${b} 50%)` : `linear-gradient(${a} 38%, ${b} 38% 62%, ${a} 62%)`);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const stage = createStage($('view')), figure = new Figure(), rig = createRig();
stage.scene.add(figure.group);
const sound = createSound();

const cache = new Map();
const compiled = (form) => { if (!cache.has(form.id)) cache.set(form.id, compileForm(form)); return cache.get(form.id); };

const state = { form: null, c: null, t: 0, playing: false, speed: 1, loop: null, step: -1, follow: false, wait: 0 };
const FOLLOW_WAIT = 3; // 따라하기: 한 동작이 끝나면 따라 할 시간(초)
const PLAY = 'M7 4.5v15l12.5-7.5z', PAUSE = 'M6.500 5h4v14h-4zM13.500 5h4v14h-4z';

// ── 품새 고르기: 위 줄에서 묶음을, 아래 줄에서 그 묶음의 품새를 고른다 ──
const GROUPS = [
  { name: '태극', title: '태극 품새 · 유급자', pick: (f) => f.id <= 8 },
  { name: '유단자', title: '유단자 품새 · 고려부터 일여까지', pick: (f) => f.id >= 9 && f.id <= 17 },
  { name: '경연', title: '경연 품새 · 2016년에 나온 새 품새', pick: (f) => f.id >= 18 && f.id <= 27 },
  { name: '팔괘', title: '팔괘 · 옛 유급자 품새', pick: (f) => !!f.palgwae },
  { name: '옛 품새', title: '옛 시범 품새 · 2007년 무렵, 정식으로 쓰이지 않음', pick: (f) => f.id >= 36 },
].map((g) => ({ ...g, forms: FORMS.filter(g.pick) }));
const groupOf = (form) => GROUPS.find((g) => g.forms.includes(form));
const lastIn = new Map(); // 묶음마다 마지막으로 본 품새
let shownGroup = null;
const tabName = (f) => (f.palgwae ? f.tab.replace('팔괘 ', '') : f.tab || `${f.id}장`);

for (const g of GROUPS) {
  const b = el('button', { type: 'button', title: g.title, onclick: () => { openForm(lastIn.get(g) || g.forms[0]); setPlaying(true); } },
    g.name, el('small', { textContent: g.forms.length }));
  b.dataset.group = g.name; $('cats').append(b);
}
function showGroup(g) {
  if (shownGroup === g) return;
  shownGroup = g;
  for (const b of $('cats').children) b.setAttribute('aria-pressed', b.dataset.group === g.name);
  $('forms').replaceChildren(...g.forms.map((f) => {
    const b = el('button', { type: 'button', onclick: () => { openForm(f); setPlaying(true); } }, markOf(f), tabName(f));
    b.dataset.id = f.id; return b;
  }));
}

// ── 전체화면 ──
{
  const root = document.documentElement;
  const req = root.requestFullscreen || root.webkitRequestFullscreen;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  // 전체화면이 막힌 곳(아이폰, 앱 안 브라우저)에서는 옆 목록을 숨겨 화면을 넓게 쓴다
  const native = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const wide = () => document.body.classList.contains('wide');
  const show = () => { const on = native() || wide(); $('full').setAttribute('aria-pressed', on); $('full').querySelector('span').textContent = on ? '작게 보기' : '전체화면'; };
  const toggleWide = (on) => { document.body.classList.toggle('wide', on); show(); };
  $('full').onclick = async () => {
    if (native()) return exit.call(document);
    if (wide()) return toggleWide(false);
    try { // 허락을 기다리다 멈추는 브라우저도 있어서 잠깐만 기다린다
      if (!req) throw 0;
      await Promise.race([req.call(root), new Promise((_, no) => setTimeout(no, 700))]);
    } catch { if (!native()) toggleWide(true); }
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && wide()) toggleWide(false); });
  document.addEventListener('fullscreenchange', show); document.addEventListener('webkitfullscreenchange', show);
}

function openForm(form) {
  state.form = form; state.c = compiled(form); state.t = 0; state.step = -1; sound.hush();
  setLoop(false);
  const { steps, duration, lines } = state.c;
  document.title = `${form.name} · 품새 3D`;
  history.replaceState(null, '', `#${keyOf(form)}`);
  const g = groupOf(form); lastIn.set(g, form); showGroup(g);
  for (const b of $('forms').children) {
    const on = +b.dataset.id === form.id; b.setAttribute('aria-pressed', on);
    if (on) $('forms').scrollTo({ left: b.offsetLeft - $('forms').clientWidth / 2 + b.offsetWidth / 2 });
  }
  const belt = el('span', { className: 'belt' }); belt.style.background = beltCss(form.belt, form.half);
  $('about').replaceChildren(
    el('h2', {}, markOf(form), form.name),
    el('div', { className: 'meta' }, belt, `${form.beltName} · ${form.gwae}${form.hanja && form.hanja !== form.gwae ? `(${form.hanja})` : ""} · ${form.nature}`),
    el('p', { textContent: form.about }),
  );
  $('moves').replaceChildren(...steps.map((s, i) => {
    const b = el('button', { type: 'button', onclick: () => { goTo(i); $('side').classList.remove('open'); $('list').setAttribute('aria-pressed', false); } },
      el('span', { className: 'n', textContent: i && steps[i - 1].n === s.n ? '' : s.n }),
      el('span', {}, s.name, el('small', { textContent: s.note ? `${s.stance} · ${s.note}` : s.stance })),
      el('span', { className: 'shout', textContent: s.kihap ? '기합' : '' }));
    return el('li', { className: i && steps[i - 1].n === s.n ? '' : 'first' }, b);
  }));
  $('moves').scrollTop = 0;
  $('ticks').replaceChildren(...steps.flatMap((s, i) => {
    const out = [];
    if (i && steps[i - 1].n !== s.n) { const m = el('i'); m.style.left = `${(s.t0 / duration) * 100}%`; out.push(m); }
    if (s.kihap) { const m = el('i', { className: 'shout' }); m.style.left = `${(s.hit / duration) * 100}%`; out.push(m); }
    return out;
  }));
  stage.setPath(lines); figure.setBelt(form.belt, form.half); showDobok();
  apply(0, true);
}

// ── 재생 ──
function setPlaying(v) {
  if (v && state.t >= state.c.duration - 0.01) state.t = 0;
  state.playing = v;
  if (v) sound.wake(); else { sound.hush(); endWait(); }
  $('play-icon').setAttribute('d', v ? PAUSE : PLAY); $('play').setAttribute('aria-label', v ? '멈춤' : '재생');
}
const stepAt = (t) => { const s = state.c.steps; let i = 0; while (i < s.length - 1 && s[i + 1].t0 <= t) i++; return i; };
function goTo(i) {
  const s = state.c.steps[Math.max(0, Math.min(state.c.steps.length - 1, i))];
  if (state.loop) state.loop = s;
  sound.hush(); endWait();
  if (state.playing) state.t = s.t0; else state.t = Math.min(s.hit + 0.02, s.t1 - 0.001); // 멈춘 상태면 완성 자세를 보여 준다
  apply(0, false);
}
function setLoop(v) { state.loop = v ? state.c.steps[stepAt(state.t)] : null; $('loop').setAttribute('aria-pressed', !!v); if (v) setFollow(false); }
// 따라하기: 뒤에서 보며 한 동작씩 보여 주고, 끝날 때마다 잠깐 멈춰 따라 할 시간을 준다
function endWait() { state.wait = 0; $('cue').hidden = true; }
function setFollow(v) {
  state.follow = v; $('follow').setAttribute('aria-pressed', v); endWait();
  if (v) { setLoop(false); pickView('back'); setPlaying(true); }
}

function apply(dt, snap) {
  const { c } = state;
  solve(c.sample(state.t), rig); figure.update(rig, dt); stage.follow(rig.pelvis, dt, snap);
  const p = state.t / c.duration;
  $('seek').value = p; $('ticks').style.setProperty('--p', `${p * 100}%`);
  $('time').textContent = `${clock(state.t)} / ${clock(c.duration)}`;
  const i = stepAt(state.t);
  if (i !== state.step) {
    const s = c.steps[i], list = $('moves');
    list.children[state.step]?.firstChild.removeAttribute('aria-current');
    state.step = i;
    const b = list.children[i].firstChild; b.setAttribute('aria-current', 'true');
    const top = b.offsetTop - list.offsetTop;
    if (top < list.scrollTop + 40 || top > list.scrollTop + list.clientHeight - 100) list.scrollTo({ top: top - list.clientHeight * 0.35, behavior: snap ? 'auto' : 'smooth' });
    $('now-form').textContent = /^\d/.test(s.n) ? `${state.form.name} ${s.n}번` : `${state.form.name} ${s.n}`;
    $('now-name').textContent = s.name; $('now-stance').textContent = s.note ? `${s.stance} · ${s.note}` : s.stance;
    $('seek').setAttribute('aria-valuetext', `${s.n} ${s.name}`);
  }
}

$('play').onclick = () => setPlaying(!state.playing);
$('prev').onclick = () => goTo(state.step - 1);
$('next').onclick = () => goTo(state.step + 1);
$('seek').oninput = (e) => { sound.hush(); state.t = +e.target.value * state.c.duration; if (state.loop) setLoop(false); apply(0, false); };
$('loop').onclick = () => { setLoop(!state.loop); if (state.loop) setPlaying(true); };
$('follow').onclick = () => setFollow(!state.follow);
// 게임: 띠 색은 품새에 나오는 띠들로 고른다
const belts = [...new Map(FORMS.map((f) => [f.beltName, { name: f.beltName, belt: f.belt, half: f.half }])).values()];
const games = createGames({ sound, belts, onClose: () => $('games').focus() });
$('games').onclick = () => { setPlaying(false); games.open(); };
// 도복: 새 경연 품새(비각·나르샤)는 초록·주황 도복, 유단자 품새(고려부터)는 검은 도복을 고를 수 있다
let wantBlack = false, color = 'green';
const isNew = () => state.form?.nature === '경연 품새';
const canBlack = () => state.form && state.form.id >= 9 && !state.form.palgwae;
function showDobok() {
  const b = $('dobok');
  if (isNew()) {
    const next = color === 'green' ? 'orange' : 'green', ko = { green: '초록', orange: '주황' };
    b.disabled = false; b.setAttribute('aria-pressed', true); b.textContent = `${ko[color]} 도복`; b.title = `${ko[next]} 도복으로 바꾸기`;
    b.dataset.color = color; figure.setDobok(color); return;
  }
  const ok = canBlack(), on = ok && wantBlack;
  delete b.dataset.color; b.textContent = '검은 도복';
  b.disabled = !ok; b.setAttribute('aria-pressed', on);
  b.title = ok ? (on ? '흰 도복으로 바꾸기' : '검은 도복으로 바꾸기') : '검은 도복은 고려부터 입을 수 있다';
  figure.setDobok(on ? 'black' : 'white');
}
$('dobok').onclick = () => { if (isNew()) color = color === 'green' ? 'orange' : 'green'; else if (canBlack()) wantBlack = !wantBlack; showDobok(); };
const showSound = () => { $('sound').setAttribute('aria-pressed', sound.on); $('sound').title = sound.on ? '소리 끄기' : '소리 켜기'; };
$('sound').onclick = () => { sound.set(!sound.on); showSound(); };
showSound();
$('list').onclick = () => $('list').setAttribute('aria-pressed', $('side').classList.toggle('open'));
for (const v of [0.25, 0.5, 1, 1.5]) {
  const b = el('button', { type: 'button', className: 'chip', textContent: `${v}배`, onclick: () => {
    state.speed = v; for (const o of $('speeds').children) o.setAttribute('aria-pressed', o === b);
  } });
  b.setAttribute('aria-pressed', v === 1); $('speeds').append(b);
}
function pickView(id, instant) { stage.setView(id, instant); for (const o of $('views').children) o.setAttribute('aria-pressed', o.dataset.id === id); }
for (const [id, v] of Object.entries(VIEWS)) {
  const b = el('button', { type: 'button', className: 'chip', textContent: v.ko, onclick: () => pickView(id) });
  b.dataset.id = id; $('views').append(b);
}
stage.controls.addEventListener('start', () => { for (const o of $('views').children) o.setAttribute('aria-pressed', false); });
const zoomBy = (d) => { const r = stage.zoomStep(d); $('zoom-in').disabled = !r.canIn; $('zoom-out').disabled = !r.canOut; };
$('zoom-in').onclick = () => zoomBy(1); $('zoom-out').onclick = () => zoomBy(-1);

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || games.isOpen) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!state.playing); }
  else if (e.code === 'ArrowLeft') { e.preventDefault(); goTo(state.step - 1); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); goTo(state.step + 1); }
});

const box = $('stage');
const fit = () => { if (box.clientWidth && box.clientHeight) { stage.resize(box.clientWidth, box.clientHeight); stage.render(); } };
new ResizeObserver(fit).observe(box);
fit();
openForm(FORMS.find((f) => `#${keyOf(f)}` === location.hash) || FORMS[0]);
pickView('front', true);

let prev = performance.now();
function frame(now) {
  const real = Math.min(0.1, (now - prev) / 1000); prev = now;
  if (state.playing && state.wait) { // 따라 하는 시간: 자세를 멈추고 숫자를 센다
    const left = (state.wait - now) / 1000;
    if (left > 0) $('cue').querySelector('b').textContent = Math.ceil(left); else endWait();
    stage.follow(rig.pelvis, real, false);
  } else if (state.playing) {
    const before = state.t, dt = real * state.speed;
    state.t += dt;
    for (const s of state.c.sounds) { // 도복 소리는 실제 시간으로 조금 먼저 시작해야 끝나는 순간에 맞는다
      const at = s.kind === 'swish' ? s.t - SWISH_LEAD * state.speed : s.t;
      if (before < at && state.t >= at) sound.play(s.kind, s.power, s.dur && s.dur / state.speed); // 쓸리는 소리는 재생 속도에 맞춘 실제 길이
    }
    if (state.follow) { // 품 번호가 바뀌는 곳에서 멈춘다
      const st = state.c.steps, i = stepAt(before), s = st[i];
      if (st[i + 1] && st[i + 1].n !== s.n && before < s.t1 && state.t >= s.t1) {
        state.t = s.t1; state.wait = now + FOLLOW_WAIT * 1000; sound.hush();
        $('cue').querySelector('b').textContent = FOLLOW_WAIT; $('cue').hidden = false;
      }
    }
    const end = state.loop ? state.loop.loop[1] : state.c.duration;
    if (state.t >= end) { sound.hush(); if (state.loop) state.t = state.loop.loop[0]; else { state.t = end; setPlaying(false); } }
    if (state.c.steps.some((s) => s.kihap && before < s.hit && state.t >= s.hit)) { const k = $('kihap'); k.classList.remove('on'); void k.offsetWidth; k.classList.add('on'); sound.play('kihap', 1); }
    apply(dt, false);
  } else stage.follow(rig.pelvis, real, false);
  stage.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 자세 점검용: ?debug 를 붙이면 window.__poomsae.sheet(장, 보는 각도) 로 완성 자세를 한 장에 모아 볼 수 있다
if (new URLSearchParams(location.search).has('debug')) import('./debug.js').then((m) => m.install({ state, stage, figure, rig, compiled, FORMS, openForm, apply, setPlaying }));
