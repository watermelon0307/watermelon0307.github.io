// 試衣間：上面是一段真的聊天，中間一塊層板放著「現在身上的東西」，下面挑，挑了馬上換。
// 裝扮、單一聊天室的外觀、主題工坊共用。存檔由呼叫的人做：await fit.ready() 會先把還沒上傳的圖傳好，回傳可以存的樣子。
//   const fit = fitting(v, { tabs: ['frame', 'bubble'], look, me, peer, extra: { bubble: () => 節點 }, foot: () => 按鈕, onchange });
import { h, svg, icon, avatar, input, paint, range, segmented, stageOf, nameOf } from '../../social/kit.mjs';
import { dropMedia, mediaURL, pick, putMedia, shrink } from '../../social/media.mjs';
import { BUBBLES, FILLS, LINES, dress, preset, same, styleOf, tones } from './bubbles.mjs';
import { PAPERS, TINTS, paperOf, thumb } from './papers.mjs';
import { DEFAULT_WORDS, ENTERS, enterOf, entrance, mark } from './enters.mjs';
import { cell, grid, swatches } from './bits.mjs';
import { upload, wornBy } from './frames.mjs';
import { scene, PLAIN } from './scene.mjs';
import { frameTab } from './pickframe.mjs';
import { personTab } from './pickperson.mjs';

export const TABS = { frame: '頭像框', bubble: '氣泡', bg: '背景', enter: '進場', pixel: '像素形象', stickers: '表情包', acc: '主色' };
export const ACCENTS = [['#5b7ea3', '霧藍'], ['#3f7f86', '青'], ['#4e8468', '松綠'], ['#7c8a4a', '橄欖'], ['#b08a3e', '蜂蜜'], ['#b9733f', '杏'], ['#a65a48', '陶'], ['#b04a4f', '朱'], ['#a85e7c', '玫瑰'], ['#7a659c', '藤'], ['#56607a', '墨藍'], ['#6b6259', '棕灰']];
const MODE = { frame: 'face', enter: 'enter', pixel: 'pixel', acc: 'acc' };
/** 存給伺服器的樣子：預覽用的東西拿掉 */
export const clean = (x) => { if (!x || typeof x !== 'object') return x ?? null; const { src, blob, from, ...rest } = x; void src; void blob; void from; return rest; };
export const cleanLook = (look) => Object.fromEntries(Object.entries(look).filter(([, x]) => x != null).map(([k, x]) => [k, clean(x)]));

const CORNER = { none: ['四角一樣', 'M8 6h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z'], nub: ['收一個角', 'M8 6h20v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z'], tail: ['小尾巴', 'M8 6h16c2 0 5-.4 7-1.400-1 2-3 4.600-3 6.400v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z'] };

export function fitting(v, { tabs, tab = tabs[0], look, me, peer, extra = {}, foot = () => null, onchange = () => {}, both = true, room = '' }) {
  const st = { tab: tabs.includes(tab) ? tab : tabs[0], look: { ...look }, side: 'bubble', dial: 'c', tuned: false, busy: '' }, sc = scene({ me, peer }), bar = h('div.lo-tabs', { role: 'tablist', 'aria-label': '裝扮' }), stage = () => stageOf(v.el), trash = [];
  v.el.classList.add('lo-view'); v.el.insertBefore(sc.el, v.body); v.el.insertBefore(bar, v.body); const tools = h('div.lo-tools'); sc.el.append(tools);

  function set(key, value) { st.look = { ...st.look, [key]: value }; if (value == null) delete st.look[key]; sc.wear(st.look); draw(); onchange(st.look); }
  const frames = tabs.includes('frame') ? frameTab({ v, st, me, set, stage }) : null, person = tabs.includes('pixel') ? personTab({ v, st, me, set, stage, sc }) : null;

  // ---------- 氣泡 ----------
  const cfg = () => st.look[st.side] || PLAIN, put = (next) => set(st.side, same(next, PLAIN) ? null : next);
  function choose(k) { const p = preset(k), old = cfg(); put(st.tuned ? { ...p, c: old.c, l: styleOf(k).line ? old.l : null, ...(styleOf(k).round ? { r: old.r ?? p.r, t: old.t || p.t } : {}) } : p); }
  const bubbleTab = () => { const cur = cfg(), mine = st.side === 'bubble', seal = [...nameOf(mine ? me : peer || { nickname: '友' })].at(-1); return [
    both && segmented([['bubble', '我說的'], ['them', '對方說的']], st.side, (x) => { st.side = x; st.tuned = false; if (!styleOf(cfg().k).line && st.dial === 'l') st.dial = 'c'; draw(); }, { label: '改哪一邊的氣泡', key: 'side' }),
    grid('氣泡樣式', 'bubs', BUBBLES.map((b) => cell({ key: b.k, label: b.name, on: cur.k === b.k, onclick: () => choose(b.k) }, h('span.lo-bub', { ref: (el) => dress(el, preset(b.k), { mine, seal }) }, b.name)))),
    !mine && h('p.so-note', { key: 'n' }, '對方自己有挑氣泡的時候，會看到他挑的。')
  ]; };
  const bubbleDial = () => { const cur = cfg(), s = styleOf(cur.k), dials = [['c', '底色'], s.line && ['l', '線色'], s.round && ['r', '形狀']].filter(Boolean), at = dials.some(([k]) => k === st.dial) ? st.dial : 'c', shown = (c) => tones({ ...cur, c, l: null })?.[document.documentElement.classList.contains('wk-night') ? 'n' : 'd'].bg || c; return [
    h('div.lo-dials', { role: 'tablist', 'aria-label': '調整' }, dials.map(([k, text]) => h('button', { key: k, role: 'tab', 'aria-selected': k === at, onclick: () => { st.dial = k; draw(); } }, text))),
    at === 'c' ? swatches(FILLS, cur.c, (c) => { st.tuned = true; put({ ...cur, c }); }, { auto: '跟著系統配色', label: '底色', show: shown }) : at === 'l' ? swatches(LINES, cur.l, (l) => { st.tuned = true; put({ ...cur, l }); }, { auto: '自動', label: '線色' })
      : h('div.lo-shape', { key: 'shape' }, h('div.c', { role: 'radiogroup', 'aria-label': '角' }, Object.entries(CORNER).map(([t, [text, d]]) => h('button', { key: t, role: 'radio', 'aria-checked': (cur.t || 'none') === t, 'aria-label': text, title: text, onclick: () => put({ ...cur, t }) }, svg('svg', { viewBox: '0 0 32 30', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d }))))),
        range(cur.r ?? 18, (r, done) => { st.look = { ...st.look, [st.side]: { ...cfg(), r } }; sc.wear(st.look); if (done) put({ ...cfg(), r }); }, { min: 0, max: 24, label: '圓角', key: 'r' }))
  ]; };

  // ---------- 背景 ----------
  async function photo() {
    const [f] = await pick({ accept: 'image/*' }); if (!f) return; const made = await shrink(f, { side: 1600, bytes: 1500000 }); if (!v.alive) return; const blob = await (await fetch(made.data)).blob(), src = URL.createObjectURL(blob); trash.push(() => URL.revokeObjectURL(src));
    set('bg', { k: 'photo', blur: 0, dim: 30, src, blob, w: made.w, h: made.h });
  }
  const bgTab = () => { const cur = st.look.bg, dark = document.documentElement.classList.contains('wk-night'); return grid('聊天背景', 'bgs',
    cell({ key: 'none', name: '素底', on: !cur, onclick: () => set('bg', null) }, h('i.lo-blank')),
    cell({ key: 'photo', name: '相簿', class: 'add', on: cur?.k === 'photo', onclick: () => stage().run(photo)() }, cur?.k === 'photo' ? h('img', { key: cur.m || cur.src, alt: '', ref: (el) => { if (el.dataset.of === (cur.m || cur.src)) return; el.dataset.of = cur.m || cur.src; Promise.resolve(cur.src || mediaURL(cur.m)).then((u) => { el.src = u; }, () => {}); } }) : icon('image-plus', 24)),
    PAPERS.map((x) => cell({ key: x.k, name: x.name, on: cur?.k === x.k, onclick: () => set('bg', { k: x.k, c: cur?.k === x.k ? cur.c : null }) }, thumb({ k: x.k, c: cur?.k === x.k ? cur.c : null }, 82, 108, { dark })))); };
  const bgDial = () => { const cur = st.look.bg; if (!cur) return null; if (cur.k !== 'photo') return swatches(TINTS, cur.c, (c) => set('bg', { ...cur, c }), { auto: '原本的顏色', base: paperOf(cur.k).c, word: '', label: '色調' });
    const slide = (key, text, max) => h('label.lo-slide', { key }, h('span', text), range(cur[key] || 0, (n, done) => { const next = { ...st.look.bg, [key]: n }; st.look = { ...st.look, bg: next }; sc.wear(st.look, { quiet: true }); if (done) onchange(st.look); }, { min: 0, max, label: text })); return h('div.lo-slides', { key: 'ph' }, slide('blur', '模糊', 20), slide('dim', '變淡', 70)); };

  // ---------- 進場 ----------
  const enterTab = () => { const cur = st.look.enter; return grid('進場', 'ents', cell({ key: 'none', name: '不用', on: !cur, onclick: () => set('enter', null) }, h('i.lo-blank')),
    ENTERS.map((e) => cell({ key: e.k, name: e.name, on: cur?.k === e.k, onclick: () => (cur?.k === e.k ? sc.enter() : set('enter', { k: e.k, t: cur?.t || DEFAULT_WORDS })) }, h('span.s', entrance({ k: e.k, t: cur?.t || DEFAULT_WORDS }, nameOf(me), { still: true }))))); };
  const enterDial = () => { const cur = st.look.enter; return cur && h('div.lo-say', { key: 'say' }, h('span', nameOf(me)), input({ value: cur.t, max: 12, placeholder: DEFAULT_WORDS, label: '進場的時候說', oninput: (t) => { const next = { ...st.look.enter, t: t.trim() || DEFAULT_WORDS }; st.look = { ...st.look, enter: next }; sc.wear(st.look, { quiet: true }); onchange(st.look); }, onenter: (t, e) => { e.currentTarget.blur(); sc.enter(); } }), h('button', { 'aria-label': '再看一次', title: '再看一次', onclick: sc.enter }, icon('play'))); };

  // ---------- 主色 ----------
  const accTab = () => [grid('主色', 'accs', cell({ key: 'none', name: '跟系統', on: !st.look.acc, onclick: () => set('acc', null) }, h('i.lo-blank')), ACCENTS.map(([c, text]) => cell({ key: c, name: text, on: st.look.acc === c, onclick: () => set('acc', c) }, h('i.dot', { style: { background: c } })))), h('p.so-note', { key: 'n' }, '送出鈕、連結和語音條會換成這個顏色。')];

  const TAB = { frame: () => frames.body(), bubble: bubbleTab, bg: bgTab, enter: enterTab, pixel: () => person.body(), acc: accTab, stickers: () => null }, DIAL = { bubble: bubbleDial, bg: bgDial, enter: enterDial, pixel: () => person.dial() };
  const mini = {
    frame: () => { const a = avatar(me, 38, { plain: true }), f = st.look.frame; if (f) a.append(wornBy(me, f, 38, { src: f.src })); return a; },
    bubble: () => h('span.lo-bub', { ref: (el) => dress(el, st.look.bubble || PLAIN, { mine: true, seal: [...nameOf(me)].at(-1) }) }, '嗨'),
    bg: () => { const b = st.look.bg; return h('span.p', b?.k === 'photo' ? h('img', { alt: '', key: b.m || b.src, ref: (el) => { if (el.dataset.of) return; el.dataset.of = '1'; Promise.resolve(b.src || mediaURL(b.m)).then((u) => { el.src = u; }, () => {}); } }) : b && paperOf(b.k) ? thumb({ k: b.k, c: b.c }, 34, 44) : null); },
    enter: () => (enterOf(st.look.enter?.k) ? mark(st.look.enter.k) : h('i.no')), pixel: () => person?.mini(), stickers: () => extra.mini?.() || icon('sticker', 26), acc: () => h('i.dot', { style: { background: st.look.acc || 'var(--btn)' } })
  };
  const drawBar = () => paint(bar, tabs.map((k) => h('button', { key: k, role: 'tab', 'aria-selected': k === st.tab, onclick: () => go(k) }, h('span.m', { 'aria-hidden': 'true', key: k + (k === 'enter' ? st.look.enter?.k || '' : '') }, mini[k]()), h('b', TABS[k]))));
  function draw() { drawBar(); paint(tools, st.tab === 'pixel' ? person.tools() : null); v.redraw(); drawFoot(); }
  function drawFoot() { const dial = DIAL[st.tab]?.(), feet = foot(st.tab); if (!dial && !feet) { v.foot(); return; } v.foot(h('div.lo-dock', dial && h('div.lo-dial', { key: 'd' + st.tab }, dial), feet && h('div.so-btns', { key: 'f' }, feet))); }
  st.redial = drawFoot;
  function go(k) { if (k === st.tab) return; st.tab = k; v.body.scrollTop = 0; v.el.dataset.tab = k; sc.mode(MODE[k] || 'chat'); draw(); frames?.shown(k === 'frame'); person?.shown(k === 'pixel'); onchange(st.look); }

  v.el.dataset.tab = st.tab; sc.wear(st.look, { quiet: true }); sc.mode(MODE[st.tab] || 'chat');
  v.draw(() => h('div.lo-body', { key: st.tab, class: 'is-' + st.tab }, extra[st.tab]?.(), TAB[st.tab]())); v.on(() => { trash.splice(0).forEach((f) => f()); sc.front.replaceChildren(); });
  queueMicrotask(() => { if (!v.alive) return; draw(); frames?.shown(st.tab === 'frame'); person?.shown(st.tab === 'pixel'); });
  const tones2 = new MutationObserver(() => { if (v.alive) draw(); }); tones2.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-wos-tone'] }); v.on(() => tones2.disconnect());

  return {
    st, sc, set, draw, go, get look() { return st.look; },
    /** 換成另一整份（還原、AI 配色、讀到新的） */
    load(next) { st.look = { ...next }; st.tuned = false; sc.wear(st.look, { quiet: true }); draw(); },
    /** 還沒上傳的圖先傳好；中途失敗會把已經傳的刪掉。回傳可以存的樣子 */
    async ready() {
      const out = {}, sent = []; try {
        for (const [k, x] of Object.entries(st.look)) {
          if (k === 'frame' && x.blob) { const f = await upload(x); sent.push(f.m); out.frame = f; } else if (k === 'bg' && x.blob) { const m = await putMedia(x.blob, { name: '聊天背景', w: x.w, h: x.h }); sent.push(m); out.bg = { k: 'photo', m, blur: x.blur || 0, dim: x.dim || 0 }; } else out[k] = clean(x);
        }
      } catch (e) { if (sent.length) dropMedia(sent).catch(() => {}); throw e; }
      for (const k of ['frame', 'bg']) if (st.look[k]?.blob) { const { src, from } = st.look[k]; st.look = { ...st.look, [k]: { ...out[k], src, from } }; } return out;
    }, room
  };
}
