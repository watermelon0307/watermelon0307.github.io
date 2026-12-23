// 外掛要動手之前問使用者。一次只問一件，其他的排隊；關掉視窗就是不同意。
import { html } from '../core/lib.mjs';
import { Btn, ToolPreview, ToolArgs, dialog, loadCSS } from '../core/ui.mjs';
import { choices } from './perms.mjs';
loadCSS(new URL('./ui.css', import.meta.url).href);

let line = Promise.resolve();
const queue = (fn) => { const p = line.then(fn, fn); line = p.catch(() => {}); return p; };
/** → 'once' | 'always' | false */
export const askUse = (ext, perm, { title, text, preview, tool, args } = {}) => queue(async () => {
  const always = choices(perm.id).includes('on') && !tool;
  const r = await dialog(({ close }) => html`<div class="xv-asks"><p>${text || '按「這次可以」才會做。之後可以在外掛的頁面改。'}</p>${preview && html`<${ToolPreview} value=${preview} />`}${tool && !preview && html`<${ToolArgs} tool=${tool} args=${args} />`}
    <div class="cz-btns"><${Btn} onClick=${() => close(false)}>不要</${Btn}>${always && html`<${Btn} onClick=${() => close('always')}>以後都可以</${Btn}>`}<${Btn} kind="primary" onClick=${() => close('once')}>這次可以</${Btn}></div></div>`, { title: `「${ext.name}」想${title}` }).done;
  return r || false;
});
