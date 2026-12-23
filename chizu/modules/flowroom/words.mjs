// 打字的小幫手：手機上打不出箭頭，按一下就插進游標的位置。首頁和編輯畫面共用。
import { html } from '../../core/lib.mjs';
import { toast } from '../../core/ui.mjs';
import { complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';

const KEYS = [['→', ' → ', '下一步'], ['?', ' ? ', '分岔'], [':', ' : ', '另一條']];
/** 把字放進游標的位置（保留瀏覽器自己的復原），前後不留重複的空格 */
export function insertAt(el, text) {
  el.focus(); const { selectionStart: a, selectionEnd: b, value } = el, lead = /\s$/.test(value.slice(0, a)) || !a ? text.replace(/^ +/, '') : text;
  if (!document.execCommand?.('insertText', false, lead)) { el.setRangeText(lead, a, b, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); }
}
// pointerdown 不讓焦點離開輸入框，手機鍵盤才不會收起來
export const ArrowKeys = ({ area }) => html`<div class="fr-keys" role="toolbar" aria-label="插入符號">${KEYS.map(([k, text, label]) => html`<button type="button" key=${k} aria-label=${label} onPointerDown=${(e) => e.preventDefault()} onClick=${() => area.current && insertAt(area.current, text)}><b>${k}</b><span>${label}</span></button>`)}</div>`;
export const tabArrow = (e, on = true) => { if (on && e.key === 'Tab' && !e.shiftKey && !e.isComposing) { e.preventDefault(); insertAt(e.currentTarget, ' → '); } };

/** 一段話 → 箭頭文字。用使用者自己接的模型 */
export async function askChart(text) {
  try {
    const out = await complete({ use: 'write', system: '把使用者描述的流程整理成箭頭文字，繁體中文，只輸出結果，不要說明，也不要用程式碼框包起來。寫法：步驟用「 → 」連起來，一行一條路；分岔寫成「判斷 ? 條件一 → 步驟 : 條件二 → 步驟」；同一個步驟在別行再出現時名字要一模一樣，就會連回去。步驟名稱不超過十二個字，照原文的意思，不要自己多加步驟。例：\n登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試\n重試 → 登入', prompt: wrapData('流程的描述', text.slice(0, 8000)) });
    return out.trim().replace(/^```\w*\n?|\n?```$/g, '');
  } catch (e) { toast(e.code === 'none' ? '還沒有接上可以用的模型' : e.message || '這次沒有整理成功，再試一次', { tone: 'bad' }); return null; }
}
