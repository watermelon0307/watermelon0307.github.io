// 周邊收藏：玻璃櫃、格子、清單、依位置四種看法；一件的頁面；新增與一次加很多件；轉讓、退貨、取消訂單；到貨提醒寫進行事曆。花費在 goods-cost.mjs。
//   openGoods(stage, { who 推角編號, id 打開某一件 })；openShared(stage, { list, items }) 別人給我看的（沒有價格與位置，伺服器就不會給）
//   放在哪裡：x.at = { c 櫃子, n 第幾層 }，另外寫一份文字在 f.place（坑單那邊看得懂）
import { h, svg, icon, iconBtn, btn, row, list, section, field, input, area, chips, segmented, stepper, finder, select, waiting, empty, broken, time, css } from '../social/kit.mjs';
import { inner, den, home, goods, asGood, people, person, cpName, TYPES, HAVE, haveName, PRIVATE, plate, nameplate, photo, art, library, colorOf, nothing, ghost, ship, shoot, seed, toss, strip } from './made.mjs';
import { MONEY, readMoney, show, tally, into, used, spent, mainOf, partBook } from './money.mjs';
import { pickPhotos } from '../social/media.mjs';
await Promise.all([css(import.meta.url, './oshi.css'), css(import.meta.url, './goods.css')]);

const cost = () => import('./goods-cost.mjs');
export const gone = (g) => g.state === 'out' || g.state === 'drop', here = (g) => g.state === 'done';
export const spot = (g) => (g.at?.c || g.at?.n ? [g.at.c, g.at.n && '第 ' + g.at.n + ' 層'].filter(Boolean).join(' ') : g.place || '');
const whoOf = (g) => { const p = g.who && person(g.who); return p ? cpName(p) : /^[0-9a-f-]{36}$/.test(g.who) ? '' : g.who; };
// 站在櫃子裡的大小（像素），照真的比例：徽章 58 公釐、立牌 15 公分、色紙 13.6 × 12.1 公分…
const SIZE = { 徽章: [56, 56], 立牌: [66, 112], 小卡: [48, 74], 色紙: [84, 94], 掛件: [46, 84], 玩偶: [82, 98], 海報: [84, 120], 其他: [70, 70] };
/** 一件周邊的樣子。k＝縮放 */
export function obj(g, k = 1, o = {}) {
  const [w, hh] = SIZE[g.type] || SIZE.其他, face = g.cover ? photo(g.cover) : nameplate(g.name, ['#7FA3C9', '#8E8CC4', '#C98FAE', '#D2BC74', '#6FAEA6', '#D3A06F'][seed(g.series || g.name) % 6], { flat: w * k < 60 && g.type !== '立牌', sub: '' });
  return h('span.gd-ob', { class: [{ 徽章: 'badge', 立牌: 'stand', 小卡: 'cardy', 色紙: 'board', 掛件: 'hang', 玩偶: 'plush', 海報: 'poster', 其他: 'box' }[g.type], g.state !== 'done' && !o.plain && g.state], style: { width: w * k + 'px', height: hh * k + 'px' } }, h('span.face', face), g.type === '掛件' && h('i.ring'), g.num > 1 && !o.plain && h('em', '×' + g.num));
}
/** 依大小排進一層一層的玻璃：回傳 [[…一層], …] */
export function shelves(items, W, k = 1, gap = 10) { const out = []; let line = [], x = 0; for (const g of items) { const w = (SIZE[g.type] || SIZE.其他)[0] * k; if (x + w > W && line.length) { out.push(line); line = []; x = 0; } line.push(g); x += w + gap; } if (line.length) out.push(line); return out; }
/** 分層：有寫位置的照櫃子與層數，沒寫的放在最後 */
export function layers(items) {
  const m = new Map(); for (const g of items) { const k = spot(g); if (!m.has(k)) m.set(k, { t: k, c: g.at?.c || '', n: +g.at?.n || 99, items: [] }); m.get(k).items.push(g); }
  return [...m.values()].sort((a, b) => !a.t - !b.t || a.c.localeCompare(b.c) || a.n - b.n || a.t.localeCompare(b.t));
}
const order = { 海報: 0, 色紙: 1, 立牌: 2, 玩偶: 3, 其他: 4, 小卡: 5, 掛件: 6, 徽章: 7 };
export function cabinet(items, W, tap) {
  const inner = W - 28, groups = layers(items), one = groups.length === 1 && !groups[0].t;
  return h('div.gd-cab', { key: 'cab' }, h('i.lamp'), groups.map((gr) => { const rows = shelves([...gr.items].sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9) || a.born - b.born), inner); return rows.map((l, i) => h('div.gd-shelf', { key: gr.t + i, class: l.every((g) => g.type === '徽章') && 'low' }, h('div.st', { class: l.length < 3 && 'few' }, l.map((g) => (tap ? h('button', { key: g.id, onclick: () => tap(g), 'aria-label': g.name + '，' + haveName(g.st) }, obj(g)) : h('span', { key: g.id }, obj(g))))), h('div.gl', i === rows.length - 1 && !one && h('b', { 'data-no-hans': '' }, gr.t || '還沒放')))); }), h('i.sheen'));
}

/** 價格、位置預設不給別人看：只在第一次打開時補上，之後照本人的設定 */
async function guardPrivate(l) { if (l['x.shut'] || !l.id) return; const had = new Set(l.priv || []); await den.putList({ id: l.id, priv: [...new Set([...had, ...PRIVATE])], 'x.shut': 1 }); }
const VIEWS = [['cab', '玻璃櫃'], ['grid', '格子'], ['list', '清單'], ['at', '位置']];
export function openGoods(stage, { who = '', id, user } = {}) {
  if (user) return theirs(stage, typeof user === 'string' ? { id: user } : user);
  return stage.push((v) => {
    let ready = false, err = null, L = null, view = localStorage.getItem('warmth.goods.view') || 'cab', q = '', st = '', most = 90; v.isRoom = 'goods'; v.title('周邊收藏', { big: true });
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'images', label: '一次加很多件', run: () => many(stage, who) }, { icon: 'image', label: '存成圖片', run: () => { const l = goods().filter(here); if (!l.length) { stage.toast('櫃子還是空的'); return; } ship(stage, { name: '周邊收藏', make: () => shoot(h('div.os-poster', h('h2', '周邊收藏'), cabinet(l.slice(0, 60), 350)), { bg: true }) }); } }, { icon: 'file-up', label: '匯入', run: async () => (await import('./io.mjs')).openImport(stage, { list: L.id }) }, { icon: 'download', label: '匯出', run: async () => (await import('./io.mjs')).exportList(stage, den.list(L.id)) }, { icon: 'eye', label: '誰看得到', run: async () => (await import('./listset.mjs')).openSee(stage, { id: L.id }) }])), iconBtn('plus', '新增周邊', () => openEdit(stage, { who })));
    const load = () => home('goods').then((l) => { L = l; ready = true; err = null; guardPrivate(l).catch(() => {}); if (!v.alive) return; v.redraw(); if (id) { const g = id; id = null; if (den.item(g)) openOne(stage, { id: g }); } }, (e) => { err = e; if (v.alive) v.redraw(); });
    const tap = (g) => openOne(stage, { id: g.id });
    v.draw(() => {
      if (!ready) return err ? broken(err, load) : waiting(); const all = goods(), p = who && person(who), base = who ? all.filter((g) => g.who === who || (p && g.who === p.name)) : all;
      if (!all.length) return nothing({ art: ghost(['M22 14h76v92H22zM22 44h76M22 74h76', 'M34 44V28h12v16M58 44a8 8 0 1 0 .1 0M78 44V24h12v20', 'M36 74V54h16v20M66 74c-6-12 12-20 14-8 6-4 8 6 2 8', 'M30 106v6M90 106v6']), title: '櫃子還是空的', action: { label: '放進第一件', onclick: () => openEdit(stage, { who }) } });
      const n = (k) => base.filter((g) => g.st === k).length, f = q.trim().toLowerCase(), l = base.filter((g) => (st ? g.st === st : !gone(g))).filter((g) => !f || [g.name, g.series, g.set, g.ver, g.type, whoOf(g), spot(g), g.note].join(' ').toLowerCase().includes(f)), W = inner(v, 680);
      const due = all.filter((g) => ['hold', 'doing'].includes(g.state) && g.due).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
      return [bill(stage, all, den.list(L.id), () => cost().then((m) => m.openCosts(stage))),
        due && !who ? h('button.os-next.gd-due', { key: 'due', onclick: () => tap(due) }, icon('truck'), h('span', h('b', { 'data-no-hans': '' }, due.name)), h('em', dueSay(due.due))) : null,
        p ? h('div.gd-who', { key: 'who' }, h('span', plate(p, { flat: true })), h('b', { 'data-no-hans': '' }, cpName(p)), btn('看全部', () => { who = ''; v.redraw(); }, { small: true })) : null,
        all.length > 12 && (view !== 'cab' || q) ? finder({ value: q, placeholder: '搜尋周邊', oninput: (t) => { q = t; v.redraw(); } }) : null,
        segmented(VIEWS, view, (x) => { view = x; most = 90; localStorage.setItem('warmth.goods.view', x); v.redraw(); }, { label: '檢視', key: 'vw', name: 'gd-view' }),
        strip([['', '全部'], ...HAVE.filter(([k]) => n(k)).map(([k, t]) => [k, t + ' ' + n(k)])], st, (x) => { st = x; v.redraw(); }, { key: 'st', label: '狀態' }),
        !l.length ? empty({ small: true, title: q ? '找不到「' + q + '」' : '這裡還沒有周邊', action: q ? { label: '清除搜尋', onclick: () => { q = ''; v.redraw(); }, kind: 'ghost' } : { label: '新增周邊', onclick: () => openEdit(stage, { who, state: ['out', 'ret'].includes(st) ? 'done' : st || 'done' }) } })
          : view === 'cab' ? h('div.gd-room', { key: 'c' }, cabinet(l.slice(0, most), W, tap)) : view === 'grid' ? h('div.gd-grid', { key: 'g' }, l.slice(0, most).map((g) => h('button', { key: g.id, onclick: () => tap(g) }, h('span', g.cover ? photo(g.cover) : nameplate(g.name, '', { sub: '' })), h('b', { 'data-no-hans': '' }, g.name), g.state !== 'done' && h('small', haveName(g.st)))))
            : view === 'list' ? h('div.so-list', { key: 'l' }, l.slice(0, most).map((g) => line(g, tap))) : h('div', { key: 'a' }, layers(l.slice(0, most)).map((x) => section(h('span', { 'data-no-hans': '' }, x.t || '還沒放', h('small.gd-n', ' ' + x.items.reduce((s, g) => s + g.num, 0) + ' 件')), { key: x.t }, h('div.so-list.flat', x.items.map((g) => line(g, tap, true)))))),
        l.length > most ? btn('再看 ' + Math.min(90, l.length - most) + ' 件', () => { most += 90; v.redraw(); }, { key: 'more', class: 'gd-more' }) : null];
    });
    v.on(den.on(() => v.redraw())); const ro = new ResizeObserver(() => ready && v.redraw()); ro.observe(v.body); v.on(() => ro.disconnect()); load();
  });
}
const line = (g, tap, bare) => row({ key: g.id, lead: h('span.gd-th', obj(g, .46, { plain: true })), title: h('span', { 'data-no-hans': '' }, g.name), sub: [g.type, whoOf(g) || g.series, !bare && spot(g)].filter(Boolean).join('・'), value: g.state === 'done' ? (g.num > 1 ? '×' + g.num : '') : haveName(g.st), onclick: () => tap(g) });
export const dueSay = (d) => { const n = Math.round((new Date(d + 'T12:00') - new Date(time.dayKey() + 'T12:00')) / 864e5); return n === 0 ? '今天到貨' : n === 1 ? '明天到貨' : n > 0 ? n + ' 天後到貨' : '該到貨了'; };
/** 上面那一行：這個月花了多少；有預算就多一條細線 */
export function bill(stage, all, L, onclick) {
  const now = time.dayKey(), rows = tally(all, now.slice(0, 7)), bud = L?.['x.bud'] || {}, main = mainOf(bud, all), one = into(rows, main, L?.['x.rate'] || {}), u = used(one.sum, bud.m), rest = rows.filter((r) => one.miss.includes(r.cur));
  return h('button.gd-bill', { key: 'bill', onclick, 'aria-label': '本月花費 ' + show(one.sum, main) }, h('span', +now.slice(5, 7) + ' 月花費'), h('b', h('i', MONEY[main][0]), show(one.sum, main, { sign: false })), rest.length ? h('small', '另有 ' + rest.map((r) => show(r.all, r.cur)).join('、')) : null, u != null && h('span.bar', { class: u > 1 && 'over' }, h('i', { style: { width: Math.min(100, u * 100) + '%' } })), u != null && h('em', u > 1 ? '超出 ' + show(one.sum - bud.m, main) : '預算還有 ' + show(bud.m - one.sum, main)), icon('chevron-right'));
}

// ---------- 一件 ----------
export function openOne(stage, { id, g: given } = {}) {
  return stage.push((v) => {
    const mine = !given, get = () => given || (den.item(id) ? asGood(den.item(id)) : null); let shot = 0; v.title('');
    // 從願望變成買了：購買日就是今天
    const to = (st) => den.put({ id, state: st, ...(get().state === 'want' || (st === 'done' && !get().since) ? { since: time.dayKey() } : {}) }).then(() => { if (st === 'done') offBell(id); stage.toast(st === 'done' ? '收進櫃子了' : '已改成' + haveName(st)); });
    let owe = ''; const look = () => { const g = mine && get(); if (g?.book) cost().then((m) => { const x = m.booked(g); if (x !== owe) { owe = x; if (v.alive) v.redraw(); } }); }; look();
    v.draw(() => {
      const g = get(); if (!g) return empty({ title: '這件周邊已經刪掉了' });
      if (mine) v.right(iconBtn('pencil', '編輯', () => openEdit(stage, { id })), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'copy', label: '再加一件一樣的', run: () => openEdit(stage, { from: id }) }, g.state === 'done' && { icon: 'arrow-left-right', label: '轉讓出去', run: () => away(stage, id) }, ['done', 'hold', 'doing'].includes(g.state) && { icon: 'undo', label: g.state === 'done' ? '退貨' : '取消訂單', run: () => away(stage, id, true) }, { icon: 'wallet', label: !g.book ? '記進歲序簿' : owe === 'more' ? '補記差額' : '已記入歲序簿', run: () => cost().then((m) => m.bookOne(stage, id)) }, { icon: 'image', label: '存成圖片', run: () => ship(stage, { name: g.name, make: () => shoot(h('div.gd-card', h('span', obj(g, 2.1, { plain: true })), h('b', g.name), h('small', [g.series, g.set, g.ver].filter(Boolean).join('・')))) }) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { await toss(stage, id, '已刪除「' + g.name + '」'); v.close(); } }].filter(Boolean))));
      const s = spent(g), p = mine && g.who && person(g.who), pics = [g.cover, ...(g.raw?.x.pics || [])].filter(Boolean), facts = [['系列', g.set], ['版本', g.ver], ['作品', g.series], ['推角', !p && whoOf(g)], ['數量', g.num > 1 && g.num + ' 件'], ['購買日', g.state !== 'want' && (g.since && time.fullDate?.(g.since) || g.since)], ['來源', [g.from, g.shop].filter(Boolean).join('・')], ['放在', spot(g)]].filter((x) => x[1]);
      return [h('div.gd-hero', { key: 'hero' }, tilt(obj({ ...g, cover: pics[shot] || g.cover }, g.type === '海報' ? 2.1 : g.type === '立牌' ? 2.2 : 2.7, { plain: true }))), pics.length > 1 ? h('div.gd-pics', { key: 'pics' }, pics.map((x, i) => h('button', { key: x, 'aria-label': '第 ' + (i + 1) + ' 張', 'aria-pressed': i === shot, onclick: () => { shot = i; v.redraw(); } }, photo(x)))) : null,
        h('div.gd-name', { key: 'nm' }, h('span.os-st', { class: g.state }, haveName(g.st)), h('h1', { 'data-no-hans': '' }, g.name), h('p', { 'data-no-hans': '' }, g.type)),
        mine && ['want', 'hold', 'doing'].includes(g.state) ? h('div.gd-next', { key: 'nx' }, g.due && g.state !== 'want' && h('span', icon('truck'), dueSay(g.due)), g.state === 'want' ? btn('預購了', () => to('hold'), { small: true }) : g.state === 'hold' ? btn('出貨了', () => to('doing'), { small: true }) : null, btn(g.state === 'want' ? '買到了' : '收到了', () => to('done'), { small: true, kind: 'main', icon: 'check' })) : null,
        mine && s ? h('div.gd-paid', { key: 'paid' }, h('b', show(s.all / 100, g.cur)), h('span', [g.cost != null && g.num > 1 && show(g.cost, g.cur) + ' × ' + g.num, g.ship && '運費 ' + show(g.ship, g.cur), g.back && (g.st === 'out' ? '轉讓 ' : '退款 ') + show(g.back, g.cur)].filter(Boolean).join('　')), g.book && (owe === 'more' ? h('button', { onclick: () => cost().then((m) => m.bookOne(stage, id)) }, icon('wallet', 14), '補記差額') : h('small', icon('check', 14), '已記入歲序簿'))) : null,
        facts.length ? h('dl.gd-facts', { key: 'f' }, facts.map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, String(t))))) : null,
        p ? list(row({ key: 'who', lead: h('span.od-dot', plate(p, { flat: true })), title: h('span', { 'data-no-hans': '' }, cpName(p)), sub: '推角', onclick: () => import('./oshi.mjs').then((m) => m.openOne(stage, { id: p.id })) })) : null,
        g.note ? h('p.gd-note', { key: 'n', 'data-no-hans': '' }, g.note) : null];
    });
    if (mine) v.on(den.on(() => { v.redraw(); look(); }));
  });
}
/** 拿在手上轉一轉：手指拖著看反光，放開慢慢回正 */
function tilt(node) {
  return h('div.gd-tilt', { ref: (el) => { if (el.__on) return; el.__on = 1; let x0 = 0, y0 = 0, on = false; const set = (x, y) => { el.style.setProperty('--ry', x + 'deg'); el.style.setProperty('--rx', y + 'deg'); el.style.setProperty('--gx', 50 + x * 2.4 + '%'); };
    el.addEventListener('pointerdown', (e) => { on = true; x0 = e.clientX; y0 = e.clientY; el.classList.add('held'); el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', (e) => on && set(Math.max(-26, Math.min(26, (e.clientX - x0) / 4)), Math.max(-16, Math.min(16, (y0 - e.clientY) / 6)))); const off = () => { on = false; el.classList.remove('held'); set(0, 0); }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); } }, node);
}
/** 轉讓、退貨、取消訂單：收回來的錢從花費裡扣掉。只有其中幾件，那幾件另外成一筆，剩下的留在櫃子裡 */
async function away(stage, id, ret = false) {
  const g = asGood(den.item(id)), word = !ret ? '轉讓' : g.state === 'done' ? '退貨' : '取消訂單', full = (n) => (ret && g.cost ? String(Math.round(g.cost * n * 100) / 100) : ''); let n = g.num, sum = full(n), typed = false, err = '';
  const s = stage.sheet({ title: word, body: () => [g.num > 1 && h('div.so-fld', { key: 'n' }, h('label', '幾件'), stepper(n, (x) => { n = x; if (!typed) sum = full(n); s.redraw(); }, { min: 1, max: g.num, label: '幾件' })), field(ret ? '退回多少' : '收到多少', input({ value: sum, max: 12, mode: 'decimal', raw: true, placeholder: '沒有就留空', oninput: (t) => { sum = t; typed = true; if (err) { err = ''; s.redraw(); } } }), { key: 'sum', error: err, note: MONEY[g.cur]?.[1] })],
    foot: btn(word, () => { if (Number.isNaN(readMoney(sum))) { err = '輸入金額'; s.redraw(); } else s.close('ok'); }, { kind: 'main', block: true }) });
  if ((await s.done) !== 'ok') return; const back = readMoney(sum) || 0, add = (a, b) => (b ? Math.round(((+a || 0) + b) * 100) / 100 : a), was = { state: g.state, 'x.back': g.back, 'x.ret': g.ret ? 1 : null }; let undo;
  if (n < g.num) {
    const r = den.item(id), [left, took] = partBook(g, n), num = (x) => ({ f: { num: x > 1 ? x : null } });
    const one = await den.put({ list: g.list, title: r.title, state: 'out', series: r.series || null, sub: r.sub || null, topic: r.topic || null, note: r.note || null, since: r.since || null, cover: r.cover || null, tags: r.tags, f: { type: r.f.type, cost: g.cost, ...num(n).f }, ...Object.fromEntries(['cur', 'who', 'from', 'shop', 'pics', 'mm'].filter((k) => r.x[k] != null).map((k) => ['x.' + k, r.x[k]])), 'x.back': back || null, 'x.ret': ret ? 1 : null, 'x.book': took });
    await den.put({ id, ...num(g.num - n), ...(left ? { 'x.book': left } : {}) }); undo = async () => { await den.drop([one.id]); await den.put({ id, ...num(g.num), ...(left ? { 'x.book': g.book } : {}) }); };
  } else { const bell = !!g.bell; await den.put({ id, state: 'out', 'x.back': add(g.back, back), 'x.ret': ret ? 1 : null }); if (bell) offBell(id); undo = async () => { await den.put({ id, ...was }); if (bell) setBell(id, true).catch(() => {}); }; }
  stage.toast(ret ? '已退款' + (n > 1 ? ' ' + n + ' 件' : '') : '已轉讓' + (n > 1 ? ' ' + n + ' 件' : ''), { action: { label: '復原', run: () => undo() } });
}

// ---------- 到貨提醒 ----------
const api = (path, o) => window.WOS.api('/api/life/days' + path, o);
export async function setBell(id, on) {
  const g = asGood(den.item(id)), body = { title: [...(g.name + ' 到貨')].slice(0, 30).join(''), date: g.due, kind: 'custom', yearly: false }; if (!on) return offBell(id);
  if (g.bell) { try { await api('/' + encodeURIComponent(g.bell), { method: 'PUT', body }); return; } catch { /* 那邊刪掉了，重新加 */ } } const r = await api('', { method: 'POST', body }); await den.put({ id, 'x.bell': r.key });
}
export async function offBell(id) { const g = den.item(id) && asGood(den.item(id)); if (!g?.bell) return; try { await api('/' + encodeURIComponent(g.bell), { method: 'DELETE' }); } catch { /* 那邊已經沒有了 */ } await den.put({ id, 'x.bell': null }); }

// ---------- 新增、編輯 ----------
const FROM = ['官方', '同人', '交換', '二手', '禮物'];
export function openEdit(stage, { id, from, who = '', state, name = '' } = {}) {
  return stage.push((v) => {
    const src = id || from, o = src ? asGood(den.item(src)) : null, last = goods().filter((g) => g.at?.c).sort((a, b) => b.born - a.born)[0];
    const d = o ? { ...o, raw: null, pics: [...(den.item(src).x.pics || [])], ...(from ? { since: time.dayKey(), book: null, bell: '', back: null, st: gone(o) ? 'done' : o.state } : {}) } : { name, type: '徽章', num: 1, cost: null, cur: localStorage.getItem('warmth.goods.cur') || 'TWD', ship: null, back: null, since: time.dayKey(), st: state || 'done', series: (who && person(who)?.work) || '', set: '', ver: '', who, from: '', shop: '', due: '', at: null, note: '', cover: '', pics: [], bell: '' };
    let more = !!(id && (d.set || d.ver || d.from || d.shop)), bell = !!d.bell, dirty = false, err = {}; const money = { cost: d.cost == null ? '' : String(d.cost), ship: d.ship == null ? '' : String(d.ship), back: d.back == null ? '' : String(d.back) };
    v.title(id ? '編輯周邊' : '新增周邊'); const put = (k, x) => { d[k] = x; dirty = true; err = {}; v.redraw(); }, set = (k) => (x) => put(k, x), quiet = (k) => (x) => { d[k] = x; dirty = true; };
    v.guard(async () => (dirty ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    const all = goods(), uniq = (f) => [...new Set(all.map(f).filter(Boolean))].slice(0, 12), cabs = [...new Set(all.map((g) => g.at?.c).filter(Boolean))];
    const save = stage.run(async () => {
      err = {}; if (!d.name.trim()) err.name = '輸入名稱'; for (const k of ['cost', 'ship', 'back']) if (Number.isNaN(readMoney(money[k]))) err[k] = '輸入數字'; if (Object.keys(err).length) { v.redraw(); return; }
      const c = d.at?.c?.trim() || '', n = +d.at?.n || 0, at = c || n ? { ...(c ? { c } : {}), ...(n ? { n } : {}) } : null, was = id ? den.item(id) : null, tags = was ? was.tags.filter((t) => t === '最愛') : [];
      const rec = await den.put({ ...(id ? { id } : { list: (await home('goods')).id }), title: d.name.trim(), state: d.st === 'ret' ? 'out' : d.st, series: d.set.trim() || null, sub: d.ver.trim() || null, topic: d.series.trim() || null, note: d.note.trim() || null, since: d.st === 'want' ? null : d.since || null, cover: d.cover || null, ...(was ? { tags } : {}), f: { type: d.type, num: d.num > 1 ? d.num : null, cost: readMoney(money.cost), place: at ? spot({ at }) : d.place || null }, 'x.cur': d.cur === 'TWD' ? null : d.cur, 'x.ship': readMoney(money.ship), 'x.back': readMoney(money.back), 'x.ret': d.st === 'ret' ? 1 : null, 'x.who': d.who || null, 'x.from': d.from || null, 'x.shop': d.shop.trim() || null, 'x.due': d.due || null, 'x.at': at, 'x.pics': d.pics.length ? d.pics : null });
      localStorage.setItem('warmth.goods.cur', d.cur); dirty = false;
      const want = bell && d.due && ['hold', 'doing'].includes(d.st), had = !!rec.x.bell; if (want || had) try { await setBell(rec.id, want); } catch (e) { stage.fail(e); }
      v.close(rec.id); if (!id) stage.toast(d.st === 'done' ? '收進櫃子了' : '已加入' + haveName(d.st));
    });
    const foot = () => v.foot(btn(id ? '儲存' : d.st === 'done' ? '收進櫃子' : '新增', save, { kind: 'main', block: true }));
    v.draw(() => {
      const ppl = people(), arrive = ['hold', 'doing'].includes(d.st);
      return [h('div.gd-new', { key: 'pv' }, h('button', { onclick: stage.run(async () => { const x = await art(stage, { side: 1100, bytes: 260000 }); if (x) put('cover', x); }), 'aria-label': d.cover ? '換照片' : '放照片' }, d.cover ? obj({ ...d, name: d.name || '周邊' }, d.type === '立牌' || d.type === '海報' ? 1.35 : 1.8, { plain: true }) : h('span.ph', icon('camera', 26), '放照片')),
        d.cover && h('div.ex', d.pics.map((x) => h('button', { key: x, 'aria-label': '拿掉這一張', onclick: () => put('pics', d.pics.filter((y) => y !== x)) }, photo(x), icon('x', 13))), d.pics.length < 6 && h('button.add', { 'aria-label': '再放一張', onclick: stage.run(async () => { const x = await art(stage, { multi: true, max: 6 - d.pics.length, side: 1100, bytes: 260000, fresh: true }); if (x.length) put('pics', [...d.pics, ...x].slice(0, 6)); }) }, icon('plus', 18)))),
      strip(TYPES.map((t) => [t, t]), d.type, set('type'), { key: 'type', label: '種類' }),
      field('名稱', input({ value: d.name, max: 60, raw: true, placeholder: '輸入名稱', oninput: (t) => { d.name = t; dirty = true; if (err.name) { err = {}; v.redraw(); } } }), { key: 'name', error: err.name }),
      ppl.length ? h('div.so-fld', { key: 'who' }, h('label', '推角'), chips([['', '不指定'], ...ppl.slice(0, 60).map((p) => [p.id, cpName(p)])], d.who, (x) => { d.who = x; const p = x && person(x); if (p?.work && !d.series) d.series = p.work; put('who', x); }, { line: true, label: '推角' })) : null,
      h('div.so-fld', { key: 'st' }, h('label', '狀態'), chips(HAVE, d.st, (x) => { if (d.st === 'want' && x !== 'want') d.since = time.dayKey(); put('st', x); foot(); }, { label: '狀態' })),
      arrive ? h('div.oe-two', { key: 'due' }, field('預計到貨', input({ type: 'date', value: d.due, onchange: set('due') })), h('div.so-fld', h('label', '提醒'), h('button.gd-bell', { 'aria-pressed': bell, disabled: !d.due, onclick: () => { bell = !bell; dirty = true; v.redraw(); } }, icon(bell ? 'bell' : 'bell-off'), bell ? '行事曆提醒' : '不提醒'))) : null,
      h('div.gd-money', { key: 'money' }, field('單價', input({ value: money.cost, max: 12, mode: 'decimal', raw: true, placeholder: '0', oninput: (t) => { money.cost = t; dirty = true; if (err.cost) { err = {}; v.redraw(); } } }), { error: err.cost }), h('div.so-fld', h('label', '幣別'), select(Object.entries(MONEY).map(([k, m]) => [k, m[1]]), d.cur, set('cur'), { label: '幣別' })), h('div.so-fld', h('label', '數量'), stepper(d.num, set('num'), { min: 1, max: 999, label: '數量' }))),
      h('div.oe-two', { key: 'm2' }, field('運費', input({ value: money.ship, max: 12, mode: 'decimal', raw: true, placeholder: '0', oninput: (t) => { money.ship = t; dirty = true; } }), { error: err.ship }), field(d.st === 'out' ? '轉讓收入' : '退款', input({ value: money.back, max: 12, mode: 'decimal', raw: true, placeholder: '0', oninput: (t) => { money.back = t; dirty = true; } }), { error: err.back })),
      d.st === 'want' ? null : field('購買日', input({ type: 'date', value: d.since, onchange: quiet('since') }), { key: 'since' }),
      h('div.gd-at', { key: 'at' }, field('放在哪裡', input({ value: d.at?.c || (d.at ? '' : d.place) || '', max: 20, raw: true, placeholder: last ? last.at.c : '櫃子、抽屜、盒子', oninput: (t) => { d.at = { ...d.at, c: t }; d.place = ''; dirty = true; } })), h('div.so-fld', h('label', '第幾層'), stepper(+d.at?.n || 0, (n) => put('at', { ...d.at, n }), { min: 0, max: 30, label: '第幾層' }))),
      cabs.length ? strip(cabs.map((c) => [c, c]), d.at?.c || '', (c) => put('at', { ...d.at, c }), { key: 'cabs', label: '用過的位置' }) : null,
      more ? [field('作品', input({ value: d.series, max: 60, raw: true, placeholder: '選填', oninput: quiet('series') }), { key: 'series' }), h('div.oe-two', { key: 'sv' }, field('系列', input({ value: d.set, max: 60, raw: true, placeholder: '第三彈', oninput: quiet('set') })), field('版本', input({ value: d.ver, max: 30, raw: true, placeholder: '初版', oninput: quiet('ver') }))), h('div.so-fld', { key: 'from' }, h('label', '來源'), chips(FROM.map((x) => [x, x]), d.from, (x) => put('from', d.from === x ? '' : x), { label: '來源' })), field('店家', input({ value: d.shop, max: 40, raw: true, placeholder: '在哪裡買的', oninput: quiet('shop') }), { key: 'shop' }), field('備註', area({ value: d.note, max: 500, placeholder: '選填', oninput: quiet('note') }), { key: 'note' })]
        : btn('更多資料', () => { more = true; v.redraw(); }, { key: 'more', icon: 'chevron-down', class: 'gd-more' })];
    });
    foot();
  });
}
/** 一次加很多件：一張照片一件，先放進去，名字之後再改 */
async function many(stage, who) {
  const t = await stage.choose({ title: '這一批是什麼', items: TYPES.map((x) => ({ id: x, title: x })) }); if (!t) return; const got = await pickPhotos({ multi: true, max: 50, side: 900, bytes: 200000 }); if (!got.length) return; stage.toast('正在放入 ' + got.length + ' 件', { ms: 9000 });
  try { const l = (await home('goods')).id, n = goods().filter((g) => g.type === t).length, add = []; for (const [i, x] of got.entries()) add.push({ list: l, title: t + ' ' + (n + i + 1), state: 'done', since: time.dayKey(), cover: await den.saveImage(x.data), f: { type: t }, 'x.who': who || null }); await den.put(add); stage.toast('放進 ' + add.length + ' 件'); } catch (e) { stage.fail(e); }
}

// ---------- 別人的 ----------
function theirs(stage, user) {
  return stage.push((v) => {
    let data = null, err = null, view = 'cab'; v.title(user.nickname || user.nick || user.remark ? h('span', { 'data-no-hans': '' }, (user.remark || user.nickname || user.nick) + ' 的周邊') : '周邊收藏', { big: true });
    const load = async () => { try { if (user.items) data = user.items; else { data = []; for (const x of (await den.of(user.id)).filter((l) => l.kind === 'goods')) { const r = await den.open({ id: x.id }); if (r) data.push(...r.items); } } data = data.map(asGood); err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); }, tap = (g) => openOne(stage, { g });
    v.draw(() => { if (!data) return err ? broken(err, load) : waiting(); const l = data.filter((g) => !gone(g)); if (!l.length) return empty({ icon: 'shopping-bag', title: '沒有給你看的周邊' }); return [segmented([['cab', '玻璃櫃'], ['list', '清單']], view, (x) => { view = x; v.redraw(); }, { label: '檢視', key: 'vw' }), view === 'cab' ? h('div.gd-room', { key: 'c' }, cabinet(l.slice(0, 180), inner(v, 680), tap)) : h('div.so-list', { key: 'l' }, l.slice(0, 300).map((g) => line(g, tap)))]; }); load();
  });
}
export const openShared = (stage, { list: l, items }) => theirs(stage, { id: l.owner?.id, nickname: l.owner?.nick || l.owner?.nickname, items });
