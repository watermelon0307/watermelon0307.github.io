import {html,useEffect,useRef,useState} from '../../core/lib.mjs';
import {Btn,Toggle,Note,Search,Area,Field,Seg,sheet,toast} from '../../core/ui.mjs';
import {mcpSig,switchTool,runConnected,outcomes,syncTools} from '../../ai/mcp.mjs';
import {parseTest,testOutput} from '../../ai/mcp-policy.mjs';

const lookup=id=>mcpSig.value.servers.find(s=>s.id===id);
const tool=(s,name)=>s?.tools.find(t=>t.name===name);
const group=[{v:'tools',label:'工具清單'},{v:'log',label:'執行紀錄'}];
function Logs({id}){
  const list=outcomes(id);
  return html`<div class="ag-records">
    <p class="cz-dim">最近 30 次操作。這裡只列出時間、工具與結果。</p>
    ${list.length?list.map((r,i)=>html`<div key=${i}>
      <span>${r.tool}<small>${new Date(r.at).toLocaleString('zh-TW')}</small></span>
      <b>${r.kind==='blocked'?'權限不足':r.kind==='ask'?'待確認':r.ok?'已完成':'未完成'}</b></div>`)
      :html`<p>目前沒有操作紀錄。</p>`}
  </div>`;
}

export function ToolList({id}){
  const s=lookup(id),[query,setQ]=useState(''),[view,setView]=useState('tools');
  if(!s)return html`<p>服務已移除。</p>`;
  const matches=s.tools.filter(t=>[t.name,t.title,t.desc,t.label].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const change=(t,on)=>{
    try{switchTool(s.id,t.name,on);}catch(e){toast(e.message);}
  };
  return html`<section class="ag-tools">
    <${Seg} label="服務內容" block options=${group} value=${view} onChange=${setView}/>
    ${view==='log'?html`<${Logs} id=${id}/>`:html`
      <p class="cz-dim">開關只影響芝芝和它的工作流。餘溫已限制的工具仍會保持停用。</p>
      ${s.tools.length>3&&html`<${Search} placeholder="找工具或權限" value=${query} onInput=${setQ}/>`}
      ${matches.map(t=>html`<div class="ag-tool-entry" key=${t.name}>
        <button type="button" onClick=${()=>openCheck(s,t)}>
          <strong>${t.title}</strong><small>${t.label} · ${t.reason||(t.disabled?'已停用':t.confirm?'每次確認':'檢查參數')}</small>
        </button>
        <${Toggle} label=${'允許芝芝使用'+t.title} on=${!t.disabled&&!t.reason} disabled=${!!t.reason} onChange=${on=>change(t,on)}/>
      </div>`)}
      ${!matches.length&&html`<p>${query?'找不到符合的工具。':s.err||'這台服務沒有可用工具。'}</p>`}
    `}
  </section>`;
}

function Test({s,t}){
  const current=lookup(s.id),entry=tool(current,t.name),controller=useRef(),live=useRef(true);
  const [draft,edit]=useState('{}'),[error,fail]=useState(''),[preview,set]=useState(null);
  const [result,report]=useState(null),[busy,wait]=useState(false);
  const reason=!entry||current.connectionId!==s.connectionId?'工具已變更，請重新開啟。':entry.reason||(entry.disabled?'此工具已停用。':'');
  const cancel=()=>controller.current?.abort();
  useEffect(()=>{
    const clear=()=>{if(document.hidden){cancel();report(null);set(null);}};
    document.addEventListener('visibilitychange',clear);
    return ()=>{live.current=false;cancel();document.removeEventListener('visibilitychange',clear);};
  },[]);
  useEffect(()=>{if(reason){cancel();set(null);report(null);}},[reason]);
  const validate=()=>{
    fail('');report(null);
    try{set(parseTest(t,draft));}catch(e){fail(e.message);}
  };
  const send=async()=>{
    if(!preview||busy||reason||!entry.testable||document.hidden)return;
    const ctl=new AbortController();controller.current=ctl;
    wait(true);fail('');report(null);
    try{
      const r=await runConnected(s.id,t.name,preview,{test:true,server:s,signal:ctl.signal});
      if(live.current&&!ctl.signal.aborted)report(testOutput(r)||'服務已回應，沒有文字內容。');
    }catch(e){if(live.current)fail(e.name==='AbortError'?'已停止等待。':e.message);}
    finally{if(live.current){wait(false);set(null);syncTools();}}
  };
  const fields=Object.entries(t.schema.properties||{});
  return html`<div class="ag-tools ag-check-tool">
    <p>${t.desc}</p>
    <p class="cz-dim">${s.name} · ${s.url||'萬物互聯'} · ${s.via==='direct'?'直連':'由餘溫處理'} · ${t.label}</p>
    ${fields.length>0&&html`<details open>
      <summary>參數說明</summary>
      ${fields.map(([k,v])=>html`<div class="ag-param" key=${k}>
        <code>${k}</code> <span>${v?.type||'任意'}${t.schema.required?.includes(k)?' · 必填':''}</span>
        <small>${v?.description||v?.title}${Array.isArray(v?.enum)?' · '+v.enum.join('、'):''}</small>
      </div>`)}
    </details>`}
    <${Field} label="JSON 參數" hint="只在本機檢查基本格式與必填欄。請勿貼入金鑰或密碼。">
      <${Area} rows=${4} aria-label="JSON 參數" value=${draft} maxlength="16000" spellcheck="false" disabled=${busy}
        onInput=${value=>{edit(value);fail('');set(null);report(null);}}/>
    </${Field}>
    ${!busy&&html`<${Btn} icon="check-circle" onClick=${validate}>檢查參數</${Btn}>`}
    ${error&&html`<p role="alert">${error}</p>`}
    ${preview&&html`<div><strong>將送出的內容</strong><pre>${JSON.stringify(preview,null,2)}</pre>
      ${reason||!entry.testable?html`<${Note}>${reason||'只在本機檢查。具操作權限的工具請在正式流程中確認。'}</${Note}>`:
      busy?html`<${Btn} onClick=${cancel}>停止等待</${Btn}>`:html`
        <p class="cz-dim">連線後對方會收到上面的參數。請先核對來源、資料和服務費用。結果只顯示在此視窗。</p>
        <${Btn} kind="primary" onClick=${send}>確認送出測試</${Btn}>`}
    </div>`}
    ${result&&!reason&&html`<div role="status"><strong>服務回傳</strong><pre>${result}</pre></div>`}
  </div>`;
}
const openCheck=(s,t)=>sheet(()=>html`<${Test} s=${s} t=${t}/>`,{title:t.title,sub:t.name,size:'m'});
