import {loadDraft as loadCalendarDraft} from '../calendar/draft-loader.mjs';
import {me} from '../../core/account.mjs';
import {isOn} from '../../core/registry.mjs';
import {html,useState,useRef,useMemo,useEffect,useLayoutEffect} from '../../core/lib.mjs';
import {Page,Btn,IconBtn,Chip,Input,Area,Field,Select,Check,toast,confirm,download,pickFiles,copyText} from '../../core/ui.mjs';
import {usePane} from '../../core/router.mjs';
import {workspace,draftKey} from '../../core/workspace.mjs';
import {store} from '../../core/store.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {webPage} from '../chat/media.mjs';
import {modes,empty,revise,sources,append,remove,previous} from './model.mjs';
import {generate,readSources,fail} from './processing.mjs';

const {sessionFor,leave}=workspace('media',empty,revise);
export default function Media({query={}}){
  const pane=usePane(),id=draftKey(pane),owner=me.value.id;
  const room=useMemo(()=>sessionFor(id,owner),[id,owner]);
  return html`<${Workspace} key=${JSON.stringify([id,owner])} query=${query} pane=${pane} room=${room}/>`;
}

function Workspace({query,pane,room}){
  const data=room.data.value;
  const {rows,index,mode,draft,result,question,title,tasks,tags,selected,deck}=data;
  const {update}=room,read=()=>room.data.peek(),source=rows[index];
  const [busy,wait]=useState(false),alive=useRef(true),report=useRef(null);
  const files=useMemo(()=>sources(data),[rows,draft,data.includeDraft]);
  const all=rows.filter(f=>f.text.trim()).length+(draft.trim()?1:0);
  const localQuestion=mode==='根據來源回答';
  const permitted=()=>alive.current&&room.live()&&isOn('media');
  useLayoutEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;leave(room);};
  },[room]);
  async function run(fn){
    if(!permitted()||room.controller)return;
    const ctl=room.controller=new AbortController();
    const live=()=>permitted()&&room.controller===ctl&&!ctl.signal.aborted;
    wait(true);
    try{await fn(live,ctl.signal);}
    catch(e){if(live()&&e.name!=='AbortError')fail(e);}
    finally{
      if(room.controller===ctl)room.controller=null;
      if(alive.current)wait(false);
    }
  }
  function add(list){
    if(permitted()){
      const change=append(read(),list);
      if(change.rows)update(change);
    }
  }
  useEffect(()=>{
    const tool=query.scan?'scan':query.voice?'voice':query.deck?'deck':'';
    if(!tool)return;
    const token=query[tool];
    if(read().received[tool]===token)return;
    let active=true;
    const live=()=>active&&permitted();
    const seen=()=>update({received:{...read().received,[tool]:token}});
    async function receive(){
      if(tool==='deck'){
        const [{takeDeck},{editSlides}]=await Promise.all([import('./outline-draft.mjs'),import('./slides.mjs')]);
        if(!live())return;
        const saved=takeDeck(token);
        seen();
        if(!saved)return toast('簡報草稿已開啟或逾時，請重新製作。');
        const local={current:saved};
        editSlides({text:saved.source,title:saved.name,draft:local,apply:(title,result)=>{
          if(live())update({title,result,deck:local,previous:previous(read())});
        }});
        return;
      }
      const {takeText}=await import('./transfer.mjs');
      if(!live())return;
      const file=takeText(tool,token);
      seen();
      if(!file)return toast('這份文字已開啟或逾時，請回原工作室重新選取。');
      add([file]);
    }
    receive().catch(e=>{if(live())fail(e);});
    return ()=>{active=false;};
  },[query.scan,query.voice,query.deck]);

  function load(picked){
    if(!picked?.length||!permitted())return;
    return run(async(active,signal)=>{
      const list=await readSources(picked,active,signal);
      if(active())add(list);
    });
  }
  async function cloud(){
    if(busy||localOnly())return;
    try{
      const {cloudFile}=await import('../../connect/cloud-file.mjs');
      if(!permitted()||localOnly())return;
      const picked=await cloudFile();
      if(picked&&!localOnly())await load([picked]);
    }catch(e){if(permitted())fail(e);}
  }
  function web(){
    return run(async(live,signal)=>{
      const file=await webPage(live,signal);
      if(live())add([file]);
    });
  }
  function arrange(ai){
    if(!files.length)return;
    return run(async(live,signal)=>{
      // 編輯中的新文字和新選取不能被晚到的回答覆蓋，送出前也要再檢查。
      const active=()=>live()&&room.data.value===data;
      const output=await generate(files,data,ai,active,signal);
      if(!live()||!output)return;
      if(!active())throw Error('來源已變更，請重新查詢。');
      update({...output,previous:previous(data),deck:{current:null}});
      requestAnimationFrame(()=>{
        const el=report.current;
        if(el?.isConnected&&el.getBoundingClientRect().top>innerHeight*.72)el.scrollIntoView({block:'start'});
      });
    });
  }
  function save(){
    if(!result.trim()||!isOn('notes'))return;
    return run(async live=>{
      const [{makeNote},{mdToBlocks},{taskData}]=await Promise.all([
        import('../notes/data.mjs'),import('../../fmt/md.mjs'),loadCalendarDraft()
      ]);
      if(!live()||!isOn('notes')||read()!==data)return;
      if(selected.length&&!isOn('tasks'))throw Error('請先開啟待辦。');
      const note=store.tx('儲存整理結果',()=>{
        const n=makeNote({title:title||mode,blocks:mdToBlocks(result,{takeTitle:false}).blocks,tags});
        for(const i of selected)store.create('task',{
          ...taskData({title:tasks[i].title,due:tasks[i].due}),links:[{to:n.id,rel:'來源'}]
        });
        return n;
      });
      toast('已存成筆記',{undo:true,action:{label:'打開',run:()=>pane.go('#/notes/'+note.id)}});
      update({selected:[],tasks:tasks.filter((_,i)=>!selected.includes(i)),previous:null});
    });
  }
  function slides(){
    return run(async live=>{
      const {editSlides}=await import('./slides.mjs');
      if(!live()||read()!==data)return;
      const text=result.trim()||files.map(f=>f.text.trim()).join('\n\n');
      editSlides({text,title,draft:deck,apply:(heading,md)=>{
        if(permitted()&&read()===data)update({title:heading,result:md,previous:previous(data)});
      }});
    });
  }
  function word(){
    return run(async live=>{
      const [{blocksToDocx},{mdToBlocks}]=await Promise.all([import('../../fmt/docx.mjs'),import('../../fmt/md.mjs')]);
      if(!live()||read()!==data)return;
      download(blocksToDocx({title,blocks:mdToBlocks(result,{takeTitle:false}).blocks}),
        (title||mode)+'.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    });
  }
  function translate(){
    return run(async live=>{
      const {openText}=await import('../translate/draft.mjs');
      if(live()&&read()===data&&isOn('translate'))openText(pane,source?.text||draft,source?.name||'');
    });
  }
  function clear(){
    return run(async(live,signal)=>{
      const yes=await confirm({title:'清空文件工作室？',text:'會清除這裡的來源、文字和簡報草稿。原始檔案與已存的筆記會保留。',ok:'清空',danger:true,signal});
      if(yes&&live()&&read()===data)update({...empty(),received:data.received});
    });
  }
  function toggle(i,patch){
    update({rows:rows.map((f,n)=>i===n?{...f,...patch}:f)});
  }
  function selectAll(){
    const included=files.length!==all;
    update({rows:rows.map(f=>({...f,included})),includeDraft:!draft.trim()||included});
  }
  const canSave=isOn('notes'),canTask=canSave&&isOn('tasks');
  return html`<${Page} title="文件與影音工作室" class="studio-page">
    <div class="studio-columns">
      <section class="cz-form">
        <div class="studio-heading">
          <b>整理來源</b>
          ${!!all&&html`<div><small>已選 ${files.length} / ${all}</small>
            ${all>1&&html`<${Btn} kind="ghost" size="s" disabled=${busy} onClick=${selectAll}>${files.length===all?'取消全選':'全選'}</${Btn}>`}
          </div>`}
        </div>
        <div class="cz-chips studio-intake">
          <${Btn} icon="upload" disabled=${busy} onClick=${async()=>load(await pickFiles({multiple:true}))}>加入檔案</${Btn}>
          ${!localOnly()&&html`<${Btn} icon="folder" disabled=${busy} onClick=${cloud}>從雲端選取</${Btn}>`}
          ${isOn('scan')&&html`<${Btn} icon="scan" disabled=${busy} onClick=${()=>pane.go('#/scan')}>影像工作室</${Btn}>`}
          ${isOn('voice')&&html`<${Btn} icon="mic" disabled=${busy} onClick=${()=>pane.go('#/voice')}>語音工作室</${Btn}>`}
          <${Btn} icon="link" disabled=${busy} onClick=${web}>閱讀網頁</${Btn}>
        </div>
        <small>PDF、DOCX、XLSX、PPTX、CSV、文字、字幕、圖片、錄音與影片。連結讀不到時，可以直接貼上內容。</small>
        ${!!rows.length&&html`<div class="studio-sources">
          ${rows.map((f,i)=>html`<div key=${i} class=${i===index?'is-current':''}>
            <${Check} on=${f.included!==false} label=${'納入整理 '+f.name} disabled=${busy} onChange=${included=>toggle(i,{included})}/>
            <button type="button" aria-pressed=${i===index} disabled=${busy} onClick=${()=>update({index:i})}>
              <span translate="no" title=${f.name}>${f.name}</span>
              <small>${f.text.length} 字</small>
            </button>
            <${IconBtn} n="x" size="s" label=${'移除 '+f.name} disabled=${busy} onClick=${()=>update(remove(data,i))}/>
          </div>`)}
        </div>`}
        ${source&&html`<${Field} label="來源內容">
          <${Area} rows=${6} value=${source.text} disabled=${busy} onInput=${text=>toggle(index,{text,stats:''})}/>
        </${Field}>`}
        <${Field} label="補充文字">
          <${Area} rows=${4} value=${draft} disabled=${busy} onInput=${draft=>update({draft,includeDraft:draft.trim()?data.includeDraft:true})}/>
        </${Field}>
        ${!!draft.trim()&&html`<div class="studio-inclusion">
          <${Check} on=${data.includeDraft} disabled=${busy} label="納入補充文字" onChange=${includeDraft=>update({includeDraft})}/>
          <small>納入補充文字</small>
        </div>`}
        <${Field} label="AI 整理">
          <${Select} value=${mode} options=${modes} disabled=${busy} onChange=${mode=>update({mode})} label="AI 整理"/>
        </${Field}>
        <${Input} value=${question} disabled=${busy} onInput=${question=>update({question})} placeholder="問題、目標語言或格式" aria-label="補充要求"/>
        ${!localQuestion&&html`<${Btn} disabled=${!files.length||busy} onClick=${()=>arrange(false)}>本機摘要與比較</${Btn}>`}
        ${localQuestion&&isOn('brain')&&html`<${Btn} icon="file-search" disabled=${!files.length||busy||!question.trim()} onClick=${()=>arrange(false)}>在文件中找原文</${Btn}>`}
        ${isOn('translate')&&html`<${Btn} icon="translate" disabled=${busy||!(source?.text||draft).trim()} onClick=${translate}>翻譯原文</${Btn}>`}
        <${Btn} disabled=${!files.length||busy} kind="primary" onClick=${()=>arrange(true)}>交給芝芝整理</${Btn}>
        ${busy&&html`<${Btn} icon="stop" onClick=${()=>room.controller?.abort()}>停止</${Btn}>`}
      </section>
      <section class="cz-form" ref=${report}>
        <div class="studio-heading"><b>整理與匯出</b>
          ${data.previous&&html`<${Btn} icon="arrow-counter-clockwise" size="s" disabled=${busy}
            onClick=${()=>update({...data.previous,previous:null,deck:{current:null}})}>還原上次結果</${Btn}>`}
        </div>
        ${data.stale&&html`<small role="status" class="studio-reminder">來源或要求已變更，這是上次的整理結果。</small>`}
        <${Field} label="標題"><${Input} value=${title} disabled=${busy} onInput=${title=>update({title})}/></${Field}>
        <${Field} label="整理結果"><${Area} value=${result} disabled=${busy} rows=${10} max=${600} onInput=${result=>update({result})}/></${Field}>
        ${!!tags.length&&html`<div class="cz-chips">${tags.map(t=>html`<${Chip} onRemove=${()=>update({tags:tags.filter(x=>x!==t)})}>${t}</${Chip}>`)}</div>`}
        ${canTask&&tasks.length>0&&html`<b>勾選要建立的待辦</b>
          ${tasks.map((t,i)=>html`<label class="studio-todo">
            <input type="checkbox" disabled=${busy} checked=${selected.includes(i)}
              onChange=${e=>update({selected:e.target.checked?[...selected,i]:selected.filter(x=>x!==i)})}/>
            <span translate="no">${t.title}</span></label>`)}`}
        <div class="cz-chips">
          ${canSave&&html`<${Btn} icon="note-pencil" disabled=${busy||!result.trim()} onClick=${save}>存成筆記</${Btn}>`}
          <${Btn} icon="presentation-chart" disabled=${busy} onClick=${slides}>製作簡報</${Btn}>
          <${Btn} disabled=${busy||!result} onClick=${word}>Word</${Btn}>
          <${Btn} disabled=${!result} onClick=${()=>download(result,(title||mode)+'.md','text/markdown')}>Markdown</${Btn}>
          <${IconBtn} n="copy" label="複製" disabled=${!result} onClick=${()=>copyText(result)}/>
        </div>
        <small>製作簡報會先用整理結果。若留白，則用已選來源。以 ## 分段。</small>
      </section>
    </div>
    <div class="studio-footer">
      <small>重新整理或離開 15 分鐘後清除暫存，請先儲存。</small>
      ${(data.dirty||deck.current)&&html`<${Btn} icon="trash" size="s" kind="ghost" disabled=${busy} onClick=${clear}>清空文件工作室</${Btn}>`}
    </div>
  </${Page}>`;
}
