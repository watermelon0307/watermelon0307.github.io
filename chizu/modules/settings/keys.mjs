// 快捷鍵：全部列出來，每一個都能改。撞到別的指令時先講，再換過去。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { commandList, modules } from '../../core/registry.mjs';
import { keysOf } from '../../shell/palette.mjs';
import { Btn, Icon, IconBtn, Kbd, Search, showKey, cx, sheet, toast } from '../../core/ui.mjs';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), BAD = new Set(['mod+w', 'mod+t', 'mod+n', 'mod+q', 'mod+r', 'mod+l', 'mod+c', 'mod+v', 'mod+x', 'mod+a', 'mod+f', 'mod+s']);
export const comboOf = (e) => { const k = e.key.toLowerCase(); if (['control', 'shift', 'alt', 'meta', 'process', 'dead'].includes(k)) return null; const c = e.code.toLowerCase(), key = c.startsWith('key') ? c.slice(3) : c.startsWith('digit') ? c.slice(5) : k === ' ' ? 'space' : k === 'escape' ? 'esc' : k; return [(isMac ? e.metaKey : e.ctrlKey) && 'mod', e.altKey && 'alt', e.shiftKey && 'shift', key].filter(Boolean).join('+'); };
export const clash = (combo, id) => commandList().find((c) => c.id !== id && keysOf(c).includes(combo));
const save = (id, v) => settings.set('keys.custom', (o = {}) => { const n = { ...o, [id]: v }; if (v === undefined) delete n[id]; return Object.keys(n).length ? n : undefined; });
const PAGES = [['編輯文字', [['mod+b', '粗體'], ['mod+i', '斜體'], ['mod+u', '底線'], ['/', '插入區塊'], ['[[', '連到別的內容'], ['@', '提到人、日期']]], ['到處都能用', [['mod+z', '復原'], ['mod+shift+z', '重做'], ['esc', '關掉現在這一層'], ['mod+enter', '送出']]]];

export default function Keys() {
  const [q, setQ] = useState(''), own = settings.get('keys.custom', {}), s = q.trim().toLowerCase(), fits = (t, k) => !s || t.toLowerCase().includes(s) || k.some((x) => x.includes(s) || showKey(x).toLowerCase().includes(s)), l = commandList().map((c) => ({ c, k: keysOf(c) })).filter(({ c, k }) => (k.length || own[c.id] === '' || s) && !c.id.startsWith('theme-') && fits(c.title + (modules.get(c.module)?.name || ''), k)).slice(0, 80);
  return html`<div class="se-keys"><div class="se-keys-h"><${Search} placeholder="找指令，沒有快捷鍵的也可以加" value=${q} onInput=${setQ} />${Object.keys(own).length > 0 && html`<${Btn} kind="plain" size="s" onClick=${() => { settings.set('keys.custom', undefined); toast('全部改回原本的快捷鍵了', { action: { label: '復原', run: () => settings.set('keys.custom', own) } }); }}>改回原本的</${Btn}>`}</div>
    <ul>${l.map(({ c, k }) => html`<li key=${c.id}><${Icon} n=${c.icon || 'terminal-window'} /><span>${c.title}</span><button type="button" class=${cx('se-key', !k.length && 'is-none')} aria-label=${`改「${c.title}」的快捷鍵`} onClick=${() => record(c)}>${k.length ? k.slice(0, 2).map((x) => html`<${Kbd} key=${x}>${showKey(x)}</${Kbd}>`) : '加一個'}</button>${own[c.id] !== undefined && html`<${IconBtn} n="arrow-counter-clockwise" size="s" label=${`「${c.title}」改回原本的`} onClick=${() => save(c.id, undefined)} />`}</li>`)}</ul>${!l.length && html`<p class="se-none">沒有這個指令。</p>`}
    ${!s && PAGES.map(([t, rows]) => html`<h3 key=${t}>${t}</h3><ul>${rows.map(([k, name]) => html`<li key=${k}><span>${name}</span><${Kbd}>${showKey(k)}</${Kbd}></li>`)}</ul>`)}</div>`;
}
const record = (c) => sheet(({ close }) => html`<${Record} c=${c} close=${close} />`, { title: c.title, size: 's', center: true });
function Record({ c, close }) {
  const r = useRef(), [v, set] = useState(null), hit = v && clash(v, c.id), weak = v && !/mod|alt|ctrl/.test(v) && !/^f\d+$/.test(v), taken = v && BAD.has(v); useEffect(() => { r.current.focus(); }, []);
  const done = () => { if (hit) save(hit.id, ''); save(c.id, v); close(); toast(hit ? `換好了，「${hit.title}」現在沒有快捷鍵` : `「${c.title}」改成 ${showKey(v)}`); };
  return html`<div class="se-rec"><button type="button" ref=${r} data-auto class="se-rec-b" aria-label="按下新的快捷鍵" onKeyDown=${(e) => { if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) return; if (e.key === 'Escape' && !v) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Enter' && v && !e.metaKey && !e.ctrlKey && !e.altKey) { if (!weak && !taken) done(); return; } const k = comboOf(e); if (k) set(k); }}>${v ? html`<${Kbd}>${showKey(v)}</${Kbd}>` : html`<span>按下想用的按鍵</span>`}</button>
    <p class=${cx((weak || taken) && 'is-bad')} role="status">${taken ? '這組是瀏覽器自己在用的，按了不會送到芝芝。' : weak ? `要搭配 ${isMac ? '⌘ 或 ⌥' : 'Ctrl 或 Alt'}，不然打字時會誤觸。` : hit ? `「${hit.title}」正在用這一組，換過來之後它就沒有快捷鍵了。` : v ? '這組可以用。' : '例如 ' + showKey('alt+j')}</p>
    <div class="se-rec-f">${keysOf(c).length > 0 && html`<${Btn} kind="plain" onClick=${() => { save(c.id, ''); close(); }}>不要快捷鍵</${Btn}>`}<span class="sp" /><${Btn} kind="primary" disabled=${!v || weak || taken} onClick=${done}>${hit ? '換過來' : '用這組'}</${Btn}></div></div>`;
}
