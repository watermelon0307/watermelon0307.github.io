// 記憶交換都先勾選、再逐條預覽。餘溫備忘錄只經由目前身分的父頁存取，沒有背景寫入。
import {html,useState,useLayoutEffect} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {areaOf,readState} from '../../core/privacy.mjs';
import {Btn,Icon,Search,sheet,toast,download,useMore} from '../../core/ui.mjs';
import {host,memos,memoDraft,watchMemos,addMemo} from '../notes/memo.mjs';
import * as M from '../../ai/memory.mjs';

function hostOK(){
  const frame=host(),own=globalThis.YWIdn,other=frame?.YWIdn;
  return !!frame&&!!own&&!!other&&own.account===other.account&&own.scope===other.scope&&
    !!own.isCurrent?.()&&!!other.isCurrent?.();
}
const modes={
  json:['匯出 JSON','下載 JSON'],md:['匯出 Markdown','下載 Markdown'],
  import:['匯入記憶','匯入所選'],memo:['複製到餘溫備忘錄','建立備忘錄'],
  vector:['語意搜尋','傳送並搜尋']
};
const allowExport=m=>!m.private&&!m.noShare;
const permitted={json:allowExport,md:allowExport,import:()=>true,memo:M.shareable,vector:M.searchable};
const enabled=()=>readState(areaOf('mind'))!=='off';
const error=()=>{throw new Error(M.changed);};
const ready=(owner,mode,options)=>{
  if(owner!==me.value.id||globalThis.YWIdn?.isCurrent?.()===false)error();
  if((mode==='memo'||options.draft)&&!hostOK())error();
  if(mode==='vector'&&(!enabled()||!options.valid()))error();
};
const received=rows=>{
  const n=M.importMemories(rows);
  toast(n?'已匯入 '+n+' 條記憶':'沒有新的記憶');
};
function explain(mode,options){
  switch(mode){
    case 'vector':return html`<p>${options.destination}</p><p translate="no">${options.query}</p>
      <small>只傳送問題和勾選的文字，最多 80 條。</small>`;
    case 'memo':return html`<p>只複製所選文字到一則新備忘錄。餘溫可依備忘錄權限使用，日後修改或刪除記憶不會更新副本。</p>`;
    case 'import':return html`<p>重複的內容會略過。匯入後預設停用，請逐條確認。</p>`;
    default:return html`<p>檔案含原文、主題、分類、標籤、資料夾、到期日與使用設定。檔案沒有加密，請妥善保存。</p>`;
  }
}
function Chooser({rows,mode,owner,options,close}){
  const [selected,set]=useState(()=>new Set()),[word,search]=useState(''),[review,preview]=useState(false);
  const max=mode==='vector'?80:mode==='memo'?50:500;
  const choice=rows.filter(m=>selected.has(m));
  const list=review?choice:word.trim()?M.relevant(word,rows):rows;
  const [n,mark]=useMore(list.length,40);
  const check=items=>{
    ready(owner,mode,options);
    if(mode!=='import')M.verify(items,permitted[mode]);
    if(options.draft&&memoDraft(options.draft.id)?.original!==options.draft.original)error();
  };
  try {check(rows);} catch {
    return html`<div class="cz-form"><p role="alert">${M.changed}</p><${Btn} onClick=${()=>close()}>關閉</${Btn}></div>`;
  }
  const toggle=m=>set(old=>{
    const next=new Set(old);
    if(next.has(m))next.delete(m);else if(next.size<max)next.add(m);
    return next;
  });
  const send=()=>{
    if(!choice.length||choice.length>max)return;
    try{
      check(choice);
      if(!review){preview(true);return;}
      if(mode==='vector'){close();options.run(choice);return;}
      if(mode==='import')received(choice);
      else if(mode==='memo'){
        addMemo(choice.map(m=>m.text.replace(/\r?\n/g,' ')).join('\n'),'芝芝的起司罐');
        toast('已複製到餘溫備忘錄');
      }else{
        const md=mode==='md';
        download(M.encode(choice,md),'chizu-memory.'+mode,md?'text/markdown':'application/json');
      }
      close();options.after?.();
    }catch(e){toast(e.message,{tone:'bad'});}
  };
  const meta=mode!=='memo'&&mode!=='vector';
  return html`<div class="cz-form se-memory-pick">
    <div class="se-memory-explain">${explain(mode,options)}</div>
    ${!review&&html`<${Search} placeholder="搜尋要選取的記憶" value=${word} onInput=${search}/>`}
    <div class="se-memory-bar">
      <b aria-live="polite">已選 ${choice.length} / ${max}</b>
      ${!review&&html`<${Btn} size="s" kind="plain" disabled=${!choice.length} onClick=${()=>set(new Set())}>清除</${Btn}>
        <${Btn} size="s" kind="plain" disabled=${!list.length||new Set([...selected,...list]).size>max} onClick=${()=>set(new Set([...selected,...list]))}>全選結果</${Btn}>`}
    </div>
    <div key=${review?'review':'list'} class="se-memory-list">
      ${!list.length&&html`<p class="cz-dim">沒有符合的記憶</p>`}
      ${list.slice(0,review?list.length:n).map((m,i)=>{
        const Tag=review?'div':'button',on=selected.has(m);
        return html`<${Tag} key=${m.id||i} class="se-memory-item" ...${review?{}:{
          type:'button',role:'checkbox','aria-checked':String(on),disabled:!on&&selected.size===max,onClick:()=>toggle(m)}}>
          ${!review&&html`<${Icon} n=${on?'check-circle':'circle'}/>`}
          <span><span translate="no">${m.text}</span>
          ${meta&&html`<small>${[m.type,m.key,m.folder,m.tags?.map(t=>'#'+t).join(' '),m.until,m.private&&'私密記憶',m.off&&'已停用',
            m.noPrompt&&'不引用',m.noSearch&&'不供搜尋',m.noShare&&'禁止分享'].filter(Boolean).join(' · ')}</small>`}</span>
        </${Tag}>`;
      })}
      ${!review&&mark}
    </div>
    <div class="se-memory-bar">
      <${Btn} kind="plain" onClick=${()=>review?preview(false):close()}>${review?'返回修改':'取消'}</${Btn}>
      <${Btn} kind="primary" key=${review?'send':'review'} disabled=${!choice.length} onClick=${send}>${review?modes[mode][1]:'核對所選'}</${Btn}>
    </div>
  </div>`;
}
export function chooseMemories(mode,all,options={}){
  const owner=me.peek().id,rows=all.filter(permitted[mode]);
  if(!rows.length)return toast('沒有符合的記憶');
  return sheet(({close})=>html`<${Chooser} rows=${rows} owner=${owner} mode=${mode} options=${options} close=${close}/>`,
    {title:modes[mode][0],size:'m',icon:'brain',privateArea:'mind'});
}

function MemoPick({owner,close}){
  useLayoutEffect(watchMemos, []);
  const [q,search]=useState('');
  const list=memos.value.list.filter(o=>o.title.toLowerCase().includes(q.trim().toLowerCase()));
  const [n,mark]=useMore(list.length,30);
  if(!hostOK()||owner!==me.value.id)return null;
  const use=o=>{
    try{
      ready(owner,'memo',{});
      const draft=memoDraft(o.id);
      if(!draft)return toast('請選擇個人的純文字備忘錄。');
      const text=draft.blocks.map(b=>b.v.trim()).filter(Boolean);
      if(!text.length)text.push(draft.title);
      const rows=text.map(t=>M.prepare({text:t,folder:'餘溫備忘錄',off:true}));
      chooseMemories('import',rows,{draft,after:close});
    }catch(e){toast(e.message,{tone:'bad'});}
  };
  return html`<div class="cz-form se-memory-pick">
    <p>從自己的純文字備忘錄挑選段落，原本的備忘錄會保留。</p>
    <${Search} value=${q} onInput=${search} placeholder="搜尋備忘錄"/>
    <div class="se-memory-list">
      ${!list.length&&html`<p class="cz-dim">沒有符合的備忘錄</p>`}
      ${list.slice(0,n).map(o=>html`<button class="se-memory-item" type="button" key=${o.id} onClick=${()=>use(o)}>
        <${Icon} n="notepad"/><span translate="no">${o.title}</span>
      </button>`)}
      ${mark}
    </div>
  </div>`;
}
export function fromMemo(){
  if(!hostOK())return toast('請重新開啟餘溫。');
  const owner=me.peek().id;
  return sheet(({close})=>html`<${MemoPick} owner=${owner} close=${close}/>`,
    {title:'從餘溫備忘錄加入',icon:'notepad',privateArea:'mind'});
}
