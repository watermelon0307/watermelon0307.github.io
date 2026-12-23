// 聊天室裡的群組：頻道抽屜、公告條、入群須知與禁言、身分色、管理者的訊息動作。畫面在 os/social/group-*.mjs。
// 一定要成立的事：
// · 沒開過頻道、沒設過身分的小群，看起來跟以前一模一樣。
// · 能不能發言由伺服器判斷；這裡把輸入框換成一句話，只是先說清楚為什麼。
// · 論壇、語音、活動頻道沒有聊天記錄：進到那種頻道就疊上它自己的畫面，關掉回大廳。
import { h, icon, btn, iconBtn, avatar, paint, name } from '../social/kit.mjs';
import { rpc, watch } from '../social/net.mjs';
import { dot, roleOf, until } from '../social/group-kit.mjs';
import { chanRow, chanIcon, enter } from '../social/group-chan.mjs';
import { openGroup, openChans, openNotices, openBackup } from '../social/group.mjs';

export default function (X) {
  const old = { info: (b) => X.go({ v: 'info' }, b) }, group = (C = X.S.chat) => (C?.info?.kind === 'group' ? C.info : null), main = (i) => i.main?.id || i.id, alive = (C) => X.S.chat === C;
  const modern = (i) => Array.isArray(i?.chans);   // 伺服器還沒更新時（資料裡沒有頻道這一欄），資訊與公告走原本那一頁
  let draw = null, closed = new Set();
  X.ext.pins = true;   // 群聊的置頂改用身分判斷（link.js 看到這個就不放原本只認群主的那一個）
  const page = (fn, o) => { X.setPanel(''); X.over.open((stage) => fn(stage, o)); };
  X.act('info', () => { const i = group(); if (!modern(i)) return old.info(); page(openGroup, { room: main(i), inChat: true }); });
  const oldNotice = X.act('notice', () => { const i = group(); if (i && !modern(i)) return oldNotice?.(); if (i) page(openNotices, { room: main(i) }); });
  X.act('group-backup', () => { const i = group(); if (i) page(openBackup, { room: main(i) }); });

  // ---------- 頻道抽屜 ----------
  const shut = (now) => { if (!draw) return false; const d = draw; draw = null; d.off(); X.main.inert = false; if (now) { d.dim.remove(); d.el.remove(); } else { d.dim.classList.add('out'); d.el.classList.add('out'); setTimeout(() => { d.dim.remove(); d.el.remove(); }, 210); } return true; };
  X.onBack((look) => (look ? !!draw : shut()) || null); X.on('close', () => shut(true));
  function drawer() {
    const C = X.S.chat, i = group(C); if (!i || draw) return; X.setPanel('');
    const el = h('aside.so.gc-draw', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '頻道' }), dim = h('div.so.gc-dim', { onclick: () => shut() });
    const go = (fn) => () => { shut(); fn(); }, top = main(i);
    const show = () => {
      const g = group(C); if (!g || !draw) return; const m = g.main || g, G = { ...g, id: top, name: m.name };
      paint(el, h('button.gc-top', { key: 'top', onclick: go(() => page(openGroup, { room: top, inChat: true })) }, avatar({ id: top, nickname: m.name, avatar: m.avatar }, 46, { group: true }), h('span', h('b', name(m.name)), h('small', g.members.length + ' 位成員')), icon('chevron-right', 'chev')),
        h('nav.gc-in', { key: 'in' }, chanRow(G, { id: top, name: '大廳', unread: g.main?.unread }, () => { shut(); if (C.id !== top) X.openRoom(top); }, C.id === top), g.chans.length > 0 && h('hr'),
          g.chans.map((c) => chanRow(G, c, () => { shut(); if (c.id === C.id) return; if (c.chan === 'text') X.openRoom(c.id); else if (c.chan === 'event') X.mini('calendar'); else X.over.open((stage) => enter(stage, G, c)); }, c.id === C.id))),
        h('footer', { key: 'foot' }, iconBtn('megaphone', '公告', go(() => page(openNotices, { room: top }))), iconBtn('grid', '小程式', go(() => X.mini())), iconBtn('archive', '備份', go(() => page(openBackup, { room: top }))),
          g.me.core?.includes('manage') && iconBtn('settings', '頻道設定', go(() => page(openChans, { room: top, edit: true })))));
    };
    let x0 = null, dx = 0;
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; dx = 0; }); el.addEventListener('pointermove', (e) => { if (x0 == null || !(e.buttons || e.pointerType === 'touch')) return; dx = e.clientX - x0; if (dx < -8) el.style.transform = `translateX(${dx}px)`; }); for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { if (dx < -70) shut(); el.style.transform = ''; x0 = null; });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } });
    const at = document.getElementById('lkviewer'); X.root.insertBefore(dim, at); X.root.insertBefore(el, at); X.main.inert = true;
    draw = { el, dim, show, off: () => {} }; show(); el.querySelector('.on')?.focus({ preventScroll: true }); fresh(C);
  }
  /** 只重讀聊天室資料（頻道未讀、誰在語音裡），不動訊息 */
  async function fresh(C) { try { const i = await X.L.room(C.id); if (!alive(C)) return; X.setInfo(i); X.paintHead(); draw?.show(); } catch (e) { if (e?.code === 'LINK_FORBIDDEN' && alive(C)) X.refreshInfo(); } }

  // 還在語音頻道裡：頂端留一條，點了回去，也能直接離開。聲音不會因為換聊天室中斷，關掉這一頁才會
  let voice = null; document.addEventListener('warmth:talking', async () => { voice ||= await import('../social/group-voice.mjs'); X.paintHead(); });
  X.head(() => { const t = voice?.talking(); return t ? h('div.gc-live', h('button', { 'aria-label': '回到語音：' + t.name, onclick: () => X.over.open((stage) => voice.openVoice(stage, { room: t.room, keep: true })) }, icon(t.muted ? 'mic-off' : 'volume'), h('span', '語音中・', name(t.name), '・' + t.n + ' 人')), h('button', { 'aria-label': '離開語音', onclick: () => voice.hangup() }, icon('phone-off'))) : null; });

  // ---------- 頂列：群名下面是頻道名字；公告條 ----------
  X.head((C, i) => {
    if (i.kind !== 'group') return null;
    const tt = C.dom.head.querySelector('.lk-tt'), chans = i.chans || [];
    if ('news' in i) C.dom.head.querySelector('.lk-notice[data-a="notice"]')?.remove();
    if (tt && (chans.length || i.parent)) {
      const here = chans.find((c) => c.id === C.id), wait = [i.main && { ...i.main }, ...chans].some((c) => c && c.id !== C.id && c.unread && !c.muted);
      const typing = C.presence && /輸入/.test(C.presence) ? C.presence : '';
      const label = '頻道，目前在' + (here?.name || '大廳') + (wait ? '，其他頻道有新訊息' : ''), title = name(i.main?.name || i.name);
      const line = [typing ? h('b', typing) : [icon(chanIcon(here || {})), h('b', name(here?.name || '大廳')), icon('chevron-down')], wait && h('i.new')];
      const who = tt.querySelector('.gk-who');
      if (who) {   // 頂列跟著聊天主題：頭像、字的位置都不動，整塊變成按鈕，第二行換成頻道
        const bt = h('button', { class: tt.className + ' gc-open', 'aria-label': label, onclick: drawer }); who.replaceChildren(h('span.cr-who-n', title), h('span.cr-who-s.gc-line', line));
        bt.append(...tt.childNodes); tt.replaceWith(bt);
      } else tt.replaceChildren(h('button.gc-title', { 'aria-label': label, onclick: drawer }, h('h1', title), h('small', line)));
    }
    const n = i.news; if (!n || n.seen || closed.has(n.id)) return null;
    return h('div.lkc-note.gc-news', h('button', { 'aria-label': '公告：' + n.title, onclick: () => { page(openNotices, { room: main(i), id: n.id }); } }, h('b', '公告'), h('span', name(n.title))),
      h('button.so-ib', { 'aria-label': '收起公告', onclick: () => { closed.add(n.id); rpc('notice_seen', { p_id: n.id }).catch(() => {}); X.paintHead(); } }, icon('x', 18)));
  });

  // ---------- 不能發言的時候，輸入框換成一句話 ----------
  function gate(C) {
    if (!C?.dom?.comp?.isConnected) return; const i = group(C), old = X.main.querySelector('.gc-gate'), hush = i?.me?.hush, no = !!i?.me?.rights && !i.me.rights.includes('talk');
    clearTimeout(C.gateTimer); X.main.classList.toggle('gc-gated', !!(hush || no)); if (!hush && !no) { old?.remove(); return; }
    if (hush?.until) C.gateTimer = setTimeout(() => alive(C) && X.refreshInfo(), Math.min(2e9, Math.max(1000, new Date(hush.until) - Date.now() + 800)));
    const el = hush?.why === 'rules' ? h('div.gc-gate', h('span', '閱讀入群須知後即可發言'), btn('查看', () => rules(C), { kind: 'main', small: true }))
      : hush ? h('div.gc-gate', icon('mic-off'), h('span', '禁言中・' + until(hush), hush.note && h('small', name(hush.note)))) : h('div.gc-gate', icon('lock'), h('span', '你的身分只能查看這個頻道'));
    if (old) old.replaceWith(el); else C.dom.comp.after(el);
  }
  function rules(C) {
    const i = group(C); if (!i?.rules) return;
    X.openSheet('入群須知', [h('div.so', h('p.gr-long', { 'data-no-hans': '' }, i.rules.text), h('div.so-btns', { style: { marginTop: '22px' } }, btn('暫不同意', () => X.closeSheet()), btn('同意', async () => { try { await rpc('rules_ok', { p_room: main(i) }); X.closeSheet(); await X.refreshInfo(); X.toast('可以開始聊天了'); } catch (e) { X.fail(e); } }, { kind: 'main' })))]);
  }
  X.on('composer', gate); X.on('info', (C) => gate(C));
  X.on('open', (C) => {
    const i = group(C); if (!i) return; gate(C);
    if (i.me.hush?.why === 'rules' && !C.asked) { C.asked = true; rules(C); }
    const c = i.chan && i.chan !== 'text' && i.chans.find((x) => x.id === C.id);
    if (c) { if (c.chan === 'event') { X.openRoom(main(i)); setTimeout(() => X.mini('calendar'), 900); } else X.over.open((stage) => enter(stage, { ...i, id: main(i), name: i.main?.name || i.name }, c), { onClose: () => { if (alive(C)) X.openRoom(main(i)); } }); return; }
    if (i.chans?.length || i.parent) C.groupWatch = watch(['list'], () => (alive(C) ? fresh(C) : null), { live: 120000, poll: 30000 });
  });
  X.on('close', (C) => { C.groupWatch?.stop(); clearTimeout(C.gateTimer); X.main.classList.remove('gc-gated'); });

  // ---------- 名字旁邊的身分色 ----------
  const best = (C, id) => { const i = C.info, m = C.mem?.[id]; if (!i || i.kind !== 'group' || !m) return null; if (m.owner) return i.roles?.find((r) => r.kind === 'owner') || null; return (m.roles || []).map((x) => roleOf(i, x)).filter(Boolean).sort((a, b) => a.pos - b.pos)[0] || null; };
  X.salt((m, C) => { const r = m.kind !== 'bot' && best(C, m.sender); return r ? 'r' + r.tone + r.name : ''; });
  X.look((node, m, C) => { if (m.kind === 'bot' || X.isMine(m)) return; const r = best(C, m.sender), b = r && node.querySelector('.lk-who > b'); if (b && !b.nextElementSibling?.matches?.('.gr-dot')) { const d = dot(r.tone); d.title = r.name; d.removeAttribute('aria-hidden'); d.setAttribute('role', 'img'); d.setAttribute('aria-label', r.name); b.after(d); } });

  // ---------- 管理者的訊息動作 ----------
  X.menu(({ C, m, push }) => {
    const i = group(C), can = i?.me?.rights || []; if (!i || !m.id || m.room !== C.id) return;
    if (can.includes('pin')) push(C.scope?.pin === m.id ? '取消置頂' : '置頂', async () => { await rpc('group_pin', { p_id: m.id }); if (alive(C)) await X.scope(C); X.paintHead(); }, { id: 'pin', icon: 'pin' });
    if (can.includes('clean') && !X.isMine(m)) push('收回', async () => { await rpc('wipe', { p_id: m.id }); m.recalled = true; m.body = ''; m.meta = {}; X.touch(m); X.toast('已收回'); }, { id: 'wipe', icon: 'eraser', confirm: '收回後所有人都看不到這則訊息，無法復原。', confirmLabel: '收回' });
  });

  // ---------- 三人小群：你、好友、你的一個角色 ----------
  async function trio() {
    const C = X.S.chat, peer = C?.info?.peer; if (!peer?.friend) return; const { openTrio } = await import('../social/group-trio.mjs'); if (!alive(C)) return;
    page((s) => openTrio(s, { peer,
      characters: async () => (await X.W.api('/api/characters', {})).filter((c) => c?.id && c.name && c.kind !== 'npc' && !c.data?.sandbox && !c.data?.blocked),
      create: async (c) => {
        const key = 'g' + crypto.randomUUID().replaceAll('-', ''), user = X.uid(), cut = [...String(c.name)].slice(0, 24).join(''), face = await X.L.avatarFrom(c.avatar, 90 * 1024).catch(() => '');
        const { room } = await rpc('trio', { p_user: peer.id, p_name: cut, p_avatar: face || null, p_key: key }); if (X.uid() !== user) return;
        const k = 'warmth.link.guest.' + user; X.ls(k, { ...(X.ls(k) || {}), [room]: { key, charId: c.id, name: c.name, every: false, away: false, reviewed: true } });   // 人設只留在這台裝置，跟「帶角色進來」同一份
        try { window.top.WarmthGuests?.sync(); } catch { /* 下次打開會補 */ }
        X.over.close(true); X.openRoom(room);
      } }));
  }
  X.act('trio', trio);
  X.info((i) => (i.kind === 'direct' && i.peer?.friend ? { at: 'main', node: h('div.lk-list', X.kv('三人小群', '', 'trio')) } : null));
  X.on('ready', () => X.tool?.({ id: 'trio', label: '三人小群', icon: 'users', show: (i) => i.kind === 'direct' && !!i.peer?.friend, run: trio }));
  // 三人小群的授權條：說清楚現在在等誰。按下去是同一張完整的授權說明
  X.head((C, i) => {
    const n = i.trio && C.dom.head.querySelector('.lk-notice[data-a="scope"]'), s = C.scope; if (!n || !s || s.enabled) return null;
    const ai = i.guests?.[0]?.name || '角色'; n.replaceChildren(h('b', name(ai)), s.consent ? '正在等對方同意' : '還讀不到訊息', ...(s.consent ? [] : [h('em', '去同意')])); n.classList.add('gt-ask'); return null;
  });
}
