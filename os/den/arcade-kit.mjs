// 小遊戲共用：最佳成績、分享、成績單，和首頁每個遊戲自己的線稿。
//   score(stage, { game, score, of, note, misses, again, room }) → 開一張成績單
//   share(stage, { game, score, unit, note, make })              → 朋友圈、聊天、存成圖片
import { h, svg, icon, btn, iconBtn, list, row, section, css } from '../social/kit.mjs';
import { prefs, uid } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { GAMES } from './arcade-core.mjs';
await css(import.meta.url, './arcade.css');

/** 最佳成績：{ roles: 8 }。跟著帳號走；沒登入就留在這台 */
export const best = () => prefs.peek('arcade.best', {}) || {};
export function keepBest(game, n) { const b = best(); if (!(n > (b[game] || 0))) return false; prefs.set('arcade.best', { ...b, [game]: n }); return true; }
/** 這台裝置上玩到一半的（賓果、百題），登出或換帳號不共用 */
const key = (k) => 'warmth.arcade.' + (uid() || 'local') + '.' + k;
export const local = { get(k) { try { return JSON.parse(localStorage.getItem(key(k))); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(key(k)) : localStorage.setItem(key(k), JSON.stringify(v)); } catch { /* 空間滿了：這一局不留 */ } } };

const asData = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('圖片讀不出來')); r.readAsDataURL(b); });
/** make() 給了就連圖一起；沒有就是一行成績 */
export async function share(stage, { game, score = '', unit = '', note = '', top = false, make }) {
  const G = GAMES[game], k = await stage.choose({ title: '分享', items: [{ id: 'feed', icon: 'compass', title: '發到朋友圈' }, { id: 'chat', icon: 'send', title: '傳給好友' }, make && { id: 'save', icon: 'download', title: '存成圖片' }] }); if (!k) return;
  try {
    let blob = null; if (make && k !== 'chat') { stage.toast('正在製作圖片', { ms: 8000 }); blob = await make(); stage.toast('圖片好了', { ms: 800 }); }
    if (k === 'save') return void (await (await import('../social/media.mjs')).save(blob, G.name + '.png', 'image/png'));
    if (k === 'feed') return void go(stage, 'compose', { type: 'game', data: { game: G.name, score: String(score || '完成').slice(0, 16), unit: score === '' ? '' : unit, note: [...note].slice(0, 40).join(''), best: top, from: 'app' }, photos: blob ? [await asData(blob)] : [] });
    await (await import('../social/share.mjs')).shareCard(stage, { t: 'arcade', g: game, score: String(score).slice(0, 12), unit, note: [...note].slice(0, 40).join('') }, '[小遊戲] ' + G.name);
  } catch (e) { stage.fail(e); }
}

/** 成績單。misses：[{ q, a, from }]；room：在聊天室玩的（成績已經記好，不用另外分享） */
export function score(stage, { game, score: n, of, note = '', misses = [], again, room }) {
  const G = GAMES[game], top = keepBest(game, n) && !room;
  return stage.push((v) => {
    v.title(G.name); v.el.classList.add('ar'); if (!room) v.right(iconBtn('share', '分享', () => share(stage, { game, score: of ? n + ' / ' + of : n, unit: G.unit, note, top })));
    v.draw(() => [
      h('div.ar-score', { key: 's' }, h('span.fig', art(game, 72)), h('p.n', h('b', String(n)), of ? h('i', '/ ' + of) : null, h('span', G.unit)), top && h('span.ar-new', '新紀錄'), note && h('p.nt', note)),
      misses.length > 0 && section('錯過的', { key: 'm' }, h('ol.ar-miss', misses.map((x, i) => h('li', { key: i }, x.q && h('p', x.q), h('b', x.a), x.from && x.from !== x.a && h('small', '《' + x.from + '》'))))),
      !room && best()[game] > n && list(row({ key: 'b', title: '最佳成績', value: best()[game] + ' ' + G.unit }))
    ]);
    v.foot(btn(room ? '看大家的成績' : '回小遊戲', () => v.close()), again && btn('再玩一次', () => { v.close(); again(); }, { kind: 'main' }));
  });
}

// ---------- 線稿：每個遊戲一張，自己畫的 ----------
const P = (d, c) => svg('path', { d, class: c }), O = (cx, cy, r, c) => svg('circle', { cx, cy, r, class: c });
const ART = {
  riddle: () => [P('M10 14h34l4 4-4 4H10z', 'f'), P('M20 28h34l4 4-4 4H20zM10 42h26l4 4-4 4H10z'), P('M48 44q0-5 5-5t5 5q0 3-5 6v2M53 56v.5')],
  roles: () => [P('M24 6l8 12 8-12'), P('M14 18h36v36H14z', 'f'), O(32, 31, 6), P('M22 47q2-8 10-8t10 8M28 18v-3h8v3')],
  world: () => [P('M32 18Q22 10 8 13v34q14-3 24 5 10-8 24-5V13q-14-3-24 5z', 'f'), P('M32 18v34M15 22q6-1 11 2M15 30q6-1 11 2M38 24q5-3 11-2M38 32q5-3 11-2')],
  scene: () => [P('M6 14h52v36H6z', 'f'), P('M6 21h52M6 43h52M20 36q6-9 12-3t14-6M44 27a3 3 0 1 0-6 0M22 47h20')],
  shadow: () => [O(32, 26, 18, 'f'), P('M32 12c-6 6-9 13-6 20h12c3-7 0-14-6-20z', 's'), P('M20 48h24l3 8H17z')],
  years: () => [P('M12 6v52'), O(12, 14, 3.4, 'f'), O(12, 32, 3.4, 'f'), O(12, 50, 3.4, 'f'), P('M22 9h32v10H22zM22 45h26v10H22z'), P('M22 27h36v10H22z', 'f')],
  dna: () => [P('M14 6h36v52H14z', 'f'), P('M19 13h26M19 17h26', 'b'), P('M19 24h15M42 24h3M19 31h11M42 31h3M19 38h17M42 38h3M19 45h9M42 45h3M19 52h26')],
  type: () => [P('M10 16h24v34H10z', 'f'), P('M34 12l20 5-7 33-13-3'), P('M22 28c-5-5-10 1-6 6l6 6 6-6c4-5-1-11-6-6z', 's')],
  hundred: () => [P('M12 22h40v32H12z', 'f'), P('M16 16h32M20 10h24M19 31h26M19 38h26M19 45h14')],
  bingo: () => [P('M10 10h44v44H10zM10 24.7h44M10 39.3h44M24.7 10v44M39.3 10v44', 'f'), O(17.4, 17.4, 5, 's'), O(32, 32, 5, 's'), O(46.6, 46.6, 5, 's')]
};
export const art = (game, size = 56) => svg('svg.ar-art', { viewBox: '0 0 64 64', width: size, height: size, 'data-so': '', 'aria-hidden': 'true' }, ART[game]());
