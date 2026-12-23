// AI 中心各頁共用的小東西。Flow 工作室也會直接打開這些頁（base 是 '#/flow'），所以樣式由這裡自己載入。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Icon, Img, IconBtn, Input, Note, Btn, Chip, loadCSS, useAsync, cx, toast } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { aiReady, localOnly } from '../../ai/providers.mjs';

const css = (path) => loadCSS(new URL(path, import.meta.url).href);
css('./style.css');
export const chatCSS = () => css('../chat/style.css');

// 每一頁的外框。up：回到哪裡，null 是不要返回鈕；沒寫時，AI 中心回入口，Flow 工作室只有手機需要（桌面有側欄），回到設定頁，那裡是這些頁面的入口
export function Frame({ base = '#/agents', up, class: c, children, ...p }) {
  const pane = usePane(), to = up === null ? null : up || (base === '#/agents' ? '#/agents' : pane.size === 'narrow' ? base + '/settings' : null);
  return html`<${Page} ...${p} class=${cx('ag', c)} back=${to ? () => pane.go(to) : undefined}>${children}</${Page}>`;
}
// 助手的臉：芝芝用自己的臉，其他人是淡淡的底色加圖示，也可以換成照片
export const Portrait = ({ p, size = 44, mood, class: c }) => (p?.id === 'chizu' && !p.changed && !p.avatar ? html`<${Face} size=${size} mood=${mood} class=${cx('ag-por is-cat', c)} />`
  : html`<span class=${cx('ag-por', p?.avatar && 'is-photo', c)} style=${{ '--av': size + 'px', '--tc': p?.color || '#D9C7A3' }} aria-hidden="true">${p?.avatar ? html`<${Img} id=${p.avatar} />` : html`<${Icon} n=${p?.icon || 'user'} />`}</span>`);
// 從這裡直接去跟某位助手說話；有給 text 就順便送出
export async function talkTo(id, text) {
  const ai = await import('../../shell/ai.mjs'); if (text) return ai.ask(text, { persona: id });
  (await import('../chat/session.mjs')).setPersona(id); ai.toggleAI(true);
}
export function useSecrets() { const n = secretsSig.value, [list] = useAsync(() => secrets.list(), [n]); return list || []; }
// 沒有模型可用時的說明
export function NeedModel({ base, what = '這裡' }) {
  const pane = usePane(); if (aiReady('chat')) return null;
  return html`<${Note} tone="info" icon="brain" action=${html`<${Btn} size="s" onClick=${() => pane.go((base || '#/agents') + '/models')}>接上模型</${Btn}>`}>${what}需要模型才能用。${localOnly() ? '目前是純本機模式，要先接上這台電腦上的模型。' : '登入餘溫帳號就能用官方芝芝 AI，或接上你自己的服務。'}</${Note}>`;
}
// 一行一句的清單（例如「可以這樣說」）：Enter 加下一句
export function Lines({ value = [], onChange, placeholder, max = 8, label }) {
  const [text, set] = useState(''), add = () => { const t = text.trim(); if (!t || value.length >= max) return; onChange([...value, t]); set(''); };
  return html`<div class="ag-lines" role="group" aria-label=${label}>${value.map((t, i) => html`<div key=${i}><${Input} value=${t} aria-label=${`第 ${i + 1} 句`} onInput=${(v) => onChange(value.map((x, j) => (j === i ? v : x)))} /><${IconBtn} n="x" size="s" label="拿掉這一句" onClick=${() => onChange(value.filter((_, j) => j !== i))} /></div>`)}
    ${value.length < max && html`<div><${Input} value=${text} onInput=${set} onEnter=${add} placeholder=${placeholder} aria-label="加一句" /><${IconBtn} n="plus" size="s" label="加入" disabled=${!text.trim()} onClick=${add} /></div>`}</div>`;
}
// 打開後才需要的重元件：載入中先留位置，不會跳動
export function Lazy({ load, h = 120, ...p }) {
  const [V, set] = useState(null), [err, setErr] = useState('');
  useEffect(() => { let live = true; load().then((m) => live && set(() => m), (e) => { console.error(e); if (live) setErr(e.message); }); return () => { live = false; }; }, []);
  if (err) return html`<${Note} tone="bad">這一塊沒有載入：${err}</${Note}>`;
  return V ? html`<${V} ...${p} />` : html`<div style=${{ minHeight: h + 'px' }} aria-busy="true" />`;
}
export const fail = (e) => { console.warn(e); toast(e.message || '沒有成功', { tone: 'bad' }); };
export const num = (n) => (n || 0).toLocaleString('en-US');
// 大數字用萬：12,345 → 1.2 萬
export const short = (n) => ((n || 0) < 10000 ? num(Math.round(n || 0)) : `${+(n / 10000).toFixed(n < 1e6 ? 1 : 0)} 萬`);
export const PermChip = ({ perm, name }) => html`<${Chip} tone=${{ read: 'sea', create: 'matcha', update: 'caramel', delete: 'red', share: 'strawberry', external: 'taro' }[perm]}>${name}</${Chip}>`;
