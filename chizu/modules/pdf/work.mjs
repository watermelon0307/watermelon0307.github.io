// 要跑一陣子的事：顯示做到哪、可以停。結果或錯誤照樣丟回去。
import { html, signal } from '../../core/lib.mjs';
import { Progress, Btn, sheet, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export async function withProgress(title, run) {
  const s = signal({ now: 0, all: 0, text: '' }), stop = new AbortController(); let open = null; const step = (now, all, text = '') => { s.value = { now, all, text }; };
  const Body = ({ close }) => { const v = s.value; return html`<div class="pf-work"><${Progress} value=${v.all ? Math.round((v.now / v.all) * 100) : 0} label=${title} /><p role="status">${v.text || (v.all ? `${Math.min(v.all, Math.floor(v.now) + 1)} / ${v.all}` : '準備中…')}</p><${Btn} block onClick=${() => { stop.abort(); close(); }}>停下來</${Btn}></div>`; };
  // 很快就做完的不用跳出來閃一下
  const t = setTimeout(() => { open = sheet(({ close }) => html`<${Body} close=${close} />`, { title, size: 's', sticky: true }); }, 350);
  try { return await run({ signal: stop.signal, step }); } finally { clearTimeout(t); open?.close(); }
}
