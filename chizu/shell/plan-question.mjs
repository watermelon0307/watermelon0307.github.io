// 分行整理與快捷指令共用問題欄位。使用者沒選答案前，維持原本的辨識預覽。
import { html, useState } from '../core/lib.mjs';
import { Chip, Icon } from '../core/ui.mjs';
import { resolvePlans } from '../ai/rules.mjs';
import { currentDraft } from '../modules/calendar/draft-loader.mjs';

// 顯示和儲存套用同一份選擇。草稿引擎還沒載入時，不讓提示拖慢其他工具。
export function previewPlans(plans, picks, { omitted = [], prepare } = {}) {
  const rows = resolvePlans(plans,picks,{preview:true}).map(p => prepare ? { ...p,...prepare(p) } : p);
  const hints = currentDraft?.scheduleHints(rows,picks,omitted);
  if (!hints?.size) return rows;
  return rows.map((p,i) => hints.has(i) ? { ...p, overlap:hints.get(i) } : p);
}

export function Overlap({ text }) {
  return text ? html`<div class="sh-overlap" role="status"><${Icon} n="warning"/>${text}</div>` : null;
}

export function questionHint(plans, picks, omitted = []) {
  for (const [i, p] of plans.entries()) {
    if (omitted.includes(p.line)) continue;
    const q = p.ask?.find(k => picks[i + k.field] === undefined);
    if (!q) continue;
    if (q.input === 'date') return '先選日期';
    if (q.input === 'time') return '先選時間';
    if (q.field === 'title') return '先填標題';
    return '先選一個';
  }
  return '';
}

export function PlanQuestion({ q, value, pick, busy }) {
  const [editing, edit] = useState(null);
  const choices = q.options || [], label = q.input === 'date' ? '自訂日期' : '自訂時間';
  const source = q.source || q;
  const custom = q.input && (!choices.length || editing?.q === source ||
    (value !== undefined && !choices.some(o => (o.value ?? o) === value)));
  const change = e => {
    const el = e.currentTarget, v = el.value.trim();
    pick(v && el.validity.valid ? (q.readAnswer ? q.readAnswer(v) : v) : undefined);
  };
  return html`<div class="sh-plan-q">
    <span>${q.text}</span>
    ${choices.length > 0 && html`<div class="cz-chips">
      ${choices.map(o => {
        const v = o.value ?? o;
        const clock = q.input === 'time' && /^\d\d:\d\d$/.test(v);
        const text = clock ? v : q.input === 'date' ? String(o.label ?? o).replace(/（(週.)）$/, ' $1') : o.label ?? o;
        return html`<${Chip} key=${o.label ?? o} aria-label=${clock ? o.label : undefined} on=${!custom && value === v} disabled=${busy}
          onClick=${() => { edit(null); pick(v); }}>${text}</${Chip}>`;
      })}
      ${q.input && html`<${Chip} on=${!!custom} aria-expanded=${!!custom} aria-label=${label} disabled=${busy}
        onClick=${() => {
          if (custom) { pick(editing?.previous); edit(null); }
          else { edit({ q: source, previous: value }); pick(undefined); }
        }}>自訂</${Chip}>`}
    </div>`}
    ${custom && html`<span class="cz-in"><input type=${q.input} aria-label=${q.input === 'text' ? q.text : label}
      disabled=${busy} defaultValue=${value || ''} onInput=${change} /></span>`}
  </div>`;
}
