// 一個群的頁面：先看得到這個群本身（名字、介紹、裡面的人、貼在最上面的公告、頻道目錄），底下才是設定。
// 沒有權限的人看到同一頁，只是少了不能做的事。每一件事自己一個檔案，放在 group/。
//   go(stage, 'group', { room })                          整頁
//   go(stage, 'group', { room, page: 'news', id })        直接開裡面的一頁：news members roles channels doors asks bans rules bots log
import { h, icon, iconBtn, avatars, row, list, section, switchRow, field, input, area, btn, name, nameOf, time } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { pick, shrink } from './media.mjs';
import { crop } from './crop.mjs';
import { chat } from './person.mjs';
import { go } from './go.mjs';
import { style, page, head, crest, month, secs, LOBBY } from './group/core.mjs';
import { openChannels, editChannel } from './group/channels.mjs';
import { openNews, openNotice, editNotice, slip } from './group/news.mjs';
import { openMembers, openRoles } from './group/members.mjs';
import { openDoors, openAsks, openBans, invite } from './group/doors.mjs';
import { openRules, openLog } from './group/rules.mjs';
import { openBots } from './group/bots.mjs';

const PAGES = { news: (s, r, id) => (id ? openNotice(s, r, id) : openNews(s, r)), members: openMembers, roles: openRoles, channels: openChannels, doors: openDoors, asks: openAsks, bans: openBans, rules: openRules, bots: openBots, log: openLog };

export async function openGroup(stage, { room, page: at, id } = {}) {
  await style();
  return PAGES[at] ? PAGES[at](stage, room, id) : home(stage, room);
}

const wide = () => document.documentElement.classList.contains('wos-wide');
/** 群主退出之後誰接手，跟伺服器同一條規則：最早進群的那一批（十秒內）裡身分組最高的 */
const heir = (d) => { const l = d.members.filter((m) => !m.me), t = Math.min(...l.map((m) => Date.parse(m.joined))) + 1e4; return l.filter((m) => Date.parse(m.joined) <= t).sort((a, b) => a.rank - b.rank || (a.joined < b.joined ? -1 : 1))[0]; };
const home = (stage, room) => page(stage, room, (v, g) => {
  if (!g.d) v.title('群組'); const turn = () => v.redraw(); window.addEventListener('resize', turn); v.on(() => window.removeEventListener('resize', turn));   // 平板轉直橫、分割視窗：一欄和兩欄互換
  v.el.classList.add('big'); v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 72), { passive: true });
  // 有新訊息時只更新目錄上的數字，不用整個群重拿
  const count = async () => { const c = await rpc('channels', { p_room: room }); if (!g.d) return; const by = new Map(c.channels.map((x) => [x.id, x])); g.d.lobby = c.lobby; for (const x of g.d.channels) Object.assign(x, by.get(x.id)); g.draw(); };
  const tap = watch(['room'], count); v.on(tap.stop); v.onShow(tap.now);

  const mine = (patch) => async (x) => { const p = patch(x); await rpc('room_update', { p_room: g.d.id, p_patch: p }); Object.assign(g.d.me, p); g.draw(); };
  const nick = stage.run(async () => { const t = await stage.ask({ title: '我在這個群的名字', value: g.d.me.nick, max: 24, placeholder: nameOf(g.who(g.d.me.id)), hint: '只在這個群顯示。清空就用回原本的暱稱。', check: null }); if (t != null) await mine(() => ({ nick: t }))(); });
  const quit = stage.run(async () => {
    const d = g.d, next = heir(d);
    const text = !next ? '你是最後一個人，退出之後這個群就不在了。' : d.me.owner ? '群主會交給「' + nameOf(next) + '」。想回來要請群裡的人邀請你。' : '想回來要請群裡的人邀請你。';
    if (!(await stage.confirm({ title: '退出「' + d.name + '」', text, ok: '退出', danger: true }))) return;
    await rpc('leave', { p_room: d.id }); const X = window.WarmthLinkExt; if (X) { X.over.close(); X.leaveToHome(); } else v.close();
  });
  const hand = stage.run(async () => {
    const others = g.d.members.filter((m) => !m.me); if (!others.length) { stage.toast('群裡還沒有別人'); return; }
    const to = await stage.choose({ title: '交給誰', items: others.map((m) => ({ id: m.id, person: m, title: name(nameOf(m)) })) }); if (!to) return;
    if (!(await stage.confirm({ title: '把群主交給「' + nameOf(g.who(to)) + '」', text: '交出去之後，你會變成一般成員，要拿回來得請對方交還。', ok: '交出去', danger: true }))) return;
    await rpc('owner_set', { p_room: g.d.id, p_user: to }); await g.load(); stage.toast('群主換人了');
  });
  const more = (e) => stage.menu(e.currentTarget, [
    g.d.me.owner && { icon: 'crown', label: '交出群主', run: hand },
    { icon: 'flag', label: '檢舉這個群', run: () => go(stage, 'report', { kind: 'room', ref: g.d.id, user: g.d.owner, name: g.d.name }) },
    '-', { icon: 'log-out', label: '退出群聊', bad: true, run: quit }
  ]);

  const line = (id, label, x, marks) => h('button.ln', { key: id, class: x?.unread && !x.muted && 'on', onclick: () => chat(id) }, h('span.nm', name(label), marks), h('i', { 'aria-hidden': 'true' }), h('span.v', x?.unread ? (x.unread > 99 ? '99+' : x.unread) + ' 則新的' : x?.last ? time.stamp(x.at) : '還沒有人說話'));
  const toc = (d) => {
    const can = g.may('channel');
    if (!d.channels.length) return can && h('section.gr-sec', { key: 'toc' }, list(row({ icon: 'hash', tone: 't2', title: '開一個頻道', sub: '不同的話題分開聊', onclick: () => editChannel(stage, room) })));
    const few = d.channels.slice(0, 6);
    return h('section.gr-sec.gr-toc', { key: 'toc' }, head('頻道', (can || d.channels.length > 6) && { label: can ? '管理' : '全部 ' + (d.channels.length + 1) + ' 個', run: () => openChannels(stage, room) }),
      h('div.l', line(d.id, LOBBY, d.lobby), few.map((c) => line(c.id, c.name, c, [c.kind === 'news' && icon('megaphone', 14), !c.open && icon('lock', 13)]))));
  };
  const doorText = (d) => (d.review ? '要審核' : '不用審核');

  return (d) => {
    const n = d.members.length, edit = g.may('edit'), top = d.news[0], join = g.may('invite') || g.may('review') || g.may('ban');
    v.title(d.name); v.right(edit && iconBtn('pencil', '改群資料', () => profile(stage, g)), iconBtn('more', '更多', more));
    const two = wide(), board = top ? slip(top, () => openNotice(stage, room, top.id), { more: d.count.news > 1 }) : g.may('notice') && h('button.gr-blank', { key: 'blank', onclick: () => editNotice(stage, room) }, icon('pencil', 17), '貼一張公告'),
      set = h('section.gr-sec', { key: 'set' }, list(
          row({ key: 'members', icon: 'users', tone: 't0', title: '成員與身分組', value: String(n), onclick: () => openMembers(stage, room) }),
          (d.count.news > 0 || g.may('notice')) && row({ key: 'news', icon: 'megaphone', tone: 't1', title: '公告', value: d.count.news ? String(d.count.news) : '', onclick: () => openNews(stage, room) }),
          join && row({ key: 'doors', icon: 'door', tone: 't2', title: '加入方式', value: d.count.asks ? '' : doorText(d), badge: d.count.asks, onclick: () => (d.count.asks ? openAsks(stage, room) : openDoors(stage, room)) }),
          row({ key: 'rules', icon: 'message', tone: 't6', title: '說話的規則', value: d.quiet ? '全員禁言' : d.slow ? '每 ' + secs(d.slow) + '一則' : '', onclick: () => openRules(stage, room) }),
          g.may('bot') && row({ key: 'bots', icon: 'bot', tone: 't4', title: '機器人', value: d.count.bots ? d.count.bots + ' 條' : '', onclick: () => openBots(stage, room) }),
          (edit || g.may('review')) && row({ key: 'log', icon: 'history', tone: 't7', title: '管理記錄', onclick: () => openLog(stage, room) }))),
      own = section('我在這個群', { key: 'mine' }, list(
          row({ key: 'nick', title: '名字', value: d.me.nick || nameOf(g.who(d.me.id)), onclick: nick }),
          switchRow({ key: 'muted', title: '免打擾', sub: d.channels.length ? '頻道也一起' : '', on: d.me.muted, onchange: mine((x) => ({ muted: x })) }),
          switchRow({ key: 'pinned', title: '置頂聊天', on: d.me.pinned, onchange: mine((x) => ({ pinned: x })) })));
    return h('div.gr-home', { key: 'home' },
      h('header.gr-mast', { key: 'mast' }, h('div', h('h2', name(d.name)), h('p', n + ' 個人，' + month(d.created) + '開始')), crest(d, two ? 92 : 72),
        d.intro ? h('p.in', { 'data-no-hans': '' }, d.intro) : edit && h('button.in.add', { onclick: () => profile(stage, g) }, '寫一句介紹')),
      h('div.gr-crew', { key: 'crew' }, h('button.l', { 'aria-label': '看成員，' + n + ' 個人', onclick: () => openMembers(stage, room) }, avatars(d.members, two ? 44 : 40, two ? 11 : 7)), g.may('invite') && iconBtn('user-plus', '邀請朋友', (e) => invite(stage, g, e.currentTarget))),
      two ? h('div.gr-two', { key: 'two' }, h('div', board, set), h('div', toc(d), own)) : [board, toc(d), set, own]);
  };
});

/** 群名、頭像、介紹。三樣一起改，按了才存 */
function profile(stage, g) {
  const d = g.d, f = { name: d.name, avatar: d.avatar, intro: d.intro }; let err = '';
  const photo = stage.run(async () => { const [x] = await pick(); if (!x) return; const cut = await crop(stage, x, { title: '群頭像', round: false, side: 640 }); if (cut) { f.avatar = (await shrink(cut, { side: 320, bytes: 190000 })).data; s.redraw(); } });
  const s = stage.sheet({ title: '群資料', body: () => [
    h('div.gr-photo', h('button', { onclick: photo, 'aria-label': '換群頭像' }, crest({ ...d, ...f }, 88), h('i', icon('camera', 17))), f.avatar && h('button.x', { onclick: () => { f.avatar = null; s.redraw(); } }, '不用照片')),
    field('群名', input({ value: f.name, max: 30, oninput: (t) => { f.name = t; if (err) { err = ''; s.redraw(); } } }), { error: err }),
    field('介紹', area({ value: f.intro, max: 300, rows: 3, placeholder: '這個群在做什麼', oninput: (t) => { f.intro = t; } }))
  ], foot: btn('存起來', stage.run(async () => {
    const t = f.name.trim(); if (!t) { err = '群名不能空白。'; s.redraw.now(); return; }
    const p = {}; if (t !== d.name) p.name = t; if (f.avatar !== d.avatar) p.avatar = f.avatar || '';
    if (Object.keys(p).length) await rpc('room_update', { p_room: d.id, p_patch: p });
    if (f.intro.trim() !== d.intro) await g.put(rpc('group_set', { p_room: d.id, p_patch: { intro: f.intro.trim() } })); else await g.load();
    s.close();
  }), { kind: 'main', block: true }) });
}
