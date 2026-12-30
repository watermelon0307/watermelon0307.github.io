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
import {modes,empty,revise,sources,append,remove,previous,pairDraft} from './model.mjs';
import {looksTimed as hasTimes} from './markers.mjs';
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
  const files=useMemo(()=>sources(data),[rows,draft,data.includeDraft,mode,data.reverse]);
  const [guide,setGuide]=useState(null),[back,setBack]=useState(null);
  const area=useRef(),extra=useRef(),compareStart=useRef(),fromChat=useRef(false);
  // 來源更動或結果已換掉，立即釋放先前的按鈕，避免留住被刪除的私密文字。
  useLayoutEffect(()=>setBack(null),[data.comparison,data.references]);
  const compare=mode==='版本比較',timed=mode==='時間軸與章節',showGuide=timed||compare||!!data.comparison||!!data.references.length;
  useEffect(()=>{
    if(!showGuide||guide)return;
    let active=true;
    import('./review.mjs').then(m=>{if(active)setGuide(m);},e=>{if(active)fail(e);});
    return ()=>{active=false;};
  },[showGuide,guide]);
  useLayoutEffect(()=>{
    if(!guide||!compare||!fromChat.current)return;
    fromChat.current=false;
    compareStart.current?.scrollIntoView({block:'center'});
  },[guide,compare,rows]);
  const all=rows.filter(f=>f.text.trim()).length+(draft.trim()?1:0);
  const localQuestion=mode==='根據來源回答';
  const looksTimed=useMemo(()=>files.some(f=>hasTimes(f.text)),[files]);
  const localTitle=({'版本比較':'本機逐行比較','時間軸與章節':'建立本機時間軸','會議紀錄':'整理會議紀錄','課堂筆記':'整理課堂筆記',
    '簡報大綱':'整理簡報大綱','研究報告':'擷取來源重點','程式解釋':'檢視程式結構'})[mode]||'本機摘要與比較';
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
    const tool=query.chat?'chat':query.scan?'scan':query.voice?'voice':query.deck?'deck':'';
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
          if(live())update({title,result,deck:local,previous:previous(read()),comparison:null,references:[],
            tags:[],tasks:[],selected:[],generated:false,stale:false});
        }});
        return;
      }
      const {takeText}=await import('./transfer.mjs');
      if(!live())return;
      const file=takeText(tool,token);
      seen();
      if(!file)return toast('這份文字已開啟或逾時，請回原工作室重新選取。');
      if(tool==='chat'){
        room.controller?.abort();
        fromChat.current=true;
        update(pairDraft(read(),file));
      }else add([file]);
    }
    receive().catch(e=>{if(live())fail(e);});
    return ()=>{active=false;};
  },[query.chat,query.scan,query.voice,query.deck]);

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
          ...taskData(tasks[i]),links:[{to:n.id,rel:'來源'}]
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
        if(permitted()&&read()===data)update({title:heading,result:md,previous:previous(data),comparison:null,references:[]});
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
      if(!live()||read()!==data||!isOn('translate')||!files.length)return;
      const text=files.map(f=>f.text).join('\n\n');
      if(text.length>500000)throw Error('文字超過 50 萬字，請先分段。');
      openText(pane,'media',text,files.length===1?files[0].name:'');
    });
  }
  function clear(){
    return run(async(live,signal)=>{
      const yes=await confirm({title:'清空文件工作室？',text:'會清除這裡的來源、文字和簡報草稿。原始檔案與已存的筆記會保留。',ok:'清空',danger:true,signal});
      if(yes&&live()&&read()===data)update({...empty(),received:data.received});
    });
  }
  function keepDraft(){
    if(!permitted()||busy||!draft.trim())return;
    if(draft.length>500000)return fail(Error('文字超過 50 萬字，請先分段。'));
    let n=1;
    const names=new Set(rows.map(f=>f.name));
    while(names.has('貼上文字 '+n))n++;
    const change=append(read(),[{text:draft,name:'貼上文字 '+n}]);
    update({...change,draft:'',includeDraft:true});
    requestAnimationFrame(()=>{if(permitted())extra.current?.focus();});
  }
  function locate(k,part,origin){
    if(busy||!permitted()||read()!==data)return;
    const file=files[k],at=rows.indexOf(file);
    if(!file)return;
    if(at>=0&&at!==index)update({index:at});
    setBack({at,origin});
    requestAnimationFrame(()=>{
      const el=at<0?extra.current:area.current;
      if(!permitted()||!el?.isConnected||read().rows!==rows||read().draft!==draft||
        at>=0&&read().index!==at||read().comparison!==data.comparison||read().references!==data.references)return;
      if(el.value.slice(part.from,part.to)!==part.text)return fail(Error('來源已變更，請重新查詢。'));
      el.focus({preventScroll:true});
      el.setSelectionRange(part.from,part.to,'backward');
      if(el.scrollHeight>el.clientHeight){
        // 先量前文的實際折行高度。依字數估算，在有長短行或中文標點時會偏離原文。
        const mirror=el.cloneNode(false);
        mirror.removeAttribute('id');mirror.setAttribute('aria-hidden','true');mirror.tabIndex=-1;
        mirror.style.cssText='position:fixed;left:0;top:0;visibility:hidden;height:1px;min-height:0;max-height:none;width:'+el.offsetWidth+'px;overflow-y:scroll';
        mirror.value=el.value.slice(0,part.from)+' ';
        el.after(mirror);
        el.scrollTop=Math.max(0,mirror.scrollHeight-el.clientHeight*.42);
        mirror.remove();
      }
      el.scrollIntoView({block:'center'});
    });
  }
  function resume(){
    const target=back.origin?.isConnected&&report.current?.contains(back.origin)?back.origin:report.current;
    setBack(null);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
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
          ${isOn('scan')&&html`<${Btn} icon="scan" disabled=${busy} onClick=${()=>pane.go('#/scan')}>影像工具</${Btn}>`}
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
          <${Area} areaRef=${area} rows=${6} value=${source.text} disabled=${busy} onInput=${text=>toggle(index,{text,stats:''})}/>
        </${Field}>`}
        ${back?.at===index&&html`<${Btn} icon="arrow-u-up-left" size="s" onClick=${resume}>返回整理結果</${Btn}>`}
        <${Field} label="補充文字">
          <${Area} areaRef=${extra} rows=${4} value=${draft} disabled=${busy} onInput=${draft=>update({draft,includeDraft:draft.trim()?data.includeDraft:true})}/>
        </${Field}>
        ${!!draft.trim()&&html`<div class="studio-inclusion">
          <${Check} on=${data.includeDraft} disabled=${busy} label="納入補充文字" onChange=${includeDraft=>update({includeDraft})}/>
          <small>納入補充文字</small>
          <${Btn} size="s" icon="plus" disabled=${busy} onClick=${keepDraft}>加入來源</${Btn}>
        </div>`}
        ${back?.at<0&&html`<${Btn} icon="arrow-u-up-left" size="s" onClick=${resume}>返回整理結果</${Btn}>`}
        <${Field} label="AI 整理">
          <${Select} value=${mode} options=${modes} disabled=${busy} onChange=${mode=>update({mode})} label="AI 整理"/>
        </${Field}>
        ${files.length===2&&!compare&&html`<${Btn} size="s" icon="arrow-right-left" disabled=${busy} onClick=${()=>update({mode:'版本比較'})}>比較這兩份</${Btn}>`}
        ${looksTimed&&!timed&&html`<${Btn} size="s" icon="clock" disabled=${busy} onClick=${()=>update({mode:'時間軸與章節'})}>整理時間軸</${Btn}>`}
        ${timed&&guide&&html`<${guide.ChapterSetup} interval=${data.interval} busy=${busy} update=${update}/>`}
        ${compare&&guide&&html`<${guide.VersionSetup} startRef=${compareStart} files=${files} reverse=${data.reverse} trim=${data.trim} update=${update} busy=${busy}/>`}
        <${Input} value=${question} disabled=${busy} onInput=${question=>update({question})} placeholder="問題、目標語言或格式" aria-label="補充要求"/>
        ${!localQuestion&&mode!=='雙語翻譯'&&html`<${Btn} disabled=${!files.length||busy||compare&&files.length!==2} onClick=${()=>arrange(false)}>${localTitle}</${Btn}>`}
        ${localQuestion&&isOn('brain')&&html`<${Btn} icon="file-search" disabled=${!files.length||busy||!question.trim()} onClick=${()=>arrange(false)}>在文件中找原文</${Btn}>`}
        ${isOn('translate')&&html`<${Btn} icon="translate" disabled=${busy||!files.length} onClick=${translate}>${files.length>1?'翻譯已選文字':'翻譯原文'}</${Btn}>`}
        <${Btn} disabled=${!files.length||busy||compare&&files.length!==2} kind="primary" onClick=${()=>arrange(true)}>交給芝芝整理</${Btn}>
        ${busy&&html`<${Btn} icon="stop" onClick=${()=>room.controller?.abort()}>停止</${Btn}>`}
      </section>
      <section class="cz-form" ref=${report} tabindex="-1">
        <div class="studio-heading"><b>整理與匯出</b>
          ${data.previous&&html`<${Btn} icon="arrow-counter-clockwise" size="s" disabled=${busy}
            onClick=${()=>update({...data.previous,previous:null,deck:{current:null}})}>還原上次結果</${Btn}>`}
        </div>
        ${data.stale&&html`<small role="status" class="studio-reminder">來源或要求已變更，這是上次的整理結果。</small>`}
        ${guide&&data.comparison&&html`<${guide.Differences} d=${data.comparison} busy=${busy} open=${locate}/>`}
        ${guide&&!!data.references.length&&html`<${guide.References} mode=${mode} interval=${data.interval} items=${data.references} files=${files} busy=${busy} open=${locate}/>`}
        <${Field} label="標題"><${Input} value=${title} disabled=${busy} onInput=${title=>update({title})}/></${Field}>
        <${Field} label="整理結果"><${Area} value=${result} disabled=${busy} rows=${10} max=${600} onInput=${result=>update({result})}/></${Field}>
        ${!!tags.length&&html`<div class="cz-chips">${tags.map(t=>html`<${Chip} onRemove=${()=>update({tags:tags.filter(x=>x!==t)})}>${t}</${Chip}>`)}</div>`}
        ${canTask&&tasks.length>0&&html`<b>勾選要建立的待辦</b>
          ${tasks.map((t,i)=>html`<div class="studio-check"><label class="studio-todo">
            <input type="checkbox" disabled=${busy} checked=${selected.includes(i)}
              onChange=${e=>update({selected:e.target.checked?[...selected,i]:selected.filter(x=>x!==i)})}/>
            <span translate="no" dir="auto" data-private>${t.title}
              ${(t.due||t.dueTime||t.assignee)&&html`<small>${[t.due,t.dueTime,t.assignee].filter(Boolean).join(' · ')}</small>`}
              ${t.priority==='high'&&html`<small translate="yes">高優先</small>`}
            </span></label>
            ${t.origin&&html`<button type="button" class="vr-link" disabled=${busy} onClick=${e=>locate(t.origin.index,t.origin,e.currentTarget)}>
              <small translate="no">[${t.origin.index+1}] ${t.origin.stamp}</small><span>查看原文</span>
            </button>`}
          </div>`)}`}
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
