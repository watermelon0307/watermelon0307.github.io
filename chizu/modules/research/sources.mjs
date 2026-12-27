import { html,useState,useRef,useEffect } from '../../core/lib.mjs';
import { Btn,Field,Input,Area,Select,Check,Search,pickFiles,sheet,toast,confirm } from '../../core/ui.mjs';
import { localOnly } from '../../ai/providers.mjs';
import { articleAt } from '../living/web.mjs';
import { Form,Actions,choices,error } from '../living/common.mjs';
import { current,addSources,revise,putQuote,change } from './data.mjs';
import { excerpts,positions } from './model.mjs';
import { discover,engines } from './catalog.mjs';

const field=(row,set,k,label,max=160)=>html`<${Field} label=${label}><${Input} maxlength=${max}
  value=${row[k]||''} onInput=${value=>set({...row,[k]:value})}/></${Field}>`;
const promptReport=d=>d.report?.length?'修改研究資料會一併清除原本的報告草稿。':'';
export const sourceForm=(d,old,seed)=>sheet(({close})=>html`<${Source} d=${d} old=${old} seed=${seed} close=${close}/>`,
  {title:old?'編輯來源':'加入來源',icon:'book-open',size:'m'}).done;
function Source({d,old,seed,close}){
  const [row,set]=useState(()=>old||seed||{title:'',text:'',url:''}),[busy,wait]=useState(false),[warning,warn]=useState('');
  const abort=useRef();
  useEffect(()=>()=>abort.current?.abort(),[]);
  async function read(){
    if(!row.url||localOnly()||busy)return;
    if(row.text&&!await confirm({title:'用網頁內文更新草稿？',text:'會取代目前的文字和來源資料，儲存後生效。',ok:'更新'}))return;
    const ac=new AbortController();abort.current=ac;
    wait(true);warn('');
    try{
      const result=await articleAt(row.url,ac.signal);
      if(ac.signal.aborted||localOnly())return;
      set({...result,format:'網頁',text:result.text.slice(0,80000)});
      if(result.text.length>80000)warn('此處只載入前 80,000 字，請核對後再儲存。');
    }catch(e){
      if(!ac.signal.aborted)warn('無法直接讀取。請改為上傳網頁或字幕檔，或在下方貼上摘錄。');
    }finally{wait(false);}
  }
  function save(){
    if(busy)return;
    if(old)revise(d,old,row);else addSources(d,[row]);
    close();toast('已保存來源',{undo:true});
  }
  return html`<${Form} commit=${save}>
    ${field(row,set,'url','來源網址',2048)}
    ${row.url&&!localOnly()&&html`<div class="lv-row">
      ${busy?html`<${Btn} onClick=${()=>abort.current?.abort()}>停止讀取</${Btn}>`:html`<${Btn} icon="link" onClick=${read}>讀取此網頁</${Btn}>`}
      <small>僅在點擊後連線，不帶登入資訊。</small></div>`}
    ${warning&&html`<p role="status" class="lv-warn">${warning}</p>`}
    ${field(row,set,'title','來源標題',300)}
    <div class="lv-fields">${field(row,set,'author','作者')}${field(row,set,'publisher','出版者或網站')}</div>
    ${field(row,set,'published','出版日期或年份',64)}
    <${Field} label="內文或摘錄" hint="沒有內文只能作為書目。"><${Area} rows=${8} maxlength="80000" value=${row.text||''}
      onInput=${text=>set({...row,text,...(row.format&&{format:'手動摘錄'})})}/></${Field}>
    <small>${promptReport(d)}</small>
    <${Actions} close=${close} valid=${!!row.title.trim()&&!busy} ok="儲存來源"/>
  </${Form}>`;
}
export const quoteForm=(d,s,old)=>sheet(({close})=>html`<${Quote} d=${d} s=${s} old=${old} close=${close}/>`,
  {title:old?'編輯引文':'核對原文',sub:s.title,size:'m'}).done;
function Quote({d,s,old,close}){
  const [term,search]=useState(''),[row,set]=useState(old||{topic:'',stance:positions[0],note:'',quote:''});
  const lines=excerpts(s.text,term,280,12),topics=[...new Set(d.evidence.map(e=>e.topic))];
  function save(){putQuote(d,s.id,row,old);close();toast('已記下引文',{undo:true});}
  return html`<${Form} commit=${save}>
    <${Search} value=${term} onInput=${search} placeholder="在原文中找關鍵字"/>
    <div class="rs-excerpts">
      ${lines.length?lines.map((v,i)=>html`<button type="button" key=${i} onClick=${()=>set({...row,quote:v})}>${v}</button>`):html`<p>原文找不到這段話。</p>`}
    </div>
    <${Field} label="引文" hint="選取上方片段，或從原文貼上逐字內容。">
      <${Area} maxlength="800" rows=${3} value=${row.quote} onInput=${quote=>set({...row,quote})}/>
    </${Field}>
    ${field(row,set,'topic','比較項目',64)}
    ${topics.length>0&&html`<div class="lv-row">${topics.slice(0,10).map(t=>html`<${Btn} key=${t} size="s" onClick=${()=>set({...row,topic:t})}>${t}</${Btn}>`)}</div>`}
    <${Field} row label="觀點"><${Select} label="觀點" value=${row.stance} options=${choices(positions)} onChange=${stance=>set({...row,stance})}/></${Field}>
    ${field(row,set,'note','我的解讀',500)}
    <small>${promptReport(d)}</small>
    <${Actions} close=${close} ok="儲存引文" valid=${!!row.quote.trim()&&!!row.topic.trim()}/>
  </${Form}>`;
}
export async function attach(d){
  const files=await pickFiles({multiple:true,accept:'.pdf,.docx,.xlsx,.csv,.txt,.md,.tsv,.srt,.vtt,.html,.json'});
  if(!files.length)return;
  if(files.length>12)return error(Error('一次最多選 12 份文件。'));
  const {readFile}=await import('../chat/files.mjs'),items=[],failed=[];
  for(const file of files){
    try{
      const result=await readFile(file);
      if(!result)throw Error();
      items.push({title:result.name,text:result.text,format:'本機文件'});
    }catch{failed.push(file.name);}
  }
  if(failed.length)toast('無法讀取 '+failed.join('、'),{tone:'warn'});
  if(items.length===1)return sourceForm(d,null,items[0]);
  if(items.length)pickSources(d,items);
}
export const pickSources=(d,rows)=>sheet(({close})=>html`<${Picker} d=${d} seed=${rows} close=${close}/>`,
  {title:rows?'核對檔案':'多來源搜尋',size:'m',icon:'search'}).done;
function Picker({d,seed,close}){
  const [query,search]=useState(''),[which,enable]=useState(['wiki','crossref']),[rows,set]=useState(seed||[]),[picked,select]=useState([]);
  const [warning,warn]=useState(''),[busy,wait]=useState(false),abort=useRef();
  useEffect(()=>()=>abort.current?.abort(),[]);
  const local=localOnly();
  async function go(){
    if(!query.trim()||localOnly()||busy||!which.length)return;
    const ac=new AbortController();abort.current=ac;
    warn('');wait(true);select([]);set([]);
    try{
      current(d.id,d.version);
      const {rows,failed}=await discover(which,query,ac.signal);
      if(ac.signal.aborted||localOnly())return;
      set(rows);
      if(failed.length)warn(failed.join('、')+' 暫時無法讀取。可改用貼上文字或檔案。');
      else if(!rows.length)warn('沒有找到符合的結果，請試試別的關鍵字。');
    }catch(e){warn(e.message);}
    finally{wait(false);}
  }
  function save(){
    try{
      const n=addSources(d,picked.map(i=>rows[i]));close();toast('已加入 '+n+' 份來源',{undo:true});
    }catch(e){warn(e.message);}
  }
  return html`<div class="lv-form">
    ${!seed&&(local?html`<p>純本機模式下請直接貼上來源或上傳文件。</p>`:html`
      <${Field} label="搜尋詞"><${Input} auto value=${query} onInput=${search} maxlength="180" placeholder="請填寫公開關鍵字"/></${Field}>
      <div class="rs-engines">${engines.map(x=>html`<label key=${x.id}><${Check} on=${which.includes(x.id)} label=${x.name}
        onChange=${v=>enable(v?[...which,x.id]:which.filter(k=>k!==x.id))}/>${x.name}</label>`)}</div>
      <small>只會把搜尋詞送往勾選的公開服務。研究題目、引文和文件不會送出。</small>
      ${busy?html`<${Btn} onClick=${()=>abort.current?.abort()}>停止搜尋</${Btn}>`:html`<${Btn} icon="search" disabled=${!query.trim()||!which.length} onClick=${go}>搜尋公開資料</${Btn}>`}
    `)}
    ${warning&&html`<p class="lv-warn" role="status">${warning}</p>`}
    ${rows.length>0&&html`<div class="lv-list rs-matches">
      ${rows.map((s,i)=>html`<div key=${i} class="lv-line">
        <${Check} label=${'選取 '+s.title} on=${picked.includes(i)} onChange=${v=>select(v?[...picked,i]:picked.filter(k=>k!==i))}/>
        <div><small>${[s.provider,s.format,s.published].filter(Boolean).join(' · ')}</small><h3>${s.title}</h3>
          <small>${s.author}</small><p>${s.text.slice(0,200)}</p></div>
      </div>`)}
    </div><small>${promptReport(d)}</small><footer class="lv-row"><span class="sp"/><${Btn} kind="primary" disabled=${!picked.length} onClick=${save}>加入 ${picked.length} 份來源</${Btn}></footer>`}
  </div>`;
}
export async function remove(d,s,x){
  if(!await confirm({title:x?'移除這段引文？':'移除這份來源和相關引文？',text:[s.title,promptReport(d)].join('\n'),danger:true,ok:'移除'}))return;
  try{
    const sources=x?d.sources:d.sources.filter(row=>row.id!==s.id);
    change(d,{sources,evidence:d.evidence.filter(row=>x?row.id!==x.id:row.sid!==s.id)},'移除研究資料');
    toast('已移除',{undo:true});
  }catch(e){error(e);}
}

export async function fromNote(d,anchor){
  const [{store},{pickObject},{visible},N]=await Promise.all([
    import('../../core/store.mjs'),import('../../core/ui.mjs'),import('../living/util.mjs'),import('../notes/data.mjs')
  ]);
  const hidden=store.all('note').filter(o=>!visible(o)).map(o=>o.id);
  const chosen=await pickObject(anchor,{kinds:['note'],not:hidden,title:'選一篇筆記'});
  if(!chosen)return;
  const note=store.get(chosen.id||chosen);
  if(note?.kind!=='note'||!visible(note))throw Error('無法讀取這篇筆記。');
  if(!await confirm({title:'複製這篇筆記的文字？',text:'研究室將保留副本，原筆記上鎖或移除後不會一併修改。儲存前可刪去不想複製的內容。',ok:'先預覽'}))return;
  const fresh=store.get(note.id);
  if(!visible(fresh)||fresh.version!==note.version)throw Error('筆記已有變更，請再選一次。');
  current(d.id,d.version);
  return sourceForm(d,null,{title:N.nameOf(note),format:'本機筆記',text:N.textOf(note)});
}
