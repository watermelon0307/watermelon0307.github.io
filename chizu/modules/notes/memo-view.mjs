// 筆記左邊的「備忘錄」：餘溫備忘錄的清單。一般文字直接寫，複雜版面交給備忘錄編輯器
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, IconBtn, Icon, Btn, Input, Area, Check, Field, sheet, Search, Empty, List, toast, menu, usePress } from '../../core/ui.mjs';
import { fmtRelDay, ymd } from '../../core/time.mjs';
import { host, memos, readMemos, addMemo, binMemo, openMemo, copyMemo, memoDraft, updateMemo } from './memo.mjs';

const safe = (fn) => { try { return fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
const bin = (n) => safe(() => { binMemo(n.id); toast(`「${n.title}」移到備忘錄的垃圾桶`, { action: { label: '復原', run: () => safe(() => binMemo(n.id, false)) } }); });

function EditMemo({draft,close}){
  const [v,change]=useState(draft);
  const update=(i,part)=>change({...v,blocks:v.blocks.map((b,k)=>i===k?{...b,...part}:b)});
  if(!memos.value.list.some(n=>n.id===v.id))return html`<p>這則備忘已移動或上鎖。</p>`;
  const save=()=>safe(()=>{updateMemo(v);close();toast('備忘錄已更新');});
  return html`<div class="nt-draft">
    <${Field} label="標題"><${Input} aria-label="標題" value=${v.title} onInput=${title=>change({...v,title})}/></${Field}>
    ${v.blocks.map((b,i)=>html`<div key=${b.id}>
      ${b.t==='todo'&&html`<${Check} label=${`第 ${i+1} 項完成`} on=${b.d} onChange=${d=>update(i,{d})}/>`}
      <${Area} aria-label=${`第 ${i+1} 段內文`} placeholder="寫下內容…" rows=${v.blocks.length===1?6:2} value=${b.v} onInput=${text=>update(i,{v:text})}/>
    </div>`)}
    <footer><${Btn} kind="plain" icon="pin" onClick=${()=>change({...v,pin:!v.pin})}>${v.pin?'取消置頂':'置頂'}</${Btn}>
      <${Btn} kind="primary" onClick=${save}>儲存備忘</${Btn}></footer>
  </div>`;
}
const edit=id=>safe(()=>{
  const draft=memoDraft(id);
  if(!draft)return openMemo(id);
  return sheet(({close})=>html`<${EditMemo} draft=${draft} close=${close}/>`,{title:'編輯備忘',icon:'notepad',size:'s'});
});
function Memo({ n, open }) {
  const copy = () => safe(() => { const r = copyMemo(n.id); toast(r.left ? `存成筆記了，${r.left} 個附件留在備忘錄` : '存成筆記了', { action: { label: '打開', run: () => open(r.o) } }); });
  const press = usePress((e) => menu(e, [{ label: '完整編輯器', icon: 'square-pen', run: () => openMemo(n.id) }, { label: '存成筆記', icon: 'note', run: copy }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => bin(n) }], { title: n.title }), () => edit(n.id));
  return html`<div class="nt-row" role="button" tabindex="0" ...${press} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); edit(n.id); } }}>
    <div class="nt-tx"><b>${n.pin && html`<${Icon} n="pin" />`}<span>${n.title}</span></b><p>${n.at > 0 && html`<time>${fmtRelDay(ymd(new Date(n.at)))}</time>`}${n.todo > 0 && html`<i>${n.done}/${n.todo}</i>`}${n.text}</p></div></div>`;
}

export function QuickMemo(){
  const {id}=usePane(), draft=host()?.WOS.chizu.memoDraft;
  const [t,setT]=useState(()=>draft?.read(id)||'');
  const text=useRef(t), composing=useRef(false);
  const change=value=>{
    text.current=value;
    setT(value);
    draft?.edit(id,value);
  };
  const add=e=>{
    e.preventDefault();
    // 兩次提交可能早於下一次渲染。只在實際寫入成功後清掉這次的輸入。
    const value=text.current;
    if(!composing.current && value.trim() && safe(()=>addMemo(value))) change('');
  };
  return html`<form class="nt-memo" onSubmit=${add}>
    <${Input} value=${t} onInput=${change}
      onCompositionStart=${()=>{composing.current=true;}} onCompositionEnd=${()=>{composing.current=false;}}
      placeholder="記一則備忘…" aria-label="記一則備忘" enterkeyhint="done" maxlength="2000"/>
    <${Btn} type="submit" disabled=${!t.trim()}>記下</${Btn}>
  </form>`;
}

export function MemoPage({ open, tabs, end }) {
  const { list, lock, bad } = memos.value, [q, setQ] = useState(''), hit = q.trim() ? list.filter((n) => n.all.includes(q.trim().toLowerCase())) : list;
  useEffect(readMemos, []);
  return html`<${Page} class="nt" title="備忘錄" tabs=${tabs} end=${end} actions=${html`<${IconBtn} n="square-pen" label="打開備忘錄" onClick=${() => openMemo()} />`}>
    <div class="nt-list">
      ${bad ? html`<${Empty} small icon="notepad" title="備忘錄要先整理一次" text="打開備忘錄後，再回來就看得到。" action=${html`<${Btn} onClick=${() => openMemo()}>打開備忘錄</${Btn}>`} />` : html`
      <${QuickMemo}/>
      ${(list.length>5||q) && html`<${Search} class="nt-find" value=${q} onInput=${setQ} placeholder="在備忘錄裡找" />`}
      ${hit.length ? html`<${List}>${hit.map((n) => html`<${Memo} key=${n.id} n=${n} open=${open} />`)}</${List}>` : q ? html`<${Empty} small icon="magnifying-glass" title="沒有符合的備忘" />` : html`<${Empty} small icon="notepad" scene="blank" title="還沒有備忘" text="想到什麼，先記一句。" />`}
      ${lock > 0 && html`<button type="button" class="nt-lock" onClick=${() => openMemo()}><${Icon} n="lock" />${lock} 則上鎖，到備忘錄解鎖</button>`}`}
    </div></${Page}>`;
}
