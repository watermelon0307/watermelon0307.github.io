// 虛擬禮物：聊天裡的一包。收到的人點一下，在原地拆開，紙留在那裡；別人看得到包裹，拆開以後看得到裡面是什麼，字條只有兩個人看得到。
// 拆了沒、字條寫什麼不在訊息裡，跟伺服器要（gift_cards）。圖和拆開的動作在 ../profile/gift-art/，聊天室裡真的有禮物才載入。
import { h, name, time } from '../social/kit.mjs';

export default function (X) {
  let B = null, loading = null, timer = 0; const G = new Map(), asked = new Map();   // G：禮物編號 → 伺服器給的那一份；asked：什麼時候問過
  const cardOf = (m) => (m?.kind === 'card' && m.meta?.card?.t === 'gift' ? m.meta.card : null), byId = (id) => X.S.chat?.msgs.find((m) => String(m.id) === String(id));
  const ready = () => (loading ||= import('../profile/gift-art/box.mjs').then(async (m) => { await m.style(); B = m; m.onGift((g, message) => { if (g?.id && G.has(g.id)) learn([g]); if (message && X.S.chat?.id === g?.room) { X.onIncoming([message], false); X.paintList(); } }); X.repaint(); }, (e) => { loading = null; throw e; }));
  const learn = (gifts) => { let hit = false; for (const g of gifts) { G.set(g.id, g); hit = true; } if (hit) X.repaint(); };
  /** 問一批禮物現在怎麼樣了。同一輪畫面的合在一起問 */
  const ask = (ids, again) => { for (const id of ids) if (again || !asked.has(id)) { asked.set(id, 0); } if (!timer) timer = setTimeout(async () => {
    timer = 0; const now = [...asked].filter(([, t]) => !t).map(([id]) => id).slice(0, 100); if (!now.length) return; now.forEach((id) => asked.set(id, Date.now()));
    try { const r = await X.L.rpc('gift_cards', { p_ids: now }); learn(r.gifts); } catch { now.forEach((id) => asked.delete(id)); }   // 下一次畫到這一則會再問
    if ([...asked.values()].some((t) => !t)) ask([]);
  }, 30); };

  X.salt((m) => { const c = cardOf(m); if (!c) return ''; const g = G.get(c.id); return (B ? 'b' : '') + (c.open || '') + (g ? [g.open, g.thanked, g.note].join() : ''); });
  X.card('card:gift', (m) => {
    const c = cardOf(m); if (!c?.id) return null; const mine = X.isMine(m), got = c.to === X.S.me.id, g = G.get(c.id), open = g?.open || c.open, kind = g?.kind || c.kind, title = g?.name || c.name, act = m.pending ? 'noop' : 'gift-open';
    ready().catch(() => {}); if (m.id && !g) ask([c.id]);
    if (!B) return h('span.gf-hold', { 'aria-label': '禮物' });
    if (!open) return h('button.gf-chat.shut', { 'data-a': act, 'data-menu': '1', 'data-id': m.id, 'aria-label': got ? '給你的禮物，點一下拆開' : `給${c.to_name}的禮物，還沒拆` }, B.parcel(c.wrap, 212, { tag: got ? ['給你', '點一下拆開'] : ['給' + c.to_name, mine ? '還沒拆' : null] }));
    const say = got && g && !g.thanked && g.from && !g.from.gone;
    return h('div.gf-chat.open', { class: say && 'say' }, h('button.gf-paper', { style: B.inside(c.wrap), 'data-a': 'gift-see', 'data-menu': '1', 'data-id': m.id, 'aria-label': title + (g?.note ? '，' + g.note : '') }, B.thing(kind, 132), h('b.nm.in', title), g?.note && h('span.nt.in', { 'data-no-hans': '' }, g.note), !got && h('small.ft.in', mine ? time.at(open) + ' 拆開' : ['給', name(c.to_name)])),
      say && h('button.gf-say.in', { 'data-a': 'gift-say', 'data-id': m.id }, '說聲謝謝'));
  });

  // 對方拆開了：系統訊息進來就去問那一份
  X.on('added', (list) => { const ids = list.map((m) => m.meta?.gift).filter((id) => typeof id === 'string'); if (ids.length) ask(ids, true); });
  X.on('close', () => { asked.clear(); });

  const layer = async (fn) => { const C = X.S.chat, m = await import('../profile/gifts.mjs'); if (C && X.S.chat === C) X.over.open((stage) => fn(stage, m, C)); };
  X.act('gift-see', (b) => { const c = cardOf(byId(b.dataset.id)); if (c) return layer((stage, m) => m.openGift(stage, { id: c.id })); });
  X.act('gift-say', (b) => { const c = cardOf(byId(b.dataset.id)); if (c) return layer((stage, m) => m.openGift(stage, { id: c.id, thank: true })); });

  // 拆開：手指放開紙就開始動，伺服器同時在開；沒開成就把緞帶綁回去
  let busy = false;
  X.act('gift-open', async (b) => {
    const C = X.S.chat, m = byId(b.dataset.id), c = cardOf(m); if (!c || busy) return;
    if (c.to !== X.S.me.id) { if (X.isMine(m)) return layer((stage, q) => q.openGift(stage, { id: c.id })); X.toast('等' + c.to_name + '自己拆'); return; }
    busy = true; const box = b.querySelector('.gf-parcel'), w = box.offsetWidth, a = B.loosen(box);
    try {
      const [r] = await Promise.all([X.L.rpc('gift_open', { p_id: c.id }), a.done]); G.set(c.id, r.gift); asked.set(c.id, Date.now()); if (X.S.chat !== C) return;
      const list = C.dom.list, from = new Map([...list.querySelectorAll('.lk-msg')].map((n) => [n, n.getBoundingClientRect().top])), H = list.clientHeight; delete C.nodes['m' + m.id]; X.paintList();
      if (!B.still()) for (const [n, y] of from) if (n.isConnected) { const d = y - n.getBoundingClientRect().top; if (Math.abs(d) > 1 && y > -H && y < 2 * H) n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      await B.unfold(C.dom.list.querySelector(`.gf-paper[data-id="${m.id}"]`), c.wrap, w);
    } catch (e) { a.tie(); X.fail(e); } finally { busy = false; }
  });

  X.act('gift-new', () => {
    X.setPanel(''); return layer((stage, m, C) => m.openGifts(stage, {
      send: true, room: C.id, ...(C.info.kind === 'group' ? { members: C.info.members.filter((x) => !x.me).map((x) => ({ id: x.id, nickname: X.memName(x.id), avatar: x.avatar, friend: x.friend })) } : { user: C.info.peer.id, name: X.chatTitle() }),
      onsent: (r) => { if (X.S.chat !== C) return; if (!r.message) { X.toast('約好了，' + time.at(r.gift.due) + ' 送到'); return; } G.set(r.gift.id, r.gift); X.onIncoming([r.message], false); C.atBottom = true; X.paintList(true); }
    }));
  });
}
