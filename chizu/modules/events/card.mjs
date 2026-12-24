// 邀請卡與回顧卡：畫成一張圖，可以放「掃了就能回覆」或「掃了就加進日曆」的 QR。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { Btn, Field, Options, Seg, Input, Note, sheet, download, toast, loadCSS } from '../../core/ui.mjs';
import { dateOf, timeOf } from '../../core/time.mjs';
import { coverSVG, varsOf, fontOf } from '../forms/fill/look.mjs';
import { loadQR, qrPath, QR_MAX } from '../forms/fill/qr.mjs';
import { linkOf } from '../forms/send.mjs';
import { typeOf, titleFor, whenOf, placeOf, lookOf, formFor, going, heads, stageOf, countdown } from './model.mjs';
import { dayName } from './poll.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SIZE = { tall: [1080, 1350], square: [1080, 1080] }, picture = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
const cover = (x, img, a, b, w, h) => { const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k; x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.drawImage(img, a + (w - iw) / 2, b + (h - ih) / 2, iw, ih); x.restore(); };
const round = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); };
/** 一行放不下就折行，還是太多就縮小字；中英文都不會切在單字中間 */
export function lay(measure, text, width, from, min, rows) {
  for (let size = from; ; size -= 4) { const lines = []; let line = ''; for (const para of String(text).split('\n')) { for (const word of para.match(/[A-Za-z0-9'’&.,:/@+-]+|\s+|./gu) || []) { if (line && measure(line + word, size) > width && !/^[，。、！？：；）」』]$/.test(word)) { lines.push(line.trim()); line = word.trimStart(); } else line += word; } lines.push(line.trim()); line = ''; } const out = lines.filter(Boolean); if (out.length <= rows || size <= min) return { size, lines: out.length > rows ? [...out.slice(0, rows - 1), out[rows - 1].slice(0, -1) + '…'] : out }; }
}
const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, ''), plain = (s) => String(s || '').replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n');
/** 相機掃了就能加進日曆的內容 */
export const eventCode = (g, w) => ['BEGIN:VEVENT', 'SUMMARY:' + plain(titleFor(g)), w.allDay ? 'DTSTART;VALUE=DATE:' + w.startAt.replace(/-/g, '').slice(0, 8) : 'DTSTART:' + stamp(w.startAt), !w.allDay && 'DTEND:' + stamp(w.endAt), placeOf(g) && 'LOCATION:' + plain(placeOf(g)), 'END:VEVENT'].filter(Boolean).join('\n');

async function draw(g, { style, size, code, say, note }) {
  const w = whenOf(g), [W, H] = SIZE[size], c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), look = lookOf(g), v = varsOf({ ...look, style: 'letter' }, false), V = (k) => v['--ff-' + k], font = fontOf?.(look)?.stack || V('font'); if (fontOf?.(look)?.load) await ensureFont(fontOf(look).load); await document.fonts.load(`700 40px ${font}`, titleFor(g)).catch(() => {});
  const set = (s, b = 400) => { x.font = `${b} ${s}px ${font}`; }, measure = (b) => (t, s) => { set(s, b); return x.measureText(t).width; }, put = (t, a, y, wide, from, { b = 400, color = V('ink'), rows = 1, min = 28, gap = 1.36 } = {}) => { const { size: s, lines } = lay(measure(b), t, wide, from, min, rows); set(s, b); x.fillStyle = color; x.textBaseline = 'alphabetic'; let yy = y; for (const l of lines) { yy += s * (gap === 1.36 ? 1.18 : gap); x.fillText(l, a, yy); yy += s * 0.18; } return yy; };
  const art = await picture(`data:image/svg+xml,${encodeURIComponent(coverSVG(look.cover, look, { w: W, h: Math.round(H * 0.6) }))}`), d = w && dateOf(w.startAt), when = w ? `${+d.slice(5, 7)}月${+d.slice(8)}日 ${dayName(d)}` : '時間還沒定', time = w && !w.allDay ? `${timeOf(w.startAt)} 開始` : '', after = stageOf(g, w) === 'after';
  const qr = (a, y, s) => { const { n, d: path } = qrPath(code), k = s / (n + 6); x.fillStyle = '#fff'; round(x, a, y, s, s, 14); x.fill(); x.save(); x.translate(a + 3 * k, y + 3 * k); x.scale(k, k); x.fillStyle = '#241d18'; x.fill(new Path2D(path)); x.restore(); }, foot = [say, after && `${heads(going(g))} 個人一起`].filter(Boolean).join('\n');
  x.fillStyle = V('bg'); x.fillRect(0, 0, W, H);
  if (style === 'photo' && g.photos?.length) {
    cover(x, await picture(await blobs.url(g.photos[0])), 0, 0, W, H); const s = x.createLinearGradient(0, H * 0.45, 0, H); s.addColorStop(0, 'rgba(20,14,10,0)'); s.addColorStop(1, 'rgba(20,14,10,.78)'); x.fillStyle = s; x.fillRect(0, H * 0.45, W, H * 0.55);
    const t = lay(measure(700), titleFor(g), W - 160, 104, 56, 2), n = lay(measure(400), [when.split(' ')[0], placeOf(g)].filter(Boolean).join('，') + (foot ? '\n' + foot : ''), W - 160, 40, 32, 4); let y = H - 80 - n.lines.length * n.size * 1.36 - t.lines.length * t.size * 1.36; y = put(titleFor(g), 80, y, W - 160, 104, { b: 700, color: '#fff', rows: 2, min: 56 }); put(n.lines.join('\n'), 80, y + 10, W - 160, n.size, { color: 'rgba(255,255,255,.9)', rows: 4 }); return c;
  }
  if (style === 'ticket') {
    const m = 72, top = size === 'tall' ? 150 : 90, bh = H - top * 2, stub = Math.round(bh * 0.31); x.fillStyle = V('bg'); x.fillRect(0, 0, W, H); x.save(); x.shadowColor = 'rgba(70,45,25,.16)'; x.shadowBlur = 40; x.shadowOffsetY = 14; x.fillStyle = V('paper'); round(x, m, top, W - 2 * m, bh, 28); x.fill(); x.restore(); x.save(); round(x, m, top, W - 2 * m, bh, 28); x.clip(); cover(x, art, m, top, W - 2 * m, size === 'tall' ? 250 : 170); x.restore();
    let y = top + (size === 'tall' ? 290 : 196); y = put(titleFor(g), m + 60, y, W - 2 * m - 120, 84, { b: 700, rows: 2, min: 52 }); y = put(when + (time ? `　${timeOf(w.startAt)}` : ''), m + 60, y + 18, W - 2 * m - 120, 46, { b: 500, color: V('tint'), min: 34 }); if (placeOf(g)) y = put(placeOf(g), m + 60, y + 4, W - 2 * m - 120, 40, { color: V('ink2'), rows: 2 });
    const line = H - top - stub; x.strokeStyle = V('line'); x.lineWidth = 3; x.setLineDash([14, 12]); x.beginPath(); x.moveTo(m + 60, line); x.lineTo(W - m - 60, line); x.stroke(); x.setLineDash([]); const q = code ? stub - 76 : 0; if (code) qr(W - m - 60 - q, line + 38, q); put(foot || typeOf(g.type).name, m + 60, line + 40, W - 2 * m - 150 - q, 38, { rows: 3, min: 28 }); if (code) put(note, m + 60, H - top - 92, W - 2 * m - 150 - q, 28, { color: V('ink2'), min: 24 }); return c;
  }
  const ah = Math.round(H * (size === 'tall' ? 0.44 : 0.36)), m = 84, py = ah - 90, q = code ? 210 : 0; cover(x, art, 0, 0, W, ah); x.save(); x.shadowColor = 'rgba(70,45,25,.16)'; x.shadowBlur = 44; x.shadowOffsetY = 14; x.fillStyle = V('paper'); round(x, m, py, W - 2 * m, H - py - m, 16); x.fill(); x.restore();
  let y = put(after ? '回顧' : countdown(g, w) === '時間還沒定' ? typeOf(g.type).name : '邀請你', m + 64, py + 50, 600, 34, { color: V('tint'), b: 500 }); y = put(titleFor(g), m + 64, y + 10, W - 2 * m - 128, 96, { b: 700, rows: 2, min: 56 }); y = put([when, time].filter(Boolean).join('　'), m + 64, y + 22, W - 2 * m - 128, 46, { b: 500, min: 34 }); if (placeOf(g)) y = put(placeOf(g), m + 64, y + 6, W - 2 * m - 128, 40, { color: V('ink2'), rows: 2 });
  const base = H - m - 60; if (foot) put(foot, m + 64, Math.max(y + 26, code ? base - q : y + 26), W - 2 * m - 128 - (code ? q + 40 : 0), 36, { rows: size === 'tall' ? 4 : 2, min: 28 }); if (code) { qr(W - m - 64 - q, base - q, q); put(note, m + 64, base - 44, W - 2 * m - 170 - q, 28, { color: V('ink2'), min: 24 }); } return c;
}
export const openCard = (id, style) => sheet(() => html`<${Card} id=${id} first=${style} />`, { title: style === 'photo' ? '回顧卡' : '邀請卡', size: 'm', center: true });
const NOTE = { rsvp: '掃一下，回覆會不會來', cal: '掃一下，加進日曆' };
function Card({ id, first }) {
  const g = store.get(id), w = whenOf(g), after = stageOf(g, w) === 'after', [o, set] = useState({ style: first || 'letter', size: 'tall', qr: after ? 'none' : 'rsvp', say: after ? g.recap?.split('\n')[0]?.slice(0, 60) || '' : '等你來' }), [url, setUrl] = useState(null), [why, setWhy] = useState(''), made = useRef(null), put = (p) => set((x) => ({ ...x, ...p }));
  useEffect(() => { let on = true; const t = setTimeout(async () => { try { setWhy(''); let code = ''; if (o.qr !== 'none' && o.style !== 'photo') { await loadQR(); if (o.qr === 'cal') code = w ? eventCode(g, w) : ''; else { const r = await linkOf(formFor(store.peek(id), 'rsvp')); code = r.url && r.url.length <= QR_MAX ? r.url : ''; if (!code) setWhy('內容太長，放不進 QR。少寫一點說明，或改用連結傳。'); } if (o.qr === 'cal' && !w) setWhy('時間還沒定，先不放日曆的 QR。'); } const c = await draw(g, { ...o, code, note: NOTE[o.qr] }), b = await new Promise((r) => c.toBlob(r, 'image/png')); if (!on) return; made.current = b; setUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(b); }); } catch (e) { if (on) setWhy('這張圖沒有做成功，換一個版型再試。' + (e.message ? `（${e.message}）` : '')); } }, 180); return () => { on = false; clearTimeout(t); }; }, [o, g]);
  const name = titleFor(g).replace(/[\\/:*?"<>|]/g, ' ') + (after ? ' 回顧' : ' 邀請卡') + '.png', file = () => new File([made.current], name, { type: 'image/png' }), can = !!made.current && !!navigator.canShare?.({ files: [file()] }), keep = () => { download(made.current, name, 'image/png'); toast('圖片存好了'); };
  // 給客人的只寫邀請卡上有的，日程裡自己記的備註、提醒、其他人的信箱都不帶
  const ics = async () => { const { toICS } = await import('../../cal/index.mjs'); download(toICS([{ id: g.eventId || g.id, title: titleFor(g), ...w, location: placeOf(g) }], { name: titleFor(g), share: true }), titleFor(g).replace(/[\\/:*?"<>|]/g, ' ') + '.ics', 'text/calendar'); toast('行事曆檔存好了，傳給對方就能加進日曆'); };
  return html`<div class="ev-card"><div class=${'ev-card-v is-' + o.size}>${url && html`<img src=${url} alt="卡片預覽" />`}</div>${why && html`<${Note} tone="warn">${why}</${Note}>`}<div class="cz-form"><${Field} label="版型"><${Options} label="版型" cols=${3} value=${o.style} onChange=${(style) => put({ style })} options=${[{ v: 'letter', label: '信紙', icon: 'mail-open' }, { v: 'ticket', label: '票券', icon: 'ticket' }, ...(g.photos?.length ? [{ v: 'photo', label: '照片', icon: 'image' }] : [])]} /></${Field}><${Field} label="一句話"><${Input} value=${o.say} maxlength="60" onInput=${(say) => put({ say })} placeholder="想說的話" /></${Field}>
    ${!after && o.style !== 'photo' && html`<${Field} label="QR"><${Seg} block value=${o.qr} onChange=${(qr) => put({ qr })} options=${[{ v: 'rsvp', label: '回覆會不會來' }, { v: 'cal', label: '加進日曆' }, { v: 'none', label: '不放' }]} /></${Field}>`}<${Field} label="形狀"><${Seg} block value=${o.size} onChange=${(size) => put({ size })} options=${[{ v: 'tall', label: '直式' }, { v: 'square', label: '方形' }]} /></${Field}></div>
    <div class="ev-acts">${can && html`<${Btn} kind="primary" icon="share" onClick=${() => navigator.share({ files: [file()], title: titleFor(g) }).catch((e) => { if (e.name !== 'AbortError') keep(); })}>傳出去</${Btn}>`}<${Btn} kind=${can ? 'soft' : 'primary'} icon="download" disabled=${!url} onClick=${keep}>存成圖片</${Btn}>${w && !after && html`<${Btn} kind="plain" icon="calendar-plus" onClick=${ics}>行事曆檔</${Btn}>`}</div></div>`;
}
