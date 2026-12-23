// 挑人、挑聊天室、把東西傳過去。推薦名片、轉發訊息、分享動態與坑單、指定誰看得到，都用這兩個面板。
import { h, btn, icon, avatar, row, finder, empty, waiting, name, nameOf, area, field } from './kit.mjs';
import { rpc, uuid, cache, fresh } from './net.mjs';
import { faces } from './media.mjs';

/** 我的通訊錄（先給上次的，再更新）：await people() → { friends:[…], tags, folders, … }，頭像已經補好 */
export async function contacts(paint) {
  const box = cache('contacts', 2500000), load = async () => { const c = await rpc('contacts', { p_known: await faces.known() }); await faces.fill(c.friends); return c; };
  return fresh(box, load, paint || (() => {}));
}
const FEW = 6;          // 這個數量以內一眼看得完：不放搜尋框，面板也不撐滿整頁
const roomy = (s, n) => s.el.classList.toggle('full', n > FEW);
const hit = (q, ...t) => t.some((x) => x && String(x).toLowerCase().includes(q));

/** 挑好友。回傳 [id…]，取消是 null。o：{ title, value, max, one, ok, only:(f)=>bool, allowEmpty } */
export async function pickFriends(stage, o = {}) {
  let data = null, error = null, q = '', on = new Set(o.value || []);
  const s = stage.sheet({ title: o.title || '選朋友', body: () => {
    if (!data) return error ? empty({ icon: 'refresh', title: '通訊錄沒有載入', text: error.message, action: { label: '再試一次', onclick: load } }) : waiting();
    const key = q.trim().toLowerCase(), all = data.friends.filter((f) => !o.only || o.only(f)), list = all.filter((f) => !key || hit(key, nameOf(f), f.nickname, f.handle, ...f.tags.map((t) => data.tags.find((x) => x.id === t)?.name)));
    if (!all.length) return empty({ icon: 'users', title: '還沒有朋友', text: '加了好友之後，就能在這裡選。' });
    return [all.length > FEW && finder({ value: q, placeholder: '名字、虹信號或標籤', oninput: (t) => { q = t; s.redraw(); } }),
      list.length ? h('div.so-list.flat', list.map((f) => row({ key: f.id, person: f, title: name(nameOf(f)), sub: f.handle, checked: on.has(f.id), onclick: () => { if (o.one) { s.close([f.id]); return; } if (on.has(f.id)) on.delete(f.id); else if (o.max && on.size >= o.max) { stage.toast('最多選 ' + o.max + ' 位'); return; } else on.add(f.id); s.redraw(); foot(); } }))) : h('p.so-note', '沒有符合的朋友。')];
  } });
  const foot = () => { if (!o.one) s.foot(btn((o.ok || '選好了') + (on.size ? '（' + on.size + '）' : ''), () => s.close([...on]), { kind: 'main', block: true, disabled: !on.size && !o.allowEmpty })); };
  const load = () => contacts((d) => { data = d; roomy(s, d.friends.filter((f) => !o.only || o.only(f)).length); s.redraw(); }).catch((e) => { error = e; s.redraw(); });
  foot(); load(); const r = await s.done; return Array.isArray(r) ? r : null;
}

/** 挑聊天室（好友的私聊和群組）。回傳 [{ id, name }]，取消是 null。o：{ title, max, note:true 可以附一句話 } → 有 note 時陣列上多一個 .note */
export async function pickRooms(stage, o = {}) {
  let rooms = null, error = null, q = '', note = ''; const on = new Map(), max = o.max || 9;
  const label = (r) => (r.kind === 'group' ? r.name || '群聊' : nameOf(r.peer));
  const s = stage.sheet({ title: o.title || '傳給', body: () => {
    if (!rooms) return error ? empty({ icon: 'refresh', title: '聊天列表沒有載入', text: error.message, action: { label: '再試一次', onclick: load } }) : waiting();
    const key = q.trim().toLowerCase(), list = rooms.filter((r) => !key || hit(key, label(r), r.peer?.nickname));
    if (!rooms.length) return empty({ icon: 'messages', title: '還沒有聊天', text: '先加一個好友，才有地方可以傳。' });
    return [rooms.length > FEW && finder({ value: q, placeholder: '找聊天', oninput: (t) => { q = t; s.redraw(); } }),
      h('div.so-list.flat', list.map((r) => row({ key: r.id, person: r.kind === 'group' ? { id: r.id, nickname: label(r), avatar: r.avatar } : r.peer, group: r.kind === 'group', title: name(label(r)), sub: r.kind === 'group' ? r.n + ' 位成員' : '', checked: on.has(r.id), onclick: () => { if (on.has(r.id)) on.delete(r.id); else if (on.size >= max) { stage.toast('一次最多傳給 ' + max + ' 個'); return; } else on.set(r.id, label(r)); s.redraw(); foot(); } }))),
      o.note && on.size ? h('div', { style: { padding: '16px 0 0' } }, field('附一句話', area({ value: note, max: 200, rows: 1, placeholder: '可以不寫', oninput: (t) => { note = t; } }))) : null];
  } });
  const foot = () => s.foot(btn('傳送' + (on.size > 1 ? '（' + on.size + '）' : ''), () => s.close('ok'), { kind: 'main', block: true, disabled: !on.size }));
  const load = () => rpc('rooms').then((r) => { rooms = r.rooms.filter((x) => !x.parent && (x.kind === 'group' || x.peer?.friend)); roomy(s, rooms.length); s.redraw(); }).catch((e) => { error = e; s.redraw(); });
  foot(); load(); if ((await s.done) !== 'ok') return null;
  const out = [...on].map(([id, n]) => ({ id, name: n })); out.note = note.trim(); return out;
}

/** 傳一張卡片到聊天室。card 是 { t:'person', id } 這類（伺服器會自己查名字，不信這裡給的字）；body 是列表上看到的那句 */
export const sendCard = (room, card, body = '', client = uuid()) => rpc('send', { p_room: room, p_kind: 'card', p_body: body, p_meta: { card }, p_client_id: client });
export const sendText = (room, text, client = uuid()) => rpc('send', { p_room: room, p_kind: 'text', p_body: text, p_meta: {}, p_client_id: client });
/** 挑聊天室然後把卡片傳過去；回傳傳了幾個 */
export async function shareCard(stage, card, body, o = {}) {
  const to = await pickRooms(stage, { note: true, ...o }); if (!to) return 0; let n = 0, last = null;
  for (const r of to) { try { await sendCard(r.id, card, body); if (to.note) await sendText(r.id, to.note); n++; } catch (e) { last = e; } }
  if (last) stage.fail(last); else stage.toast(n > 1 ? '傳給 ' + n + ' 個聊天了' : '傳給「' + to[0].name + '」了'); return n;
}
