// 聊天進階：多選與轉發、引用、書籤、收藏、提醒、定時、訊息串、搜尋、翻譯、草稿、@ 提到。每一塊在 os/link/chat/，整頁的畫面在 os/social/。
// 打開聊天室時問一次 extras（我在這裡的記號）；伺服器還沒更新就什麼都不出現，舊的收藏、搜尋、引用照常用。
import { h, row, list, section, switchRow } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { style } from '../social/chatkit.mjs';
import { bundleCard } from '../social/bundle.mjs';
import float from './chat/float.mjs';
import jump from './chat/jump.mjs';
import look from './chat/look.mjs';
import menu from './chat/menu.mjs';
import pick from './chat/pick.mjs';
import compose from './chat/compose.mjs';
import translate from './chat/translate.mjs';
import due from './chat/due.mjs';

export default async function (X) {
  await style().catch(() => {});
  const { S } = X, memo = new Map(), acts = new Set(), act = X.act; X.act = (n, fn) => { acts.add(n); return act(n, fn); };   // 記下別的擴充有哪些動作（長截圖有裝才放那顆按鈕）
  const K = { ready: [], has: (n) => acts.has(n), open: (key, params) => X.over.open((s) => go(s, key, params)), rows: () => { if (X.top().v === 'info') X.render(); } };
  K.float = float(X); K.pick = pick(X, K); look(X, K); K.menu = menu(X, K); K.tr = translate(X, K); K.due = { soon() {} }; K.compose = compose(X, K); const jumps = jump(X, K); K.jump = jumps.jump;

  // ---------- 聊天記錄的卡片 ----------
  X.card('card:bundle', (m) => { const c = m.meta?.card; return c ? h('button.ch-bundle', { 'data-a': m.pending ? 'noop' : 'card-open', 'data-menu': '1', 'data-id': m.id }, bundleCard(c)) : null; });
  X.act('ch-thread', (b) => K.open('thread', { room: S.chat.id, id: +b.dataset.id }));

  // ---------- 打開聊天室 ----------
  let swapped = false;
  /** 確定伺服器認得了，才把舊的收藏、搜尋、跳轉換成新的：同一件事只有一個地方 */
  function swap() {
    if (swapped) return; swapped = true;
    X.act('saved', () => K.open('favorites', { room: S.chat.id })); X.act('search', () => K.open('search', { room: S.chat.id })); X.act('jump', (b) => K.jump(+b.dataset.id)); X.act('tobottom', jumps.latest); K.due = due(X, K);
  }
  function take(C, r) {
    const was = C.ch; C.ch = { tr: was?.tr || {}, quote: was?.quote, picked: was?.picked, ink: was?.ink, on: true, sealed: r.sealed, cron: r.cron, all: r.all, marks: { ...r.marks }, favs: new Set(r.favs), reminds: { ...r.reminds }, later: r.later };
  }
  async function probe(C, tries = 0) {
    let r; try { r = await rpc('extras', { p_room: C.id }); } catch (e) { if (S.chat !== C || e.code === 'MISSING' || /^LINK_/.test(e.code || '') || tries > 3) return; setTimeout(() => S.chat === C && probe(C, tries + 1), 2000 * 2 ** tries); return; }
    memo.set(C.id, r); if (S.chat !== C) return; const first = !C.ch?.on; take(C, r); swap(); if (X.top().v === 'chat') { X.paintHead(); X.paintList(); } else K.rows(); if (first) begin(C);
  }
  const begin = (C) => { jumps.mount(C); if (C.panel === 'plus') X.setPanel('plus', true); for (const f of K.ready) Promise.resolve(f(C)).catch((e) => console.warn('[link] chat', e)); };
  X.on('close', (C) => { const c = C?.ch; if (c?.on) memo.set(C.id, { ...c, favs: [...c.favs] }); });   // 下次打開先用這一份畫，不會閃一下
  X.on('open', (C) => { const old = memo.get(C.id); if (old && !C.ch) { take(C, old); X.paintHead(); X.paintList(); begin(C); } probe(C); });

  // ---------- 聊天資訊 ----------
  X.info((i, C) => {
    if (!C.ch?.on) return null; const marks = Object.keys(C.ch.marks).length, wait = Object.keys(C.ch.reminds).length + (C.ch.later || 0), cost = K.tr.cost;
    return { at: 'main', node: section(null, list(row({ icon: 'bookmark', title: '書籤', value: marks || '', chevron: true, onclick: () => K.open('bookmarks', { room: C.id }) }), row({ icon: 'alarm', title: '提醒與定時', value: wait || '', chevron: true, onclick: () => K.open('schedule', { room: C.id }) }),
      cost != null && switchRow({ icon: 'languages', title: '自動翻譯', sub: '新來的外語翻成' + K.tr.name() + '，一則 ' + cost + ' 虹幣', on: K.tr.isAuto(C), onchange: (v) => K.tr.auto(C, v) }))) };
  });
}
