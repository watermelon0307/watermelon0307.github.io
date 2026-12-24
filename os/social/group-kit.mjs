// 群組各頁共用：讀群資料、權限的說法、身分組的樣子、點成員之後能做的事。
//   const G = await group(room)            // 群資料（warmth_link_group_get）；離線時給上次的
//   may(G, 'manage')                       // 只用來決定畫面要不要出現；真的能不能做由伺服器判斷
//   person(stage, G, id, reload)           // 點成員：看名片、給身分、禁言、移出
import { h, icon, btn, avatar, row, list, chips, name, nameOf, time, field, input, css } from './kit.mjs';
import { rpc, cache, pid } from './net.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './group.css');

// ---------- 資料 ----------
const store = cache('groupinfo', 1200000), KEEP = 6;   // 不要跟群聊列表（groups.mjs 的 'groups'，一列只有名字和人數）共用一格
/** 上次看到的群資料（離線、先畫一次用） */
export const last = (room) => (store.get() || []).find((x) => x.id === room || x.chans?.some((c) => c.id === room)) || null;
function keep(G) { store.set([G, ...(store.get() || []).filter((x) => x.id !== G.id)].slice(0, KEEP)); return G; }
export const forget = (room) => store.set((store.get() || []).filter((x) => x.id !== room));
export const group = async (room) => { window.WarmthLink?.knew?.(last(room), room); return keep(await rpc('group_get', { p_room: room })); };   // 手上有的頭像不用再傳
/** 改群設定；回傳新的群資料 */
export const save = async (room, patch) => keep(await rpc('group_set', { p_room: room, p_patch: patch }));

// ---------- 權限 ----------
export const RIGHTS = [
  ['view', '查看頻道', ''], ['talk', '發言', ''], ['media', '傳圖片與檔案', ''], ['mini', '使用小程式', ''], ['invite', '邀請成員', ''], ['ai', '帶 AI 角色', ''],
  ['announce', '發布公告', ''], ['pin', '置頂訊息', ''], ['clean', '管理訊息', '收回他人訊息'], ['members', '管理成員', '審核・禁言・移出'], ['manage', '管理群組', '頻道・身分組・設定']
];
export const rightName = (k) => RIGHTS.find((r) => r[0] === k)?.[1] || k;
/** 整個群（不是某個頻道）裡，我有沒有這個權限 */
export const may = (G, right) => !!(G?.me?.core || G?.me?.rights)?.includes(right);
export const ENTER = { invite: '邀請制', apply: '申請制', review: '管理審核' };
export const CHAN = { text: ['文字', 'hash'], voice: ['語音', 'volume'], forum: ['論壇', 'messages'], event: ['活動', 'calendar'] };

// ---------- 身分組 ----------
const KIND = { owner: '群主', admin: '管理員', host: '主持人', maker: '創作者' };
export const roleOf = (G, id) => G.roles?.find((r) => r.id === id);
export const dot = (tone) => h('i.gr-dot', { class: tone == null ? 'none' : 't' + tone, 'aria-hidden': 'true' });
/** 這個人的身分組，由高到低。沒有設定過身分組的群只有群主 */
export function rolesOf(G, m) {
  const out = (m.roles || []).map((id) => roleOf(G, id)).filter(Boolean).sort((a, b) => a.pos - b.pos);
  if (m.owner) out.unshift(G.roles?.find((r) => r.kind === 'owner') || { id: 'owner', kind: 'owner', name: KIND.owner, tone: 5 });
  return out;
}
/** 名字下面那一小行：群主・創作者 */
export const roleLine = (G, m) => { const r = rolesOf(G, m); return r.length ? h('span.gr-roles', r.slice(0, 3).map((x) => h('span', { key: x.id }, dot(x.tone), name(x.name)))) : null; };
export const mine = (G) => G.members.find((m) => m.me) || { id: pid(), me: true, roles: [] };
const TIMES = [[10, '10 分鐘'], [60, '1 小時'], [1440, '1 天'], [10080, '7 天'], [null, '直到解除']];
export const until = (x) => (x?.until ? time.at(x.until) + ' 解除' : '尚未解除');

/** 禁言多久、為什麼 */
export async function mute(stage, G, m) {
  let mins = 10, why = '';
  const s = stage.sheet({ title: '禁言', body: () => [
    h('p.so-lead', '禁言期間，', name(nameOf(m)), '只能看，不能發言。'),
    h('div', { style: { margin: '16px 0 20px' } }, chips(TIMES.map(([v, t]) => [v === null ? 'x' : v, t]), mins === null ? 'x' : mins, (v) => { mins = v === 'x' ? null : v; s.redraw(); }, { label: '多久' })),
    field('原因', input({ value: why, max: 60, placeholder: '選填，對方看得到', oninput: (t) => { why = t; } }))
  ], foot: [btn('禁言', stage.run(async () => { await rpc('mute', { p_room: G.id, p_user: m.id, p_minutes: mins, p_why: why }); s.close(true); }), { kind: 'main' })] });
  return (await s.done) === true;
}
/** 移出：可以順便加入黑名單 */
export async function kick(stage, G, m) {
  const s = stage.sheet({ title: '移出群聊', body: h('p.so-lead', '「', name(nameOf(m)), '」會離開所有頻道，帶來的 AI 角色也會一起離開。加入黑名單後，對方不能再加入或申請。'),
    foot: [btn('移出並拉黑', stage.run(async () => { await rpc('remove', { p_room: G.id, p_user: m.id, p_ban: true }); s.close('ban'); }), { kind: 'bad' }), btn('僅移出', stage.run(async () => { await rpc('remove', { p_room: G.id, p_user: m.id }); s.close('out'); }), { kind: 'main' })] });
  const r = await s.done; return r === 'ban' || r === 'out';
}
/** 給身分：可以多個 */
export async function giveRoles(stage, G, m) {
  const have = new Set(m.roles || []), core = new Set(G.me.core || []), info = (id) => G.set?.roles?.find((r) => r.id === id);
  const seeds = [{ id: 'admin', kind: 'admin', name: '管理員', tone: 1 }, { id: 'host', kind: 'host', name: '主持人', tone: 3 }, { id: 'maker', kind: 'maker', name: '創作者', tone: 6 }];
  const all = (G.roles?.length ? G.roles : seeds).filter((r) => r.kind !== 'owner' && r.kind !== 'member');
  const ok = (r) => G.me.level === 3 || (!(info(r.id)?.rights || []).includes('manage') && r.kind !== 'admin' && (info(r.id)?.rights || []).every((x) => core.has(x)));
  const s = stage.sheet({ title: '身分組', body: () => h('div.so-list.flat', all.map((r) => row({ key: r.id, lead: h('span.gr-lead', dot(r.tone)), title: name(r.name), checked: have.has(r.id), square: true, disabled: !ok(r), onclick: () => { if (have.has(r.id)) have.delete(r.id); else have.add(r.id); s.redraw(); } }))),
    foot: [btn('儲存', stage.run(async () => { await rpc('role_give', { p_room: G.id, p_user: m.id, p_roles: [...have] }); s.close(true); }), { kind: 'main' })] });
  return (await s.done) === true;
}

/** 點一位成員。done() 在有改動之後叫 */
export function person(stage, G, id, done) {
  const m = G.members.find((x) => x.id === id); if (!m) return;
  const above = !m.me && G.me.level > (m.level || 0), staff = above && may(G, 'members'), give = above && (staff || may(G, 'manage'));
  const did = (text) => { stage.toast(text); done?.(); };
  if (!staff && !give) { go(stage, 'person', { id, from: { by: 'member', room: G.id, ref: G.name } }); return; }
  const then = (fn) => stage.run(async () => { s.close(); await fn(); });
  const s = stage.sheet({ title: '成員', body: [
    h('button.gr-who', { onclick: then(() => go(stage, 'person', { id, from: { by: 'member', room: G.id, ref: G.name } })) }, avatar(m, 56), h('span', h('b', name(nameOf(m))), roleLine(G, m) || h('small', time.date(m.joined_at) + '加入')), icon('chevron-right', 'chev')),
    m.hush?.why === 'mute' && h('p.gr-hush', icon('mic-off'), h('span', '禁言中・' + until(m.hush), m.hush.note && h('small', m.hush.note))),
    h('div.so-list.flat',
      give && row({ key: 'role', icon: 'shield', title: '身分組', onclick: then(async () => { if (await giveRoles(stage, G, m)) did('身分已更新'); }) }),
      staff && (m.hush?.why === 'mute' ? row({ key: 'mute', icon: 'mic', title: '解除禁言', onclick: then(async () => { await rpc('mute', { p_room: G.id, p_user: id, p_minutes: 0 }); did('已解除禁言'); }) })
        : row({ key: 'mute', icon: 'mic-off', title: '禁言', onclick: then(async () => { if (await mute(stage, G, m)) did('已禁言'); }) })),
      staff && row({ key: 'kick', icon: 'user-minus', title: '移出群聊', bad: true, onclick: then(async () => { if (await kick(stage, G, m)) did('已移出'); }) }))
  ] });
}
/** 打開這個群的小程式：聊天室裡疊一層，別的頁用小程式頁 */
export function mini(room, app, item) {
  const X = window.WarmthLinkExt;
  if (X?.S?.chat && (X.S.chat.id === room || X.S.chat.info?.parent === room)) X.mini(app, item);
  else window.WOS.go('Mini.html#room=' + room + (app ? '&app=' + app : '') + (item ? '&item=' + item : ''));
}

/** 拖曳排序：<div ref={sortable('.列', (ids) => 存)}>；每一列要有 data-id 與一個 data-grip。鍵盤用上下鍵 */
export const sortable = (_, onsort) => (box) => {
  box.__sort = onsort; if (box.__sorted) return; box.__sorted = true;
  const items = () => [...box.children].filter((x) => x.dataset.id), ids = () => items().map((x) => x.dataset.id);
  box.addEventListener('keydown', (e) => { const g = e.target.closest?.('[data-grip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); const l = ids(), id = g.closest('[data-id]').dataset.id, i = l.indexOf(id), j = i + (e.key === 'ArrowUp' ? -1 : 1); if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; box.__sort(l); });
  box.addEventListener('pointerdown', (e) => {
    const g = e.target.closest?.('[data-grip]'); if (!g || e.button) return; e.preventDefault();
    const el = g.closest('[data-id]'), all = items(), from = all.indexOf(el), k = (el.getBoundingClientRect().height / el.offsetHeight) || 1, H = el.offsetHeight, y0 = e.clientY; let to = from;
    el.classList.add('held'); g.setPointerCapture(e.pointerId);
    const move = (x) => { const dy = Math.max(-from * H, Math.min((all.length - 1 - from) * H, (x.clientY - y0) / k)); el.style.transform = `translateY(${dy}px)`; to = from + Math.round(dy / H); all.forEach((n, i) => { if (n !== el) n.style.transform = i > from && i <= to ? `translateY(${-H}px)` : i < from && i >= to ? `translateY(${H}px)` : ''; }); };
    const up = (x) => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); el.classList.remove('held'); all.forEach((n) => { n.style.transform = ''; });
      if (x.type === 'pointerup' && to !== from) { const l = all.map((n) => n.dataset.id); l.splice(to, 0, l.splice(from, 1)[0]); all.sort((a, b) => l.indexOf(a.dataset.id) - l.indexOf(b.dataset.id)).forEach((n) => box.append(n)); box.__sort(l); } };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
};
