// 聊天外觀：把我的氣泡、背景、主色穿到聊天室；對方挑的氣泡、大家的頭像框、進場也在這裡。挑的畫面是 os/profile/outfit.mjs。
//   先後：這裡自己換的 → 兩個人說好的 → 我平常的（os/profile/look/room.mjs）。別人說的話用他自己挑的氣泡，我可以關掉；群組裡只留很淡的一點顏色。
//   伺服器還沒更新（hello 沒有給 uid）就完全不插手：背景和氣泡照 link.js 原本只存在這台裝置的那一套。
import { h, css, icon, name } from '../social/kit.mjs';
import { hidden, prefs, rpc } from '../social/net.mjs';
import { putMedia, shrink } from '../social/media.mjs';
import * as my from '../profile/look/mine.mjs';
import * as rooms from '../profile/look/room.mjs';
import * as pack from '../profile/look/packs.mjs';
import { follow, frameOn, of, on as onLooks, want } from '../profile/looks.mjs';
import { calmed, dress, tint } from '../profile/look/bubbles.mjs';
import { backdrop, thumb } from '../profile/look/papers.mjs';
import { calm, play } from '../profile/look/enters.mjs';

const HOLD = 2700, ONCE = 600000;   // 進場放多久、同一個人多久放一次
export default async function (X) {
  await css(import.meta.url, './skin.css');
  const { S } = X, up = () => S.me?.uid !== undefined, told = new WeakMap(); let now = null;   // told：畫面上的那一則 → 訊息

  // ---------- 現在該長什麼樣 ----------
  /** now 跟著一個聊天室走。trial：正在試對方提議的那一張；since：打開的時候伺服器上是幾點，在那之前進來的人不用播 */
  const state = (C) => { if (now?.C !== C) now = { C, bgd: null, door: null, trial: false, line: [], seen: new Map(), since: 0 }; if (!now.look) now.look = make(C); return now; };
  function make(C) {
    now.group = C.info?.kind === 'group'; const base = { ...saved(C.id), ...rooms.looks(C.id, now.group ? null : C.info?.peer?.id) }, ask = now.trial && rooms.room(C.id).ask;
    return ask ? { ...base, ...rooms.pick(ask.look), ...(ask.look.bubble ? { them: ask.look.bubble } : {}) } : base;
  }
  /** 沒挑氣泡的跟著聊天主題（xp-bub）；挑了就把主題那一層拿下來，換回去時再穿上 */
  function plain(node, bub, own, mine) {
    const LK = window.YWRoomLook; if (!LK || own !== bub.classList.contains('xp-bub')) return; bub.classList.toggle('xp-bub', !own); const w = bub.style.getPropertyValue('--w');
    if (own) { bub.removeAttribute('style'); if (w) bub.style.setProperty('--w', w); } else if (node.classList.contains('cr-row')) LK.dress(node, { mine, first: node.classList.contains('g-first'), last: node.classList.contains('g-last') });
  }
  /** 一則訊息：文字和語音的氣泡，加上別人頭像上的框。同一則重做、換外觀都走這裡 */
  function wear(node, m, C) {
    if (m.kind === 'system') return; told.set(node, m); if (!up() || m.kind === 'bot') return;
    const { look, group } = state(C), mine = m.pending || X.isMine(m), bub = node.querySelector(':scope > .lk-col > .lk-bub:not(.dim, .lk-invite)');
    const cfg = mine ? look.bubble : group ? my.taste().others && calmed(of(m.sender)?.bubble) : look.them; if (bub) plain(node, bub, !!cfg, mine);
    if (bub) dress(bub, cfg, { mine, seal: [...String(mine ? S.me.nickname : X.memName(m.sender))].at(-1) });
    if (!mine) frameOn(node.querySelector('.lk-av'), m.sender, 36);
  }
  X.look(wear);
  function paint() {
    const C = S.chat; if (!up() || !C?.dom?.list.isConnected) return; const s = state(C); s.look = make(C);
    for (const { node } of Object.values(C.nodes)) if (told.has(node)) wear(node, told.get(node), C);
    if (!C.dom.bg.contains(s.bgd)) C.dom.bg.replaceChildren(s.bgd ||= backdrop(null)); s.bgd.wear(s.look.bg || null); X.main.classList.remove('custom-bubbles', 'hasbg'); X.main.classList.toggle('sk-on', !!s.look.bg); tint(X.main, s.look.acc);
  }
  // 背景要一路鋪到頂列後面：頂列多高，背景就往上多長
  const tall = new ResizeObserver(([e]) => e && X.main.style.setProperty('--sk-h', Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? e.target.offsetHeight) + 'px'));
  X.on('composer', (C) => { tall.disconnect(); tall.observe(C.dom.head); paint(); });

  // ---------- 跟伺服器 ----------
  const people = (C) => (C?.info?.kind === 'group' ? (C.info.members || []).filter((m) => !m.me).slice(0, 60).map((m) => m.id) : [C?.info?.peer?.id].filter(Boolean));
  follow(() => (up() ? people(S.chat) : []));
  X.on('info', (C) => { if (!up()) return; state(C).look = null; want(people(C)); });
  X.on('open', (C) => { if (!up()) return; paint(); my.load().catch(() => {}).then(() => S.chat === C && hello(C)); rooms.load(C.id).then(() => { if (S.chat !== C) return; state(C).since = rooms.asked(C.id); return move(C); }, () => {}); });
  X.on('close', () => { tall.disconnect(); clearTimeout(timer); timer = 0; now = null; });
  my.on(paint); prefs.on('skin', paint); rooms.on((id) => { if (S.chat?.id !== id) return; if (now && !rooms.room(id).ask) now.trial = false; paint(); X.paintHead(); }); onLooks((ids) => { const C = S.chat; if (C && people(C).some((id) => ids.includes(id))) paint(); });
  let timer = 0, last = 0;
  /** 有人換了外觀、提議、或剛進來：開著、看得到的時候才問，兩秒最多一次 */
  const news = () => { if (timer) return; timer = setTimeout(async () => { timer = 0; const C = S.chat; if (!C?.opened || !up() || hidden() || !C.dom?.list.isConnected) return; last = Date.now(); await Promise.all([rooms.load(C.id), greet(C)]).catch(() => {}); }, Math.max(120, 2000 - (Date.now() - last))); };
  X.L.listen((topic, net) => { if (topic === 'home' && !net) news(); });
  for (const e of ['visibilitychange', 'wos:uncovered', 'wos:shown']) document.addEventListener(e, () => { if (S.chat?.opened && !hidden()) news(); });

  // ---------- 進場 ----------
  const hello = (C) => { if (my.mine().look.enter && !hidden()) rpc('enter', { p_room: C.id }).catch(() => {}); };   // 隱身、太多人、十分鐘內打過招呼，伺服器都不會送
  async function greet(C) {
    if (calm() || !my.taste().enters) return; const { people: list } = await rpc('enters', { p_room: C.id }); if (S.chat !== C) return; const s = state(C);
    for (const p of list) { const at = Date.parse(p.at); if (at < s.since || Date.now() - (s.seen.get(p.id) || 0) < ONCE) continue; s.seen.set(p.id, Date.now()); if (s.line.length < 3) s.line.push(p); } next(C);
  }
  function next(C) {
    const s = now; if (!s || s.C !== C || s.on || !s.line.length || !C.dom?.list.isConnected) return; const p = s.line.shift(); s.on = true;
    if (!s.door?.isConnected) C.dom.list.parentNode.append(s.door = h('div.sk-door')); play(s.door, p.enter, X.memName(p.id) || p.nickname, HOLD); setTimeout(() => { s.on = false; next(C); }, HOLD);
  }

  // ---------- 對方提議用同一張 ----------
  X.head((C) => {
    if (!up()) return null; const { ask } = rooms.room(C.id); if (!ask || ask.mine) return null; const s = state(C), bg = ask.look.bg, say = (action) => (e) => X.run(e.currentTarget, rooms.pair(C.id, action)).then(() => { s.trial = false; paint(); X.paintHead(); }, (x) => x?.quiet || X.fail(x));   // 說好了：聊天裡會多一句，不用再跳提示
    return h('div.sk-ask', { role: 'group', 'aria-label': X.chatTitle() + ' 想跟你用同一張背景' }, h('i.p', bg && bg.k !== 'photo' ? thumb({ k: bg.k, c: bg.c }, 34, 44) : bg ? h('i.ph', { ref: (el) => { if (!el.firstChild) el.append(backdrop(bg)); } }) : icon('palette')),
      h('p', s.trial ? '先看看，還沒換' : [name(X.chatTitle()), h('span', '想跟你用同一張')]),
      s.trial ? [h('button', { onclick: say('no') }, '先不要'), h('button.main', { onclick: say('yes') }, '一起用')] : h('button.main', { onclick: () => { s.trial = true; paint(); X.paintHead(); } }, '看看'));
  });

  // ---------- 入口 ----------
  const open = (tab) => { const C = S.chat; if (!C?.info) return; X.page('outfit', { room: C.id, name: X.chatTitle(), group: C.info.kind === 'group', peer: C.info.peer, tab }); };
  for (const [key, tab] of [['bubble', 'bubble'], ['bg-set', 'bg']]) { const was = X.act(key, (b) => (up() ? open(tab) : was?.(b))); }
  X.act('skin', () => open('bg'));
  /** 聊天資訊那一列右邊的字 */
  X.skinNote = (C) => { const r = rooms.room(C.id); return r.shared ? '兩個人同一張' : Object.keys(r.mine).length ? '只有這裡不一樣' : ''; };

  // ---------- 以前只存在這台裝置的背景和氣泡：搬上去一次 ----------
  const BG = () => 'warmth.link.bg.' + X.uid(), BUB = (id) => 'warmth.link.bubbles.' + X.uid() + '.' + id, colour = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : null);
  function saved(id) {
    const src = X.L.okImg((X.ls(BG()) || {})[id]), b = X.ls(BUB(id)), r = Number(b?.radius), one = (c) => colour(c) && { k: 'plain', c: colour(c), l: null, r: Math.min(24, Math.max(0, Number.isFinite(r) ? Math.round(r) : 18)), t: 'none' };
    return { ...(src ? { bg: { k: 'photo', src, blur: 0, dim: 66 } } : {}), ...(one(b?.mine) ? { bubble: one(b.mine) } : {}), ...(one(b?.theirs) ? { them: one(b.theirs) } : {}) };
  }
  async function move(C) {
    const was = saved(C.id), have = rooms.room(C.id).mine, patch = {}; if (!Object.keys(was).length) return;
    try {
      for (const k of ['bubble', 'them']) if (was[k] && !have[k]) patch[k] = was[k];
      if (was.bg && !have.bg) { const p = await shrink(was.bg.src, { side: 1600, bytes: 1500000 }), m = await putMedia(p.data, { name: '聊天背景', w: p.w, h: p.h }); patch.bg = { k: 'photo', m, blur: 0, dim: 66 }; }
      if (Object.keys(patch).length) await rooms.save(C.id, patch); const all = X.ls(BG()) || {}; delete all[C.id]; X.ls(BG(), Object.keys(all).length ? all : null); X.ls(BUB(C.id), null); paint();
    } catch { /* 沒搬成就先照舊的顯示，下次打開再搬 */ }
  }

  // ---------- 聊天列表 ----------
  // 列表是 link.js 整塊重畫的，沒有可以掛的地方：只看「換了哪一頁」和「列表重畫了」這兩層，好友的頭像補上框
  const list = () => { const home = X.main.querySelector('#lk-home'); if (!home || !up()) return; rows.observe(home, { childList: true }); for (const el of home.querySelectorAll('.lk-row.room')) { const peer = S.rooms?.find((r) => r.id === el.dataset.id)?.peer; if (peer?.id) frameOn(el.querySelector('.lk-av'), peer.id, 48); } };
  const rows = new MutationObserver(list); rows.observe(X.main, { childList: true }); list();

  // ---------- 我的表情包 ----------
  X.menu(({ m, items, valid, resolveTarget }) => { const img = m.kind === 'sticker' && up() && X.L.okImg(m.meta?.img); if (img) items.push({ label: '加到我的表情包', icon: 'sticker', valid, resolveTarget, run: () => pack.keep(img, m.meta.name || '').then(X.toast, X.fail) }); });
  X.on('panel', (C, p) => {
    if (p !== 'stk' || !up()) return; const box = C.dom.panel, seg = box.querySelector('.lk-stkseg'), mine = C.stkTab === 'my'; if (!seg) return;
    seg.append(X.el('button', { role: 'tab', 'data-a': 'stktab', 'data-t': 'my', 'aria-selected': String(mine), text: '我的' })); if (!mine) return; box.querySelector('.lk-stks')?.remove();
    const all = pack.packs(), host = h('div.sk-stk'); box.append(host); if (!all) host.append(h('p.w', '正在打開…')); else shelf(C, host, all);
    if (!all || Date.now() - loaded > 60000) { loaded = Date.now(); pack.load().catch((e) => { if (host.isConnected && !pack.packs()) host.replaceChildren(h('p.w', e.message)); }); }
  });
  let loaded = 0, at = ''; pack.on((all) => { const C = S.chat, host = C?.panel === 'stk' && C.stkTab === 'my' && C.dom?.panel.querySelector('.sk-stk'); if (host) shelf(C, host, all); });
  const show = (m, alt = '') => { const im = h('img', { alt, loading: 'lazy' }); pack.url(m).then((u) => { im.src = u; }, () => {}); return im; };
  function shelf(C, host, all) {
    const full = all.filter((p) => p.items.length), cur = full.find((p) => p.id === at) || full[0], more = () => X.page('outfit', { tab: 'stickers' });
    if (!cur) { host.replaceChildren(h('button.none', { onclick: more }, icon('scissors', 24), h('b', '把照片剪成表情'))); return; }
    const pick = (p) => h('button', { role: 'tab', 'aria-selected': String(p === cur), 'aria-label': p.name, title: p.name, onclick: () => { at = p.id; shelf(C, host, all); } }, show(p.items[0].m));
    host.replaceChildren(h('div.g', { role: 'group', 'aria-label': cur.name }, cur.items.map((s, i) => h('button', { 'aria-label': '傳表情：' + (s.name || '第 ' + (i + 1) + ' 張'), onclick: (e) => X.run(e.currentTarget, pack.dataOf(s.m)).then((img) => { if (S.chat === C) X.queue('sticker', '', { img, name: s.name || '' }); }, (x) => x?.quiet || X.fail(x)) }, show(s.m)))),
      h('div.t', { role: 'tablist', 'aria-label': '表情包' }, full.map(pick), h('button.add', { 'aria-label': '整理表情包', title: '整理表情包', onclick: more }, icon('plus'))));
  }
}
