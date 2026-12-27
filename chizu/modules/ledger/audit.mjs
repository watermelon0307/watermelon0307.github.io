import {html,useEffect,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {kindInfo} from '../../core/registry.mjs';
import {usePane} from '../../core/router.mjs';
import {Btn,Select,confirm,useMore,Empty} from '../../core/ui.mjs';
import {history,refreshHistory,auditError,clearHistory} from './audit-data.mjs';
import {bookShut,shut} from './lock.mjs';
import {books} from './split.mjs';

const action={create:'新增',edit:'修改',delete:'刪除',restore:'復原'};
const by={local:'本機',undo:'復原或重做',file:'帳本交換檔',rule:'手動執行規則',ai:'芝芝工具',other:'其他來源'};
export function Audit({at}){
  const pane=usePane(),[scope,set]=useState('all'),[filter,pick]=useState('all');
  useEffect(()=>{
    refreshHistory();const load=()=>{if(!document.hidden)refreshHistory();};
    document.addEventListener('visibilitychange',load);
    return ()=>document.removeEventListener('visibilitychange',load);
  },[]);
  const options=[{v:'all',label:'全部帳本'},{v:'local',label:'個人紀錄'},
    ...books().filter(b=>!bookShut(b)).map(b=>({v:b.id,label:b.title}))];
  const list=shut()?[]:history.value.filter(row=>{
    if(scope!=='all'&&(row.scope||'local')!==scope||filter!=='all'&&filter!==row.action)return false;
    if(!row.scope)return true;
    const b=store.get(row.scope);
    return b?.kind==='lbook'&&!bookShut(b);
  });
  const [n,more]=useMore(list.length,50);
  const clear=async()=>{
    if(await confirm({title:'清除本機操作紀錄？',text:'會一起清除上鎖帳本的操作紀錄。交易、帳戶和回收站都會保留。',ok:'清除紀錄',danger:true}))await clearHistory();
  };
  return html`<div class="le-main le-audit">
    <section class="le-card">
      <header><h2>這部裝置的變動</h2><${Btn} icon="history" size="s" onClick=${()=>refreshHistory()}>重新讀取</${Btn}></header>
      <p class="cz-dim">從啟用後保留最近 500 組操作。只記時間、來源和修改項目，不另存金額或憑證。成員依本機的帳本身分顯示。</p>
      <div class="le-acts"><${Select} label="篩選帳本" value=${scope} options=${options} onChange=${set}/>
        <${Select} label="篩選操作" value=${filter} onChange=${pick} options=${[{v:'all',label:'全部操作'},...Object.entries(action).map(([v,label])=>({v,label}))]}/>
      </div>
      ${auditError.value&&html`<p role="alert">目前無法存取操作紀錄。請重新讀取。</p>`}
    </section>
    ${list.length?html`<section class="le-card">${list.slice(0,n).map(r=>{
      const b=r.scope&&store.get(r.scope), actor=r.member&&b?.members?.find(x=>x.id===r.member)?.name;
      const last=r.target&&store.get(r.target),recycle=r.action==='delete'&&last?.deletedAt&&!(last.kind==='moneydraft'&&last.processed);
      return html`<div key=${r.id} class="le-row is-still">
        <span class="le-row-t"><b>${action[r.action]}${kindInfo(r.kind).name}${r.count>1?' × '+r.count:''}</b>
          <small>${b?.deletedAt?'已移除的帳本':b?.title||'個人紀錄'} · ${actor&&r.by==='file'?actor+' · 交換檔':actor||by[r.by]}</small>
          ${r.fields?.length>0&&html`<small>${r.fields.slice(0,6).join('、')}${r.fields.length>6?'等':''}</small>`}
          <small>${new Date(r.at).toLocaleString('zh-TW',{hour12:false})}</small>
        </span>
        ${recycle&&html`<${Btn} size="s" onClick=${()=>pane.go(at('recycle'))}>到回收站</${Btn}>`}
      </div>`;
    })}${more}</section>`:html`<${Empty} icon="history" title="還沒有符合的操作" text="帳本上鎖時會隱藏相關紀錄。"/>`}
    ${history.value.length>0&&html`<div class="le-acts"><${Btn} icon="trash" kind="plain" onClick=${clear}>清除操作紀錄</${Btn}></div>`}
  </div>`;
}
