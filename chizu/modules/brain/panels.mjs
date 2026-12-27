import {html,useEffect,useState,useRef} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {Btn,Field,Icon,Input,Search,Select,sheet,toast} from '../../core/ui.mjs';
import {isOn} from '../../core/registry.mjs';
import {pickProvider} from '../../ai/providers.mjs';
import {modelCost} from '../ledger/model-cost.mjs';
import {fold} from '../../text/hans.mjs';
import {categories as types,icons,current,verify,forModel,changed,library} from './library.mjs';
import {answer,save} from './actions.mjs';

const toggle=(list,key)=>{const next=new Set(list);if(next.has(key))next.delete(key);else next.add(key);return next;};
const invalid=()=>html`<div class="kb-panel"><p role="alert">${changed}</p></div>`;
const message=e=>toast(e.message||changed,{tone:'warn'});
export function Name({doc}){
  return html`<span class="kb-source-name" translate="no"><strong dir="auto">${doc.title}</strong>
    ${doc.group&&html`<small dir="auto">${doc.group}</small>`}</span>`;
}
function Picker({selected,owner,close,onPick,files}){
  const [type,scope]=useState(''),[text,write]=useState(''),[limit,more]=useState(24);
  const [chosen,pick]=useState(()=>new Set(selected||[]));
  if(me.value.id!==owner||!isOn('brain'))return invalid();
  const docs=[...files.filter(d=>current(d)),...library()],available=docs.filter(d=>chosen.has(d.id));
  const q=fold(text.trim());
  const shown=docs.filter(d=>(!type||d.type===type)&&(!q||fold(d.title+' '+d.group).includes(q)));
  const apply=next=>{
    if(owner!==me.peek().id||next&&(!next.size||available.length!==next.size||!available.every(d=>current(d))))return;
    onPick(next);
    close();
  };
  return html`<div class="kb-panel">
    <div class="kb-controls">
      <${Search} placeholder="搜尋來源標題" value=${text} onInput=${s=>{write(s);more(24);}}/>
      <${Select} label="來源類型" value=${type} onChange=${v=>{scope(v);more(24);}}
        options=${[{v:'',label:'所有類型'},...Object.entries(types).map(([v,label])=>({v,label}))]}/>
    </div>
    <div class="kb-flex">
      <${Btn} size="s" kind="plain" disabled=${!shown.length} onClick=${()=>pick(new Set([...chosen,...shown.map(d=>d.id)]))}>選取符合項目</${Btn}>
      <span class="sp"/><${Btn} size="s" kind="plain" onClick=${()=>pick(new Set())} disabled=${!chosen.size}>清除選取</${Btn}>
    </div>
    <div class="kb-list kb-scroll">
      ${shown.slice(0,limit).map(doc=>html`<button key=${doc.id} type="button" role="checkbox" aria-checked=${chosen.has(doc.id)}
        class="kb-option" onClick=${()=>pick(toggle(chosen,doc.id))}>
        <${Icon} n=${icons[doc.type]}/><span class="kb-kind">${types[doc.type]}</span><${Name} doc=${doc}/>
        <${Icon} n=${chosen.has(doc.id)?'check-circle':'circle'}/>
      </button>`)}
      ${shown.length===0&&html`<p class="cz-dim">沒有符合的來源</p>`}
      ${shown.length>limit&&html`<${Btn} block onClick=${()=>more(n=>n+24)}>顯示更多</${Btn}>`}
    </div>
    ${chosen.size!==available.length&&html`<small role="alert">${changed}</small>`}
    <footer class="kb-flex">
      <${Btn} onClick=${()=>apply(null)}>使用全部</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${!available.length||available.length!==chosen.size} onClick=${()=>apply(chosen)}>套用 ${available.length} 份</${Btn}>
    </footer>
  </div>`;
}
export const pickSources=(selected,onPick,files=[],owner=me.peek().id)=>sheet(({close})=>html`<${Picker} ...${{selected,onPick,files,owner,close}}/>`,
  {title:'選擇來源',icon:'library',size:'m'});

function Snapshot({result,lines,close,go}){
  const [title,edit]=useState(()=>result.input.slice(0,120));
  if(!verify(result)||!isOn('notes'))return invalid();
  const make=event=>{
    event.preventDefault();
    try{
      const note=save(result,title,lines);
      close();
      toast('已建立附出處的筆記',{undo:true,action:{label:'查看',run:()=>go('#/notes/'+note.id)}});
    }catch(e){message(e);}
  };
  return html`<form class="kb-panel" onSubmit=${make}>
    <${Field} label="筆記標題"><${Input} value=${title} onInput=${edit} maxlength="120"/></${Field}>
    <small>${lines.length?'問題、AI 整理和引文將另存為一般筆記。':'問題和引文將另存為一般筆記。'} 修改或刪除來源後，副本仍會保留。</small>
    <div class="kb-scroll kb-list">
      ${lines.map(x=>html`<p class="kb-answer-line" dir="auto" translate="no">${x.source} · ${x.answer}</p>`)}
      ${result.rows.map((row,i)=>html`<div class="kb-copy" translate="no"><b>${i+1} · ${row.doc.title}</b><p dir="auto">${row.quote}</p></div>`)}
    </div>
    <footer class="kb-flex"><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} type="submit" kind="primary" disabled=${!title.trim()}>建立筆記</${Btn}></footer>
  </form>`;
}
export const keep=(result,lines,go)=>sheet(({close})=>html`<${Snapshot} ...${{result,lines,close,go}}/>`,
  {title:'儲存附出處的筆記',icon:'notebook-pen',size:'m'});

function Request({result,done,close}){
  const {rows}=result;
  const [chosen,pick]=useState(()=>new Set(rows.map((r,i)=>current(r.doc,forModel)?i:-1).filter(i=>i>=0)));
  const [busy,wait]=useState(false),[error,report]=useState(''),controller=useRef();
  const p=pickProvider('write'),indexes=rows.map((_,i)=>i).filter(i=>chosen.has(i));
  const selected={...result,rows:indexes.map(i=>rows[i])};
  const valid=!!p&&verify(result)&&verify(selected,forModel);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>{if(!valid)controller.current?.abort();},[valid]);
  if(!valid)return invalid();
  const cancel=()=>{controller.current?.abort();close();};
  const send=async()=>{
    if(!chosen.size||controller.current)return;
    const c=controller.current=new AbortController();
    wait(true);report('');
    try{
      const lines=await answer(selected,p,c.signal);
      if(c.signal.aborted||!verify(result)||!verify(selected,forModel))return;
      if(!lines.length){report('模型沒有傳回能核對的引文，請改看原文或換個問法。');return;}
      done(lines.map(x=>({...x,source:indexes[x.source-1]+1})));
      close();
    }catch(e){
      if(!c.signal.aborted)report(e.message||'模型沒有回應，請直接查看原文。');
    }finally{
      if(!c.signal.aborted)wait(false);
      controller.current=null;
    }
  };
  return html`<div class="kb-panel">
    <p><b translate="no">${p.name||p.model}</b> · 只送出問題及勾選的標題與摘錄。</p>
    <small>${modelCost(p)}</small>
    <strong translate="no" dir="auto">${result.input}</strong>
    <div class="kb-list kb-scroll">
      ${rows.map(({doc,quote},i)=>!current(doc,forModel)?html`<small>第 ${i+1} 段未授權給 AI</small>`:
        html`<button class="kb-option kb-sample" type="button" role="checkbox" aria-checked=${chosen.has(i)}
          disabled=${busy} onClick=${()=>pick(toggle(chosen,i))}>
          <${Icon} n=${chosen.has(i)?'check-circle':'circle'}/>
          <span translate="no"><b>${i+1} · ${doc.title.slice(0,160)}</b><span dir="auto">${quote}</span></span>
        </button>`)}
    </div>
    ${error&&html`<p role="alert">${error}</p>`}
    <footer class="kb-flex"><${Btn} onClick=${cancel}>${busy?'停止':'取消'}</${Btn}><span class="sp"/>
      <${Btn} kind="primary" icon="sparkles" busy=${busy} onClick=${send} disabled=${!chosen.size}>送出 ${chosen.size} 段</${Btn}></footer>
  </div>`;
}
export const compose=(result,done)=>sheet(({close})=>html`<${Request} ...${{result,done,close}}/>`,
  {title:'確認給 AI 的內容',icon:'sparkles',size:'m'});
