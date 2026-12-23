// 角色祭壇：一個可以布置的小空間。背景、燭光與小燈、照片、周邊、花、卡片、一句話，全部自由擺放（board.mjs）。
//   openAltars(stage)  全部；openAltar(stage, { id | oshi })  一座；scene(piece, 寬)  只看不動的樣子（主頁、好友、圖片）
// 存在虛擬收藏 t='altar'：d＝{ o 推角編號, n 名字, c 應援色, b 'MM-DD' 生日, bg 背景, say 那句話, on 燭光亮不亮 }，x.a 桌上的東西
// 生日當天：蠟燭自己亮起來，桌上多一塊小蛋糕，花瓣慢慢落（減少動態時是靜止的幾片）。
import { h, svg, icon, iconBtn, btn, field, input, waiting, empty, css } from '../social/kit.mjs';
import { den, people, person, pieces, piece, keep, toss, cpName, colorOf, plate, photo, art, goods, ship, shoot, shown, mix, nothing, ghost, tools } from './made.mjs';
import { Board, nid } from './board.mjs';
import { nextOf, readDay } from './oshi-days.mjs';
await css(import.meta.url, './oshi-altar.css');

const W = 300, H = 430;
export const BACKS = [['mist', '晨窗'], ['night', '夜空'], ['drape', '布幔'], ['wood', '木櫃'], ['water', '水面']];
const P = (d, fill, o) => svg('path', { d, fill: fill || 'none', ...o }), L = (d, c, w = 1, o) => P(d, 'none', { stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o });
const S = (box, ...k) => svg('svg', { viewBox: box, 'data-so': '', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMax meet' }, k);
const flame = (x, y, k = 1) => svg('g.al-fl', { transform: `translate(${x} ${y}) scale(${k})` }, P('M0-15C5-9 6.500-5 5.500-1 4.500 3-4.500 3-5.500-1-6-5-2-8 0-15z', '#F6C66E'), P('M0-9C2.500-5 3-3 2.500-1 2 1.500-2 1.500-2.500-1-3-3-1-5 0-9z', '#FFF6DC'));
const petal = (x, y, r, c) => P('M0 0C-5-4-5-11 0-13 5-11 5-4 0 0z', c, { transform: `translate(${x} ${y}) rotate(${r})` }), bloom = (x, y, k, c, m = '#F2DFA8') => svg('g', { transform: `translate(${x} ${y}) scale(${k})` }, [0, 72, 144, 216, 288].map((r) => petal(0, 0, r, c)), svg('circle', { r: 3, fill: m }));
// 擺飾：[名稱, 寬, 高, 畫法(應援色, 亮不亮)]。單位和檯面一樣
export const THINGS = {
  candle: ['蠟燭', 26, 62, (c, on) => S('0 0 26 62', P('M6 24h14v34a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z', '#F7F2E8'), P('M6 24h14v6q-2 5-4 1t-4 3-6-2z', '#fff'), L('M13 24v-5', '#6B5C52', 1.2), on && flame(13, 19, .95), P('M2 57h22v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z', '#B7A88C'))],
  tall: ['長燭', 24, 104, (c, on) => S('0 0 24 104', P('M8.500 24h7v58h-7z', mix(c, '#FFFFFF', .62)), L('M12 24v-5', '#6B5C52', 1.2), on && flame(12, 19, .9), P('M5 82h14l-2 7H7zM10.500 89h3v8h-3z', '#A9B4C2'), P('M3 98q9-4 18 0v4H3z', '#98A4B4'))],
  lamp: ['小燈', 58, 92, (c, on) => S('0 0 58 92', on && svg('ellipse', { cx: 29, cy: 48, rx: 29, ry: 24, fill: '#FBE7B6', opacity: .42 }), P('M16 10h26l11 32H5z', on ? '#FBEBC6' : '#EDE9E0'), L('M16 10h26l11 32H5z', '#CDBF9F', .8), P('M27 42h4v38h-4z', '#A69B88'), P('M15 86q14-10 28 0v4H15z', '#A69B88'))],
  string: ['燈串', 210, 44, (c, on) => S('0 0 210 44', L('M2 6Q36 40 70 12T140 14 208 6', '#8C98A8', .9), [[18, 21], [36, 27], [56, 21], [82, 9], [104, 14], [126, 19], [150, 13], [172, 15], [192, 12]].map(([x, y]) => [on && svg('circle', { cx: x, cy: y + 5, r: 8, fill: '#FBE3AE', opacity: .45 }), svg('circle', { cx: x, cy: y + 5, r: 3, fill: on ? '#FFF3CF' : '#E4E4E0', stroke: '#C9B98E', 'stroke-width': .5 })]))],
  vase: ['瓶花', 62, 112, (c) => S('0 0 62 112', L('M31 74C29 52 22 40 17 30M31 74c0-28 1-42 3-58M31 74c3-22 10-30 16-36M25 50l-9-2M35 44l8-6', '#8CA38C', 1.3), P('M16 48q-9-2-11-9 9-1 11 9zM43 38q3-9 12-9-2 9-12 9z', '#A9BDA4'), bloom(17, 27, 1.02, mix(c, '#FFFFFF', .42)), bloom(34, 15, 1.12, '#FBF8F4'), bloom(48, 36, .84, mix(c, '#FFFFFF', .2)), P('M22 74h18c-1 8 7 12 7 22 0 8-5 13-9 13H24c-4 0-9-5-9-13 0-10 8-14 7-22z', 'rgba(214,226,238,.82)'), L('M20 92c0-6 4-9 5-14', '#fff', 1.6))],
  bunch: ['花束', 84, 74, (c) => S('0 0 84 74', L('M42 66L20 26M42 66l-6-46M42 66l12-44M42 66l26-38', '#8CA38C', 1.2), bloom(20, 26, 1, '#FBF8F4'), bloom(37, 17, 1.1, mix(c, '#FFFFFF', .34)), bloom(56, 21, 1, mix(c, '#FFFFFF', .6)), bloom(69, 32, .84, '#FBF8F4'), bloom(45, 34, .9, mix(c, '#FFFFFF', .12)), P('M22 38l40 0-14 30H36z', 'rgba(250,248,243,.92)'), L('M28 40l12 26M56 40L45 66', '#DCD5C6', .8), P('M34 56q8 5 16 0l2 6q-10 6-20 0z', mix(c, '#FFFFFF', .3)))],
  cake: ['小蛋糕', 70, 66, (c, on) => S('0 0 70 66', L('M35 20v10', mix(c, '#FFFFFF', .3), 3), on && flame(35, 18, .8), P('M12 36q0-6 23-6t23 6v18H12z', '#FCF7EE'), P('M12 36q0-6 23-6t23 6v5q-4 6-8 0-4 7-8 0-4 6-7 0-4 6-8 0-4 7-8 0-3 5-7 0z', mix(c, '#FFFFFF', .5)), svg('ellipse', { cx: 35, cy: 57, rx: 32, ry: 6, fill: '#E3E8EE' }), P('M12 54q23 6 46 0v2q-23 7-46 0z', '#EFE6D6'))],
  cup: ['茶', 48, 44, (c) => S('0 0 48 44', L('M20 12q-4-4 0-8M27 12q-4-4 0-8', '#B9C2CD', 1.2), P('M9 16h28v10c0 8-6 12-14 12S9 34 9 26z', '#FAF8F3'), L('M37 19h4q4 0 4 5t-9 6', '#E2DDD1', 2.4), L('M11 22h24', c, 1.4), svg('ellipse', { cx: 23, cy: 40, rx: 20, ry: 3.4, fill: '#E7E9EC' }))],
  star: ['紙星', 34, 34, (c) => S('0 0 34 34', P('M17 2l4.500 10 10.500 1.200-7.800 7.200L26.500 31 17 25.500 7.500 31l2.300-10.600L2 13.200 12.500 12z', mix(c, '#FFFFFF', .42)), L('M17 2v23.500M2 13.200l24.500 17.800M32 13.200L7.500 31', 'rgba(255,255,255,.7)', .7))],
  book: ['書', 76, 26, (c) => S('0 0 76 26', P('M4 14h68v10H4z', mix(c, '#2B3440', .2)), P('M8 16h64v6H8z', '#F4EFE4'), P('M10 3h58v10H10z', mix(c, '#FFFFFF', .3)), P('M10 5h55v6H10z', '#FAF7F0'), L('M10 3v10M4 14v10', 'rgba(30,40,55,.3)', 1.4))]
};
const sizeOf = (it) => (it.t === 'pic' ? [84, 84 * 1.28] : it.t === 'good' ? (it.f === '徽章' ? [54, 54] : it.f === '色紙' ? [74, 82] : it.f === '小卡' ? [50, 76] : [66, 92]) : it.t === 'card' ? [92, 60] : it.t === 'plate' ? [96, 128] : THINGS[it.t] ? THINGS[it.t].slice(1, 3) : [40, 40]);
const draw = (d, on) => (it) => (it.t === 'pic' ? h('span.al-pic', photo(it.i)) : it.t === 'good' ? h('span.al-good', { class: { 徽章: 'badge', 色紙: 'board', 小卡: 'cardy' }[it.f] || 'stand' }, photo(it.i)) : it.t === 'card' ? h('span.al-card', h('b', { 'data-no-hans': '' }, it.w)) : it.t === 'plate' ? h('span.al-plate', plate({ name: d.n || '', work: '', color: d.c, cover: it.i || '', k: 'solo', mem: [] }, { sub: false })) : THINGS[it.t]?.[3](d.c || '#8E8CC4', on) || h('i'));
const today = (d) => nextOf(readDay(d.b))?.left === 0;
const back = (d, party) => h('div.al-bg', { class: [BACKS.some((x) => x[0] === d.bg) ? d.bg : 'mist', d.on !== false && 'lit'], style: { '--c': d.c || '#8E8CC4' }, 'aria-hidden': 'true' }, h('i.wall'), h('i.deco'), h('i.table'), h('i.glow'), party && h('i.fall', [0, 1, 2, 3, 4, 5, 6].map((n) => h('u', { style: { '--n': n } }))));
/** 只看不動的一座 */
export function scene(p, w = 350) {
  const d = p.d, party = today(d), on = party || d.on !== false, k = w / W, items = [...(p.x.a || []), ...(party ? [{ id: 'cake', t: 'cake', x: 178, y: 362, s: 1 }] : [])], dr = draw(d, on);
  return h('div.al-scene', { style: { width: w + 'px', height: w * H / W + 'px' } }, back(d, party), items.map((it) => { const [iw, ih] = sizeOf(it), s = it.s || 1; return h('div.al-it', { key: it.id, style: { width: iw * k * s + 'px', height: ih * k * s + 'px', transform: `translate(${it.x * k}px,${it.y * k}px) translate(-50%,-50%) rotate(${it.r || 0}deg)` } }, dr(it)); }), (party || d.say) && h('p.al-say', { 'data-no-hans': '' }, party ? '今天是' + d.n + '的生日' : d.say));
}

/** 第一次：先擺好一個能看的，不是空桌子 */
const start = (p) => ({ d: { o: p.id, n: p.k === 'cp' ? cpName(p) : p.name, c: colorOf(p), b: readDay(p.birth).slice(-5), bg: 'mist', say: '', on: true }, a: [{ id: nid(), t: 'plate', x: 150, y: 262, s: 1.3, ...(p.cover ? { i: p.cover } : {}) }, { id: nid(), t: 'vase', x: 48, y: 296, s: 1.12 }, { id: nid(), t: 'tall', x: 240, y: 300, s: 1 }, { id: nid(), t: 'candle', x: 268, y: 342, s: .96 }, { id: nid(), t: 'star', x: 94, y: 374, s: .8, r: -14 }] });

export function openAltars(stage) {
  return stage.push((v) => {
    v.title('角色祭壇').right(iconBtn('plus', '新祭壇', () => fresh(stage))); let ok = false; den.ready().then(() => { ok = true; v.redraw(); });
    v.draw(() => {
      if (!ok) return waiting(); const l = pieces('altar'), w = Math.min(560, (v.body.clientWidth || innerWidth)) - 40; if (!l.length) return nothing({ art: ghost(['M14 88h92M22 88v18M98 88v18', 'M46 86V46h28v40M52 80V52h16v28', 'M28 86V68h8v18M32 66c-4-4 0-6 0-10 3 4 4 7 0 10', 'M84 86c-4-8 4-10 2-18h10c-2 8 6 10 2 18zM91 68V54M91 54c-8 0-8-9 0-9s8 9 0 9']), title: '還沒有祭壇', action: { label: '布置一座', onclick: () => fresh(stage) } });
      return h('div.al-list', l.map((p) => h('button', { key: p.id, onclick: () => openAltar(stage, { id: p.id }), oncontextmenu: (e) => { e.preventDefault(); stage.menu(e.currentTarget, [{ icon: 'trash', label: '刪除', bad: true, run: () => toss(stage, p.id) }]); } }, scene(p, w), h('b', { 'data-no-hans': '' }, p.d.n), h('small', shown(p.id) ? '好友可見' : ''))));
    });
    v.on(den.on(() => v.redraw()));
  });
}
async function fresh(stage) { const l = people(); if (!l.length) { stage.toast('先新增一位推角'); return; } const id = l.length === 1 ? l[0].id : await stage.choose({ title: '為誰布置', items: l.map((p) => ({ id: p.id, title: cpName(p), lead: h('span.od-dot', plate(p, { flat: true })) })) }); if (id) openAltar(stage, { oshi: id }); }

export function openAltar(stage, { id, oshi } = {}) {
  return stage.push((v) => {
    let pid = id, d = null, b = null, t = 0, dirty = false; v.title('祭壇'); v.el.classList.add('al-page');
    const boot = async () => {
      await den.ready(); const src = pid ? piece(pid) : null; if (pid && !src) { v.draw(() => empty({ title: '這座祭壇已經刪掉了' })); return; } const s = src ? { d: { ...src.d }, a: src.x.a || [] } : start(person(oshi)); d = s.d; if (d.o) { const p = person(d.o); if (p) Object.assign(d, { n: cpName(p), c: colorOf(p), b: readDay(p.birth).slice(-5) }); }
      v.title(h('span', { 'data-no-hans': '' }, d.n)); b = new Board({ w: W, h: H, items: s.a, class: 'al-board', draw: (it) => draw(d, lit())(it), size: sizeOf, min: .35, max: 2.6, label: (it) => (it.t === 'pic' ? '照片' : it.t === 'good' ? '周邊' : it.t === 'card' ? '卡片' : it.t === 'plate' ? '主角' : THINGS[it.t]?.[0]), onpick: () => bar(), onchange: () => { dirty = true; clearTimeout(t); t = setTimeout(save, 700); bar(); } });
      if (!src) { dirty = true; save(); } v.on(() => { b.stop(); clearTimeout(t); if (dirty) save(); }); layout(); bar();
    };
    const lit = () => today(d) || d.on !== false;
    const save = async () => { dirty = false; try { const r = await keep({ ...(pid ? { id: pid } : { t: 'altar' }), title: d.n + '的祭壇', d, a: b.items.map((x) => ({ ...x, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, s: Math.round(x.s * 100) / 100 })) }); pid = r.id; } catch (e) { stage.fail(e); } };
    const layout = () => { v.draw(() => h('div.al-room', { key: 'room' }, h('div.al-frame', { keep: true, key: 'fr', ref: (el) => { if (!el.firstChild) { el.append(h('div.bgbox'), b.el); } const w = Math.min((v.body.clientWidth || innerWidth) - 40, ((v.body.clientHeight || innerHeight - 140) - 24) * W / H, 560); el.style.width = w + 'px'; el.style.height = w * H / W + 'px'; paintBg(el); requestAnimationFrame(() => b.fit()); } }))); };
    const paintBg = (el = v.el.querySelector('.al-frame')) => { const box = el?.querySelector('.bgbox'); if (box) box.replaceChildren(back(d, today(d)), ...(d.say || today(d) ? [h('p.al-say', { 'data-no-hans': '' }, today(d) && !d.say ? '今天是' + d.n + '的生日' : d.say)] : [])); };
    const change = (p) => { Object.assign(d, p); paintBg(); for (const el of b.nodes.values()) el.__key = ''; b.set(b.items); };
    const add = async (it) => { if (b.items.length >= 60) { stage.toast('放滿了，先拿掉幾件'); return; } b.add({ x: 150, y: 330, ...it }); };
    const bar = () => {
      const on = b?.picked; v.right(iconBtn('undo', '復原', () => b.undo(), { disabled: !b?.past.length }), iconBtn('share', '分享', async () => { clearTimeout(t); await save(); ship(stage, { id: pid, name: d.n + '的祭壇', make: () => shoot(scene(piece(pid), 360)) }); }));
      v.foot(on ? tools([['to-front', '往前', () => b.order(on.id, 'up')], ['to-back', '往後', () => b.order(on.id, 'down')], ['minus', '縮小', () => b.edit(on.id, { s: Math.max(.35, on.s / 1.12) })], ['plus', '放大', () => b.edit(on.id, { s: Math.min(2.6, on.s * 1.12) })], ['turn', '轉', () => b.edit(on.id, { r: ((on.r || 0) + 15) % 360 })], on.t === 'card' ? ['pencil', '改字', () => word(on)] : ['copy', '再一個', () => b.copy(on.id)], ['trash', '拿掉', () => b.drop(on.id)]])
        : tools([['flower', '擺飾', deco], ['image', '照片', async () => { const i = await art(stage, { side: 700, bytes: 160000 }); if (i) add({ t: 'pic', i, y: 210 }); }], ['shopping-bag', '周邊', fromGoods], ['pencil', '卡片', () => word()], ['quote', '一句話', say], ['layers', '背景', bg], [d?.on === false ? 'lightbulb' : 'flame', d?.on === false ? '點燈' : '熄燈', () => { change({ on: d.on === false }); bar(); }]]));
    };
    const deco = () => { const s = stage.sheet({ title: '擺飾', body: h('div.al-pick', Object.entries(THINGS).map(([k, x]) => h('button', { onclick: () => { s.close(); add({ t: k, y: k === 'string' ? 46 : 350 }); } }, h('span', x[3](d.c, true)), x[0]))) }); };
    const bg = () => { const s = stage.sheet({ title: '背景', body: () => h('div.al-backs', BACKS.map(([k, n]) => h('button', { key: k, 'aria-pressed': (d.bg || 'mist') === k, onclick: () => { change({ bg: k }); s.redraw(); } }, h('span', back({ ...d, bg: k })), n))) }); };
    const say = async () => { const x = await stage.ask({ title: '一句話', value: d.say, max: 40, placeholder: '寫給他', raw: true }); if (x != null) change({ say: x }); };
    const word = async (it) => { const x = await stage.ask({ title: '卡片', value: it?.w || '', max: 40, placeholder: '寫在卡片上', allowEmpty: false, raw: true }); if (!x) return; if (it) b.edit(it.id, { w: x }); else add({ t: 'card', w: x, y: 366 }); };
    const fromGoods = async () => { const l = goods().filter((g) => g.cover && !['want', 'drop'].includes(g.state)); if (!l.length) { stage.toast('周邊還沒有照片'); return; } const s = stage.sheet({ title: '擺上周邊', full: l.length > 9, body: h('div.md-grid', l.map((g) => h('button', { 'aria-label': g.name, onclick: () => { s.close(); add({ t: 'good', i: g.cover, f: g.type }); } }, photo(g.cover)))) }); };
    boot().catch((e) => stage.fail(e));
  });
}
