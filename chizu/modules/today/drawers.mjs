import {html} from '../../core/lib.mjs';

// 一個模組裡有許多進階卡片時，搜尋結果與已加入的卡片直接可見。
export function drawers(list,has,show,render){
  const main=[],groups=new Map();
  for(const w of list){
    if(show||!w.drawer||has.has(w.id)){main.push(w);continue;}
    if(!groups.has(w.drawer))groups.set(w.drawer,[]);
    groups.get(w.drawer).push(w);
  }
  return html`${main.map(render)}${Array.from(groups,([label,rows])=>html`
    <details class="td-drawer" key=${label}>
      <summary>${label} · ${rows.length}</summary>
      ${rows.map(render)}
    </details>`)}`;
}
