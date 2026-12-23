// 兩種頁面共用的零件：填空格、複製、危險提醒、執行結果。
import { html, useState } from '../../core/lib.mjs';
import { Icon, Btn, Field, Input, popover, sheet, toast, copyText, cx, loadCSS } from '../../core/ui.mjs';
import { highlight, langOf } from '../../editor/blocks/tokens.mjs';
import { blanksOf, fill, isSecret } from './vars.mjs';
import { dangersOf } from './danger.mjs';
import { markUsed } from './data.mjs';
import { showValue } from './run.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 上了色的一段文字 */
export const Tokens = ({ text, lang }) => highlight(text, lang).map((l, i) => [i > 0 && '\n', l.map(([c, t]) => (c ? html`<i class=${'tk-' + c}>${t}</i>` : t))]);
export const Risks = ({ list }) => list.length > 0 && html`<ul class="sn-risk">${list.map((r) => html`<li key=${r.text} class=${'is-' + r.level}><${Icon} n="triangle-alert" /><span><b>${r.text}</b>${r.safer && html`<small>${r.safer}</small>`}</span></li>`)}</ul>`;
export const Blanks = ({ holes, vals, onChange, onEnter }) => html`<div class="sn-fill">${holes.map((h) => html`<${Field} key=${h.name} label=${h.name}><${Input} value=${vals[h.name] || ''} placeholder=${h.def} type=${isSecret(h.name) ? 'password' : 'text'} aria-label=${h.name} autocomplete="off" autocapitalize="off" spellcheck=${false} onInput=${(v) => onChange({ ...vals, [h.name]: v })} onEnter=${onEnter} /></${Field}>`)}</div>`;

/** 填好、複製、記下用過。回傳有沒有複製成功 */
export async function copyFilled(s, text, lang, vals = {}) {
  const r = fill(text, lang, vals, s.blanks); if (!(await copyText(r.text))) { toast('這個瀏覽器不讓網頁複製，請自己選起來複製', { tone: 'bad' }); return false; } if (s.id) markUsed(s.id, vals);
  const bad = dangersOf(r.text, lang).find((x) => x.level === 'bad'); toast(r.missing.length ? `複製好了，還有「${r.missing.join('」「')}」沒填` : bad ? `複製好了。${bad.text}，貼上前再看一次` : '複製好了', { icon: 'check', tone: bad ? 'warn' : undefined, ms: bad ? 5000 : undefined }); return true;
}
function FillBox({ s, text, lang, close }) {
  const [vals, set] = useState(() => ({ ...s.vals })), r = fill(text, lang, vals, s.blanks), copy = async () => { if (await copyFilled(s, text, lang, vals)) close(); };
  return html`<div class="sn-pop"><${Blanks} holes=${blanksOf(text, lang, s.blanks)} vals=${vals} onChange=${set} onEnter=${copy} /><pre class="sn-pre"><${Tokens} text=${r.text} lang=${lang} /></pre><${Risks} list=${dangersOf(r.text, lang)} /><${Btn} kind="primary" icon="copy" block onClick=${copy}>複製</${Btn}></div>`;
}
export function openFill(anchor, s, text, lang) { const view = ({ close }) => html`<${FillBox} ...${{ s, text, lang, close }} />`; return anchor ? popover(anchor, view, { width: 340, cls: 'sn-popw' }) : sheet(view, { title: s.title, size: 's' }); }
/** 沒有空格、或上次都填過了就直接複製；要填的先問 */
export async function quickCopy(anchor, s, text = s.code, lang = langOf(s.lang)) {
  const need = blanksOf(text, lang, s.blanks).some((h) => !h.def); return need ? openFill(anchor, s, text, lang) : copyFilled(s, text, lang, s.vals);
}

const time = (ms) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} 毫秒` : `${(ms / 1000).toFixed(1)} 秒`);
export function Result({ out, onClose }) {
  const x = onClose && html`<button type="button" class="sn-x" aria-label="收起結果" onClick=${onClose}><${Icon} n="x" /></button>`;
  if (out.kind === 'page') return html`<section class="sn-page" aria-label="畫面"><iframe sandbox="" srcdoc=${out.src} title="網頁預覽" />${out.script && html`<p>這裡只看版面，裡面的程式不會執行。</p>`}</section>`;
  if (out.kind === 'say') return html`<section class=${cx('sn-out', !out.ok && 'is-bad')} role="status"><header><small>${out.ok ? '檢查過了' : '這裡不對'}</small>${x}</header><p>${out.text}</p></section>`;
  const val = showValue(out.value), logs = out.logs || [], line = out.error?.line;
  return html`<section class=${cx('sn-out', !out.ok && 'is-bad')} role="status" aria-label="執行結果"><header><small>${out.ok ? `跑完了，${time(out.ms)}` : line ? `停在第 ${line} 行` : '沒有跑完'}</small>${x}</header>
    ${logs.map((l, i) => html`<pre key=${i} class=${'is-' + l.level}>${l.text}</pre>`)}${out.ok ? val && html`<pre class="is-val"><${Tokens} text=${val} lang=${typeof out.value === 'string' ? '' : 'json'} /></pre>` : html`<p>${out.error?.text || out.error?.message}</p>`}
    ${out.ok && !logs.length && !val && html`<p class="is-dim">沒有東西印出來。用 console.log 或 return 看結果。</p>`}</section>`;
}
