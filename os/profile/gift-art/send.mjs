// 送一份禮物：挑一件 → 寫一句、包起來 → 送出。從聊天室、個人主頁、禮物櫃進來都走這裡。
// 價錢只給人看，扣多少由伺服器照型錄算；同一份重試用同一個編號（client），連點兩下、斷線重送都只送一份、只扣一次。
import { h, paint, btn, row, list, broken, waiting, empty, finder, name, nameOf, time } from '../../social/kit.mjs';
import { rpc, me, minor, prefs, uuid } from '../../social/net.mjs';
import { room, resized, blanks, thing, parcel, pattern, bowOn, still, tell, whomText, mixText, wrapOf, parcelURL, ribbonURL, PAPERS, RIBBONS } from './box.mjs';

const md = (s) => +s.slice(0, 2) + ' 月 ' + +s.slice(3) + ' 日', num = (n) => n.toLocaleString('en'), when = (t) => time.date(t) + ' ' + time.clock(t);
const TIER = ['免費', null, null, null], MAX = 120;

/** p：{ user, name?, room?, members?（群組：先挑一位）, onsent?(結果) }。回傳第一頁 */
export function openSend(stage, p) {
  const ctx = { ...p, pages: [] }; if (ctx.user) return openShop(stage, ctx);
  return openWho(stage, ctx);
}
/** 送出以後：這幾頁一起收掉，只有最上面那一頁有動作 */
const leave = (ctx, r) => { for (const v of ctx.pages.splice(0)) v.close(r); };

// ---------- 群組：送給誰 ----------
function openWho(stage, ctx) {
  return stage.push((v) => {
    ctx.pages.push(v); let q = ''; const all = (ctx.members || []).filter((m) => !minor() || m.friend); v.title('送給誰');
    v.draw(() => {
      if (!all.length) return empty({ icon: 'users', title: minor() ? '群裡還沒有你的好友' : '群裡還沒有其他人', text: minor() ? '保護中的帳號只能送給好友。' : '' });
      const key = q.trim().toLowerCase(), hit = all.filter((m) => !key || nameOf(m).toLowerCase().includes(key));
      return [all.length > 12 && finder({ value: q, placeholder: '搜尋成員', oninput: (t) => { q = t; v.redraw(); } }), hit.length ? list(hit.map((m) => row({ key: m.id, person: m, title: name(nameOf(m)), onclick: () => openShop(stage, { ...ctx, user: m.id, name: nameOf(m) }) }))) : empty({ icon: 'search', title: '找不到這個人', small: true })];
    });
  });
}

// ---------- 挑一件 ----------
function openShop(stage, ctx) {
  return stage.push((v) => {
    ctx.pages.push(v); let d = null, error = null; const key = 'draft:gift:' + ctx.user, kept = prefs.peek(key) || {};
    ctx.note = kept.note || ''; ctx.wrap = kept.wrap || 'kraft-twine'; ctx.last = kept.last || null; ctx.key = key; ctx.at = null;
    const load = ctx.load = async () => { try { d = ctx.shop = await rpc('gift_shop', { p_to: ctx.user }); error = null; if (d.to && !ctx.name) ctx.name = whomText(d.to); } catch (e) { error = e; } if (v.alive) v.redraw(); return d; };
    load(); v.onShow(() => { load(); });
    resized(v);
    v.draw(() => {
      const birth = d?.birth && time.yearly(d.birth); v.title(ctx.name ? mixText('送給', ctx.name) : '挑一份', { sub: d ? [birth?.days === 0 && '今天是他的生日', d.purse && !d.plain && `你有 ${num(d.purse.coins)} 虹幣`].filter(Boolean).join('，') : ' ' });
      if (!d) return error ? broken(error, load) : waiting();
      const { n, w } = room(v), wide = n > 3, s = wide ? Math.round(Math.min(108, w / 6 * .97)) : 98, tiers = [0, 1, 2, 3].filter((t) => !t || !d.plain);
      return tiers.map((t) => {
        const kinds = d.kinds.filter((k) => k.tier === t), off = !t && !d.free; if (!kinds.length) return null;
        return h('section.gf-tier', { key: 't' + t, class: off && 'off' }, h('header', h('h2', TIER[t] || kinds[0].price + ' 虹幣'), !t && h('p', off ? '今天送過了，明天再送' : d.plain ? (d.plain === 'me' ? '保護中的帳號只送免費的' : '他只收免費的') : '每位朋友一天一份')),
          h('div.gf-goods', { style: { '--n': wide ? 6 : 3 } }, kinds.map((k) => h('button.gf-good', { key: k.id, disabled: off, onclick: () => openPack(stage, ctx, k), 'aria-label': k.name + '，' + k.line }, k.until && h('small', '到 ' + md(k.until)), thing(k.id, s), h('b', k.name))), blanks(kinds.length, wide ? 6 : 3)));
      });
    });
  });
}

// ---------- 寫一句、包起來 ----------
function openPack(stage, ctx, k) {
  return stage.push((v) => {
    // last：上一次送出沒收到回音的那一份。十分鐘內再挑同一件就用同一個編號，伺服器認得出來，不會送兩份、扣兩次
    ctx.pages.push(v); const last = ctx.last, to = ctx.name || '他'; let client = last?.kind === k.id && Date.now() - last.at < 6e5 ? last.id : uuid(), sending = false;
    const keep = () => prefs.set(ctx.key, ctx.note.trim() || ctx.wrap !== 'kraft-twine' || ctx.last ? { note: ctx.note.slice(0, MAX), wrap: ctx.wrap, ...(ctx.last ? { last: ctx.last } : {}) } : null, 1500);
    for (const x of [...Object.keys(PAPERS).map(parcelURL), ...Object.keys(RIBBONS).map(ribbonURL)]) { const i = new Image(); i.src = x; i.decode?.().catch(() => {}); }   // 先解好，換包裝的時候不會閃一下
    v.title(mixText('送給', to)); v.on(() => { const i = ctx.pages.indexOf(v); if (i >= 0) ctx.pages.splice(i, 1); });
    const count = () => { const c = v.inner.querySelector('.gf-letter.write time'), n = [...ctx.note].length; if (c) { paint(c, n + '/' + MAX); c.classList.toggle('near', n > MAX - 20); } };
    const wrap = (next) => { if (next === ctx.wrap) return; ctx.wrap = next; keep(); v.redraw.now(); if (!still()) v.inner.querySelector('.gf-desk .gf-parcel')?.animate([{ transform: 'scale(.97)' }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }); };

    const pickTime = stage.run(async () => {
      const b = ctx.shop.birth && time.yearly(ctx.shop.birth), r = await stage.choose({ title: '什麼時候送到', value: ctx.at ? (b && ctx.at === b.next ? 'birth' : 'at') : 'now', items: [{ id: 'now', icon: 'send', title: '現在' }, b && b.days > 0 && { id: 'birth', icon: 'cake', title: '生日那天 00:00', sub: time.date(b.next) + (b.days === 1 ? '，就是明天' : '，還有 ' + b.days + ' 天') }, { id: 'at', icon: 'clock', title: '選一個時間', sub: ctx.at && !(b && ctx.at === b.next) ? when(ctx.at) : null }] });
      if (!r) return; if (r === 'now') ctx.at = null; else if (r === 'birth') ctx.at = b.next;
      else { const t = await stage.ask({ title: '選一個時間', type: 'datetime-local', value: time.toInput(ctx.at || Math.ceil((Date.now() + 36e5) / 36e5) * 36e5), label: '送達時間', max: 20, ok: '就這個時間', allowEmpty: false, check: (x) => { const n = time.fromInput(x); return !n ? '時間不完整。' : n < Date.now() + 6e4 ? '要選還沒到的時間。' : n > Date.now() + 366 * 864e5 ? '最久約到一年後。' : ''; } }); if (!t) return; ctx.at = time.fromInput(t); }
      v.redraw();
    });
    const short = (e) => { const less = +(/(\d+)/.exec(e.message) || [])[1] || 0, s = stage.sheet({ title: `還差 ${num(less)} 虹幣`, body: h('p.so-lead', `「${k.name}」要 ${num(k.price)} 虹幣，你現在有 ${num(Math.max(0, k.price - less))}。字條先幫你留著。`), foot: [btn('換一份', () => { s.close(); v.close(); }), btn('去儲值', () => { s.close(); window.WOS?.go?.('Store.html#topup-chat'); }, { kind: 'main' })] }); };
    const send = stage.run(async () => {
      if (sending) return; sending = true;
      try {
        const r = await rpc('gift_send', { p_room: ctx.room || null, p_to: ctx.user, p_gift: k.id, p_note: ctx.note.trim(), p_wrap: ctx.wrap, p_at: ctx.at ? new Date(ctx.at).toISOString() : null, p_client: client, p_price: k.price });
        prefs.set(ctx.key, null, 0); tell(r.gift, r.message || null); leave(ctx, 'sent');
        if (ctx.onsent) ctx.onsent(r);
        else if (r.gift.state === 'wait') stage.toast(`${when(r.gift.due)} 送到`, { action: { label: '看送出的', run: () => import('../gifts.mjs').then((m) => m.openSent(stage)) } });
        else stage.toast('送出去了', { action: { label: '看聊天', run: () => import('../../social/person.mjs').then((m) => m.chat(r.gift.room)) } });
      } catch (e) {
        if (e.code === 'LINK_COINS') { short(e); return; }
        if (e.code === 'LINK_PRICE' || e.code === 'LINK_NOT_FOUND') { const d = await ctx.load().catch(() => null), now = d?.kinds.find((x) => x.id === k.id); if (now) { k = now; v.redraw(); } }
        if (e.code === 'LINK_SENT') { client = uuid(); ctx.last = null; keep(); stage.toast('剛才那一份其實送到了。這一份要送的話再按一次'); return; }   // 上一次沒收到回音，之後又改了內容
        if (e.code === 'LINK_BAD') client = uuid();
        if (!/^(LINK_|AUTH|MISSING)/.test(e.code || '')) { ctx.last = { id: client, kind: k.id, at: Date.now() }; keep(); }
        throw e;
      } finally { sending = false; }
    });

    v.draw(() => {
      const [paper, bow] = wrapOf(ctx.wrap), wide = room(v).n > 3, n = [...ctx.note].length;
      const pickOne = (label, all, now, make, style, cls) => h('div', h('p.gf-cap', label), h('div.gf-sw', { class: cls, role: 'radiogroup', 'aria-label': label }, Object.entries(all).map(([id, x]) => h('button', { key: id, role: 'radio', 'aria-checked': id === now, 'aria-label': x.name, style: style(id), onclick: () => wrap(make(id)) }))));
      v.foot(btn(k.price ? `送出（${k.price} 虹幣）` : '送出', send, { kind: 'main', key: 'send' }));
      return [h('div.gf-desk', { key: 'desk', 'aria-hidden': 'true' }, thing(k.id, wide ? 168 : 138), parcel(ctx.wrap, wide ? 236 : 190)),
        h('div.gf-what', { key: 'what' }, h('b', k.name), h('small', k.line)),
        h('div.gf-pack', { key: 'pack' },
          h('div.gf-letter.write.wide', { key: 'note' }, h('textarea', { value: ctx.note, rows: wide ? 2 : 3, maxlength: MAX * 2, placeholder: mixText('寫一句話給', to), 'aria-label': '字條', 'data-no-hans': '', oninput: (e) => { let t = e.currentTarget.value; if ([...t].length > MAX) { t = [...t].slice(0, MAX).join(''); e.currentTarget.value = t; } ctx.note = t; keep(); count(); } }), h('footer', h('time', { class: n > MAX - 20 && 'near' }, n + '/' + MAX), h('span', name(me()?.nickname || '')))),
          pickOne('包裝紙', PAPERS, paper, (id) => id + '-' + bow, (id) => ({ backgroundImage: pattern(id) })), pickOne('緞帶', RIBBONS, bow, (id) => paper + '-' + id, (id) => bowOn(paper, id), 'bow'),
          h('div.wide', { key: 'time' }, list(row({ icon: ctx.at ? 'clock' : 'send', tone: 't2', title: '送達時間', value: ctx.at ? when(ctx.at) : '現在', onclick: pickTime }))))];
    });
  });
}
