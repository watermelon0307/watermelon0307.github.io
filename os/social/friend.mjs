// 好友頁：這個人、關係卡、認識時間軸，往下是備註、聊天、權限、解除關係。
//   openFriend(stage, { id, ask })      id＝對方在好友系統的編號；ask 'nick'＝打開後直接看共同暱稱
// 資料：通訊錄快取（share.mjs contacts）先畫，再用 rpc('bond') 補關係卡；設定存在伺服器（friend_set、room_update）。
// 一定要成立的事：
// · 備註、標籤、分組、權限只有自己看得到；要給對方看的東西（關係卡、卡片）一律用暱稱。
// · 不是好友就換成名片頁，不留在這裡。
// · 刪除好友、加入黑名單之前，把會消失的東西一次講清楚，並且可以先匯出。
import { cardPeek } from '../profile/brief.mjs';
import { h, icon, btn, iconBtn, avatar, row, list, section, switchRow, field, area, input, chips, waiting, broken, empty, name, nameOf, time, copy } from './kit.mjs';
import { rpc, pid, minor, watch, cache, prefs, maybe } from './net.mjs';
import { contacts, shareCard, sendCard } from './share.mjs';
import { chat, openPerson, part, hush, closing } from './person.mjs';
import { go } from './go.mjs';
import { bondCard, lineOf, lineRows } from './bond.mjs';
import { moodTag } from './mood.mjs';
import { ringName } from './rings.mjs';
import { pick, save } from './media.mjs';

const box = cache('contacts', 2500000), bonds = cache('bonds', 500000);
/** 通訊錄快取裡的這個人先改掉，回到通訊錄時就是新的樣子 */
export function patchFriend(id, patch) { const c = box.get(), f = c?.friends.find((x) => x.id === id); if (f) { Object.assign(f, patch); box.set(c); } }
function dropFriend(id) { const c = box.get(); if (c) { c.friends = c.friends.filter((x) => x.id !== id); box.set(c); } }
function keepBond(id, b) { const all = bonds.get() || {}; delete all[id]; all[id] = b; const ks = Object.keys(all); while (ks.length > 24) delete all[ks.shift()]; bonds.set(all); }

/** 最近的一個紀念日：還有幾天 */
export function nextDay(days) {
  let best = null;
  for (const d of days || []) {
    if (d.kind !== 'day' || (d.shared && d.state === 'wait')) continue;
    const y = d.yearly ? time.yearly(d.day) : { next: time.fromKey(d.day), days: time.dayGap(time.fromKey(d.day)), years: null };
    if (y && y.days >= 0 && (!best || y.days < best.days)) best = { ...y, day: d };
  }
  return best;
}
const inDays = (n) => (n === 0 ? '就是今天' : n === 1 ? '明天' : '還有 ' + n + ' 天');

export function openFriend(stage, { id, ask } = {}) {
  let first = ask, all = box.get(), f = all?.friends.find((x) => x.id === id) || null, b = bonds.get()?.[id] || null, error = null, soon = false, lost = false;
  return stage.push((v) => {
    v.el.classList.add('big'); v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 60), { passive: true });
    const bind = () => { v.title(f ? name(nameOf(f)) : '好友'); if (f && !all?.old) v.right(iconBtn('star', f.starred ? '取消星標' : '設為星標', stage.run(() => set({ starred: !f.starred })), { on: f.starred, fill: f.starred })); };
    // 上面還疊著別的頁（剛送出檢舉）就先不動，等回到這一頁再換成名片
    const leave = () => { if (!v.alive || stage.top !== v) return; dropFriend(id); openPerson(stage, { id }); v.close(); };
    let mail = false; rpc('box_of', { p_user: id }).then((x) => { mail = !!x?.live; if (mail && v.alive && f) v.redraw(); }, () => {});   // 對方開了匿名箱才有這一列
    let gone = null; rpc('fading').then((x) => { gone = x?.[id] || null; if (gone && v.alive && f) v.redraw(); }, () => {});   // 對方正在註銷帳號（十天內可以取消）
    let hut = false; import('../den/room.mjs').then((m) => m.open(id)).then((x) => { hut = x; if (hut && v.alive && f) v.redraw(); }, () => {});   // 對方讓我看小窩才有這一列
    let gifts = null; rpc('gifts', { p_user: id }).then((x) => { gifts = x?.show && x.n > 0 ? x : null; if (gifts && v.alive && f) v.redraw(); }, () => {});   // 對方公開了收到的禮物才有這一列
    const load = async () => {
      error = null;
      const [c, x] = await Promise.all([contacts().catch((e) => { error = e; return null; }), rpc('bond', { p_friend: id }).catch((e) => ({ e }))]);
      if (!v.alive) return;
      if (c) { all = c; f = c.friends.find((y) => y.id === id) || null; if (!f && !error) return leave(); }
      if (x.e?.code === 'LINK_NOT_FRIEND') return leave();
      if (x.e) { soon = x.e.code === 'MISSING'; lost = !soon; } else { b = x; soon = lost = false; keepBond(id, x); }
      if (f) error = null;
      bind(); v.redraw(); paper();
      if (first === 'nick' && f && b) { first = null; openNick(stage, f, b, load); }   // 從聊天裡的共同暱稱卡片點進來
    };
    /** 先改畫面再送出，失敗就改回來 */
    const set = async (patch, sent = patch) => {
      const old = Object.fromEntries(Object.keys(patch).map((k) => [k, f[k]])); f = { ...f, ...patch }; patchFriend(id, patch); bind(); v.redraw();
      try { await (all?.old ? before(sent) : rpc('friend_set', { p_friend: id, p_patch: sent })); } catch (e) { f = { ...f, ...old }; patchFriend(id, old); bind(); v.redraw(); throw e; }
    };
    /** 後端還沒更新：備註、傳訊息與邀請入群的權限用舊的函式照樣改得了 */
    const before = async (p) => {
      if (typeof p.remark === 'string') await rpc('remark', { p_friend: id, p_remark: p.remark });
      if ('messages' in p || 'invites' in p) await rpc('preferences', { p_friend: id, p_options: p });
    };
    const room = async () => (b?.room || f?.room || (await rpc('direct', { p_friend: id })).room);
    let wall = '', hung = '';   // 聊天背景那一列寫的字；問過的聊天室不再問
    const paper = async (again) => { const r = b?.room || f?.room; if (!r || (hung === r && !again)) return; hung = r; wall = await bgName(r).catch(() => ''); if (v.alive) v.redraw(); };
    const roomSet = async (patch) => { const old = { muted: b.muted, pinned: b.pinned }; b = { ...b, ...patch }; v.redraw(); try { await rpc('room_update', { p_room: await room(), p_patch: patch }); keepBond(id, b); } catch (e) { b = { ...b, ...old }; v.redraw(); throw e; } };
    const talk = stage.run(async () => chat(await room()));
    const call = (kind) => stage.run(async () => { const r = await room(); callIn(r, kind); });
    const quick = (glyph, label, on, fn) => h('button', { 'aria-pressed': !!on, onclick: stage.run(() => fn(!on)) }, icon(glyph), label);
    const card = () => ({ ...b, nick: b.nick?.nick, who: [meAs(), { id: f.id, nickname: f.nickname, avatar: f.avatar }] });
    const shot = stage.run(async () => {
      const { snap } = await import('./snap.mjs'), el = v.el.querySelector('.fb-post'); if (!el) return;
      await save(await snap(el, { scale: 3, bg: true, pad: 24 }), '關係卡.png', 'image/png');
    });
    const post = stage.run(async () => {
      if (!(await stage.confirm({ title: '傳給對方', text: '卡片會出現在你們的聊天裡，僅顯示暱稱，不含備註。', ok: '傳送' }))) return;
      await sendCard(await room(), { t: 'bond' }); stage.toast('已傳到聊天');
    });

    v.draw(() => {
      if (!f) return error ? broken(error, load) : waiting();
      const days = b?.days || [], near = nextDay(days), nick = b?.nick || {}, mood = f.mood, old = !!all.old;
      const ask = [nick.want && !nick.mine && ['heart-handshake', name(nick.want), '共同暱稱提議', () => openNick(stage, f, b, load)],
        ...days.filter((d) => d.shared && d.state === 'wait' && !d.mine).map((d) => ['calendar', name(d.title), '邀請你一起留下', () => go(stage, 'line', { id, open: d.id })])].filter(Boolean);
      return [
        h('header.fr-top', { key: 'top' },
          h('div.fr-id', h('h2', name(nameOf(f))),
            h('dl.fr-facts', nameOf(f) !== f.nickname && [h('dt', '暱稱'), h('dd', name(f.nickname))],
              f.handle && [h('dt', '虹信號'), h('dd', h('button', { 'aria-label': '複製虹信號', onclick: async () => stage.toast((await copy(f.handle)) ? '已複製虹信號' : '複製不了，請長按選取') }, h('span.so-clip', name(f.handle)), icon('copy')))])),
          h('button.fr-face', { 'aria-label': '看個人空間', onclick: () => go(stage, 'home', { user: id }) }, avatar(f, 88, { dot: f.online }))),
        gone && h('p.fr-sign', { key: 'gone', role: 'status' }, '帳號將於 ' + time.date(gone) + '註銷'),
        mood && h('div.fr-say', { key: 'mood' }, moodTag(mood)), f.sign && h('p.fr-sign', { key: 'sign', 'data-no-hans': '' }, f.sign),
        ask.length > 0 && section(null, { key: 'ask' }, list(ask.map(([glyph, title, sub, fn], i) => row({ key: i, icon: glyph, tone: 't3', title, sub, value: '待回覆', onclick: fn })))),

        !old && cardPeek(stage, id, f.avatar),
        !old && section('關係卡', { key: 'bond' }, b ? [bondCard(card()), h('div.fr-tools', h('button.so-tb', { onclick: shot }, icon('download'), '存成圖片'), h('button.so-tb', { onclick: post }, icon('send'), '傳給對方'))]
          : h('div.so-card.fb-wait', soon ? empty({ small: true, icon: 'hourglass', title: '關係卡尚未開通' }) : lost ? empty({ small: true, icon: 'cloud-off', title: '關係卡未載入', action: { label: '再試一次', kind: 'text', onclick: stage.run(load) } }) : waiting())),
        b && (b.groups.length > 0 || b.mutual > 0 || b.likes.length > 0) && list(
          b.likes.length > 0 && row({ key: 'likes', title: '共同興趣', value: b.likes.length + ' 個', onclick: () => stage.sheet({ title: '共同興趣', body: h('div.so-chips', b.likes.map((x) => h('span.so-chip', name(x)))) }) }),
          b.groups.length > 0 && row({ key: 'groups', title: '共同群聊', value: b.groups.length + ' 個', onclick: () => openShared(stage, b.groups) }),
          b.mutual > 0 && row({ key: 'mutual', title: '共同好友', value: b.mutual + ' 位', onclick: () => openMutual(stage, b.friends, all) })),

        b && section('時間軸', { key: 'line', more: { label: '記一筆', onclick: () => go(stage, 'entry', { id, kind: 'event', done: load }) } }, h('div.so-card', lineRows(lineOf(b).slice(0, 4), (x) => go(stage, 'line', { id, open: x.key })), h('div.fl-more', btn('查看全部', () => go(stage, 'line', { id }), { kind: 'text', block: true })))),

        section('關於對方', { key: 'about' }, list(
          row({ key: 'remark', title: old ? '備註' : '備註與標籤', value: f.tags.length > 2 ? f.tags.length + ' 個標籤' : f.tags.length ? f.tags.map((t) => all.tags.find((x) => x.id === t)?.name).filter(Boolean).join('、') : f.remark || f.memo ? '已設定' : '未設定', onclick: () => openRemark(stage, f, all, set) }),
          b && row({ key: 'nick', title: '共同暱稱', value: nick.want ? (nick.mine ? '待對方同意' : '待你同意') : nick.nick ? name(nick.nick) : '未設定', onclick: () => openNick(stage, f, b, load) }),
          b && row({ key: 'days', title: '紀念日', value: near ? inDays(near.days) : '未設定', onclick: () => go(stage, 'days', { id }) }), !old && row({ key: 'home', title: '個人空間', onclick: () => go(stage, 'home', { user: id }) }), !old && row({ key: 'wall', title: '動態', onclick: () => go(stage, 'wall', { user: id }) }), mail && row({ key: 'anon', title: '匿名投稿', onclick: () => go(stage, 'anon', { user: id }) }), hut && row({ key: 'nest', title: '次元小窩', onclick: () => go(stage, 'nest', { user: { id, nickname: f.nickname, remark: f.remark } }) }), row({ key: 'library', title: '坑單', onclick: () => go(stage, 'library', { user: { id, nickname: f.nickname, remark: f.remark } }) }), gifts && row({ key: 'gifts', title: '收到的禮物', value: gifts.n + ' 份', onclick: () => go(stage, 'gifts', { user: id }) }))),

        section('聊天', { key: 'chat' }, !old && h('div.fr-quick', { role: 'group', class: !b && 'two' },
          b && quick('pin', '置頂', b.pinned, (on) => roomSet({ pinned: on })), b && quick('bell-off', '免打擾', b.muted, (on) => roomSet({ muted: on })),
          quick('heart', '特別關注', f.special, async (on) => { await set({ special: on }); if (on) stage.toast('免打擾時仍會提醒'); }), quick('eye-off', '隱藏聊天', f.hidden, async (on) => { await set({ hidden: on }); if (on) stage.toast('不顯示聊天，也不通知'); })),
        list(row({ key: 'ring', title: '專屬鈴聲', value: ringName(id), onclick: () => go(stage, 'rings', { id }) }),
          row({ key: 'bg', title: '聊天背景', value: wall || '預設', onclick: stage.run(async () => { await setBackground(stage, await room()); await paper(true); }) }),
          row({ key: 'find', title: '查找聊天記錄', onclick: stage.run(async () => { const I = meAs(); await go(stage, 'search', { room: await room(), people: [{ id: I.id, name: I.nickname, avatar: I.avatar, me: true }, { id, name: nameOf(f), avatar: f.avatar }] }); }) }))),

        section('權限', { key: 'may' }, list(!old && switchRow({ key: 'a', title: '允許查看動態', on: f.see_me, onchange: (on) => set({ see_me: on }) }), f.data !== undefined && switchRow({ key: 'e', title: '允許查看資料', sub: f.data ? '個人空間、名片、坑單與狀態' : '只看得到公開的內容', on: f.data, onchange: (on) => set({ data: on }) }), !old && switchRow({ key: 'b', title: '查看對方動態', on: f.see_them, onchange: (on) => set({ see_them: on }) }),
          switchRow({ key: 'c', title: '允許傳訊息', on: f.messages, onchange: (on) => set({ messages: on }) }), switchRow({ key: 'd', title: '允許邀請入群', on: f.invites, onchange: (on) => set({ invites: on }) }))),

        !old && section(null, { key: 'share' }, list(row({ title: '推薦給朋友', value: f.card === false ? '對方未開放' : '', disabled: f.card === false, onclick: () => shareCard(stage, { t: 'person', id }, '', { title: '推薦給' }) }))),
        section(null, { key: 'end', tight: true }, list(row({ key: 'r', title: '檢舉', onclick: () => go(stage, 'report', { user: id, kind: 'account', name: nameOf(f) }) }), row({ key: 'b', title: '加入黑名單', bad: true, onclick: () => block(stage, f, v) }), row({ key: 'd', title: '刪除好友', bad: true, onclick: () => remove(stage, f, v) }))),
        h('div.fr-gap', { key: 'gap' })
      ];
    });
    v.foot(btn('傳訊息', talk, { key: 'talk', kind: 'main', icon: 'message' }), !minor() && [btn(null, call('voice'), { key: 'voice', icon: 'phone', class: 'fit fr-call', label: '語音通話' }), btn(null, call('video'), { key: 'video', icon: 'video', class: 'fit fr-call', label: '視訊通話' })]);
    bind();
    v.on(watch(['list', 'mood', 'mini'], load, { first: true }).stop).on(prefs.on('ring:', () => v.redraw()));
    v.onShow(() => { load(); paper(true); });
  });
}
const meAs = () => { const m = window.WarmthLink?.me() || {}; return { id: m.id, nickname: m.nickname || '我', avatar: m.avatar }; };

/** 打開聊天並直接撥出：聊天頁載入後由 os/link/bond.mjs 接手 */
export function callIn(room, kind) {
  const X = window.WarmthLinkExt, act = 'call-' + kind;
  if (X?.S.chat?.id === room && X.S.chat.opened) { X.over.close(); X.call(act); return; }
  try { sessionStorage.setItem('warmth.link.then', JSON.stringify({ room, act, at: Date.now() })); } catch { /* 存不了就只打開聊天室 */ }
  chat(room);
}

// ---------- 共同群聊、共同好友 ----------
function openShared(stage, groups) { stage.sheet({ title: '共同群聊', body: h('div.so-list.flat', groups.map((g) => row({ key: g.id, person: { id: g.id, nickname: g.name }, group: true, title: name(g.name || '群聊'), onclick: () => chat(g.id) }))) }); }
function openMutual(stage, ids, all) {
  const people = ids.map((i) => all.friends.find((x) => x.id === i)).filter(Boolean);
  const s = stage.sheet({ title: '共同好友', body: people.length ? h('div.so-list.flat', people.map((p) => row({ key: p.id, person: p, title: name(nameOf(p)), onclick: () => { s.close(); openFriend(stage, { id: p.id }); } }))) : h('p.so-lead', '對方的好友未公開名單。') });
}

// ---------- 備註與標籤 ----------
export function openRemark(stage, f, all, set) {
  const d = { remark: f.remark || '', memo: f.memo || '', tags: [...f.tags], folder: f.folder || null }; let tags = all.tags;
  const path = (id) => { const x = all.folders.find((y) => y.id === id); return x ? (x.parent ? path(x.parent) + ' / ' : '') + x.name : ''; };
  const s = stage.sheet({ title: all.old ? '備註' : '備註與標籤', body: () => [
    field('備註（僅自己可見）', input({ value: d.remark, max: 24, raw: true, placeholder: f.nickname, oninput: (t) => { d.remark = t; } })),
    !all.old && field('描述', area({ value: d.memo, max: 200, rows: 2, placeholder: '喜好、忌口、約定', oninput: (t) => { d.memo = t; } })),
    !all.old && h('div.so-fld', { key: 'tags' }, h('div.lb', '標籤'), chips(tags.map((t) => [t.id, name(t.name)]), d.tags, (x) => { d.tags = x; s.redraw(); }, { multi: true, max: 20, label: '標籤',
      tail: h('button.so-chip', { key: '+', onclick: stage.run(async () => {
        const t = await stage.ask({ title: '新標籤', label: '名稱', placeholder: '同學、遊戲搭子', max: 16, allowEmpty: false, ok: '新增' }); if (!t) return;
        const r = await rpc('tag_save', { p_name: t }); tags = r.tags || tags; const id = r.id || tags.find((x) => x.name === t)?.id; if (id && !tags.some((x) => x.id === id)) tags = [...tags, { id, name: t, color: 0, n: 0 }]; all.tags = tags; if (id && !d.tags.includes(id)) d.tags.push(id); s.redraw();
      }) }, icon('plus'), '新標籤') })),
    !all.old && h('div.so-fld', { key: 'folder' }, h('div.lb', '分組'), list(row({ title: d.folder ? name(path(d.folder)) : '未分組', onclick: async () => { const { pickFolder } = await import('./tags.mjs'), x = await pickFolder(stage, all.folders, d.folder, { title: '分組', make: true }); if (x !== undefined) { d.folder = x; s.redraw(); } } })))
  ], foot: btn('儲存', stage.run(async () => {
    const p = { remark: d.remark.trim(), memo: d.memo.trim(), tags: d.tags, folder: d.folder }; await set(p); s.close();
  }), { kind: 'main' }) });
}

// ---------- 共同暱稱 ----------
export async function openNick(stage, f, b, done) {
  const n = b.nick || {}, call = (action, nick = '') => rpc('pair_nick', { p_friend: f.id, p_action: action, p_nick: nick });
  const offer = async () => {
    const t = await stage.ask({ title: n.nick ? '更換共同暱稱' : '共同暱稱', label: '一起使用的名字', value: n.mine ? n.want : '', placeholder: '週末桌遊社', max: 20, allowEmpty: false, raw: true, hint: '對方同意後生效', ok: '送出提議' }); if (!t) return;
    const r = await call('offer', t);
    if (r?.want && b.room) await sendCard(b.room, { t: 'nick' }).catch(() => {});   // 對方在聊天裡收到；傳不出去也看得到好友頁的提示
    stage.toast(r?.nick === t ? '共同暱稱已生效' : '已送出提議'); await done();
  };
  if (!n.nick && !n.want) return offer();
  const wait = !!n.want, mine = n.mine;
  const s = stage.sheet({ title: '共同暱稱', body: h('div.fr-nick', h('small', wait ? (mine ? '等待對方同意' : '對方的提議') : '自 ' + time.fullDate(n.at || Date.now()) + ' 使用'), h('p', name(wait ? n.want : n.nick)), wait && n.nick && h('small', '目前使用「', name(n.nick), '」')),
    foot: wait && !mine ? [btn('換一個', () => { s.close(); offer(); }), btn('同意', stage.run(async () => { await call('accept'); s.close(); stage.toast('共同暱稱已生效'); await done(); }), { kind: 'main' })]
      : wait ? [btn('收回', stage.run(async () => { await call('decline'); s.close(); await done(); })), btn('換一個', () => { s.close(); offer(); }, { kind: 'main' })]
        : [btn('停止使用', stage.run(async () => { await call('clear'); s.close(); stage.toast('已停止使用'); await done(); }), { kind: 'bad' }), btn('更換', () => { s.close(); offer(); }, { kind: 'main' })] });
}

// ---------- 聊天背景 ----------
// 跟聊天室裡的「聊天背景」是同一頁、同一份資料：每個聊天室各一張，存在帳號裡（os/link/skin-bg.mjs、warmth_link_wear_room）。
// 伺服器還沒有裝扮時，退回存在這台裝置的那一格：os/link.js 打開聊天室時讀它（warmth.link.bg.<我的編號>，最多 6 個聊天室）
const lookIn = (room) => maybe(rpc('worn', { p_ids: [pid()], p_room: room }), null);
const bgName = async (room) => { const x = (await lookIn(room))?.room; return x?.own ? (await import('../profile/backdrops.mjs')).backName(x.bg) : x?.bg ? '跟著裝扮' : bgOf(room) ? '已設定' : ''; };
const kept = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* 讀不到就當沒有 */ } return null; };
async function setBackground(stage, room) {
  const look = await lookIn(room); if (!look) { await localBackground(stage, room); return; }
  const { openRoomBg } = await import('../link/skin-bg.mjs'), X = window.WarmthLinkExt, now = X?.S.chat?.id === room ? X.S.chat : null;
  // 那個聊天室正開著就交給它；沒開著，邀請對方一起用的卡片從這裡送
  const alone = { uid: pid, ls: kept, S: {}, over: { close() {} }, queue: (_kind, body, meta) => sendCard(room, meta.card, body).then(() => stage.toast('已邀請對方一起用'), (e) => stage.fail(e)) };
  const page = openRoomBg(stage, now || { id: room, info: { kind: 'direct' }, look }, now ? X : alone, () => now && X.render?.());
  await page.done;
}
const bgKey = () => 'warmth.link.bg.' + pid();   // 跟 os/link.js 的 uid() 一樣是好友系統裡的編號，不是登入帳號的
const bgAll = () => { try { return JSON.parse(localStorage.getItem(bgKey()) || '{}') || {}; } catch { return {}; } };
export const bgOf = (room) => (room ? bgAll()[room] || '' : '');
async function localBackground(stage, room) {
  const now = bgOf(room), how = now ? await stage.choose({ title: '聊天背景', items: [{ id: 'new', title: '更換圖片' }, { id: 'none', title: '恢復預設' }] }) : 'new'; if (!how) return;
  const put = (img) => { const m = bgAll(), ks = Object.keys(m); if (img && !m[room] && ks.length >= 6) delete m[ks[0]]; if (img) m[room] = img; else delete m[room]; try { localStorage.setItem(bgKey(), JSON.stringify(m)); } catch { throw new Error('裝置空間不足，先清除其他聊天背景'); } window.WarmthLinkExt?.render?.(); };
  if (how === 'none') { put(null); stage.toast('已恢復預設'); return; }
  const [file] = await pick({ accept: 'image/*' }); if (!file) return;
  put((await window.WarmthLink.compress(file)).img); stage.toast('聊天背景已更新');
}

// ---------- 刪除、黑名單 ----------
const warn = (...x) => h('p.fr-warn', icon('alert'), h('span', x));
async function danger(stage, f, { title, text, more, ok, run }) {
  const s = stage.sheet({ title, body: [warn(text), more && h('p.so-lead', { style: { marginTop: '10px' } }, more), h('div', { style: { marginTop: '16px' } }, list(row({ icon: 'download', title: '先匯出資料', value: '不含聊天與小程式', onclick: () => import('./friendexport.mjs').then((m) => m.exportFriends(stage, f.id)) })))],
    foot: [btn('取消', () => s.close()), btn(ok, stage.run(async () => { await run(); s.close(true); }), { kind: 'bad' })] });
  return (await s.done) === true;
}
async function remove(stage, f, v) {
  const done = await danger(stage, f, { title: ['刪除「', name(nameOf(f)), '」？'], ok: '刪除好友', text: '備註、標籤、紀念日、共同暱稱和你這邊的聊天記錄都會刪除，共用的小程式也不能再打開。無法復原。', more: '對方不會收到通知，仍看得到他那邊的聊天記錄。', run: () => rpc('unfriend', { p_friend: f.id }) });
  if (done) { dropFriend(f.id); if (!part(f.id, '已刪除好友')) closing(stage, v, '已刪除好友', 'gone'); }
}
export async function block(stage, f, v) {
  const done = await danger(stage, f, { title: ['將「', name(nameOf(f)), '」加入黑名單？'], ok: '加入黑名單', text: '會同時解除好友關係。備註、標籤、紀念日、共同暱稱和你這邊的聊天記錄都會刪除，共用的小程式也不能再打開。無法復原。', more: '對方不能再傳訊息或申請好友，也不會收到通知。共同群聊裡，你也看不到對方說的話。', run: () => rpc('block', { p_user: f.id }) });
  if (done) { dropFriend(f.id); hush(f.id); if (!part(f.id, '已加入黑名單')) closing(stage, v, '已加入黑名單', 'gone'); }
}
