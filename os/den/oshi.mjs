// 推角圖鑑：一面收藏牆。本命掛在正中間最大，其他推圍著；團推是橫幅、CP 是兩格相連的框。
//   openOshi(stage, { user })   我的牆；給 user 就是他讓我看的那一面（唯讀）
//   openOne(stage, { id | p })  一位推角
// 資料在 kind='oshi' 的坑單（store.mjs），怎麼讀在 made.mjs。角色圖一律是本人放的；沒有圖就用名字排字牌。
import { h, svg, icon, iconBtn, btn, row, list, section, empty, waiting, broken, name, nameOf, avatar, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { inner, den, home, people, person, asPerson, cpName, plate, colorOf, fanName, photo, scribble, seed, inkOn, mix, goods, kept, pieces, asPiece, ship, shoot, ghost, nothing, toss } from './made.mjs';
import { daysOf, upcoming, daysSince, leftSay, sayDay } from './oshi-days.mjs';
import { tally, total, mainOf } from './money.mjs';
await css(import.meta.url, './oshi.css');
const more = () => import('./oshi-more.mjs'), edit = () => import('./oshi-edit.mjs'), altar = () => import('./oshi-altar.mjs');

// ---------- 牆 ----------
export const FORMS = [['stand', '立牌'], ['board', '色紙'], ['card', '小卡'], ['badge', '徽章']];
const RATIO = { stand: 1.36, board: 1.13, card: 1.52, badge: 1 };
export const formOf = (p) => (p.k === 'group' ? 'banner' : p.k === 'cp' ? 'pair' : RATIO[p.form] ? p.form : FORMS[seed(p.name) % 4][0]);
/** 掛法：第一位在中間最大，左右兩排小的繞著，剩下的往下掛，每一直排起點錯開。只算位置，不碰畫面 */
export function hang(all, W) {
  const out = [], wide = W > 560, cols = wide ? 4 : 3, gap = 16, label = 30, solo = all.filter((p) => p.k === 'solo');
  const lead = all.find((p) => p.state === 'in') || solo[0] || all[0]; if (!lead) return { out, H: 0 };
  const flat = lead.k !== 'solo', hw = flat ? Math.min(W * .74, 300) : wide ? 236 : Math.min(186, W * .53), hh = hw * (flat ? .68 : 1.34), top = 40, rest = all.filter((p) => p !== lead);
  out.push({ p: lead, x: (W - hw) / 2, y: top, w: hw, h: hh, form: 'lead' });
  const sw = (W - hw) / 2 - 14, colH = Array(cols).fill(top + hh + (flat ? 78 : 82)), end = top + hh + 26, side = [top + 26, top - 6];
  if (!flat && sw > 54) {
    const w = Math.min(sw, 132), pick = rest.filter((p) => p.k === 'solo').slice(0, wide ? 6 : 6);
    for (const p of pick) { const s = side[0] <= side[1] ? 0 : 1, form = formOf(p), hgt = w * RATIO[form]; if (side[s] + hgt > end) { if (side[1 - s] + hgt > end) continue; } const t = side[s] + hgt > end ? 1 - s : s; out.push({ p, x: t ? W - w : 0, y: side[t], w, h: hgt, form, small: true }); side[t] += hgt + (told(p) ? 8 : label) + 10; rest.splice(rest.indexOf(p), 1); }
    colH[0] = Math.max(side[0] + 8, end + 20); colH[cols - 1] = Math.max(side[1] + 8, end + 20);
  }
  const cw = (W - gap * (cols - 1)) / cols, X = (c) => c * (cw + gap);
  if (!flat) for (let c = 1; c < cols - 1; c++) colH[c] = top + hh + 88;
  for (const p of rest) {
    const form = formOf(p), big = form === 'banner' || form === 'pair';
    if (big) { let at = 0, y = 1e9; for (let c = 0; c + 1 < cols; c++) { const m = Math.max(colH[c], colH[c + 1]); if (m < y) { y = m; at = c; } } const w = cw * 2 + gap, hgt = w * (form === 'banner' ? .5 : .62); out.push({ p, x: X(at), y, w, h: hgt, form }); colH[at] = colH[at + 1] = y + hgt + (told(p) ? 6 : label) + 24; } else { const c = colH.indexOf(Math.min(...colH)), hgt = cw * RATIO[form]; out.push({ p, x: X(c), y: colH[c], w: cw, h: hgt, form }); colH[c] += hgt + (told(p) ? 6 : label) + 24; }
  }
  return { out, H: Math.max(top + hh + 74, ...out.map((o) => o.y + o.h + label + 6)) };
}
const said = (p) => { const n = daysSince(p.since); return n == null ? p.work : p.state === 'done' ? p.work : n < 1 ? '今天入坑' : '推了 ' + n.toLocaleString('en-US') + ' 天'; };
/** 掛在牆上的一件 */
export function hung(o, onclick) {
  const { p, form } = o, color = colorOf(p), lead = form === 'lead';
  return h(onclick ? 'button.os-it' : 'span.os-it', { key: p.id, class: [form, p.state, o.small && 'small'], style: { left: o.x + 'px', top: o.y + 'px', width: o.w + 'px', '--h': o.h + 'px', '--c': color }, onclick, 'aria-label': cpName(p) + '，' + fanName(p.state) + (p.work ? '，' + p.work : '') },
    h('span.os-fr', { class: lead && 'md-iris' }, h('span.os-art', plate(p, { sub: lead || o.w > 90, flat: o.w < 60 })), form === 'badge' && h('i.shine'), form === 'stand' && h('i.foot'), p.k === 'cp' && h('i.knot'), p.state === 'done' && h('i.leaf', svg('svg', { viewBox: '0 0 24 24', 'data-so': '' }, svg('path', { d: 'M4 20C9 15 14 10 20 4M8 16c-3-1-4-3-4-6 3 0 5 2 5 5M12 12c-2-2-2-4-1-7 3 1 4 3 3 6M10 14c1 3 3 4 6 4 0-3-2-5-5-5M14 10c2 2 4 2 6 1-1-3-3-4-5-3' })))),
    !told(p) && h('b.os-nm', { 'data-no-hans': '' }, cpName(p)), lead && h('small', said(p)));
}
export function wall(all, W, onclick) {
  const g = hang(all, W), lead = g.out[0];
  return h('div.os-wall', { key: 'wall', style: { height: g.H + 'px' } }, lead && svg('svg.os-line', { viewBox: `0 0 ${W} ${g.H}`, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: threads(g.out, W) })), g.out.map((o) => hung(o, onclick && (() => onclick(o.p)))));
}
/** 字牌上已經寫了名字，下面就不再寫一次 */
const told = (p) => !p.cover && p.k !== 'group';
/** 掛畫的細線：從上緣垂到框上，兩條收在一個釘子上 */
const threads = (out, W) => out.filter((o) => ['lead', 'board', 'banner', 'pair'].includes(o.form)).map((o) => { const cx = o.x + o.w / 2, up = o.form === 'lead' ? 34 : 15; return `M${o.x + o.w * .2} ${o.y + 2}L${cx} ${o.y - up}L${o.x + o.w * .8} ${o.y + 2}M${cx - 1.6} ${o.y - up}a1.6 1.6 0 1 0 3.2 0a1.600 1.600 0 1 0-3.200 0`; }).join('');

const bare = () => ghost(['M20 14h80', 'M44 24L60 14l16 10M40 24h40v56H40z', 'M8 40h24v32H8zM88 36h24v36H88z', 'M46 70c3-10 8-14 14-14s11 4 14 14M60 54a9 9 0 1 0 0-18 9 9 0 0 0 0 18', 'M52 88h16M56 94h8']);

export function openOshi(stage, { user, id } = {}) {
  if (user) return theirs(stage, typeof user === 'string' ? { id: user } : user);
  return stage.push((v) => {
    let ready = false, err = null; v.isRoom = 'oshi'; v.title('推角圖鑑', { big: true });
    v.right(iconBtn('share', '分享', () => share(stage)), iconBtn('plus', '新增推角', () => edit().then((m) => m.openEdit(stage))));
    const load = () => home('oshi').then(() => { ready = true; err = null; if (v.alive) { v.redraw(); if (id) { const p = person(id); id = null; if (p) openOne(stage, { id: p.id }); } } }, (e) => { err = e; if (v.alive) v.redraw(); });
    v.draw(() => {
      if (!ready) return err ? broken(err, load) : waiting();
      const all = people(), W = wide(v) - 40; if (!all.length) return nothing({ art: bare(), title: '掛上第一位推角', action: { label: '新增本命', onclick: () => edit().then((m) => m.openEdit(stage, { state: 'in' })) } });
      const next = upcoming(all)[0], ls = den.list(all[0].list), pics = all.reduce((n, p) => n + p.pics.length, 0), g = goods().filter(kept), al = pieces('altar').length, tags = (ls?.note || '').split('・').filter(Boolean), first = all.map((p) => p.since.slice(0, 4)).filter(Boolean).sort()[0];
      return [
        next && next.left <= 30 ? h('button.os-next', { key: 'next', class: next.left === 0 && 'now', onclick: () => more().then((m) => m.openDays(stage)) }, h('i', { style: { '--c': colorOf(next.p) } }), h('span', h('b', { 'data-no-hans': '' }, cpName(next.p)), ' ' + next.t), h('em', leftSay(next.left))) : null,
        h('div.os-room', { key: 'room' }, wall(all, W, (p) => openOne(stage, { id: p.id }))),
        list(row({ key: 'a', icon: 'flame', title: '角色祭壇', value: al ? al + ' 座' : '未布置', onclick: () => altar().then((m) => m.openAltars(stage)) }),
          row({ key: 'd', icon: 'cake', title: '紀念日', value: next ? leftSay(next.left) : '未設定', onclick: () => more().then((m) => m.openDays(stage)) }),
          row({ key: 'h', icon: 'history', title: '推角歷史', value: first ? first + ' 年起' : '', onclick: () => more().then((m) => m.openHistory(stage)) }),
          row({ key: 'p', icon: 'images', title: '推角相冊', value: pics ? pics + ' 張' : '沒有圖片', onclick: () => more().then((m) => m.openAlbum(stage)) }),
          row({ key: 't', icon: 'tag', title: '同好標籤', value: tags.length ? tags.length + ' 個' : '未設定', onclick: () => more().then((m) => m.openLikes(stage)) }),
          row({ key: 'g', icon: 'shopping-bag', title: '周邊收藏', value: g.length ? g.reduce((n, x) => n + x.num, 0) + ' 件' : '還沒有', onclick: () => go(stage, 'goods') }),
          row({ key: 'v', icon: 'sparkles', title: '虛擬收藏', value: '痛包・票根', onclick: () => go(stage, 'vault') }))
      ];
    });
    v.on(den.on(() => v.redraw())); const ro = new ResizeObserver(() => ready && v.redraw()); ro.observe(v.body); v.on(() => ro.disconnect()); load();
  });
}
const wide = (v) => inner(v, 680) + 40;
async function share(stage) {
  const l = await home('oshi'), k = await stage.choose({ title: '分享', items: [{ id: 'pic', icon: 'image', title: '收藏牆圖片' }, { id: 'send', icon: 'send', title: '傳給好友', sub: '對方可以打開看' }, { id: 'see', icon: 'eye', title: '誰看得到', value: { me: '僅自己', friends: '好友', picked: '指定好友', public: '公開' }[l.see] }, { id: 'list', icon: 'list', title: '用坑單檢視' }] });
  if (k === 'see') (await import('./listset.mjs')).openSee(stage, { id: l.id }); else if (k === 'send') (await import('./listset.mjs')).sendList(stage, l); else if (k === 'list') (await import('./list.mjs')).openList(stage, { id: l.id });
  else if (k === 'pic') { if (!people().length) { stage.toast('先掛上一位推角'); return; } ship(stage, { name: '推角圖鑑', title: '收藏牆圖片', make: () => poster(people()) }); }
}
const poster = (all) => shoot(h('div.os-poster', h('h2', '推角圖鑑'), wall(all.slice(0, 24), 350)), { bg: true, scale: 3 });

/** 別人的牆：只有他讓我看的 */
function theirs(stage, user) {
  return stage.push((v) => {
    let data = null, err = null, tags = []; const nm = user.id && (user.remark || user.nickname || user.nick) ? h('span', name(nameOf(user)), ' 的推角') : '推角圖鑑'; v.title(nm, { big: true });
    const load = async () => { try { let l = user.items, note = [user.note]; if (!l) { l = []; note = []; for (const x of (await den.of(user.id)).filter((x) => x.kind === 'oshi')) { const r = await den.open({ id: x.id }); if (r) { l.push(...r.items); note.push(r.list.note); } } } data = l.map(asPerson); tags = [...new Set(note.flatMap((t) => String(t || '').split('・')).map((t) => t.trim()).filter(Boolean))]; err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    v.draw(() => { if (!data) return err ? broken(err, load) : waiting(); if (!data.length) return empty({ icon: 'heart', title: '沒有給你看的推角' }); return [h('div.os-room', { key: 'room' }, wall([...data].sort((a, b) => (b.state === 'in') - (a.state === 'in')), wide(v) - 40, (p) => openOne(stage, { p }))), tags.length ? section('同好標籤', h('div.os-tags', tags.map((t) => h('span.os-tag', t)))) : null]; });
    load();
  });
}
/** 坑單那邊（分享碼、聊天卡片）打開的推角坑單也用這一面牆 */
export const openShared = (stage, { list: l, items }) => theirs(stage, { id: l.owner?.id, nickname: l.owner?.nick || l.owner?.nickname, items, note: l.note });

// ---------- 一位 ----------
export function openOne(stage, { id, p: given }) {
  const mine = !given;
  return stage.push((v) => {
    const cur = () => given || person(id); v.el.classList.add('os-one');
    const bar = () => { const p = cur(); if (!p) return; v.title(''); if (mine) v.right(iconBtn('pencil', '編輯', () => edit().then((m) => m.openEdit(stage, { id }))), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu(cur())))); };
    const menu = (p) => [p.state !== 'in' && { icon: 'crown', label: '設為本命', run: () => setState(p, 'in') }, { icon: 'image', label: '存成圖片', run: () => ship(stage, { name: cpName(p), make: () => shoot(h('div.os-poster', face(p)), { bg: true }) }) }, { icon: p.hide ? 'eye' : 'eye-off', label: p.hide ? '讓好友看到' : '不公開這一位', run: () => den.put({ id, hide: !p.hide }) }, '-', { icon: 'trash', label: '刪除', bad: true, run: async () => { await toss(stage, id, '已從牆上取下'); v.close(); } }];
    v.draw(() => {
      const p = cur(); if (!p) return empty({ title: '這一位已經取下了' });
      const ds = daysOf(p).sort((a, b) => a.left - b.left), own = mine ? goods().filter((x) => x.who && (x.who === p.name || x.who === p.id)) : [], num = own.filter(kept).reduce((n, x) => n + x.num, 0), gl = own.length && den.list(own[0].list), al = mine && pieces('altar').find((a) => a.d.o === id), hist = p.hist;
      return [face(p),
        p.why && h('p.os-why', { key: 'why', 'data-no-hans': '' }, p.why),
        p.k === 'group' && p.mem.length ? section('成員', { key: 'mem' }, h('div.os-mem', p.mem.map((m, i) => h('span', { key: i, class: m.top && 'top' }, h('i', { style: { '--c': m.c || colorOf(p) } }, m.i ? photo(m.i) : plate({ name: m.n, color: m.c || colorOf(p), mem: [], k: 'solo' }, { flat: true })), h('b', { 'data-no-hans': '' }, m.n), m.top ? h('small', '單推') : null)))) : null,
        ds.length || mine ? section('紀念日', { key: 'days', more: mine && { label: '新增', onclick: () => more().then((m) => m.addDay(stage, p)) } }, ds.length ? h('div.os-days', ds.map((d) => h(mine ? 'button' : 'div', { key: d.id, onclick: mine && (() => more().then((m) => m.dayMenu(stage, d))) }, h('span', d.t, h('small', sayDay(d.date) + (d.years > 0 ? '・滿 ' + d.years + ' 年' : ''))), h('em', d.left === 0 ? h('b', '今天') : d.left > 0 ? [h('b', String(d.left)), ' 天'] : '已過')))) : h('button.os-add', { onclick: () => edit().then((m) => m.openEdit(stage, { id })) }, icon('cake', 18), '填上生日')) : null,
        p.pics.length || mine ? section('相冊', { key: 'pics', more: mine && { label: '放圖', onclick: () => more().then((m) => m.addPics(stage, id)) } }, p.pics.length ? h('div.os-strip', p.pics.map((x, i) => h('button', { key: x.i, 'aria-label': x.n || '圖片', onclick: () => more().then((m) => m.seePic(stage, { p, i, mine })) }, photo(x.i)))) : h('button.os-add', { onclick: () => more().then((m) => m.addPics(stage, id)) }, icon('image-plus', 18), '放第一張圖')) : null,
        mine ? list(row({ key: 'al', icon: 'flame', title: '祭壇', value: al ? '已布置' : '未布置', onclick: () => altar().then((m) => m.openAltar(stage, al ? { id: al.id } : { oshi: id })) }), row({ key: 'g', icon: 'shopping-bag', title: '周邊', value: [num && num + ' 件', gl && total(tally(own), mainOf(gl['x.bud'], goods()), gl['x.rate'])].filter(Boolean).join('・') || '還沒有', onclick: () => go(stage, 'goods', { who: id }) }),
          row({ key: 'b', icon: 'book', title: '紀念冊', value: pieces('album').some((a) => a.d.o === id) ? '已建立' : '未建立', onclick: () => import('./vault-album.mjs').then((m) => m.openAlbumOf(stage, { oshi: id })) })) : null,
        hist.length ? section('走過的日子', { key: 'hist' }, h('ol.os-hist', hist.map((x, i) => h('li', { key: i }, h('time', x.d.slice(0, 7).replace('-', '.')), h('span', fanName(x.s), x.t && h('small', x.t)))))) : null];
    });
    bar(); v.on(den.on(() => { bar(); v.redraw(); }));
  });
}
/** 上面那一塊：大圖、名字、推了幾天 */
function face(p) {
  const c = colorOf(p), n = daysSince(p.since), flat = p.k !== 'solo';
  return h('div.os-face', { key: 'face', class: flat && 'flat', style: { '--c': c } }, h('div.os-big.md-iris', plate(p)), h('div.os-id', h('span.st', { class: p.state }, fanName(p.state)), h('h2', { 'data-no-hans': '', class: [...cpName(p)].length > 12 && 'long' }, cpName(p)), p.work && h('p', { 'data-no-hans': '' }, p.work), p.cv && h('p.cv', 'CV ', h('span', { 'data-no-hans': '' }, p.cv)), n != null && h('p.n', h('b', n.toLocaleString('en-US')), h('small', p.state === 'done' ? '入坑至今' : '天'))), scribble(4, { class: 'md-scr s1' }), scribble(2, { class: 'md-scr s2' }));
}
/** 改狀態，順便在歷史留一筆 */
export async function setState(p, s, day = new Date().toLocaleDateString('sv')) { if (p.state === s) return; await den.put({ id: p.id, state: s, 'x.hist': [...p.hist, { d: day, s }].slice(-60) }); }
export { inkOn, mix, asPiece };
