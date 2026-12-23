// 練習模式：每張花多久，和上一次比。時間記在簡報裡，演講者視窗會拿來算配速。
import { html } from '../../core/lib.mjs';
import { Btn } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { nameOf } from './model.mjs';
export const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (v) => String(v).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
/** 到第 i 張（含）開始時應該過了多久。有練習紀錄就照自己的節奏，沒有就平均分 */
export function paceAt(deck, i, target) { const run = deck.runs?.at(-1), live = deck.slides.filter((s) => !s.skip), w = live.map((s) => (run ? run.per[s.id] || 1000 : 1)), all = w.reduce((a, b) => a + b, 0) || 1, k = live.indexOf(deck.slides[i]); return (target * w.slice(0, Math.max(0, k)).reduce((a, b) => a + b, 0)) / all; }
export function Result({ deck, run, onAgain, onClose }) {
  const last = deck.runs?.at(-1), rows = deck.slides.map((s, i) => ({ s, i, ms: run.per[s.id] || 0 })).filter((r) => r.ms > 0), top = Math.max(...rows.map((r) => r.ms), 1), diff = last ? run.total - last.total : 0;
  return html`<div class="sl-result"><div><header><small>這次練習</small><h2>${clock(run.total)}</h2><p>${last ? `比上次${Math.abs(diff) < 1000 ? '一樣' : diff > 0 ? `多 ${clock(diff)}` : `少 ${clock(-diff)}`}（${fmtAgo(last.at)}）` : '按「存起來」，下次就能比較，演講者視窗也會照這個節奏提醒你。'}</p></header><ol>${rows.map(({ s, i, ms }) => html`<li key=${s.id}><span>${i + 1}</span><b>${nameOf(s, i)}</b><i style=${{ '--w': ms / top }} /><em>${clock(ms)}</em></li>`)}</ol><footer><${Btn} size="l" onClick=${onAgain}>再練一次</${Btn}><${Btn} size="l" kind="plain" onClick=${() => onClose(false)}>不存</${Btn}><${Btn} size="l" kind="primary" onClick=${() => onClose(true)}>存起來</${Btn}></footer></div></div>`;
}
