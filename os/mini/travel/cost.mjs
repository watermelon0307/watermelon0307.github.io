// 花費：一張很長的收據。誰付的、怎麼分、外幣換多少，最後算出最少要轉幾次帳。算法在 money.mjs，全部是整數。
import { h, icon, btn, iconBtn, field, input, select, chips, segmented, stepper, avatar, pic, row, list as rows, section, copy, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL, putBlob, pickPhotos, save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { pickPeople } from '../parts.mjs';
import { marks } from '../store.mjs';
import { CURS, digits, sign, curName, toMinor, toText, plain, money, rateOf, convert, shares, sums, settle } from './money.mjs';
import { dayCount, dayMs, todayOf, dayOf, datesText, costsOf, goers, call, callName, commit, toss, form } from './common.mjs';

const CATS = [['eat', '吃的', 'utensils'], ['go', '交通', 'train'], ['stay', '住宿', 'bed'], ['play', '門票', 'ticket'], ['shop', '買的', 'shopping-bag'], ['other', '其他', 'receipt']];
const cat = (k) => CATS.find((c) => c[0] === k) || CATS[5];
const GUESS = [['go', /車|票價|機票|計程|地鐵|捷運|高鐵|台鐵|油|停車|租車|船|Uber|taxi/i], ['stay', /住|飯店|旅館|民宿|房|Hotel/i], ['play', /門票|入場|展|樂園|演唱會|纜車|體驗|泡湯|湯屋|溫泉/], ['shop', /買|伴手禮|紀念|藥妝|超商|便利|衣|書/], ['eat', /餐|飯|麵|吃|喝|咖啡|茶|酒|鍋|燒|壽司|冰|甜|早|午|晚|宵夜|小吃|湯|豆腐|丼|粥|餅|糕|包子|餃|串|海鮮|水果/]];
const guess = (s) => GUESS.find(([, re]) => re.test(s))?.[0] || 'other';
export const homeOf = (t) => (CURS[t.data.cur] ? t.data.cur : 'TWD');
/** 匯率一種幣別一個欄位：兩個人同時填不同的幣別，不會互相蓋掉 */
export const ratesOf = (t) => Object.fromEntries(Object.entries(t.data).filter(([k]) => k.startsWith('r_')).map(([k, v]) => [k.slice(2), v]));
const byDay = (a, b) => (a.data.d || 0) - (b.data.d || 0) || a.made - b.made;

// ---------- 分頁 ----------
export function costTab(ctx, t) {
  const { app, s, v, ui } = ctx, all = costsOf(s, t).sort(byDay), home = homeOf(t), rates = ratesOf(t);
  v.foot(btn('記一筆', () => editCost(ctx, null), { kind: 'main', icon: 'plus' }));
  if (!all.length) return h('div.trip-nocost', { key: 'none' }, h('div.trip-paper', { 'aria-hidden': 'true' }, h('b', t.title), [62, 44, 74, 38].map((w, i) => h('p', { key: i }, h('i', { style: { width: w + 'px' } }), h('u'), h('i', { style: { width: 30 + i * 5 + 'px' } })))), h('h2', '還沒有花費'), h('p', '誰先付都可以，最後會算好誰該給誰。'), h('button.trip-link', { onclick: () => rateSheet(ctx) }, '用' + curName(home) + '結算，改幣別或匯率'));
  const z = sums(all, home, rates), slips = settle(z.net), spent = all.filter((c) => !c.data.pay), paid = all.filter((c) => c.data.pay);
  return [
    h('header.trip-total', { key: 'sum' }, h('p', '一共花了'), h('strong', h('small', sign(home)), h('span', plain(z.total, home))), h('p.me', '我付了 ', h('b', plain(z.by[app.me] || 0, home)), '，我的份 ', h('b', plain(z.own[app.me] || 0, home)))),
    z.skip.length ? h('button.trip-need', { key: 'need', onclick: () => rateSheet(ctx) }, icon('alert', 17), h('span', z.skip.map(curName).join('、') + '還沒有匯率，先沒算進去'), icon('chevron-right', 15)) : null,
    section('誰該給誰', { key: 'settle', class: 'trip-settle' }, slips.length ? slips.map((x) => slip(ctx, t, x, home)) : h('p.clear', spent.length ? '都結清了。' : '還沒有要分的。'), paid.length ? h('details.trip-paid', { key: 'paid' }, h('summary', '給過的 ' + paid.length + ' 筆'), paid.map((c) => given(ctx, c, home))) : null),
    section('明細', { key: 'list', class: 'trip-bill', more: { label: '匯出', onclick: (e) => out(ctx, t, e.currentTarget) } }, receipt(ctx, t, spent, home, rates)),
    spent.length > 1 ? section('花在哪裡', { key: 'split', class: 'trip-where' }, segmented([['cat', '分類'], ['who', '每個人']], ui.by || 'cat', (k) => { ui.by = k; v.redraw(); }, { label: '怎麼看' }), (ui.by || 'cat') === 'cat' ? bars(CATS.map(([k, label, g]) => ({ k, label, g, n: z.cats[k] || 0 })).filter((x) => x.n), z.total, home) : bars(Object.entries(z.own).filter(([, n]) => n).map(([p, n]) => ({ k: p, p: app.room.person(p), label: call(app, p), n, sub: '付了 ' + plain(z.by[p] || 0, home) })), z.total, home)) : null,
    h('button.trip-link', { key: 'rate', onclick: () => rateSheet(ctx) }, '用' + curName(home) + '結算' + (Object.keys(rates).length ? '，' + Object.entries(rates).map(([k, r]) => '1 ' + curName(k) + '＝' + r).join('，') : ''))
  ];
}
/** 大到小的橫條，同一個顏色：長短就是多少，數字直接寫在旁邊 */
function bars(list, total, home) {
  const top = Math.max(...list.map((x) => x.n), 1);
  return h('ul.trip-bars', { key: 'bars' }, list.sort((a, b) => b.n - a.n).map((x) => h('li', { key: x.k }, x.p ? avatar(x.p, 24) : icon(x.g, 18), h('span.t', { 'data-no-hans': x.p ? '' : undefined }, x.label, x.sub && h('small', x.sub)), h('span.v', plain(x.n, home), h('small', (total ? Math.round(x.n / total * 100) : 0) + '%')), h('span.b', h('i', { style: { width: Math.max(1.5, x.n / top * 100) + '%' } })))));
}
/** 那張長收據。print：存成圖片給大家看的那一張，「我」換成名字，後面多印每個人的份和誰該給誰 */
function receipt(ctx, t, spent, home, rates, print) {
  const { app, s } = ctx, who = print ? (p) => app.room.nameOf(p) : (p) => call(app, p), days = [...new Set(spent.map((c) => c.data.d || 0))]; let sum = 0; for (const c of spent) sum += convert(c.data.amt || 0, c.data.cur || home, home, rates[c.data.cur]) || 0;
  const line = (a, v, small, o) => h(o ? 'button.it' : 'div.it', o || {}, h('span.a', h('span.t', { 'data-no-hans': '' }, a), h('u'), h('span.v', v)), small ? h('small', small) : null);
  return h('div.trip-paper', { class: print && 'print', data: { bill: '' } }, h('b', { 'data-no-hans': '' }, t.title), h('small', datesText(t)), days.map((d) => { const at = d ? dayMs(t, d) : null, page = d ? dayOf(s, t, d) : null; return h('div.day', { key: 'd' + d }, h('h4', d ? (at ? time.date(at) : '第 ' + d + ' 天') + (page?.title ? '，' + page.title : '') : '出發前'), spent.filter((c) => (c.data.d || 0) === d).map((c) => {
    const cur = c.data.cur || home, v = convert(c.data.amt || 0, cur, home, rates[cur]), n = (c.data.who || []).length;
    return line(c.title || cat(c.data.cat)[1], v == null ? sign(cur) + ' ' + plain(c.data.amt || 0, cur) : plain(v, home), who(c.data.by) + '付' + (n > 1 ? '，' + n + ' 個人分' : n === 1 && c.data.who[0] !== c.data.by ? '，' + who(c.data.who[0]) + '的' : '') + (cur !== home ? '，' + sign(cur) + ' ' + plain(c.data.amt || 0, cur) : ''), print ? null : { key: c.id, onclick: () => openCost(ctx, c.id) });
  })); }), h('div.sum', h('span', '合計'), h('span', sign(home) + ' ' + plain(sum, home))), print ? ends() : null);
  function ends() {
    const z = sums(costsOf(s, t), home, rates), slips = settle(z.net), used = Object.entries(rates).filter(([k]) => spent.some((c) => c.data.cur === k));
    return [h('div.day', h('h4', '每個人的份'), [...new Set([...Object.keys(z.own), ...Object.keys(z.by)])].map((p) => line(who(p), plain(z.own[p] || 0, home), '付了 ' + plain(z.by[p] || 0, home)))),
      h('div.day', h('h4', '誰該給誰'), slips.length ? slips.map((x) => line(who(x.from) + ' 給 ' + who(x.to), plain(x.v, home))) : h('p', '都結清了。')), used.length ? h('p.rate', '用' + curName(home) + '結算，' + used.map(([k, r]) => '1 ' + curName(k) + '＝' + r).join('，')) : null];
  }
}
/** 一張轉帳條 */
function slip(ctx, t, x, home) {
  const { app, s } = ctx, mine = x.from === app.me || x.to === app.me;
  const give = app.run(async () => { const p = s.add('cost', { parent: t.id, title: '還錢', pos: s.after(costsOf(s, t)), data: { amt: x.v, cur: home, pay: { from: x.from, to: x.to }, d: todayOf(t, s.now()) || null } }); await p; app.toast('記好了：' + call(app, x.from) + '給了' + call(app, x.to) + ' ' + money(x.v, home), { action: { label: '復原', run: () => s.drop(p.id).catch((e) => app.stage.fail(e)) } }); });
  return h('div.trip-owe', { key: x.from + x.to, class: mine && 'mine' }, h('span.p', avatar(app.room.person(x.from), 36), h('small.so-clip', callName(app, x.from))), h('span.m', h('b', plain(x.v, home)), h('i')), h('span.p', avatar(app.room.person(x.to), 36), h('small.so-clip', callName(app, x.to))), btn('給了', give, { small: true, kind: mine ? 'soft' : undefined, class: 'fit' }));
}
function given(ctx, c, home) {
  const { app, s } = ctx, { from, to } = c.data.pay, ok = marks(c, 'ok').some((m) => m.p === to), may = c.author === app.me || app.lead;
  return h('div.trip-given', { key: c.id }, h('span.x', h('span', call(app, from), ' 給 ', call(app, to), ' ', h('b', money(c.data.amt || 0, c.data.cur || home))), h('small', ok ? call(app, to) + '收到了，' + time.date(c.made) : time.date(c.made))), to === app.me && !ok ? btn('收到了', app.run(() => s.mark(c.id, 'ok', true)), { small: true, class: 'fit' }) : null, may ? iconBtn('x', '這筆沒有給', () => toss(app, c, '拿掉了')) : null);
}

// ---------- 一筆 ----------
export function openCost(ctx, id) {
  const { app, s } = ctx, c = s.get(id), t = ctx.trip; if (!c || !t) return null; const may = c.author === app.me || app.lead; if (c.data.pay) return app.stage.toast(call(app, c.data.pay.from) + '給了' + call(app, c.data.pay.to) + ' ' + money(c.data.amt || 0, c.data.cur || homeOf(t)));
  const l = app.stage.sheet({
    title: c.title || '一筆花費', right: may ? [iconBtn('pencil', '修改', () => { l.close(); editCost(ctx, s.get(id)); }), iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'send', label: '發到聊天', run: () => app.share(c, c.title).catch((x) => app.stage.fail(x)) }, { icon: 'trash', label: '刪掉這筆', bad: true, run: () => { l.close(); toss(app, c); } }]))] : null,
    body: (l) => {
      const x = s.get(id); if (!x) return h('p.so-lead', '這筆剛剛被刪掉了。'); const home = homeOf(t), rates = ratesOf(ctx.trip || t), cur = x.data.cur || home, z = shares(x, home, rates), at = x.data.d && dayMs(t, x.data.d);
      return [h('div.trip-one', h('strong', h('small', sign(cur)), plain(x.data.amt || 0, cur)), cur !== home ? h('p', z ? '換成' + curName(home) + '是 ' + money(z.total, home) + '，1 ' + curName(cur) + '＝' + rates[cur] : '還沒設' + curName(cur) + '的匯率') : null, h('p', [cat(x.data.cat)[1], at && time.date(at) + ' ' + time.weekday(at)].filter(Boolean).join('，'))),
        rows(row({ key: 'by', person: app.room.person(x.data.by), size: 36, title: callName(app, x.data.by), value: '先付了' }), (x.data.who || []).map((p) => { const mine = z?.list.find(([q]) => q === p)?.[1]; return row({ key: p, person: app.room.person(p), size: 36, title: callName(app, p), value: mine == null ? '' : money(mine, home) }); })),
        x.data.receipt && h('div.trip-rcpt', pic(() => blobURL(x.data.receipt), { key: x.data.receipt, onclick: () => app.stage.viewer([{ src: () => blobURL(x.data.receipt), text: x.title }]), alt: '收據' })), x.body && h('p.so-lead', { style: { marginTop: '16px' }, 'data-no-hans': '' }, x.body), h('p.so-note', call(app, x.author) + '記的，' + time.at(x.made))];
    }
  });
  const off = s.on(() => l.redraw()); l.done.then(off); return l;
}
export function editCost(ctx, c) {
  const { app, s } = ctx, t = ctx.trip, home = homeOf(t), D = c?.data, last = costsOf(s, t).filter((x) => !x.data.pay).sort((a, b) => b.made - a.made)[0], all = goers(app, t), cur0 = D?.cur || prefs.peek('travel:cur:' + t.id) || last?.data.cur || home;
  const base = { title: c?.title || '', amt: D ? toText(D.amt, D.cur || home) : '', cur: cur0, rate: ratesOf(t)[cur0] || '', cat: D?.cat || null, by: D?.by || app.me, how: D?.how || 'even', who: D?.who || all, sh: D?.sh || {}, ex: D?.ex ? Object.fromEntries(Object.entries(D.ex).map(([k, v]) => [k, toText(v, home0(D, home))])) : {}, d: D ? D.d ?? null : todayOf(t, s.now()) || null, receipt: D?.receipt || null, body: c?.body || '' };
  let fresh = null;
  const minor = (f) => toMinor(f.amt, f.cur), exact = (f) => f.who.map((p) => toMinor(f.ex[p] || '0', f.cur) ?? 0), gapOf = (f) => (minor(f) ?? 0) - exact(f).reduce((a, b) => a + b, 0);
  const l = form(app, {
    key: 'cost:' + (c?.id || 'new:' + t.id), title: c ? '改這一筆' : '記一筆', base, focus: c ? false : '.trip-amt input',
    fields: (f, _, set) => {
      const v = minor(f), out = f.cur !== home && v != null ? convert(v, f.cur, home, f.rate) : null, people = [...new Set([...app.room.people.map((p) => p.id), ...f.who, f.by])], part = v == null ? null : f.how === 'exact' ? null : shares({ id: c?.id || 'x', data: { amt: v, cur: f.cur, who: f.who, how: f.how, sh: f.sh } }, f.cur, {});
      return [
        h('div.trip-amt', { key: 'amt' }, select(Object.keys(CURS).map((k) => [k, curName(k)]), f.cur, (k) => { set({ cur: k, rate: ratesOf(t)[k] || '' }, true); prefs.set('travel:cur:' + t.id, k); }, { label: '幣別' }), input({ value: f.amt, mode: 'decimal', max: 16, placeholder: '0', label: '多少錢', oninput: (x) => set({ amt: x }, true) })),
        f.cur !== home ? h('div.trip-rate', { key: 'rate' }, h('span', '1 ' + curName(f.cur) + '＝'), input({ value: f.rate, mode: 'decimal', max: 12, label: '匯率', placeholder: '0.21', oninput: (x) => set({ rate: x }, true) }), h('span', curName(home)), h('b', out != null ? money(out, home) : '')) : null,
        field('買了什麼', input({ value: f.title, max: 60, placeholder: '一蘭拉麵', oninput: (x) => set({ title: x }) }), { key: 'title' }),
        h('div.so-fld', { key: 'cat' }, h('div.lb', h('span', '算哪一種')), chips(CATS, f.cat || guess(f.title), (x) => set({ cat: x }, true), { label: '算哪一種' })),
        h('div.so-fld', { key: 'by' }, h('div.lb', h('span', '誰先付的')), pickPeople(app.room, [f.by], (ids) => ids[0] && set({ by: ids[0] }, true), { one: true })),
        h('div.so-fld', { key: 'how' }, h('div.lb', h('span', '怎麼分')), segmented([['even', '平分'], ['share', '照份數'], ['exact', '各自金額']], f.how, (x) => set({ how: x }, true), { label: '怎麼分' }),
          h('div.trip-parts', people.map((p) => { const on = f.who.includes(p), i = f.who.indexOf(p); return h('div', { key: p, class: on && 'on' }, h('button', { role: 'checkbox', 'aria-checked': on, onclick: () => set({ who: on ? f.who.filter((q) => q !== p) : people.filter((q) => q === p || f.who.includes(q)) }, true) }, h('span.so-check', icon('check')), avatar(app.room.person(p), 30), h('span.so-clip', callName(app, p))), !on ? null : f.how === 'share' ? stepper(f.sh[p] ?? 1, (x) => set({ sh: { ...f.sh, [p]: x } }, true), { min: 1, max: 20, label: app.room.nameOf(p) + '幾份' }) : f.how === 'exact' ? input({ key: 'ex' + p + f.cur, value: f.ex[p] || '', mode: 'decimal', max: 14, placeholder: '0', label: app.room.nameOf(p) + '多少', oninput: (x) => set({ ex: { ...f.ex, [p]: x } }, true) }) : null, on && part ? h('small', plain(part.list[i]?.[1] ?? 0, f.cur)) : null); })),
          f.how === 'exact' && v != null && gapOf(f) ? h('p.trip-gap', { key: 'gap' }, gapOf(f) > 0 ? '還有 ' + money(gapOf(f), f.cur) + ' 沒有人分' : '比總額多了 ' + money(-gapOf(f), f.cur)) : null),
        field('哪一天', select([['', '出發前'], ...Array.from({ length: Math.max(dayCount(t), f.d || 0) }, (__, i) => [String(i + 1), dayMs(t, i + 1) ? time.date(dayMs(t, i + 1)) + '（' + time.weekShort(dayMs(t, i + 1)) + '）' : '第 ' + (i + 1) + ' 天'])], f.d || '', (x) => set({ d: +x || null }), { label: '哪一天' }), { key: 'd' }),
        h('div.so-fld', { key: 'rc' }, h('div.lb', h('span', '收據')), fresh || f.receipt ? h('div.trip-rcpt', pic(fresh ? fresh.data : () => blobURL(f.receipt), { key: fresh ? 'f' + fresh.data.length : f.receipt, alt: '收據' }), iconBtn('x', '拿掉收據', () => { fresh = null; set({ receipt: null }, true); l.redraw(); })) : btn('拍收據', app.run(async () => { const [p] = await pickPhotos({ multi: false, side: 1500, bytes: 420000 }); if (p) { fresh = p; l.redraw(); } }), { icon: 'camera', small: true })),
        field('備註', input({ value: f.body, max: 200, placeholder: '含服務費', oninput: (x) => set({ body: x }) }), { key: 'body' })
      ];
    },
    extra: () => (c ? [btn(null, () => { l.forget(); l.close(); toss(app, c); }, { icon: 'trash', kind: 'bad', label: '刪掉這筆', class: 'fit' })] : []),
    save: async (f) => {
      const v = minor(f); if (!v) throw new Error('填一下花了多少錢。'); if (!f.who.length) throw new Error('選一下是誰的份，至少一個人。'); if (f.cur !== home && !rateOf(f.rate)) throw new Error('填一下' + curName(f.cur) + '的匯率，才能一起算。'); if (f.how === 'exact' && gapOf(f)) throw new Error(gapOf(f) > 0 ? '還有 ' + money(gapOf(f), f.cur) + ' 沒有人分。' : '每個人加起來比總額多了 ' + money(-gapOf(f), f.cur) + '。');
      const receipt = fresh ? await putBlob(app.room.id, fresh.data, '收據') : f.receipt, k = f.cat || guess(f.title), data = { amt: v, cur: f.cur, cat: k, by: f.by, how: f.how === 'even' ? null : f.how, who: f.who, sh: f.how === 'share' ? Object.fromEntries(f.who.map((p) => [p, f.sh[p] ?? 1])) : null, ex: f.how === 'exact' ? Object.fromEntries(f.who.map((p, i) => [p, exact(f)[i]])) : null, d: f.d, receipt }, title = f.title.trim() || cat(k)[1];
      if (f.cur !== home && f.rate.trim() !== (ratesOf(ctx.trip)[f.cur] || '')) await s.save(t.id, { data: { ['r_' + f.cur]: f.rate.trim() } }, { force: true });
      if (!c) { await s.add('cost', { parent: t.id, title, body: f.body.trim(), pos: s.after(costsOf(s, t)), data }); return true; }
      return commit(app, c.id, { title: c.title, body: c.body, ...Object.fromEntries(Object.keys(data).map((q) => [q, D[q] ?? null])) }, { title, body: f.body.trim(), ...data }, { title: '買了什麼', amt: '金額', who: '誰的份', by: '誰先付的', cat: '算哪一種', body: '備註', how: '怎麼分', sh: '份數', ex: '各自金額', d: '哪一天', receipt: '收據', cur: '幣別' });
    }
  }); return l;
}
const home0 = (d, home) => d.cur || home;

// ---------- 幣別與匯率 ----------
export function rateSheet(ctx) {
  const { app, s } = ctx, t = ctx.trip, used = [...new Set(costsOf(s, t).map((c) => c.data.cur).filter(Boolean))], f = { cur: homeOf(t), r: { ...ratesOf(t) } }; let more = null;
  const l = app.stage.sheet({
    title: '幣別和匯率', body: (l) => { const list = [...new Set([...used, ...Object.keys(f.r)])].filter((k) => k !== f.cur && CURS[k]); return [
      field('用哪種錢結算', select(Object.keys(CURS).map((k) => [k, curName(k)]), f.cur, (k) => { const by = f.r[k], r = Object.fromEntries(Object.entries(f.r).filter(([q]) => q !== k).map(([q, x]) => [q, turn(x, by)])); r[f.cur] = turn('1', by); f.r = r; f.cur = k; l.redraw(); }, { label: '用哪種錢結算' })),
      list.map((k) => h('div.trip-rate', { key: k }, h('span', '1 ' + curName(k) + '＝'), input({ value: f.r[k] || '', mode: 'decimal', max: 12, label: curName(k) + '的匯率', placeholder: '0.21', oninput: (x) => { f.r[k] = x; } }), h('span', curName(f.cur)))),
      h('div.so-fld', { key: 'more' }, more ? select([['', '選一種'], ...Object.keys(CURS).filter((k) => k !== f.cur && !list.includes(k)).map((k) => [k, curName(k)])], '', (k) => { if (k) f.r[k] = ''; more = null; l.redraw(); }, { label: '再加一種幣別' }) : btn('再加一種幣別', () => { more = true; l.redraw(); }, { icon: 'plus', small: true })),
      h('p.so-note', '照刷卡或換錢那天的匯率填就好，隨時可以改，全部會重算。')
    ]; },
    foot: [btn('儲存', app.run(async () => {
      const now = ratesOf(ctx.trip), data = { cur: f.cur }; for (const k of new Set([...Object.keys(now), ...Object.keys(f.r)])) { const x = (f.r[k] || '').trim(); if (x && !rateOf(x)) throw new Error(curName(k) + '的匯率看不懂，填一個數字。'); if ((now[k] || '') !== x) data['r_' + k] = k === f.cur ? null : x || null; }
      await s.save(t.id, { data }, { force: true }); l.close();
    }), { kind: 'main' })]
  });
}
/** 換結算幣別時，舊匯率跟著換算：x（對舊的）÷ by（新的對舊的） */
const turn = (x, by) => { const a = +x, b = +by; return a > 0 && b > 0 ? String(+(a / b).toPrecision(6)) : ''; };

// ---------- 匯出 ----------
const cell = (x) => { const q = String(x ?? ''); return '"' + (/^[=+\-@\t]/.test(q) && !/^-?[\d.]+$/.test(q) ? "'" + q : q).replace(/"/g, '""') + '"'; };   // 開頭是 = + - @ 的字，試算表會當成公式
export function csvOf(app, t) {
  const s = app.store, home = homeOf(t), rates = ratesOf(t), all = costsOf(s, t).sort(byDay), who = [...new Set(all.flatMap((c) => (c.data.pay ? [c.data.pay.from, c.data.pay.to] : [c.data.by, ...(c.data.who || [])])))];
  const num = (v, cur) => (v == null ? '' : (v / 10 ** digits(cur)).toFixed(digits(cur))), out = [['日期', '項目', '分類', '金額', '幣別', curName(home), '誰付的', ...who.map((p) => app.room.nameOf(p) + '的份'), '備註']];
  for (const c of all) { const at = c.data.d && dayMs(t, c.data.d), cur = c.data.cur || home, z = c.data.pay ? null : shares(c, home, rates); out.push([at ? time.dayKey(at) : c.data.d ? '第 ' + c.data.d + ' 天' : '', c.data.pay ? app.room.nameOf(c.data.pay.from) + '給' + app.room.nameOf(c.data.pay.to) : c.title, c.data.pay ? '還錢' : cat(c.data.cat)[1], num(c.data.amt, cur), cur, num(convert(c.data.amt || 0, cur, home, rates[cur]), home), app.room.nameOf(c.data.pay?.from || c.data.by), ...who.map((p) => num(z?.list.find(([q]) => q === p)?.[1], home)), c.body]); }
  return '\ufeff' + out.map((r) => r.map(cell).join(',')).join('\r\n');
}
function textOf(app, t) {
  const s = app.store, home = homeOf(t), rates = ratesOf(t), all = costsOf(s, t).sort(byDay), z = sums(all, home, rates), slips = settle(z.net), out = [t.title + '，一共花了 ' + money(z.total, home), ''];
  for (const c of all.filter((x) => !x.data.pay)) { const cur = c.data.cur || home; out.push(c.title + ' ' + money(c.data.amt || 0, cur) + '，' + app.room.nameOf(c.data.by) + '付'); } out.push('', ...Object.keys(z.own).map((p) => app.room.nameOf(p) + '：付了 ' + money(z.by[p] || 0, home) + '，該付 ' + money(z.own[p] || 0, home)));
  if (slips.length) out.push('', ...slips.map((x) => app.room.nameOf(x.from) + '給' + app.room.nameOf(x.to) + ' ' + money(x.v, home))); return out.join('\n');
}
function out(ctx, t, at) {
  const { app, v } = ctx; app.stage.menu(at, [
    { icon: 'copy', label: '複製成文字', run: async () => app.toast(await copy(textOf(app, t)) ? '複製好了' : '沒有複製成功，再點一次。') },
    { icon: 'table', label: '存成表格', run: () => save(csvOf(app, t), t.title + '的花費.csv', 'text/csv').catch((e) => app.stage.fail(e)) },
    { icon: 'image', label: '存成圖片', run: async () => {
      app.toast('正在畫…', { ms: 9000 }); const box = h('div.trip-offpage', { 'aria-hidden': 'true' }, receipt(ctx, t, costsOf(ctx.s, t).filter((c) => !c.data.pay).sort(byDay), homeOf(t), ratesOf(t), true)); v.el.append(box);
      try { const b = await snap(box.firstChild, { scale: 3, bg: '#E8E2D6', pad: 22 }); app.toast('畫好了'); await save(b, t.title + '的花費.png', 'image/png'); } catch (e) { app.stage.fail(e); } finally { box.remove(); }   // lint-ok 內容美術：桌面的顏色
    } }
  ]);
}

