// 一件周邊：看的頁面、改的表單、最快的加法（拍一張、寫名字、放進來）。沒網路也能加，連上了自己補送。
import { h, btn, icon, iconBtn, field, input, area, select, segmented, stepper, pic, waiting, broken, css } from '../../social/kit.mjs';
import * as time from '../../social/time.mjs';
import { rpc, uid, prefs, uuid } from '../../social/net.mjs';
import { pickPhotos, mediaURL } from '../../social/media.mjs';
import { shareCard } from '../../social/share.mjs';
import { go } from '../../social/go.mjs';
import { open, follow } from './store.mjs';
import { TYPES, typeName, thing, drawThing, sizeOf } from './things.mjs';
import { art, looks, peep } from './parts.mjs';
import { CURS, money, parse, plain, total, owed } from './money.mjs';
import { face, hue } from './plate.mjs';
import { photoGrid } from './oshiform.mjs';

/** 狀態 → [名字, 圖示] */
export const STATES = { own: ['已入手', 'check'], pre: ['預購中', 'hourglass'], way: ['在路上', 'package'], want: ['求購', 'search'], sell: ['想出', 'tag'] };
const LAST = 'goods:last', look = () => css(import.meta.url, '../goods.css'), dayText = (d) => time.date(time.fromKey(d));
/** 沒寫名字的時候用的：角色加種類 */
export const autoName = (b, x) => [b.charaOf(x), typeName(x.type)].filter(Boolean).join(' ');
/** 常寫的字，給輸入框當建議 */
const often = (b, key, n = 40) => { const m = new Map(); for (const x of b.goodsList) if (x[key]) m.set(x[key], (m.get(x[key]) || 0) + 1); if (key === 'work') for (const o of b.oshiList) if (o.work) m.set(o.work, (m.get(o.work) || 0) + 1); return [...m].sort((p, q) => q[1] - p[1]).slice(0, n).map((x) => x[0]); };
/** 有建議的輸入框 */
export function hint(b, key, o) { const id = 'dg-of-' + key; return [h('input.so-in1', { key: 'in', list: id, value: o.value || '', maxlength: o.max, placeholder: o.placeholder, autocomplete: 'off', 'aria-label': o.label, oninput: (e) => o.oninput(e.currentTarget.value) }), h('datalist', { key: 'of', id }, often(b, key).map((t) => h('option', { value: t })))]; }
const box = (name, kids, o = {}) => h('div.so-fld', { key: o.key || name, class: o.class }, h('span.lb', h('span', name), o.note && h('i', o.note)), kids);

/** 是誰的：圖鑑裡的人排在前面，其他人寫名字 */
export function who(stage, b, x, put) {
  const n = new Map(); for (const g of b.goodsList) if (g.oshi) n.set(g.oshi, (n.get(g.oshi) || 0) + 1); const all = [...b.oshiList].sort((p, q) => (n.get(q.id) || 0) - (n.get(p.id) || 0)), on = x.oshi && b.oshi.get(x.oshi), some = all.slice(0, 16); if (on && !some.includes(on)) some.unshift(on);
  return h('div.dg-who', { key: 'who', role: 'radiogroup', 'aria-label': '是誰的', ref: peep }, some.map((o) => h('button.dg-hue', { key: o.id, role: 'radio', style: hue(o), 'aria-checked': x.oshi === o.id, onclick: () => put(x.oshi === o.id ? { oshi: null } : { oshi: o.id, chara: '', work: x.work || o.work || '' }) }, face(o, { c: 's', key: 'f' + (o.cover || '') }), h('span.so-clip', { 'data-no-hans': '' }, o.name))),
    h('button.typed', { key: 'typed', role: 'radio', 'aria-checked': !x.oshi && !!x.chara, onclick: async () => { const t = await stage.ask({ title: '角色或人的名字', value: x.chara || '', max: 40, ok: '好' }); if (t == null) return; const o = b.oshiList.find((y) => y.name === t); put(o ? { oshi: o.id, chara: '', work: x.work || o.work || '' } : { oshi: null, chara: t }); } }, h('i', icon('pencil', 18)), h('span.so-clip', { 'data-no-hans': '' }, (!x.oshi && x.chara) || (some.length ? '別人' : '寫名字'))));
}
/** 種類：每一種畫一個小樣子 */
export const kinds = (value, fn, c, { only, ...o } = {}) => looks([...(only ? [['', '全部']] : []), ...Object.entries(TYPES).filter(([k]) => !only || only.includes(k)).map(([k, t]) => [k, t[0]])], value, fn, (k) => art(50, 50, 'kind' + k + (c || ''), (g, w, hh) => { if (!k) { for (const [t, x, y, z] of [['stand', 30, 23, .27], ['key', 41, 28, .25], ['badge', 18, 33, .29]]) { g.save(); g.translate(x, y); g.scale(z, z); drawThing(g, t, null, { hue: c || '#9DB0C8', label: '' }); g.restore(); } return; } const s = sizeOf(k, null), z = Math.min((w - 6) / s.w, (hh - 6) / s.h); g.translate(w / 2, hh / 2); g.scale(z, z); drawThing(g, k, null, { hue: c || '#9DB0C8', label: '' }); }), { label: '種類', ...o });
export const priceRow = (x, put, { bad, name = '價格', key = 'price', at = 'priceText', cur = true } = {}) => box(name, [h('div.dg-price', { class: !cur && 'one' }, input({ key: 'p', value: x[at], mode: 'decimal', max: 14, placeholder: '0', label: name, oninput: (t) => put({ [at]: t }) }), cur && select(Object.entries(CURS).map(([k, c]) => [k, c[0]]), x.cur, (c) => put({ cur: c }), { label: '幣別', key: 'c' })), bad && h('p.err', { role: 'alert' }, bad)], { key });
const phase = (value, fn) => segmented(Object.entries(STATES).map(([k, s]) => [k, s[0]]), value, fn, { name: 'phase', label: '狀態' });
const BADSUM = '只能填數字，例如 1280。';

// ---------- 看一件 ----------
export async function itemPage(stage, o) {
  await look(); const theirs = o.user && o.user !== uid() ? o.user : null;
  return stage.push((v) => {
    let b = null, got = null, error = null; v.el.classList.add('dg-page', 'dg-plate', 'dg-item'); v.body.addEventListener('scroll', () => v.el.classList.toggle('dg-down', v.body.scrollTop > 330), { passive: true }); const own = () => b?.item(o.id) || null, it = () => own() || got?.row || o.row || null, colour = (x) => (own() ? b.hueOf(x) : x.hue) || undefined;
    const bar = () => { const x = it(); if (x) for (const [k, c] of Object.entries(hue({ hue: colour(x) || '#8EA5BF' }))) v.el.style.setProperty(k, c); v.title(x ? x.name : '周邊'); v.right(...(own() && !x.waiting ? [iconBtn('pencil', '改這一件', () => editItem(stage, b, { row: own() })), iconBtn('more', '更多', (e) => more(e.currentTarget))] : x && !x.waiting ? [iconBtn('more', '更多', (e) => more(e.currentTarget))] : [])); foot(); v.redraw(); };
    const read = async () => { error = null; try { if (!theirs && !b) { b = await open(); follow(v, b, () => { if (own()) bar(); else if (!got) v.close(); }); } if (!own()) got = await rpc('goods_one', { p_id: o.id }); } catch (e) { error = e; } if (v.alive) bar(); };
    const save = (patch, say, undo) => stage.run(async () => { const was = own(); await b.putGoods([{ id: was.id, ...patch }]); stage.toast(say, { action: { label: '復原', run: stage.run(() => b.putGoods([{ id: was.id, ...undo }])) } }); }), pay = () => save({ paid: time.dayKey() }, '尾款記在今天', { paid: null });
    const foot = () => { const x = own(); if (!x || x.waiting || !['pre', 'way', 'want'].includes(x.state)) { v.foot(null); return; } const got1 = save({ state: 'own', ...(x.eta ? { eta: null } : {}) }, '放進已入手', { state: x.state, eta: x.eta || null }), due = owed(x); v.foot(...(x.state === 'want' ? [btn('買到了', () => editItem(stage, b, { row: x, set: { state: 'own', bought: x.bought || time.dayKey() } }), { kind: 'main', icon: 'check' })] : due ? [btn('付了尾款', pay(), { kind: 'main', icon: 'wallet' }), btn('到了', got1, { icon: 'package' })] : [btn('到了', got1, { kind: 'main', icon: 'check' })])); };
    const more = (a) => { const x = it(), mine = !!own(); stage.menu(a, mine ? [{ icon: 'copy', label: '再記一件一樣的', run: stage.run(async () => { const { made, slot, suite, fav, ...same } = x; void made; void slot; void suite; void fav; const [r] = await b.putGoods([{ ...same, id: uuid() }]); stage.toast('多了一件', { action: { label: '改一下', run: () => editItem(stage, b, { row: r }) } }); }) }, { icon: 'star', label: x.fav ? '不放在最前面' : '放在最前面', run: stage.run(() => b.putGoods([{ id: x.id, fav: !x.fav }])) }, ['own', 'want', 'sell'].includes(x.state) && { icon: 'send', label: '傳給朋友', sub: '不會附上價格', run: stage.run(() => shareCard(stage, { t: 'goods', id: x.id }, x.name)) }, x.state === 'own' && x.photos?.length > 0 && ['badge', 'key', 'stand', 'plush', 'board'].includes(x.type) && { icon: 'shopping-bag', label: '別到痛包上', run: stage.run(() => pinUp(stage, b, x)) }, '-', { icon: 'trash', label: '刪掉', bad: true, run: stage.run(async () => { await b.drop('goods', [x.id]); stage.toast(x.price ? '刪掉了，這筆花費也一起拿掉' : '刪掉了', { action: { label: '復原', run: stage.run(() => b.drop('goods', [x.id], true)) } }); if (stage.views.length < 2 && !stage.embedded) await go(stage, 'goods', {}); if (v.alive) v.close(); }) }].filter(Boolean) : [{ icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { kind: 'user', ref: theirs || got?.user, user: theirs || got?.user, name: got?.name }) }]); };
    bar(); read();
    v.draw(() => {
      const x = it(); if (!x) return error ? broken(error, read) : waiting(); const mine = !!own(), oshi = x.oshi && (mine ? b.oshi.get(x.oshi) : null), name = oshi?.name || x.chara, suite = mine && x.suite && b.suites.get(x.suite), left = mine ? owed(x) : 0, pics = x.photos || [], line = (k, val, act) => val && h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, act ? h('button', { onclick: act }, val, icon('chevron-right', 15)) : val));
      return [h('div.dg-podium', { key: 'top' }, h(pics.length ? 'button' : 'span', { 'aria-label': pics.length ? '看照片' : undefined, onclick: pics.length ? () => stage.viewer(pics.map((id) => ({ src: () => (id.startsWith('data:') ? id : mediaURL(id)) }))) : undefined }, thing({ ...x, hue: colour(x) }, { key: 'big', box: 246, u: 3 }))),
        h('div.dg-tag', { key: 'tag' }, h('h2', { 'data-no-hans': '' }, x.name), x.waiting && h('p.dg-wait', { role: 'status' }, icon('cloud-off', 15), h('span', x.bad || '還沒送出去，連上網路會自己補'), h('button.so-tb', { onclick: () => (x.bad ? stage.confirm({ title: '不留這一件？', text: x.bad, ok: '拿掉', danger: true }).then((ok) => { if (ok) { b.unqueue(x.id); v.close(); } }) : b.flush()) }, x.bad ? '拿掉' : '再試一次')),
          h('dl.dg-facts', line('狀態', x.state && x.state !== 'own' ? STATES[x.state][0] + (x.eta && ['pre', 'way'].includes(x.state) ? '，' + dayText(x.eta) + '到' : '') : null), line('角色', name, oshi && (() => go(stage, 'oshi', { id: oshi.id }))), line('作品', x.work), line('系列', x.series), line('種類', typeName(x.type) + (x.qty > 1 ? '，' + x.qty + ' 個' : '')), line('價格', x.price != null ? money(x.price, x.cur) + (x.qty > 1 ? '，共 ' + money(total(x), x.cur) : '') : null), line('購入', x.bought && time.fullDate(time.fromKey(x.bought))), line('店家', x.shop), line('放在', x.spot), line('一套', suite && suite.name, suite && (() => go(stage, 'goods', { tab: 'sets', suite: suite.id })))),
          mine && x.deposit != null && h('div.dg-slip', { key: 'slip' }, h('div', h('span', '訂金', x.bought && h('small', dayText(x.bought))), h('b', money(x.deposit, x.cur))), h('div', { class: left > 0 && 'due' }, h('span', '尾款', h('small', x.paid ? dayText(x.paid) + '付清' : x.due ? dayText(x.due) + '前' : '還沒訂期限')), h('b', money(total(x) - x.deposit, x.cur)))),
          x.note && h('p.dg-note', { key: 'note', 'data-no-hans': '' }, x.note)),
        pics.length > 1 && h('div.dg-contact.few', { key: 'pics' }, pics.map((id, i) => pic(() => (id.startsWith('data:') ? id : mediaURL(id)), { key: id.slice(-40), alt: '第 ' + (i + 1) + ' 張照片', onclick: () => stage.viewer(pics.map((y) => ({ src: () => (y.startsWith('data:') ? y : mediaURL(y)) })), i) }))),
        error && !mine && !got && h('p.so-note', { key: 'err' }, '這一件沒有載到，等一下再打開。')];
    });
  });
}
/** 別到最近的那個痛包（沒有就做一個新的） */
async function pinUp(stage, b, x) {
  const [{ begin, editPage }, { fromGoods }] = await Promise.all([import('../vault.mjs'), import('./bag.mjs')]), page = b.pageList.filter((p) => p.kind === 'bag').sort((p, q) => (p.at < q.at ? 1 : -1))[0], start = (ed) => ed.add(fromGoods(ed, { ...x, hue: b.hueOf(x) })); if (page) editPage(stage, 'bag', { id: page.id, start }); else begin(stage, 'bag', { start });
}

// ---------- 改一件（每一欄都在） ----------
const blank = () => ({ id: uuid(), name: '', type: 'badge', oshi: null, chara: '', work: '', series: '', qty: 1, price: null, cur: 'TWD', deposit: null, bought: null, due: null, paid: null, eta: null, shop: '', state: 'own', spot: '', note: '', photos: [], suite: null, slot: null, fav: false });
/** o：{ row 舊的, set 順便改, start 新的從這裡開始 }。回傳存好的那一列 */
export async function editItem(stage, b, o = {}) {
  await look(); const last = prefs.peek(LAST) || {}, was = { ...blank(), ...(o.row || { type: last.type || 'badge', cur: last.cur || b.desk.base || 'TWD', bought: time.dayKey() }), ...o.start, ...o.set }, x = { ...was, photos: [...(was.photos || [])], priceText: plain(was.price, was.cur), depText: plain(was.deposit, was.cur) }; let first = JSON.stringify(x), touched = !!o.set;
  const v = stage.push((v) => {
    let bad = {}, done = false; v.el.classList.add('dg-page', 'dg-plate', 'dg-form', 'dg-item'); v.title(o.row ? '改這一件' : '加一件'); const put = (p, draw = true) => { Object.assign(x, p); for (const k in p) if (bad[k]) bad = {}; if (draw) v.redraw(); }, pre = () => ['pre', 'way'].includes(x.state);
    v.guard(async () => done || JSON.stringify(x) === first && !touched || stage.confirm({ title: '不存就離開？', text: '剛剛寫的不會留下。', ok: '離開', cancel: '留下來', danger: true }));
    v.foot(btn('存好', stage.run(async () => {
      const price = parse(x.priceText, x.cur), dep = parse(x.depText, x.cur); bad = {}; if (Number.isNaN(price)) bad.priceText = BADSUM; if (pre() || x.deposit != null) { if (Number.isNaN(dep)) bad.depText = BADSUM; else if (dep != null && price == null) bad.priceText = '有訂金的話，總價也要填。'; else if (dep != null && dep > price * x.qty) bad.depText = '訂金不能比總價多。'; }
      const name = x.name.trim() || (b.charaOf(x) ? autoName(b, x) : ''); if (!name) bad.name = '先寫名稱。'; if (Object.keys(bad).length) { v.redraw.now(); v.el.querySelector('.so-fld .err')?.scrollIntoView({ block: 'center' }); return; }
      const out = { ...x, name, price, deposit: dep, note: x.note.trim() }; for (const k of ['priceText', 'depText', 'made', 'pos']) delete out[k]; if (out.oshi) out.chara = ''; const [r] = await b.putGoods([out]); done = true; prefs.set(LAST, { type: x.type, oshi: x.oshi, chara: x.chara, work: x.work, cur: x.cur, shop: x.shop }); v.ask = null; v.close(r);
    }), { kind: 'main', block: true }));
    v.draw(() => {
      const c = b.hueOf(x) || '#8EA5BF'; for (const [k, t] of Object.entries(hue({ hue: c }))) v.el.style.setProperty(k, t); const suites = b.suiteList;
      return [h('div.dg-podium.small', { key: 'top' }, h('span', thing({ ...x, id: 'form', name: x.name || typeName(x.type), hue: c }, { key: 'big', box: 170, u: 3 }))),
        h('div.dg-in', { key: 'in' }, box('照片', photoGrid(stage, x.photos, { max: 6, onchange: (l) => put({ photos: l }) }), { note: x.photos.length + '/6', key: 'pics' }), field('名稱', input({ value: x.name, max: 60, placeholder: b.charaOf(x) ? autoName(b, x) : '夏夜航線 壓克力立牌', oninput: (t) => put({ name: t }) }), { key: 'name', error: bad.name }), box('種類', kinds(x.type, (k) => put({ type: k }), c), { class: 'flat' }), box('是誰的', who(stage, b, x, put), { class: 'flat' }), box('作品', hint(b, 'work', { value: x.work, max: 60, label: '作品', oninput: (t) => put({ work: t }, false) })), box('系列', hint(b, 'series', { value: x.series, max: 60, label: '系列', placeholder: '夏夜航線 巡演', oninput: (t) => put({ series: t }, false) })),
          box('數量', stepper(x.qty, (n) => put({ qty: n }), { min: 1, max: 999, label: '數量' }), { class: 'inline' }), priceRow(x, put, { bad: bad.priceText, name: x.qty > 1 ? '一個多少' : x.state === 'want' ? '想用多少買' : x.state === 'sell' ? '想賣多少' : '價格' }), box('狀態', phase(x.state, (k) => put({ state: k }))),
          pre() && [priceRow(x, put, { name: '訂金', key: 'dep', at: 'depText', cur: false, bad: bad.depText }), x.depText && field('尾款期限', input({ type: 'date', value: x.due || '', oninput: (t) => put({ due: t || null }, false) }), { key: 'due', hint: '前三天、前一天和當天會提醒' }), field('預計到貨', input({ type: 'date', value: x.eta || '', oninput: (t) => put({ eta: t || null }, false) }), { key: 'eta' })], x.depText && (x.paid || x.state === 'own') && field('尾款付清日', input({ type: 'date', value: x.paid || '', oninput: (t) => put({ paid: t || null }, false) }), { key: 'paid' }),
          x.state !== 'want' && field(pre() ? '下訂日' : '購入日', input({ type: 'date', value: x.bought || '', oninput: (t) => put({ bought: t || null }, false) }), { key: 'bought' }), box('店家', hint(b, 'shop', { value: x.shop, max: 60, label: '店家', placeholder: '場販、代購、安利美特', oninput: (t) => put({ shop: t }, false) })), x.state === 'own' && box('放在哪', hint(b, 'spot', { value: x.spot, max: 40, label: '放在哪', placeholder: '玻璃櫃第二層', oninput: (t) => put({ spot: t }, false) })),
          suites.length > 0 && box('一套', h('div.dg-price', select([['', '不屬於哪一套'], ...suites.map((s) => [s.id, s.name])], x.suite || '', (id) => { const s = b.suites.get(id); put({ suite: id || null, slot: s ? free(b, s, x.id) : null }); }, { label: '哪一套', key: 's' }), x.suite && select(slotsOf(b.suites.get(x.suite)).map((n, i) => [i, n]), x.slot ?? 0, (i) => put({ slot: +i }), { label: '第幾款', key: 'n' }))), field('備註', area({ value: x.note, max: 300, rows: 2, oninput: (t) => put({ note: t }, false) }), { key: 'note' }))];
    });
  });
  first = JSON.stringify(x); const r = await v.done; return r && r.id ? r : null;
}
/** 一套裡每一款的名字；沒取名就用第幾款 */
export const slotsOf = (s) => Array.from({ length: s.n }, (_, i) => s.slots?.[i] || '第 ' + (i + 1) + ' 款');
/** 還沒有的第一款 */
export const free = (b, s, but) => { const have = new Set(b.goodsList.filter((g) => g.suite === s.id && g.id !== but && ['own', 'pre', 'way'].includes(g.state)).map((g) => g.slot)); for (let i = 0; i < s.n; i++) if (!have.has(i)) return i; return 0; };

// ---------- 最快的加法 ----------
/** 拍一張 → 寫名字 → 放進來。一次選很多張就一張一件。o.start 先填好的欄位；o.full＝加一套的入口 */
export async function quickAdd(stage, b, o = {}) {
  await look(); const last = prefs.peek(LAST) || {}, base = { type: last.type || 'badge', oshi: b.oshi.has(last.oshi) ? last.oshi : null, chara: last.chara || '', work: last.work || '', state: 'own', ...o.start }; let x = { ...base }, pics = [], names = [], n = 0, wait = false;
  const put = (p) => { Object.assign(x, p); s.redraw(); foot(); }, nameOf = (i) => (names[i] || '').trim() || autoName(b, x) + (pics.length > 1 ? ' ' + (i + 1) : ''), ready = () => pics.length || (names[0] || '').trim();
  const take = (camera) => stage.run(async () => { wait = true; s.redraw(); try { const got = await pickPhotos({ camera, multi: !camera, max: camera ? 1 : 30, side: 1600 }); if (got.length) { pics = [...(pics.length > 1 && !camera ? pics : []), ...got].slice(0, 30); names = pics.map((_, i) => names[i] || ''); } } finally { wait = false; s.redraw(); foot(); } if (pics.length === 1) s.body.querySelector('.dg-quick input')?.focus(); });
  const store = async () => { const out = pics.length ? pics.map((p, i) => ({ name: nameOf(i), pics: [p] })) : [{ name: nameOf(0) }], today = time.dayKey(); for (const e of [...out].reverse()) await b.queue({ ...x, ...e, id: uuid(), qty: 1, cur: last.cur || b.desk.base || 'TWD', ...(['own', 'pre', 'way'].includes(x.state) ? { bought: today } : {}), chara: x.oshi ? '' : x.chara }); prefs.set(LAST, { ...last, type: x.type, oshi: x.oshi, chara: x.chara, work: x.work }); n += out.length; return out.length; };
  const s = stage.sheet({ title: '加一件', body: () => [
    pics.length > 1 ? h('div.dg-many', { key: 'many' }, pics.map((p, i) => h('div', { key: 'p' + i }, h('img', { src: p.data, alt: '' }), input({ value: names[i], max: 60, placeholder: nameOf(i), label: '第 ' + (i + 1) + ' 件的名稱', oninput: (t) => { names[i] = t; foot(); } }), iconBtn('x', '不要第 ' + (i + 1) + ' 張', () => { pics.splice(i, 1); names.splice(i, 1); put({}); }, { key: 'x' })))) :
      h('div.dg-quick', { key: 'one' }, h('button.shot', { onclick: take(true), 'aria-label': pics.length ? '重拍' : '拍照' }, pics.length ? h('img', { src: pics[0].data, alt: '' }) : [icon(wait ? 'hourglass' : 'camera', 26), h('span', '拍照')]), h('div', input({ value: names[0] || '', max: 60, placeholder: autoName(b, x) || '名稱', label: '名稱', enter: 'done', onenter: () => ready() && done(), oninput: (t) => { names[0] = t; foot(); } }), h('div.dg-two', btn(pics.length ? '換照片' : '從相簿選', take(false), { small: true, icon: 'images', key: 'album' })))),
    kinds(x.type, (k) => put({ type: k }), b.hueOf(x)), who(stage, b, x, put), h('div.dg-phase', { key: 'state' }, phase(x.state, (k) => put({ state: k }))), o.full && !pics.length && h('button.dg-full', { key: 'full', onclick: () => { s.close(); o.full(); } }, icon('grid', 18), h('span', '一次加一整套'), icon('chevron-right', 16))] });
  const done = async () => { const k = await store(); s.close(true); stage.toast(k > 1 ? '放進 ' + k + ' 件' : '放進來了', { action: k === 1 ? { label: '多寫一點', run: () => { const it = b.goodsList[0]; if (it && !it.waiting) editItem(stage, b, { row: it }); else stage.toast('還在送，等一下再改'); } } : undefined }); };
  const foot = () => s.foot(pics.length < 2 && btn('再加一件', stage.run(async () => { await store(); pics = []; names = []; put({}); stage.toast('放進 ' + n + ' 件了'); }), { key: 'again', disabled: !ready() }), btn(pics.length > 1 ? '放進 ' + pics.length + ' 件' : '放進來', stage.run(done), { kind: 'main', key: 'ok', disabled: !ready() }));
  foot(); await s.done; return n;
}
