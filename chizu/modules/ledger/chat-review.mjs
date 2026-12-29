// 從對話開啟真正的錢包表單。原句不放在網址或瀏覽紀錄，結果不傳回聊天。
import { html, useState, useLayoutEffect } from '../../core/lib.mjs';
import { isOn, titleOf } from '../../core/registry.mjs';
import { me } from '../../core/account.mjs';
import { Btn, Select, Field, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { ready, shut } from './lock.mjs';
import { savingsRequest } from './wallet-request.mjs';
import { funds, veiled } from './data.mjs';

function GoalPicker({ request, component, close }) {
  const { Fund, editFund } = component;
  const items = funds().filter(f => !f.done && !f.secret && !f.locked);
  // 同名、沒有符合的名稱及多個可能的目標，都交由本人挑選。
  const [choice, select] = useState(() => {
    const name = request.title;
    const exact = items.filter(f => titleOf(f) === name);
    const plain = name.replace(/(?:基金|存錢罐|存钱罐|儲蓄罐|储蓄罐|存錢目標|存钱目标)$/, '');
    const matches = exact.length ? exact : items.filter(f => plain && titleOf(f) === plain);
    return matches.length === 1 ? matches[0].id : '';
  });
  const selected = items.find(f => f.id === choice);
  return html`<div class="le-main">
    ${items.length > 0 && html`<${Field} label="存錢目標" row>
      <${Select} label="存錢目標" value=${selected?.id || ''} options=${items.map(f => ({ v: f.id, label: titleOf(f) }))} onChange=${select} />
    </${Field}>`}
    ${selected ? html`<${Fund} key=${selected.id} id=${selected.id} close=${close} initial=${request.amount}/>`
      : html`<${Btn} icon="plus" onClick=${() => editFund()}>新的存錢目標</${Btn}>`}
  </div>`;
}

function WalletPanel({ component, request, text, owner, close }) {
  const hidden = owner !== me.value.id || !isOn('ledger') || veiled();
  useLayoutEffect(() => { if (hidden) close(null); }, [hidden]);
  if (hidden) return null;
  if (request) return html`<${GoalPicker} request=${request} component=${component} close=${close} />`;
  return html`<${component.Desk} initial=${text} at=${page => '#/ledger/' + page} />`;
}

export async function openWalletRequest(type, text, active) {
  const owner = me.peek().id;
  await ready;
  if (!active()) return;
  if (shut()) return toast('請先解鎖起司錢包。');
  if (veiled()) return toast('金額已隱藏，請先在錢包顯示金額。');
  const request = type === 'saving' ? savingsRequest(text) : null;
  if (!request && type !== 'query') return;
  const [component] = await Promise.all([
    request ? import('./funds.mjs') : import('./desk.mjs'),
    loadCSS(new URL('./style.css', import.meta.url).href)
  ]);
  if (!active() || veiled() || me.peek().id !== owner) return;
  return sheet(({ close }) => html`<${WalletPanel} component=${component} request=${request} text=${text.trim()}
    owner=${owner} close=${close}/>`, { title:'起司錢包', icon:'wallet', size:'m', side:true, privateArea:'money' });
}
