// 「試一次」：填幾個欄位，看這個服務真的回什麼。會送出去的動作先把內容列出來，按了才送。
import { html, useState, useRef } from '../../core/lib.mjs';
import { Btn, Md, Icon, confirm, sheet, cx } from '../../core/ui.mjs';
import { runAction, draftConnection, asConnectError } from '../connections.mjs';
import { LEVEL_NAMES } from '../registry.mjs';
import { One, Trouble, Copy, val, paramsOf } from './parts.mjs';

const isWeb = (v) => typeof v === 'string' && /^https?:\/\//.test(v);
function Output({ a, out }) {
  const list = a.outputs.find((o) => o.type === 'list'), text = out.text, rest = a.outputs.filter((o) => o !== list && o.id !== 'text' && o.id !== 'count' && out[o.id] !== undefined && out[o.id] !== '' && out[o.id] !== null && typeof out[o.id] !== 'object');
  const empty = list ? !out[list.id]?.length : a.level === 'read' && !String(text ?? '').trim() && !rest.length;
  return html`<div class="cn-out" role="status"><h3><${Icon} n="check-circle" />${empty ? '連得到，只是目前沒有資料' : list ? `拿到 ${out[list.id].length} 筆` : '成功了'}</h3>
    ${rest.map((o) => html`<p key=${o.id}><small>${o.name}</small>${isWeb(out[o.id]) ? html`<a href=${out[o.id]} target="_blank" rel="noopener noreferrer">${out[o.id]}</a>` : out[o.id] === true ? '是' : out[o.id] === false ? '否' : String(out[o.id])}</p>`)}
    ${text && !empty && (list ? html`<div class="cn-out-text"><${Md} text=${text.slice(0, 6000)} /></div>` : html`<${Copy} text=${String(text).slice(0, 6000)} />`)}
    ${!text && out.data && typeof out.data === 'object' && html`<${Copy} text=${JSON.stringify(out.data, null, 2).slice(0, 6000)} />`}</div>`;
}
function Try({ c, s, a, base }) {
  const [values, setValues] = useState(() => Object.fromEntries(a.fields.map((f) => [f.id, val(f.default)]).filter(([, v]) => v !== undefined))), [more, setMore] = useState(false), [miss, setMiss] = useState([]), [busy, setBusy] = useState(''), [out, setOut] = useState(null), [error, setError] = useState(null), stop = useRef(null);
  const set = (id, v) => { setValues((o) => ({ ...o, [id]: v })); setMiss([]); }, seen = a.fields.filter((f) => !f.when || f.when(values)), extra = seen.filter((f) => f.advanced), sends = a.level !== 'read';
  const line = (f) => html`<${One} key=${f.id} f=${f} values=${values} set=${set} conn=${() => draftConnection(s.id, { config: c.config })} miss=${miss.includes(f.id)} base=${base} />`;
  const go = async () => {
    const p = paramsOf(a, values), lack = seen.filter((f) => f.required && (p[f.id] === undefined || !String(p[f.id]).trim())).map((f) => f.id); setMiss(lack); if (lack.length) return;
    if (a.level === 'delete' && !await confirm({ title: '真的要刪除？', text: a.preview?.(p), ok: '刪除', danger: true })) return;
    stop.current = new AbortController(); setBusy('進行中'); setError(null); setOut(null);
    try { setOut(await runAction(c.id, a.id, p, { signal: stop.current.signal, progress: (n) => setBusy(`${Math.round(n * 100)}%`) }) || {}); } catch (e) { const x = asConnectError(e); if (x.code !== 'stopped') setError(x); } finally { setBusy(''); }
  };
  const preview = sends && !seen.some((f) => f.required && !values[f.id]) && a.preview?.(paramsOf(a, values));
  return html`<div class="cn-sheet"><div class="cn-form">${seen.filter((f) => !f.advanced).map(line)}${extra.length > 0 && html`<button type="button" class="cn-more" aria-expanded=${more} onClick=${() => setMore(!more)}><${Icon} n=${more ? 'caret-down' : 'caret-right'} />更多選項</button>`}${more && extra.map(line)}${!seen.length && html`<p class="cn-dim">不用填任何東西，直接執行就好。</p>`}</div>
    ${preview && html`<p class="cn-will">${preview}</p>`}
    <div class="cn-acts">${busy && html`<${Btn} onClick=${() => stop.current?.abort()}>停止</${Btn}>`}<${Btn} kind="primary" busy=${!!busy} onClick=${go}>${sends ? `真的${LEVEL_NAMES[a.level]}` : '執行'}</${Btn}></div>
    <div class=${cx('cn-result', !out && !error && 'is-none')}>${error && html`<${Trouble} error=${error} base=${base} />`}${out && html`<${Output} a=${a} out=${out} />`}</div></div>`;
}
export const tryAction = (c, s, a, base) => sheet(() => html`<${Try} c=${c} s=${s} a=${a} base=${base} />`, { title: a.name, sub: c.name, size: 'm' });
