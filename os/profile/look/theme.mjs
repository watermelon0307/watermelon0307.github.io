// 一個主題：看它穿在自己身上的樣子、挑要哪幾樣、用在哪裡、分享、發布、刪除。
//   openTheme(stage, { id, theme, room, name, peer, group })   theme＝已經有的資料（先畫出來再更新）；room…＝從哪個聊天過來
import { h, avatar, btn, icon, iconBtn, paint, waiting, broken, name as word } from '../../social/kit.mjs';
import { me, minor, rpc } from '../../social/net.mjs';
import { putMedia } from '../../social/media.mjs';
import { pickAudience } from '../../social/audience.mjs';
import { pickFriends, pickRooms, shareCard, contacts } from '../../social/share.mjs';
import { snap } from '../../social/snap.mjs';
import { go } from '../../social/go.mjs';
import * as my from './mine.mjs';
import * as rooms from './room.mjs';
import { same } from './bubbles.mjs';
import { calm } from './enters.mjs';
import { mini } from './mini.mjs';
import { scene, still } from './scene.mjs';

export const PARTS = { bg: '背景', bubble: '氣泡', frame: '頭像框', enter: '進場', acc: '主色' };
export const WHO = { me: ['lock', '只有自己'], friends: ['users', '好友可以用'], all: ['globe', '所有人可以用'] };
/** 有人改了一個主題（null＝刪掉了）：工坊的清單跟著換 */
const subs = new Set(); export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); }; export const tell = (id, t) => { for (const fn of [...subs]) fn(id, t); };
const ROOM = ['bg', 'bubble', 'acc'];   // 一個聊天室能換的只有這幾樣；頭像框和進場是跟著人走的

/** 封面：把縮圖照白天的樣子畫成一張照片 */
async function cover(host, t) {
  const box = h('div.lo-cover', { 'aria-hidden': 'true', inert: true }, still(t.look, { me: me(), seed: t.id, z: 1, day: true })); host.append(box);
  try {
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 70)); if ((!t.look.bg || box.querySelector('.sk-bgd > :is(canvas, img)')) && [...box.querySelectorAll('img')].every((x) => x.complete && x.naturalWidth)) break; }
    return await putMedia(await snap(box.firstChild, { scale: 2, type: 'image/jpeg', quality: .86, width: 360, height: 480 }), { name: t.name, w: 720, h: 960 });
  } finally { box.remove(); }
}
/** 給誰用。回傳新的主題，沒改是 null */
async function publish(stage, host, t) {
  const photo = t.look.bg?.k === 'photo' || !!t.look.frame, say = (text) => (photo ? '你放的圖片也會一起公開' : text);
  const got = await pickAudience(stage, { title: '誰可以用這個主題', value: { who: t.who === 'me' ? 'friends' : t.who }, options: ['all', 'friends', 'me'], sub: { all: say('會出現在「大家的」'), friends: say('會出現在「好友的」') } });
  if (!got || got.who === t.who) return null;
  const pic = got.who !== 'me' && !t.cover ? await cover(host, t) : null, next = await rpc('theme_share', { p_id: t.id, p_who: got.who, p_cover: pic }); tell(next.id, next); return next;
}

const undo = (stage, back) => ({ action: { label: '復原', run: stage.run(back) } });
/** 套用：all 所有聊天、room 一個聊天、both 問對方要不要一起 */
async function wear(stage, t, to, parts, room) {
  const ask = (p) => rpc('theme_use', { p_id: t.id, p_to: to, p_room: room || null, p_parts: p });
  if (to === 'all') {
    const was = (await my.load()).look, now = my.got(await ask(parts)).look; stage.toast('換好了', undo(stage, async () => { await my.save(Object.fromEntries(Object.keys(PARTS).filter((k) => !same(was[k], now[k])).map((k) => [k, was[k] ?? null]))); }));
  } else if (to === 'room') {
    const was = (await rooms.load(room)).mine; rooms.got(room, await ask(parts.filter((k) => ROOM.includes(k)))); stage.toast('這個聊天換好了', undo(stage, () => rooms.save(room, { ...rooms.BARE, ...was })));
  } else { rooms.got(room, await ask(parts.filter((k) => ROOM.includes(k)))); stage.toast('問過了，對方答應就一起換', { action: { label: '收回', run: stage.run(() => rooms.pair(room, 'cancel')) } }); }
}

export function openTheme(stage, o = {}, how) {
  return stage.push((v) => {
    let t = o.theme || null, error = null, sc = null, top = null; const off = new Set();
    const parts = () => Object.keys(PARTS).filter((k) => t.look[k]), left = () => parts().filter((k) => !off.has(k)), look = () => Object.fromEntries(left().map((k) => [k, t.look[k]]));
    const put = (next) => { t = next; if (v.alive) show(); };

    // ---------- 用 ----------
    const use = stage.run(async () => {
      const on = left(), here = on.some((k) => ROOM.includes(k)); if (!here) return wear(stage, t, 'all', on);   // 只剩頭像框、進場：跟著人走，沒有「只用在這裡」
      const rest = on.some((k) => !ROOM.includes(k)) ? '頭像框和進場不會換' : '', to = await stage.choose({ title: '用在哪裡', items: o.room
        ? [{ id: 'room', icon: 'message', title: ['只用在 ', word(o.name)], sub: rest }, !o.group && { id: 'both', icon: 'users', title: ['問 ', word(o.name), ' 要不要一起用'] }, { id: 'all', icon: 'messages', title: '所有聊天' }]
        : [{ id: 'all', icon: 'messages', title: '所有聊天' }, { id: 'one', icon: 'message', title: '挑一個聊天', sub: rest }, { id: 'pal', icon: 'users', title: '跟一位好友一起用', sub: '對方答應，兩邊一起換' }] });
      if (!to) return; if (to === 'all' || o.room) return wear(stage, t, to, on, o.room);
      if (to === 'one') { const got = await pickRooms(stage, { title: '用在哪個聊天', max: 1 }); if (got?.[0]) await wear(stage, t, 'room', on, got[0].id); return; }
      const [id] = await pickFriends(stage, { title: '跟誰一起用', one: true }) || []; if (!id) return; let room; await contacts((c) => { room = c.friends.find((f) => f.id === id)?.room; }); if (room) await wear(stage, t, 'both', on, room);
    });

    // ---------- 右上角 ----------
    const change = stage.run(async () => { const next = await publish(stage, v.el, t); if (next) { put(next); stage.toast(next.who === 'me' ? '收回來了' : '發布好了', next.who === 'me' ? {} : { action: { label: '傳給朋友', run: () => share() } }); } return !!next; });
    const open = async () => { if (t.pass) return true; if (!t.mine) return false; const next = await publish(stage, v.el, t); if (next) put(next); return !!t.pass; };   // 只有自己看得到的先發布，朋友才打得開
    const share = stage.run(async () => { if (await open()) await shareCard(stage, { t: 'theme', id: t.id }, '[主題] ' + t.name); }), post = stage.run(async () => { if (await open()) await go(stage, 'compose', { card: { t: 'theme', id: t.id, title: t.name, cover: t.cover } }); });
    // 只有這一頁的時候先打開工坊，「復原」才有地方放
    const remove = stage.run(async () => { await rpc('theme_drop', { p_id: t.id }); const gone = t; tell(gone.id, null); if (stage.views.length < 2 && !stage.embedded) await go(stage, 'workshop', {}); v.close(); stage.toast('刪掉了', undo(stage, async () => { await rpc('theme_drop', { p_id: gone.id, p_back: true }); tell(gone.id, gone); })); });
    const more = (e) => stage.menu(e.currentTarget, [(t.pass || t.mine) && { icon: 'send', label: '傳給朋友', run: share }, (t.pass || t.mine) && { icon: 'camera', label: '發到朋友圈', run: post }, t.mine && { icon: 'copy', label: '複製一份', run: () => edit(true) },
      '-', t.mine ? { icon: 'trash', label: '刪掉', bad: true, run: remove } : { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'theme', ref: t.id, user: t.by.id, name: t.by.nickname, text: t.name }) }]);
    const edit = async (copy) => { const { openEditor } = await import('./maker.mjs'); const { theme, ...ctx } = o; void theme; return openEditor(stage, copy ? { ...ctx, from: t } : { ...ctx, theme: t }); };
    const like = stage.run(async () => { const was = t; put({ ...t, liked: !t.liked, likes: Math.max(0, t.likes + (t.liked ? -1 : 1)) }); try { const r = await rpc('theme_like', { p_id: t.id, p_on: t.liked }); put({ ...t, ...r }); tell(t.id, t); } catch (e) { put(was); throw e; } });

    // ---------- 畫面 ----------
    const shelf = () => { const all = parts(); return h('div.lo-shelf', { key: 'shelf', role: 'group', 'aria-label': '要用哪幾樣' }, all.map((k) => h('button', { key: k, 'aria-pressed': !off.has(k), disabled: all.length < 2, onclick: () => { if (off.has(k)) off.delete(k); else if (left().length > 1) off.add(k); else { stage.toast('至少留一樣'); return; } show(); if (k === 'enter' && !off.has(k)) sc.enter(); } }, h('span.m', { 'aria-hidden': 'true', key: k + t.at }, mini[k](t.look, me() || {})), h('b', PARTS[k])))); };
    const credit = () => t.from && h(t.from.id ? 'button' : 'p', { key: 'from', onclick: t.from.id ? () => openTheme(stage, { ...o, id: t.from.id, theme: null }) : undefined }, '改自 ', t.from.by && [word(t.from.by.nickname), ' 的'], '「', h('span', { 'data-no-hans': '' }, t.from.name), '」');
    function show() {
      if (!sc) { sc = scene({ me: me() || {}, peer: o.peer ? { ...o.peer, name: o.name } : undefined, long: true }); top = h('div.lo-top'); v.el.classList.add('lo-view', 'lo-one'); v.el.insertBefore(sc.el, v.body); v.el.insertBefore(top, v.body); v.right(iconBtn('more', '更多', more)); const hail = () => { if (!v.alive || calm() || off.has('enter')) return; if (v.el.parentNode?.querySelector('.so-toast')) setTimeout(hail, 500); else sc.enter(); }; setTimeout(hail, 700); }   // 剛存好的提示還在：等它收走再進場
      v.el.setAttribute('aria-label', '主題：' + t.name); sc.wear(look(), { quiet: true });
      paint(top, h('div.n', h('h1', { 'data-no-hans': '' }, t.name), t.mine ? null : h('button.lo-like', { 'aria-pressed': t.liked, 'aria-label': '喜歡', onclick: like }, icon('heart', t.liked ? 'fill' : undefined), t.likes ? h('span', String(t.likes)) : null)),
        t.mine ? h('button.by', { key: 'who', onclick: change }, icon(WHO[t.who][0], 17), h('span', t.held ? '有人檢舉，處理好之前只有你看得到' : t.who === 'all' && minor() ? WHO.friends[1] : WHO[t.who][1]), icon('chevron-right', 15)) : h('button.by', { key: 'by', onclick: () => go(stage, 'person', { id: t.by.id }) }, avatar(t.by, 28), h('span', word(t.by.nickname))), shelf());
      v.redraw(); v.foot(btn(t.mine ? '修改' : '改成我的', stage.run(() => edit(!t.mine)), { key: 'edit' }), btn('使用', use, { kind: 'main', key: 'use' }));
    }
    v.title(''); v.draw(() => (!t ? (error ? broken(error, load) : waiting()) : [h('div.lo-facts', { key: 'facts' }, credit(), t.uses > 0 && h('p', { key: 'uses' }, t.uses + ' 個人用過'), t.mine && t.likes > 0 && h('p', { key: 'likes' }, t.likes + ' 個人喜歡'))]));
    async function load() { try { error = null; const next = await rpc('theme', { p_id: o.id || o.theme?.id }); if (v.alive) { put(next); tell(next.id, next); } } catch (e) { if (!v.alive) return; if (t && e.code !== 'NOT_FOUND') return; if (t) { tell(t.id, null); stage.fail(e); v.close(); } else { error = e; v.redraw(); } } }
    if (t) queueMicrotask(() => v.alive && show()); load(); v.on(on((id, next) => { if (t && id === t.id && next && next !== t) put({ ...t, ...next }); }));
  }, null, how);
}
