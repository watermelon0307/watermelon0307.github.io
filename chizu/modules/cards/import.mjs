import { html,useState,useEffect,useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { isOn,titleOf } from '../../core/registry.mjs';
import { Field,Area,Input,Btn,Select,Check,Seg,sheet,toast,pickFiles,Search,Icon } from '../../core/ui.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { Form,Actions,error } from '../living/common.mjs';
import { visible } from '../living/util.mjs';
import { getNote,getDeck,saveDeck,stamp,check,addCards } from './data.mjs';
import { deckFields,fold } from './model.mjs';
import { fromText,choices,parseCards } from './exchange.mjs';
import { CardFields } from './edit.mjs';

const noteBody=n=>n?.blocks?.length?blocksToText(n.blocks):n?.markdown||n?.excerpt||'';
const styles=[{v:'mix',label:'混合'},{v:'cloze',label:'填空'},{v:'short',label:'問答'}];
function Notes({choose}){
  const [query,find]=useState(''),[limit,more]=useState(20);
  const notes=store.all('note',{archived:false}).filter(n=>visible(n)&&fold(titleOf(n)).includes(fold(query)))
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  return html`<div class="lv-stack">
    <${Search} placeholder="搜尋筆記標題" value=${query} onInput=${find}/>
    <div class="lv-list fc-notes">${notes.slice(0,limit).map(n=>html`<button key=${n.id} type="button" class="lv-line" onClick=${()=>choose(n)}>
      <${Icon} n="note"/><span translate="no">${titleOf(n)}</span></button>`)}
      ${!notes.length&&html`<small>沒有可用的筆記</small>`}
    </div>
    ${limit<notes.length&&html`<${Btn} onClick=${()=>more(n=>n+20)}>顯示更多</${Btn}>`}
  </div>`;
}
function Preview({rows,change}){
  const [editing,edit]=useState(-1),[limit,more]=useState(30);
  const patch=(index,p)=>change(a=>a.map((x,i)=>i===index?{...x,...p}:x));
  const n=rows.filter(x=>x.duplicate).length;
  return html`<div class="lv-stack">
    <div class="lv-row"><b>${rows.filter(x=>x.pick).length} / ${rows.length}</b><span class="sp"/>
      <${Btn} size="s" onClick=${()=>change(a=>a.map(c=>({...c,pick:!c.duplicate})))}>選取不重複</${Btn}>
      <${Btn} size="s" onClick=${()=>change(a=>a.map(c=>({...c,pick:false})))}>全不選</${Btn}></div>
    ${n>0&&html`<small>重複 ${n} 張，預設略過。</small>`}
    <div class="lv-list">
      ${rows.slice(0,limit).map((row,i)=>html`<div class="fc-pick" key=${i}>
        <${Check} label=${'選取第 '+(i+1)+' 張'} on=${row.pick} onChange=${pick=>patch(i,{pick})}/>
        <button type="button" class="fc-snippet" aria-expanded=${editing===i} onClick=${()=>edit(editing===i?-1:i)}>
          <strong translate="no" dir="auto">${row.front}</strong><small translate="no" dir="auto">${row.back}</small>
          ${row.hint&&html`<small translate="no" dir="auto">${row.hint}</small>`}
          ${row.duplicate&&html`<small>有重複</small>`}
        </button>
        <${Btn} size="s" kind="plain" onClick=${()=>edit(editing===i?-1:i)}>${editing===i?'收起':'編輯'}</${Btn}>
        ${editing===i&&html`<section class="lv-stack"><${CardFields} v=${row} patch=${p=>patch(i,{...p,pick:true,duplicate:false})}/></section>`}
      </div>`)}
    </div>
    ${limit<rows.length&&html`<${Btn} onClick=${()=>more(n=>n+30)}>顯示更多</${Btn}>`}
  </div>`;
}
function ImportForm({close,deck,source,terms,owner,open,start}){
  const decks=store.all('deck',{archived:false}).filter(d=>visible(d));
  const [id,setId]=useState(deck?.id||decks[0]?.id||''),[title,setTitle]=useState('');
  const [mode,tab]=useState(source?'note':start||'pairs'),[style,kind]=useState('mix');
  const [note,pick]=useState(source),[text,set]=useState(()=>source?noteBody(source):terms||'');
  const [rows,show]=useState(null),[reading,busy]=useState(false),[format,fmt]=useState('');
  const [reviewed,against]=useState(null),live=useRef(true);
  useEffect(()=>()=>{live.current=false;},[]);
  const selected=rows?.filter(x=>x.pick)||[];
  const ready=!reading&&(id?!!getDeck(id):!!title.trim())&&(rows?selected.length>0:!!text.trim());
  function choose(n){pick(n);set(noteBody(n));fmt('');}
  async function file(){
    try{
      const [f]=await pickFiles({accept:mode==='text'?'.md,.txt':'.csv,.tsv,.txt,.json'});
      if(!f||!live.current)return;
      if(f.size>1000000)throw Error('每次匯入請控制在 1 MB 以內。');
      busy(true);
      const [{decodeText},buffer]=await Promise.all([import('../../calc/csv.mjs'),f.arrayBuffer()]);
      check(owner);if(!live.current)return;
      fmt(f.name.split('.').pop().toLowerCase());set(decodeText(new Uint8Array(buffer)).text);
    }catch(e){if(live.current)error(e);}finally{if(live.current)busy(false);}
  }
  async function submit(){
    check(owner);
    if(note&&getNote(note.id)?.version!==note.version)throw Error('來源筆記有變動，請重新選取。');
    if(!ready)return;
    if(!rows){
      if(!id)deckFields({title});
      busy(true);
      try{
        const result=mode==='pairs'?parseCards(text,format):await fromText(text,style);
        if(!live.current)return;
        check(owner);
        const saved=id?store.all('card').filter(c=>c.deckId===id&&visible(c)):[];
        against(getDeck(id));show(choices(result,saved));
      }finally{if(live.current)busy(false);}
      return;
    }
    const d=store.tx('批量製卡',()=>{
      if(id&&!reviewed)throw Error('請重新選取卡組。');
      const group=id?reviewed:saveDeck({title});
      addCards(group,selected,{note});return group;
    });
    close(d.id);toast('已加入 '+selected.length+' 張卡片',{undo:true});open?.(d);
  }
  if(note&&getNote(note.id)?.version!==note.version||deck&&!getDeck(deck.id)){
    return html`<div class="lv-form"><p role="alert" class="lv-warn">來源筆記或卡組無法使用，請重新選取。</p>
      <${Btn} onClick=${()=>close()}>關閉</${Btn}></div>`;
  }
  const modes=[{v:'pairs',label:'雙欄清單'},{v:'text',label:'文字出題'},...(isOn('notes')?[{v:'note',label:'從筆記'}]:[])];
  return html`<${Form} commit=${submit}>
    ${rows?html`<div class="lv-row"><b translate="no">${id?reviewed?.title:title}</b><span class="sp"/>
      <${Btn} onClick=${()=>show(null)} size="s" icon="arrow-left">重新選取</${Btn}></div>
      <small>點選題目可以修改。確認後才會加入卡組。</small>
      <${Preview} rows=${rows} change=${show}/>`:html`
      ${!deck&&decks.length>0&&html`<${Field} label="加入卡組" row>
        <${Select} label="加入卡組" disabled=${reading} value=${id} onChange=${setId}
          options=${[...decks.map(d=>({v:d.id,label:d.title})),{v:'',label:'建立卡組'}]}/></${Field}>`}
      ${deck&&html`<b translate="no">${deck.title}</b>`}
      ${!id&&html`<${Field} label="卡組名稱"><${Input} value=${title} onInput=${setTitle} maxlength="80" placeholder="例如，日語聽力"/></${Field}>`}
      ${!source&&!terms&&html`<${Seg} label="製卡方式" options=${modes} value=${mode} block onChange=${v=>{if(!reading&&v!==mode){tab(v);choose(null);}}}/>`}
      ${mode==='note'&&!note?html`<${Notes} choose=${choose}/>`:html`
        ${note&&html`<div class="lv-row"><${Icon} n="note"/><b translate="no">${titleOf(note)}</b>
          ${!source&&html`<${Btn} size="s" onClick=${()=>choose(null)}>換一篇</${Btn}>`}</div>
          <small>題目會另存為卡片，原筆記修改或加鎖後卡片仍會保留。</small>`}
        ${mode==='pairs'?html`<small>每行一張。依序填正面、背面和選填的提示，以 Tab 或逗號分隔。也能貼上雙語術語。</small>`:html`
          <${Field} label="題型" row><${Seg} label="題型" options=${styles} value=${style} onChange=${kind}/></${Field}>
          <small>在這台裝置從選取的段落找重點，最多產生 24 張草稿。請核對題目與答案。</small>`}
        <${Area} aria-label=${mode==='pairs'?'卡片內容':'教材段落'} rows=${7} disabled=${reading} value=${text} onInput=${s=>{set(s);fmt('');}}
          placeholder=${mode==='pairs'?'木漏れ日,從樹葉間灑下的陽光,こもれび':'貼入課堂筆記，或選一篇教材'}/>
        ${!note&&!terms&&html`<${Btn} icon="upload" disabled=${reading} onClick=${file}>${mode==='pairs'?'選取 CSV、TSV 或 JSON':'選取 TXT 或 Markdown'}</${Btn}>`}
      `}
    `}
    <${Actions} valid=${ready} ok=${rows?'確認加入':reading?'處理中':'預覽卡片'}/>
  </${Form}>`;
}
export function importCards(opts={}){
  const owner=opts.owner??stamp();
  check(owner);
  if(opts.source&&getNote(opts.source.id)?.version!==opts.source.version)throw Error('來源筆記有變動，請重新選取。');
  return sheet(({close})=>html`<${ImportForm} close=${close} ...${opts} owner=${owner}/>`,
    {title:opts.source?'從筆記製卡':opts.terms?'術語製卡':'批量製卡',icon:'cards',size:'m'}).done;
}
