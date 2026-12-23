// 共同創作：書架。接力小說（cowrite-story）、設定角色（cowrite-oc）、共同漫畫（cowrite-comic）、同人創作室（cowrite-studio）。
//   work   一件作品：title、body、data.t 哪一種
//     story data { max 一段幾字, order 'turn', who 順序, turn 讓給誰 }   一段＝part { body, title 章名, data.prev }
//     oc    data { age race … 各欄, pal 色票, pics 設定圖 }               關係、小故事＝part { data.at: 'rel' | 'tale' }
//     comic data { dir 'rtl' }                                            一頁＝part { body 分鏡, data.canvas 畫板的紙 }
//     data.studio 屬於哪個創作室、data.project 屬於哪個專案（project 小程式）
//   studio 同人創作室：title 作品名、body 規則、data { warn 避雷標籤 }
import { h, btn, field, input, area, chips, segmented, css, section, svg } from '../social/kit.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { TYPES, book, drawn, figure, moved } from './cowrite-kit.mjs';
import { frameArt } from './draw.mjs';
import { openStory } from './cowrite-story.mjs';
import { openOc } from './cowrite-oc.mjs';
import { openComic } from './cowrite-comic.mjs';
import { openStudio, editStudio, studioCard } from './cowrite-studio.mjs';

const OPEN = { story: openStory, oc: openOc, comic: openComic };
export const openWork = (app, w) => OPEN[w.data.t]?.(app, w.id);
/** 書架上不放創作室裡的（先看過規則與避雷標籤才看得到）；創作室關掉之後會回到書架 */
const works = (app) => app.store.list('work', { where: (w) => OPEN[w.data.t] && !app.store.get(w.data.studio) }).map((w) => [w, moved(app, w)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './cowrite.css'), css(import.meta.url, './draw.css')]); home(app); if (item === 'studio') { const all = app.store.list('studio'); if (all.length === 1) openStudio(app, all[0].id); else if (!all.length && !locked(app)) make(app, 'studio'); return; }
    const x = item && app.store.get(item), w = x?.kind === 'part' ? app.store.get(x.parent) : x; if (w?.kind === 'studio') openStudio(app, w.id); else if (w?.kind === 'work') openWork(app, w);
  },
  brief(app) { const w = works(app)[0]; return w ? w.title || TYPES[w.data.t][0] : null; }
};

function home(app) {
  let more = 24;
  app.page((v) => {
    const art = drawn(app, v); v.title('共同創作', { sub: app.room.title }); v.right(app.more());
    v.draw(() => {
      const all = works(app), rooms = app.store.list('studio', { sort: (a, b) => b.changed - a.changed }), can = !locked(app); v.foot((all.length || rooms.length) && can ? btn('新作品', () => choose(app), { kind: 'main' }) : null);
      if (!all.length && !rooms.length) return [lockBar(app), can ? h('div.cw-first', { key: 'first' }, h('h2', '這次一起做什麼'), kinds(app, (k) => make(app, k))) : h('p.so-wait', '書架上還沒有作品')];
      return [lockBar(app), rooms.length > 0 && section('創作室', { key: 'rooms', class: 'cw-rooms' }, h('div', { class: rooms.length > 1 && 'many' }, rooms.map((s) => studioCard(app, s)))),
        all.length > 0 && h('div.cw-shelf', { key: 'shelf' }, all.slice(0, more).map((w) => book(app, art, w, () => openWork(app, w)))), all.length > more && btn('看更早的', () => { more += 24; v.redraw(); }, { kind: 'text', block: true, key: 'more' })];
    });
  });
}
/** 四種空白的樣子：翻開的稿紙、人的輪廓、分格、一疊東西 */
const lines = () => svg('svg.cw-draft', { viewBox: '0 0 150 200', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M38 40h40M38 70h76M38 88h76M38 106h76M38 124h52' })), stack = () => svg('svg.cw-draft', { viewBox: '0 0 150 200', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M30 50h52v66H30zM94 50h26v28H94zM94 90h26v26H94zM30 130h90v22H30z' }));
const drafts = { story: lines, oc: figure, comic: () => frameArt('big'), studio: stack };
function kinds(app, onpick) { return h('div.cw-kinds', { key: 'kinds' }, [...Object.entries(TYPES).map(([k, x]) => [k, x[0], x[3]]), ['studio', '同人創作室', '一部作品，大家創作']].map(([k, t, s]) => h('button', { key: k, onclick: () => onpick(k) }, h('i.sheet', { class: k }, drafts[k]()), h('b', t), h('small', s)))); }
/** 選一種作品；studio 給了就放進那個創作室 */
export function choose(app, o = {}) { const l = app.stage.sheet({ title: '新作品', body: () => kinds(app, (k) => { l.close(); make(app, k, o); }) }); }
export function make(app, k, o = {}) {
  if (locked(app)) { app.toast('你們現在不是好友，不能新增'); return; }
  if (k === 'studio') { editStudio(app).then((id) => id && openStudio(app, id)); return; }
  const f = { title: '', body: '', max: '', order: '', who: app.room.people.map((p) => p.id), dir: 'ltr' }, two = app.room.direct;
  const go = app.run(async () => {
    const title = f.title.trim(); if (!title && k !== 'story') { app.toast(k === 'oc' ? '先取一個名字' : '輸入作品名稱'); return; } if (f.order && f.who.length < 2) { app.toast('輪流至少要兩個人'); return; }
    const data = { t: k, tint: app.store.list('work').length % 6, ...(o.studio ? { studio: o.studio } : {}), ...(k === 'story' ? { ...(f.max ? { max: +f.max } : {}), ...(f.order ? { order: 'turn', who: f.who } : {}) } : k === 'comic' && f.dir === 'rtl' ? { dir: 'rtl' } : {}) };
    const p = app.store.add('work', { title, body: f.body.trim(), data }); try { await p; } catch (e) { oops(app)(e); return; } l.close(); OPEN[k](app, p.id);
  });
  const l = app.stage.sheet({ title: TYPES[k][0], focus: true, body: () => [field(k === 'oc' ? '名字' : k === 'story' ? '書名' : '作品名稱', input({ value: f.title, max: 40, placeholder: k === 'story' ? '可以之後再取' : k === 'oc' ? '角色叫什麼' : '輸入名稱', oninput: (t) => { f.title = t; } }), { key: 't' }),
    k === 'story' && [field('開場設定', area({ value: f.body, max: 2000, rows: 2, placeholder: '時間、地點、人物', oninput: (t) => { f.body = t; } }), { key: 'b' }), rules(app, f, () => l.redraw(), two)],
    k === 'comic' && h('div.so-fld', { key: 'd' }, h('div.lb', h('span', '翻頁方向')), segmented([['ltr', '往左翻'], ['rtl', '往右翻']], f.dir, (x) => { f.dir = x; l.redraw(); }, { label: '翻頁方向' }))],
  foot: () => btn('開始', go, { kind: 'main', block: true }) });
}
/** 接力小說的約定：怎麼接、順序、一段幾字（新增與修改共用） */
export const rules = (app, f, redraw, two = app.room.direct) => [h('div.so-fld', { key: 'o' }, h('div.lb', h('span', '怎麼接')), segmented([['', '誰都能接'], ['turn', '輪流']], f.order, (x) => { f.order = x; redraw(); }, { label: '怎麼接' })),
  f.order === 'turn' && !two && h('div.so-fld', { key: 'w' }, h('div.lb', h('span', '順序')), pickPeople(app.room, f.who, (x) => { f.who = x; redraw(); }), f.who.length > 1 && h('p.hint', { 'data-no-hans': '' }, f.who.map((p) => (p === app.me ? '我' : app.room.nameOf(p))).join(' → '))),
  h('div.so-fld', { key: 'm' }, h('div.lb', h('span', '一段最多')), chips([['', '不限'], ['100', '100 字'], ['200', '200 字'], ['500', '500 字'], ['1000', '1000 字']], String(f.max || ''), (x) => { f.max = x; redraw(); }, { label: '一段最多' }))];
