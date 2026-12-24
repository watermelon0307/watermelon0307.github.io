// 成員與身分組。成員照最高的身分組分段；身分組從高排到低，上面的管得到下面的，拖一拖就換高低。
import { h, icon, btn, iconBtn, avatar, avatars, row, list, section, field, input, finder, switchRow, segmented, empty, name, nameOf, time } from '../kit.mjs';
import { rpc, uuid } from '../net.mjs';
import { chat } from '../person.mjs';
import { go } from '../go.mjs';
import { style, page, topRole, roleTag, OWNER, BASIC, ADMIN, RIGHTS, grip, moved, mins, later } from './core.mjs';
import { invite } from './doors.mjs';

const hit = (m, q) => [m.nickname, m.nick, m.remark].some((x) => x && x.toLowerCase().includes(q));

const tabs = (stage, room, on) => segmented([['members', '成員'], ['roles', '身分組']], on, (k) => (k === 'roles' ? openRoles : openMembers)(stage, room, null, { replace: true, instant: true }), { name: 'gr-people', label: '成員與身分組', key: 'tabs' });

export async function openMembers(stage, room, _, o) {
  await style();
  return page(stage, room, (v, g) => {
    let q = '', only = 'all'; v.title('成員');
    return (d) => {
      const key = q.trim().toLowerCase(), hushed = d.members.filter((m) => m.hush && g.until(m.hush) > 0), used = d.roles.filter((r) => d.members.some((m) => m.roles?.includes(r.id)));
      if (only !== 'all' && only !== 'hush' && !used.some((r) => r.id === only)) only = 'all'; if (only === 'hush' && !hushed.length) only = 'all';
      v.right(g.may('invite') && iconBtn('user-plus', '邀請朋友', (e) => invite(stage, g, e.currentTarget)));
      const shown = d.members.filter((m) => (!key || hit(m, key)) && (only === 'all' || (only === 'hush' ? hushed.includes(m) : m.roles?.includes(only))));
      const groups = []; for (const m of shown) { const r = topRole(d, m), k = r?.id || 'all'; if (groups.at(-1)?.k !== k) groups.push({ k, r, l: [] }); groups.at(-1).l.push(m); }
      const pick = (e) => stage.menu(e.currentTarget, [['all', '全部', d.members.length], ...used.map((r) => [r.id, r.name, d.members.filter((m) => m.roles?.includes(r.id)).length]), hushed.length && ['hush', '禁言中', hushed.length]].filter(Boolean).map(([k, label, n]) => ({ label: label + ' ' + n, on: only === k, run: () => { only = k; v.redraw(); } })));
      const label = only === 'hush' ? '禁言中' : used.find((r) => r.id === only)?.name;
      return [tabs(stage, room, 'members'),
        d.members.length > 8 && h('div.gr-find', { key: 'find' }, finder({ value: q, placeholder: '搜尋成員', oninput: (t) => { q = t; v.redraw(); } }), (used.length > 0 || hushed.length > 0) && iconBtn('sliders', '只看某個身分組', pick, { on: only !== 'all' })),
        label && h('div.gr-only', { key: 'only' }, h('button.so-chip.on', { onclick: () => { only = 'all'; v.redraw(); }, 'aria-label': '只看' + label + '，按一下看全部' }, h('span.so-clip', label), icon('x'))),
        !shown.length ? empty({ icon: 'user-search', title: '找不到這個人', small: true }) : groups.map((x) => h('section.gr-folk', { key: 'g' + x.k, class: x.r ? 't' + x.r.tone : 't7 rest' }, groups.length > 1 && h('h3', x.r ? [h('span', { 'data-no-hans': '' }, x.r.name), x.l.length > 1 && h('i', String(x.l.length))] : ['其他人', h('i', String(x.l.length))]),
          h('div.l', x.l.map((m) => { const mute = m.hush && g.until(m.hush) > 0; return h('button.p', { key: m.id, onclick: () => memberSheet(stage, g, m.id) }, avatar(m, 44), h('span.x', h('b', name(nameOf(m)), m.me && h('em', '我'), (m.roles || []).slice(x.r && !m.owner ? 1 : 0, 3).map((id) => roleTag(d.roles.find((r) => r.id === id)))), mute && h('small', icon('mic-off', 13), '禁言中，還有 ' + later(g, m.hush)))); }))))];
    };
  }, o);
}

/** 一個人：只列出我能對他做的事 */
export async function memberSheet(stage, g, id) {
  await style(); if (!g.d) await g.load();
  const s = stage.sheet({ title: nameOf(g.who(id)), body: () => {
    const d = g.d, m = g.who(id); if (!m) { queueMicrotask(() => s.close()); return null; }
    const over = g.over(m), mute = m.hush && g.until(m.hush) > 0, roles = (m.roles || []).map((x) => d.roles.find((r) => r.id === x)).filter(Boolean), canRole = g.may('role') && (m.me || over) && d.roles.some((r) => r.mine);
    const then = (run) => () => { s.close(); run(); };
    return [h('header.gr-who', { key: 'who' }, avatar(m, 56), h('div', nameOf(m) !== m.nickname && h('p', '暱稱 ', name(m.nickname)), h('p', time.date(m.joined) + '加入'), (m.owner || roles.length > 0) && h('div.tags', m.owner && roleTag(OWNER), roles.map(roleTag)))),
      h('div.so-list.flat', { key: 'rows' },
        !m.me && m.friend && row({ key: 'talk', icon: 'message', title: '傳訊息', onclick: stage.run(async () => { const r = await rpc('direct', { p_friend: id }); s.close(); chat(r); }) }),
        row({ key: 'card', icon: 'id-card', title: m.me ? '我的名片' : '看名片', onclick: then(() => go(stage, m.friend ? 'friend' : 'person', { id })) }),
        canRole && row({ key: 'roles', icon: 'tag', title: '身分組', value: roles.length ? String(roles.length) : '沒有', onclick: () => giveRoles(stage, g, id) })),
      over && g.may('mute') && h('div.gr-hush', { key: 'hush' }, h('h4', mute ? '禁言中，還有 ' + later(g, m.hush) : '禁言'), h('div', mute ? btn('解除禁言', () => hush(stage, g, m, 0), { small: true, kind: 'soft', key: 'un' }) : [10, 60, 1440, 10080].map((n) => btn(mins(n), () => hush(stage, g, m, n), { small: true, key: 'h' + n })))),
      over && g.may('kick') && h('div.so-list.flat', { key: 'out' }, row({ key: 'kick', icon: 'user-x', title: '移出群聊', bad: true, onclick: async () => { if (await kick(stage, g, m)) s.close(); } }))];
  } });
  const f = () => s.redraw(); g.join({ redraw: f, on: (off) => s.done.then(off) });
  return s;
}
/** 禁言幾分鐘；0＝解除。馬上生效，按錯可以復原 */
export async function hush(stage, g, m, n) {
  const had = m.hush;
  try { const r = await rpc('hush', { p_room: g.id, p_user: m.id, p_minutes: n }); const x = g.who(m.id); if (x) { if (r.until) x.hush = r.until; else delete x.hush; } g.draw(); } catch (e) { stage.fail(e); return; }
  if (n) stage.toast(nameOf(m) + ' ' + mins(n) + '不能說話', { action: { label: '復原', run: () => hush(stage, g, m, 0) } }); else if (had) stage.toast(nameOf(m) + ' 可以說話了');
}
/** 移出。能不能順便不讓他再進來，看我有沒有管黑名單的權限 */
export async function kick(stage, g, m) {
  let ban = false;
  const s = stage.sheet({ title: '把「' + nameOf(m) + '」移出去', body: () => [h('p.so-lead', '帶來的角色會一起離開，發出去的邀請函也會失效。'), g.may('ban') && h('div.so-list', switchRow({ title: '不能再加入', on: ban, onchange: (x) => { ban = x; } }))],
    foot: (l) => [btn('取消', () => l.close()), btn('移出', stage.run(async () => { await rpc('kick', { p_room: g.id, p_user: m.id, p_ban: ban }); if (g.d) { g.d.members = g.d.members.filter((x) => x.id !== m.id); g.draw(); } l.close(true); stage.toast(nameOf(m) + ' 離開了'); }), { kind: 'bad' })] });
  return (await s.done) === true;
}
/** 給一個人身分組：勾了就生效 */
function giveRoles(stage, g, id) {
  const s = stage.sheet({ title: '身分組', body: () => {
    const d = g.d, m = g.who(id); if (!m) return null; const on = new Set(m.roles || []);
    const put = (r) => async () => { const next = d.roles.map((x) => x.id).filter((x) => (x === r.id ? !on.has(x) : on.has(x))), had = m.roles; m.roles = next; g.draw(); s.redraw(); try { await g.put(rpc('role_give', { p_room: g.id, p_user: id, p_roles: next })); } catch (e) { m.roles = had; g.draw(); stage.fail(e); } s.redraw(); };
    const mine = d.roles.filter((r) => r.mine), stuck = d.roles.filter((r) => !r.mine && on.has(r.id));
    return h('div.so-list.flat', mine.map((r) => { const lack = !on.has(r.id) && r.rights.some((x) => !g.may(x)); return row({ key: r.id, lead: h('i.gr-dot', { class: 't' + r.tone }), title: h('span', { 'data-no-hans': '' }, r.name), sub: lack ? '有你自己沒有的權限，給不出去' : '', checked: on.has(r.id), square: true, disabled: lack, onclick: put(r) }); }), stuck.map((r) => row({ key: r.id, lead: h('i.gr-dot', { class: 't' + r.tone }), title: h('span', { 'data-no-hans': '' }, r.name), value: '比你高' })));
  } });
}

// ---------- 身分組 ----------
const newRole = () => ({ id: uuid(), name: '', tone: 0, rights: [], fresh: true });
export async function openRoles(stage, room, _, o) {
  await style();
  return page(stage, room, (v, g) => {
    v.title('身分組');
    const order = async (from, to) => { const had = g.d.roles, next = moved(had, from, to); g.d.roles = next; v.redraw.now(); try { await g.put(rpc('role_order', { p_room: g.id, p_ids: next.map((r) => r.id) })); } catch (e) { g.d.roles = had; v.redraw(); stage.fail(e); } };
    return (d) => {
      const can = g.may('role'), lock = d.roles.findIndex((r) => r.mine), many = d.roles.filter((r) => r.mine).length > 1, has = (id) => d.members.filter((m) => m.roles?.includes(id)), rest = d.members.filter((m) => !m.owner && !m.roles?.length).length;
      v.foot(can && d.roles.length < 20 ? btn('新的身分組', () => editRole(stage, room, newRole()), { kind: 'main', block: true, icon: 'plus' }) : null);
      const step = (r, l, end) => [h('i.gr-dot', { class: 't' + r.tone }), h('span.nm', { class: 't' + r.tone, 'data-no-hans': '' }, r.name), l.length ? avatars(l, 26, 4) : h('small', '還沒有人'), end];
      return [tabs(stage, room, 'roles'), h('div.gr-ladder', { key: 'ladder' },
        h('div.st', { key: 'owner' }, step(OWNER, d.members.filter((m) => m.owner), h('span.gr-grip', { 'aria-hidden': 'true' }))),
        h('div.mid', { key: 'mid' }, d.roles.map((r) => h('div.st', { key: r.id, 'data-row': '', class: !(r.mine && many) && 'tap' }, h('button.go', { 'aria-label': r.name + '，' + has(r.id).length + ' 個人', onclick: () => editRole(stage, room, r) }), step(r, has(r.id), r.mine && many ? grip(r.name, order, { lock: Math.max(0, lock) }) : h('span.gr-grip', { 'aria-hidden': 'true' }, icon('chevron-right', 16)))))),
        h('div.st.all.tap', { key: 'all' }, h('button.go', { 'aria-label': '每個人都可以做的事', onclick: () => openBasics(stage, room) }), h('i.gr-dot'), h('span.nm', '每個人'), h('small', rest + ' 個人沒有身分組'), h('span.gr-grip', icon('chevron-right', 16)))),
      h('p.so-note.gr-pad', { key: 'note' }, '上面的管得到下面的。')];
    };
  }, o);
}
/** 一般成員可以做的事 */
export async function openBasics(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    v.title('每個人都可以');
    const set = (k) => async (x) => { const next = BASIC.map((r) => r[0]).filter((r) => (r === k ? x : g.d.rights.includes(r))); await g.put(rpc('group_set', { p_room: g.id, p_patch: { rights: next } })); };
    return (d) => { const can = g.may('role'); return [list(BASIC.map(([k, title, sub]) => (can && g.may(k) ? switchRow({ key: k, title, sub, on: d.rights.includes(k), onchange: set(k) }) : row({ key: k, title, sub, value: d.rights.includes(k) ? '可以' : '不行' })))), h('p.so-note.gr-pad', { key: 'n' }, '有身分組的人，照身分組多出來的算。')]; };
  });
}

/** 改一個身分組：上面是聊天室裡會看到的樣子，名字和顏色一動就跟著變 */
export async function editRole(stage, room, seed) {
  await style();
  const f = { id: seed.id, name: seed.name, tone: seed.tone, rights: [...seed.rights] }, was = JSON.stringify(f);
  return page(stage, room, (v, g) => {
    let err = ''; const fresh = seed.fresh, can = fresh || seed.mine, dirty = () => JSON.stringify(f) !== was;
    v.title(fresh ? '新的身分組' : seed.name);
    if (can) v.guard(async () => (dirty() ? stage.confirm({ title: '還沒存', text: '改過的內容不會留下來。', ok: '不要了', cancel: '繼續改', danger: true }) : true));
    const save = stage.run(async () => {
      if (!f.name.trim()) { err = '幫身分組取個名字。'; v.redraw.now(); v.inner.querySelector('input')?.focus(); return; }
      await g.put(rpc('role_save', { p_room: g.id, p_id: f.id, p_data: { name: f.name, tone: f.tone, rights: f.rights } })); v.ask = null;
      if (!fresh) { v.close(); return; }
      const who = await pickMembers(stage, g, '誰是「' + f.name.trim() + '」', []); if (who?.length) await give(who); v.close();
    });
    const give = async (ids) => { for (const id of ids) { const m = g.who(id); if (m && !m.roles?.includes(f.id)) await g.put(rpc('role_give', { p_room: g.id, p_user: id, p_roles: [...(m.roles || []), f.id] })); } };
    const add = stage.run(async () => { const had = g.d.members.filter((m) => m.roles?.includes(f.id)).map((m) => m.id), ids = await pickMembers(stage, g, '加人', had); if (ids?.length) await give(ids); });
    const out = (m) => stage.run(async () => { const had = m.roles; await g.put(rpc('role_give', { p_room: g.id, p_user: m.id, p_roles: had.filter((x) => x !== f.id) })); stage.toast(nameOf(m) + ' 不是' + f.name + '了', { action: { label: '復原', run: () => g.put(rpc('role_give', { p_room: g.id, p_user: m.id, p_roles: had })).catch((e) => stage.fail(e)) } }); });
    const drop = stage.run(async () => { const n = g.d.members.filter((m) => m.roles?.includes(f.id)).length; if (!(await stage.confirm({ title: '刪掉「' + seed.name + '」', text: n ? '這 ' + n + ' 個人會少掉它給的權限，只開給它的頻道也看不到了。' : '只開給它的頻道，之後要重新選誰看得到。', ok: '刪掉', danger: true }))) return; await g.put(rpc('role_drop', { p_id: f.id })); v.ask = null; v.close(); });
    const right = ([k, title, sub]) => (can && g.may(k) ? switchRow({ key: k, title, sub, on: f.rights.includes(k), onchange: (x) => { f.rights = RIGHTS.map((r) => r[0]).filter((r) => (r === k ? x : f.rights.includes(r))); v.redraw(); } }) : f.rights.includes(k) && row({ key: k, title, sub, value: can ? '可以' : '' }));   // 自己沒有的權限給不出去；不能改的人只看它能做什麼
    return (d) => {
      const has = d.members.filter((m) => m.roles?.includes(f.id)), who = has.find((m) => !m.me) || has[0] || g.who(d.me.id), r = { id: 'x', name: f.name.trim() || '身分組', tone: f.tone }, some = (l) => l.map(right).filter(Boolean);
      v.foot(can ? btn(fresh ? '建立' : '存起來', save, { kind: 'main', block: true, disabled: !fresh && !dirty() }) : null);
      return [h('div.gr-show', { key: 'show', 'aria-label': '在聊天室裡的樣子', role: 'img' }, avatar(who, 38), h('div', h('p.w', { class: 't' + f.tone }, h('b', name(nameOf(who))), roleTag(r)), h('p.b', '今晚八點，大廳見。'))),
        can && h('section.gr-form', { key: 'form' }, field('名字', input({ value: f.name, max: 12, placeholder: '例如 讀書會長', oninput: (t) => { f.name = t; err = ''; v.redraw(); } }), { error: err }),
          h('div.so-fld', h('div.lb', '顏色'), h('div.gr-tones', { role: 'radiogroup', 'aria-label': '顏色' }, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => h('button', { key: String(i), class: 't' + i, role: 'radio', 'aria-checked': f.tone === i, 'aria-label': ['霧藍', '麥色', '草綠', '梅紅', '藤紫', '陶土', '湖綠', '石灰'][i], onclick: () => { f.tone = i; v.redraw(); } }, h('i', icon('check', 15))))))),
        !fresh && section('有這個身分組的人', { key: 'who', more: can && { label: '加人', onclick: add } }, has.length ? list(has.map((m) => row({ key: m.id, person: m, size: 36, class: 'gr-low', title: name(nameOf(m)), end: can && (m.me || g.over(m)) && iconBtn('x', '拿掉 ' + nameOf(m), out(m)) }))) : h('p.gr-none', '還沒有人')),
        can ? [section('多出來的權限', { key: 'admin' }, list(some(ADMIN))), section('一般權限', { key: 'basic', note: '大家本來就可以的，不用再開一次。' }, list(some(BASIC)))]
          : section('能做的事', { key: 'admin' }, f.rights.length ? list(some(RIGHTS)) : h('p.gr-none', '只是一個稱號，沒有多的權限')),
        can && !fresh && h('section.gr-sec', { key: 'drop' }, list(row({ title: '刪掉這個身分組', bad: true, onclick: drop })))];
    };
  });
}
/** 從群裡挑人。回傳 [編號…]，取消是 null */
export async function pickMembers(stage, g, title, off, { one = false } = {}) {
  const on = new Set(), can = g.d.members.filter((m) => !off.includes(m.id) && (m.me || g.over(m))); let q = '';
  if (!can.length) { stage.toast('沒有可以加的人'); return null; }
  const s = stage.sheet({ title, full: can.length > 7, body: () => { const k = q.trim().toLowerCase(), l = can.filter((m) => !k || hit(m, k)); return [can.length > 7 && finder({ value: q, placeholder: '搜尋成員', oninput: (t) => { q = t; s.redraw(); } }), l.length ? h('div.so-list.flat', l.map((m) => row({ key: m.id, person: m, title: name(nameOf(m)), checked: on.has(m.id), onclick: () => { if (one) { s.close([m.id]); return; } if (on.has(m.id)) on.delete(m.id); else on.add(m.id); s.redraw(); foot(); } }))) : h('p.so-note', '沒有符合的人')]; } });
  const foot = () => !one && s.foot(btn(on.size ? '選好了（' + on.size + '）' : '先不選', () => s.close([...on]), { kind: 'main', block: true })); foot();
  const r = await s.done; return Array.isArray(r) ? r : null;
}
