// 띠 묶기 게임: 섞인 순서 카드에서 다음에 할 일을 차례로 골라 띠를 묶는다.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export const STEPS = [
  '띠 가운데를 배꼽 앞에 댄다',
  '띠를 허리 뒤로 돌려 두 번 감는다',
  '두 끝의 길이를 똑같이 맞춘다',
  '왼쪽 끝을 오른쪽 끝 위로 엇건다',
  '위에 있는 끝을 두 겹 띠 아래로 넣어 위로 뺀다',
  '아래 끝으로 고리를 만들고 위 끝을 그 위로 접는다',
  '고리 사이로 빼내 양쪽으로 당겨 조인다',
];

const WHITE = { name: '흰띠', belt: ['#f6f3ea'] };

function shuffle(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  if (b.every((v, i) => v === a[i])) return shuffle(a);
  return b;
}

/** 단계 k(0~7) 까지 한 그림. belt: [바탕, 줄] 색, half: 위아래 반반 */
function draw(svg, k, { belt: [c1, c2 = c1], half }) {
  const edge = '#00000055';
  svg.replaceChildren();
  const add = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [a, v] of Object.entries(attrs)) n.setAttribute(a, v); svg.append(n); return n; };
  const defs = add('defs', {});
  const g = document.createElementNS(NS, 'linearGradient');
  Object.entries({ id: 'beltfill', x1: 0, y1: 0, x2: 0, y2: 1 }).forEach(([a, v]) => g.setAttribute(a, v));
  const stops = half ? [[0, c1], [0.5, c1], [0.5, c2], [1, c2]] : [[0, c1], [0.38, c1], [0.38, c2], [0.62, c2], [0.62, c1], [1, c1]];
  for (const [o, c] of stops) { const s = document.createElementNS(NS, 'stop'); s.setAttribute('offset', o); s.setAttribute('stop-color', c); g.append(s); }
  defs.append(g);

  // 수련생 (도복 윗옷과 바지)
  add('path', { d: 'M70 250 L74 300 L118 300 L120 262 L122 300 L166 300 L170 250 Z', fill: '#f4f1e9', stroke: '#c9c2b2', 'stroke-width': 2 });
  add('path', { d: 'M60 40 Q120 22 180 40 L196 70 L188 252 L52 252 L44 70 Z', fill: '#fbf9f3', stroke: '#c9c2b2', 'stroke-width': 2 });
  add('path', { d: 'M92 34 L120 98 L148 34', fill: '#e2b493', stroke: '#2c3440', 'stroke-width': 7, 'stroke-linejoin': 'miter' });
  add('circle', { cx: 120, cy: 14, r: 0 });
  add('path', { d: 'M100 32 Q120 4 140 32', fill: '#e2b493' });

  const band = (y, x0 = 52, x1 = 188, h = 18) => add('rect', { x: x0, y, width: x1 - x0, height: h, rx: 3, fill: 'url(#beltfill)', stroke: edge, 'stroke-width': 1.5 });
  const end = (d, w = 15) => { add('path', { d, fill: 'none', stroke: edge, 'stroke-width': w + 3, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' }); add('path', { d, fill: 'none', stroke: 'url(#beltfill)', 'stroke-width': w, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' }); };
  const flat = (d) => { add('path', { d, fill: 'none', stroke: edge, 'stroke-width': 18, 'stroke-linecap': 'butt' }); add('path', { d, fill: 'none', stroke: c1, 'stroke-width': 15, 'stroke-linecap': 'butt' }); };

  if (k === 0) { flat('M8 318 L232 318'); return; } // 아직 손에 들고 있다
  if (k === 1) { flat('M2 162 L238 162'); add('circle', { cx: 120, cy: 162, r: 3, fill: '#d33' }); return; }
  band(150); add('line', { x1: 54, y1: 159, x2: 186, y2: 159, stroke: edge, 'stroke-width': 1 }); // 두 겹
  if (k === 2) { end('M64 164 L44 214'); end('M176 164 L206 246'); return; }
  if (k === 3) { end('M64 164 L42 232'); end('M176 164 L198 232'); return; }
  if (k === 4) { end('M176 164 Q140 178 100 226'); end('M64 164 Q100 178 140 226'); return; }
  if (k === 5) { end('M120 200 Q118 150 122 104'); band(150); add('line', { x1: 54, y1: 159, x2: 186, y2: 159, stroke: edge, 'stroke-width': 1 }); end('M128 168 Q126 200 112 232'); return; }
  if (k === 6) {
    end('M124 168 Q150 182 140 204 Q126 222 110 204 Q104 186 122 176'); // 아래 끝으로 만든 고리
    end('M122 132 Q140 150 132 182 Q128 200 112 214'); // 위 끝을 고리 위로 접는다
    return;
  }
  // 다 묶었다: 가운데 매듭과 같은 길이로 늘어진 두 끝
  end('M114 172 L92 238'); end('M126 172 L148 238');
  add('rect', { x: 106, y: 146, width: 28, height: 28, rx: 6, fill: 'url(#beltfill)', stroke: edge, 'stroke-width': 2 });
}

export function beltGame(root, { sound, belts = [] }) {
  const choices = [WHITE, ...belts];
  let pick = choices[choices.length - 1], order = [], k = 0, miss = 0, t0 = 0, timer = 0;

  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 240 330'); svg.setAttribute('class', 'bg-figure'); svg.setAttribute('role', 'img');
  const say = el('p', { className: 'bg-say' });
  const cards = el('div', { className: 'bg-cards' });
  const info = el('div', { className: 'bg-info' });
  const colors = el('div', { className: 'bg-colors', role: 'group', ariaLabel: '띠 색 고르기' });
  for (const b of choices) {
    const sw = el('button', { type: 'button', className: 'bg-swatch', title: b.name, onclick: () => { pick = b; for (const o of colors.children) o.setAttribute('aria-pressed', o === sw); draw(svg, k, pick); } }, b.name);
    sw.style.setProperty('--c1', b.belt[0]); sw.style.setProperty('--c2', b.belt[1] || b.belt[0]);
    sw.setAttribute('aria-pressed', b === pick); colors.append(sw);
  }
  root.append(el('div', { className: 'bg-wrap' }, el('div', { className: 'bg-left' }, svg, colors), el('div', { className: 'bg-right' }, say, info, cards)));

  const showInfo = () => { info.textContent = `${k} / ${STEPS.length} 단계 · 실수 ${miss}번 · ${((performance.now() - t0) / 1000).toFixed(0)}초`; };
  function start() {
    order = shuffle(STEPS.map((_, i) => i)); k = 0; miss = 0; t0 = performance.now();
    say.textContent = '먼저 무엇을 할까요? 순서대로 눌러 보세요.';
    cards.replaceChildren(...order.map((i) => el('button', { type: 'button', className: 'bg-card', onclick: (e) => choose(i, e.currentTarget) }, STEPS[i])));
    draw(svg, 0, pick); showInfo();
    clearInterval(timer); timer = setInterval(showInfo, 500);
  }
  function choose(i, btn) {
    sound?.wake?.();
    if (btn.disabled) return;
    if (i !== k) {
      miss++; say.textContent = '앗, 그건 아직이에요. 다시 생각해 보세요!';
      btn.classList.remove('no'); void btn.offsetWidth; btn.classList.add('no'); showInfo(); return;
    }
    k++; btn.disabled = true; btn.dataset.n = k; btn.classList.add('ok');
    draw(svg, k, pick); showInfo();
    if (k < STEPS.length) { sound?.play('swish', 0.5); say.textContent = `잘했어요! ${k}단계: ${STEPS[i]}`; return; }
    clearInterval(timer); sound?.play('slap', 1);
    const sec = (performance.now() - t0) / 1000, stars = miss === 0 ? 3 : miss <= 2 ? 2 : 1;
    say.replaceChildren(el('strong', { textContent: `${pick.name}를 다 묶었어요! ` }), el('span', { className: 'bg-stars', textContent: '★'.repeat(stars) + '☆'.repeat(3 - stars) }));
    info.textContent = `${sec.toFixed(1)}초 · 실수 ${miss}번`;
    cards.append(el('button', { type: 'button', className: 'chip bg-again', textContent: '다시 하기', onclick: start }));
  }
  start();
  return () => clearInterval(timer);
}
