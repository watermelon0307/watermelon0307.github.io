// 群資料頁：這個群叫什麼、有誰、有哪些常用工具；管理者往下多一列「群管理」。
//   openGroup(stage, { room, inChat })     room 是主群或頻道都可以。inChat＝從聊天室打開的（不放「進入聊天」）
// 資料：rpc('group_get')；上次的先畫（group-kit.mjs last）。頻道、身分組、審核…各一頁，在 group-*.mjs。
// 一定要成立的事：
// · 小群不複雜：沒有設定過的東西不佔位置，一般成員看不到「群管理」。
// · 畫面上藏起來不算數，能不能做一律由伺服器判斷。
import { h, icon, btn, iconBtn, avatar, row, list, section, switchRow, finder, chips, waiting, broken, empty, name, nameOf, time, qr } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { go } from './go.mjs';
import { pickFriends } from './share.mjs';
import { pickPhotos } from './media.mjs';
import { group, last, forget, may, mine, person, roleLine, rolesOf, dot, mini, ENTER } from './group-kit.mjs';

const lazy = (file, fn) => async (stage, ...a) => { try { const m = await import(file); return await m[fn](stage, ...a); } catch (e) { console.warn('[social] ' + file, e); stage.toast('這一頁還沒載入，重新整理一次再試。'); return null; } };
export const openChans = lazy('./group-chan.mjs', 'openChans'), openNotices = lazy('./group-news.mjs', 'openNotices'), openRoles = lazy('./group-roles.mjs', 'openRoles'), openBackup = lazy('./group-backup.mjs', 'openBackup'),
  openEnter = lazy('./group-join.mjs', 'openEnter'), openJoins = lazy('./group-join.mjs', 'openJoins'), openBans = lazy('./group-join.mjs', 'openBans'), openLink = lazy('./group-join.mjs', 'openLink'),
  openRules = lazy('./group-bot.mjs', 'openRules'), openBot = lazy('./group-bot.mjs', 'openBot'), openLog = lazy('./group-bot.mjs', 'openLog');

const TOOLS = [['news', '公告', 'megaphone'], ['poll', '投票', 'vote'], ['calendar', '活動日曆', 'calendar'], ['files', '檔案庫', 'folder'], ['notes', '知識庫', 'library'], ['music', '音樂台', 'headphones'], ['draw', '畫板', 'brush'], ['faq', '問答', 'circle-help'], ['live', '直播', 'radio'], ['works', '工坊', 'wand'], ['backup', '備份', 'archive'], ['', '更多', 'grid']];
// 這個聊天室裡只有自己看得到的（跟私聊的「聊天資訊」同一組）：[動作, 名字, 右邊的數字]
const KEPT = [['bookmarks', '書籤目錄', (n) => n?.books.size || ''], ['threads', '訊息串', (n) => (n?.threads.length ? n.threads.length + ' 個未讀' : '')], ['later-list', '定時訊息', (n) => (n?.later.fail ? '沒有送出' : n?.later.n || '')], ['favorites', '我的收藏', () => '']];
const FACES = 9;

/** 讀群資料、有變就重讀，每一頁共用。draw(G) 畫內容；開不起來就給原因 */
export function bind(v, stage, room, draw, topics = ['room', 'list']) {
  let G = last(room), error = null;
  const load = async () => {
    try { const g = await group(room); if (!v.alive) return; G = g; error = null; } catch (e) { if (!v.alive) return; error = e; if (['LINK_FORBIDDEN', 'LINK_NOT_FOUND'].includes(e.code)) { G = null; forget(room); } else if (G && e.code !== 'NET') stage.fail(e); }
    api.G = G; v.redraw();
  };
  const api = { G, load, set(g) { api.G = G = g; v.redraw(); } };
  v.draw(() => (G ? draw(G) : error ? broken(error, load) : waiting()));
  v.on(watch(topics, load).stop); v.onShow(load); load();
  return api;
}

export function openGroup(stage, { room, inChat } = {}) {
  return stage.push((v) => {
    v.el.classList.add('big'); v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 60), { passive: true });
    const set = async (patch) => { const old = { ...B.G.me }; Object.assign(B.G.me, patch); v.redraw(); try { await rpc('room_update', { p_room: B.G.id, p_patch: patch }); } catch (e) { Object.assign(B.G.me, old); v.redraw(); throw e; } };
    const use = (k) => () => (k === 'news' ? openNotices(stage, { room: B.G.id }) : k === 'backup' ? openBackup(stage, { room: B.G.id }) : mini(B.G.id, k));
    const B = bind(v, stage, room, (G) => {
      v.title(name(G.name));
      const me = mine(G), my = rolesOf(G, me), run = G.me.level > 0, show = G.members.slice(0, G.members.length > FACES + 1 ? FACES : FACES + 1), can = may(G, 'invite'), X = inChat && window.WarmthLinkExt;
      v.right(can && G.set.code && iconBtn('qr-code', '群連結', () => openLink(stage, { room: G.id })));
      if (!inChat) v.foot(btn('進入聊天', stage.run(async () => (await import('./person.mjs')).chat(G.id)), { kind: 'main', icon: 'message', block: true }));
      return [
        h('header.gr-top', { key: 'top' }, h('div.gr-id', h('h2', name(G.name)), h('p.gr-facts', h('span', G.members.length + ' 位成員'), my.length ? my.slice(0, 2).map((r) => h('span', { key: r.id }, dot(r.tone), name(r.name))) : null)),
          h(may(G, 'manage') ? 'button.gr-face' : 'span.gr-face', may(G, 'manage') ? { 'aria-label': '換群頭像', onclick: stage.run(() => face(stage, G, B.load)) } : null, avatar({ id: G.id, nickname: G.name, avatar: G.avatar }, 76, { group: true }))),
        G.about && h('p.gr-about', { key: 'about', 'data-no-hans': '' }, G.about),
        G.waits > 0 && h('div.gr-gap', { key: 'waits' }, list(row({ icon: 'user-plus', tone: 't0', title: '入群申請', badge: G.waits, onclick: () => openJoins(stage, { room: G.id }) }))),

        section('成員', { key: 'people', more: G.members.length > FACES + 1 ? { label: '全部', onclick: () => openPeople(stage, { room: G.id }) } : null }, h('div.so-card.gr-wall',
          show.map((m) => h('button.gr-man', { key: m.id, 'aria-label': nameOf(m) + (m.owner ? '，群主' : ''), onclick: () => person(stage, G, m.id, B.load) }, h('span', avatar(m, 48), m.owner && h('i.gr-crown', icon('crown', 12)), m.hush?.why === 'mute' && h('i.gr-crown.off', icon('mic-off', 11))), h('b', m.me ? '我' : name(nameOf(m))))),
          can && h('button.gr-man', { key: '+', onclick: stage.run(() => invite(stage, G, B.load)) }, h('span', h('i.gr-add', icon('plus'))), h('b', '邀請')))),

        section('一起用', { key: 'tools' }, h('div.so-card.gr-tools', TOOLS.map(([k, label, glyph]) => h('button', { key: label, onclick: use(k) }, icon(glyph), h('b', label), k === 'news' && G.news && !G.news.seen && h('i.new', { 'aria-label': '有新公告' }))))),

        list(
          (G.chans.length > 0 || may(G, 'manage')) && row({ key: 'chans', title: '頻道', value: G.chans.length ? G.chans.length + ' 個' : '未開啟', onclick: () => openChans(stage, { room: G.id, inChat }) }),
          G.rules && row({ key: 'rules', title: '入群須知', onclick: () => stage.sheet({ title: '入群須知', body: h('p.gr-long', { 'data-no-hans': '' }, G.rules.text) }) }),
          row({ key: 'nick', title: '我的群暱稱', value: G.me.nick ? name(G.me.nick) : '未設定', onclick: stage.run(async () => { const t = await stage.ask({ title: '我的群暱稱', value: G.me.nick, max: 24, placeholder: me.nickname, raw: true }); if (t != null) { await set({ nick: t }); B.load(); } }) }),
          switchRow({ key: 'mute', title: '免打擾', on: G.me.muted, onchange: (on) => set({ muted: on }) }),
          switchRow({ key: 'pin', title: '置頂', on: G.me.pinned, onchange: (on) => set({ pinned: on }) })),
        list(
          row({ key: 'find', title: '查找聊天記錄', onclick: () => (X ? X.call('search') : go(stage, 'search', { room: G.id })) }),
          X?.S.chat && KEPT.map(([k, title, n]) => row({ key: k, title, value: n(X.S.chat.mine), onclick: () => X.call(k) }))),   // 接著往裡面走，返回還是這一頁
        (X || run) && list(
          X && row({ key: 'look', title: '聊天設定', sub: '背景・氣泡・AI 授權', onclick: () => { X.over.close(); X.go({ v: 'info', slim: true }); } }),
          run && row({ key: 'run', title: '群管理', value: ENTER[G.enter], onclick: () => openManage(stage, { room: G.id }) })),
        list(
          X?.S.chat?.opened && row({ key: 'wipe', title: '清空聊天記錄', bad: true, onclick: stage.run(() => wipe(stage, G, X)) }),
          row({ key: 'out', title: '退出群聊', bad: true, onclick: stage.run(() => leave(stage, G, v)) }))
      ];
    });
  }, { room });
}

async function face(stage, G, done) { const [p] = await pickPhotos({ multi: false, side: 320, bytes: 190000, square: true }); if (!p) return; await rpc('room_update', { p_room: G.id, p_patch: { avatar: p.data } }); stage.toast('群頭像已更新'); done(); }
async function invite(stage, G, done) {
  const inside = new Set(G.members.map((m) => m.id)), ids = await pickFriends(stage, { title: '邀請好友', ok: '邀請', only: (f) => !inside.has(f.id) }); if (!ids?.length) return;
  const r = await rpc('invite', { p_room: G.id, p_ids: ids }); stage.toast(r.waiting ? '已送出，等管理者同意' : '已邀請 ' + r.added + ' 位'); done();
}
/** 清空現在打開的這一間（有頻道的群，頻道各清各的） */
async function wipe(stage, G, X) {
  const C = X.S.chat, where = G.chans.length ? '「' + name(C.id === G.id ? '大廳' : C.info?.name) + '」' : '';
  if (!(await stage.confirm({ title: '清空' + where + '聊天記錄', text: '只清空你這邊，其他人不受影響。無法復原。', ok: '清空', danger: true }))) return;
  if (X.S.chat === C && await X.wipe(C)) stage.toast('已清空');
}
async function leave(stage, G, v) {
  const alone = G.members.length === 1, next = G.me.owner && !alone;
  if (!(await stage.confirm({ title: '退出群聊', text: alone ? '你是最後一位成員。退出後，這個群的訊息、頻道與小程式內容都會刪除，無法復原。請先備份。' : '退出後會離開所有頻道，看不到之前的訊息；要再加入，需要重新邀請或申請。' + (next ? '群主會交給管理員，沒有管理員則交給最早加入的成員。' : ''), ok: '退出', danger: true }))) return;
  await rpc('leave', { p_room: G.id }); forget(G.id);
  const X = window.WarmthLinkExt; if (X?.S?.chat) { X.over.close(true); X.leaveToHome('已退出'); } else { stage.toast('已退出'); v.close(); }
}

// ---------- 全部成員 ----------
export function openPeople(stage, { room } = {}) {
  let q = '', only = '';
  return stage.push((v) => {
    const B = bind(v, stage, room, (G) => {
      v.title('成員', { sub: G.members.length + ' / ' + (G.max || 50) });
      if (may(G, 'invite')) v.right(iconBtn('user-plus', '邀請好友', stage.run(() => invite(stage, G, B.load))));
      const key = q.trim().toLowerCase(), roles = (G.roles || []).filter((r) => r.kind !== 'member' && r.kind !== 'owner' && G.members.some((m) => m.roles?.includes(r.id)));
      const muted = G.members.filter((m) => m.hush?.why === 'mute').length, all = G.members.filter((m) => (!key || [m.nickname, m.nick, m.remark].some((x) => x && x.toLowerCase().includes(key))) && (!only || (only === 'mute' ? m.hush?.why === 'mute' : m.roles?.includes(only))))
        .sort((a, b) => (b.level || 0) - (a.level || 0) || (rolesOf(G, a)[0]?.pos ?? 1e4) - (rolesOf(G, b)[0]?.pos ?? 1e4));
      return [G.members.length > 8 && h('div.gr-pad', finder({ value: q, placeholder: '搜尋成員', oninput: (t) => { q = t; v.redraw(); } })),
        (roles.length > 0 || muted > 0) && h('div.gr-pad', chips([['', '全部'], ...roles.map((r) => [r.id, name(r.name)]), ...(muted ? [['mute', '禁言中']] : [])], only, (x) => { only = x || ''; v.redraw(); }, { line: true, label: '身分' })),
        all.length ? list(all.map((m) => row({ key: m.id, person: m, title: [name(nameOf(m)), m.me && '（我）'], sub: roleLine(G, m), end: m.hush?.why === 'mute' ? h('span.gr-quiet', icon('mic-off', 16)) : null, chevron: false, onclick: () => person(stage, G, m.id, B.load) }))) : empty({ small: true, title: '沒有符合的成員' })];
    });
  });
}

// ---------- 群管理 ----------
export function openManage(stage, { room } = {}) {
  return stage.push((v) => {
    v.title('群管理');
    const B = bind(v, stage, room, (G) => {
      const boss = may(G, 'manage'), staff = may(G, 'members'), s = G.set, at = (fn, o) => () => fn(stage, { room: G.id, ...o }), edit = (o, key) => stage.run(async () => { const t = await stage.ask(o); if (t == null) return; if (key === 'about') B.set(await (await import('./group-kit.mjs')).save(G.id, { about: t })); else { await rpc('room_update', { p_room: G.id, p_patch: { name: t } }); B.load(); } });
      const quiet = (s.mutes || 0) + (s.bans || 0);
      return [
        boss && list(row({ key: 'name', title: '群名稱', value: name(G.name), onclick: edit({ title: '群名稱', value: G.name, max: 30, allowEmpty: false, raw: true }, 'name') }),
          row({ key: 'face', title: '群頭像', end: avatar({ id: G.id, nickname: G.name, avatar: G.avatar }, 34, { group: true }), onclick: stage.run(() => face(stage, G, B.load)) }),
          row({ key: 'about', title: '群簡介', value: s.about ? name(s.about) : '未設定', onclick: edit({ title: '群簡介', value: s.about || '', max: 300, multi: true, placeholder: '這個群在做什麼', raw: true }, 'about') })),
        (boss || staff) && list(boss && row({ key: 'chans', title: '頻道', value: G.chans.length ? G.chans.length + ' 個' : '未開啟', onclick: at(openChans, { edit: true }) }),
          row({ key: 'roles', title: '身分組', value: G.roles.length ? G.roles.length - 1 + ' 個' : '未設定', onclick: at(openRoles) }), row({ key: 'people', title: '成員', value: G.members.length + ' 位', onclick: at(openPeople) })),
        staff && list(row({ key: 'enter', title: '加入方式', value: ENTER[s.enter], onclick: at(openEnter) }),
          (G.waits > 0 || s.enter !== 'invite') && row({ key: 'joins', title: '入群申請', badge: G.waits, value: G.waits ? '' : '沒有新申請', onclick: at(openJoins) }),
          boss && row({ key: 'rules', title: '入群須知', value: s.rules_on ? '已開啟' : '未開啟', onclick: at(openRules) })),
        list(boss && row({ key: 'bot', title: '群管家', value: s.bot?.on || s.hello ? '已開啟' : '未開啟', onclick: at(openBot) }),
          staff && row({ key: 'bans', title: '禁言與黑名單', value: quiet ? quiet + ' 位' : '沒有', onclick: at(openBans) }),
          row({ key: 'log', title: '管理紀錄', onclick: at(openLog) })),
        G.me.owner && G.members.length > 1 && list(row({ key: 'owner', title: '轉讓群主', onclick: stage.run(() => hand(stage, G, B.load)) }))
      ];
    });
  });
}
async function hand(stage, G, done) {
  const id = await stage.choose({ title: '轉讓給', items: G.members.filter((m) => !m.me).map((m) => ({ id: m.id, person: m, title: name(nameOf(m)), sub: roleLine(G, m) })) }); if (!id) return;
  const m = G.members.find((x) => x.id === id);
  if (!(await stage.confirm({ title: '轉讓群主', text: ['「', name(nameOf(m)), '」會成為群主。轉讓後你不再擁有群主的權限，只有對方能轉回來。'], ok: '轉讓', danger: true }))) return;
  await rpc('owner_set', { p_room: G.id, p_user: id }); stage.toast('群主已轉讓'); done();
}
