// 日曆與待辦的單行輸入共用預覽。保留原輸入列的專案、時段與類型，按下確認才交給工具。
import { html, rawHtml, useState } from '../core/lib.mjs';
import { me } from '../core/account.mjs';
import { tools } from '../core/registry.mjs';
import { Btn, Tile, sheet } from '../core/ui.mjs';
import { resolvePlans } from '../ai/rules.mjs';
import { PlanQuestion, questionHint, previewPlans, Overlap } from './plan-question.mjs';
import { savePlans } from './capture-save.mjs';

function Review({ close, items, prepare }) {
  const [picks, set] = useState({});
  const hint = questionHint(items, picks);
  const rows = previewPlans(items,picks,{prepare});
  return html`<div class="sh-cap-p sh-schedule">
    ${rows.map((row,i) => {
      const { tool, args, brief } = row;
      const unresolved = !row.args.date && !row.args.due && row.ask?.some(q => q.input === 'date');
      return html`<div class="sh-plan" key=${i}>
        <${Tile} n=${tool.icon} tone=${tool.name === 'create_event' ? 'sea' : 'cheese'} size=${36}/>
        <div>
          ${rawHtml`<b>${args.title || '未命名'}</b>`}
          <small>${unresolved ? '待選日期' : brief || tool.brief?.(args)}</small>
          <${Overlap} text=${row.overlap}/>
          ${row.ask?.map(q => html`<${PlanQuestion} key=${q.field} q=${q} value=${picks[i + q.field]}
            pick=${value => set(prev => ({ ...prev, [i + q.field]: value }))} />`)}
        </div>
      </div>`;
    })}
    <footer>
      <${Btn} kind="plain" onClick=${() => close()}>返回修改</${Btn}>
      <${Btn} kind="primary" disabled=${!!hint} onClick=${() => close(picks)}>
        ${hint || (items.length === 1 ? '確認加入' : '建立 ' + items.length + ' 項')}
      </${Btn}>
    </footer>
  </div>`;
}

// 一句話共用一個步驟。即使跨越午夜、在另一欄開始編輯，也只儲存剛才核對的內容。
export async function reviewSchedule({ items, kind, prepare = row => row, active }) {
  const { signal, owner } = active;
  const valid = () => !signal.aborted && me.peek().id === owner;
  if (!valid()) return;
  const target = row => kind ? tools.get('create_' + kind) : row.tool;
  const names = new Set(items.map(row => target(row)?.name));
  if (!names.size || [...names].some(name => name !== 'create_event' && name !== 'create_task')) {
    throw Error('請先開啟這個工具。');
  }
  const ready = row => ({ ...prepare(row), tool:target(row) });
  const title = names.size > 1 ? '確認安排' : names.has('create_event') ? '確認日程' : '確認待辦';
  const layer = sheet(({close}) => html`<${Review} items=${items} prepare=${ready} close=${close}/>`,
    { size:'m', title, cls:'is-schedule' });
  const stop = () => layer.close();
  signal.addEventListener('abort', stop, { once:true });
  document.addEventListener('yw:owner-leaving', stop);
  let picked;
  try { picked = await layer.done; }
  finally {
    signal.removeEventListener('abort', stop);
    document.removeEventListener('yw:owner-leaving', stop);
  }
  if (!picked || !valid()) return;
  const plans = resolvePlans(items, picked).map(row => {
    const { tool, args } = ready(row);
    return { tool, args };
  });
  const result = await savePlans({ plans }, {}, [], active);
  if (result.error) throw result.error;
  return result;
}
