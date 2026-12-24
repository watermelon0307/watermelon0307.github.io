// 次元小窩的房間：一面往下走的牆。門口（窗、相框、名字、今天的一句）→ 正在看的 → 推角 → 書架 → 玻璃櫃 → 票根 → OC → 正在聽、公告、同好。
//   openNest(stage)            我的房間（也是小窩頁的第一個分頁）
//   openNest(stage, { user })  他讓我看的那一間，唯讀。看得到什麼由伺服器決定（room.mjs 的 theirs）
// 牆上每一樣都是真的那一份的一角：坑單、推角、周邊、票根、OC，點了就進去。沒有東西的不佔牆，收在最下面一排。
import { h, svg, icon, iconBtn, btn, avatar, avatars, empty, waiting, broken, name, nameOf, time, css } from '../social/kit.mjs';
import { me } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { face, spine } from './covers.mjs';
import { inner, people, asPerson, goods, asGood, pieces, asPiece, photo, cpName, plate, colorOf, isColor, scribble, mix, inkOn, lum } from './made.mjs';
import { upcoming, leftSay } from './oshi-days.mjs';
import { obj, gone } from './goods.mjs';
import { look as ticket } from './vault-ticket.mjs';
import { ocs, asOc } from './ocs.mjs';
import { room, theirs, partOf, seeName, signedIn } from './room.mjs';
import { mates, old } from './anima-db.mjs';
await Promise.all([css(import.meta.url, './den.css'), css(import.meta.url, './made.css'), css(import.meta.url, './goods.css'), css(import.meta.url, './vault.css'), css(import.meta.url, './nest.css')]);
const set = () => import('./nestset.mjs');

// ---------- 門口 ----------
/** 現在幾點的天色：[上, 下, 月亮或太陽的高度, 有沒有星星] */
const SKY = [[5, '#3A4A6B', '#9FB0CE', .7, 1], [8, '#A9C2DE', '#F1DFD6', .62, 0], [16, '#9DBBDA', '#E6EEF5', .26, 0], [19, '#8096C0', '#EBC9BF', .66, 0], [25, '#26344F', '#5C7299', .3, 1]];
export const skyNow = (d = new Date()) => SKY.find((s) => d.getHours() < s[0]);
/** 窗外：有放圖就是那張圖，沒有就畫現在的天色 */
function sky(x) {
  if (x.sky) return h('span.nt-out', { key: x.sky }, photo(x.sky));
  const [, a, b, y, stars] = skyNow(), far = mix(b, a, .34), near = mix(b, a, .58);
  return h('span.nt-out', { key: 'sky' + a, style: { background: `linear-gradient(180deg, ${a}, ${b})` } }, svg('svg', { viewBox: '0 0 350 200', preserveAspectRatio: 'xMidYMax slice', 'data-so': '', 'aria-hidden': 'true' },
    stars ? [[42, 30], [88, 58], [132, 22], [196, 44], [306, 26], [326, 74], [166, 82], [64, 92]].map(([cx, cy], i) => svg('circle', { key: i, cx, cy, r: i % 3 ? 1 : 1.6, fill: '#fff', opacity: i % 2 ? .55 : .85 })) : null,
    stars ? svg('path', { d: `M268 ${200 * y - 20}a20 20 0 1 0 17 30a16 16 0 0 1-17-30z`, fill: '#FBF3DC', opacity: .92 }) : svg('circle', { cx: 262, cy: 200 * y, r: 17, fill: '#FFF7E6', opacity: .9 }),
    !stars && svg('path', { d: 'M34 66q3-13 17-11 6-13 20-8 11 4 10 14 12-2 13 8H28q-2-3 6-3zM196 40q2-8 11-7 5-8 14-4 7 3 6 9 8 0 8 6h-43q-2-4 4-4z', fill: '#fff', opacity: .62 }),
    svg('path', { d: 'M0 154l40-22 32 12 46-34 40 26 38-14 44 24 48-18 62 26v46H0z', fill: far, opacity: .7 }), svg('path', { d: 'M0 176q50-22 96-8t92-6 82 8 80-10v40H0z', fill: near })));
}
function door(x, o) {
  const nick = x.name || o.nick || '', small = [x.handle && '@' + x.handle, x.mbti, ...(x.tags || [])].filter(Boolean);
  return h('header.nt-door', { key: 'door' }, h('div.nt-win', sky(x), h('i.nt-bars'), h('i.nt-sheen')),
    x.note && h('p.nt-memo', { key: 'memo' }, h('i.tape'), h('span', { 'data-no-hans': '' }, x.note)), h('i.nt-sill'),
    h('div.nt-me', h('span.nt-face.md-iris', x.face ? photo(x.face, { alt: nick }) : avatar(o.person || { nickname: nick || '我' }, 84)),
      h('div.nt-who', h('h1', { class: [...nick].length > 9 && 'long', 'data-no-hans': '' }, nick || '門口還空著'), small.length > 0 && h('p', { 'data-no-hans': '' }, small.join(' · ')))),
    x.sign && h('p.nt-sign', { 'data-no-hans': '' }, x.sign));
}

// ---------- 牆上的一角 ----------
const head = (t, note, onclick) => h('button.nt-h', { onclick }, h('h2', t), note ? h('span', note) : null, icon('chevron-right', 18));
const plank = () => h('i.dn-plank');
/** 串燈的線：兩端掛著、中間垂下來；燈泡沿著線走 */
function cord(W, on) {
  const at = (t) => { const y = 7 + 4 * 20 * t * (1 - t); return [t * W, y]; }, n = Math.max(7, Math.round(W / 42));
  return svg('svg.nt-cord', { viewBox: `0 0 ${W} 44`, class: on && 'lit', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: `M0 7Q${W / 2} 47 ${W} 7` }), Array.from({ length: n }, (_, i) => { const [x, y] = at((i + .5) / n); return svg('g', { key: i, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, svg('path', { d: 'M0 0v4' }), svg('circle', { cy: 8.5, r: 4.4, class: 'b' + (i % 3) })); }));
}
const PROG = { 集: '集', 話: '話', '%': '%', 卷: '卷', 首: '首', 分: '分', 次: '次' };
const far = (i) => { const p = i.progress; return p?.n ? [p.of ? p.n + ' / ' + p.of : '第 ' + p.n, p.unit && PROG[p.unit] ? (p.unit === '%' ? '%' : p.of ? '' : ' ' + p.unit) : ''].join('') : ''; };

const WALL = {
  now: { say: (d) => d.now.length && true, draw: (d, W, act) => [head('正在看', d.now.length > 3 ? '還有 ' + (d.now.length - 3) + ' 部' : '', act.shelf), h('div.nt-now', { style: { '--n': Math.min(3, d.now.length) } }, d.now.slice(0, 3).map((i) => h('button', { key: i.id, onclick: () => act.work(i), 'aria-label': i.title }, face(i, { ratio: .72 }), i.progress?.of ? h('span.so-prog', h('i', { style: { width: Math.min(100, i.progress.n / i.progress.of * 100) + '%' } })) : null))), plank(),
    h('div.nt-cap', { style: { '--n': Math.min(3, d.now.length) } }, d.now.slice(0, 3).map((i) => h('span', { key: i.id }, h('b', { 'data-no-hans': '' }, i.title), h('small', far(i)))))] },
  oshi: { say: (d) => d.oshi.length > 0, draw(d, W, act) {
    const next = upcoming(d.oshi).find((x) => x.kind === 'birthday'), near = !!next && next.left <= 7, l = d.oshi.slice(0, W > 560 ? 6 : 4), n = l.length, big = n === 1;
    return [head('推角', next && next.left <= 30 ? h('span', { 'data-no-hans': '' }, cpName(next.p) + '生日 ' + leftSay(next.left)) : d.oshi.length > n ? '共 ' + d.oshi.length + ' 位' : '', act.oshi), h('div.nt-string', { class: near && 'lit' }, cord(W, near),
      h('div.nt-hang', { class: big && 'one', style: { '--n': n } }, l.map((p, i) => h('button', { key: p.id, class: 'h' + i, style: { '--c': colorOf(p), '--d': Math.round(20 * 4 * ((i + .5) / n) * (1 - (i + .5) / n)) + 'px' }, onclick: () => act.person(p), 'aria-label': cpName(p) }, h('i.clip'), h('span.fr', { class: near && next.p.id === p.id && 'day' }, plate(p, { sub: false, flat: n > 2 && !p.cover })), h('b', { 'data-no-hans': '' }, cpName(p))))))];
  } },
  shelf: { say: (d) => d.books.length > 0, draw(d, W, act) {
    const out = []; let used = 0; for (const it of d.books) { const s = spine(it, { h: 118 }), w = parseInt(s.style.width, 10) + 2; if (used + w > W - 24) break; used += w; out.push(s); }
    if (out.length > 2 && W - 24 - used > 40) out[out.length - 1].classList.add('lean');
    return [head('書架', d.count ? '共 ' + d.count + ' 部' : '', act.shelf), h('button.nt-books', { onclick: act.shelf, 'aria-label': '打開坑單' }, h('span.dn-shelf', out), plank())];
  } },
  cabinet: { say: (d) => d.goods.length > 0, draw(d, W, act) {
    const rank = { 海報: 0, 色紙: 1, 立牌: 2, 玩偶: 3, 其他: 4, 小卡: 5, 掛件: 6, 徽章: 7 }, k = .92, WIDE = { 徽章: 56, 立牌: 66, 小卡: 48, 色紙: 84, 掛件: 46, 玩偶: 82, 海報: 84, 其他: 70 }, pick = []; let used = 0;
    for (const g of [...d.goods].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.born - a.born)) { const w = (WIDE[g.type] || 70) * k + 12; if (used + w > W - 30) continue; used += w; pick.push(g); }
    return [head('玻璃櫃', '共 ' + d.goods.reduce((n, g) => n + g.num, 0) + ' 件', act.goods), h('div.gd-cab.nt-cab', h('i.lamp'), h('div.gd-shelf', h('div.st', { class: pick.length < 3 && 'few' }, pick.sort((a, b) => rank[a.type] - rank[b.type]).map((g) => h('button', { key: g.id, onclick: () => act.good(g), 'aria-label': g.name }, obj(g, k, { plain: true })))), h('div.gl')), h('i.sheen'))];
  } },
  ticket: { say: (d) => d.tickets.length > 0, draw: (d, W, act) => { const l = d.tickets.slice(0, 2), w = Math.min(W * (l.length > 1 ? .74 : .86), 300); return [head('票根', d.tickets.length > 1 ? '共 ' + d.tickets.length + ' 張' : '', act.tickets), h('div.nt-tix', { class: l.length > 1 && 'two' }, l.map((p, i) => h('button', { key: p.id, onclick: () => act.ticket(p), 'aria-label': p.title, class: 'k' + i }, h('i.pin'), ticket(p, w))))]; } },
  oc: { say: (d) => d.ocs.length > 0, draw: (d, W, act) => { const l = d.ocs.slice(0, W > 560 ? 5 : 3); return [head('OC', d.ocs.length > l.length ? '共 ' + d.ocs.length + ' 位' : '', act.ocs), h('div.nt-polas', { style: { '--n': Math.max(2, l.length) } }, l.map((o, i) => h('button', { key: o.id, class: 'p' + (i % 5), onclick: () => act.oc(o), 'aria-label': o.name }, h('i.tape'), h('span.im', o.cover ? photo(o.cover) : h('em', { 'data-no-hans': '' }, [...o.name][0])), h('b', { 'data-no-hans': '' }, o.name))))]; } },
  music: { half: true, say: (d, p) => p.x.a || p.x.b, draw: (d, W, act, p) => h('button.nt-disc', { onclick: act.music, 'aria-label': '正在聽 ' + (p.x.a || '') }, h('i.rec', h('i')), h('span', h('small', '正在聽'), h('b', { 'data-no-hans': '' }, p.x.a || p.x.b), p.x.a && p.x.b && h('span', { 'data-no-hans': '' }, p.x.b))) },
  notice: { half: true, say: (d, p) => p.x.text, draw: (d, W, act, p) => h('button.nt-note', { onclick: act.notice, 'aria-label': '公告' }, h('i.pin'), h('small', '公告'), h('p', { 'data-no-hans': '' }, p.x.text)) },
  mates: { half: true, say: (d) => d.mates > 0 || d.friends.length > 0, draw: (d, W, act) => h('button.nt-mates', { onclick: act.mates, 'aria-label': '同好' }, d.friends.length ? avatars(d.friends, 34, 4) : h('i.book', scribble(3)), h('b', '同好'), h('small', [d.friends.length && d.friends.length + ' 位好友', d.mates && d.mates + ' 頁筆記'].filter(Boolean).join('・'))) }
};

/** 主人的顏色：客人進來也是那個樣子。只認六碼色，太接近看不清楚的就不套 */
export function skin(x) {
  const s = x?.skin; if (!s || !['paper', 'sheet', 'ink', 'soft', 'accent'].every((k) => isColor(s[k]))) return null;
  const a = lum(s.paper), b = lum(s.ink), c = lum(s.sheet), r = (m, n) => (Math.max(m, n) + .05) / (Math.min(m, n) + .05); if (r(a, b) < 5 || r(c, b) < 5) return null; return wear(s, a < .3);
}
/** 一組主題色 → 介面用的變數（--wk-*）。小窩頁自己換主題也走這裡 */
export function wear({ paper, sheet, ink, soft, accent }, dark) {
  const al = (c, a) => c + Math.round(a * 255).toString(16).padStart(2, '0'), hi = dark ? '#FFFFFF' : '#FFFFFF', on = lum(accent) > .36 ? mix(accent, '#10161F', .82) : '#FFFFFF', deep = dark ? mix(accent, '#FFFFFF', .3) : lum(accent) > .22 ? mix(accent, ink, .55) : accent;
  return { '--wk-bg': paper, '--wk-bg0': paper, '--wk-bg1': paper, '--wk-bg2': sheet, '--wk-surface': al(sheet, dark ? .78 : .8), '--wk-card': al(sheet, dark ? .78 : .8), '--wk-surface-2': al(ink, .07), '--wk-surface-solid': sheet, '--wk-surface-solid-2': mix(sheet, accent, .1), '--wk-ink': ink, '--wk-ink-2': soft, '--wk-ink-3': mix(soft, sheet, .22),
    '--wk-line': al(ink, .1), '--wk-line-2': al(ink, .17), '--wk-edge': `inset 0 0 0 1px ${al(hi, dark ? .1 : .7)}`, '--wk-acc': deep, '--wk-acc-2': deep, '--wk-acc-soft': al(accent, dark ? .24 : .16), '--wk-acc-fill': accent, '--wk-sel-ink': ink, '--wk-btn': accent, '--wk-btn-ink': on, '--wk-acc-grad': `linear-gradient(${accent}, ${accent})`, '--wk-acc-ink': on,
    '--wk-well': al(ink, .1), '--wk-cap': dark ? mix(sheet, '#FFFFFF', .16) : '#FFFFFF', '--wk-glass': al(sheet, .82), '--wk-btn-shadow': 'none' };
}

/** 牆：d＝東西，parts＝順序，act＝點了去哪 */
function wall(d, parts, full, act) {
  const on = parts.filter((p) => WALL[p.t]?.say(d, p)), two = full >= 500 && on.length > 1, W = two ? (full - 28) / 2 : full, out = [];
  for (let i = 0; i < on.length; i++) {
    const p = on[i], w = WALL[p.t]; if (!w.half || two) { out.push(h('section.nt-sec', { key: p.t }, w.draw(d, W, act, p))); continue; }
    const pair = [p]; while (on[i + 1] && WALL[on[i + 1].t].half && pair.length < 2) pair.push(on[++i]); out.push(h('section.nt-pair', { key: pair.map((x) => x.t).join('-'), class: pair.length < 2 && 'solo' }, pair.map((x) => h('div', { key: x.t }, WALL[x.t].draw(d, W, act, x)))));
  }
  return two ? h('div.nt-two', { key: 'wall' }, out) : out;   // 平板、電腦：兩欄
}
const READING = ['doing', 'again', 'hold'];

export function openNest(stage, o = {}) {
  if (o.user) return visit(stage, typeof o.user === 'string' ? { id: o.user } : o.user);
  return stage.push((v) => {
    let ready = false, err = null, notes = [], friends = [];
    v.el.classList.add('nt-room'); v.title('我的小窩', { big: true });
    v.right(iconBtn('eye', '誰看得到', () => set().then((m) => m.openSee(stage))), iconBtn('sliders', '佈置小窩', (e) => { const at = e.currentTarget; return set().then((m) => m.menu(stage, at)); }));
    const loadMates = () => mates.all().then((l) => { notes = l.filter((x) => !x.npc); if (v.alive && ready) v.redraw(); });
    const load = async () => { try { err = null; await den.ready(); ready = true; if (v.alive) v.redraw(); const got = await import('./moved.mjs').then((m) => m.move()); if (got) { await loadMates(); if (v.alive) { v.redraw(); if (got.goods || got.ocs || got.oshi || got.door) stage.toast('原本的東西都搬進來了'); } } } catch (e) { if (!ready) err = e; else stage.fail(e); if (v.alive) v.redraw(); } };
    const act = {
      shelf: () => o.tab ? o.tab('list') : go(stage, 'library'), work: (i) => import('./work.mjs').then((m) => m.openWork(stage, { id: i.id })), oshi: () => go(stage, 'oshi'), person: (p) => import('./oshi.mjs').then((m) => m.openOne(stage, { id: p.id })), goods: () => go(stage, 'goods'), good: (g) => import('./goods.mjs').then((m) => m.openOne(stage, { id: g.id })),
      tickets: () => go(stage, 'vault', { t: 'ticket' }), ticket: (p) => go(stage, 'vault', { id: p.id }), ocs: () => o.tab ? o.tab('oc') : go(stage, 'oc'), oc: (x) => import('./oc.mjs').then((m) => m.openOne(stage, { id: x.id })), music: () => set().then((m) => m.editMusic(stage)), notice: () => set().then((m) => m.editNotice(stage)), mates: () => import('./mates.mjs').then((m) => m.openMates(stage))
    };
    const ADD = { now: () => den.needMain().then((l) => go(stage, 'list', { id: l.id })), shelf: () => import('./addworks.mjs').then(async (m) => m.openAddWorks(stage, { list: (await den.needMain()).id })), oshi: () => import('./oshi-edit.mjs').then((m) => m.openEdit(stage, { state: 'in' })), cabinet: () => import('./goods.mjs').then((m) => m.openEdit(stage)), ticket: act.tickets, oc: () => import('./oc-edit.mjs').then((m) => m.openEdit(stage)), music: act.music, notice: act.notice, mates: act.mates };
    v.draw(() => {
      if (!ready || den.fresh) return err ? broken(err, load) : waiting();
      const r = room(), W = inner(v), main = den.main(), works = main ? den.items(main.id, { sort: 'at' }).filter((i) => i.state !== 'wait') : [], who = me();
      const d = { now: works.filter((i) => READING.includes(i.state)), books: works.filter((i) => i.state !== 'want'), count: works.length, oshi: people().filter((p) => !['out', 'fade'].includes(p.state)), goods: goods().filter((g) => !gone(g) && g.state === 'done'), tickets: pieces('ticket').sort((a, b) => b.at - a.at), ocs: ocs(), mates: notes.length, friends };
      if (!d.books.length) d.books = works; const parts = r.parts.filter((p) => !p.off), none = parts.filter((p) => !WALL[p.t].say(d, p) && !(p.t === 'now' && !works.length));
      const x = r.door, named = x.name || who?.nickname; v.title(named ? h('span', { 'data-no-hans': '' }, named) : '我的小窩', { big: true });
      return [h('button.nt-open', { key: 'door', onclick: () => set().then((m) => m.editDoor(stage)), 'aria-label': '佈置門口' }, door(x, { nick: who?.nickname, person: who })), wall(d, parts, W, act),
        none.length > 0 && h('section.nt-more', { key: 'more' }, h('h2', '還沒擺出來'), h('div', none.map((p) => h('button', { key: p.t, onclick: ADD[p.t] }, icon(p.icon, 20), h('span', p.name)))))];
    });
    v.on(den.on(() => ready && v.redraw())); const ro = new ResizeObserver(() => ready && v.redraw()); ro.observe(v.body); v.on(() => ro.disconnect()); v.onShow(loadMates);
    load().then(loadMates); if (signedIn()) import('../social/share.mjs').then((m) => m.contacts((c) => { friends = c.friends || []; if (v.alive && ready) v.redraw(); })).catch(() => {});
    v.nestReload = load;
  });
}

// ---------- 客人 ----------
function visit(stage, user) {
  return stage.push((v) => {
    let r = undefined, err = null, d = { now: [], books: [], count: 0, oshi: [], goods: [], tickets: [], ocs: [], mates: 0, friends: [] };
    let who = user; const nick = () => nameOf(who), title = () => { const n = r?.door?.name || (who.id && (who.remark || who.nickname || who.nick) ? nick() : ''); return n ? h('span', { 'data-no-hans': '' }, n + ' 的小窩') : '小窩'; };
    v.el.classList.add('nt-room'); v.title(title(), { big: true });
    const see = (t) => r.parts.some((p) => p.t === t), of = (k) => r.faces.filter((f) => f.raw === k);
    const load = async () => {
      try {
        err = null; r = await theirs(user.id); if (!v.alive) return; if (!r) { v.redraw(); return; } v.title(title(), { big: true }); const w = skin(r.door); if (w) { v.el.classList.add('so', 'nt-skin'); v.el.classList.toggle('nt-lit', lum(r.door.skin.paper) >= .3); for (const k in w) v.el.style.setProperty(k, w[k]); }
        const main = r.faces.find((f) => f.main); d.main = main; v.redraw();
        const open = async (k) => (await Promise.all(of(k).map((f) => den.open({ id: f.id })))).flatMap((x) => x?.items || []);
        await Promise.all([main && (see('now') || see('shelf')) && den.open({ id: main.id }).then((x) => {   // 正在看、書架都是他那份坑單的一角
          const l = (x?.items || []).filter((i) => i.state !== 'wait'), read = l.filter((i) => i.state !== 'want'); if (see('now')) d.now = l.filter((i) => READING.includes(i.state)); if (see('shelf')) { d.books = read.length ? read : l; d.count = main.n; }
        }), see('oshi') && open('oshi').then((l) => { d.oshi = l.map(asPerson).filter((p) => !['out', 'fade'].includes(p.state)); }), see('cabinet') && open('goods').then((l) => { d.goods = l.map(asGood).filter((g) => g.state === 'done'); }), see('ticket') && open('vault').then((l) => { d.tickets = l.map(asPiece).filter((p) => p.t === 'ticket'); }), see('oc') && open('oc').then((l) => { d.ocs = l.map(asOc); })]);
      } catch (e) { err = e; } if (v.alive) v.redraw();
    };
    const u = { id: user.id, get nickname() { return nick(); } }, act = { shelf: () => go(stage, 'library', { user: u }), work: () => d.main && go(stage, 'list', { id: d.main.id }), oshi: () => go(stage, 'oshi', { user: u }), person: () => go(stage, 'oshi', { user: u }), goods: () => go(stage, 'goods', { user: u }), good: () => go(stage, 'goods', { user: u }), tickets: () => go(stage, 'vault', { user: u }), ticket: () => go(stage, 'vault', { user: u }), ocs: () => go(stage, 'oc', { user: u }), oc: (x) => import('./oc.mjs').then((m) => m.openOne(stage, { o: x, all: d.ocs })), music: () => {}, notice: () => stage.sheet({ title: '公告', body: h('p.nt-full', { 'data-no-hans': '' }, r.parts.find((p) => p.t === 'notice').x.text) }), mates: () => {} };
    v.draw(() => {
      if (r === undefined) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      if (!r) return empty({ icon: 'door', title: '這間小窩沒有開門' });
      return [door(r.door, { nick: nick(), person: user.id ? { ...who, nickname: nick() } : null }), wall(d, r.parts, inner(v), act)];
    });
    const ro = new ResizeObserver(() => r && v.redraw()); ro.observe(v.body); v.on(() => ro.disconnect()); load();
    // 相框裡沒放照片的，用他的頭像；進來的地方不一定帶得到，是好友就從通訊錄補
    if (user.id && !user.avatar && signedIn()) import('../social/share.mjs').then((m) => m.contacts((c) => { const f = (c.friends || []).find((x) => x.id === user.id); if (!f || !v.alive) return; who = { ...f, ...user, avatar: f.avatar }; v.title(title(), { big: true }); if (r) v.redraw(); })).catch(() => {});
  });
}
export { door, seeName, partOf, old };
