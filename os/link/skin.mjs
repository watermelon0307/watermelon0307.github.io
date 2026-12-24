// 聊天室的裝扮：每個人的氣泡與頭像框、這個聊天室的背景、進場特效、個人表情包與四種卡片（一起用背景、表情、表情包、主題）。
// 資料在 os/profile/wear.mjs；畫氣泡在 bubble.mjs。伺服器還沒更新時整個不動作，聊天室照舊（舊的背景與氣泡設定仍有效）。
//   X.ext.skin = { rows(C) }      聊天資訊裡的幾列（os/link.js 的 looks）
import { h, css, icon, name } from '../social/kit.mjs';
import { askLooks, dress, frames, myWay, onLook } from '../profile/wear.mjs';
import { backdrop, backName, toneOf } from '../profile/backdrops.mjs';
import { dressBubble, popIn, ready } from '../profile/bubble.mjs';
import { play } from '../profile/enter.mjs';
import { art, box, prepare } from '../profile/sticker-box.mjs';
import { cache, pid, rpc } from '../social/net.mjs';
import { mediaURL, pick, putMedia } from '../social/media.mjs';
await css(import.meta.url, './skin.css');

export default function (X) {
  const { S, L, ext } = X, rooms = cache('roomlook', 400000); let off = false, drawn = false;
  // 特效上次什麼時候播：從聊天列表點進來，這一頁每次都是重新開的，記在變數裡等於沒記（每進一次就播一次），所以放這個分頁的 sessionStorage
  const PLAYED = 'warmth.local.enterfx', plays = () => { try { return JSON.parse(sessionStorage.getItem(PLAYED)) || {}; } catch { return {}; } };
  const played = { get: (id) => plays()[id] || 0, set(id, at) { const all = plays(); for (const k of Object.keys(all)) if (at - all[k] > 300000) delete all[k]; all[id] = at; try { sessionStorage.setItem(PLAYED, JSON.stringify(all)); } catch { /* 存不進去就照舊每次播 */ } } };
  const night = () => document.documentElement.classList.contains('wk-night');
  const remember = (id, v) => { const all = rooms.get() || {}; delete all[id]; all[id] = v; const k = Object.keys(all); for (const x of k.slice(0, Math.max(0, k.length - 40))) delete all[x]; rooms.set(all); };
  /** 私聊最上面那顆頭像也戴著對方的框（有幾款聊天主題在訊息旁邊不放頭像，只有這裡看得到） */
  const paintTop = (C) => { const el = C?.info?.kind === 'direct' && C.info.peer?.id && X.main.querySelector('.cr-top .gk-gav .lk-av, .lk-top > .lk-tt .lk-av'); if (el && !el.querySelector(':scope > i.wr')) dress(el, { id: C.info.peer.id }, el.offsetWidth || 40); };
  const people = (C) => [...new Set([pid(), C.info?.peer?.id, ...C.msgs.slice(-80).map((m) => m.sender), ...(C.info?.members || []).map((m) => m.id)])].filter(Boolean).slice(0, 200);

  // ---------- 背景 ----------
  const isDark = (C) => { const bg = C.look?.room?.bg; return bg ? toneOf(bg) === 'dark' : night(); };
  /** 氣泡底下是什麼：純色看深淺；有圖案的背景、照片底的聊天主題一律當照片，描邊和玻璃的氣泡會補一層底，字才讀得到 */
  const chatTone = (C) => { const bg = C.look?.room?.bg; return (bg ? bg.k !== 'color' : document.documentElement.dataset.chatKit === 'scene') ? 'photo' : isDark(C) ? 'dark' : 'light'; };
  function paintBg(C) {
    if (!C?.dom || !C.look) return; const bg = C.look.room?.bg; if (!bg && old(C)) return;   // 舊背景還沒搬過去之前先留著
    X.clear(C.dom.bg); X.main.classList.toggle('hasbg', !!bg);
    // 鋪滿整個聊天室（標題列、輸入列後面也是）。inline 的 filter／opacity 是私聊背景那一層的記號，各款聊天主題看到它就會給小字加底（os/chat-styles/*）
    let full = X.main.querySelector(':scope > .sw-bg'); if (!bg) full?.remove(); else { if (!full) { full = document.createElement('div'); full.className = 'sw-bg'; full.style.cssText = 'filter: none; opacity: 1'; full.setAttribute('aria-hidden', 'true'); X.main.prepend(full); } full.replaceChildren(backdrop(bg)); }
  }
  const bgKey = () => 'warmth.link.bg.' + X.uid(), old = (C) => L.okImg((X.ls(bgKey()) || {})[C.id]);
  /** 以前存在這台裝置的背景：搬到帳號裡，換手機也在 */
  async function bring(C) {
    const u = old(C); if (!u || C.look?.room?.own || C.moving) return; C.moving = true;
    try { const p = await (await fetch(u)).blob(), { photoTone } = await import('../profile/backdrops.mjs'), bg = { k: 'img', id: await putMedia(p, { name: '聊天背景' }), dim: 20, tone: await photoTone(u) }; await rpc('wear_room', { p_room: C.id, p_what: 'bg', p_bg: bg }); const st = X.ls(bgKey()) || {}; delete st[C.id]; X.ls(bgKey(), Object.keys(st).length ? st : null); if (S.chat === C) refresh(C); } catch { C.moving = false; }
  }

  X.head((C) => { if (!off) paintTop(C); return null; });   // 標題列常常整個重畫（正在輸入、上線），每次都要再戴一次

  // ---------- 氣泡 ----------
  // 以前只存在這台裝置、只有自己看得到的氣泡顏色：還沒換上新的之前照用；換上新的就以新的為準
  const bubKey = (C) => 'warmth.link.bubbles.' + X.uid() + '.' + C.id, oldBub = (C) => !!X.ls(bubKey(C))?.mine && !C.look?.people?.[pid()]?.bub;
  /** 這則訊息該穿哪個氣泡：[設定, 用哪一邊的顏色]。我＝我的；對方＝TA 的，我選了「不看別人的裝扮」或 TA 沒有就用我的「對方」 */
  const bubbleOf = (m, C) => {
    if (!C.look || m.kind === 'bot' || m.kind === 'system') return null; const P = C.look.people || {}, mine = P[pid()]?.bub, me = m.pending || X.isMine(m);
    if (me) return mine ? [mine, 'mi'] : null; const his = myWay().own ? null : P[m.sender]?.bub; return his ? [his, 'mi'] : mine?.th ? [mine, 'th'] : null;
  };
  X.salt((m, C) => { const b = bubbleOf(m, C); return (b ? JSON.stringify(b) + chatTone(C) + (drawn ? 1 : 0) : '') + (C.look?.people?.[m.sender]?.frame ? 'f' : ''); });
  X.look((node, m, C) => {
    const b = bubbleOf(m, C), bub = node.querySelector('.lk-col > .lk-bub'), av = node.querySelector(':scope > .lk-av, :scope > .lk-avb > .lk-av, :scope > .cr-av > .lk-av');   // .cr-av：跟著聊天主題時多包的一層
    if (b && drawn && bub && !bub.matches('.lk-invite')) { bub.classList.remove('xp-bub'); dressBubble({ row: node, col: bub.parentNode, bub }, b[0], { me: m.pending || X.isMine(m), tone: chatTone(C), side: b[1] }); }   // 穿了自己的氣泡就不套聊天主題的泡泡
    if (av && m.kind !== 'bot') dress(av, { id: m.pending ? pid() : m.sender }, 36);
  });
  X.on('added', (list) => { const C = S.chat; if (!C?.look || !drawn) return; setTimeout(() => { if (S.chat !== C) return; for (const m of list.slice(-6)) { const b = bubbleOf(m, C), el = b?.[0].pop && b[1] === 'mi' && C.dom?.list.querySelector('.lk-msg[data-id="' + m.id + '"] .lk-bub'); if (el) popIn(el, b[0].pop); } }, 0); });

  // ---------- 打開聊天室 ----------
  async function take(C, look) {
    C.look = look; const any = Object.values(look.people || {}).some((p) => p.bub); if (any && !drawn) { try { await ready(); drawn = true; } catch { /* 造型載不到：照原本的樣子 */ } if (S.chat !== C) return; }
    if (Object.values(look.people || {}).some((p) => p.frame)) frames().catch(() => {});
    if (look.people?.[pid()]?.bub) { X.main.classList.remove('custom-bubbles'); X.ls(bubKey(C), null); } paintBg(C); X.repaint();
  }
  async function refresh(C, first) {
    if (off || !C?.id) return; let v; try { v = await askLooks(people(C), C.id); } catch (e) { if (e?.code === 'MISSING') off = true; return; } if (S.chat !== C) return;
    const same = JSON.stringify(v) === JSON.stringify(C.look); remember(C.id, v); if (!same) await take(C, v); if (S.chat !== C) return; if (first) { enter(C); bring(C); }
  }
  function enter(C) {   // 私聊：對方的；對方沒設就播自己的。群組不播，同一間五分鐘內不重播
    if (myWay().quiet || C.info?.kind !== 'direct' || X.over.stage || Date.now() - (played.get(C.id) || 0) < 300000) return;
    const P = C.look?.people || {}, k = P[C.info.peer?.id]?.enter || P[pid()]?.enter; if (!k || !C.dom) return; played.set(C.id, Date.now()); play(X.main, k, { dark: isDark(C) || document.documentElement.dataset.chatStyle === 'street' });
  }
  X.on('open', (C) => { if (!C || off) return; const kept = (rooms.get() || {})[C.id]; if (kept && !C.look) take(C, kept); refresh(C, true); });
  X.on('composer', (C) => { if (C?.look) paintBg(C); });
  onLook((ids) => { const C = S.chat; if (!C || off) return; if (ids === null) { C.nodes = {}; refresh(C).then(() => X.repaint()); } });
  let was = night(); new MutationObserver(() => { if (was === night()) return; was = night(); if (S.chat?.look) X.repaint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // ---------- 聊天資訊的幾列 ----------
  /** 先載入要開的那一頁再疊上去，不會看到一片空白 */
  const over = async (load, fn) => { try { const k = await load(); X.setPanel(''); X.over.open((stage) => { fn(stage, k); }, { onClose: () => { const C = S.chat; if (C) refresh(C); } }); } catch (e) { X.fail(e); } };
  const Outfit = () => import('../profile/outfit.mjs'), Packs = () => import('../profile/packs.mjs'), Shop = () => import('../profile/workshop.mjs');
  const outfitTab = (tab) => over(Outfit, (stage, k) => k.openOutfit(stage, { tab }));
  ext.skin = { rows: (C) => (off ? null : [['我的裝扮', C.look?.people?.[pid()] && Object.keys(C.look.people[pid()]).length ? '穿著中' : '', 'wear-open'], ['聊天背景', C.look?.room?.own ? backName(C.look.room.bg) : C.look?.room?.bg ? '跟著裝扮' : old(C) ? '已設定' : '', 'bg-set'], ...(oldBub(C) ? [['恢復預設氣泡', '', 'bub-old']] : [])]) };
  X.act('bub-old', () => { const C = S.chat; if (!C) return; X.ls(bubKey(C), null); X.main.classList.remove('custom-bubbles'); X.toast('恢復了'); X.repaint(); });
  X.info((i, C) => { if (!off && i.kind === 'direct' && i.peer?.id) setTimeout(() => dress(X.main.querySelector('.lk-who-card.big > .lk-av'), { id: i.peer.id }, 60), 0); return null; });
  X.act('wear-open', () => outfitTab()); const oldBubble = X.act('bubble', () => (off ? oldBubble() : outfitTab('bub')));
  const oldSet = X.act('bg-set', (b) => { const C = S.chat; if (off || !C) return oldSet(b); over(() => import('./skin-bg.mjs'), (stage, k) => k.openRoomBg(stage, C, X, () => refresh(C))); });

  // ---------- 卡片 ----------
  const mineCard = (m) => m.pending || X.isMine(m);
  X.card('card:sticker', (m) => { const c = m.meta.card || {}, s = c.m ? c : { ...(find(c.id) || {}), name: c.name }, k = Math.min(1, 132 / Math.max(+s.w || 132, +s.h || 132)); return h('div.lk-stk.sw-st', { 'data-menu': '1', tabindex: '0', role: 'img', 'aria-label': '表情' + (s.name ? '：' + s.name : ''), style: { '--w': Math.max(44, Math.round((+s.w || 132) * k)) + 'px', '--h': Math.max(44, Math.round((+s.h || 132) * k)) + 'px' } }, art(s, { size: 1 })); });
  const find = (id) => { const d = box.get(); return d && [...d.mine, ...d.kept].flatMap((p) => p.items).find((s) => s.id === id); };
  const shell = (m, act, kids, o = {}) => h('button.sw-card', { 'data-a': act, 'data-menu': '1', 'data-id': m.id || '', class: o.cls, 'aria-label': o.label }, kids);
  X.card('card:stickers', (m) => { const c = m.meta.card || {}; return shell(m, 'stk-pack', [h('span.pk', (c.peek || []).map((id) => art({ m: id }))), h('span.tx', h('b', name(c.name || '表情包')), h('small', [(c.n || 0) + ' 張', c.by].filter(Boolean).join('・')))], { label: '表情包：' + (c.name || '') }); });
  X.act('stk-pack', (b) => { const m = X.findMsg(S.chat, Number(b.dataset.id)), c = m?.meta.card; if (c) over(Packs, (stage, k) => k.openPack(stage, { id: c.id })); });
  X.card('card:theme', (m) => { const c = m.meta.card || {}, slot = h('span.th'); Promise.all([import('../profile/outfit-sets.mjs'), ready(), frames()]).then(([k]) => { slot.append(k.preview(c.data || {})); }, () => {}); return shell(m, 'theme-open', [slot, h('span.tx', h('b', name(c.name || '主題')), h('small', ['主題', c.by].filter(Boolean).join('・')))], { cls: 'tm', label: '主題：' + (c.name || '') }); });
  X.act('theme-open', (b) => { const c = X.findMsg(S.chat, Number(b.dataset.id))?.meta.card; if (c) over(Shop, (stage, k) => k.openTheme(stage, { id: c.id })); });
  const asks = new Map();   // 背景邀請的回覆：編號 → { mine, said, yes, no }
  X.card('card:backdrop', (m, C) => {
    const c = m.meta.card || {}, st = asks.get(c.id); if (!st && c.id && !m.pending) { asks.set(c.id, { wait: 1 }); rpc('backdrop', { p_id: c.id }).then((r) => { asks.set(c.id, r); X.touch(m); }, (e) => { asks.set(c.id, { gone: e?.code !== 'NET' }); if (e?.code === 'NET') setTimeout(() => asks.delete(c.id), 8000); X.touch(m); }); }
    const mine = mineCard(m), group = C.info?.kind === 'group', yes = st?.yes || 0, no = st?.no || 0;
    return h('div.sw-card.bg', { 'data-menu': '1' }, h('span.th', c.bg && backdrop(c.bg)), h('span.tx', h('b', mine ? '邀請一起用這張背景' : '一起用這張背景？'), st && !st.wait && (st.gone ? h('small', '這個邀請已經收回') : mine || st.said ? h('small', st.said === 'yes' ? '你們都用這張了' : st.said === 'no' ? '這次先不用' : group ? yes + ' 人換上了' : yes ? '對方換上了' : no ? '對方這次先不用' : '等對方回覆') : h('span.go', h('button', { 'data-a': 'bg-no', 'data-id': m.id }, '先不用'), h('button.y', { 'data-a': 'bg-yes', 'data-id': m.id }, '換上')))));
  });
  X.salt((m) => (m.meta?.card?.t === 'backdrop' ? JSON.stringify(asks.get(m.meta.card.id) || 0) : ''));
  const answer = (yes) => (b) => { const C = S.chat, m = X.findMsg(C, Number(b.dataset.id)), id = m?.meta.card?.id; if (!id) return; X.run(b, rpc('backdrop', { p_id: id, p_yes: yes })).then((r) => { asks.set(id, r); X.touch(m); if (yes) { X.toast('換上了'); refresh(C); } }, (e) => { if (!e?.quiet) X.fail(e); }); };
  X.act('bg-yes', answer(true)); X.act('bg-no', answer(false));
  L.listen?.((t, net) => { if (t !== 'look' || net) return; const C = S.chat; if (!C) return; for (const m of C.msgs.slice(-60)) if (m.meta?.card?.t === 'backdrop') { asks.delete(m.meta.card.id); X.touch(m); } });

  // ---------- 表情面板 ----------
  let pack = '';
  X.on('panel', (C, p) => {
    if (p !== 'stk' || off) return; const el = C.dom.panel, seg = el.querySelector('.lk-stkseg'); if (!seg) return; const on = C.stkTab === 'mine';
    seg.append(X.el('button', { role: 'tab', 'data-a': 'stktab', 'data-t': 'mine', 'aria-selected': String(on), text: '我的' })); if (!on) return;
    seg.children[1]?.setAttribute('aria-selected', 'false'); while (seg.nextSibling) seg.nextSibling.remove(); const host = h('div.sw-pn'); el.append(host); fill(host); box.pull().then(() => { if (host.isConnected) fill(host); }, (e) => { if (host.isConnected && !box.get()) host.replaceChildren(h('p.lk-loading', e.message || '連不上')); });
  });
  box.on(() => { const host = S.chat?.dom?.panel.querySelector('.sw-pn'); if (host) fill(host); });
  function fill(host) {
    const d = box.get(); if (!d) return host.replaceChildren(h('p.lk-loading', '讀取中…')); const packs = [...d.mine, ...d.kept].filter((p) => p.items.length), p = packs.find((x) => x.id === pack) || packs[0];
    if (!packs.length) return host.replaceChildren(h('div.sw-no', h('p', '還沒有自己的表情'), h('button.wk-btn', { onclick: () => up() }, '上傳圖片')));
    host.replaceChildren(h('div.lk-stks', p.items.map((s) => h('button', { key: s.id, 'aria-label': '傳表情：' + (s.name || ''), onclick: () => X.queue('card', '[表情] ' + s.name, { card: { t: 'sticker', id: s.id, m: s.m, name: s.name, w: s.w, h: s.h } }) }, art(s)))),
      h('div.sw-tabs', { role: 'tablist', 'aria-label': '表情包' }, h('button.i', { 'aria-label': '管理表情包', onclick: () => outfitTab('stk') }, icon('plus', 20)), packs.map((x) => h('button', { key: x.id, role: 'tab', 'aria-selected': x === p, 'aria-label': x.name, onclick: () => { pack = x.id; fill(host); } }, art(x.items[0])))));
  }
  const put = (files) => over(Packs, (stage, k) => k.addStickers(stage, null, files).then((r) => { if (r && S.chat) { S.chat.stkTab = 'mine'; S.chat.panel = ''; X.setPanel('stk'); } }, X.fail));
  const up = async () => { const f = await pick({ accept: 'image/*', multi: true }); if (f.length) put(f); };

  // AI 聊天的表情庫傳過來的：以前縮成 JPEG，透明的地方變白、動圖不動。現在放成自己的媒體，原樣傳
  const sent = new Map(), oldLib = X.act('stk-lib', async (b) => {
    const src = b.querySelector('img')?.getAttribute('src'), C = S.chat; if (off || !src || b.getAttribute('aria-disabled') === 'true') return oldLib(b); const nm = (b.getAttribute('aria-label') || '').replace(/^傳表情：/, '');
    b.setAttribute('aria-disabled', 'true'); try { let r = sent.get(src); if (!r) { const o = await L.imageOf(src), p = await prepare(await (await fetch(o.url)).blob()); r = { m: await putMedia(p.blob, { w: p.w, h: p.h, name: nm || '表情' }), w: p.w, h: p.h }; sent.set(src, r); URL.revokeObjectURL(p.url); if (o.revoke) URL.revokeObjectURL(o.url); } if (S.chat === C) X.queue('card', '[表情] ' + nm, { card: { t: 'sticker', ...r, name: nm } }); } catch (e) { if (S.chat === C) { b.removeAttribute('aria-disabled'); oldLib(b); } } finally { b.removeAttribute('aria-disabled'); }
  });
  // 長按圖片、表情 → 存成表情
  X.menu(({ m, push }) => { const c = m.meta?.card, src = m.kind === 'image' || m.kind === 'sticker' ? L.okImg(m.meta?.img) && { img: m.meta.img } : m.kind === 'card' && c?.t === 'sticker' && c.m ? { m: c.m } : null; if (!src || off || m.pending) return;
    push('存成表情', async () => put([await (await fetch(src.m ? await mediaURL(src.m) : src.img)).blob()]), { id: 'stk-keep', icon: 'smile-plus' });
    if (c?.pack && !X.isMine(m)) push('看這包表情', () => over(Packs, (stage, k) => k.openPack(stage, { id: c.pack })), { id: 'stk-pack', icon: 'folder' }); });
}
