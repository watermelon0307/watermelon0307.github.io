// 一步做出來的東西要怎麼說：一句話的摘要，和展開後看得懂的內容。執行面板、診斷、快捷面板共用。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Icon, Md, ObjRow, Clamp, Btn, copyText, toast } from '../../core/ui.mjs';
import { nodeType, portsOf } from '../../flow/index.mjs';

const clip = (s, n = 90) => { const t = [...String(s).replace(/\s+/g, ' ').trim()]; return t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join(''); };
const bare = (s) => String(s).replace(/^\s*(?:#{1,6}|[-*+]|\d+[.)]|>|- \[[ x]\])\s+/gm, '').replace(/[*_`~]{1,3}/g, '');
export const outputsOf = (node) => { const o = nodeType(node?.type)?.outputs; return (typeof o === 'function' ? o(node.params || {}) : o) || []; };
const titleIn = (x) => (x && typeof x === 'object' ? x.title || x.name || x.text || x.label || x.message || '' : x ?? '');
const real = (list) => list.filter((x) => !(typeof x === 'string' && /^…還有 \d+ 筆$/.test(x)));
const total = (list, out) => { const more = /^…還有 (\d+) 筆$/.exec(typeof list.at(-1) === 'string' ? list.at(-1) : ''); return Number.isFinite(out?.count) && out.count >= list.length ? out.count : more ? list.length - 1 + +more[1] : list.length; };

// 「有沒有通知到」→ 有通知到／沒有通知到；「成不成立」→ 成立／不成立；「已寄出」→ 已寄出／沒有寄出
function yesNo(name, yes) {
  if (/^有沒有/.test(name)) return (yes ? '有' : '沒有') + name.slice(3); const m = /^(.)不(\1.*)$/.exec(name); if (m) return (yes ? '' : '不') + m[2];
  return yes ? name : '沒有' + name.replace(/^已經?/, '');
}
const firstLine = (t) => clip(bare(t).split('\n').find((l) => l.trim()) || '');
/** 一句話：這一步得到什麼。結果是數字或有沒有的，步驟自己寫的說明比較看得懂 */
export function resultLine(node, s) {
  const out = s?.output; if (!out || typeof out !== 'object') return '';
  if (out.$draft) return clip(bare(typeof out.preview === 'string' ? out.preview : '會在正式執行時才做'));
  const ports = portsOf(node); if (ports.length > 1 && s.port && s.port !== 'out') return `走「${ports.find((p) => p.id === s.port)?.label || s.port}」這條`;
  const def = outputsOf(node), main = def[0], v = main && out[main.id];
  if (Array.isArray(v)) { const n = total(v, out); return n ? clip(`${n} 個：${real(v).slice(0, 4).map(titleIn).filter(Boolean).join('、')}`) : '沒有符合的'; }
  if (v && typeof v === 'object') return clip(titleIn(v) || '');
  if (typeof v === 'string' && v.trim()) return firstLine(v);
  if ((typeof v === 'number' || typeof v === 'boolean') && typeof out.text === 'string' && out.text.trim()) return firstLine(out.text);
  if (typeof v === 'number') return `${main.name} ${v.toLocaleString('zh-TW')}`;
  if (typeof v === 'boolean') return yesNo(main.name, v);
  return typeof out.text === 'string' ? firstLine(out.text) : '';
}

/** 結果裡指到的、現在還在的物件 */
export function objectsIn(output) {
  const ids = new Set(), look = (v, d = 0) => { if (d > 3 || v == null) return; if (typeof v === 'string') { if (/^[a-z]+_[\w-]{4,}$/i.test(v) && store.peek(v)) ids.add(v); } else if (Array.isArray(v)) v.slice(0, 50).forEach((x) => look(x, d + 1)); else if (typeof v === 'object') { if (typeof v.id === 'string' && store.peek(v.id)) ids.add(v.id); else for (const x of Object.values(v)) look(x, d + 1); } };
  look(output); return [...ids];
}
/** 這次執行建立或改過的東西（只算會動到資料的步驟） */
export function madeBy(run) {
  const ids = new Set();
  for (const [key, s] of Object.entries(run.nodes || {})) { const n = run.flow?.nodes.find((x) => x.id === key.slice(key.lastIndexOf('.') + 1)), level = nodeType(n?.type)?.level; if (s.status === 'done' && level && level !== 'read' && !s.output?.$draft) for (const id of objectsIn(s.output)) ids.add(id); }
  return [...ids];
}

// ---------- 展開後 ----------
const isLong = (v) => typeof v === 'string' && (v.length > 60 || v.includes('\n'));
function List({ list, all }) {
  const rows = real(list), known = rows.filter((x) => x?.id && store.peek(x.id));
  if (known.length === rows.length && rows.length) return html`<div class="fs-objs">${rows.slice(0, 12).map((x) => html`<${ObjRow} key=${x.id} id=${x.id} />`)}</div>${all > Math.min(12, rows.length) && html`<p class="fs-inn">還有 ${all - Math.min(12, rows.length)} 個</p>`}`;
  return html`<ul class="fs-vals">${rows.slice(0, 12).map((x, i) => html`<li key=${i}>${typeof x === 'object' ? titleIn(x) || clip(JSON.stringify(x), 120) : String(x)}</li>`)}</ul>${all > 12 && html`<p class="fs-inn">還有 ${all - 12} 個</p>`}`;
}
function Value({ v, name, all }) {
  if (v == null || v === '') return html`<span class="fs-none">空的</span>`;
  if (Array.isArray(v)) return v.length ? html`<${List} list=${v} all=${all ?? v.length} />` : html`<span class="fs-none">沒有內容</span>`;
  if (typeof v === 'object') { if (v.id && store.peek(v.id)) return html`<${ObjRow} id=${v.id} />`; return html`<pre class="fs-json">${JSON.stringify(v, null, 2)}</pre>`; }
  if (typeof v === 'string' && /^[a-z]+_[\w-]{4,}$/i.test(v) && store.peek(v)) return html`<${ObjRow} id=${v} />`;
  if (typeof v === 'string') return isLong(v) ? html`<div class="fs-text"><${Clamp} lines=${12}><${Md} text=${v} /></${Clamp}><${Btn} size="s" kind="plain" icon="copy" onClick=${async () => toast(await copyText(v) ? `已複製${name}` : '複製沒有成功，請長按選取文字', {})}>複製</${Btn}></div>` : html`<span>${v}</span>`;
  return html`<span>${typeof v === 'boolean' ? (v ? '是' : '否') : v.toLocaleString?.('zh-TW') ?? String(v)}</span>`;
}
/** 這一步的結果：有名稱的輸出依序列出；同一件事只說一次（有排好的文字就不再列清單） */
export function Output({ node, s }) {
  const out = s?.output, [raw, setRaw] = useState(false); if (!out || typeof out !== 'object') return null;
  if (out.$draft) return html`<div class="fs-draft"><${Icon} n="eye" /><${Md} text=${typeof out.preview === 'string' ? out.preview : out.preview ? JSON.stringify(out.preview, null, 2) : '正式執行時才會做這一步。'} /></div>`;
  const def = outputsOf(node), named = def.filter((o) => out[o.id] !== undefined && out[o.id] !== null && out[o.id] !== ''), shown = named.filter((o) => !(o.id === 'count' && named.some((x) => Array.isArray(out[x.id]))) && !(/Id$/.test(o.id) && named.some((x) => out[x.id]?.id === out[o.id])));
  const hasText = shown.some((o) => o.id === 'text'), picks = hasText ? shown.filter((o) => !Array.isArray(out[o.id]) || real(out[o.id]).some((x) => x?.id && store.peek(x.id))) : shown, rows = picks.length ? picks.map((o) => [o.name, out[o.id]]) : Object.entries(out);
  return html`<div class="fs-out">${rows.map(([name, v]) => html`<div key=${name}>${rows.length > 1 && html`<h4>${name}</h4>`}<${Value} v=${v} name=${name} all=${Array.isArray(v) ? total(v, out) : undefined} /></div>`)}
    <button type="button" class="cz-more" aria-expanded=${raw} onClick=${() => setRaw(!raw)}>${raw ? '收起原始資料' : '看原始資料'}</button>${raw && html`<pre class="fs-json">${JSON.stringify(s.input ? { 收到: s.input, 結果: out } : out, null, 2)}</pre>`}</div>`;
}
