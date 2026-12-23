// 花費那一折：誰該給誰、花在哪裡、一筆一筆的帳。數字都是 travel-split.mjs 用整數算的。
import { h, icon, btn, chips, field, input, select, segmented, time, avatar } from '../social/kit.mjs';
import { MONEY, digits, money, settle, shares, toMinor } from './travel-split.mjs';
import { pickPeople } from './parts.mjs';

// 分類照固定的順序配色，不會因為花多花少換顏色
export const CATS = [['stay', '住宿', 'bed'], ['move', '交通', 'train'], ['eat', '吃的', 'utensils'], ['fun', '門票', 'ticket'], ['shop', '買東西', 'shopping-bag'], ['other', '其他', 'coins']];
const catOf = (k) => CATS.find((c) => c[0] === k) || CATS[5], unit = (cur) => 10 ** digits(cur);
const mainOf = (trip) => trip.data.cur || 'TWD', books = (t) => settle(t.s.list('cost', { parent: t.id }), { main: mainOf(t.trip), rates: t.trip.data.rates || {} });

export function costPage(t) {
  const { app, s, name } = t, trip = t.trip, main = mainOf(trip), costs = s.list('cost', { parent: t.id }), all = books(t), b = all[0], alone = t.crew.length < 2, me = app.me;
  if (!costs.length) return h('div.tv-cost', { key: 'cost' }, h('header.tv-ph', h('h2', '花費')), h('div.tv-zero', receipt(), h('p', '還沒有記帳')), !t.lock && h('button.tv-set', { onclick: () => ledgerSetup(t) }, icon('wallet', 16), '匯率與預算'));
  const spent = costs.filter((x) => !x.data.pay), mine = b.owed.get(me) || 0, moves = all.flatMap((k) => k.moves.map((m) => ({ ...m, cur: k.cur }))).sort((x, y) => (y.from === me || y.to === me) - (x.from === me || x.to === me)), budget = trip.data.budget || 0;
  const days = new Map(); for (const x of [...costs].sort((x, y) => ((x.data.day || '') < (y.data.day || '') ? 1 : (x.data.day || '') > (y.data.day || '') ? -1 : y.made - x.made))) { const k = x.data.day || ''; if (!days.has(k)) days.set(k, []); days.get(k).push(x); }
  const parts = CATS.map(([k, label, glyph]) => ({ k, label, glyph, v: b.cats[k] || 0 })).filter((x) => x.v);
  const row = (x) => { const d = x.data, cur = d.cur || main, cat = catOf(d.cat), who = d.for || [], rate = trip.data.rates?.[cur];
    return h('button.tv-bill', { key: x.id, onclick: () => addCost(t, x), class: d.pay && 'pay' }, h('i', { class: 'c-' + (d.pay ? 'pay' : cat[0]) }, icon(d.pay ? 'handshake' : cat[2], 17)), h('span', h('b.so-clip', { 'data-no-hans': '' }, d.pay ? name(d.by) + ' 還給 ' + name(who[0]) : x.title || cat[1]), !d.pay && h('small.so-clip', { 'data-no-hans': '' }, name(d.by) + ' 先付' + (who.length === 1 ? '・' + name(who[0]) + ' 的' : who.length < t.crew.length ? '・' + who.length + ' 人分' : ''))),
      h('em', h('b', money(d.amt, cur)), cur !== main && rate ? h('small', '≈ ' + money(Math.round((d.amt / unit(cur)) * rate * unit(main)), main)) : null)); };
  return h('div.tv-cost', { key: 'cost' }, h('header.tv-ph', h('h2', '花費'), h('small', spent.length + ' 筆')),
    !alone && h('div.tv-owe', { key: 'owe' }, moves.length ? moves.slice(0, 6).map((m) => { const mine2 = m.from === me || m.to === me; return h('div', { key: m.from + m.to + m.cur, class: mine2 && 'me' }, h('p', h('bdi', { 'data-no-hans': '' }, name(m.from)), ' 給 ', h('bdi', { 'data-no-hans': '' }, name(m.to))), h('b.so-num', money(m.amt, m.cur)), !t.lock && btn('已還', () => paid(t, m), { small: true, kind: mine2 ? 'soft' : 'ghost' })); }) : h('p.even', icon('circle-check', 20), '目前互不相欠')),
    h('div.tv-sum', { key: 'sum' }, h('div', h('small', '總共'), h('b.so-num', money(b.total, main))), !alone && h('div', h('small', '我的份'), h('b.so-num', money(mine, main)))),
    budget ? h('div.tv-budget', { key: 'budget', role: 'img', 'aria-label': '預算 ' + money(budget, main) + '，用了 ' + Math.round((b.total / budget) * 100) + '%' }, h('span', { class: b.total > budget && 'over' }, h('i', { style: { width: Math.min(100, (b.total / budget) * 100) + '%' } })), h('small', b.total > budget ? '超出 ' + money(b.total - budget, main) : '還剩 ' + money(budget - b.total, main))) : null,
    parts.length > 1 ? h('div.tv-cats', { key: 'cats' }, h('div.bar', { 'aria-hidden': 'true' }, parts.map((x) => h('i', { key: x.k, class: 'c-' + x.k, style: { flexGrow: x.v } }))), h('ul', parts.map((x) => h('li', { key: x.k }, h('i', { class: 'c-' + x.k }), h('span', x.label), h('b.so-num', money(x.v, main)))))) : null,
    all.slice(1).filter((k) => k.total).map((k) => h('button.tv-rate', { key: 'r' + k.cur, onclick: () => ledgerSetup(t), disabled: t.lock }, icon('circle-alert', 16), h('span', money(k.total, k.cur) + ' 另外算'), !t.lock && h('b', '填匯率'))),
    [...days].map(([day, list]) => h('section.tv-dayb', { key: 'd' + day }, h('h3', day ? t.label(day) : '其他'), list.map(row))));
}
const receipt = () => h('div.tv-receipt', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i.w'));

/** 已經還了：記成一筆「還錢」，不算花費 */
async function paid(t, m) {
  const { app, name } = t; if (!await app.stage.confirm({ title: name(m.from) + '已經還了？', text: name(m.from) + ' 給 ' + name(m.to) + ' ' + money(m.amt, m.cur), ok: '記下來' })) return;
  const p = t.s.add('cost', { parent: t.id, title: '還錢', data: { amt: m.amt, cur: m.cur, by: m.from, for: [m.to], pay: true, cat: null, day: time.dayKey() } }); p.catch(t.fail);
  app.toast('記下來了', { action: { label: '復原', run: () => p.then(() => t.s.drop(p.id)).catch(t.fail) } });
}

/** 記一筆，或改一筆 */
export async function addCost(t, x) {
  const { app, s, name } = t, trip = t.trip, main = mainOf(trip), d = x?.data || {}, crew = t.crew, today = time.dayKey(), days = t.days; if (x && t.lock) return;
  const old = s.list('cost', { parent: t.id, where: (y) => !y.data.pay }).sort((a, b) => b.made - a.made)[0], cur0 = d.cur || old?.data.cur || main;
  const f = { cur: cur0, amt: d.amt ? String(d.amt / unit(cur0)) : '', title: x?.title || '', cat: d.cat || 'eat', by: d.by || app.me, who: d.for || crew, how: d.split ? 'own' : 'even', own: Object.fromEntries(Object.entries(d.split || {}).map(([k, v]) => [k, String(v / unit(cur0))])), day: x ? d.day || '' : days.includes(today) ? today : days.includes(t.v.day) ? t.v.day : days[0] || '' }; let err = '';
  if (d.pay) { const l = app.stage.sheet({ title: '還錢', body: [h('p.so-lead', name(d.by) + ' 給 ' + name(d.for[0]) + ' ' + money(d.amt, cur0))], foot: [btn('刪除', app.run(async () => { await s.drop(x.id); l.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(t.fail) } }); }), { kind: 'bad' })] }); return; }
  const people = app.room.people.filter((p) => crew.includes(p.id) || f.who.includes(p.id) || p.id === f.by), curs = [...new Set([main, cur0, ...Object.keys(trip.data.rates || {}), ...Object.keys(MONEY)])];
  const total = () => toMinor(f.amt, f.cur), split = () => Object.fromEntries(f.who.map((p) => [p, toMinor(f.own[p] || '0', f.cur) || 0])), left = () => (total() || 0) - Object.values(split()).reduce((a, b) => a + b, 0);
  const save = async () => {
    const amt = total(); err = !amt ? '還沒填金額' : !f.who.length ? '還沒選誰的' : f.how === 'own' && left() ? (left() > 0 ? '還差 ' : '多了 ') + money(Math.abs(left()), f.cur) : ''; if (err) { l.redraw(); return; }
    const data = { amt, cur: f.cur, by: f.by, for: f.who, split: f.how === 'own' && f.who.length > 1 ? split() : null, cat: f.cat, day: f.day || null }, title = f.title.replace(/\s+/g, ' ').trim();
    if (x) { await s.save(x.id, { title, data }); l.close(); return; } s.add('cost', { parent: t.id, title, data }).catch(t.fail); l.close();
    if (f.cur !== main && !trip.data.rates?.[f.cur]) app.toast(MONEY[f.cur][1] + '還沒填匯率', { action: { label: '填匯率', run: () => ledgerSetup(t) } });
  };
  const l = app.stage.sheet({ title: x ? '編輯花費' : '記一筆', focus: x ? false : '.tv-amt input', right: x && (app.lead || x.author === app.me) ? h('button.so-ib', { 'aria-label': '刪除', onclick: app.run(async () => { l.close(); await s.drop(x.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(t.fail) } }); }) }, icon('trash')) : null, body: () => {
    const amt = total(), each = amt && f.how === 'even' && f.who.length > 1 ? [...shares({ id: x?.id || '', data: { amt, for: f.who } }).values()] : null;
    return [h('div.tv-amt', { key: 'amt', class: err && !amt && 'bad' }, h('button', { onclick: async () => { const r = await app.stage.choose({ title: '幣別', value: f.cur, items: curs.map((c) => ({ id: c, title: MONEY[c]?.[1] || c, sub: c })) }); if (r) { f.cur = r; l.redraw(); } }, 'aria-label': '幣別 ' + (MONEY[f.cur]?.[1] || f.cur) }, h('b', MONEY[f.cur]?.[0] || f.cur), icon('chevron-down', 15)), input({ value: f.amt, max: 14, mode: 'decimal', placeholder: '0', label: '金額', raw: true, oninput: (v) => { f.amt = v; err = ''; l.redraw(); } })),
      err && h('p.tv-err', { key: 'err', role: 'alert' }, err),
      chips(CATS.map(([k, label, glyph]) => [k, label, glyph]), f.cat, (k) => { f.cat = k; l.redraw(); }, { label: '分類', line: true }),
      h('div.tv-two', { key: 'what' }, field('項目', input({ value: f.title, max: 60, placeholder: catOf(f.cat)[1], oninput: (v) => { f.title = v; } })), days.length ? field('哪天', select([...days.map((k) => [k, t.label(k)]), ['', '其他']], f.day, (v) => { f.day = v; }, { label: '哪天' })) : null),
      people.length > 1 && h('div.so-fld', { key: 'by' }, h('div.lb', '誰先付'), pickPeople(app.room, [f.by], (v) => { if (v[0]) f.by = v[0]; l.redraw(); }, { one: true, people })),
      people.length > 1 && h('div.so-fld', { key: 'for' }, h('div.lb', '算誰的', each && h('i', '每人 ' + money(Math.max(...each), f.cur))), pickPeople(app.room, f.who, (v) => { f.who = v; err = ''; l.redraw(); }, { people })),
      f.who.length > 1 && segmented([['even', '平分'], ['own', '各自的金額']], f.how, (v) => { f.how = v; err = ''; if (v === 'own' && amt && !f.who.some((p) => f.own[p])) { const e = shares({ id: x?.id || '', data: { amt, for: f.who } }); f.own = Object.fromEntries([...e].map(([p, n]) => [p, String(n / unit(f.cur))])); } l.redraw(); }, { name: 'tv-split', label: '怎麼分' }),
      f.who.length > 1 && f.how === 'own' && h('div.tv-own', { key: 'own' }, f.who.map((p) => h('label', { key: p }, avatar(app.room.person(p), 28), h('span.so-clip', { 'data-no-hans': '' }, name(p)), input({ value: f.own[p] || '', mode: 'decimal', max: 14, placeholder: '0', raw: true, label: name(p) + ' 的金額', oninput: (v) => { f.own[p] = v; err = ''; l.redraw(); } }))), h('p', { class: left() && 'bad' }, left() ? (left() > 0 ? '還差 ' : '多了 ') + money(Math.abs(left()), f.cur) : '剛好'))];
  }, foot: [btn(x ? '儲存' : '記下來', app.run(() => save()), { kind: 'main', block: true })] });
  await l.done;
}

/** 主要幣別、匯率（自己填）、預算 */
export async function ledgerSetup(t) {
  const { app, s } = t, trip = t.trip, d = trip.data; let main = mainOf(trip), budget = d.budget ? String(d.budget / unit(main)) : ''; const rates = Object.fromEntries(Object.entries(d.rates || {}).map(([k, v]) => [k, String(v)]));
  for (const x of s.list('cost', { parent: t.id })) if (x.data.cur && x.data.cur !== main && !(x.data.cur in rates)) rates[x.data.cur] = '';
  const codes = Object.keys(MONEY);
  const l = app.stage.sheet({ title: '匯率與預算', body: () => [
    h('div.tv-two', { key: 'main' }, field('主要幣別', select(codes.map((c) => [c, MONEY[c][1]]), main, (v) => { main = v; delete rates[v]; l.redraw(); }, { label: '主要幣別' })), field('預算', input({ value: budget, mode: 'decimal', max: 14, placeholder: '不設定', raw: true, oninput: (v) => { budget = v; } }))),
    h('div.so-fld', { key: 'rates' }, h('div.lb', '匯率'), h('div.tv-rates', Object.keys(rates).map((c) => h('label', { key: c }, h('span', '1 ' + MONEY[c][1] + ' ＝'), input({ value: rates[c], mode: 'decimal', max: 14, placeholder: '0', raw: true, label: MONEY[c][1] + '的匯率', oninput: (v) => { rates[c] = v; } }), h('small', MONEY[main][1]), h('button', { 'aria-label': '拿掉' + MONEY[c][1], onclick: () => { delete rates[c]; l.redraw(); } }, icon('x', 16)))),
      h('button.add', { key: 'add', onclick: async () => { const r = await app.stage.choose({ title: '加幣別', items: codes.filter((c) => c !== main && !(c in rates)).map((c) => ({ id: c, title: MONEY[c][1], sub: c })) }); if (r) { rates[r] = ''; l.redraw(); } } }, icon('plus', 17), '加幣別')))
  ], foot: [btn('儲存', app.run(async () => {
    const r = {}; for (const [c, v] of Object.entries(rates)) { const n = Number(String(v).normalize('NFKC').replace(/,/g, '')); if (v && !(n > 0)) { app.toast(MONEY[c][1] + '的匯率要是數字'); return; } if (n > 0) r[c] = n; }
    const b = budget.trim() ? toMinor(budget, main) : null; if (budget.trim() && !b) { app.toast('預算要是數字'); return; }
    await s.save(trip.id, { data: { cur: main, rates: Object.keys(r).length ? r : null, budget: b } }); l.close();
  }), { kind: 'main', block: true })] });
  await l.done;
}
