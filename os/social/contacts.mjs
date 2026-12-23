// 通訊錄這一組的整頁。聊天首頁的「通訊錄」分頁在 os/friends.js，這裡是它點進來的幾頁，和直接打開好友中心時的那一頁。
//   openContacts(stage)              通訊錄（從通知、別的 App 直接進好友中心時）
//   openStars(stage)                 星標朋友：加、拿掉
//   openBuddies(stage)               遊戲搭子：標籤「遊戲搭子」的人＋正在遊戲中的人＋最近一起玩過的人
//   openHidden(stage)                隱藏的聊天：好友的存在好友資料，群聊（和已經不是好友的）存在帳號設定 prefs 'rooms.hidden' = { 聊天室: { m: 隱藏前有沒有免打擾 } }
//   openRemarkOf(stage, { id })      從聊天列表長按進來，直接設備註與標籤
//   startGroup(stage)                發起群聊
import { h, iconBtn, avatar, row, list, section, finder, empty, waiting, broken, name, nameOf, time } from './kit.mjs';
import { rpc, cache, watch, maybe, prefs } from './net.mjs';
import { contacts, pickFriends } from './share.mjs';
import { moodText, chat } from './person.mjs';
import { sections } from './order.mjs';
import { go } from './go.mjs';

const book = () => cache('contacts', 2500000), dot = (f) => f.online || undefined;
const line = (stage, f, o = {}) => row({ key: f.id, person: f, dot: dot(f), title: name(nameOf(f)), sub: moodText(f.mood), chevron: false, onclick: () => go(stage, 'friend', { id: f.id }), ...o });
/** 先給上次的，再更新；改了東西叫 sync() */
function data(v, more) {
  const D = { all: book().get(), error: null, x: {} };
  D.sync = async () => { try { const [a, x] = await Promise.all([contacts(), more?.()]); D.all = a; D.x = x || {}; D.error = null; } catch (e) { D.error = e; } if (v.alive) v.redraw(); };
  v.on(watch(['list', 'mine', 'mood'], D.sync, { first: true }).stop); v.onShow(() => { D.all = book().get() || D.all; v.redraw(); });
  return D;
}
/** 改一位好友：先改畫面，失敗就改回來 */
async function patch(D, v, id, p) {
  const f = D.all.friends.find((x) => x.id === id), old = { ...f }; Object.assign(f, p); book().set(D.all); v.redraw();
  try { await rpc('friend_set', { p_friend: id, p_patch: p }); } catch (e) { Object.assign(f, old); book().set(D.all); v.redraw(); throw e; }
}

export function openContacts(stage) {
  let q = '', groups = null;
  return stage.push((v) => {
    v.title('通訊錄').right(iconBtn('user-plus', '新增好友', () => go(stage, 'add')));
    const D = data(v), open = (key) => () => go(stage, key);
    const chats = () => { if (!groups) { groups = []; rpc('rooms').then((r) => { groups = r.rooms.filter((x) => x.kind === 'group' && !x.parent); if (v.alive) v.redraw(); }, () => { groups = null; }); } return groups; };   // 開始搜尋才問
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting();
      const key = q.trim().toLowerCase(), has = (t) => !!t && t.toLowerCase().includes(key), hit = a.friends.filter((f) => !key || [f.remark, f.nick, f.nickname, f.handle, ...f.tags.map((t) => a.tags.find((x) => x.id === t)?.name)].some(has));
      const find = (a.friends.length > 8 || key) && finder({ value: q, placeholder: '搜尋好友、群聊、標籤', oninput: (t) => { q = t; v.redraw(); } });
      if (key) {
        const g = chats().filter((x) => has(x.name)), t = a.tags.filter((x) => has(x.name));
        return [find, hit.length > 0 && section('好友', { key: 'f' }, list(hit.map((f) => line(stage, f)))),
          g.length > 0 && section('群聊', { key: 'g' }, list(g.map((x) => row({ key: x.id, person: { id: x.id, nickname: x.name, avatar: x.avatar }, group: true, title: name(x.name), chevron: false, onclick: () => chat(x.id) })))),
          t.length > 0 && section('標籤', { key: 't' }, list(t.map((x) => row({ key: x.id, icon: 'tag', tone: 't1', title: name(x.name), value: String(x.n || 0), onclick: () => import('./tags.mjs').then((m) => m.openTag(stage, x.id)) })))),
          !hit.length && !g.length && !t.length && h('p.so-note', { key: 'no', style: { padding: '0 24px' } }, '沒有符合的結果')];
      }
      const stars = hit.filter((f) => f.starred), n = (x) => (x ? String(x) : '');
      return [find,
        list([['requests', 'user-plus', 't0', '新的朋友', '', a.requests], a.strangers > 0 && ['strangers', 'inbox', 't7', '陌生訊息', '', a.strangers], ['groups', 'users', 't2', '群聊', n(a.groups)], ['tags', 'tag', 't1', '好友標籤', n(a.tags.length)], ['stars', 'star', 't5', '星標朋友', n(stars.length)], ['ai', 'bot', 't3', '我的 AI 角色'], ['buddies', 'gamepad', 't4', '遊戲搭子']]
          .filter((x) => x && (!a.old || ['requests', 'groups', 'ai'].includes(x[0]))).map(([k, ic, tone, title, value, badge]) => row({ key: k, icon: ic, tone, title, value: value || '', badge: badge || 0, onclick: k === 'ai' ? () => window.WOS.go('Library.html#my') : open(k) }))),
        !a.friends.length ? empty({ title: '還沒有好友', small: true, action: { label: '新增好友', onclick: open('add') } }) : section('真人好友 ' + a.friends.length, { key: 'all' }),
        stars.length > 0 && section('★ 星標朋友', { key: '★', tight: true }, list(stars.map((f) => line(stage, f)))),
        sections(hit.filter((f) => !f.starred), nameOf).map(([l, fs]) => section(l, { key: l, tight: true }, list(fs.map((f) => line(stage, f)))))
      ];
    });
  });
}

export function openStars(stage) {
  return stage.push((v) => {
    const D = data(v), edit = stage.run(async () => {
      const was = D.all.friends.filter((f) => f.starred).map((f) => f.id), on = await pickFriends(stage, { title: '星標朋友', value: was, ok: '完成', allowEmpty: true }); if (!on) return;
      for (const id of [...on.filter((x) => !was.includes(x)).map((x) => [x, true]), ...was.filter((x) => !on.includes(x)).map((x) => [x, false])]) await patch(D, v, id[0], { starred: id[1] });
    });
    v.title('星標朋友');
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting();
      const on = a.friends.filter((f) => f.starred); v.right(on.length > 0 && iconBtn('pencil', '編輯', edit));
      return on.length ? list(on.map((f) => line(stage, f))) : empty({ icon: 'star', title: '還沒有星標朋友', action: a.friends.length ? { label: '選擇好友', onclick: edit } : { label: '新增好友', onclick: () => go(stage, 'add') } });
    });
  });
}

const BUDDY = '遊戲搭子', isTag = (t) => ['遊戲搭子', '游戏搭子'].includes(t.name.trim());
export function openBuddies(stage) {
  return stage.push((v) => {
    const D = data(v, async () => ({ ties: await maybe(rpc('ties'), {}).catch(() => ({})) }));
    const tag = () => D.all?.tags.find(isTag), inTag = () => (tag() ? D.all.friends.filter((f) => f.tags.includes(tag().id)) : []);
    const add = stage.run(async () => {
      const on = await pickFriends(stage, { title: BUDDY, value: inTag().map((f) => f.id), ok: '完成', allowEmpty: true }); if (!on) return;
      if (!tag() && !on.length) return;
      await rpc('tag_save', tag() ? { p_id: tag().id, p_members: on } : { p_name: BUDDY, p_color: 4, p_members: on }); await D.sync();
    });
    v.title(BUDDY);
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting();
      const T = D.x.ties || {}, mine = new Set(inTag().map((f) => f.id)), at = (f) => Date.parse(T[f.id]?.played || 0) || 0, lately = (f) => at(f) > Date.now() - 30 * 864e5;
      const now = a.friends.filter((f) => f.mood?.key === 'game'), rest = a.friends.filter((f) => f.mood?.key !== 'game' && (mine.has(f.id) || lately(f))).sort((x, y) => at(y) - at(x));
      v.right(now.length + rest.length > 0 && iconBtn('user-plus', '加到遊戲搭子', add));
      if (!now.length && !rest.length) return empty({ icon: 'gamepad', title: '還沒有遊戲搭子', action: a.friends.length ? { label: '選擇好友', onclick: add } : { label: '新增好友', onclick: () => go(stage, 'add') } });
      const talk = (f) => stage.run(async () => chat(f.room || (await rpc('direct', { p_friend: f.id })).room));
      return [now.length > 0 && section('正在玩', { key: 'now' }, list(now.map((f) => line(stage, f, { onclick: talk(f) })))),
        rest.length > 0 && section(now.length ? '其他搭子' : null, { key: 'rest' }, list(rest.map((f) => line(stage, f, { sub: moodText(f.mood) || (at(f) ? time.ago(at(f)) + '一起玩過' : ''), onclick: talk(f) }))))];
    });
  });
}

export function openHidden(stage) {
  return stage.push((v) => {
    const KEY = 'rooms.hidden', D = data(v, async () => { await prefs.get(KEY, {}); return Object.keys(prefs.peek(KEY, {}) || {}).length ? { rooms: (await rpc('rooms')).rooms } : {}; });
    v.title('隱藏的聊天'); v.on(prefs.on(KEY, () => v.redraw()));
    const back = (fn) => stage.run(async () => { await fn(); stage.toast('已恢復顯示'); });
    const show = (run) => h('button.so-btn.sm', { onclick: run }, '恢復');
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting();
      const away = prefs.peek(KEY, {}) || {}, pals = a.friends.filter((f) => f.hidden), rooms = (D.x.rooms || []).filter((r) => away[r.id]);
      if (!pals.length && !rooms.length) return empty({ icon: 'eye-off', title: '沒有隱藏的聊天' });
      const one = (key, lead, title, run, undo) => h('div.so-row.person', { key }, h('button.so-row-x', { onclick: run, style: { display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'left', minHeight: '44px' } }, lead, h('b', h('span.so-clip', title))), show(undo));
      return list(pals.map((f) => one(f.id, avatar(f, 44), name(nameOf(f)), stage.run(async () => chat(f.room || (await rpc('direct', { p_friend: f.id })).room)), back(() => patch(D, v, f.id, { hidden: false })))),
        rooms.map((r) => one(r.id, r.peer ? avatar(r.peer, 44) : avatar({ id: r.id, nickname: r.name, avatar: r.avatar }, 44, { group: true }), name(r.peer ? r.peer.remark || r.peer.nickname : r.name), stage.run(() => chat(r.id)), back(async () => { const x = { ...away }, was = x[r.id]; delete x[r.id]; await prefs.set(KEY, x); if (!was?.m) await rpc('room_update', { p_room: r.id, p_patch: { muted: false } }); }))));
    });
  });
}

export async function openRemarkOf(stage, { id }) {
  const page = await go(stage, 'friend', { id }), all = await contacts(), f = all.friends.find((x) => x.id === id), m = await import('./friend.mjs');
  if (!f) return page;
  m.openRemark(stage, f, all, async (p) => { await rpc('friend_set', { p_friend: id, p_patch: p }); m.patchFriend(id, p); page?.redraw?.(); });
  return page;
}
export async function startGroup(stage) {
  const m = await import('./groups.mjs'), page = m.openGroups(stage), room = await m.newGroup(stage);
  if (room) chat(room);
  return page;
}
