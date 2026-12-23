// 一則真人動態的內容（不含作者、讚、留言）。時間線的卡片、單則頁、發布前的預覽、聊天卡片都用這一支，長得才會一樣。
//   body(動態, { full, media, view, open })
//     full   單則頁：不縮短     media(檔案) → 網址或 promise（預覽時檔案還在手機裡，給 { src }）
//     view(圖片們, 第幾張)      點圖片                open()  點文章、整張卡片
// 每一種動態自己一個版面；不認得的種類（別人的 App 比較新）寫一句話，不留白。
// 顏色：在朋友圈裡跟著那一頁的主題（--mi --ms --ma），別的地方跟著 --wk-*；見 moments.css。
import { h, svg, icon, pic, name, css, time, paint } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { poll, ask, anon, joint, year } from './more.mjs';
css(import.meta.url, './moments.css');

const src = (f, o) => () => (f.src ? f.src : o.media ? o.media(f) : mediaURL(f.id));
const thumb = (m, i, o) => () => { const t = m.data?.th?.[i], f = m.media[i]; return f.src ? f.src : t ? mediaURL(t) : src(f, o)(); };
const isPic = (f) => !f.gone && String(f.mime || 'image/').startsWith('image/');
export const shot = (f, o, x = {}) => (f.gone ? h('span.mvx-gone', { class: x.class }, icon('image'), '圖片已移除') : pic(x.src || src(f, o), { key: f.id || f.src, keep: true, class: x.class, ratio: x.ratio, alt: x.alt, onclick: x.onclick }));
const views = (m, o) => m.media.filter(isPic).map((f, i) => ({ src: src(f, o), text: m.data?.caps?.[i] || '' }));
const see = (m, o, i) => (o.view ? (e) => { e.stopPropagation(); o.view(views(m, o), i); } : null);
/** 深色底放淺字、淺色底放深字 */
export function inkOn(hex) { const n = parseInt(String(hex || '#888888').slice(1), 16), f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255) > .36 ? '#25303C' : '#FAFBFC'; }
const num = (n) => Number(n || 0).toLocaleString('en-US');
const host = (u) => { try { return new URL(u).hostname.replace(/^(www|m|music)\./, ''); } catch { return ''; } };
export const minutes = (chars) => Math.max(1, Math.round((chars || 0) / 400));

// ---------- 照片 ----------
function image(m, o) {
  const n = m.media.length, caps = m.data?.caps || [], one = n === 1, f = m.media[0], tint = m.data?.tint || [];
  if (one) { const r = f.w && f.h ? Math.max(.72, Math.min(1.9, f.w / f.h)) : 4 / 3; return [h('div.mvx-one', { class: r < 1 && 'tall', style: { '--t': tint[0] } }, shot(f, o, { ratio: r, onclick: see(m, o, 0), alt: caps[0] })), caps[0] && h('p.mvx-cap', caps[0])]; }
  return h('div.mvx-grid', { class: n === 2 || n === 4 ? 'two' : '' }, m.media.map((x, i) => h('span.mvx-cell', { key: x.id || x.src, style: { '--t': tint[i] } }, shot(x, o, { src: thumb(m, i, o), ratio: 1, onclick: see(m, o, i), alt: caps[i] || '第 ' + (i + 1) + ' 張' }))));
}
// ---------- 影片：先看封面，按了才下載 ----------
function video(m, o) {
  const [v, p] = m.media, r = v.w && v.h ? Math.max(.68, Math.min(1.9, v.w / v.h)) : 16 / 9, box = h('div.mvx-video', { class: r < 1 && 'tall', keep: true, key: v.id || v.src, style: { aspectRatio: String(r) }, gone: () => box.querySelector('video')?.pause() });
  if (v.gone) return h('span.mvx-gone', icon('video-off'), '影片已移除');
  const start = async (e) => {
    e.stopPropagation(); const b = e.currentTarget; if (b.getAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true');
    try { const u = await src(v, o)(), el = h('video', { src: u, controls: true, playsinline: true, preload: 'auto' }); if (!box.isConnected) return; hush(el); el.addEventListener('play', () => hush(el)); box.replaceChildren(el); await el.play().catch(() => {}); } catch { b.removeAttribute('aria-busy'); paint(b, icon('refresh'), h('span', '重新載入')); }
  };
  box.append(...[p && isPic(p) && shot(p, o, { class: 'cover' }), h('button.mvx-play', { 'aria-label': '播放影片', onclick: start }, icon('play', 'fill')), m.data?.secs && h('i.mvx-secs', time.track(m.data.secs))].filter(Boolean));
  return box;
}
// ---------- 聲音 ----------
let on = null;
/** 一次只有一個在出聲 */
export function hush(next) { if (on && on !== next) on.pause(); on = next; }
/** 一條線畫出來的聲音：振幅大的地方起伏大 */
function wavePath(list, w = 240, hh = 40) { const a = list?.length ? list : Array(28).fill(8), n = a.length, step = w / n, mid = hh / 2; let d = `M0 ${mid}`; for (let i = 0; i < n; i++) { const y = mid + (i % 2 ? 1 : -1) * (1.2 + Math.min(100, a[i]) / 100 * (mid - 3)) * 1.7, x = i * step; d += `Q${(x + step / 2).toFixed(1)} ${Math.max(-6, Math.min(hh + 6, y)).toFixed(1)} ${(x + step).toFixed(1)} ${mid}`; } return d; }
export function sound(f, secs, wave, o = {}) {
  const a = new Audio(); a.preload = 'none'; let ready = false; const d = wavePath(wave);
  const line = (c) => svg('svg', { class: c, viewBox: '0 0 240 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('path', { d, 'vector-effect': 'non-scaling-stroke' })), top = line('hot'), clock = h('span.mvx-clock', time.track(secs));
  const b = h('button.mvx-pb', { 'aria-label': '播放', onclick: async (e) => { e.stopPropagation(); if (!a.paused) { a.pause(); return; } hush(a); try { if (!ready) { b.setAttribute('aria-busy', 'true'); a.src = await src(f, o)(); ready = true; } await a.play(); } catch { paint(clock, '無法播放'); } b.removeAttribute('aria-busy'); } }, icon('play', 'fill'));
  const show = () => { const p = secs ? Math.min(1, a.currentTime / secs) : 0; paint(b, icon(a.paused ? 'play' : 'pause', 'fill')); b.setAttribute('aria-label', a.paused ? '播放' : '暫停'); top.style.clipPath = `inset(0 ${100 - p * 100}% 0 0)`; paint(clock, time.track(a.currentTime || !a.paused ? a.currentTime : secs)); };
  for (const x of ['play', 'pause', 'timeupdate']) a.addEventListener(x, show); a.addEventListener('ended', () => { a.currentTime = 0; show(); }); top.style.clipPath = 'inset(0 100% 0 0)';
  return h('div.mvx-sound', { keep: true, key: 's' + (f.id || f.src), gone: () => a.pause() }, b, h('span.mvx-wave', line('cold'), top), clock);
}
function voice(m, o) {
  const d = m.data || {}, [a, p] = m.media;
  if (a.gone) return h('span.mvx-gone', icon('mic-off'), '錄音已移除');
  return h('div.mvx-voice', { class: p && 'pic' }, p && shot(p, o, { ratio: 1.6, onclick: o.view && ((e) => { e.stopPropagation(); o.view([{ src: src(p, o) }], 0); }) }),
    (d.time || d.title) && h('div.mvx-when', d.time && h('b', d.time), d.title && h('span', d.title)), sound(a, d.secs, d.wave, o));
}
// ---------- 音樂：封套裡露出半張唱片 ----------
const PAPER = [['#D9DFE4', '#5C6F82'], ['#E6DCD0', '#8A6A4C'], ['#DDE3D8', '#5F7560'], ['#E5D9DE', '#8C5F72'], ['#D8DDE8', '#56648C'], ['#E7E0CC', '#7E6E3E']];
const hash = (s) => { let n = 0; for (const c of String(s)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n; };
function music(m, o) {
  const d = m.data || {}, [a, b] = PAPER[hash(d.title) % PAPER.length], c = m.media[0];
  return h('div.mvx-rec', { style: { '--pa': a, '--pb': b } }, h('div.mvx-sleeve', h('i.mvx-disc'), h('span.cover', { class: !c && 'blank' }, c ? shot(c, o, { ratio: 1, onclick: see(m, o, 0) }) : h('em', { 'data-no-hans': '' }, [...String(d.title || '')].slice(0, 12).join('')))),
    h('div.mvx-song', h('b', { 'data-no-hans': '' }, d.title), d.artist && h('span', { 'data-no-hans': '' }, d.artist), d.url && h('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => e.stopPropagation() }, host(d.url), icon('arrow-up-right', 14))));
}
// ---------- 心情：兩個顏色、五種分法 ----------
export const CUTS = ['地平線', '落日', '斜坡', '霧', '窗'];
function mood(m) {
  const d = m.data || {}, low = d.cut === 0 ? d.b : d.cut === 3 ? d.b : d.a;
  return h('div.mvx-mood', { class: 'c' + (d.cut || 0), style: { '--a': d.a, '--b': d.b, '--ia': inkOn(d.a), '--ib': inkOn(low) } }, h('i'), h('b', { 'data-no-hans': '' }, d.word), m.text && h('p', m.text));
}
// ---------- 遊戲成績 ----------
function game(m, o) {
  const d = m.data || {}, c = m.media[0], long = String(d.score).length > 7, word = !/\d/.test(String(d.score ?? ''));
  return h('div.mvx-game', c && shot(c, o, { ratio: c.w && c.h ? Math.max(.9, Math.min(1.9, c.w / c.h)) : 1.9, onclick: see(m, o, 0) }), h('div.mvx-gh', h('b', d.game), d.best && h('span', '新紀錄')),
    h('div.mvx-score', { class: [long && 'long', word && 'word'] }, h('b', { 'data-no-hans': '' }, /^\d+$/.test(d.score) ? num(d.score) : d.score), d.unit && h('span', d.unit)), d.note && h('p', d.note),
    d.board?.length > 0 && h('ol', d.board.map((x, i) => h('li', { class: x.me && 'me' }, h('i', String(i + 1)), name(x.n), h('b', /^\d+$/.test(x.s) ? num(x.s) : x.s)))), d.from !== 'app' && h('small', '自己填的成績'));
}
// ---------- 原創角色 ----------
function oc(m, o) {
  const d = m.data || {}, f = m.media[0], wide = f.w && f.h && f.w > f.h * 1.05, rest = m.media.slice(1);
  return h('div.mvx-oc', { class: wide && 'wide' }, h('div.art', shot(f, o, { ratio: wide ? Math.min(1.8, f.w / f.h) : 3 / 4, onclick: see(m, o, 0), alt: d.name })),
    h('div.who', h('b', { 'data-no-hans': '' }, d.name), d.alias && h('span', { 'data-no-hans': '' }, d.alias), d.lines?.length > 0 && h('dl', d.lines.slice(0, o.full || wide ? 6 : 4).map(([k, v]) => h('div', k && h('dt', k), h('dd', v))))),
    rest.length > 0 && h('div.more', rest.map((x, i) => shot(x, o, { src: thumb(m, i + 1, o), ratio: 1, onclick: see(m, o, i + 1), alt: d.name }))), h('small', '原創角色' + (d.art ? '・繪師 ' + d.art : '')));
}
// ---------- 創作進度 ----------
function compare(m, o) {   // 前後對照：拖中間那條線
  const [a, b] = m.media, r = a.w && a.h ? Math.max(.8, Math.min(1.8, a.w / a.h)) : 4 / 3;
  const box = h('div.mvx-cmp', { keep: true, key: 'cmp' + (a.id || a.src), style: { aspectRatio: String(r), '--x': '50%' } }, shot(b, o, { alt: '這次' }), h('div.old', shot(a, o, { alt: '上次' })), h('i.bar', icon('move', 16)), h('span.l', '上次'), h('span.r', '這次'),
    h('input', { type: 'range', min: 0, max: 100, value: '50', 'aria-label': '前後對照', 'data-no-press': '', onclick: (e) => e.stopPropagation(), oninput: (e) => box.style.setProperty('--x', e.currentTarget.value + '%') }));
  return box;
}
function progress(m, o) {
  const d = m.data || {}, p = d.total ? d.done / d.total * 100 : 0, w = d.was != null && d.was < d.done ? d.was / d.total * 100 : null;
  return h('div.mvx-pro', h('div.mvx-gh', h('b', d.project), d.nth > 1 && h('span', '第 ' + d.nth + ' 次更新')), h('div.mvx-frac', h('b', num(d.done)), h('span', '/ ' + num(d.total) + (d.unit ? ' ' + d.unit : '')), d.was != null && d.done > d.was && h('em', '+' + num(d.done - d.was))),
    h('div.mvx-bar', { role: 'progressbar', 'aria-valuenow': Math.round(p), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': '進度' }, h('i', { style: { width: p + '%' } }), w != null && h('u', { style: { width: w + '%' } })),
    m.media.length === 2 ? compare(m, o) : m.media[0] && shot(m.media[0], o, { ratio: m.media[0].w ? Math.max(.8, Math.min(1.8, m.media[0].w / m.media[0].h)) : 4 / 3, onclick: see(m, o, 0) }));
}
// ---------- 長文章：時間線只有封面、標題、開頭 ----------
function article(m, o) {
  const d = m.data || {}, c = m.media.find((f) => f.id === d.cover) || (m.media[0]?.src ? m.media[0] : null);
  return h(o.open ? 'button.mvx-art' : 'div.mvx-art', { onclick: o.open && ((e) => { e.stopPropagation(); o.open(); }) }, c && shot(c, o, { ratio: 1.9 }), h('b', d.title), d.lead && h('p', d.lead), h('small', '約 ' + minutes(d.chars) + ' 分鐘'));
}

const KINDS = { text: () => null, image, video, voice, music, mood, game, oc, progress, article, poll, ask, anon, joint, year };
/** 其他檔案可以在這裡登記自己的畫法：kinds.ask = (m, o) => 節點 */
export const kinds = KINDS;
/** 文字寫在內容裡面的種類（心情卡片），外面就不要再放一次 */
export const inside = (m) => ['mood', 'article', 'poll', 'ask', 'anon'].includes(m.type);
export function body(m, o = {}) {
  const f = KINDS[m.type]; if (!f) return h('p.mvx-new', '更新餘溫後可查看');
  try { return h('div.mvx', { class: ['k-' + m.type, o.full && 'full'] }, f(m, o)); } catch (e) { console.warn('[moments]', m.type, e); return h('p.mvx-new', '這則內容無法顯示'); }
}
/** 一句話說這是什麼（通知、回覆列、分享預覽、給 AI 角色看的摘要） */
export function gist(m, max = 40) {
  const d = m.data || {}, t = { image: '照片', video: '影片', voice: d.title || (d.time ? d.time + ' 的聲音' : '一段聲音'), music: [d.title, d.artist].filter(Boolean).join(' － '), mood: d.word, game: (d.game || '') + ' ' + (d.score || '') + (d.unit || ''), oc: d.name, progress: (d.project || '') + ' ' + (d.done ?? '') + '/' + (d.total ?? ''), article: d.title, poll: '投票：' + (m.text || ''), ask: '問答：' + (m.text || ''), anon: '匿名提問：' + (d.q || ''), joint: m.text || (d.parts || []).map((p) => p.text).find(Boolean) || '共同動態', year: d.title || (d.year || '') + ' 年度回顧' }[m.type] || '';
  const s = (['image', 'video', 'text'].includes(m.type) ? m.text || t : t).replace(/\s+/g, ' ').trim() || '動態', a = [...s]; return a.length > max ? a.slice(0, max).join('') + '…' : s;
}
