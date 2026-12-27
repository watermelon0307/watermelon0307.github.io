// 手動選取後才匯入。只寫本機，不修改遠端議題或待辦，不載入外部圖片。
import {html,useState,useEffect,useRef} from '../../core/lib.mjs';
import {Btn,Check,Note,Select,Search,Toggle,sheet,toast} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {connection,runAction} from '../../connect/connections.mjs';
import {specFor} from '../../connect/project-source.mjs';
import {taskData} from '../calendar/draft.mjs';
import {makeNote} from '../notes/data.mjs';
import {paragraph} from '../../editor/model.mjs';

const fingerprint=c=>JSON.stringify([c?.service,c?.config,c?.secrets,c?.allow,c?.revision]);
const valid=c=>!document.hidden&&!localOnly()&&c?.allow.includes('read')&&fingerprint(c)===fingerprint(connection(c.id));
const seen=()=>new Set([...store.all('task'),...store.all('note')].map(o=>o.props?.externalItem).filter(Boolean));
const failure='連線或權限已變更，請重新開啟。';
function Inbox({source,close}) {
  const owner=useRef(me.peek()),permitted=()=>me.value===owner.current&&valid(source);
  const def=specFor(source.service),active=permitted(),ctl=useRef();
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[rows,setRows]=useState(null);
  const [filter,find]=useState(''),[cursor,page]=useState(''),[privateMode,privacy]=useState(true);
  const [chosen,set]=useState({}),[type,convert]=useState({});
  const reset=()=>{ctl.current?.abort();ctl.current=null;setRows(null);set({});convert({});page('');setBusy(false);find('');};
  useEffect(()=>{
    const drop=()=>{if(document.hidden)reset();};
    document.addEventListener('visibilitychange',drop);
    return ()=>{ctl.current?.abort();document.removeEventListener('visibilitychange',drop);};
  },[]);
  useEffect(()=>{if(!active)reset();},[active]);
  async function read(){
    if(busy||!permitted())return;
    setBusy(true);setError('');
    const controller=new AbortController();ctl.current=controller;
    try{
      const next=await runAction(source.id,'list',{limit:30,cursor},{signal:controller.signal});
      if(!permitted()||controller.signal.aborted)return;
      const list=new Map((rows||[]).map(r=>[r.key,r]));
      for(const r of next.items)if(list.size<300&&!list.has(r.key))list.set(r.key,r);
      setRows([...list.values()]);
      page(next.cursor&&next.cursor!==cursor&&list.size<300?next.cursor:'');
    }catch(e){
      if(!controller.signal.aborted)setError(e.message);
    }finally{if(!controller.signal.aborted)setBusy(false);}
  }
  const known=seen(),current=(rows||[]).filter(r=>chosen[r.key]&&!known.has(r.key));
  const save=()=>{
    if(!permitted()||busy)return;
    const exists=seen(),items=current.filter(row=>!exists.has(row.key));
    if(!items.length)return;
    store.tx('從 '+def.name+' 匯入',()=>{
      for(const item of items){
        const shared={props:{externalItem:item.key},tags:[def.name],secret:privateMode};
        if((type[item.key]||item.kind)==='task'){
          store.create('task',{...taskData({title:item.title,note:item.detail,due:item.due}),...shared});
        }else{
          const content=item.detail||item.title;
          makeNote({title:item.title,blocks:[paragraph({content})],...shared});
        }
      }
    });
    close();toast('已匯入 '+items.length+' 筆',{undo:true});
  };
  const filtered=(rows||[]).filter(r=>(r.title+' '+r.detail).toLowerCase().includes(filter.trim().toLowerCase()));
  return html`<div class="cs-import">
    <strong>${source.name}</strong>
    <p>${def.desc}。將向 ${def.host} 讀取${source.config.target?'「'+source.config.target+'」':''}，不會更改來源。</p>
    ${source.config.gateway&&html`<${Note} tone="warn">請求和權杖會通過 ${new URL(source.config.gateway).origin}。</${Note}>`}
    ${!active?html`<p>${localOnly()?'純本機模式下無法讀取遠端資料。':failure}</p>`:html`
      ${rows===null?html`<${Btn} busy=${busy} kind="primary" onClick=${read}>讀取清單</${Btn}>`:html`
        ${rows.length>5&&html`<${Search} placeholder="搜尋已讀取項目" value=${filter} onInput=${find}/>`}
        ${filtered.length===0&&html`<p>沒有符合的項目。</p>`}
        ${filtered.map(item=>{
          const exists=known.has(item.key),picked=!exists&&!!chosen[item.key];
          return html`<div class="cs-import-line" key=${item.key}>
            <${Check} label=${item.title} on=${picked} disabled=${exists} onChange=${on=>set({...chosen,[item.key]:on})}/>
            <div><b>${item.title}</b>
              <small>${exists?'已匯入，保留本機內容':item.due?'截止日 '+item.due:'來源編號 '+item.id}</small>
              ${item.detail&&html`<details><summary>查看文字</summary><p>${item.detail}</p></details>`}
            </div>
            ${!exists&&html`<${Select} label=${'匯入為 '+item.title} value=${type[item.key]||item.kind} size="s"
              options=${[{v:'note',label:'筆記'},{v:'task',label:'待辦'}]} onChange=${v=>convert({...type,[item.key]:v})}/>`}
          </div>`;
        })}
        ${cursor&&html`<${Btn} busy=${busy} onClick=${read}>讀取下一頁</${Btn}>`}
        <div class="cs-row"><${Toggle} label="設為私密" on=${privateMode} onChange=${privacy}/>設為私密，AI 無法讀取</div>
        <p class="cz-dim">每次最多 300 筆，只取標題、文字、編號和期限。重複的來源會略過。</p>
      `}
    `}
    ${error&&html`<p role="alert">${error}</p>`}
    <footer class="cz-out-f">
      <${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      ${active&&rows!==null&&html`<${Btn} kind="primary" disabled=${busy||!current.length} onClick=${save}>匯入選取的 ${current.length} 筆</${Btn}>`}
    </footer>
  </div>`;
}
export function importProject(source){
  return sheet(({close})=>html`<${Inbox} source=${source} close=${close}/>`,{title:'從 '+specFor(source.service).name+' 匯入',size:'m'});
}
