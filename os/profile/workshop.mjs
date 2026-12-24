// 主題工坊：主題＝名字＋背景＋氣泡＋頭像框＋進場＋主色。說一句話就配一個，也看大家做的，套到所有聊天或某一個聊天。
//   openWorkshop(stage, {})                           工坊
//   openWorkshop(stage, { id })                       看一個主題（聊天裡的主題卡片點進來也是這裡）
//   openWorkshop(stage, { room, name, peer, group })  從「聊天外觀」進來：使用的時候先問要不要只用在這個聊天
import { h, broken, chips, css, empty, finder, icon, iconBtn, input, waiting, name as word } from '../social/kit.mjs';
import { cache, me, minor, rpc } from '../social/net.mjs';
import * as my from './look/mine.mjs';
import { same } from './look/bubbles.mjs';
import { cleanLook } from './look/fitting.mjs';
import { HINTS, compose } from './look/words.mjs';
import { still } from './look/scene.mjs';
import { PARTS, WHO, on, openTheme } from './look/theme.mjs';
import { openEditor } from './look/maker.mjs';

const TABS = [['all', '大家的'], ['friends', '好友的'], ['liked', '喜歡的'], ['mine', '我的']], store = cache('themes', 500000);
const NONE = { all: ['還沒有人發布', '做一個，發布之後大家都看得到。'], friends: ['好友還沒發布主題'], liked: ['還沒有喜歡的', '看到喜歡的，按一下愛心。'], mine: ['還沒做過主題', '挑上面一句話，馬上就有一個。'] };
export async function openWorkshop(stage, o = {}) {
  await Promise.all([css(import.meta.url, './look.css'), css(import.meta.url, '../link/skin.css')]); return o.id ? openTheme(stage, o) : openHome(stage, o);
}

/** 一小段真的對話，穿著這個主題。看得到才畫，一長串也不會卡 */
const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); e.target.__draw?.(); } }, { rootMargin: '300px' });
const shot = (key, make) => h('span.lo-shot', { key, keep: true, ref: (el) => { if (el.__draw) return; el.__draw = () => el.replaceChildren(make()); seen.observe(el); } });

function openHome(stage, ctx) {
  return stage.push((v) => {
    let tab = 'all', q = '', words = '', wait = 0; const pages = new Map(Object.entries(store.get() || {}).map(([k, items]) => [k + '|', { items, more: false }])), at = () => tab + '|' + q.trim();
    v.title('主題工坊', { big: true, sub: ctx.room ? ['用在 ', word(ctx.name)] : '' }); v.right(iconBtn('plus', '做一個主題', () => openEditor(stage, { ...ctx })));
    async function load(more = false) {
      const key = at(), had = pages.get(key), [area, text] = [tab, q.trim()]; if (more && (!had?.more || had.busy)) return; if (more) had.busy = true;
      try { const r = await rpc('themes', { p_tab: area, p_q: text, p_before: more ? had.items.at(-1).k : null, p_limit: 20 }); if (!v.alive) return; pages.set(key, { items: more ? [...had.items, ...r.items.filter((x) => !had.items.some((y) => y.id === x.id))] : r.items, more: r.more }); if (!more && !text) store.set({ ...store.get(), [area]: r.items }); }
      catch (e) { if (!v.alive) return; if (had?.items.length) { had.busy = false; had.more = false; if (more) stage.fail(e); } else pages.set(key, { items: [], error: e }); }
      v.redraw();
    }
    const start = (w) => openEditor(stage, w.trim() ? { ...ctx, words: w.trim() } : { ...ctx }), choose = (t) => { tab = t; q = ''; if (!pages.get(at())) v.redraw.now(); load(); v.redraw(); };
    const more = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) load(true); }, { root: v.body, rootMargin: '500px' }); v.on(() => more.disconnect());

    const card = (t, big) => h('button.lo-th', { key: t.id, class: big && 'big', onclick: () => openTheme(stage, { ...ctx, id: t.id, theme: t }), 'aria-label': t.name + (t.mine ? '' : '，' + t.by.nickname + '做的') }, shot(t.id + t.at, () => still(t.look, { me: me() || {}, seed: t.id, z: big ? .9 : .52 })), h('b', { 'data-no-hans': '' }, t.name),
      h('small', t.mine && tab === 'mine' ? [icon(WHO[t.who][0], 13), h('span', t.held ? '被檢舉' : t.who === 'all' && minor() ? '好友' : { me: '只有自己', friends: '好友', all: '所有人' }[t.who])] : word(t.by.nickname), t.likes > 0 && h('i', icon('heart', 13), String(t.likes))));
    /** 我現在身上這一套，還沒存成主題的話 */
    const wearing = (items) => { const l = cleanLook(my.mine().look), now = Object.fromEntries(Object.keys(PARTS).filter((k) => l[k]).map((k) => [k, l[k]])); if (!Object.keys(now).length || q || items.some((t) => same(t.look, now))) return null; return h('button.lo-th.now', { key: 'now', onclick: () => openEditor(stage, { ...ctx, look: now }) }, shot('now' + JSON.stringify(now), () => still(now, { me: me() || {}, seed: 'now', z: .52 })), h('b', '現在的樣子'), h('small', icon('plus', 13), h('span', '存成主題'))); };
    const seed = (s) => h('button.lo-seed', { key: s, onclick: () => start(s) }, shot(s, () => still(compose(s).look, { me: me() || {}, seed: s, z: .42, lines: 2 })), h('b', s));
    const shelf = () => {
      const p = pages.get(at()); if (!p) return waiting(); if (p.error) return broken(p.error, () => load()); const now = tab === 'mine' ? wearing(p.items) : null, big = tab !== 'mine' && !q.trim() && p.items.length !== 2;
      if (!p.items.length && !now) { const [title, text] = q.trim() ? ['找不到「' + q.trim() + '」'] : NONE[tab]; return empty({ key: 'none' + tab, small: true, title, text }); }
      return [h('div.lo-ths', { key: 'g' + at() }, now, p.items.map((t, i) => card(t, big && i === 0))), p.more && h('p.so-wait', { key: 'more', role: 'status', ref: (el) => more.observe(el) }, '再看下去')];
    };
    v.draw(() => h('div.lo-shop', { key: 'shop' },
      h('div.lo-ask', { key: 'ask' }, icon('wand', 20), input({ value: words, max: 40, placeholder: '說一句話，配成主題', label: '說一句話，配成主題', oninput: (t) => { words = t; }, onenter: (t) => start(t) }), h('button', { 'aria-label': '開始配色', title: '開始配色', onclick: () => start(words) }, icon('arrow-right', 20))),
      h('div.lo-seeds', { key: 'seeds', role: 'group', 'aria-label': '從一句話開始' }, HINTS.map(seed)),
      chips(TABS, tab, choose, { line: true, label: '看哪些主題', key: 'tabs' }),
      (q || (pages.get(tab + '|')?.items.length || 0) > 6) && finder({ value: q, placeholder: '搜尋主題或作者', oninput: (t) => { q = t; clearTimeout(wait); wait = setTimeout(() => v.alive && load(), 260); v.redraw(); } }), shelf()));
    load(); my.load().then(() => v.alive && v.redraw(), () => {}); v.onShow(() => load());
    v.on(on((id, t) => { for (const [k, p] of pages) { const i = p.items.findIndex((x) => x.id === id); if (i >= 0) p.items = t ? p.items.map((x) => (x.id === id ? { ...x, ...t } : x)) : p.items.filter((x) => x.id !== id); else if (t?.mine && k === 'mine|') p.items = [t, ...p.items]; } v.redraw(); }));
  });
}
