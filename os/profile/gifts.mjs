// 禮物櫃：收到的擺在櫃子裡，還沒拆的站在櫃子上面。看一份、道謝、收起來、排最上面那一層、送出的清單都在這裡；挑禮物和包禮物在 gift-art/send.mjs。
//
//   openGifts(stage, {})                      我的
//   openGifts(stage, { user })                別人的（他讓誰看由伺服器判斷）
//   openGifts(stage, { id })                  看一份
//   openGifts(stage, { sent: true })          我送出的
//   openGifts(stage, { user, send: true })    送他一份；聊天室另外帶 { room, name, members, onsent }
import { h, btn, iconBtn, row, list, section, empty, waiting, broken, area, time } from '../social/kit.mjs';
import { rpc, pid, watch, cache } from '../social/net.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { pickFriends } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { style, room, resized, blanks, thing, parcel, inside, wood, whom, whomText, mix, mixText, loosen, unfold, tell, onGift } from './gift-art/box.mjs';

const coins = (n) => n.toLocaleString('en') + ' 虹幣';
const day = (t) => time.date(t), moment = (t) => time.date(t) + ' ' + time.clock(t);

export async function openGifts(stage, p = {}) {
  await style();
  if (p.send) { const { openSend } = await import('./gift-art/send.mjs'); return openSend(stage, p); }
  if (p.id) return openGift(stage, p);
  if (p.sent) return openSent(stage);
  return openCase(stage, p.user && p.user !== pid() ? p.user : null);
}

// ---------- 櫃子 ----------
/** 一層。s 是東西的大小，n 是一層放幾件 */
export const shelf = (items, n, s, draw, key) => h('span.gf-shelf', { key, class: key === 'top' && 'top', style: { '--n': n, '--s': s + 'px' } }, items.map(draw));
export const item = (g, s, onclick, o = {}) => h('button.gf-item', { key: g.id, onclick, 'aria-label': g.name + (g.from ? '，' + mixText(whomText(g.from), '送的') : '') }, thing(g.kind, s), o.label !== false && g.from && h('span.gf-lab', { 'aria-hidden': 'true' }, whom(g.from)));
/** 自己挑的那一層：東西少就大一點，多了就挨著站（圖的兩邊本來就有留白）。w 是那一層的寬 */
export const topSize = (n, w) => Math.round(Math.min((w > 440 ? [0, 152, 150, 146, 138, 122] : [0, 128, 120, 110, 94, 78])[n], w / n * 1.12));
/** 還沒拆的站在櫃子上面：擺得下就全部擺出來，擺不下的往右捲，露出一點第四份。w 是櫃子的寬 */
const pile = (k, w) => { const m = w > 480 ? 4 : 3, see = k > m ? m + .35 : k; return { w: Math.floor(Math.min(k === 1 ? 158 : 146, w / (see - (see - 1) * .11 - .1))), many: k > m }; };
const cut = (all, n) => { const out = []; for (let i = 0; i < all.length; i += n) out.push(all.slice(i, i + n)); return out; };
/** 整座櫃子：最上面一層（自己挑的，最多五件）、其他的一層一層往下 */
function cabinet(d, r, open) {
  const top = d.favs || [], rest = cut(d.items.filter((g) => !top.some((f) => f.id === g.id)), r.n), big = topSize(top.length, r.w - 28), least = r.n > 3 ? 2 : 3;
  while (rest.length + (top.length ? 1 : 0) < least) rest.push([]);
  return h('div.gf-case', { key: 'case', style: wood() }, h('i.gf-crown'), h('span.gf-shelves', { style: { '--gv': r.gv + 'px' } },
    top.length > 0 && shelf(top, top.length, big, (g) => item(g, big, () => open(g)), 'top'), rest.map((x, i) => shelf(x, r.n, r.s, (g) => item(g, r.s, () => open(g)), 's' + i))), h('i.gf-foot'));
}

/** 讀到至少 want 件為止。ask({ p_before, p_limit }) 讀一頁 */
async function upTo(want, ask) { const r = await ask(); while (r.next && r.items.length < want) { const x = await ask({ p_before: r.next, p_limit: 100 }); r.items.push(...x.items); r.next = x.next; } return r; }
/** 往下捲會接著讀的清單。先畫上次看到的（store）再問一次；有變化就重讀，捲到第幾件就讀回到第幾件，畫面才不會跳。回傳 { d, error, load } */
function paged(v, ask, store) {
  const s = { d: store?.get() || null, error: null }; let turn = 0, more = false, busy = null;   // turn：同時問了幾次，只算最後那一次
  s.load = () => (busy = (async () => {
    const now = ++turn;
    try { const r = await upTo(v.body.scrollTop > 60 ? s.d?.items?.length || 0 : 0, ask); if (now !== turn || !v.alive) return; s.d = r; s.error = null; store?.set(r); v.redraw(); }
    catch (e) { if (now !== turn || !v.alive) return; s.error = e; if (!s.d) v.redraw(); else if (e.code !== 'NET') throw e; }
  })());
  const next = async () => {
    if (more || !s.d?.next) return; more = true;
    try {
      await busy?.catch(() => {}); const now = turn, r = s.d.next && await ask({ p_before: s.d.next });
      if (r && now === turn && v.alive) { const has = new Set(s.d.items.map((x) => x.id)); s.d = { ...s.d, items: [...s.d.items, ...r.items.filter((x) => !has.has(x.id))], next: r.next }; v.redraw(); }
    } catch { /* 再捲一次就會再試 */ }
    more = false;
  };
  v.body.addEventListener('scroll', () => { if (v.body.scrollHeight - v.body.scrollTop - v.body.clientHeight < 700) next(); }, { passive: true });
  return s;
}

function openCase(stage, user) {
  return stage.push((v) => {
    const mine = !user, store = mine ? cache('gifts') : null, s = paged(v, (o = {}) => rpc('gifts', { ...(user ? { p_user: user } : {}), ...o }), store), load = s.load;
    const who = () => whomText(s.d?.person), see = (g) => openGift(stage, { gift: g }), send = () => (mine ? pick(stage) : openGifts(stage, { user, send: true, name: who() || undefined }));
    load().catch(() => {}); v.on(watch(['home'], load).stop); v.on(onGift(() => load().catch(() => {}))); resized(v);
    const seen = stage.run(async () => { const r = await pickAudience(stage, { title: '禮物櫃給誰看', value: s.d.seen, sub: { all: '看得到你主頁的人都可以' } }); if (!r) return; const now = await rpc('gift_seen', { p_who: r.who, p_tags: r.tags, p_people: r.people }); s.d.seen = now; v.redraw(); await load(); });
    v.draw(() => {
      const { d, error } = s, sum = d?.open && [d.total > 0 && d.total + ' 件', mine && d.givers > 1 && d.givers + ' 位朋友送的', d.sealed?.length > 0 && d.sealed.length + ' 份還沒拆'].filter(Boolean).join('，');
      v.title(mine || !d?.person ? '禮物櫃' : mixText(who(), '的禮物櫃'), { big: true, sub: sum || null });
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      if (!d.open) { v.foot(d.pal && btn('送一份禮物', stage.run(async () => send()), { kind: 'main', icon: 'gift' })); return [h('div.gf-room', { key: 'shut' }, h('div.gf-case', { style: wood(), 'aria-hidden': 'true' }, h('i.gf-crown'), h('span.gf-leafs', h('i'), h('i')), h('i.gf-foot'))), h('div.gf-none', { key: 'none' }, h('h2', '櫃門關著'), h('p', d.pal ? '他沒有打開給你看，禮物還是送得到。' : '主人沒有打開給你看。'))]; }
      const sealed = d.sealed || [], none = !d.total && !sealed.length, r = room(v), top = pile(sealed.length, r.w - 8);
      v.foot((mine || d.pal) && btn(mine ? '送一份給朋友' : '送一份禮物', stage.run(async () => send()), { kind: none || !mine ? 'main' : 'ghost', icon: 'gift' }));
      return [h('div.gf-room', { key: 'room' },
        sealed.length > 0 && h('div.gf-top', { key: 'top', class: (top.many ? 'many ' : '') + (top.w < 132 ? 'tight' : ''), style: { '--w': top.w + 'px' } }, sealed.map((g) => h('button', { key: g.id, onclick: () => see(g), 'aria-label': mixText(whomText(g.from), '送的，還沒拆') }, parcel(g.wrap, top.w, { tag: [whom(g.from) || '給你'] })))),
        cabinet(d, r, see)),
      none && h('div.gf-none', { key: 'none' }, h('h2', mine ? '還沒有收到禮物' : '櫃子還是空的'), h('p', mine ? '朋友送的東西會擺在這裡。' : d.pal ? '你可以送第一件。' : '還沒有人送他東西。')),
      mine && section(null, { key: 'set' }, list(
        d.total > 0 && row({ icon: 'star', tone: 't1', title: '最上面那一層', value: d.favs.length ? d.favs.length + ' 件' : '還沒挑', onclick: () => openTop(stage) }),
        row({ icon: 'send', tone: 't0', title: '送出的', onclick: () => openSent(stage) }),
        d.put > 0 && row({ icon: 'archive', tone: 't7', title: '收起來的', value: d.put + ' 件', onclick: () => openHidden(stage) }),
        row({ icon: audienceIcon(d.seen), tone: 't2', title: '誰看得到', value: audienceText(d.seen), onclick: seen })))];
    });
  });
}
/** 從自己的櫃子送：先挑一個朋友 */
async function pick(stage) { const r = await pickFriends(stage, { title: '送給誰', one: true }); if (r) await openGifts(stage, { user: r[0], send: true }); }

// ---------- 看一份 ----------
const LOST = { cancel: '你取消了', recall: '你收回了' };
/** { id } 或 { gift }（先畫手上有的，再問伺服器）；thank：一打開就回謝謝 */
export async function openGift(stage, p) {
  await style();
  return stage.push((v) => {
    const id = p.id || p.gift.id; let d = p.gift ? { gift: p.gift, part: true } : null, error = null, opening = false, turn = 0;   // turn：比較晚問的才算，拆開以前問的那一次晚到就不要了
    const load = async () => { if (opening) return; const now = ++turn; let r = null, bad = null; try { r = await rpc('gift', { p_id: id }); } catch (e) { bad = e; } if (now !== turn || !v.alive) return; if (r) d = r; error = bad; v.redraw(); if (bad && bad.code !== 'NET' && bad.code !== 'LINK_NOT_FOUND') throw bad; };
    load().then(() => { if (p.thank && d && !d.part && d.gift.side === 'to' && d.gift.open && !d.gift.thanked && v.alive) say(); }, () => {});
    v.on(watch(['home'], load).stop); resized(v);
    const took = (r) => { d = { ...d, gift: r.gift }; tell(r.gift, r.message || null); v.redraw(); }, set = (o, text) => stage.run(async () => { took(await rpc('gift_set', { p_id: id, p_set: o })); if (text) stage.toast(text); });
    const talk = () => import('../social/person.mjs').then((m) => m.chat(d.gift.room));

    const unwrap = async () => {
      if (opening) return; opening = true; turn++; const box = v.inner.querySelector('.gf-parcel'), a = loosen(box), w = box?.offsetWidth || 280;
      try { const [r] = await Promise.all([rpc('gift_open', { p_id: id }), a.done]); if (!v.alive) return; d = { ...d, gift: r.gift }; const at = box?.getBoundingClientRect(); v.foot(); v.redraw.now(); await unfold(v.inner.querySelector('.gf-paper'), r.gift.wrap, w, at); tell(r.gift, r.message || null); }
      catch (e) { a.tie(); stage.fail(e); } finally { opening = false; if (v.alive) v.redraw(); }
    };
    const say = async () => {
      const g = d.gift, to = whomText(g.from); let text = '';
      const s = stage.sheet({ title: '說聲謝謝', body: () => [area({ value: text, max: 60, rows: 2, placeholder: mixText('寫一句給', to), label: '要說的話', oninput: (t) => { text = t; foot(); } }),
        h('div.gf-says', ['謝謝，我很喜歡', '收到了，今天心情很好', '會好好收著'].map((t) => h('button.so-chip', { key: t, onclick: () => { text = t; const el = s.body.querySelector('textarea'); if (el) el.value = t; s.redraw(); foot(); } }, t)))] });
      const foot = () => s.foot(btn('傳到聊天', stage.run(async () => { const r = await rpc('gift_thank', { p_id: id, p_text: text.trim() }); s.close(); took(r); stage.toast(mixText('傳給', to, '了'), r.room && !window.WarmthLinkExt?.S.chat ? { action: { label: '看聊天', run: () => import('../social/person.mjs').then((m) => m.chat(r.room)) } } : {}); }), { kind: 'main', block: true, disabled: !text.trim() })); foot();
    };
    const acts = (g) => {
      const got = g.side === 'to', them = whomText(got ? g.from : g.to), yes = g.yes || {};
      return [
        g.room && !window.WarmthLinkExt?.S.chat && { icon: 'message', label: '看聊天', run: talk },
        got && !g.hidden && { icon: 'star', label: g.fav ? '從最上面那一層拿下來' : '擺到最上面那一層', run: stage.run(async () => { const now = (await rpc('gifts', { p_limit: 1 })).favs.map((x) => x.id), ids = g.fav ? now.filter((x) => x !== id) : [...now, id]; if (ids.length > 5) { stage.toast('最上面一層已經有五件', { action: { label: '去整理', run: () => openTop(stage) } }); return; } await rpc('gift_favs', { p_ids: ids }); await load(); tell(d.gift); stage.toast(g.fav ? '拿下來了' : '擺好了'); }) },
        g.note && g.open && { icon: yes.me ? 'eye-off' : 'eye', label: yes.me ? '字條改回只有你們看' : '字條也給來訪的人看', sub: yes.me ? (yes.them ? null : mixText('還在等', them, '同意')) : mixText(them, yes.them ? '已經同意了' : '也同意之後才會公開'), run: set({ yes: !yes.me }, yes.me ? '只有你們兩個看得到了' : yes.them ? '來訪的人看得到字條了' : mixText('等', them, '也同意')) },
        got && { icon: g.hidden ? 'undo' : 'archive', label: g.hidden ? '放回櫃子' : '收起來', sub: g.hidden ? null : '櫃子裡看不到，只有你找得到', run: set({ hidden: !g.hidden }, g.hidden ? '放回櫃子了' : '收起來了') },
        got && g.from?.id && '-', got && g.from?.id && { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'gift', ref: id, user: g.from.id, name: them, text: g.note || g.name }) }
      ].filter(Boolean);
    };
    const line = (g) => {
      const them = whom(g.to);
      if (g.side === 'see') return them ? mix('送給', them, '，' + day(g.at)) : day(g.at);
      if (g.side === 'to') return null;
      if (g.state === 'wait') return mix('約好 ' + moment(g.due) + ' 送到', them, '手上');
      if (g.state === 'back') return `${LOST[g.why] || '沒有送到'}${g.price ? '，退回 ' + coins(g.refunded || 0) : ''}${g.price && (g.refunded || 0) < g.price ? '。當天的簽到虹幣過期了，退不回來' : ''}`;
      return g.open ? mix(them, '在 ' + moment(g.open) + ' 拆開') : mix(day(g.at) + ' 送到，', them, '還沒拆');
    };
    v.draw(() => {
      if (!d || (error && d.part)) { v.right(); v.foot(); v.title('禮物'); return error ? (error.code === 'LINK_NOT_FOUND' ? empty({ icon: 'gift', title: '找不到這份禮物', text: '可能收回了，或是主人收起來了。' }) : broken(error, load)) : waiting(); }
      const g = d.gift, got = g.side === 'to', shut = got && !g.open;
      v.title(g.side === 'from' ? mixText('送給', whomText(g.to)) : g.from ? mixText(whomText(g.from), '送的') : '禮物');
      const can = !shut && !d.part && g.side !== 'see' && g.state !== 'back' ? acts(g) : []; v.right(can.length > 0 && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, acts(d.gift))));
      if (shut) {
        v.foot(btn('拆開', unwrap, { kind: 'main' }));
        return h('div.gf-shut', { key: 'shut' }, h('button', { onclick: unwrap, 'aria-label': mixText('拆開', whomText(g.from), '送的禮物') }, parcel(g.wrap, 300, { tag: ['給你', mix(whom(g.from), '送的')] })), h('p', day(g.at) + ' 送到'));
      }
      v.foot(!opening && !d.part && (got && !g.thanked && g.from && !g.from.gone ? btn('說聲謝謝', say, { kind: 'main' }) : g.state === 'wait' ? btn(g.price ? `取消，退回 ${coins(g.price)}` : '取消這一份', stage.run(async () => { if (!await stage.confirm({ title: '不送了嗎', text: mix(whom(g.to), '不會知道有這一份。'), ok: '取消這一份', cancel: '留著', danger: true })) return; const r = await rpc('gift_cancel', { p_id: id }); tell(r.gift); stage.toast('取消了' + (r.gift.refunded ? '，退回 ' + coins(r.gift.refunded) : '')); v.close('cancel'); }), { kind: 'bad' }) : null));
      const say1 = line(g);
      return h('div.gf-gift', { key: 'gift' }, h('div.gf-paper', { class: g.note && 'noted', style: inside(g.wrap) }, thing(g.kind, room(v).n > 3 ? 268 : 216, { alt: g.name }), h('h2.in', g.name), g.line && h('p.ln.in', g.line)),
        g.note ? h('article.gf-letter.in', { key: 'note' }, h('p', { 'data-no-hans': '' }, g.note), h('footer', got && whom(g.from), h('time', day(g.at)))) : got && h('p.gf-state.in', { key: 'when' }, mix(whom(g.from), '在 ' + day(g.at) + ' 送的，沒有寫字條')),
        g.thanks && h('article.gf-letter.back.in', { key: 'thanks' }, h('p', { 'data-no-hans': '' }, g.thanks), h('footer', got ? '你' : whom(g.to))),
        say1 && h('p.gf-state', { key: 'state' }, say1));
    });
  });
}

// ---------- 收起來的 ----------
function openHidden(stage) {
  return stage.push((v) => {
    let d = null, error = null; const load = async () => { try { d = await upTo(400, (o) => rpc('gifts', { p_part: 'hidden', p_limit: 100, ...o })); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.title('收起來的'); load(); v.onShow(load); resized(v);
    v.draw(() => { if (!d) return error ? broken(error, load) : waiting(); if (!d.items.length) return empty({ icon: 'archive', title: '沒有收起來的', text: '全部都在櫃子裡。' });
      return h('div.gf-goods', { style: { margin: '0 var(--pad)', '--n': room(v).n } }, d.items.map((g) => h('button.gf-good', { key: g.id, onclick: () => openGift(stage, { gift: g }), 'aria-label': g.name + '，' + mixText(whomText(g.from), '送的') }, thing(g.kind, 92), h('b', whom(g.from)))), blanks(d.items.length, room(v).n)); });
  });
}

// ---------- 最上面那一層 ----------
function openTop(stage) {
  return stage.push((v) => {
    let d = null, error = null, on = [], was = ''; const load = async () => { try { d = await upTo(400, (o) => rpc('gifts', { p_limit: 100, ...o })); for (const f of d.favs) if (!d.items.some((x) => x.id === f.id)) d.items.unshift(f); on = d.favs.map((x) => x.id); was = on.join(); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.title('最上面那一層', { sub: '最多五件，照點的順序擺' }); load(); resized(v); v.guard(async () => on.join() === was || stage.confirm({ title: '還沒存', text: '剛剛的排法要放棄嗎？', ok: '放棄', cancel: '繼續排', danger: true }));
    const flip = (g) => { if (on.includes(g.id)) on = on.filter((x) => x !== g.id); else if (on.length >= 5) { stage.toast('最多五件，先拿下一件'); return; } else on = [...on, g.id]; v.redraw(); };
    const save = stage.run(async () => { await rpc('gift_favs', { p_ids: on }); was = on.join(); tell({ id: '' }); stage.toast('擺好了'); v.close(); });
    v.draw(() => {
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      v.foot(btn('擺好了', save, { kind: 'main', disabled: on.join() === was })); const r = room(v), s = on.length ? topSize(on.length, r.w) : 96, top = on.map((id) => d.items.find((x) => x.id === id)).filter(Boolean);
      return [h('div.gf-room', { key: 'top' }, h('div.gf-ledge', { style: wood() }, top.length ? shelf(top, top.length, s, (g) => item(g, s, () => flip(g), { label: false })) : h('span.gf-shelf', { style: { '--n': 1, '--s': '96px' } }, h('p.gf-hint', '點下面的東西，最多擺五件')))),
        h('div.gf-goods', { key: 'all', role: 'group', 'aria-label': '櫃子裡的東西', style: { margin: '30px var(--pad) 0', '--n': r.n } }, d.items.map((g) => { const i = on.indexOf(g.id); return h('button.gf-good', { key: g.id, role: 'checkbox', 'aria-checked': i >= 0, onclick: () => flip(g), 'aria-label': g.name + '，' + mixText(whomText(g.from), '送的') }, thing(g.kind, 88), h('b', whom(g.from)), i >= 0 && h('i.gf-no', i + 1)); }), blanks(d.items.length, r.n))];
    });
  });
}

// ---------- 送出的 ----------
export function openSent(stage) {
  return stage.push((v) => {
    const s = paged(v, (o) => rpc('gift_mine', o), cache('gifts-sent')), load = () => s.load().catch(() => {});
    v.title('送出的'); load(); v.onShow(load); v.on(watch(['home'], s.load).stop);
    const one = (g) => row({ key: g.id, lead: h('span.gf-mini', thing(g.kind, 48)), class: 'gf-row', title: g.name, sub: h('span', mix('給', whom(g.to)), g.state === 'back' ? '，' + (LOST[g.why] || '沒有送到') : g.state === 'wait' ? '，' + moment(g.due) + ' 送到' : g.thanked ? '，回了謝謝' : g.open ? '，拆開了' : '，還沒拆'), value: g.state === 'wait' ? null : time.stamp(g.made || g.at), onclick: () => openGift(stage, { gift: g }) });
    v.draw(() => {
      const { d, error } = s; if (!d) return error ? broken(error, load) : waiting(); const wait = d.wait || [], items = d.items || [];
      v.foot(!wait.length && !items.length && btn('送一份給朋友', stage.run(() => pick(stage)), { kind: 'main', icon: 'gift' })); if (!wait.length && !items.length) return h('div.gf-shut', { key: 'none' }, parcel('bloom-cream', 210), h('h2', '還沒有送過禮物'), h('p', '挑一件小東西，寫一句話，包起來。'));
      return [wait.length > 0 && section('約好時間的', { key: 'wait' }, list(wait.map(one))), items.length > 0 && section(wait.length ? '已經送出的' : null, { key: 'sent' }, list(items.map(one)))];
    });
  });
}
