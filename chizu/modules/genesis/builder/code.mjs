// 程式碼：應用就是一份 JSON，這裡看得到全部，也可以直接改。改完按套用才會生效，有錯的話不會存。
import { html, useEffect, useMemo, useState } from '../../../core/lib.mjs';
import { Icon, Btn, Seg, Note, copyText, toast, download, cx } from '../../../core/ui.mjs';
import { validateApp, findNode, screenOf, updateNode, patchScreen, normalizeApp } from '../../../genesis/index.mjs';
import { Code } from './fields.mjs';
import { labelOf, screenName } from './state.mjs';

const text = (v) => JSON.stringify(v, null, 2);
/** 找出 JSON 壞在第幾行，說人看得懂的話 */
function jsonError(s, e) { const at = /position (\d+)/.exec(e.message)?.[1] ?? /line (\d+)/.exec(e.message)?.[1], line = /position/.test(e.message) ? s.slice(0, Number(at)).split('\n').length : at; return `${line ? `第 ${line} 行附近` : '某個地方'}少了符號，或多了逗號。`; }
export function CodeMode({ ed, onDesign }) {
  const spec = ed.spec, sel = ed.sel.value, node = sel.length === 1 ? findNode(spec, sel[0])?.node : null, screen = screenOf(spec, ed.screen.value)?.o, [part, setPart] = useState(node ? 'node' : 'page'), source = part === 'node' && node ? node : part === 'app' ? spec : screen, base = useMemo(() => text(source), [source]), [t, set] = useState(base), [busy, setBusy] = useState(false), dirty = t !== base, [slow, setSlow] = useState(base);
  useEffect(() => { const x = setTimeout(() => setSlow(t), t === base ? 0 : 350); return () => clearTimeout(x); }, [t, base]);
  useEffect(() => { set(base); }, [base]);
  const check = useMemo(() => { let v; try { v = JSON.parse(slow); } catch (e) { return { bad: jsonError(slow, e), list: [] }; } const whole = part === 'app' ? v : part === 'node' && node ? updateNode(spec, node.id, v) : patchScreen(spec, screen.id, () => v); return { v, whole, list: validateApp(whole) }; }, [slow, part, spec]);
  const errors = check.list.filter((x) => x.level === 'error'), apply = async () => { setBusy(true); try { if (part === 'app') await ed.save(normalizeApp(check.whole).spec, '改原始碼', { note: '改原始碼之前' }); else ed.change(normalizeApp(check.whole).spec, '改原始碼'); toast('套用好了', { tone: 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<div class="gb-page is-code"><div class="gb-page-in"><header class="gb-code-h"><${Seg} size="s" value=${part} label="看哪一段" options=${[{ v: 'page', label: '這一頁' }, ...(node ? [{ v: 'node', label: '選到的元件' }] : []), { v: 'app', label: '整個應用' }]} onChange=${setPart} /><span class="sp" /><${Btn} size="s" kind="plain" icon="copy" onClick=${() => copyText(t)}>複製</${Btn}><${Btn} size="s" kind="plain" icon="download" onClick=${() => download(t, `${spec.name}${part === 'app' ? '' : '-' + (part === 'node' ? node.id : screen.id)}.json`, 'application/json')}>下載</${Btn}></header>
    <${Code} value=${t} rows=${Math.min(28, Math.max(12, t.split('\n').length + 2))} label="原始碼" onChange=${set} />
    <footer class="gb-code-f">${check.bad ? html`<p class="gb-bad"><${Icon} n="circle-alert" />${check.bad}</p>` : errors.length ? html`<p class="gb-bad"><${Icon} n="circle-alert" />${errors.length} 個地方要改</p>` : html`<p class="gb-ok"><${Icon} n="circle-check" />${dirty ? '看起來沒問題' : '跟現在的應用一樣'}</p>`}<span class="sp" />${dirty && html`<${Btn} onClick=${() => set(base)}>放棄</${Btn}>`}<${Btn} kind="primary" disabled=${!dirty || !!check.bad || errors.length > 0 || slow !== t} busy=${busy} onClick=${apply}>套用</${Btn}></footer>
    ${check.list.length > 0 && html`<${Problems} ed=${ed} list=${check.list} onPick=${onDesign} />`}<${Note} icon="info">自己的 JavaScript 用「自訂元件」或「執行程式碼」這一步，會在隔離的地方跑，碰不到帳號和金鑰。</${Note}></div></div>`;
}
export function Problems({ ed, list, onPick, limit = 40 }) { return html`<ul class="gb-problems">${list.slice(0, limit).map((x, i) => { const at = x.node && findNode(ed.peek(), x.node); return html`<li key=${i} class=${cx('l-' + x.level)}><${Icon} n=${x.level === 'error' ? 'circle-alert' : 'triangle-alert'} /><button type="button" disabled=${!at} onClick=${() => { if (at && ed.reveal(x.node)) onPick?.(); }}><span>${x.text}</span><small>${at ? `${screenName(ed.peek(), at.screen)}・${labelOf(at.node)}` : x.path || ''}${x.fix ? `・${x.fix}` : ''}</small></button></li>`; })}${list.length > limit && html`<li><small>還有 ${list.length - limit} 個</small></li>`}</ul>`; }
