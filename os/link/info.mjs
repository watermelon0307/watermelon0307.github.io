// 聊天資訊：最上面是對方（或群聊）和四個最常用的動作，下面一組一組的設定。
// 別的擴充用 X.info((info, C) => ({ at, node })) 加自己的那一組，node 用 section(…, list(row(…)))：
//   at：'head' 四個動作下面 · 'main' 聊天內容下面（預設） · 'tail' 清空、退出的上面
// 每一列的 data-a 是 os/link.js 的動作名字；備註、權限、封鎖、刪除都在好友資料那一頁，這裡不重複。
// 伺服器還沒更新（hello 沒有給 uid）時好友資料頁打不開，改在這裡放原本的那幾列，什麼都不會少。
import { h, icon, avatar, row, list, section, badge } from '../social/kit.mjs';

const act = (a, o, data) => { const n = row({ onclick: () => {}, ...o }); n.dataset.a = a; if (data) Object.assign(n.dataset, data); return n; };   // 點了由 link.js 統一處理
const quick = (a, glyph, label, o = {}) => h('button.lk-q', { 'data-a': a, role: o.on == null ? null : 'switch', 'aria-checked': o.on == null ? null : String(!!o.on), 'aria-label': o.say || label, 'data-plans-pending': o.n || null }, h('span', icon(glyph), badge(o.n)), h('b', label));

export default function (X) {
  X.ext.infoPage = (body, C, i, at) => {
    const group = i.kind === 'group', p = i.peer || {}, name = X.chatTitle(), old = X.S.me?.uid === undefined, bg = X.hasBackground(C.id), plans = C.planCounts || {}, ms = i.members || [];
    const who = group ? { id: i.id, avatar: i.avatar, nickname: i.name, group: true } : { ...p, name };
    const sub = group ? ms.length + ' 人' : p.remark ? '暱稱 ' + p.nickname : p.friend ? '真人好友' : '還不是好友', to = group ? ['group', { room: C.group || C.id }] : [p.friend ? 'friend' : 'person', { id: p.id }];
    const head = [avatar(who, 64, { group }), h('b', name), h('small', sub)];
    X.add(body, [
      old || (!group && !p.id) ? h('div.lk-who', head) : h('button.lk-who', { 'aria-label': name + (group ? '，群組設定' : '，好友資料'), onclick: () => X.page(...to) }, head, h('span.lk-who-go', group ? '群組設定' : '好友資料', icon('chevron-right'))),
      h('div.lk-qs', quick('search', 'search', '搜尋', { say: '查找聊天記錄' }), quick('tg-mute', i.me.muted ? 'bell-off' : 'bell', '免打擾', { on: i.me.muted, say: '消息免打擾' }), quick('tg-pin', 'pin', '置頂', { on: i.me.pinned, say: '置頂聊天' }),
        group ? quick('group-plans', 'calendar-check', '揪團', { say: '揪團約時間' + (plans.pending ? '，' + plans.pending + ' 場待回覆' : ''), n: plans.pending }) : quick('group-with', 'users', '拉人進群', { say: '發起群聊' })),
      group && members(X, C, i, ms),
      at('head'),
      section('聊天內容', list(act('files', { icon: 'folder', title: '檔案' }), act('saved', { icon: 'star', title: '收藏' }), act('export', { icon: 'download', title: '匯出文字紀錄' }))),
      at('main'),
      !old ? section('外觀', list(act('bubble', { icon: 'palette', title: '聊天外觀', value: X.skinNote?.(C) }))) : section('外觀', list(act('bg-set', { icon: 'image', title: '聊天背景', value: bg ? '已設定' : '' }), bg && act('bg-clear', { icon: 'undo', title: '恢復預設背景', chevron: false }), act('bubble', { icon: 'message', title: '氣泡' }))),
      section('AI', list(act('scope', { icon: 'shield', title: 'AI 授權與世界書' }))),
      old && legacy(X, i, ms),
      at('tail'),
      section(null, { note: '清空只清你這邊看到的，' + (group ? '其他人不變。群主退出時，最早進群的人會成為新的群主。' : '對方那邊不變。') }, list(
        act('clear', { icon: 'eraser', title: '清空聊天記錄', bad: true }), group && act('leave', { icon: 'log-out', title: '退出群聊', bad: true }),
        group ? act('report-room', { icon: 'flag', title: '檢舉', bad: true }) : p.id && act('report', { icon: 'flag', title: '檢舉', bad: true }, { id: p.id })))
    ]);
  };
  X.act('report-room', () => X.page('report', { kind: 'room', ref: X.S.chat.id, name: X.chatTitle() }));
}
// 成員：兩排放得下就全部列；多的先收起來
function members(X, C, i, ms) {
  const own = i.me.owner, t = X.top(), room = own && ms.length > 1 ? 8 : 9, all = t.all || t.rm || ms.length <= room, seen = all ? ms : ms.slice(0, room - 1), el = X.el, svg = X.svg;
  const face = (m) => { const nm = X.memName(m.id), out = t.rm && !m.me; return el('button.lk-mem', { 'data-a': out ? 'kick' : 'member', 'data-id': m.id, 'aria-label': (out ? '移出 ' : '') + nm + (m.owner ? '，群主' : '') }, [avatar({ ...m, name: nm }, 48), m.owner ? el('i.lk-crown', { 'aria-hidden': 'true' }, svg('crown')) : null, out ? el('i.lk-kick', { 'aria-hidden': 'true' }, svg('minus')) : null, el('span', { text: m.me ? nm + '（我）' : nm })]); };
  const more = (a, glyph, text, on) => el('button.lk-mem.act', { 'data-a': a, 'aria-pressed': on == null ? null : String(on) }, [h('span.lk-mem-i', icon(glyph)), el('span', { text })]);
  return h('section.lk-members', { 'aria-label': '群成員' }, el('div.lk-mgrid', null, [...seen.map(face), !all && more('all-members', 'chevron-down', '還有 ' + (ms.length - seen.length) + ' 人'), more('invite', 'plus', '邀請'), own && ms.length > 1 && more('rm-mode', t.rm ? 'check' : 'minus', t.rm ? '完成' : '移出', !!t.rm)].filter(Boolean)), t.rm && h('p.so-note', { style: { textAlign: 'center' } }, '點要移出的成員。'));
}
function legacy(X, i, ms) {
  const p = i.peer || {}, own = i.me.owner, boss = ms.find((m) => m.owner), short = (s) => { const c = [...String(s || '')]; return c.slice(0, 14).join('') + (c.length > 14 ? '…' : ''); };
  if (i.kind !== 'group') return section('好友', list(act('remark', { title: '備註', value: p.remark || '沒有' }), p.friend !== false && p.id && act('preferences', { title: '分組與權限' }, { id: p.id }), act('block-peer', { title: '封鎖', bad: true }), p.friend !== false && act('del-peer', { title: '刪除聯機好友', bad: true })));
  return section('群組', list(own ? act('g-name', { title: '群聊名稱', value: i.name }) : row({ title: '群聊名稱', value: i.name }), own && act('g-avatar', { title: '群頭像' }), act(own ? 'g-notice' : 'notice', { title: '群公告', value: short(i.notice) || '沒有' }),
    act('g-nick', { title: '我在本群的暱稱', value: i.me.nick || '沒有' }), own ? act('g-owner', { title: '轉讓群主' }) : row({ title: '群主', value: boss ? X.memName(boss.id) : '' })));
}
