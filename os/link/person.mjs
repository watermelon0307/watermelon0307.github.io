// 名片在聊天室裡：收到的名片和自我介紹卡、＋面板的「名片」、點頭像看這個人。登記方式見 ext.mjs。
import { h, icon, avatar, btn, row, finder, section, live, name, nameOf, css, waiting } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { contacts } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { mount } from '../profile/cards/art.mjs';
import { purposeOf } from '../profile/cards/words.mjs';
import * as my from '../profile/cards/store.mjs';
import { cardBody } from './cards.mjs';

const W = 196, H = 280, LEAST = 154;   // 聊天室裡的小張：整張放得下就整張，太長的只露出上半張
/** 真的那一張縮小，不是通用的格子。c 是訊息裡帶的資料，跟名片只有兩個名字不一樣 */
function mini(c, { w = W, hh = H, least = LEAST } = {}) {
  const box = h('span.pc-box.pc-lift'), el = h('span.pc-mini', { 'data-audit': 'off' }, box), card = { ...c, line: c.sub, photo: c.cover };
  mount(box, card, { w, h: hh, mini: true }).then(async () => { const cut = box.__H * least / 360 > hh; if (cut) await mount(box, card, { w: least, mini: true }); el.classList.toggle('cut', cut); el.style.maxHeight = hh + 'px'; }).catch(() => el.replaceChildren(h('span.lk-minicard.card', cardBody(c))));
  return el;
}
const slip = (p) => h('span.pc-who', h('span.a', avatar(p, 48), h('span.x', h('b', name(nameOf(p))), p.handle && h('small', h('span.so-clip', '虹信號 ', name(p.handle))))), h('span.k', '名片'));

export default function (X) {
  css(import.meta.url, '../profile/cards.css');
  const mine = () => X.S.me, faceOf = (id) => X.S.chat?.mem?.[id]?.avatar || (id === mine()?.id ? mine().avatar : (X.S.friends || []).find((f) => f.id === id)?.avatar);
  const over = (fn) => X.over.open(fn), here = () => X.S.chat;

  // ---------- 收到的名片 ----------
  X.card('card:intro', (m) => { const c = m.meta?.card; return c?.id ? h('button.pc-msg', { 'data-a': m.pending ? 'noop' : 'card-open', 'data-menu': '1', 'data-id': m.id, 'aria-label': '自我介紹卡，' + purposeOf(c.purpose).name + '，' + (c.title || '') }, mini(c)) : null; });
  X.card('card:person', (m) => { const c = m.meta?.card; return c?.id ? h('button.pc-msg', { 'data-a': m.pending ? 'noop' : 'pc-person', 'data-menu': '1', 'data-id': m.id, 'aria-label': '名片，' + c.name }, slip({ id: c.id, nickname: c.name, handle: c.handle, avatar: faceOf(c.id) })) : null; });
  /** 別人推薦的人不一定認識：用這則訊息當介紹信去找，對方才看得到是從哪裡來的 */
  X.act('pc-person', (b) => { const m = here()?.msgs.find((x) => String(x.id) === b.dataset.id), id = m?.meta?.card?.id; if (id) over((s) => (id === mine().id ? go(s, 'card', { user: id }) : go(s, 'person', (X.S.friends || []).some((f) => f.id === id) ? { id } : { by: 'card', key: String(m.id) }))); });

  // ---------- 點頭像 ----------
  /** 群裡叫的名字；不用我自己寫的備註，那只有我看得到 */
  const called = (m) => m.nick || m.nickname;
  function mention(C, m) {
    const t = C.dom?.inp; if (!t) return; const a = t.selectionStart ?? t.value.length, front = t.value.slice(0, a), put = (front && !/\s$/.test(front) ? ' ' : '') + '@' + called(m) + ' ';
    t.value = front + put + t.value.slice(t.selectionEnd ?? a); t.setSelectionRange?.(a + put.length, a + put.length); t.dispatchEvent(new Event('input', { bubbles: true })); t.focus({ preventScroll: true });
  }
  /** 這個人在這個群裡能做的事，接在名片下面 */
  function inRoom(stage, C, m) {
    const lead = C.info.me.owner || ['role', 'mute', 'kick'].some((r) => C.info.rights?.includes(r)), box = h('div.pc-room'), shut = (fn) => () => { X.over.close(); fn(); };
    const manage = stage.run(async () => { const [{ memberSheet }, { group }] = await Promise.all([import('../social/group/members.mjs'), import('../social/group/core.mjs')]); await memberSheet(stage, group(C.info.group?.id || C.id), m.id); });
    const block = stage.run(async () => { if (m.blocked) { await rpc('unblock', { p_user: m.id }); m.blocked = false; stage.toast('解除封鎖了'); } else { if (!(await stage.confirm({ title: '封鎖 ' + called(m), text: '你看不到對方在群裡說的話，對方也不能私下傳訊息給你。', ok: '封鎖', danger: true }))) return; await rpc('block', { p_user: m.id }); m.blocked = true; stage.toast('封鎖了'); X.loadFriends(); } draw(); X.refreshInfo(); });
    const draw = live(box, () => section('在這個群', { key: 's' }, h('div.so-list', m.nick && m.nick !== m.nickname && row({ key: 'nick', icon: 'tag', tone: 't4', title: '群暱稱', value: name(m.nick), chevron: false }),
      row({ key: 'at', icon: 'at', tone: 't0', title: '在群裡提到', onclick: shut(() => mention(C, m)) }), lead && row({ key: 'lead', icon: 'user-check', tone: 't2', title: '身分組與管理', onclick: manage }),
      !m.friend && row({ key: 'flag', icon: 'flag', tone: 't7', title: '檢舉', onclick: () => go(stage, 'report', { kind: 'user', ref: m.id, user: m.id, name: called(m) }) }), !m.friend && row({ key: 'ban', icon: 'ban', tone: 't5', title: m.blocked ? '解除封鎖' : '封鎖', bad: !m.blocked, chevron: false, onclick: block }))));
    return box;
  }
  X.ext.member = (m, C) => {
    X.closeSheet(); over(async (stage) => { if (m.me) { go(stage, 'card', { user: m.id }); return; } const v = await go(stage, 'person', { id: m.id }); if (v?.body && C.info?.kind === 'group' && here() === C) v.body.append(inRoom(stage, C, m)); });
    return true;
  };
  X.act('pc-peer', (b) => over((s) => go(s, 'person', { id: b.dataset.id })));
  X.look((node, m, C) => {
    if (m.kind === 'system' || m.kind === 'bot' || m.pending || X.isMine(m)) return; const face = node.querySelector('.lk-avb, :scope > .lk-av'); if (!face) return;
    if (C.info?.kind === 'direct') { if (face.matches('.lk-avb') || !C.info.peer) return; const b = h('button.lk-avb', { 'data-a': 'pc-peer', 'data-id': m.sender, 'aria-label': X.memName(m.sender) + '的名片' }); face.replaceWith(b); b.append(face); return; }
    // 群裡按住頭像＝提到他
    let timer = 0, fired = false; const end = () => clearTimeout(timer), who = () => C.mem[m.sender];
    face.addEventListener('pointerdown', () => { fired = false; end(); timer = setTimeout(() => { if (!who() || who().me) return; fired = true; try { navigator.vibrate?.(8); } catch { /* 沒有震動 */ } mention(C, who()); }, 480); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) face.addEventListener(t, (e) => { if (t !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 4) end(); });
    face.addEventListener('contextmenu', (e) => e.preventDefault()); face.addEventListener('click', (e) => { if (fired) { fired = false; e.stopPropagation(); e.preventDefault(); } }, true);
  });

  // ---------- ＋面板的「名片」 ----------
  const letter = (c) => ({ t: 'intro', id: c.id, purpose: c.purpose, template: c.template, ink: c.ink, title: c.title, alt: c.alt, sub: c.line, cover: c.photo, crop: c.crop, fields: c.fields, at: c.at });
  function send(C, c) {
    X.closeSheet(); if (here() !== C) return; X.setPanel('');
    X.queue('card', (c.t === 'intro' ? '[自我介紹卡] ' : '[名片] ') + (c.title || c.name), { card: c }, { via: (p) => X.L.send(p.room, 'card', p.body, { ...p.meta, card: { t: c.t, id: c.id } }, p.cid) });   // 內容由伺服器照編號填，這裡帶的只是先畫出來
  }
  X.act('card-pick', () => {
    const C = here(), I = mine(); if (!C || !I) return; css(import.meta.url, '../profile/cards.css');
    let cards = my.peek()?.cards, friends = null, pick = null, q = '', error = ''; const box = h('div.pc-pick'), title = (t) => { const x = document.getElementById('lksh-t'); if (x) x.textContent = t; };
    const choose = (c, o = {}) => { pick = { c, ...o }; title('傳給' + (C.info?.kind === 'group' ? '「' + X.chatTitle() + '」' : ' ' + X.chatTitle())); draw(); }, back = () => { pick = null; title('傳名片'); draw(); };
    const ship = async () => { try { if (pick.shut) { await my.save(pick.c.id, { who: 'friends' }); } send(C, pick.c); } catch (e) { X.fail(e); } };
    const draw = live(box, () => {
      if (pick) return h('div.pc-pre', { key: 'pre' }, h('div.pc-pre-c', { key: pick.c.id }, pick.c.t === 'intro' ? mini(pick.c, { w: 232, hh: 340, least: 190 }) : slip({ ...pick.p })), pick.shut && h('p', '這張現在只有自己看得到，傳出去會改成好友也看得到。'), h('div.so-btns', btn('換一張', back), btn('傳送', ship, { kind: 'main', icon: 'send' })));
      const key = q.trim().toLowerCase(), others = (friends || []).filter((f) => f.id !== C.info?.peer?.id), list = others.filter((f) => (!key || [nameOf(f), f.nickname, f.handle].some((t) => String(t || '').toLowerCase().includes(key))));
      return [h('div.pc-strip', { key: 'mine' }, h('button', { key: 'me', onclick: () => choose({ t: 'person', id: I.id, name: I.nickname, handle: I.handle }, { p: I }), 'aria-label': '我的名片' }, h('span.pc-face', avatar(I, 56), h('b', name(I.nickname)), I.handle && h('small', h('span.so-clip', name(I.handle)))), h('small', '名片')),
        (cards || []).filter((c) => c.ver).map((c) => h('button', { key: c.id, 'aria-label': purposeOf(c.purpose).name + '，' + c.title, onclick: () => choose(letter(c), { shut: c.who === 'me' }) }, h('span.pc-pick-c', mini(letter(c), { w: 112, hh: 158, least: 0 })), h('small', c.who === 'me' && icon('lock', 12), purposeOf(c.purpose).name))),
        cards && h('button', { key: 'new', onclick: () => { X.closeSheet(); over((s) => go(s, 'cards', { create: true })); }, 'aria-label': '做一張新的' }, h('span.pc-new', icon('plus', 22)), h('small', '新名片'))),
      h('h3', { key: 'h' }, '推薦好友'), others.length > 8 && finder({ value: q, placeholder: '搜尋好友', oninput: (t) => { q = t; draw(); } }),
      !friends ? (error ? h('p.so-note', { key: 'e' }, error) : waiting()) : list.length ? h('div.so-list.flat', { key: 'l' }, list.slice(0, 60).map((f) => row({ key: f.id, person: f, title: name(nameOf(f)), sub: f.handle, onclick: () => choose({ t: 'person', id: f.id, name: f.nickname, handle: f.handle }, { p: { ...f, remark: '' } }) }))) : h('p.so-note', { key: 'no' }, others.length ? '沒有符合的好友' : '沒有其他好友可以推薦')];
    });
    X.openSheet('傳名片', box, { cls: 'pc-sheet' });
    my.load((d) => { cards = d?.cards || cards || []; if (box.isConnected && !pick) draw(); }).catch(() => { cards ||= []; if (box.isConnected) draw(); });
    contacts((d) => { friends = d.friends; if (box.isConnected && !pick) draw(); }).then((d) => { if (d) { friends = d.friends; if (box.isConnected && !pick) draw(); } }, (e) => { error = e.message; if (box.isConnected) draw(); });
  });
}
