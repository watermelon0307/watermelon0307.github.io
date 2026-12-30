import { loadDraft as loadCalendarDraft } from '../calendar/draft-loader.mjs';
import { me } from '../../core/account.mjs';
import { isOn } from '../../core/registry.mjs';
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Chip, Input, Area, Field, Select, Check, toast, confirm, download, pickFiles, copyText } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { readFile, localReport } from '../chat/files.mjs';
import { webPage, frames, consent } from '../chat/media.mjs';
import { scanImage } from '../../ai/scan.mjs';
import { complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { localOnly,pickProvider } from '../../ai/providers.mjs';
import { mdToBlocks } from '../../fmt/md.mjs';
import { extractTasks } from '../../text/tasks.mjs';
import { keywords } from '../../text/keywords.mjs';

const modes=['重點摘要','版本比較','會議紀錄','課堂筆記','研究報告','雙語翻譯','簡報大綱','程式解釋','根據來源回答'];
const fail=e=>toast(e.message,{tone:'bad'});
const asBlocks = text => mdToBlocks(text,{takeTitle:false}).blocks;
export default function Media({query={}}) {
  const pane=usePane(), [rows,put]=useState([]), [index,choose]=useState(0), [mode,pick]=useState(modes[0]);
  const [draft,set]=useState(''),[result,write]=useState(''),[question,ask]=useState(''),[busy,wait]=useState(false);
  const [selected,check]=useState([]),[tasks,found]=useState([]),[tags,label]=useState([]),[title,name]=useState('');
  const ctl=useRef(),deck=useRef(),snapshot=useRef();
  const owner=me.value.id,alive=useRef(true);
  useLayoutEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  snapshot.current={owner,mode,question,rows,draft};
  const localQuestion=mode==='根據來源回答';
  useEffect(()=>()=>ctl.current?.abort(),[]);
  useEffect(()=>{
    if(!query.deck)return;
    let active=true;
    Promise.all([import('./outline-draft.mjs'),import('./slides.mjs')]).then(([{takeDeck},{editSlides}])=>{
      if(!active)return;
      const saved=takeDeck(query.deck);
      if(!saved)return toast('簡報草稿已開啟或逾時，請重新製作。');
      const local={current:saved};
      editSlides({text:saved.source,title:saved.name,draft:local,apply:(heading,md)=>{
        deck.current=local.current;name(heading);write(md);
      }});
    }).catch(fail);
    return ()=>{active=false;};
  },[query.deck]);
  const files=draft.trim()?[...rows,{text:draft,name:'補充文字'}]:rows;
  function append(list) {
    const valid=list.filter(Boolean);
    if (!valid.length) return;
    if (!title) name(valid[0].name);
    choose(rows.length);put(prev=>[...prev,...valid]);
  }
  async function cloud(){
    if(busy||localOnly())return;
    const {cloudFile}=await import('../../connect/cloud-file.mjs');
    const picked=await cloudFile();
    if(picked&&!localOnly())await load([picked]);
  }
  async function load(input) {
    const picked=Array.isArray(input)?input:await pickFiles({multiple:true});
    wait(true);
    const list=[];
    const active=()=>alive.current&&me.value.id===owner&&isOn('media');
    for (const f of picked) {
      if(!active())break;
      try {
        if (f.type.startsWith('image/')) {
          const text=await scanImage('逐行轉錄印刷與手寫文字，保留順序。不清楚的地方標明無法辨識。',{file:f,json:false});
          if (text) list.push({name:f.name,text});
        } else if (f.type.startsWith('video/')) {
          const {images,note}=await frames(f,6), p=pickProvider('vision');
          if (!p || p.vision===false) throw new Error('請設定可看圖的模型，或另附字幕。');
          if (!await confirm({title:'辨識影片畫面？',text:f.name+' · 6 → '+p.name,ok:'傳送'})) continue;
          const text=await complete({use:'vision',provider:p,area:'know',images,prompt:note.text+'。請逐張描述可見內容並整理時間軸，勿推測聲音與未見內容。'});
          list.push({name:f.name,text:note.text+'\n'+text});
        } else list.push(await readFile(f,consent,active));
      } catch(e){fail(e);}
    }
    if(active()){append(list);wait(false);}
  }
  async function generate(ai) {
    if (!files.length || busy) return;
    const request=snapshot.current;
    const current=()=>me.peek().id===owner&&isOn('media')&&Object.keys(request).every(k=>request[k]===snapshot.current[k]);
    const joined=files.map(f=>f.text).join('\n');
    if (joined.length>500000) return toast('文字超過 50 萬字，請先分段。');
    wait(true);
    try {
      let output;
      if (ai) {
        const p=pickProvider('write');
        if (!p) throw new Error('請先在模型中心設定文字模型。');
        const layout=mode==='簡報大綱'?'第一行用 # 寫總標題，每一頁用 ## 開頭標示標題，其後每個重點各寫一行。':'';
        const prompt=mode+'。'+layout+question+'\n僅根據以下資料，使用 [1]、[2] 等編號標明出處。不能確定的說明缺少哪些證據。\n'+files.map((f,i)=>wrapData('['+(i+1)+'] '+f.name,f.text)).join('\n');
        if (prompt.length>(p.context || (p.type==='warmth'?9000:60000))) throw new Error('附件超出模型可讀範圍，請減少附件或分段送出。');
        if (!await confirm({title:'允許送出這些來源？',text:files.map(f=>f.name).join('、')+' → '+p.name,ok:'傳送'})) return;
        ctl.current=new AbortController();
        const canSend=()=>current()&&pickProvider('write')?.id===p.id&&pickProvider('write')?.base===p.base;
        if(!canSend())throw Error('來源已變更，請重新查詢。');
        output=await complete({provider:p,prompt,area:'know',signal:ctl.current.signal,canSend});
      } else if(localQuestion){
        if(!isOn('brain'))throw Error('請先開啟知識問答。');
        ctl.current=new AbortController();
        const {fileAnswer}=await import('../brain/library.mjs');
        output=await fileAnswer(files,question,ctl.current.signal);
      } else output=localReport(files,mode);
      if(ctl.current?.signal.aborted)return;
      if(!current())throw Error('來源已變更，請重新查詢。');
      const todo=extractTasks(joined.slice(0,50000),{now:nowISO()}).slice(0,30);
      found(todo);check([]);label(keywords(joined.slice(0,50000),{top:5}).map(k=>k.word));
      write(!ai&&localQuestion?output:output+'\n\n'+files.map((f,i)=>'['+(i+1)+'] '+f.name).join('\n'));
    } catch(e){if(e.name!=='AbortError')fail(e);} finally {wait(false);ctl.current=null;}
  }
  async function save(){
    const {makeNote}=await import('../notes/data.mjs');
    const {taskData}=await loadCalendarDraft();
    const note=store.tx('儲存整理結果',()=>{
      const n=makeNote({title:title||mode,blocks:asBlocks(result),tags});
      for(const i of selected) store.create('task',{...taskData({title:tasks[i].title,due:tasks[i].due}),links:[{to:n.id,rel:'來源'}]});
      return n;
    });
    toast('已存成筆記',{undo:true,action:{label:'打開',run:()=>pane.go('#/notes/'+note.id)}});
    check([]);found(tasks.filter((_,i)=>!selected.includes(i)));
  }
  async function slides(){
    if(busy)return;
    try{
      const {editSlides}=await import('./slides.mjs');
      const text=result.trim()||files.map(f=>f.text.trim()).join('\n\n');
      editSlides({text,title,draft:deck,apply:(heading,md)=>{name(heading);write(md);}});
    }catch(e){fail(e);}
  }
  async function word(){
    const {blocksToDocx}=await import('../../fmt/docx.mjs');
    download(blocksToDocx({title,blocks:asBlocks(result)}),(title||mode)+'.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }
  const source=rows[index];
  async function translate(){
    const {openText}=await import('../translate/draft.mjs');
    openText(pane,source?.text||draft,source?.name||'');
  }
  return html`<${Page} title="文件與影音工作室" class="studio-page">
    <div class="studio-columns">
      <section class="cz-form">
        <div class="cz-chips">
          <${Btn} icon="upload" disabled=${busy} onClick=${load}>加入檔案</${Btn}>
          ${!localOnly()&&html`<${Btn} icon="folder" disabled=${busy} onClick=${cloud}>從雲端選取</${Btn}>`}
          ${isOn('voice')&&html`<${Btn} icon="mic" disabled=${busy} onClick=${()=>pane.go('#/voice')}>語音工作室</${Btn}>`}
          <${Btn} icon="link" disabled=${busy} onClick=${async()=>append([await webPage()])}>閱讀網頁</${Btn}>
        </div>
        <small>PDF、DOCX、XLSX、PPTX、CSV、文字、字幕、圖片、錄音與影片。連結讀不到時，可以直接貼上內容。</small>
        <div class="cz-chips">${rows.map((f,i)=>html`<${Chip} key=${i} on=${i===index} onClick=${()=>choose(i)} onRemove=${()=>{put(rows.filter((_,k)=>k!==i));choose(0);}}>${f.name}</${Chip}>`)}</div>
        ${source && html`<${Field} label="來源內容"><${Area} rows=${6} value=${source.text} onInput=${text=>put(rows.map((r,i)=>i===index?{...r,text,stats:''}:r))} /></${Field}>`}
        <${Field} label="補充文字"><${Area} rows=${4} value=${draft} onInput=${set} /></${Field}>
        ${!localQuestion&&html`<${Btn} disabled=${!files.length||busy} onClick=${()=>generate(false)}>本機摘要與比較</${Btn}>`}
        ${isOn('translate')&&html`<${Btn} icon="translate" disabled=${busy||!(source?.text||draft).trim()} onClick=${translate}>翻譯原文</${Btn}>`}
        <${Field} label="AI 整理"><${Select} value=${mode} options=${modes} onChange=${pick} label="AI 整理" /></${Field}>
        <${Input} value=${question} onInput=${ask} placeholder="問題、目標語言或格式" aria-label="補充要求"/>
        ${localQuestion&&isOn('brain')&&html`<${Btn} icon="file-search" disabled=${!files.length||busy||!question.trim()} onClick=${()=>generate(false)}>在文件中找原文</${Btn}>`}
        <${Btn} disabled=${!files.length} kind="primary"  busy=${busy} onClick=${()=>generate(true)}>交給芝芝整理</${Btn}>
        ${busy && ctl.current && html`<${Btn} onClick=${()=>ctl.current.abort()}>停止</${Btn}>`}
      </section>
      <section class="cz-form">
        <${Field} label="標題"><${Input} value=${title} onInput=${name}/></${Field}>
        <${Field} label="整理結果"><${Area} value=${result} rows=${10} max=${600} onInput=${write}/></${Field}>
        <div class="cz-chips">${tags.map(t=>html`<${Chip} onRemove=${()=>label(tags.filter(x=>x!==t))}>${t}</${Chip}>`)}</div>
        ${tasks.length>0 && html`<b>勾選要建立的待辦</b>`}
        ${tasks.map((t,i)=>html`<label><input type="checkbox" checked=${selected.includes(i)} onChange=${e=>check(e.target.checked?[...selected,i]:selected.filter(x=>x!==i))}/> ${t.title}</label>`)}
        <div class="cz-chips">
          <${Btn} icon="note-pencil" disabled=${!result.trim()} onClick=${save}>存成筆記</${Btn}>
          <${Btn} icon="presentation-chart" disabled=${busy} onClick=${slides}>製作簡報</${Btn}>
          <${Btn} disabled=${!result} onClick=${word}>Word</${Btn}>
          <${Btn} disabled=${!result} onClick=${()=>download(result,(title||mode)+'.md','text/markdown')}>Markdown</${Btn}>
          <${IconBtn} n="copy" label="複製" disabled=${!result} onClick=${()=>copyText(result)}/>
        </div>
        <small>製作簡報會先用整理結果。若留白，則用來源內容與補充文字。以 ## 分段。</small>
      </section>
    </div>
  </${Page}>`;
}
