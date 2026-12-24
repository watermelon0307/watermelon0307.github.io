// 群聊：每個群是一張洗出來的合照，照片底下寫著名字。點一下進聊天室。「群聊好友」挑群的那一頁也用同一疊照片。
import { h, icon, iconBtn, finder, waiting, broken, name, nameOf, tone, okImg, face, time } from './kit.mjs';
import { rpc, pid, watch, cache, fresh, prefs } from './net.mjs';
import { faces } from './media.mjs';
import { pickFriends } from './share.mjs';
import { chat } from './person.mjs';
import { go } from './go.mjs';
import { style, book, press } from './people.mjs';

const MANY = 9;          // 到這個數量就分成我建的、我加入的，可以收起來
const store = () => cache('groups', 1500000);
const read = (paint) => fresh(store(), async () => { const r = await rpc('groups', { p_known: await faces.known() }); await faces.fill([...r.people, ...r.groups]); return r; }, paint);
/** 我在的群：先給上次的，之後一直是新的。回傳 { data, error, load, now } */
export function follow(v) {
  const s = { data: store().get() || null, error: null };
  s.load = () => read((d) => { s.data = d; s.error = null; if (v.alive) v.redraw(); }).catch((e) => { s.error = e; if (v.alive) v.redraw(); });
  const live = watch(['list', 'room'], s.load, { live: 60000 }); v.on(live.stop); v.onShow(live.now); s.now = live.now; return s;
}
/** 合照：群組自己有照片就用那一張，沒有就把前四個人拼起來。拍照的是我，所以我不在裡面（只剩我一個的時候除外） */
function photo(g, at) {
  if (okImg(g.avatar)) return h('span.pe-photo', h('img', { src: g.avatar, key: g.face }));
  const all = g.people.map((id) => at.get(id)).filter(Boolean), other = all.filter((p) => p.id !== pid()), l = (other.length ? other : all).slice(0, 4);
  return h('span.pe-photo', { class: 'n' + l.length }, l.length ? l.map((p) => (okImg(p.avatar) ? h('img', { key: p.id, src: p.avatar }) : h('b', { key: p.id, class: tone(p.id) }, face(nameOf(p))))) : h('b.t7', icon('users', 26)));
}
/** 一疊合照。o：{ tap(g), menu(元素, g) } */
export function prints(data, list, o) {
  const mine = new Map((book()?.friends || []).map((f) => [f.id, f])), at = new Map(data.people.map((p) => [p.id, { ...p, remark: mine.get(p.id)?.remark }]));
  return h('div.pe-album', { key: o.key }, list.map((g) => h('button.pe-print', { key: g.id, 'aria-label': g.name + '，' + g.n + ' 位', ...(press(() => o.tap(g), (el) => o.menu?.(el, g))) }, photo(g, at),
    h('b.so-clip', name(g.name)), h('small', h('span.so-clip', g.n + ' 位，' + time.stamp(g.at)), g.pinned && icon('pin', 13), g.muted && icon('bell-off', 13)))));
}
/** 還沒有群：一張還沒洗的相紙，旁邊寫一句。add＝按相紙要做的事，沒有就只是一張紙 */
export const noPrints = (text, add) => h('div.pe-album', { key: 'none' }, h(add ? 'button.pe-print.new' : 'div.pe-print.new', { onclick: add }, h('span.pe-photo', icon(add ? 'plus' : 'users', 26)), h('b', add ? '新的群聊' : '\u00a0')), h('div.pe-say', h('h2', '還沒有群聊'), h('p', text)));
const match = (data, key) => { const at = new Map(data.people.map((p) => [p.id, p])); return data.groups.filter((g) => [g.name, ...g.people.map((id) => at.get(id)?.nickname)].some((t) => String(t || '').toLowerCase().includes(key))); };
const order = (l) => [...l].sort((a, b) => b.pinned - a.pinned || (a.at < b.at ? 1 : -1));

/** 開一個新的群：先選人，再取名字（可以不取）。做好就進聊天室 */
export async function newGroup(stage, value) {
  const ids = await pickFriends(stage, { title: '選誰一起聊', value, max: 49, ok: '下一步', only: (f) => !f.hidden }); if (!ids?.length) return;
  const who = (book()?.friends || []).filter((f) => ids.includes(f.id)).map((f) => f.nickname);
  const n = await stage.ask({ title: '群聊名稱', max: 30, placeholder: who.slice(0, 3).join('、'), hint: '不取也可以，會先用大家的暱稱。', allowEmpty: true, ok: '建立群聊' }); if (n == null) return;
  const r = await rpc('group_create', { p_name: n, p_ids: ids }); chat(r.room);
}

export async function openGroups(stage) {
  await style();
  return stage.push((v) => {
    const s = follow(v), add = stage.run(() => newGroup(stage)); let q = '';
    const shut = () => new Set(prefs.peek('groups.shut') || []), fold = (k) => { const o = shut(); if (o.has(k)) o.delete(k); else o.add(k); prefs.set('groups.shut', [...o]); v.redraw(); };
    const menu = (el, g) => stage.menu(el, [{ icon: 'message', label: '進聊天室', run: () => chat(g.id) }, { icon: 'users', label: '群成員', run: () => go(stage, 'members', { room: g.id }) }, { icon: 'settings', label: '群組設定', run: () => go(stage, 'group', { room: g.id }) }]);
    const pile = (key, list) => prints(s.data, order(list), { key, tap: (g) => chat(g.id), menu });
    const part = (k, title, list) => list.length > 0 && h('section.pe-part', { key: k }, h('button.pe-past', { 'aria-expanded': !shut().has(k), onclick: () => fold(k) }, icon('chevron-right', 'chev'), title, h('i', String(list.length))), !shut().has(k) && pile('p' + k, list));
    v.right(iconBtn('plus', '新的群聊', add));
    v.draw(() => {
      v.title('群聊', { big: true, sub: s.data?.groups.length ? s.data.groups.length + ' 個' : null });
      if (!s.data) return s.error ? broken(s.error, s.load) : waiting();
      const all = s.data.groups, key = q.trim().toLowerCase(), hit = key ? match(s.data, key) : all;
      if (!all.length) return noPrints('選幾位好友，一起聊。', add);
      return [all.length > 4 && finder({ value: q, placeholder: '搜尋', label: '搜尋群聊', oninput: (t) => { q = t; v.redraw(); } }),
        key ? (hit.length ? pile('hit', hit) : h('p.so-note.pe-quietly', { key: 'miss' }, '沒有叫「' + q.trim().slice(0, 12) + '」的群聊'))
          : all.length < MANY ? pile('all', all) : [part('mine', '我建的', all.filter((g) => g.mine)), part('in', '我加入的', all.filter((g) => !g.mine))]];
    });
    s.now();
  });
}
