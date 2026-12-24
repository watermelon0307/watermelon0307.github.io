// 裝扮間：上面是真的樣子（一小段聊天、我的頭像、名片角落），下面換；按「穿上」才存。
//   openOutfit(stage, { tab:'frame'｜'bub'｜'bg'｜'enter'｜'pix'｜'stk'｜'set' })
// 資料與頭像框在 wear.mjs，氣泡在 bubble.mjs，背景 backdrops.mjs，進場 enter.mjs，表情包 packs.mjs，整套 outfit-sets.mjs。
import { h, btn, chips, css, icon, row, list, section, segmented, switchRow, broken, waiting, avatar, name, range } from '../social/kit.mjs';
import { me, onLine } from './outfit-me.mjs';
import { outfit, framed, frames, frameCfg, bubbles, myWay, setWay, onLook } from './wear.mjs';
import { backdrop, toneOf } from './backdrops.mjs';
import { bgPicker } from './backdrops-pick.mjs';
import { EFFECTS, play, still, canPlay } from './enter.mjs';
import { FEST, festCfg } from './festival.mjs';
import { POP, PRESETS, ready, sameBubble, talk } from './bubble.mjs';
import { DEFAULT, drawPixel, fixPixel, randomPixel } from './pixel.mjs';
import { pixelEditor } from './pixel-edit.mjs';
import { packsPane } from './packs.mjs';
import { setsPane } from './outfit-sets.mjs';
await css(import.meta.url, './outfit.css');

export const PARTS = ['frame', 'bub', 'bg', 'enter', 'pix', 'acc'];
const TABS = [['frame', '頭像框', 'circle-user'], ['bub', '氣泡', 'message'], ['bg', '背景', 'image'], ['enter', '進場', 'sparkles'], ['pix', '形象', 'smile'], ['stk', '表情', 'sticker'], ['set', '整套', 'shirt']];
export const ACCS = ['#5B7DB1', '#7FA3C7', '#6FA79A', '#7E9B86', '#C9A24E', '#D98C6A', '#C97F8E', '#B5515F', '#8C6BA8', '#5C5F8A', '#4A5266', '#9A8674'];
const INKS = ['#BFD9F2', '#A9CDE8', '#CFE3D2', '#B7D5C8', '#F6E9CC', '#F2CE9A', '#F2D5DB', '#E3A9B4', '#D8CDEE', '#A79BCB', '#E9E6E0', '#B9C2CF', '#5B7DB1', '#33486E', '#2F3440', '#4A3F57'];
// 一不一樣只看樣子：伺服器回來的欄位順序不同、氣泡「字色是自己挑的」那個記號（伺服器不存），都不算改過
const flat = (x) => JSON.stringify(x ?? null, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([n, y]) => y != null && !(n === 'ink' && v.mi)).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
export const same = (a, b) => flat(a) === flat(b);

/** 一小幅真的樣子：聊天背景、氣泡、頭像框、名片角落。裝扮間與整套的小卡共用 */
export function scene(look, { cls = '', lines, face = 46, card = true, mini = false } = {}) {
  const who = me() || { id: 'me', nickname: '我' }, tone = look.bg ? toneOf(look.bg) : document.documentElement.classList.contains('wk-night') ? 'dark' : 'light', chat = look.bg?.k === 'img' ? 'photo' : tone;
  const mine = h('span.of-f', { key: 'f' + JSON.stringify(look.frame || '') }, framed({ ...who, nickname: who.nickname }, face, look.frame || null)), L = lines || [[false, '到了嗎'], [true, '剛到，坐在窗邊'], [true, '幫你點好了', mine]];
  return h('div.of-sc', { class: [cls, tone === 'dark' && 'dk', mini && 'mini'] }, look.bg ? backdrop(look.bg) : h('div.bd.no', { key: 'bdno' }),
    h('div.of-tk', talk(look.bub, L.map((x, i) => (x[0] && i === L.length - 1 && !x[2] ? [...x, mine] : x)), { tone: chat, pop: true })),
    card && h('div.of-cd', { style: { '--c': look.acc || '#7F93AE' } }, look.pix ? h('canvas', { key: 'px' + JSON.stringify(look.pix), keep: true, ref: (el) => { if (el.dataset.on) return; el.dataset.on = 1; drawPixel(el, look.pix, { scale: mini ? 1 : 2, pose: 'stand' }); } }) : h('span.of-mo', { key: 'mo' }, avatar(who, mini ? 22 : 40, { plain: true })), h('span', name(who.nickname), !mini && h('small', who.mood?.text || who.sign || '我的名片'))));
}

let last = 'frame', sub = { frame: 'pack', bub: 'ready', pix: 'me' };
export function openOutfit(stage, { tab } = {}) {
  if (TABS.some((t) => t[0] === tab)) last = tab;
  return stage.push((v) => {
    let d = null, was = null, err = null, FK = null, editing = null;
    const look = () => d || {}, dirty = () => (d ? PARTS.filter((k) => !same(d[k], was[k])) : []);
    const mine = (x) => { const o = pick(x.now); if (o.bub?.miInk && window.YWLook && fixInk({ ...o.bub }).miInk !== o.bub.miInk) o.bub = { ...o.bub, ink: 1 }; return o; };
    // 沒有還沒存的改動，就跟著伺服器走（剛存好、或在另一台換了）；有的話留著，不蓋掉
    const take = (x) => { const idle = !dirty().length; was = mine(x); if (idle) d = { ...was }; v.redraw(); };
    const put = (x) => { const o = { ...d, ...x }; for (const k in o) if (o[k] == null) delete o[k]; d = o; paintTop(); v.redraw(); foot(); };
    const top = h('div.of-top'), tabs = h('div.of-tabs', { role: 'tablist', 'aria-label': '裝扮', 'data-wk-capsule': 'of-tab' });
    v.head.after(top, tabs); v.el.classList.add('of'); v.title('裝扮');
    const paintTop = () => { const mini = last === 'stk' || last === 'set'; top.hidden = mini || !d; if (!top.hidden) draw(top, scene(look())); };
    const paintTabs = () => draw(tabs, TABS.map(([k, t, g]) => h('button', { key: k, role: 'tab', 'aria-selected': k === last, onclick: () => { last = k; v.body.scrollTop = 0; paintTabs(); paintTop(); v.redraw(); foot(); } }, icon(g, 20), h('span', t))));
    const foot = () => { const n = dirty(); if (!n.length || last === 'stk' || last === 'set') return v.foot(); v.foot(btn('還原', () => { d = { ...was }; paintTop(); v.redraw(); foot(); }, { class: 'fit' }), btn('穿上', stage.run(save), { kind: 'main' })); };
    const save = async () => { const n = dirty(); if (!n.length) return true; const p = {}; for (const k of n) p[k] = d[k] ?? null; const sent = d, r = await outfit.wear(p); was = mine(r); const now = { ...was }; for (const k of PARTS) if (!same(d[k], sent[k])) { if (d[k] == null) delete now[k]; else now[k] = d[k]; } d = now; if (v.alive) { paintTop(); v.redraw(); foot(); } stage.toast(r.auto?.on ? '穿上了' : '穿上了，好友現在看得到'); return true; };
    v.guard(async () => { if (!dirty().length) return true; const r = await stage.choose({ title: '還沒穿上', items: [{ id: 'yes', icon: 'check', title: '穿上' }, { id: 'no', icon: 'undo', title: '不要改了', bad: true }] }); if (r === 'yes') { try { return await save(); } catch (e) { stage.fail(e); return false; } } return r === 'no'; });
    const load = async () => { err = null; try { take(await outfit.pull()); } catch (e) { if (!d) { err = e; v.redraw(); } else if (e?.code !== 'NET') stage.fail(e); } paintTop(); foot(); };
    const wake = () => v.redraw(), nudge = () => { paintTop(); v.redraw(); };
    v.on(onLook((ids) => { if (ids === null && outfit.stale && !dirty().length) load(); })); v.onShow(() => { if (outfit.get()) take(outfit.get()); paintTop(); foot(); });
    v.on(() => { FK?.cancelThumbs?.(); });
    const night = new MutationObserver(nudge); night.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); v.on(() => night.disconnect());

    // ---------- 頭像框 ----------
    const seen = new IntersectionObserver((xs) => { for (const x of xs) if (x.isIntersecting) { seen.unobserve(x.target); x.target.__go?.(); } }, { root: v.body, rootMargin: '120px' }); v.on(() => seen.disconnect());
    const thumb = (f, px = 74) => h('span.of-th', { key: JSON.stringify(f), keep: true, ref: (el) => { if (el.__go) return; el.__go = async () => { const c = await frameCfg(f).catch(() => null), K = await frames().catch(() => null); if (!c || !K || !v.alive) return; const u = await K.thumb(c, Math.round(px * Math.min(2, devicePixelRatio || 1)), { avatar: await onLine() }); if (!u || !el.isConnected) return; const im = new Image(); im.alt = ''; im.src = u; el.replaceChildren(im); }; seen.observe(el); } });
    const cell = (key, on, label, body, onclick, o = {}) => h('button.of-c', { key, class: [o.cls, on && 'on'], 'aria-pressed': !!on, 'aria-label': o.say || label, onclick }, body, o.show !== false && label && h('span.t', label), o.note && h('small', o.note));
    const none = (on, onclick, label = '不戴') => cell('none', on, label, h('span.of-no', icon('ban', 22)), onclick, { show: false });
    const framePane = () => {
      const g = sub.frame, now = d.frame, out = outfit.get() || {}, S = FK ? [['pack', '精選'], ['fest', '節日'], ['mine', '我做的'], ...FK.SERIES_LIST] : [['pack', '精選'], ['fest', '節日'], ['mine', '我做的']];
      if (!FK) { frames().then((K) => { FK = K; FK.SERIES_LIST ||= [...new Map(K.library().filter((c) => c.series !== 'pack').map((c) => [c.series, 1])).keys()].map((s) => [s, SERIES[s] || s]); wake(); }, (e) => { err = e; wake(); }); }
      let body;
      if (g === 'fest') body = h('div.of-g.c3', { key: 'gfest' }, Object.entries(FEST).map(([id, F]) => { const has = (out.gifts || []).includes(id), til = out.open?.[id]; return cell(id, now?.fest === id, F.n, thumb({ fest: id }, 96), has ? () => put({ frame: { fest: id } }) : stage.run(() => claim(id, F, til)), { cls: !has && !til ? 'off' : '', note: has ? F.when : til ? '可以領取' : id === 'birthday' && !out.birth ? '填生日' : F.when }); }));
      else if (g === 'mine') body = !editing ? (loadMine(), waiting()) : editing.length ? h('div.of-g', { key: 'gmine' }, none(!now, () => put({ frame: null })), editing.map((c, i) => cell('m' + i, same(now?.cfg?.name, c.name) && same(now?.cfg?.shape, c.shape), c.name, thumb({ cfg: c }), () => put({ frame: { cfg: slim(c) } }), { show: false }))) : h('div.of-emp', h('p', '還沒有自己做的框'), btn('打開工坊', () => window.WOS?.go?.('Frames'), { small: true }));
      else body = !FK ? waiting() : h('div.of-g', { key: 'g' + g }, none(!now, () => put({ frame: null })), FK.library().filter((c) => c.series === g).map((c) => cell(c.src, now?.src === c.src, c.name, thumb({ src: c.src }), () => put({ frame: { src: c.src } }), { show: false })));
      return [chips(S, g, (k) => { sub.frame = k; FK?.cancelThumbs(); v.redraw(); }, { line: true, label: '頭像框分類' }), body, others()];
    };
    const loadMine = () => { frames().then(async (K) => { const w = await K.db.get('designs').catch(() => null), eq = K.equipped?.().me, L = [...(eq ? [eq] : []), ...(Array.isArray(w) ? w.map((x) => x.cfg || x) : [])]; editing = [...new Map(L.filter((c) => c?.shape).map((c) => [JSON.stringify([c.name, c.shape, c.pal]), c])).values()].slice(0, 40); wake(); }, (e) => { err = e; wake(); }); };
    const slim = (c) => { const x = FK.normalize(c); x.decos = x.decos.filter((k) => !k.asset || /^pk:/.test(k.asset)); delete x.src; if (x.shape.path?.length > 4000) x.shape.path = ''; return x; };
    const claim = async (id, F, til) => {
      const { claimSheet } = await import('./outfit-gift.mjs'); const r = await claimSheet(stage, id, F, til, (outfit.get() || {}).birth, thumb); if (!r) return; if (r.v) outfit.keep(r.v); if (r.wear) put({ frame: { fest: id } }); else v.redraw();
    };

    const others = () => h('div.of-end', { key: 'see' }, list(switchRow({ title: '看別人的裝扮', sub: '頭像框和氣泡', on: !myWay().own, onchange: (x) => { setWay({ own: !x }); } })));

    // ---------- 氣泡 ----------
    const bubPane = () => {
      const b = d.bub, g = sub.bub, set = (x) => put({ bub: fixInk({ ...(b || PRESETS[0].b), ...x }) });
      if (!window.YWBubbleShapes || !talk.ok) { ready().then(() => { talk.ok = 1; nudge(); }, (e) => { err = e; wake(); }); return waiting(); }
      const tone = d.bg ? toneOf(d.bg) : document.documentElement.classList.contains('wk-night') ? 'dark' : 'light';
      let body;
      if (g === 'ready') body = h('div.of-g.c3.bubs', { key: 'gb', class: tone === 'dark' && 'dk' }, cell('none', !b, '跟著主題', h('span.of-b', talk(null, [[true, '晚安']], { tone })), () => put({ bub: null })), PRESETS.map((p) => cell(p.id, sameBubble(p.b, b), p.n, h('span.of-b', talk(p.b, [[true, '晚安']], { tone })), () => put({ bub: { ...p.b, ...(b?.pop ? { pop: b.pop } : {}), ...(b?.th ? { th: b.th, thInk: b.thInk } : {}) } }))));
      else if (g === 'shape') body = h('div.of-g.c3.bubs', { key: 'gs', class: tone === 'dark' && 'dk' }, window.YWBubbleShapes.list.flatMap((q) => q.items).map((x) => { const y = fixInk({ ...(b || PRESETS[0].b), shape: x.id === 'round' ? undefined : x.id, tail: x.tails.includes(b?.tail) ? b.tail : 'none' }); return cell(x.id, (b?.shape || 'round') === x.id && !!b, x.n, h('span.of-b', talk(y, [[true, '晚安']], { tone })), () => put({ bub: y })); }));
      else if (g === 'color') body = [
        segmented([['solid', '實色'], ['grad', '漸層'], ['glass', '透明'], ['line', '細線']], b?.fill || 'solid', (f) => set({ fill: f, bd: f === 'line' || undefined, ...(f === 'grad' && !b?.mi2 ? { mi2: '#C6BCE6' } : {}) }), { name: 'of-fill', key: 'fill', label: '底色' }),
        dye('我的', b?.mi, (c) => set({ mi: c, miInk: null })), b?.fill === 'grad' && dye('漸層到', b.mi2, (c) => set({ mi2: c, miInk: null })),
        dye('我的字', b?.ink ? b.miInk : null, (c) => set({ miInk: c, ink: 1 }), { auto: () => set({ miInk: null, ink: 0 }), list: ['#1E2C44', '#FFFFFF', '#5A2E3A', '#23402F', '#51401F', '#3B3A6A'] }),
        dye('對方的', b?.th, (c) => set({ th: c, thInk: null }), { auto: () => set({ th: null, thInk: null }), list: ['#FFFFFF', '#F4F1EA', '#E7EDF5', '#E4EFE8', '#F6E6EA', '#ECE6F5', '#2A3449', '#3B3644'] })];
      else { const tails = window.YWBubbleShapes.list.flatMap((q) => q.items).find((x) => x.id === (b?.shape || 'round'))?.tails || ['none'], T = { none: '沒有', dot: '圓點', sharp: '尖角', corner: '收角' };
        body = [tails.length > 1 && section('尾巴', { key: 'ta' }, segmented(tails.map((t) => [t, T[t]]), b?.tail || 'none', (t) => set({ tail: t }), { name: 'of-tail', label: '尾巴' })), section('新訊息出現時', { key: 'po' }, segmented([['', '不動'], ...Object.entries(POP)], b?.pop || '', (p) => set({ pop: p || undefined }), { name: 'of-pop', label: '進場動畫' })),
          section('圓角', { key: 'ra' }, range(b?.r ?? 18, (n, end) => { d = { ...d, bub: fixInk({ ...(b || PRESETS[0].b), r: n }) }; paintTop(); if (end) { v.redraw(); foot(); } }, { min: 2, max: 28, label: '圓角' })), section('陰影', { key: 'sh' }, range(b?.shadow ?? 12, (n, end) => { d = { ...d, bub: fixInk({ ...(b || PRESETS[0].b), shadow: n }) }; paintTop(); if (end) { v.redraw(); foot(); } }, { min: 0, max: 60, label: '陰影' }))]; }
      return [chips([['ready', '現成'], ['shape', '形狀'], ['color', '顏色'], ['more', '細節']], g, (k) => { sub.bub = k; v.redraw(); }, { line: true, label: '氣泡' }), body, g === 'ready' && others()];
    };
    /** 字色沒指定就挑讀得清楚的；指定了也推到看得見 */
    const fixInk = (b) => { const K = window.YWLook, o = { ...b }; for (const k in o) if (o[k] == null) delete o[k]; if (!K) return o; const base = o.fill === 'line' ? ['#F1F3F7'] : o.fill === 'grad' && o.mi2 ? [o.mi, o.mi2] : [o.mi]; if (!o.ink) o.miInk = o.fill === 'line' ? K.inkFor(o.mi, base, 6) : K.inkFor(K.inkOn(o.mi), base, 6); if (o.th) o.thInk = K.inkFor(K.inkOn(o.th), [o.th], 7); return o; };
    const dye = (label, cur, set, { auto, list: L = INKS } = {}) => h('div.of-dye', { key: label }, h('b', label), h('div', { role: 'radiogroup', 'aria-label': label }, auto && h('button.auto', { key: 'auto', role: 'radio', 'aria-checked': !cur, 'aria-label': '自動', onclick: auto }, icon('wand', 16)), L.map((c) => h('button', { key: c, role: 'radio', 'aria-checked': (cur || '').toLowerCase() === c.toLowerCase(), 'aria-label': label + ' ' + c, style: { '--c': c }, onclick: () => set(c) })), h('label.pick', { key: 'own', class: cur && !L.some((c) => c.toLowerCase() === cur.toLowerCase()) && 'on', style: { '--c': cur || 'transparent' } }, icon('palette', 16), h('input', { type: 'color', value: cur || '#7F9CC4', 'aria-label': label + '：自己選', onchange: (e) => set(e.currentTarget.value.toUpperCase()) }))));

    // ---------- 背景 ----------
    const bgPane = () => [bgPicker({ stage, value: d.bg, st: bgSt, none: '跟著主題', put: (bg) => put({ bg }), slide: (bg, end) => { d = { ...d, bg }; paintTop(); if (end) { v.redraw(); foot(); } }, redraw: () => v.redraw(), alive: () => v.alive }), h('p.of-tip', { key: 'tip' }, '沒有另外換背景的聊天室都用這張')];
    const bgSt = { g: 'wall', photos: [] };

    // ---------- 進場 ----------
    const try_ = (k) => { put({ enter: k }); if (!canPlay()) stage.toast('省電或減少動態時不會播'); else play(top.querySelector('.of-sc'), k, { dark: !!top.querySelector('.of-sc.dk') }); };
    const enterPane = () => [h('div.of-g.fx', { key: 'ge' }, cell('none', !d.enter, '不播', h('span.of-x', icon('ban', 22)), () => put({ enter: null })), Object.entries(EFFECTS).map(([k, E]) => cell(k, d.enter === k, E.n, h('span.of-x', { key: k, keep: true, ref: (el) => { const dk = document.documentElement.classList.contains('wk-night'); if (el.dataset.dk !== String(dk)) { el.dataset.dk = dk; el.replaceChildren(still(k, 76, 76, { dark: dk })); } } }), () => try_(k)))),
      h('div.of-end', list(switchRow({ title: '看別人的進場特效', on: !myWay().quiet, onchange: (x) => { setWay({ quiet: !x }); } })))];

    // ---------- 形象 ----------
    const pixPane = () => { const g = sub.pix; return [chips([['me', '像素人'], ['acc', '名片色']], g, (k) => { sub.pix = k; v.redraw(); }, { line: true, label: '形象' }),
      g === 'acc' ? dye('名片與主頁', d.acc, (c) => put({ acc: c }), { auto: () => put({ acc: null }), list: ACCS })
        : !d.pix ? h('div.of-emp', { key: 'pe' }, h('div.of-crew', [0, 1, 2].map((i) => h('canvas', { key: i, keep: true, ref: (el) => { if (!el.dataset.on) { el.dataset.on = 1; drawPixel(el, CREW[i], { scale: 2 }); } } }))), h('p', '還沒有像素人'), btn('捏一個', () => put({ pix: fixPixel({ ...DEFAULT, hc: 1 }) }), { kind: 'main', small: true }))
          : h('div.of-px', { key: 'pp' }, h('div.of-pa', btn('隨機搭配', () => put({ pix: randomPixel() }), { icon: 'shuffle', small: true }), btn('不放了', () => put({ pix: null }), { kind: 'text', small: true })), pixelEditor({ v: d.pix, set: (x) => put({ pix: x && fixPixel(x) }), redraw: () => v.redraw(), only: true }))]; };

    const ctx = { stage, v, redraw: () => v.redraw(), look: () => ({ ...d }), saved: () => same(d, was), take: (r) => { outfit.keep(r); was = mine(r); d = { ...was }; paintTop(); v.redraw(); foot(); }, run: (f) => stage.run(f) };
    v.draw(() => {
      if (err && !d) return broken(err, load); if (!d) return waiting();
      if (err) { const e = err; err = null; return broken(e, () => v.redraw()); }
      return h('div.of-p', { key: 'p' + last, class: last }, last === 'frame' ? framePane() : last === 'bub' ? bubPane() : last === 'bg' ? bgPane() : last === 'enter' ? enterPane() : last === 'pix' ? pixPane() : last === 'stk' ? packsPane(ctx) : setsPane(ctx));
    });
    const kept = outfit.get(); if (kept) take(kept); paintTabs(); paintTop(); ready().then(() => { talk.ok = 1; if (v.alive) { paintTop(); nudge(); } }, () => {}); load();
  });
}
const CREW = [{ hair: 'bob', hc: 3, top: 'sailor', tc: 1, low: 'skirt', lc: 0, skin: 0, eye: 'round', face: 'smile', pose: 'wave' }, { hair: 'wolf', hc: 8, top: 'coat', tc: 2, low: 'boots', lc: 0, skin: 0, eye: 'calm', face: 'flat', acc: ['scarf'] }, { hair: 'bun', hc: 10, top: 'cardigan', tc: 5, low: 'long', lc: 6, skin: 1, eye: 'happy', face: 'cat', acc: ['round'], pose: 'hip' }];
const SERIES = { sweet: '甜美', gothic: '哥德', angel: '天使', cyber: '科技', luxury: '華麗', magic: '星空', wa: '和風', xianxia: '仙俠', pixel: '像素', liquid: '玻璃', girly: '少女' };
const pick = (x) => Object.fromEntries(PARTS.filter((k) => x?.[k] != null).map((k) => [k, x[k]]));
import { paint as draw } from '../social/kit.mjs';
