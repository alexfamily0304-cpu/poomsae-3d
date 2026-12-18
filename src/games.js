// 게임 모음. 게임이 늘어나면 GAMES 에 하나씩 더하면 목록에 나온다.
import { beltGame } from './games/belt.js';
import { dodgeGame } from './games/dodge.js';

export const GAMES = [
  { id: 'belt', name: '띠 묶기', about: '띠 매는 순서를 차례대로 골라 띠를 묶어 보세요.', icon: '🥋', start: beltGame },
  { id: 'dodge', name: '피구', about: '날아오는 공을 피하고, 타이밍을 맞춰 잡아 보세요. 3번 맞으면 끝!', icon: '🔴', start: dodgeGame },
];

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/** 게임 창을 만든다. open() 으로 목록을 띄운다 */
export function createGames(ctx) {
  const panel = el('div', { id: 'games-panel', hidden: true });
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', '게임');
  const box = el('div', { className: 'gp-box' });
  panel.append(box); document.body.append(panel);
  let stop = null;

  const close = () => { stop?.(); stop = null; panel.hidden = true; ctx.onClose?.(); };
  const head = (title, back) => el('div', { className: 'gp-head' },
    back ? el('button', { type: 'button', className: 'chip', textContent: '← 게임 목록', onclick: list }) : el('span'),
    el('h2', { textContent: title }),
    el('button', { type: 'button', className: 'chip', textContent: '닫기', onclick: close }));

  function list() {
    stop?.(); stop = null;
    box.replaceChildren(head('게임'), el('div', { className: 'gp-list' }, ...GAMES.map((g) => el('button', { type: 'button', className: 'gp-card', onclick: () => play(g) },
      el('span', { className: 'gp-icon', textContent: g.icon, ariaHidden: 'true' }), el('strong', { textContent: g.name }), el('span', { textContent: g.about })))),
    el('p', { className: 'gp-more', textContent: '게임은 앞으로 더 생겨요.' }));
    box.querySelector('.gp-card')?.focus();
  }
  function play(g) {
    const area = el('div', { className: 'gp-game' });
    box.replaceChildren(head(g.name, true), area);
    stop = g.start(area, ctx) || null;
  }

  panel.addEventListener('click', (e) => { if (e.target === panel) close(); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  return { open() { panel.hidden = false; list(); }, close, get isOpen() { return !panel.hidden; } };
}
