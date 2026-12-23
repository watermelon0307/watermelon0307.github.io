// 提示詞庫的共用畫面：填空格、看填好的樣子、版本差異。詳細頁和輸入框叫出來的選單用同一份。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { versionsOf } from '../../core/versions.mjs';
import { Btn, Chip, Input, Area, Field, Seg, copyText, pickObject, toast, useAsync, cx } from '../../core/ui.mjs';
import { diffWords } from '../../text/diff.mjs';
import { holes, pieces, finalText, isMedia, savePrompt, used } from './logic.mjs';

const kept = new Map();                                                               // 填過的先留在這次打開期間，不存起來：裡面常常是私人的內容
export const valuesOf = (id) => kept.get(id) || {};
export const keepValues = (id, v) => kept.set(id, v);
export const textsOf = (p) => (isMedia(p) ? [p.body, p.neg || '', p.params || ''] : [p.body || '']);

/** 空格一格一格填。長的可以直接放進一篇筆記 */
export function Fill({ p, values, onChange, auto }) {
  const list = holes(...textsOf(p)); if (!list.length) return null; const put = (n, v) => onChange({ ...values, [n]: v });
  const note = async (e, n) => { const o = await pickObject(e.currentTarget, { kinds: ['note', 'journal'], title: '放進哪一篇的內容' }); const x = o && store.peek(o.id || o); if (x) put(n, kindInfo(x.kind).text?.(x) || x.title || ''); };
  return html`<div class="pp-fill">${list.map((h, i) => html`<${Field} key=${h.name} label=${h.name}>${h.options.length ? html`<div class="cz-chips">${h.options.map((o) => html`<${Chip} key=${o} on=${(values[h.name] || h.value) === o} onClick=${() => put(h.name, o)}>${o}</${Chip}>`)}</div>`
    : h.long ? html`<${Area} rows=${3} max=${220} value=${values[h.name] ?? h.value} onInput=${(v) => put(h.name, v)} auto=${auto && !i} placeholder="貼在這裡" /><${Btn} size="s" kind="plain" icon="notebook-text" onClick=${(e) => note(e, h.name)}>放進一篇筆記</${Btn}>`
      : html`<${Input} value=${values[h.name] ?? h.value} onInput=${(v) => put(h.name, v)} auto=${auto && !i} />`}</${Field}>`)}</div>`;
}
/** 填好的樣子：填進去的字有底色，沒填的留著名稱 */
export const Filled = ({ text, values }) => html`<p class="pp-text">${pieces(text, values).map((x, i) => (x.name ? html`<mark key=${i} class=${cx(!x.done && 'is-blank', x.auto && 'is-auto')}>${x.text}</mark>` : x.text))}</p>`;
/** 真的送出去或複製。沒填的空格：給芝芝的請他先問，複製的原樣留著 */
export async function usePrompt(p, values, how) {
  if (how === 'copy') { if (await copyText(finalText(p, values))) { used(p.id); toast('已複製'); } return; }
  const text = finalText(p, values, (n) => `（${n}我還沒寫，先問我）`), { ask } = await import('../../shell/ai.mjs'); used(p.id); ask(text, p.persona ? { persona: p.persona } : {});
}

// ---------- 版本 ----------
export function Diff({ a, b }) {
  const list = useMemo(() => diffWords(a || '', b || ''), [a, b]); if (!list.some((x) => x.op !== 'same')) return html`<p class="cz-dim">內容一樣。</p>`;
  return html`<p class="pp-text pp-diff">${list.map((x, i) => (x.op === 'add' ? html`<ins key=${i}>${x.text}</ins>` : x.op === 'del' ? html`<del key=${i}>${x.text}</del>` : html`<span key=${i}>${x.text}</span>`))}</p>`;
}
const joined = (d) => [d.body, d.neg && `不要出現：${d.neg}`, d.params].filter(Boolean).join('\n\n');
/** 版本紀錄：點一版，看它和前一版、或和現在差在哪裡，可以放回來 */
export function Versions({ p, onBack }) {
  const [list] = useAsync(() => versionsOf(p.id), [p.id, p.updatedAt]), [at, setAt] = useState(0), [than, setThan] = useState('prev'); if (!list) return html`<p class="cz-dim">讀取中</p>`;
  if (list.length < 2) return html`<p class="pp-quiet">還沒有舊的版本。改了內容再儲存，之前的樣子就會留在這裡。</p>`;
  const v = list[Math.min(at, list.length - 1)], prev = list[at + 1], now = joined(p), mine = joined(v.data), other = than === 'now' ? now : joined(prev?.data || { body: '' });
  const back = async () => { await savePrompt(p.id, { body: v.data.body, neg: v.data.neg || '', params: v.data.params || '' }, `放回第 ${list.length - at} 版`); setAt(0); toast(`放回第 ${list.length - at} 版了，剛才那一版也留著`, { undo: true }); onBack?.(); };
  return html`<div class="pp-ver"><ol>${list.map((x, i) => html`<li key=${x.key}><button type="button" class=${cx(i === at && 'is-on')} aria-current=${i === at ? 'true' : undefined} onClick=${() => setAt(i)}><b>第 ${list.length - i} 版</b><small>${i === 0 && joined(x.data) === now ? '現在' : fmtAgo(x.at)}</small>${(x.label || i === list.length - 1) && html`<span>${x.label || '一開始'}</span>`}</button></li>`)}</ol>
    <div class="pp-ver-d"><header>${at > 0 && prev ? html`<${Seg} size="s" label="和哪一版比" value=${than} onChange=${setThan} options=${[{ v: 'prev', label: '和前一版比' }, { v: 'now', label: '和現在比' }]} />` : html`<small>${prev ? '和前一版比' : '最早的樣子'}</small>`}<span class="sp" />${mine !== now && html`<${Btn} size="s" icon="undo-2" onClick=${back}>放回這一版</${Btn}>`}</header>${prev || than === 'now' ? html`<${Diff} a=${than === 'now' ? mine : other} b=${than === 'now' ? now : mine} />` : html`<p class="pp-text">${mine}</p>`}</div></div>`;
}
