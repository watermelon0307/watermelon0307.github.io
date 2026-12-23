// 禮物櫃：收到的擺在櫃子裡，還沒拆的站在櫃子上面。看一份、道謝、收起來、排最上面那一層、送出的清單都在這裡；挑禮物和包禮物在 gift-art/send.mjs。
//
//   openGifts(stage, {})                      我的
//   openGifts(stage, { user })                別人的（他讓誰看由伺服器判斷）
//   openGifts(stage, { id })                  看一份
//   openGifts(stage, { sent: true })          我送出的
//   openGifts(stage, { user, send: true })    送他一份；聊天室另外帶 { room, name, members, onsent }
import { h, icon, btn, iconBtn, row, list, section, empty, waiting, broken, area, time, tag } from '../social/kit.mjs';
import { rpc, pid, watch, cache, fresh } from '../social/net.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { pickFriends } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { style, thing, parcel, inside, wood, whom, whomText, loosen, unfold, tell, onGift } from './gift-art/box.mjs';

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
export const shelf = (items, n, s, draw, key) => h('span.gf-shelf', { key, style: { '--n': n, '--s': s + 'px' } }, items.map(draw));
const item = (g, s, onclick, o = {}) => h('button.gf-item', { key: g.id, onclick, 'aria-label': g.name + (g.from ? '，' + whomText(g.from) + '送的' : '') }, thing(g.kind, s), o.label !== false && g.from && h('span.gf-lab', { 'aria-hidden': 'true' }, whom(g.from)));
const cut = (all, n) => { const out = []; for (let i = 0; i < all.length; i += n) out.push(all.slice(i, i + n)); return out; };
/** 整座櫃子：最上面一層（自己挑的，最多五件）、其他的一層一層往下 */
function cabinet(d, wide, open) {
  const n = wide ? 5 : 3, s = wide ? 104 : 94, top = d.favs || [], rest = cut(d.items.filter((g) => !top.some((f) => f.id === g.id)), n), big = [0, 124, 116, wide ? 116 : 100, wide ? 108 : 80, wide ? 104 : 66][top.length], least = wide ? 2 : 3;
  while (rest.length + (top.length ? 1 : 0) < least) rest.push([]);
  return h('div.gf-case', { key: 'case', style: wood() }, h('i.gf-crown'), h('span.gf-shelves', { style: { '--gv': wide ? '46px' : '39px' } },
    top.length > 0 && shelf(top, top.length, big, (g) => item(g, big, () => open(g)), 'top'), rest.map((r, i) => shelf(r, n, s, (g) => item(g, s, () => open(g)), 's' + i))), h('i.gf-foot'));
}

function openCase(stage, user) {
  return stage.push((v) => {
    const mine = !user, store = mine ? cache('gifts') : null; let d = mine ? store.get() : null, error = null, more = false;
    const wide = () => v.body.clientWidth > 600, read = () => rpc('gifts', user ? { p_user: user } : {});
    v.title(mine ? '禮物櫃' : '', { big: mine });
    const put = (r) => { d = r; error = null; if (!mine && r.open) v.title(whomText({ name: r.person.remark || r.person.nickname }) + '的禮物櫃'); v.redraw(); };
    const load = async () => { try { put(await read()); if (store) store.set(d); } catch (e) { error = e; if (!v.alive) return; if (d) { if (e.code !== 'NET') throw e; } else v.redraw(); } };
    load().catch(() => {}); v.on(watch(['home'], load).stop); v.on(onGift(() => load().catch(() => {})));
    const see = (g) => openGift(stage, { gift: g }), send = () => (mine ? pick(stage) : openGifts(stage, { user, send: true, name: whomText({ name: d.person.remark || d.person.nickname }) }));
    const next = async () => { if (more || !d?.next) return; more = true; try { const r = await rpc('gifts', { ...(user ? { p_user: user } : {}), p_before: d.next }); d = { ...d, items: [...d.items, ...r.items.filter((x) => !d.items.some((y) => y.id === x.id))], next: r.next }; v.redraw(); } catch { /* 再捲一次就會再試 */ } more = false; };
    v.body.addEventListener('scroll', () => { if (v.body.scrollHeight - v.body.scrollTop - v.body.clientHeight < 700) next(); }, { passive: true });
    let was = 0; const size = new ResizeObserver(() => { const w = wide(); if (w !== was) { was = w; v.redraw(); } }); size.observe(v.body); v.on(() => size.disconnect());
    v.draw(() => {
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      if (!d.open) { v.foot(); return empty({ icon: 'lock', title: '這個禮物櫃沒有開放', text: '主人選的人才看得到。' }); }
      const sealed = d.sealed || [], none = !d.total && !sealed.length;
      v.foot(btn(mine ? '送一份給朋友' : '送一份禮物', stage.run(async () => send()), { kind: none || !mine ? 'main' : 'ghost', icon: 'gift' }));
      return [h('div.gf-room', { key: 'room' },
        d.total > 0 && h('p.gf-count', mine && d.givers > 1 ? `${d.total} 件，${d.givers} 位朋友送的` : d.total + ' 件'),
        sealed.length > 0 && h('div.gf-top', { key: 'top', class: sealed.length > (wide() ? 5 : 2) && 'many' }, sealed.map((g) => h('button', { key: g.id, onclick: () => see(g), 'aria-label': whomText(g.from) + '送的，還沒拆' }, h('small', { 'aria-hidden': 'true' }, whom(g.from)), parcel(g.wrap, 112)))),
        cabinet(d, wide(), see)),
      none && h('div.gf-none', { key: 'none' }, h('h2', mine ? '還沒有收到禮物' : '櫃子還是空的'), h('p', mine ? '朋友送的東西會擺在這裡。' : '你可以送第一件。')),
      mine && section(null, { key: 'set' }, list(
        d.total > 0 && row({ icon: 'star', tone: 't1', title: '最上面那一層', value: d.favs.length ? d.favs.length + ' 件' : '還沒挑', onclick: () => openTop(stage) }),
        row({ icon: 'send', tone: 't0', title: '送出的', onclick: () => openSent(stage) }),
        d.put > 0 && row({ icon: 'archive', tone: 't7', title: '收起來的', value: d.put + ' 件', onclick: () => openHidden(stage) }),
        row({ icon: audienceIcon(d.seen), tone: 't2', title: '誰看得到', value: audienceText(d.seen), onclick: stage.run(async () => { const r = await pickAudience(stage, { title: '禮物櫃給誰看', value: d.seen, sub: { all: '看得到你主頁的人都可以' } }); if (!r) return; d.seen = await rpc('gift_seen', { p_who: r.who, p_tags: r.tags, p_people: r.people }); store.set(d); v.redraw(); }) })))];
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
    const id = p.id || p.gift.id; let d = p.gift ? { gift: p.gift, person: null, pal: false, part: true } : null, error = null, opening = false;
    const load = async () => { if (opening) return; try { d = await rpc('gift', { p_id: id }); error = null; } catch (e) { error = e; if (e.code !== 'NET' && e.code !== 'LINK_NOT_FOUND') throw e; } if (v.alive) v.redraw(); };
    load().then(() => { if (p.thank && d && !d.part && d.gift.side === 'to' && d.gift.open && !d.gift.thanked && v.alive) say(); }, () => {});
    v.on(watch(['home'], load).stop);
    const took = (r) => { d = { ...d, gift: r.gift }; tell(r.gift, r.message || null); v.redraw(); }, set = (o, text) => stage.run(async () => { took(await rpc('gift_set', { p_id: id, p_set: o })); if (text) stage.toast(text); });
    const talk = () => import('../social/person.mjs').then((m) => m.chat(d.gift.room));

    const unwrap = async () => {
      if (opening) return; opening = true; const box = v.inner.querySelector('.gf-parcel'), a = loosen(box), w = box?.offsetWidth || 280;
      try { const [r] = await Promise.all([rpc('gift_open', { p_id: id }), a.done]); if (!v.alive) return; d = { ...d, gift: r.gift }; v.foot(); v.redraw.now(); await unfold(v.inner.querySelector('.gf-paper'), r.gift.wrap, w); tell(r.gift); }
      catch (e) { a.tie(); stage.fail(e); } finally { opening = false; if (v.alive) v.redraw(); }
    };
    const say = async () => {
      const g = d.gift, to = whomText(g.from); let text = '';
      const s = stage.sheet({ title: '說聲謝謝', body: () => [area({ value: text, max: 60, rows: 2, placeholder: '寫一句給' + to, label: '要說的話', oninput: (t) => { text = t; foot(); } }),
        h('div.gf-says', ['謝謝，我很喜歡', '收到了，今天心情很好', '會好好收著'].map((t) => h('button.so-chip', { key: t, onclick: () => { text = t; const el = s.body.querySelector('textarea'); if (el) el.value = t; s.redraw(); foot(); } }, t)))] });
      const foot = () => s.foot(btn('傳到聊天', stage.run(async () => { const r = await rpc('gift_thank', { p_id: id, p_text: text.trim() }); s.close(); took(r); stage.toast('傳給' + to + '了', r.room && !window.WarmthLinkExt?.S.chat ? { action: { label: '看聊天', run: () => import('../social/person.mjs').then((m) => m.chat(r.room)) } } : {}); }), { kind: 'main', block: true, disabled: !text.trim() })); foot();
    };
    const menu = (e) => {
      const g = d.gift, got = g.side === 'to', them = whomText(got ? g.from : g.to), yes = g.yes || {};
      stage.menu(e.currentTarget, [
        g.room && !window.WarmthLinkExt?.S.chat && { icon: 'message', label: '回聊天室', run: talk },
        got && !g.hidden && { icon: 'star', label: g.fav ? '從最上面那一層拿下來' : '擺到最上面那一層', run: stage.run(async () => { const now = (await rpc('gifts', { p_limit: 1 })).favs.map((x) => x.id), ids = g.fav ? now.filter((x) => x !== id) : [...now, id]; if (ids.length > 5) { stage.toast('最上面一層已經有五件', { action: { label: '去整理', run: () => openTop(stage) } }); return; } await rpc('gift_favs', { p_ids: ids }); await load(); tell(d.gift); stage.toast(g.fav ? '拿下來了' : '擺好了'); }) },
        g.note && { icon: yes.me ? 'eye-off' : 'eye', label: yes.me ? '字條改回只有你們看' : '字條也給來訪的人看', sub: yes.me ? (yes.them ? null : '還在等' + them + '同意') : yes.them ? them + '已經同意了' : them + '也同意之後才會公開', run: set({ yes: !yes.me }, yes.me ? '只有你們兩個看得到了' : yes.them ? '來訪的人看得到字條了' : '等' + them + '也同意') },
        got && { icon: g.hidden ? 'undo' : 'archive', label: g.hidden ? '放回櫃子' : '收起來', sub: g.hidden ? null : '櫃子裡看不到，只有你找得到', run: set({ hidden: !g.hidden }, g.hidden ? '放回櫃子了' : '收起來了') },
        got && g.from?.id && '-', got && g.from?.id && { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'gift', ref: id, user: g.from.id, name: them, text: g.note || g.name }) }
      ]);
    };
    const line = (g) => {
      const them = whomText(g.to);
      if (g.side === 'see') return g.from ? `${whomText(g.from)}送的，${day(g.at)}` : day(g.at);
      if (g.side === 'to') return null;
      if (g.state === 'wait') return `約好 ${moment(g.due)} 送到${them}手上`;
      if (g.state === 'back') return `${LOST[g.why] || '沒有送到'}${g.price ? '，退回 ' + coins(g.refunded || 0) : ''}${g.price && (g.refunded || 0) < g.price ? '。當天的簽到虹幣過期了，退不回來' : ''}`;
      return g.open ? `${them}在 ${moment(g.open)} 拆開` : `${day(g.at)} 送到，${them}還沒拆`;
    };
    v.draw(() => {
      if (!d || (error && d.part)) { v.right(); v.foot(); v.title('禮物'); return error ? (error.code === 'LINK_NOT_FOUND' ? empty({ icon: 'gift', title: '找不到這份禮物', text: '可能收回了，或是主人收起來了。' }) : broken(error, load)) : waiting(); }
      const g = d.gift, got = g.side === 'to', shut = got && !g.open;
      v.title(g.side === 'from' ? '送給' + whomText(g.to) : g.from ? whomText(g.from) + '送的' : '禮物');
      v.right(!shut && !d.part && g.side !== 'see' && g.state !== 'back' && iconBtn('more', '更多', menu));
      if (shut) {
        v.foot(btn('拆開', unwrap, { kind: 'main' }));
        return h('div.gf-shut', { key: 'shut' }, h('button', { onclick: unwrap, 'aria-label': '拆開' + whomText(g.from) + '送的禮物' }, parcel(g.wrap, 300, { tag: ['給你', whomText(g.from) + '送的'] })), h('p', day(g.at) + ' 送到'));
      }
      v.foot(!opening && !d.part && (got && !g.thanked && g.from && !g.from.gone ? btn('說聲謝謝', say, { kind: 'main' }) : g.state === 'wait' ? btn(g.price ? `取消，退回 ${coins(g.price)}` : '取消這一份', stage.run(async () => { if (!await stage.confirm({ title: '不送了嗎', text: `${whomText(g.to)}不會知道有這一份。`, ok: '取消這一份', cancel: '留著', danger: true })) return; const r = await rpc('gift_cancel', { p_id: id }); tell(r.gift); stage.toast('取消了' + (r.gift.refunded ? '，退回 ' + coins(r.gift.refunded) : '')); v.close('cancel'); }), { kind: 'bad' }) : null));
      const say1 = line(g);
      return h('div.gf-gift', { key: 'gift' }, h('div.gf-paper', { class: g.note && 'noted', style: inside(g.wrap) }, thing(g.kind, 216, { alt: g.name }), h('h2.in', g.name), g.line && h('p.ln.in', g.line)),
        g.note ? h('article.gf-letter.in', { key: 'note' }, h('p', { 'data-no-hans': '' }, g.note), h('footer', got && whom(g.from), h('time', day(g.at)))) : got && h('p.gf-state.in', { key: 'when' }, `${whomText(g.from)}在 ${day(g.at)} 送的，沒有寫字條`),
        g.thanks && h('article.gf-letter.back.in', { key: 'thanks' }, h('p', { 'data-no-hans': '' }, g.thanks), h('footer', got ? '你' : whom(g.to))),
        say1 && h('p.gf-state', { key: 'state' }, say1));
    });
  });
}

// ---------- 收起來的 ----------
function openHidden(stage) {
  return stage.push((v) => {
    let d = null, error = null; const load = async () => { try { d = await rpc('gifts', { p_part: 'hidden', p_limit: 100 }); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.title('收起來的'); load(); v.onShow(load);
    v.draw(() => { if (!d) return error ? broken(error, load) : waiting(); if (!d.items.length) return empty({ icon: 'archive', title: '沒有收起來的', text: '全部都在櫃子裡。' });
      return h('div.gf-goods', { style: { margin: '0 var(--pad)', '--n': v.body.clientWidth > 600 ? 5 : 3 } }, d.items.map((g) => h('button.gf-good', { key: g.id, onclick: () => openGift(stage, { gift: g }), 'aria-label': g.name + '，' + whomText(g.from) + '送的' }, thing(g.kind, 92), h('b', whom(g.from))))); });
  });
}

// ---------- 最上面那一層 ----------
function openTop(stage) {
  return stage.push((v) => {
    let d = null, error = null, on = [], was = ''; const load = async () => { try { d = await rpc('gifts', { p_limit: 100 }); while (d.next && d.items.length < 400) { const r = await rpc('gifts', { p_limit: 100, p_before: d.next }); d.items.push(...r.items); d.next = r.next; } for (const f of d.favs) if (!d.items.some((x) => x.id === f.id)) d.items.unshift(f); on = d.favs.map((x) => x.id); was = on.join(); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.title('最上面那一層'); load(); v.guard(async () => on.join() === was || stage.confirm({ title: '還沒存', text: '剛剛的排法要放棄嗎？', ok: '放棄', cancel: '繼續排', danger: true }));
    const flip = (g) => { if (on.includes(g.id)) on = on.filter((x) => x !== g.id); else if (on.length >= 5) { stage.toast('最多五件，先拿下一件'); return; } else on = [...on, g.id]; v.redraw(); };
    const save = stage.run(async () => { await rpc('gift_favs', { p_ids: on }); was = on.join(); tell({ id: '' }); stage.toast('擺好了'); v.close(); });
    v.draw(() => {
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      v.foot(btn('擺好了', save, { kind: 'main', disabled: on.join() === was })); const wide = v.body.clientWidth > 600, s = [96, 104, 100, 92, wide ? 92 : 76, wide ? 92 : 62][on.length], top = on.map((id) => d.items.find((x) => x.id === id)).filter(Boolean);
      return [h('div.gf-room', { key: 'top' }, h('div.gf-ledge', { style: wood() }, top.length ? shelf(top, top.length, s, (g) => item(g, s, () => flip(g), { label: false })) : h('span.gf-shelf', { style: { '--n': 1, '--s': '96px' } }, h('p.gf-count', { style: { textAlign: 'center', paddingBottom: '20px' } }, '點下面的東西，最多擺五件')))),
        h('div.gf-goods', { key: 'all', role: 'group', 'aria-label': '櫃子裡的東西', style: { margin: '30px var(--pad) 0', '--n': wide ? 5 : 3 } }, d.items.map((g) => { const i = on.indexOf(g.id); return h('button.gf-good', { key: g.id, role: 'checkbox', 'aria-checked': i >= 0, onclick: () => flip(g), 'aria-label': g.name + '，' + whomText(g.from) + '送的' }, thing(g.kind, 88), h('b', whom(g.from)), i >= 0 && h('i.gf-no', i + 1)); }))];
    });
  });
}

// ---------- 送出的 ----------
export function openSent(stage) {
  return stage.push((v) => {
    const store = cache('gifts-sent'); let d = null, error = null, more = false;
    v.title('送出的'); const load = () => fresh(store, () => rpc('gift_mine'), (r) => { d = r; error = null; if (v.alive) v.redraw(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
    load(); v.onShow(load); v.on(watch(['home'], load).stop);
    v.body.addEventListener('scroll', async () => { if (more || !d?.next || v.body.scrollHeight - v.body.scrollTop - v.body.clientHeight > 500) return; more = true; try { const r = await rpc('gift_mine', { p_before: d.next }); d = { ...d, items: [...d.items, ...r.items.filter((x) => !d.items.some((y) => y.id === x.id))], next: r.next }; v.redraw(); } catch { /* 再捲一次就會再試 */ } more = false; }, { passive: true });
    const one = (g) => row({ key: g.id, lead: h('span.gf-mini', thing(g.kind, 48)), class: 'gf-row', title: g.name, sub: h('span', '給', whom(g.to), g.state === 'back' ? '，' + (LOST[g.why] || '沒有送到') : g.state === 'wait' ? '，' + moment(g.due) + ' 送到' : g.thanked ? '，回了謝謝' : g.open ? '，拆開了' : '，還沒拆'), value: g.state === 'wait' ? null : time.stamp(g.made || g.at), onclick: () => openGift(stage, { gift: g }) });
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting(); const wait = d.wait || [], items = d.items || [];
      if (!wait.length && !items.length) return empty({ icon: 'gift', title: '還沒有送過禮物', text: '挑一件小東西，寫一句話。', action: { label: '送一份給朋友', onclick: stage.run(() => pick(stage)) } });
      return [wait.length > 0 && section('約好時間的', { key: 'wait' }, list(wait.map(one))), items.length > 0 && section(wait.length ? '送出的' : null, { key: 'sent' }, list(items.map(one)))];
    });
  });
}
