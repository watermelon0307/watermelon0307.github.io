// 做一張新的名片：先選用途，再一題一頁問最重要的五個，答完（或跳過）就是一張完整的卡。其他欄位之後在編輯頁慢慢補。
//   await openNewCard(stage, { purpose })  → 做好的名片，沒做完是 null
import { h, icon, btn, textBtn, row, list, switchRow, section, css, avatar } from '../social/kit.mjs';
import { rpc, uuid, me } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { PURPOSES, FIELDS, blank } from './fields.mjs';
import { renderCard, loadTheme } from './render.mjs';
import { thumbs } from './swap.mjs';
import { control, flush } from './fieldedit.mjs';
import { oldCards } from './bring.mjs';
await css(import.meta.url, './cards.css'); await css(import.meta.url, './edit.css');

const SAMPLE = { daily: ['慢慢認識就好', '#6B7FA3'], oc: ['自家孩子的收容所', '#8E2F3C'], anime: ['一起追這一季', '#5F7F72'], game: ['平日晚上都在', '#2F5D62'], creator: ['歡迎委託', '#7A5C86'], custom: ['', '#A3745A'] };
const seedLook = (p) => ({ theme: PURPOSES[p].theme, ...(PURPOSES[p].theme === 'araku' ? { accent: SAMPLE[p][1] } : {}) });

export function openNewCard(stage, o = {}) {
  let alias = false, old = []; const th = thumbs();
  const pick = async (purpose, data) => { const c = await openAsk(stage, { purpose, alias, data }); if (c) view.close(c); };
  if (o.purpose && PURPOSES[o.purpose]) return openAsk(stage, { purpose: o.purpose });
  const view = stage.push((v) => {
    v.title('選擇用途'); const m = me() || {};
    const face = (p) => ({ id: 'new-' + p, purpose: p, look: seedLook(p), alias, owner: alias ? null : { nickname: m.nickname, avatar: m.avatar }, data: [{ k: 'name', v: (!alias && m.nickname) || '名字' }, SAMPLE[p][0] && { k: 'line', v: SAMPLE[p][0] }].filter(Boolean) });
    v.draw(() => [
      h('div.cd-kinds', { key: 'kinds' }, Object.entries(PURPOSES).map(([k, p]) => h('button', { key: k, onclick: () => pick(k) }, th(face(k)), h('b', p.t)))),
      section(null, { key: 'more' }, list(
        switchRow({ key: 'alias', title: '另一個身分', sub: '不顯示你的帳號', on: alias, onchange: (x) => { alias = x; v.redraw(); } }),
        old.length > 0 && row({ key: 'old', title: '從次元小窩帶入', value: old.length + ' 張', onclick: async () => { const id = await stage.choose({ title: '從次元小窩帶入', items: old.map((x, i) => ({ id: String(i), title: x.title, sub: x.data.length + ' 個欄位' })) }); if (id != null) { const x = old[+id]; pick(x.purpose, await x.load()); } } })))
    ]);
    oldCards().then((l) => { if (v.alive && l.length) { old = l; v.redraw(); } }, () => {});
  });
  return view.done.then((r) => r || null);
}

function openAsk(stage, { purpose, alias, data = [] }) {
  const P = PURPOSES[purpose], id = uuid(), acct = me() || {}, map = new Map(data.map((x) => [x.k, x.v])); let i = 0, busy = false;
  if (!map.has('name') && !alias) map.set('name', acct.nickname || '');
  loadTheme(P.theme);
  const draft = () => ({ id, purpose, alias, title: '', look: seedLook(purpose), owner: alias ? null : { nickname: acct.nickname, avatar: acct.avatar }, data: [...map].filter(([, v]) => !blank(v)).map(([k, v]) => ({ k, v })) });
  const view = stage.push((v) => {
    v.title(''); v.el.classList.add('ask');
    const step = (n) => { i = n; v.body.scrollTop = 0; v.redraw(); };
    const finish = stage.run(async () => {
      if (busy) return; busy = true;
      try { const c = await rpc('card_save', { p_id: id, p_card: { purpose, alias, title: P.t, look: seedLook(purpose), data: draft().data, see: alias ? 'private' : 'friends' } }); v.ask = null; made(stage, v, c); } finally { busy = false; }
    });
    const typed = () => !!v.body.querySelector('.fe-add input')?.value.trim(); v.body.addEventListener('input', () => v.redraw());
    const next = (e) => { flush(v.body); const k = P.ask[i]; if (k === 'name' && blank(map.get('name'))) { stage.toast('請輸入名字'); return; } if (i < P.ask.length - 1) step(i + 1); else return finish(e); };
    v.guard(async () => { if (i > 0) { step(i - 1); return false; } if (![...map].some(([k, x]) => k !== 'name' && !blank(x))) return true; return stage.confirm({ title: '放棄這張名片', text: '已填的內容不會保留。', ok: '放棄', danger: true }); });
    v.draw(() => {
      const k = P.ask[i], F = FIELDS[k], val = map.get(k), last = i === P.ask.length - 1;
      v.foot(blank(val) && k !== 'name' && !typed() ? btn(last ? '完成' : '略過', next, { block: true, kind: last ? 'main' : 'ghost' }) : btn(last ? '完成' : '下一步', next, { kind: 'main', block: true }));
      return [
        h('div.ak-steps', { key: 'st', role: 'progressbar', 'aria-valuenow': i + 1, 'aria-valuemax': P.ask.length, 'aria-label': '進度' }, P.ask.map((x, n) => h('i', { key: n, class: n <= i && 'on' }))),
        h('h2.ak-q', { key: 'q' + k }, F.q || F.t),
        h('div.ak-a', { key: 'a' + k }, control({ stage, k, v: val, set: (x) => { map.set(k, x); v.redraw(); }, redraw: () => v.redraw(), alias, face: acct.avatar, ask: true }))
      ];
    });
  });
  return view.done.then((r) => r || null);
}

/** 做好了：先讓他看到自己的卡 */
function made(stage, v, c) {
  const el = renderCard(c, { size: 'full', face: me()?.avatar }); v.title('名片完成');
  v.r.replaceChildren(); v.foot(btn('繼續補充', () => { v.close(c); go(stage, 'cardedit', { id: c.id }); }, { class: 'fit' }), btn('完成', () => v.close(c), { kind: 'main' }));
  v.draw(() => h('div.cv-full.cv-born', { key: 'born', keep: true }, el));
}
