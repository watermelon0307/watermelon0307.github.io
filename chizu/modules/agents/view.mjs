// AI 中心：模型、助手、技能、連接（MCP）、權限、用量。引擎都在 chizu/ai/，這裡只有畫面。
import { html,useEffect,useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, cx, Btn, Note, Skeleton } from '../../core/ui.mjs';
import { Models } from './models.mjs';
import { Helpers } from './helpers.mjs';
import { Skills } from './skills.mjs';
import { Connect } from './connect.mjs';
import { Perms, Usage } from './limits.mjs';

const TABS = [['models', '模型', Models], ['helpers', '助手', Helpers], ['skills', '技能', Skills], ['connect', '連接', Connect], ['perms', '權限', Perms], ['usage', '用量', Usage]], ALIAS = { keys: 'models', mcp: 'connect' };
function Integration({id,c}){
  const [result,set]=useState(null);
  useEffect(()=>{
    let live=true;
    (id==='market'?import('./mcp-market.mjs'):id==='services'?import('./services.mjs'):import('../notes/exchange.mjs'))
      .then(m=>{if(live)set({view:m.Services||m.Exchange||m.Market});},err=>{if(live)set({err});});
    return ()=>{live=false;};
  },[id]);
  if(!result)return html`<${Skeleton} lines=${5}/>`;
  if(result.err)return html`<${Note} tone="bad">${result.err.message}</${Note}>`;
  return html`<${result.view} connId=${c}/>`;
}
export default function AICenter({ path }) {
  const pane = usePane(), at = ALIAS[path[0]] || path[0], tab = TABS.find(([v]) => v === at) || TABS[0], V = tab[2];
  if(['services','exchange','market'].includes(at))return html`<${Integration} id=${at} key=${at} c=${path[1]}/>`;
  return html`<${Page} title="AI 中心"  class=${cx('ag', 'is-' + tab[0])} tabs=${html`<${Seg} label="AI 中心" value=${tab[0]} block=${pane.size === 'narrow'} onChange=${(v) => pane.go('#/agents/' + v, { replace: true })} options=${TABS.map(([v, label]) => ({ v, label }))} />`}>${at==='connect'&&html`<div class="cs-row">
      <${Btn} icon="store" onClick=${()=>pane.go('#/agents/market')}>MCP 市集</${Btn}>
      <${Btn} icon="plug" onClick=${()=>pane.go('#/agents/services')}>第三方連接</${Btn}>
      <${Btn} icon="notepad" onClick=${()=>pane.go('#/agents/exchange')}>筆記對照</${Btn}></div>`}<${V} key=${tab[0]} /></${Page}>`;
}
