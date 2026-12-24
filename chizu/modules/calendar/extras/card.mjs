// 行程分享卡：畫成一張乾淨的圖。預設只放名稱、時間、地點，其他的自己打開才會放；設成「只有我」的只放時間。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { WEEK, toDate } from '../../../core/time.mjs';
import { forOthers } from '../../../cal/share.mjs';
import { sheet, Btn, Seg, Chip, Input, download } from '../../../core/ui.mjs';
import { localDay, saySpan, sayRepeat } from '../create/words.mjs';
import { liveOf, HiddenNote, copyShare } from './who.mjs';

const W = 1080, LOOKS = { light: ['#FFFDF8', '#2B2620', '#7C7467', '#E9E3D6'], dark: ['#23211D', '#F6F1E6', '#ABA392', '#3C3831'], cheese: ['#FBE9B8', '#33290F', '#7A6633', '#EFD78F'] };
function wrap(g, text, max, limit) { const out = []; let line = ''; for (const ch of [...text]) { if (ch === '\n' || g.measureText(line + ch).width > max) { out.push(line); line = ch === '\n' ? '' : ch; if (out.length === limit) break; } else line += ch; } if (out.length < limit) out.push(line); else if (line) out[limit - 1] = out[limit - 1].slice(0, -1) + '…'; return out.filter((l, i) => l || i); }
export function drawCard(canvas, x, { look = 'light', extras = [], note = '' }) {
  const o = forOthers(x), [bg, ink, soft, line] = LOOKS[look], ev = o.event, tz = calTz(), d = localDay(o.startAt, tz), end = localDay(o.endAt, tz), g = canvas.getContext('2d'), font = (s, w = 500) => { g.font = `${w} ${s}px "Chizu", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`; };
  const facts = [[saySpan(o.startAt, o.endAt, tz) + (ev.recurrence ? `　${sayRepeat(ev.recurrence)}` : '')], ev.location && [ev.location], extras.includes('people') && ev.participants?.length && [ev.participants.map((p) => p.name).join('、')], extras.includes('prep') && ev.checklist?.length && ['帶：' + ev.checklist.map((c) => c.title).join('、')], extras.includes('text') && ev.description && [ev.description], note.trim() && [note.trim()]].filter(Boolean).map(([t]) => t);
  font(84, 700); const title = wrap(g, titleOf(ev), W - 192, 3); font(40); const body = facts.map((t) => wrap(g, t, W - 192, 4)), H = Math.max(1080, 96 + 250 + 70 + title.length * 112 + 40 + body.reduce((n, b) => n + b.length * 62 + 22, 0) + 150); canvas.width = W; canvas.height = H;
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.fillStyle = ink; font(200, 700); const big = `${+d.slice(5, 7)}/${+d.slice(8, 10)}`; g.fillText(big, 88, 96 + 178); const after = 88 + g.measureText(big).width + 34; font(44, 600); g.fillText(end !== d ? `到 ${+end.slice(5, 7)}/${+end.slice(8, 10)}` : `星期${WEEK[toDate(d).getDay()]}`, after, 96 + 120); g.fillStyle = soft; font(38); g.fillText(d.slice(0, 4), after, 96 + 178);
  let y = 96 + 250; g.fillStyle = line; g.fillRect(96, y, W - 192, 3); y += 70 + 60; g.fillStyle = ink; font(84, 700); for (const l of title) { g.fillText(l, 94, y); y += 112; } y += 10; g.fillStyle = ink; font(40); body.forEach((b, i) => { g.fillStyle = i ? soft : ink; for (const l of b) { g.fillText(l, 96, y); y += 62; } y += 22; });
  g.fillStyle = soft; font(32); g.fillText('芝芝', 96, H - 84); return canvas;
}
export const card = ({ event }) => sheet(() => html`<${Card} o=${event} />`, { title: '分享卡', sub: titleOf(event.event), size: 's' }).done;
function Card({ o: first }) {
  const mine = liveOf(first), o = forOthers(mine), ref = useRef(), [look, setLook] = useState('light'), [extras, setExtras] = useState([]), [note, setNote] = useState(''), ev = o.event, more = [ev.participants?.length && ['people', '參加的人'], ev.checklist?.length && ['prep', '要帶的'], ev.description && ['text', '備註']].filter(Boolean);
  useEffect(() => { if (ref.current) (document.fonts?.ready || Promise.resolve()).then(() => ref.current && drawCard(ref.current, o, { look, extras, note })); }, [look, extras, note, ev.title, ev.visibility]);
  const file = () => new Promise((ok) => ref.current.toBlob((b) => ok(new File([b], `${titleOf(ev)}.png`, { type: 'image/png' })))), can = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.png', { type: 'image/png' })] }); } catch { return false; } })();
  const share = async () => { try { await navigator.share({ files: [await file()], title: titleOf(ev) }); } catch (e) { if (e.name !== 'AbortError') download(await file(), `${titleOf(ev)}.png`); } }, text = () => copyShare(mine, { note: note.trim() || undefined, include: extras.map((x) => ({ people: 'participants', prep: 'checklist', text: 'description' }[x])) });
  return html`<div class="cm-panel"><canvas class="cm-cv" ref=${ref} role="img" aria-label=${`「${titleOf(ev)}」的分享卡`} /><${Seg} block label="樣子" value=${look} onChange=${setLook} options=${[{ v: 'light', label: '白天' }, { v: 'cheese', label: '起司' }, { v: 'dark', label: '晚上' }]} />${more.length > 0 && html`<div class="cz-chips">${more.map(([v, l]) => html`<${Chip} key=${v} on=${extras.includes(v)} onClick=${() => setExtras(extras.includes(v) ? extras.filter((x) => x !== v) : [...extras, v])}>${l}</${Chip}>`)}</div>`}<${Input} value=${note} maxlength=${80} placeholder="加一句話" aria-label="加一句話" onInput=${setNote} /><${HiddenNote} o=${mine} />
    <footer class="cm-foot"><${Btn} onClick=${text}>複製文字</${Btn}>${can ? html`<${Btn} kind="primary" size="l" block icon="share-2" onClick=${share}>分享圖片</${Btn}>` : html`<${Btn} kind="primary" size="l" block icon="image-down" onClick=${async () => download(await file(), `${titleOf(ev)}.png`)}>存成圖片</${Btn}>`}</footer></div>`;
}
