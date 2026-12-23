// 一張紙怎麼畫：畫面上的（DOM）、遠看的色塊、匯出圖片。六種風格的樣子在 style.css，字級和顏色在這裡算。
import { icon } from '../../canvas/overlay.mjs';
import { makeMeasure, wrapText, forgetWidths } from '../../canvas/text.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { blobs } from '../../core/blobs.mjs';
import { lum } from '../../core/color.mjs';
import { fmtClock } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { toneOf } from './look.mjs';
import { linesOf, checksOf, fitText, URL_RE, hostOf } from './text.mjs';
import { dayText, isLate, progressOf } from './data.mjs';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const SWISS = "'Helvetica Neue', Helvetica, Arial, 'PingFang TC', 'Noto Sans TC', sans-serif", VARS = { hand: '--f-hand', ui: '--f-ui', round: '--f-round', serif: '--f-serif' };
export const fontCss = (look) => (look.font === 'swiss' ? SWISS : `var(${VARS[look.font]})`);
let probe = null; const families = new Map();
// 量字寬要真的字體名稱，不能給變數
function familyOf(look) {
  if (look.font === 'swiss') return SWISS; const k = look.font; if (families.has(k)) return families.get(k);
  if (!probe) { probe = el('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; document.body.append(probe); } if (k !== 'ui' && k !== 'serif') Promise.resolve(ensureFont(k)).catch(() => {});
  probe.style.fontFamily = `var(${VARS[k]})`; const f = getComputedStyle(probe).fontFamily; families.set(k, f); return f;
}
let pen = null; export const measureFor = (look) => { pen ||= document.createElement('canvas').getContext('2d'); return makeMeasure(pen, familyOf(look), look.weight); };
export const resetFonts = () => { families.clear(); forgetWidths(); fits.clear(); };
/** 頁面底色是暗的就當晚上：不看主題名稱，十幾套主題都適用 */
export function isNight() { const m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(getComputedStyle(document.body).backgroundColor); return m ? lum('#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('')) < 0.2 : false; }

// ── 圖片縮成看得清楚就好的大小：一面牆可能有幾百張手機照片 ──
const thumbs = new Map();
export function thumbOf(blobId, px = 640) {
  const key = blobId + '@' + px; if (!thumbs.has(key)) thumbs.set(key, (async () => {
    const b = await blobs.blob(blobId); if (!b) throw new Error('沒有這張圖'); if (/svg|gif/.test(b.type) || b.size < 90000) return URL.createObjectURL(b);
    try { const bmp = await createImageBitmap(b), k = Math.min(1, px / Math.max(bmp.width, bmp.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); const out = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86)); return URL.createObjectURL(out || b); } catch { return URL.createObjectURL(b); }
  })()); return thumbs.get(key);
}

// ── 版面：哪裡放圖、哪裡放字、字多大 ──
const FOOT = 24, fits = new Map();
export const shown = (text) => text.replace(URL_RE, (u) => hostOf(u) + (new URL(u).pathname.length > 1 ? '／…' : ''));
const safeShown = (t) => { try { return shown(t); } catch { return t; } };
const words = (s) => ({ title: safeShown(s.title || ''), lines: s.content ? linesOf(s.content).map((l) => ({ ...l, text: safeShown(l.text) })) : [] });
export function footOf(s) { const c = checksOf(s.content), p = progressOf(s); return { day: dayText(s), late: isLate(s), who: s.assignee ? store.peek(s.assignee)?.title || String(s.assignee) : '', part: c.all ? `${c.done}/${c.all}` : p !== null && p > 0 && p < 100 ? p + '%' : '', task: s.taskId && !store.peek(s.taskId)?.deletedAt, event: s.eventId && !store.peek(s.eventId)?.deletedAt }; }
/** 一張紙的格局：pic、text、foot 都是紙裡的座標 */
export function planOf(s, look, w = s.w, h = s.h) {
  const old = fits.get(s.id); if (old && old.s === s && old.look === look && old.w === w && old.h === h) return old;
  const [pt, pr, pb, pl] = look.pad, f = footOf(s), foot = f.day || f.who || f.part || s.audio ? FOOT : 0, has = !!(s.title || String(s.content || '').trim()), pics = s.images?.length || 0, out = { s, look, w, h, f, foot, has, pics };
  const inW = Math.max(20, w - pl - pr); let top = pt, room = Math.max(16, h - pt - pb - foot);
  if (look.id === 'polaroid') {
    // 拍立得：照片在上面，下面那條白邊寫字；沒有照片時字就寫在照片的位置
    const cap = pics && has ? Math.min(h * 0.34, 64) : foot ? 8 : 22; out.pic = { x: pl, y: pt, w: inW, h: Math.max(24, h - pt - pb - foot - cap) }; if (pics) { top = out.pic.y + out.pic.h + 5; room = Math.max(16, cap - 5); } else { top = pt + 12; room = out.pic.h - 24; }
    out.text = { x: pl + (pics ? 2 : 14), y: top, w: inW - (pics ? 4 : 28), h: room };
  } else {
    if (pics) { const ph = has ? Math.round((h - foot) * 0.56) : h - foot; out.pic = look.id === 'vintage' ? { x: pl, y: pt, w: inW, h: ph - pt } : { x: 0, y: 0, w, h: ph }; top = ph + 10; room = Math.max(16, h - ph - 10 - pb * 0.7 - foot); }
    out.text = { x: pl, y: top, w: inW, h: room };
  }
  const say = words(s), got = has ? fitText(say, out.text.w, out.text.h, measureFor(look), { min: look.min, max: pics ? Math.min(look.max, 20) : look.max, lh: look.lh }) : { size: look.min, fits: true, height: 0 };
  Object.assign(out, { say, size: got.size, fits: got.fits, need: Math.ceil(h - out.text.h + got.height + (got.fits ? 0 : 6)) }); if (fits.size > 4000) fits.clear(); fits.set(s.id, out); return out;
}

// ── DOM ──
function textInto(box, plan) {
  box.textContent = ''; const { say } = plan; if (say.title) box.append(el('p', 'sw-t', say.title));
  say.lines.forEach((l, i) => {
    if (l.check === null) { const p = el('p', 'sw-l'); linkInto(p, plan.s.content ? linesOf(plan.s.content)[i].text : l.text); if (!l.text) p.textContent = '\u200b'; box.append(p); return; }
    const row = el('p', 'sw-l is-check' + (l.check ? ' is-on' : '')), b = el('button', 'sw-box'); Object.assign(b, { type: 'button' }); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', String(l.check)); b.setAttribute('aria-label', l.text || '這一項'); b.dataset.act = 'tick'; b.dataset.i = i; row.append(b, el('span', '', l.text || '\u200b')); box.append(row);
  });
}
function linkInto(p, text) {
  let at = 0; for (const m of text.matchAll(URL_RE)) { p.append(text.slice(at, m.index)); const a = el('a', 'sw-a', safeShown(m[0])); a.href = m[0]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.dataset.cvLive = ''; p.append(a); at = m.index + m[0].length; } p.append(text.slice(at));
}
function footInto(box, { s, f }) {
  box.textContent = ''; const add = (cls, ic, text, title) => { const e = el('span', cls); if (ic) e.append(icon(ic)); if (text) e.append(el('b', '', text)); if (title) e.title = title; box.append(e); return e; };
  if (s.audio) { const b = el('button', 'sw-au'); b.type = 'button'; b.dataset.act = 'play'; b.setAttribute('aria-label', '播放錄音'); b.append(icon('play'), el('b', '', fmtClock(s.audio.sec || 0))); box.append(b); }
  if (f.day) add('sw-day' + (f.late ? ' is-late' : ''), f.event ? 'calendar-blank' : f.task ? 'check-circle' : 'clock', f.day, f.late ? '已經過了截止日' : ''); if (f.part) add('sw-part', '', f.part);
  if (f.who) { const w = add('sw-who', '', [...f.who].slice(0, 1).join(''), f.who); w.setAttribute('aria-label', '負責人：' + f.who); }
}
const NS = 'http://www.w3.org/2000/svg';
function inkInto(host, s, w, h) {
  if (!s.ink?.length) { host.querySelector(':scope > .sw-ink')?.remove(); return; } let v = host.querySelector(':scope > .sw-ink'); if (!v) { v = document.createElementNS(NS, 'svg'); v.setAttribute('class', 'sw-ink'); v.setAttribute('aria-hidden', 'true'); host.append(v); }
  if (v.swInk === s.ink && v.swW === w) return; v.swInk = s.ink; v.swW = w; v.textContent = ''; v.setAttribute('viewBox', `0 0 ${w} ${h}`);
  for (const k of s.ink) { const p = document.createElementNS(NS, 'path'), z = w / (k.w || w); p.setAttribute('d', k.d); p.setAttribute('transform', `scale(${z}) translate(${k.x} ${k.y}) rotate(${k.rot || 0} ${k.cx || 0} ${k.cy || 0})`); if (k.color && k.color !== 'ink') p.style.fill = k.color.startsWith('#') ? k.color : `var(--${k.color})`; if (k.opacity < 1) p.style.opacity = k.opacity; v.append(p); }
}
/** 把一張便利貼畫進 host（牆上的節點、浮動小窗、今日頁都用這個） */
export function paintPaper(host, s, look, { w = s.w, h = s.h, night = false, live = true } = {}) {
  const plan = planOf(s, look, w, h), tone = toneOf(look.id, s.color, night), cls = `sw-p is-${look.id}${s.done ? ' is-done' : ''}${plan.f.late ? ' is-late' : ''}${plan.pics ? ' has-pic' : ''}${plan.fits ? '' : ' is-long'}${s.priority === 'high' || s.priority === 'critical' ? ' is-high' : ''}`;
  let p = host.swPart; if (!p) { host.textContent = ''; p = host.swPart = { fix: el('i', 'sw-fix'), pic: el('div', 'sw-pic'), text: el('div', 'sw-text'), foot: el('div', 'sw-foot'), more: el('button', 'sw-more') }; p.more.type = 'button'; p.more.dataset.act = 'fold'; p.fix.setAttribute('aria-hidden', 'true'); host.append(p.pic, p.text, p.foot, p.more, p.fix); }
  host.classList.remove(...(host.swCls || [])); host.swCls = cls.split(' '); host.classList.add(...host.swCls);
  const set = (k, v) => { if (host.style.getPropertyValue(k) !== v) host.style.setProperty(k, v); }; set('--p', tone.paper); set('--i', tone.ink); set('--m', tone.mark); set('--ln', tone.line); set('--ph', tone.photo || 'transparent'); set('--fz', plan.size + 'px'); set('--lh', String(look.lh)); set('--ff', fontCss(look)); set('--fw', String(look.weight));
  const place = (e, b) => { e.hidden = !b; if (b) Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); };
  place(p.pic, plan.pics || look.id === 'polaroid' ? plan.pic : null); place(p.text, plan.has ? plan.text : null); p.foot.hidden = !plan.foot;
  if (p.s !== s || p.look !== look) { textInto(p.text, plan); footInto(p.foot, plan); picInto(p.pic, s.images); }
  const long = !plan.fits || !!s.fold; p.more.hidden = !long || !live; if (long) p.more.textContent = s.fold ? '收合' : '展開'; inkInto(host, s, w, h); p.s = s; p.look = look; return plan;
}
function picInto(box, ids = []) {
  const want = ids.slice(0, 4), now = [...box.children].map((i) => i.dataset.b); if (want.join() === now.join()) return; box.textContent = ''; box.dataset.n = want.length;
  for (const id of want) { const img = el('img'); Object.assign(img, { alt: '', draggable: false, decoding: 'async' }); img.dataset.b = id; box.append(img); thumbOf(id).then((u) => { img.src = u; }, () => { img.replaceWith(el('span', 'sw-nopic', '這張圖不在這台裝置上')); }); }
  if (ids.length > 4) box.append(el('em', 'sw-pn', '+' + (ids.length - 4)));
}

// ── 遠看、匯出 ──
export function paperLod(s, look, night) { const t = toneOf(look.id, s.color, night), body = look.id === 'swiss' ? t.mark : t.solid; return { fill: body, stroke: null, bars: s.done ? null : look.id === 'swiss' ? '#ffffff' : t.ink }; }
const EXPORT_FONT = { hand: 'hand', serif: 'serif', round: 'ui', swiss: 'ui', ui: 'ui' };
export async function drawPaper(s, look, night, pt, ctx) {
  const { w, h } = ctx, plan = planOf(s, look, w, h), t = toneOf(look.id, s.color, night), r = { cream: 3, glass: 16, swiss: 0, polaroid: 3, vintage: 2, liquid: 26 }[look.id];
  pt.rect(0, 0, w, h, { radius: r, fill: t.solid, shadow: look.fix !== 'flat', ...(look.id === 'swiss' || look.id === 'glass' || look.id === 'liquid' ? { stroke: t.line, width: 1 } : {}) }); if (look.id === 'swiss') pt.rect(0, 0, w, 5, { fill: t.mark });
  if (look.id === 'polaroid' && !plan.pics) pt.rect(plan.pic.x, plan.pic.y, plan.pic.w, plan.pic.h, { fill: t.photo });
  if (plan.pics) { const file = await blobs.blob(s.images[0]), pic = file && await ctx.load(file); if (pic) drawPic(pt, pic, plan.pic); }
  if (plan.has) {
    const b = plan.text, m = measureFor(look), size = plan.size, step = size * look.lh; let y = b.y; const rows = [...(plan.say.title ? [{ text: plan.say.title, check: null, head: true }] : []), ...plan.say.lines];
    for (const row of rows) {
      const inset = row.check === null ? 0 : size * 1.5, lines = row.text ? wrapText(row.text, (b.w - inset) / size, m) : ['']; if (y + step > b.y + b.h + 1) break;
      if (inset) { pt.rect(b.x, y + step / 2 - size * 0.42, size * 0.84, size * 0.84, { radius: 3, stroke: t.ink, width: 1.4, ...(row.check && { fill: t.ink }) }); }
      for (const line of lines) { if (y + step > b.y + b.h + 1) break; pt.text(line, b.x + inset, y + step / 2, { size, font: EXPORT_FONT[look.font], weight: row.head ? 700 : look.weight, color: t.ink }); y += step; } if (row.head) y += size * 0.3;
    }
  }
  const foot = [plan.f.day, plan.f.part, plan.f.who].filter(Boolean).join('　'); if (foot) pt.text(foot, look.pad[3], h - 15, { size: 12, font: EXPORT_FONT[look.font], color: t.ink });
  for (const k of s.ink || []) { pt.save(); pt.scale(w / (k.w || w), w / (k.w || w)); pt.translate(k.x, k.y); pt.path(k.d, { fill: k.color?.startsWith('#') ? k.color : ctx.theme.color(k.color || 'ink') }); pt.restore(); }
}
function drawPic(pt, img, b) { const W = img.w || 1, H = img.h || 1, k = Math.max(b.w / W, b.h / H), w = b.w / k / W, h = b.h / k / H; pt.image(img, b.x, b.y, b.w, b.h, { crop: { x: (1 - w) / 2, y: (1 - h) / 2, w, h } }); }
export const nameOf = (s) => titleOf(s);
