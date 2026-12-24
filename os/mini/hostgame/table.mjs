// 桌遊輔助：骰盤、計分紙、順序、計時器。骰子和抽籤由伺服器決定，其他的一筆一筆記下來，誰改的都看得到。
import { h, btn, input, segmented, chips, stepper, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { toDOM } from '../nest/tree.mjs';
import * as P from './plays.mjs';
import { die } from './art.mjs';
import { House, line, fresh, says, num } from './stage.mjs';
import { act, roll } from './desk.mjs';

const KIND = [[6, '六面'], [2, '硬幣'], [4, '四面'], [8, '八面'], [10, '十面'], [12, '十二面'], [20, '二十面'], [100, '一百']];
const dice = (v, sides, cls) => { const el = toDOM(['svg', { class: 'host-die' + (cls ? ' ' + cls : ''), viewBox: '0 0 60 60', 'aria-hidden': 'true', 'data-so': '' }, die(v, sides)]); return el; }, sum = (t) => t.data.v.reduce((a, b) => a + b, 0), face = (t) => (t.data.d === 2 ? '正面 ' + t.data.v.filter((x) => x === 1).length + ' 個' : t.data.v.length > 1 ? '一共 ' + sum(t) : '');

export function tableGame(app, v, id, ui) {
  const s = app.store, house = new House('table', { small: true }); let tab = prefs.peek('host:tab:' + id.slice(0, 8), 'dice'), n = 2, d = 6, seen = '', tray = null, rolling = false, tick = 0, clockEl = null, rang = null;
  ui.items = (g) => [g.state !== 'done' && { icon: 'check', label: '收起來，記下結果', run: app.run(() => act(app, id, 'end')) }];
  const put = (data) => s.add('turn', { parent: id, data });
  /** 記一輪，或改某一輪 */
  const write = (g, r) => { const st = P.table(app, g), val = new Map(st.who.map((p) => [p, st.score.get(r + ':' + p) ?? ''])); const sheet = app.stage.sheet({ title: '第' + num(r) + '輪', body: () => h('div.host-sheet', st.who.map((p) => h('label', { key: p }, h('span', says(app, p)), h('button', { 'aria-label': '正負號', onclick: (e) => { e.preventDefault(); const x = String(val.get(p)); val.set(p, x.startsWith('-') ? x.slice(1) : '-' + x); sheet.redraw(); } }, '±'), input({ id: 'sc-' + p, value: String(val.get(p)), mode: 'numeric', max: 7, label: '分數', placeholder: '0', oninput: (x) => val.set(p, x) })))), foot: btn('記下來', app.run(async () => { const out = {}; for (const [p, x] of val) { const k = Math.max(-99999, Math.min(99999, Math.round(+x) || 0)); if (k !== (st.score.get(r + ':' + p) ?? null)) out[p] = k; } if (Object.keys(out).length) await put({ k: 'score', r, v: out }); sheet.close(); }), { kind: 'main', block: true }) }); };
  const loop = () => { cancelAnimationFrame(tick); const run = () => { if (!v.alive || !clockEl?.isConnected) return; const c = P.table(app, s.get(id) || { data: {}, id }).clock, x = P.left(c, s.now()), t = time.track(Math.ceil(x)); if (clockEl.textContent !== t) clockEl.textContent = t; clockEl.parentNode.style.setProperty('--p', c?.of ? x / c.of : 0); if (c?.at && x <= 0) { if (rang !== c.at) { rang = c.at; navigator.vibrate?.(200); v.redraw(); } return; } if (c?.at) tick = requestAnimationFrame(run); }; run(); };
  v.on(() => cancelAnimationFrame(tick));
  const rollDice = app.run(async () => { if (rolling) return; rolling = true; v.redraw(); try { await act(app, id, 'roll', { n, d }); } finally { rolling = false; v.redraw(); } });
  /** 計分紙。收桌以後就不能改了 */
  const paper = (g, st) => { if (!st.rows) return null; const best = Math.max(...st.who.map(st.total)), done = g.state === 'done'; return h('div.host-sheetp', { key: 'score' }, h('table', h('thead', h('tr', h('th', ''), st.who.map((p) => h('th', { key: p, scope: 'col' }, says(app, p))))), h('tbody', Array.from({ length: st.rows }, (_, i) => h('tr', { key: i }, h('th', { scope: 'row' }, done ? num(i + 1) : h('button', { 'aria-label': '改第' + num(i + 1) + '輪', onclick: () => write(g, i + 1) }, num(i + 1))), st.who.map((p) => h('td', { key: p }, st.score.get(i + 1 + ':' + p) ?? ''))))), h('tfoot', h('tr', h('th', { scope: 'row' }, '總分'), st.who.map((p) => h('td', { key: p, class: st.total(p) === best && 'top' }, st.total(p))))))); };
  const PAGES = {
    dice: (g, st) => {
      const t = st.rolls.at(-1); if ((t?.id || '-') !== seen) { seen = t?.id || '-'; tray = h('div.dice', { class: t && fresh(s, t.made) && 'new' }, (t ? t.data.v : [5, 3]).map((x, i) => { const el = dice(x, t?.data.d || 6); el.style.setProperty('--i', i); el.style.setProperty('--t', ((x * 41 + i * 67) % 25) - 12 + 'deg'); return el; })); }
      v.foot(stepper(n, (x) => { n = x; v.redraw(); }, { min: 1, max: 8, label: '幾顆' }), btn('丟', rollDice, { kind: 'main', disabled: rolling, key: 'roll' }));
      return [h('div.host-tray', { key: 'tray' }, tray, h('p', t ? [says(app, t.author), h('b', face(t))] : '還沒有人丟')), chips(KIND, d, (x) => { d = x; v.redraw(); }, { label: '哪一種骰子', line: true }), st.rolls.length > 1 && h('ol.host-script.plain', { key: 'log' }, [...st.rolls].reverse().slice(1, 40).map((x) => line(x.id, says(app, x.author), x.data.d === 2 ? x.data.v.map((y) => (y === 1 ? '正' : '反')).join(' ') : x.data.v.join('　'), { free: false, end: h('small', face(x) || KIND.find(([k]) => k === x.data.d)?.[1]) })))];
    },
    score: (g, st) => { v.foot(btn('記第' + num(st.rows + 1) + '輪', () => write(g, st.rows + 1), { kind: 'main' })); return paper(g, st) || h('p.host-quiet', { key: 'quiet' }, '一輪記一次，總分會自己加。記錯了，按那一輪的數字就能改。'); },
    next: (g, st) => { const l = (st.order?.data.v || st.who).filter((p) => st.who.includes(p)), i = Math.max(0, l.indexOf(st.next)); v.foot(btn('重新抽', app.run(async () => { await act(app, id, 'draw'); const o = P.table(app, s.get(id)).order; if (o) await put({ k: 'next', to: o.data.v[0] }); }), { icon: 'shuffle', disabled: st.who.length < 2 }), btn(['換', says(app, l[(i + 1) % l.length])], app.run(() => put({ k: 'next', to: l[(i + 1) % l.length] })), { kind: 'main', disabled: l.length < 2 })); return h('ol.host-order', { key: 'order' }, l.map((p, k) => h('li', { key: p, class: k === i && 'now' }, h('button', { onclick: app.run(() => put({ k: 'next', to: p })) }, h('i', num(k + 1)), h('b', says(app, p)), k === i && h('span', p === app.me ? '輪到你' : '輪到他'))))); },
    clock: (g, st) => {
      const c = st.clock, x = P.left(c, s.now()), run = !!c?.at && x > 0, go = (data) => app.run(() => put({ k: 'clock', ...data })); clockEl ||= h('b.digits', time.track(Math.ceil(x))); queueMicrotask(loop);
      v.foot(btn('重來', go({ s: c?.of || 60, of: c?.of || 60 }), { icon: 'undo', disabled: !c }), run ? btn('暫停', go({ s: Math.ceil(x), of: c.of }), { kind: 'main', icon: 'pause' }) : btn('開始', go({ s: x > 0 ? Math.ceil(x) : c?.of || 60, of: c?.of || 60, at: s.now() }), { kind: 'main', icon: 'play' }));
      return [h('div.host-glass', { key: 'glass', class: c?.at && x <= 0 && 'over', style: { '--p': c?.of ? x / c.of : 1 } }, h('i'), clockEl, h('span', c?.at && x <= 0 ? '時間到' : run ? '大家看到的都一樣' : '停著')), chips([[30, '30 秒'], [60, '1 分鐘'], [120, '2 分鐘'], [180, '3 分鐘'], [300, '5 分鐘'], [600, '10 分鐘']], c?.of || 60, (k) => go({ s: k, of: k })(), { label: '多久', line: true })];
    }
  };
  return (g) => {
    const st = P.table(app, g), done = g.state === 'done'; v.title(g.title || '桌遊輔助', { sub: done ? '收起來了' : '' });
    if (done) { v.foot(btn('做成節目單', () => ui.poster(id), { icon: 'image' }), btn('再擺一桌', () => ui.replay(g), { kind: 'main' })); return [house.el, h('div.host-bill', { key: 'bill' }, h('small', '收桌'), h('h2', st.rows ? [says(app, [...st.who].sort((a, b) => st.total(b) - st.total(a))[0]), '第一'] : g.title || '桌遊')), roll(app, g), paper(g, st)]; }
    return [segmented([['dice', '骰子'], ['score', '計分'], ['next', '順序'], ['clock', '計時']], tab, (x) => { tab = x; prefs.set('host:tab:' + id.slice(0, 8), x); v.redraw(); }, { name: 'host-tab', label: '要用什麼' }), PAGES[tab](g, st)];
  };
}
