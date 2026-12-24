// 改名片上的一格。每一種內容有自己的填法；改的時候上面那張名片跟著變，收起來就是改好了，沒有「儲存」。
//   editField(stage, { get() → 欄位, set(欄位) → 不能用的原因或空字串, remove(), move(-1|1), can:{ up, down } })
//   editWords(stage, { card, set(部分) , focus:'title|alt|line' })
//   pickField(stage, { card }) → 新的欄位 { k, l, v } 或 null
import { h, icon, btn, iconBtn, field, input, area, select, chips } from '../../social/kit.mjs';
import { KINDS, LIMIT, LABEL, MAX_FIELDS, purposeOf } from './words.mjs';

const cut = (t, n) => [...String(t).replace(/\s+/g, ' ')].slice(0, n).join(''), UNITS = ['集', '話', '章', '卷', '頁', '%', '小時', '關'];
const URL_OK = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,24}(:\d{2,5})?(\/[^\s<>"]*)?$/;
/** 有的人會貼沒有開頭的網址：補上 https；補完還是不對就說明 */
const tidy = (u) => { const t = u.trim(); return !t ? '' : /^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:').replace(/^HTTPS:/, 'https:') : 'https://' + t; };
const num = (t) => Math.min(9999, Math.max(0, parseInt(String(t).replace(/\D/g, '') || '0', 10)));
const hour = (n) => (n > 24 ? '隔天 ' : '') + String(n > 24 ? n - 24 : n).padStart(2, '0') + ':00';

/** 好幾個詞：打一個按完成就變成一塊，點一下拿掉。頓號、逗號、換行都會分開 */
function tokens(f, set, draw, at) {
  const add = (el) => { const more = String(at.word).split(/[、,，;；/\n]+/).map((x) => cut(x, LIMIT.item).trim()).filter(Boolean); at.word = ''; if (el) el.value = ''; if (!more.length) return; set((v) => [...new Set([...v, ...more])].slice(0, LIMIT.items)); draw(); };
  at.flush = () => add(null); const full = f.v.length >= LIMIT.items;
  return h('div.pc-tok', { key: 'tok' }, f.v.length > 0 && h('div.so-chips', { key: 'c' }, f.v.map((t, i) => h('button.so-chip.on', { key: t, 'aria-label': '拿掉「' + t + '」', onclick: () => { set((v) => v.filter((x) => x !== t)); draw(); } }, h('span.so-clip', { 'data-no-hans': '' }, t), icon('x', 14)))),
    full ? h('p.so-note', { key: 'full' }, '放滿 ' + LIMIT.items + ' 個了') : h('div.pc-add1', { key: 'i' }, input({ key: 'in', placeholder: f.v.length ? '再加一個' : '打一個，按完成', label: '新增一個詞', max: 80, enter: 'done', raw: true, oninput: (t, e) => { at.word = t; if (/[、,，;；]$/.test(t) && !e.isComposing) add(e.currentTarget); }, onenter: (t, e) => { at.word = t; add(e.currentTarget); } }), iconBtn('plus', '加上去', (e) => { const el = e.currentTarget.parentNode.querySelector('input'); at.word = el.value; add(el); el.focus(); })));
}
/** 打字的時候面板不重畫，f 是上次畫的時候的內容：要改其中一部分，用 set((現在的) => 新的) */
const PARTS = {
  text: (f, set) => field('內容', area({ value: f.v, max: LIMIT.text, rows: 2, tall: 150, raw: true, oninput: (t) => set(cut(t, LIMIT.text)) })),
  tags: (f, set, draw, at) => tokens(f, set, draw, at), like: (f, set, draw, at) => tokens(f, set, draw, at), nope: (f, set, draw, at) => tokens(f, set, draw, at),
  bar: (f, set, draw) => [field('名稱', input({ value: f.v.t, max: LIMIT.bar, raw: true, oninput: (t) => set((v) => ({ ...v, t: cut(t, LIMIT.bar) })) })),
    h('div.pc-pair', { key: 'n' }, field('現在', input({ value: f.v.n || '', mode: 'numeric', max: 4, placeholder: '0', oninput: (t) => set((v) => ({ ...v, n: num(t) })) })), field('總共', input({ value: f.v.of || '', mode: 'numeric', max: 4, placeholder: '不確定就留空', oninput: (t) => set((v) => ({ ...v, of: num(t) })) }))),
    chips([...new Set([...UNITS, f.v.u].filter(Boolean))].map((u) => [u, u]), f.v.u, (u) => { set((v) => ({ ...v, u: u || '' })); draw(); }, { off: true, line: true, key: 'u', label: '單位' })],
  when: (f, set, draw) => [h('div.pc-days', { key: 'days' }, chips([...'一二三四五六日'].map((d, i) => [i, d]), [...f.v.d].flatMap((x, i) => (x === '1' ? [i] : [])), (on) => { set((v) => ({ ...v, d: [0, 1, 2, 3, 4, 5, 6].map((i) => (on.includes(i) ? 1 : 0)).join('') })); draw(); }, { multi: true, key: 'd', label: '星期幾', tail: null })),
    chips([['1111100', '平日'], ['0000011', '週末'], ['1111111', '每天']], f.v.d, (d) => { set((v) => ({ ...v, d: d || '0000000' })); draw(); }, { off: true, key: 'q', label: '快速選' }),
    h('div.pc-pair', { key: 'h' }, field('從', select(Array.from({ length: 24 }, (_, i) => [i, hour(i)]), f.v.a, (x) => { const a = +x; set((v) => ({ ...v, a, b: Math.min(30, a + 24, Math.max(a + 1, v.b)) })); draw(); })),
      field('到', select(Array.from({ length: Math.min(30, f.v.a + 24) - f.v.a }, (_, i) => [f.v.a + 1 + i, hour(f.v.a + 1 + i)]), f.v.b, (x) => { set((v) => ({ ...v, b: +x })); draw(); })))],
  rows: (f, set, draw) => { const all = (v) => (v.length ? v : [['', '']]), list = all(f.v), put = (i, j, t) => set((v) => all(v).map((r, n) => (n === i ? (j ? [r[0], cut(t, LIMIT.cell)] : [cut(t, LIMIT.cell), r[1]]) : r)));
    return [h('div.pc-rowsin', { key: 'r' }, list.map((r, i) => h('div', { key: i }, input({ value: r[0], max: LIMIT.cell, raw: true, placeholder: '項目', label: '第 ' + (i + 1) + ' 行，項目', oninput: (t) => put(i, 0, t) }), input({ value: r[1], max: LIMIT.cell, raw: true, placeholder: '內容', label: '第 ' + (i + 1) + ' 行，內容', oninput: (t) => put(i, 1, t) }), iconBtn('minus', '拿掉這一行', () => { set((v) => all(v).filter((x, n) => n !== i)); draw(); }, { disabled: list.length < 2 })))),
      list.length < LIMIT.rows && btn('加一行', () => { set((v) => [...all(v), ['', '']]); draw(); }, { kind: 'soft', small: true, icon: 'plus', key: 'more' })]; },
  link: (f, set, draw, at) => [field('顯示的字', input({ value: f.v.t, max: LIMIT.link, raw: true, placeholder: '不寫就顯示網站名稱', oninput: (t) => set((v) => ({ ...v, t: cut(t, LIMIT.link) })) })),
    field('網址', input({ value: at.url ?? f.v.u, max: LIMIT.url, raw: true, type: 'url', mode: 'url', placeholder: 'example.com', oninput: (t) => { at.url = t; const u = tidy(t), ok = !u || URL_OK.test(u); set((v) => ({ ...v, u: ok ? u : '' })); if (ok !== !at.bad) { at.bad = ok ? '' : '網址不完整，例如 example.com/name'; draw(); } } }), { error: at.bad })]
};

/** 這個面板後面要看得到名片：遮罩調淡 */
const clear = (s) => { s.dim.classList.add('pc-clear'); s.el.classList.add('pc-tool'); return s; };
export async function editField(stage, o) {
  const at = { word: '', url: undefined, bad: '', flush: null }; let over = '';
  const put = (f) => { const e = o.set(f) || ''; if (e !== over) { over = e; s.redraw(); } };
  const f0 = o.get(), s = clear(stage.sheet({ title: f0.l || KINDS[f0.k][0], onClose: () => at.flush?.(), body: () => { const f = o.get(); if (!f) return null; return [
    PARTS[f.k](f, (x) => put({ ...o.get(), v: typeof x === 'function' ? x(o.get().v) : x }), () => s.redraw.now(), at), over && h('p.pc-over', { key: 'over', role: 'alert' }, over),
    field('小標', input({ value: f.l, max: LABEL, raw: true, placeholder: KINDS[f.k][0], oninput: (t) => { const l = cut(t, LABEL); put({ ...o.get(), l }); s.title(l || KINDS[f.k][0]); } }), { key: 'l' }),
    h('div.pc-tools', { key: 't' }, iconBtn('arrow-up', '往上移', () => { o.move(-1); s.redraw(); }, { disabled: !o.can().up }), iconBtn('arrow-down', '往下移', () => { o.move(1); s.redraw(); }, { disabled: !o.can().down }), h('span'), btn('拿掉這一格', () => { at.flush = null; s.close(); o.remove(); }, { kind: 'text', icon: 'trash' }))]; } }));
  await s.done;
}
export async function editWords(stage, { card, set, focus = 'title' }) {
  let over = '', c = card; const put = (x) => { c = { ...c, ...x }; const e = set(x) || ''; if (e !== over) { over = e; s.redraw(); } };
  const s = clear(stage.sheet({ title: '名字與一句話', focus: '[data-w="' + focus + '"] input,[data-w="' + focus + '"] textarea', body: () => [
    h('div', { 'data-w': 'title', key: 'a' }, field('名字', input({ value: c.title, max: LIMIT.name, raw: true, placeholder: '圈名、CN、筆名', oninput: (t) => put({ title: cut(t, LIMIT.name) }) }))),
    h('div', { 'data-w': 'alt', key: 'b' }, field('另一個寫法', input({ value: c.alt, max: LIMIT.alt, raw: true, placeholder: '英文、羅馬字', oninput: (t) => put({ alt: cut(t, LIMIT.alt) }) }))),
    h('div', { 'data-w': 'line', key: 'c' }, field('一句話', area({ value: c.line, max: LIMIT.line, rows: 1, tall: 110, raw: true, oninput: (t) => put({ line: cut(t, LIMIT.line) }) }))), over && h('p.pc-over', { key: 'over', role: 'alert' }, over)] }));
  await s.done;
}
/** 加一格：先給這個用途常寫的，再給八種空白的 */
export async function pickField(stage, { card }) {
  if (card.fields.length >= MAX_FIELDS) { stage.toast('一張名片最多 ' + MAX_FIELDS + ' 格'); return null; }
  const used = new Set(card.fields.map((f) => f.l)), ideas = purposeOf(card.purpose).fields.filter(([, l]) => !used.has(l)), make = (k, l) => ({ k, l, v: structuredClone(KINDS[k][2]) });
  const s = clear(stage.sheet({ title: '加一格', body: () => [ideas.length > 0 && h('div.so-chips', ideas.map(([k, l]) => h('button.so-chip', { key: l, onclick: () => s.close(make(k, l)) }, icon(KINDS[k][1]), l))),
    h('div.pc-kinds', Object.entries(KINDS).map(([k, x]) => h('button', { key: k, onclick: () => s.close(make(k, ['like', 'nope', 'when', 'link'].includes(k) ? x[0] : '')) }, icon(x[1], 22), h('b', x[0]))))] }));
  const r = await s.done; return r && typeof r === 'object' ? r : null;
}
