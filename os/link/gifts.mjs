// 虛擬禮物：聊天裡的一包。收到的人點一下，在原地拆開，紙留在那裡；別人看得到包裹，拆開以後看得到裡面是什麼，字條只有兩個人看得到。
// 拆了沒、字條寫什麼不在訊息裡，跟伺服器要（gift_cards）。圖和拆開的動作在 ../profile/gift-art/，聊天室裡真的有禮物才載入。
import { h, name, time } from '../social/kit.mjs';

export default function (X) {
  let B = null, loading = null, timer = 0, busy = null; const G = new Map(), asked = new Map();   // G：禮物編號 → 伺服器給的那一份；asked：什麼時候問過；busy：正在拆的那一份 { id, sign, shut }
  const cardOf = (m) => (m?.kind === 'card' && m.meta?.card?.t === 'gift' ? m.meta.card : null), byId = (id) => X.S.chat?.msgs.find((m) => String(m.id) === String(id));
  const called = (c) => (X.S.chat?.mem?.[c.to] ? X.memName(c.to) : c.to_name);   // 收的人在這個聊天室裡怎麼稱呼；已經不在的用送出時的名字
  const ready = () => (loading ||= import('../profile/gift-art/box.mjs').then(async (m) => { await m.style(); B = m; m.onGift((g, message) => { if (g?.id && G.has(g.id)) learn([g]); if (message && X.S.chat?.id === g?.room) { X.onIncoming([message], false); X.paintList(); } }); redraw(); }, (e) => { loading = null; throw e; }));
  /** 這一張現在的樣子：不一樣了才重做這一則。包著的時候問到什麼都長一樣 */
  const sign = (c) => { const g = G.get(c.id), open = g?.open || c.open; return (B ? 'b' : '') + (open ? [open, !!g, g?.thanked, g?.note].join() : ''); };
  /** 重畫變了的那幾則。紙打開比包著高，正在看的那一則不跟著跳 */
  const redraw = () => {
    const C = X.S.chat, list = C?.dom?.list; if (!list?.isConnected) return; const top = list.getBoundingClientRect().top, eye = !C.atBottom && [...list.children].find((n) => n.getBoundingClientRect().bottom > top), y = eye && eye.getBoundingClientRect().top;
    X.paintList(); if (eye?.isConnected) list.scrollTop += eye.getBoundingClientRect().top - y;
  };
  /** 拆開、道謝都不會變回去：比較早問、比較晚到的那一份不算數 */
  const learn = (gifts) => { for (const g of gifts) { const old = G.get(g.id); if (!(old?.open && !g.open) && !(old?.thanked && !g.thanked)) G.set(g.id, g); } if (gifts.length) redraw(); };
  /** 問一批禮物現在怎麼樣了。同一輪畫面的合在一起問 */
  const ask = (ids, again) => { for (const id of ids) if (again || !asked.has(id)) { asked.set(id, 0); } if (!timer) timer = setTimeout(async () => {
    timer = 0; const now = [...asked].filter(([, t]) => !t).map(([id]) => id).slice(0, 100); if (!now.length) return; now.forEach((id) => asked.set(id, Date.now()));
    try { const r = await X.L.rpc('gift_cards', { p_ids: now }); learn(r.gifts); } catch { now.forEach((id) => asked.delete(id)); }   // 下一次畫到這一則會再問
    if ([...asked.values()].some((t) => !t)) ask([]);
  }, 30); };

  X.salt((m) => { const c = cardOf(m); return !c ? '' : busy?.id === c.id ? busy.sign : sign(c); });
  X.card('card:gift', (m) => {
    const c = cardOf(m); if (!c?.id) return null; const mine = X.isMine(m), got = c.to === X.S.me.id, g = G.get(c.id), open = !(busy?.shut && busy.id === c.id) && (g?.open || c.open), kind = g?.kind || c.kind, title = g?.name || c.name, act = m.pending ? 'noop' : 'gift-open';
    ready().catch(() => {}); if (m.id) ask([c.id]);   // 每次打開聊天問一次：可能在另一台裝置拆開、道過謝了
    if (!B) return h('span.gf-hold', { 'aria-label': '禮物' });
    const to = () => name(called(c));
    if (!open) return h('button.gf-chat.shut', { 'data-a': act, 'data-menu': '1', 'data-id': m.id, 'aria-label': got ? '給你的禮物，點一下拆開' : B.mixText('給', called(c), '的禮物，還沒拆') }, B.parcel(c.wrap, 212, { tag: got ? ['給你', '點一下拆開'] : [B.mix('給', to()), mine ? '還沒拆' : null] }));
    return h('div.gf-chat.open', h('div.gf-paper', { style: B.inside(c.wrap), 'data-id': m.id },
      h('button.gf-face', { 'data-a': 'gift-see', 'data-menu': '1', 'data-id': m.id, 'aria-label': title + (g?.note ? '，' + g.note : '') }, B.thing(kind, 132), h('b.nm.in', title), g?.note && h('span.nt.in', { 'data-no-hans': '' }, g.note), !got && h('small.ft.in', mine ? time.at(open) + ' 拆開' : B.mix('給', to()))),
      got && g && !g.thanked && g.from && !g.from.gone && h('button.gf-say.in', { 'data-a': 'gift-say', 'data-id': m.id }, '說聲謝謝')));
  });

  // 對方拆開了：系統訊息進來就去問那一份
  X.on('added', (list) => { const ids = list.map((m) => m.meta?.gift).filter((id) => typeof id === 'string' && !G.get(id)?.open); if (ids.length) ask(ids, true); });
  X.on('close', () => { asked.clear(); });

  const layer = async (fn) => { const C = X.S.chat, m = await import('../profile/gifts.mjs'); if (C && X.S.chat === C) X.over.open((stage) => fn(stage, m, C)); };
  X.act('gift-see', (b) => { const c = cardOf(byId(b.dataset.id)); if (c) return layer((stage, m) => m.openGift(stage, { id: c.id })); });
  X.act('gift-say', (b) => { const c = cardOf(byId(b.dataset.id)); if (c) return layer((stage, m) => m.openGift(stage, { id: c.id, thank: true })); });

  // 拆開：手指放開紙就開始動，伺服器同時在開；沒開成就把緞帶綁回去。
  // 做完以前這一則固定不重畫（busy.sign），「拆開了」那一行、別人剛傳來的照樣進來，不會把動到一半的紙換掉。
  const keyOf = (n) => (n.matches('.lk-msg, .lk-sys') ? n : n.textContent);   // 時間那一行每次都是新做的，用字認
  X.act('gift-open', async (b) => {
    const C = X.S.chat, m = byId(b.dataset.id), c = cardOf(m); if (!c || busy) return;
    if (c.to !== X.S.me.id) { if (X.isMine(m)) return layer((stage, q) => q.openGift(stage, { id: c.id })); X.toast(B.mixText('等', called(c), '自己拆')); return; }
    const box = b.querySelector('.gf-parcel'), w = box.offsetWidth, a = B.loosen(box); busy = { id: c.id, sign: sign(c), shut: true };
    try {
      const [r] = await Promise.all([X.L.rpc('gift_open', { p_id: c.id }), a.done]); G.set(c.id, r.gift); asked.set(c.id, Date.now()); if (X.S.chat !== C) return;
      const list = C.dom.list, at = box.isConnected ? box.getBoundingClientRect() : null, H = list.clientHeight, from = new Map([...list.children].map((n) => [keyOf(n), n.getBoundingClientRect().top]));
      busy = { id: c.id, sign: sign(c) }; if (r.message) X.onIncoming([r.message], false); X.paintList();
      if (!B.still()) for (const n of list.children) { const y = from.get(keyOf(n)), d = y - n.getBoundingClientRect().top; if (Math.abs(d) > 1 && y > -H && y < 2 * H) n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      await B.unfold(list.querySelector(`.gf-paper[data-id="${m.id}"]`), c.wrap, w, at);
    } catch (e) { a.tie(); X.fail(e); } finally { busy = null; if (X.S.chat === C) X.paintList(); }
  });

  X.act('gift-new', () => {
    X.setPanel(''); return layer((stage, m, C) => m.openGifts(stage, {
      send: true, room: C.id, ...(C.info.kind === 'group' ? { members: C.info.members.filter((x) => !x.me).map((x) => ({ id: x.id, nickname: X.memName(x.id), avatar: x.avatar, friend: x.friend })) } : { user: C.info.peer.id, name: X.chatTitle() }),
      onsent: (r) => { if (X.S.chat !== C) return; if (!r.message) { X.toast('約好了，' + time.at(r.gift.due) + ' 送到'); return; } G.set(r.gift.id, r.gift); X.onIncoming([r.message], false); C.atBottom = true; X.paintList(true); }
    }));
  });
}
