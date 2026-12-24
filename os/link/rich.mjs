// 內文排版：Markdown、表格、公式、語音字幕、長截圖。登記方式見 ext.mjs。
import { h, copy } from '../social/kit.mjs';
import { rich, parse, plain, bareText, tall, ready } from './rich/view.mjs';
import { put } from './rich/type.mjs';
import { strip } from './rich/strip.mjs';
import { voice } from './rich/voice.mjs';

const LONG = 22;   // 超過大約這麼多行就先收起來；收起來留 17 行左右（rich.css 的 --ri-max）

export default async function (X) {
  await ready();
  const { S } = X, mem = (C) => (C.ri ||= { open: new Set(), seen: new Map() }), key = (m) => (m.id ? 'm' + m.id : 'p' + m.cid);
  X.rich = { rich, parse, plain }; X.plain = plain;   // 別的擴充也可以用同一套（AI 的答案、翻譯）
  const push = (fn) => X.over.open(fn);
  /** 一行放得下幾個中文字（用滿整列的時候）：先估、不用等排好再量，捲動的位置才不會跳 */
  const room = (C) => Math.max(200, Math.min(720, C.dom?.list?.clientWidth || 390) - 24 - 44), per = (C) => (room(C) - 28) / 15;
  const who = (C, m) => { const g = m.kind === 'bot' ? C.info?.guests?.find((x) => x.owner === m.sender && x.key === m.meta?.key) : null, p = C.mem[m.sender]; return m.kind === 'bot' ? { id: m.meta?.key, nick: m.meta?.name || '角色', avatar: g?.avatar } : { id: m.sender, nick: X.memName(m.sender), avatar: p?.avatar }; };
  /** 伺服器認過的提到：在這裡的人叫什麼都算（群暱稱、暱稱、我給的備註），長的名字先比 */
  const called = (C, m) => {
    const ids = m.meta?.mentions; if (!Array.isArray(ids) || !ids.length) return null; const out = [];
    for (const id of ids) { if (id === 'all') { out.push(['所有人', true]); continue; } const p = C.mem[id]; for (const n of new Set([p?.nick, p?.nickname, p?.remark])) if (n) out.push([n, id === X.uid()]); }
    return out.sort((a, b) => b[0].length - a[0].length);
  };

  // ---------- 內文 ----------
  /** 一則訊息的內文該怎麼畫。shape：{ ast, long, wide } */
  const shape = (C, m) => { const ast = parse(m.body, { act: m.kind === 'bot' }), long = tall(ast, per(C), m.body) > LONG; return { ast, long, wide: long || (!ast.plain && ast.wide) }; };
  X.format((m, C) => {
    const { ast, long } = shape(C, m), at = called(C, m); if (ast.plain && !long && !at) return m.body || null;   // 一般的話跟以前一模一樣：就是一段字
    const st = mem(C), k = key(m), node = rich(m.body, { ast, at, px: room(C), act: m.kind === 'bot', spoil: st.seen.get(k), shown: (n) => { const s = st.seen.get(k) || new Set(); s.add(n); st.seen.set(k, s); }, open: push, full: (stage, t) => tableFull(C, stage, t) });
    return long ? fold(C, m, node) : node;
  });
  function fold(C, m, node) {
    const st = mem(C), k = key(m), label = () => (st.open.has(k) ? '收合' : '展開');
    const flip = h('button', { 'aria-expanded': st.open.has(k), onclick: () => { st.open.has(k) ? st.open.delete(k) : st.open.add(k); const on = st.open.has(k); box.classList.toggle('open', on); flip.textContent = label(); flip.setAttribute('aria-expanded', String(on)); if (!on) box.closest('.lk-msg')?.scrollIntoView({ block: 'nearest' }); C.dom.list.dispatchEvent(new Event('scroll')); } }, label());
    node.dataset.audit = 'off';   // 收起來的時候最後一行一定會被切到
    const box = h('div.ri-fold', { class: st.open.has(k) && 'open' }, node, h('div.ri-more', flip, h('button', { onclick: () => read(C, m) }, '全文'))); return box;
  }
  const read = (C, m) => import('./rich/read.mjs').then(({ openRead }) => push((stage) => openRead(stage, { text: m.body, act: m.kind === 'bot', who: who(C, m), at: m.at, full: (s, t) => tableFull(C, s, t) }))).catch(X.fail);
  const tableFull = (C, stage, t) => import('./rich/table.mjs').then(({ openTable }) => openTable(stage, t, { room: C.id, kept: (id) => X.mini('table', id), edit: (raw, align) => tableEdit(C, stage, { raw, align }) })).catch(X.fail);
  X.look((node, m, C) => {
    if (m.kind !== 'text' && m.kind !== 'bot') return;
    if (shape(C, m).wide) node.classList.add('ri-wide');
    // 引用的那一條：原文有排版就去掉標記再放，不然會看到一堆星號
    const q = node.querySelector('.lk-quote[data-a="jump"]'), from = q && C.msgs.find((x) => x.id === +q.dataset.id && !x.recalled);
    if (from && (from.kind === 'text' || from.kind === 'bot') && q.childNodes.length === 1 && q.textContent === '引用 · ' + X.summary(from) && !parse(from.body, { act: from.kind === 'bot' }).plain) q.textContent = '引用 · ' + plain(from.body, 70);
  });
  X.menu(({ C, m, push: add }) => {
    if (m.id && !C.ch?.sealed) add('長截圖', () => pick(C, m.id));
    if ((m.kind !== 'text' && m.kind !== 'bot') || !m.body) return; const s = shape(C, m);
    if (s.long) add('看全文', () => read(C, m));
    const f = !s.ast.plain && firstMath(s.ast.k); if (f) add('改這條公式', () => formula(C, f));
    if (!s.ast.plain) add('複製成純文字', async () => X.toast((await copy(bareText(m.body, { act: m.kind === 'bot' }))) ? '複製好了' : '這個瀏覽器不讓複製'));
  });
  const firstMath = (k) => { for (const x of k) { if (typeof x === 'string') continue; if (x.t === 'math' || x.t === 'm') return x.x; const m = Array.isArray(x.k) && firstMath(x.k); if (m) return m; } return ''; };

  // ---------- 打出來的工具 ----------
  /** 跟從輸入框送出走同一條路（引用、匿名、身分都照樣），但不動輸入框裡打到一半的字 */
  const say = (C, text) => { X.over.close(); if (X.S.chat !== C) return; const out = { text, meta: {}, o: {} }; for (const f of X.ext.sends) if (f(C, out) === false) return; X.setPanel(''); X.queue('text', out.text, out.meta, out.o); };
  const tableEdit = (C, stage, from) => import('./rich/grid.mjs').then(({ openGrid }) => openGrid(stage, { ...from, room: C.id, send: (t) => say(C, t), keep: async (t) => { const { keepTable } = await import('./rich/table.mjs'); const id = await keepTable(C.id, t); X.over.close(true); if (S.chat === C) X.mini('table', id); } })).catch(X.fail);
  const formula = (C, src) => push((stage) => import('./rich/formula.mjs').then(({ openFormula }) => openFormula(stage, { room: C.id, src, send: (t) => say(C, t), insert: (t) => { X.over.close(); if (S.chat !== C) return; const i = C.dom.inp, a = i.selectionEnd ?? i.value.length, v = i.value; X.setPanel(''); i.focus({ preventScroll: true }); if (!put(i, (a && !/\s$/.test(v.slice(0, a)) ? ' ' : '') + t + (/^\s/.test(v.slice(a)) ? '' : ' '), a, a)) X.toast('輸入框放不下了，一則最多 2,000 個字'); } })).catch(X.fail));
  const bar = strip(X);
  X.tool({ id: 'ri-table', label: '表格', icon: 'table', run: (_, C) => push((stage) => tableEdit(C, stage)) });
  X.tool({ id: 'ri-math', label: '公式', icon: 'sigma', run: (_, C) => formula(C) });
  X.tool({ id: 'ri-type', label: '排版', icon: 'type', run: () => bar.toggle() });
  voice(X);

  // ---------- 長截圖 ----------
  /** 群組設成不能轉發的時候，截圖這條路也不開 */
  const shot = (C, fn) => { if (!C) return; if (C.ch?.sealed) { X.toast('這個群組的內容不能轉發'); return; } import('./rich/shot.mjs').then((s) => { if (S.chat === C) return fn(s); }).catch(X.fail); };
  const pick = (C, id = 0) => shot(C, (s) => s.openPick(X, C, id, who));
  X.act('shot', () => pick(S.chat));
  X.act('shot-pick', (ids) => { const C = S.chat, want = new Set((ids || []).map(Number)); shot(C, (s) => push((stage) => s.openShot(X, C, stage, C.msgs.filter((m) => want.has(m.id)), who))); });   // 多選之後直接看成品
  X.tool({ id: 'ri-shot', label: '長截圖', icon: 'scan-line', show: (_, C) => !C?.ch?.sealed, run: (_, C) => pick(C) });
  // 很長的圖塞進一個畫面會小到看不見：聊天室裡標「長圖」，打開來寬度佔滿、往下捲
  X.look((node, m) => {
    if (m.kind !== 'image' || !(m.meta?.h / m.meta?.w >= 2.4)) return; const b = node.querySelector('.lk-img[data-a="view"]'); if (!b) return;
    b.dataset.a = 'ri-long'; b.classList.add('ri-tall'); b.setAttribute('aria-label', '看長圖'); b.append(h('span', { 'aria-hidden': 'true' }, '長圖'));
  });
  X.act('ri-long', (b) => { const src = b.querySelector('img')?.src; if (src) push((stage) => import('./rich/shot.mjs').then((s) => s.openLong(stage, src)).catch(X.fail)); });
}
