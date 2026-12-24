// 群組在聊天室裡的部分：頻道列、沒看過的公告、名字旁邊的身分組、機器人的話、不能說話時的輸入列、長按選單、聊天資訊裡的「群組管理」。
// 設定和各頁在 os/social/group.mjs；權限全部由伺服器決定，這裡只是把不能做的先收起來。登記方式見 ext.mjs。
import { h, icon, name, paint, row, list, section, time } from '../social/kit.mjs';
import { rpc, cache, watch } from '../social/net.mjs';
import { style, roleTag, topRole, mins, secs, LOBBY } from '../social/group/core.mjs';
import { botSlip } from '../social/group/bots.mjs';

const WHY = { news: ['megaphone', '這裡只有發公告的人能說話'], quiet: ['mic-off', '現在全員禁言'], talk: ['mic-off', '有身分組的人才能在這裡說話'] };

export default function (X) {
  let near = null, bar = null, shown = '', x0 = 0, tick = 0, skew = 0; const stops = [];   // near＝這個群的頻道和數字；換頻道時先用它畫，不用等下一間讀完
  style();
  const root = (i) => i?.group?.id || i?.id, isGroup = (C) => C?.info?.kind === 'group', now = () => Date.now() + skew, seen = cache('group.news'), box = () => near && (near.channels.length > 0) && near;
  const open = (page, id) => { const C = X.S.chat; if (!isGroup(C)) return; import('../social/group.mjs').then((m) => { if (X.S.chat === C) X.over.open((s) => m.openGroup(s, { room: root(C.info), page, id }), { onClose: () => { if (X.S.chat === C) X.refreshInfo(); } }); }, X.fail); };
  const at = (id) => { if (id && id !== X.S.chat?.id) X.openRoom(id); };

  // ---------- 頻道列 ----------
  const cell = (id, label, x, C) => h('button.c', { key: id, class: [id === C.id && 'on', x?.unread > 0 && !x.muted && 'new'], 'aria-current': id === C.id ? 'page' : null, 'aria-label': label + (x?.unread ? '，' + x.unread + ' 則沒看' : ''), onclick: () => at(id) }, x?.kind === 'news' ? icon('megaphone') : x && x.open === false ? icon('lock') : null, name(label), x?.unread > 0 && id !== C.id && h('i', x.unread > 99 ? '99+' : String(x.unread)));
  function drawBar(C) {
    const d = box(); if (!d || !bar) return;
    paint(bar, h('div.t', { key: 't', 'data-wk-capsule': 'gr-channel' }, cell(d.id, LOBBY, d.lobby, C), d.channels.map((c) => cell(c.id, c.name, c, C))), h('button.all', { key: 'all', 'aria-label': '全部頻道', onclick: () => all(C) }, icon('list')));
  }
  /** 放進頂列下面。頂列每次都整個重做，所以捲到哪裡要自己記；換了頻道就把現在這一格捲到中間 */
  function putBar(C) {
    if (!box()) { bar?.remove(); bar = null; return null; }
    if (!bar) { bar = h('nav.gr-strip', { 'aria-label': '頻道' }); shown = ''; } drawBar(C); const t = bar.firstChild;
    if (!t.__ear) { t.__ear = 1; t.addEventListener('scroll', () => { if (t.isConnected) x0 = t.scrollLeft; }, { passive: true }); }
    const keep = x0; queueMicrotask(() => { if (!t.isConnected) return; const on = t.querySelector('.on'); t.scrollLeft = shown === C.id || !on ? keep : on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2; shown = C.id; });
    return bar;
  }
  const all = (C) => { const d = box(); if (!d) return; const cats = [...new Set(d.channels.map((c) => c.cat))].sort((a, b) => (a !== '') - (b !== '')), line = (id, title, x, glyph) => row({ key: id, icon: glyph, title: name(title), sub: x?.about, end: x?.unread ? h('span.gr-num', x.unread + ' 則新的') : id === C.id ? h('small', '在這裡') : null, onclick: () => { X.closeSheet(); at(id); } });
    X.openSheet(d.name, h('div.gr-all', h('div.so-list.flat', line(d.id, LOBBY, d.lobby, 'door')), cats.map((cat) => [cat && h('h3', { 'data-no-hans': '' }, cat), h('div.so-list.flat', d.channels.filter((c) => c.cat === cat).map((c) => line(c.id, c.name, c, c.kind === 'news' ? 'megaphone' : c.open ? 'hash' : 'lock')))]))); };
  const count = async () => { const C = X.S.chat, id = near?.id; if (!isGroup(C) || !near?.channels.length) return; const c = await rpc('channels', { p_room: id }); if (near?.id !== id || X.S.chat !== C) return; near = { ...near, ...c, id }; drawBar(C); await new Promise((ok) => setTimeout(ok, 1500)); };   // 熱鬧的群一秒好幾則，不用每一則都問

  // ---------- 頂列 ----------
  X.act('gr-open', () => open()); X.act('gr-news', (b) => open('news', b.dataset.id)); X.act('gr-asks', () => open('asks'));
  const old = () => X.S.me?.uid === undefined;   // 伺服器還沒更新：群公告照原本的樣子看、改
  for (const k of ['notice', 'g-notice']) { const was = X.act(k, (b) => old() ? was(b) : open('news')); }
  X.head((C, i) => {
    if (old()) return null;
    const top = C.dom.head; top.querySelector('[data-a="notice"]')?.remove(); if (i.kind !== 'group') return null;   // 舊的「群公告」一條，換成沒看過的那一張
    const t = top.querySelector('.lk-tt'); if (t) { Object.assign(t.dataset, { a: 'gr-open' }); t.tabIndex = 0; t.setAttribute('role', 'button'); t.setAttribute('aria-label', X.chatTitle() + '，群組頁'); const s = t.querySelector('small'); if (i.parent && s) s.textContent = i.group.name; }
    const f = i.fresh && seen.get()?.[root(i)] !== i.fresh.id ? i.fresh : null;
    return [putBar(C), f ? h('div.gr-fresh.t1', h('button.g', { 'data-a': 'gr-news', 'data-id': f.id }, icon('megaphone'), h('b', { 'data-no-hans': '' }, f.title)), h('button.x', { 'aria-label': '先不看', onclick: (e) => { seen.set({ ...seen.get(), [root(i)]: f.id }); e.currentTarget.parentNode.remove(); } }, icon('x')))
      : i.asks > 0 && !i.parent ? h('div.gr-fresh.t3', h('button.g', { 'data-a': 'gr-asks' }, icon('user-check'), h('b', i.asks + ' 個人想加入'))) : null].filter(Boolean);
  });
  X.main.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.lk-tt[data-a]')) { e.preventDefault(); open(); } });

  // ---------- 不能說話、慢速 ----------
  const wait = (C) => Math.ceil(((C.grWait || 0) - now()) / 1000);
  function hold() {
    clearTimeout(tick); const C = X.S.chat, comp = C?.dom?.comp; if (!comp?.isConnected) return; const i = isGroup(C) ? C.info : null, gag = i?.gag, end = gag?.until ? Date.parse(gag.until) - now() : 0;
    if (gag && gag.until && end <= 0) { i.gag = null; X.refreshInfo(); return; }
    const on = !!gag; comp.classList.toggle('gr-hold', on); for (const x of comp.children) if (!x.classList.contains('gr-why')) x.inert = on;
    let p = comp.querySelector('.gr-why'); if (!on) p?.remove(); else { const [glyph, text] = gag.why === 'mute' ? ['mic-off', '還有 ' + time.span(end) + '才能說話'] : WHY[gag.why] || WHY.talk; if (!p) comp.append(p = h('p.gr-why', { role: 'status' })); if (p.dataset.t !== text) { p.dataset.t = text; paint(p, icon(glyph), h('span', text)); } }
    if (on && C.panel) X.setPanel('');
    const send = comp.querySelector('.lk-send'), left = i && !on ? wait(C) : 0; if (left > 0) send.dataset.wait = left > 99 ? Math.ceil(left / 60) + '分' : String(left); else delete send.dataset.wait;
    C.dom.inp.placeholder = i?.slow ? '每 ' + secs(i.slow) + '說一則' : '說點什麼…';
    if ((left > 0 || (on && gag.until)) && !X.L.hidden()) tick = setTimeout(hold, left > 0 || end < 90000 ? 1000 : 20000);
  }
  for (const e of ['visibilitychange', 'wos:shown', 'wos:uncovered']) document.addEventListener(e, hold);   // 蓋住的時候不倒數，回來再對時間
  X.before((C) => { const s = isGroup(C) ? wait(C) : 0; if (s > 0) { X.toast('慢速模式，' + time.span(s * 1000) + '後再說'); return false; } });
  X.on('added', (l) => { const C = X.S.chat; if (isGroup(C) && C.info.slow && l.some((m) => X.isMine(m) && m.kind !== 'system')) { C.grWait = Math.max(C.grWait || 0, now() + C.info.slow * 1000); hold(); } });

  X.on('composer', (C) => { if (!C.info && box() && (near.id === C.id || near.channels.some((c) => c.id === C.id))) { const n = putBar(C), t = C.dom.head.querySelector('h1'); if (n) C.dom.head.append(n); if (t) t.textContent = near.id === C.id ? near.name : near.channels.find((c) => c.id === C.id).name; } hold(); });
  X.on('info', (C) => {
    const i = C.info; if (i.kind !== 'group') { near = null; bar = null; return; } if (i.now) skew = Date.parse(i.now) - Date.now(); C.grWait = i.wait ? Date.parse(i.wait) : 0;
    near = { id: root(i), name: i.group?.name || i.name, lobby: i.lobby, channels: i.channels || [] }; hold();
  });
  X.on('open', (C) => { if (!isGroup(C)) return; stops.push(watch(['group'], async () => { if (X.S.chat === C) await X.refreshInfo(); }), watch(['room'], count)); });
  X.on('close', () => { clearTimeout(tick); stops.splice(0).forEach((w) => w.stop()); });

  // ---------- 訊息：身分組、機器人、公告 ----------
  const roleOf = (C, id) => { const m = C.mem[id]; return m && isGroup(C) ? topRole({ roles: C.info.roles || [] }, m) : null; };
  X.salt((m, C) => { const r = m.kind !== 'bot' && m.kind !== 'system' && roleOf(C, m.sender); return r ? 'r' + r.id + r.name + r.tone : ''; });   // 身分組換了，開著的聊天也要跟著換
  X.look((node, m, C) => {
    if (m.kind === 'system') {
      const x = m.meta || {}; if (x.bot) { node.classList.add('gr-said'); node.replaceChildren(botSlip(m.body)); }
      else if (x.news) { node.classList.add('gr-post', 't1'); node.replaceChildren(h('button', { 'data-a': 'gr-news', 'data-id': x.news }, icon('megaphone'), h('span', m.body))); } return;
    }
    const r = m.kind !== 'bot' && roleOf(C, m.sender), b = r && node.querySelector('.lk-who > b'); if (b) { b.classList.add('gr-name', 't' + r.tone); b.after(roleTag(r)); }
  });

  // ---------- 長按 ----------
  X.menu(({ C, m, items, valid, resolveTarget }) => {
    if (!isGroup(C) || m.kind === 'system' || !m.sender) return; const i = C.info, may = (r) => i.rights?.includes(r), who = C.mem[m.sender], add = (label, glyph, o) => items.push({ label, icon: glyph, valid, resolveTarget, ...o });
    if (may('pin') && !i.me.owner) add(C.scope?.pin === m.id ? '取消置頂' : '置頂', C.scope?.pin === m.id ? 'pin-off' : 'pin', { run: () => X.manage(m.id, 'pin').then(() => X.scope(C)).catch(X.fail) });
    if (may('notice') && ['text', 'bot'].includes(m.kind) && m.body) add('設為公告', 'megaphone', { run: () => import('../social/group/news.mjs').then((n) => X.over.open((s) => n.editNotice(s, root(i), null, m.body))).catch(X.fail) });
    if (!who || who.me || !(who.rank > i.rank)) return; const nick = X.memName(who.id), quiet = who.hush && Date.parse(who.hush) > now();
    const hush = (n) => () => rpc('hush', { p_room: C.id, p_user: who.id, p_minutes: n }).then(() => { X.toast(n ? nick + ' ' + mins(n) + '不能說話' : nick + ' 可以說話了'); return X.refreshInfo(); }).catch(X.fail);
    const kick = (ban) => () => rpc('kick', { p_room: C.id, p_user: who.id, p_ban: ban }).then(() => { X.toast(nick + ' 離開了'); return X.refreshInfo(); }).catch(X.fail);
    if (may('mute')) add(quiet ? '解除禁言' : '禁言', quiet ? 'mic' : 'mic-off', quiet ? { run: hush(0) } : { children: [10, 60, 1440, 10080].map((n) => ({ label: mins(n), icon: 'timer', valid, resolveTarget, run: hush(n) })) });
    if (may('kick')) add('移出', 'user-x', { danger: true, children: [{ label: '移出群聊', icon: 'user-x', valid, resolveTarget, danger: true, confirm: '把「' + nick + '」移出這個群？帶來的角色會一起離開。', confirmLabel: '移出', run: kick(false) }, may('ban') && { label: '移出，不能再加入', icon: 'ban', valid, resolveTarget, danger: true, confirm: '把「' + nick + '」移出，而且不能再加入？', confirmLabel: '移出', run: kick(true) }].filter(Boolean) });
  });

  // ---------- 聊天資訊 ----------
  X.info((i) => { if (i.kind !== 'group') return null; const n = row({ icon: 'settings', title: '群組管理', sub: '頻道、公告、身分組、加入方式', badge: i.asks, onclick: () => {} }); n.dataset.a = 'gr-open'; return { at: 'main', node: section('群組', list(n)) }; });
  // 邀請：有開審核的群不是馬上進來，要說清楚
  X.act('invite', async () => { const C = X.S.chat; try { const l = X.S.friends || (X.S.friends = await X.L.friends()); if (X.S.chat !== C) return; X.pickSheet('邀請好友進群', l.filter((f) => !C.mem[f.id]), { ok: '邀請', empty: '好友都已經在群裡了。' }, (ids) => X.L.invite(C.id, ids).then((r) => { X.closeSheet(); X.toast(r?.waiting ? (r.added ? r.added + ' 個人進來了，' : '') + r.waiting + ' 個人等審核' : '邀請好了'); return X.refreshInfo(); })); } catch (e) { X.fail(e); } });
}
