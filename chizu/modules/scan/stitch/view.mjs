import {html,useRef,useState,useLayoutEffect,useEffect,useMemo} from '../../../core/lib.mjs';
import {active as translated} from '../../../core/lang.mjs';
import {Page,Icon,Btn,IconBtn,sheet,pickFiles,hasLayer,inField,toast} from '../../../core/ui.mjs';
import {usePane,useBare,split} from '../../../core/router.mjs';
import {me} from '../../../core/account.mjs';
import {isOn} from '../../../core/registry.mjs';
import {draftKey} from '../../../core/workspace.mjs';
import {analyse} from './analyse.mjs';
import {intake} from './input.mjs';
import {leave,sessionFor,collect} from './draft.mjs';
import {history,move,dimensions,arrange,connection,axisOf} from './layout.mjs';
import {carryCuts} from './library.mjs';
import {Preview} from './viewport.mjs';
import {Tray,Controls,Modes} from './tools.mjs';
import {Region} from './region.mjs';
import {Save,Style,Library,Import} from './panels.mjs';

export default function LongStitch({token}){
  const owner=me.value.id,pane=usePane(),key=draftKey(pane);
  useBare(pane.id==='main'&&!split.value);
  const room=useMemo(()=>sessionFor(key,owner),[key,owner]);
  return html`<${Desk} room=${room} pane=${pane} token=${token} key=${JSON.stringify([owner,key])}/>`;
}

function Start({choose,busy}){
  return html`<div class="ls-stage ls-begin">
    <div class="ls-drop">
      <button type="button" class="ls-start" onClick=${()=>choose('image')} disabled=${busy}>
        <div class="ls-demo" aria-hidden="true">
          <i></i><i></i><div><b></b><b></b><b></b><b></b><b></b><b></b></div>
          <span><${Icon} n="plus" size=${24}/></span>
        </div>
        <strong>匯入圖片</strong>
        <small>支援拖放或貼上圖片</small>
      </button>
      <button type="button" class="ls-video" disabled=${busy} onClick=${()=>choose('video')}>
        <${Icon} n="film-strip" size=${18}/>滾動錄影轉長圖
      </button>
    </div>
  </div>`;
}

function Desk({room,pane,token}){
  const state=room.data.value,{doc,past,future}=state,{items}=doc;
  const [tool,show]=useState(''),[pair,setPair]=useState(0),[snap,magnet]=useState(true),[aim,center]=useState(null);
  const [task,wait]=useState(''),[issue,warn]=useState(''),[over,highlight]=useState(false);
  const active=items.find(f=>f.id===state.picked)?.id||items[0]?.id;
  const idx=items.findIndex(f=>f.id===active),current=items[idx];
  const busy=!!task,mounted=useRef(true),modal=useRef(),root=useRef(),drag=useRef(0);
  const art=useMemo(()=>dimensions(doc),[doc]);
  const edge=Math.max(0,Math.min(pair,items.length-2));
  const live=()=>mounted.current&&isOn('scan')&&room.live();
  const problem=e=>{if(live()&&e?.name!=='AbortError')warn(e.message||String(e));};
  function stop(){
    room.controller?.abort();room.controller=null;
    if(mounted.current)wait('');
  }
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{
      mounted.current=false;
      modal.current?.close();leave(room);
    };
  },[room]);
  async function run(label,fn){
    if(!live()||room.controller)return;
    const ctrl=room.controller=new AbortController();
    const ok=()=>live()&&room.controller===ctrl&&!ctrl.signal.aborted;
    const progress=s=>{if(ok())wait(s);};
    progress(label);warn('');
    try{return await fn(ok,ctrl.signal,progress);}
    catch(e){if(ok())problem(e);}
    finally{if(room.controller===ctrl){room.controller=null;if(mounted.current)wait('');}}
  }
  function commit(next,selected){
    if(!live())return;
    const now=room.data.peek(),after=move(now,next);
    if(after.doc===now.doc)return;
    carryCuts(now.doc,after.doc);
    room.update({...after,...(selected?{picked:selected}:{})});
    warn('');
    if(after.doc.items.length<2&&tool==='seams'||after.doc.mode!=='free'&&tool==='arrange'||!after.doc.items.length)show('');
    center(null);
  }
  function apply(next,selected){
    if(next===doc||busy||!live())return;
    return run('比對接縫',async(ok,signal,progress)=>{
      const checked=await analyse(next,ok,signal,progress);
      if(ok()&&room.data.peek().doc===doc)commit(checked,selected);
    });
  }
  function mode(value){
    if(busy)return;
    if(value!==doc.mode)commit(value==='free'?arrange(doc,'down',true):{...doc,mode:value});
    show(value==='free'&&items.length?'arrange':'');
  }
  const pick=id=>{if(live())room.update({picked:id});};
  function select(i){
    setPair(i);
    center({at:art=>{
      const mark=art.joints.find(j=>j.index===i);
      return !mark?null:axisOf(doc)==='y'?{x:art.w/2,y:mark.at}:{x:mark.at,y:art.h/2};
    }});
  }
  function undo(forward){
    if(busy||!live())return;
    const next=move(room.data.peek(),forward?'redo':'undo');
    room.update(next);warn('');center(null);show('');
  }
  async function sort(next,ok,signal,progress){
    const {byContent}=await import('./sort.mjs');
    return byContent(next,ok,signal,progress);
  }
  function smartOrder(){
    run('比對順序',async(ok,signal,progress)=>{
      const ordered=await sort(doc,ok,signal,progress);
      if(!ok()||room.data.peek().doc!==doc)return;
      if(!ordered)throw Error('順序不明，請拖曳圖片調整。');
      if(ordered!==doc){commit(ordered,ordered.items[0].id);setPair(0);center(null);}
      toast(ordered===doc?'順序已符合內容':'已依內容排序');
    });
  }
  function receive(files,sorted=false){
    if(!files?.length||busy)return;
    const before=items.length;
    return run('讀取檔案',async(ok,signal,progress)=>{
      const next=await intake(doc,files,ok,signal,progress,sorted);
      const auto=sorted&&!before&&files.length>1&&next.mode==='smart';
      const ordered=auto?await sort(next,ok,signal,progress):null;
      if(!ok()||room.data.peek().doc!==doc)return;
      commit(next,next.items[before]?.id);
      // 首次復原先回到檔名順序，再復原才移除匯入的圖片。
      if(ordered&&ordered!==next){
        commit(ordered,ordered.items[0].id);
        toast('已依內容排序');
      }
      setPair(0);
      show(next.mode==='free'?'arrange':'');
    });
  }
  async function choose(kind){
    if(!live()||room.controller)return;
    const options=kind==='video'?{accept:'video/*,.mp4,.mov,.m4v,.webm'}:
      kind==='camera'?{accept:'image/*',capture:'environment'}:{accept:'image/*',multiple:true};
    try{
      const files=await pickFiles(options);
      if(live()&&room.data.peek().doc===doc)await receive(files,true);
    }catch(e){problem(e);}
  }
  useEffect(()=>{
    if(!token)return;
    const files=collect(token);
    if(!files&&!room.data.peek().doc.items.length)warn('請回影像工具重新選取圖片。');
    // 同一影像頁回到已編輯的拼接時，保留既有裁切並只加入新來源。
    if(files)receive(files.filter(f=>!f.blob||!items.some(it=>it.blob===f.blob)));
  },[token]);
  // 首次顯示就可能收到 body 的貼上事件，不能等第一幀繪製完才接收。
  useLayoutEffect(()=>{
    if(pane.id!=='main')return;
    const here=e=>e.target===document.body||e.target===document.documentElement||e.target===document;
    const pasteHere=e=>{if(here(e))paste(e);};
    const key=e=>{if(here(e))hotkey(e);};
    document.addEventListener('paste',pasteHere);document.addEventListener('keydown',key,true);
    return ()=>{document.removeEventListener('paste',pasteHere);document.removeEventListener('keydown',key,true);};
  },[room,doc,busy,pane.id,tool]);
  function hotkey(e){
    if(e.defaultPrevented||inField(e.target)||hasLayer()||!live()||busy)return;
    if((e.metaKey||e.ctrlKey)&&/^[zy]$/i.test(e.key)){
      e.preventDefault();e.stopPropagation();undo(e.shiftKey||e.key.toLowerCase()==='y');
    }
    if(e.key==='Escape'&&tool){e.preventDefault();show('');}
  }
  function paste(e){
    if(e.defaultPrevented||inField(e.target)||!live()||busy||hasLayer())return;
    const files=[...(e.clipboardData?.files||[])];
    if(!files.length)return;
    e.preventDefault();e.stopPropagation();receive(files);
  }
  function drop(e){
    e.preventDefault();e.stopPropagation();drag.current=0;highlight(false);
    if(!live()||busy||hasLayer())return;
    receive([...(e.dataTransfer?.files||[])],true);
  }
  function open(which){
    if(!live()||busy||modal.current)return;
    const [Content,title,icon]=({save:[Save,'儲存','download'],files:[Import,'匯入','image-plus'],
      style:[Style,'外觀','palette'],library:[Library,'草稿與相簿','history']})[which];
    const panel=modal.current=sheet(({close})=>{
      if(!live()){queueMicrotask(()=>close());return null;}
      return html`<${Content} doc=${doc} room=${room} art=${art} close=${close} live=${live}
        inspect=${()=>pane.go('#/scan?tool=pages')} choose=${choose}
        commit=${commit} received=${d=>{show('');center(null);room.update({...history(d,d),picked:null});}}/>`;
    },{title,icon,size:which==='library'?'m':'s',privateArea:'know',class:'ls-sheet'});
    panel.done.finally(()=>{if(modal.current===panel)modal.current=null;});
  }
  function panel(key){
    if(busy)return;
    if(key==='files'||key==='style')return open(key);
    const next=tool===key?'':key;
    show(next);
    if(next==='seams')select(edge);
    else center(null);
  }
  const needs=doc.mode==='smart'?items.slice(1).filter((f,i)=>{
    const c=connection(doc,i);
    return !c.manual&&!c.guess?.matched;
  }).length:0;
  const editing=!!items.length&&['crop','privacy'].includes(tool);
  const header=(controls,size={w:art.width,h:art.height})=>html`<div class="ls-info">
        <div class="ls-size"><b>${editing?tool==='crop'?'裁切':'隱私遮罩':'拼接預覽'}</b>
        ${!!items.length&&html`<small translate="no">${size.w} × ${size.h}</small>`}</div>
        ${controls}
        ${(!!items.length||!!past||!!future)&&html`
          <${IconBtn} size="s" n="undo-2" label="復原" disabled=${busy||!past} onClick=${()=>undo(false)}/>
          <${IconBtn} size="s" n="redo-2" label="重做" disabled=${busy||!future} onClick=${()=>undo(true)}/>`}
      </div>`;
  const controls={header,tool,doc,active,idx,current,pick,apply,commit,art,snap,magnet,run,busy,live,pair:edge,select,panel,stop,smartOrder};
  const actions=html`<${IconBtn} n="history" label="草稿與相簿" disabled=${busy} onClick=${()=>open('library')}/>
    <${Btn} kind="primary" size="s" disabled=${busy||!items.length||editing} onClick=${()=>open('save')}>儲存</${Btn}>`;
  return html`<${Page} title="長圖拼接" class="ls-page" wide flush back=${()=>pane.go('#/scan')} end=${false} actions=${actions}>
    <section class=${'ls-desk'+(tool&&items.length?' ls-has-panel':'')+(over?' dropping':'')} ref=${root} data-own-undo="" aria-label="長圖拼接" tabindex="-1"
      onDragEnter=${e=>{e.preventDefault();drag.current++;highlight(true);}} onDragOver=${e=>e.preventDefault()}
      onDragLeave=${()=>{if(--drag.current<=0){drag.current=0;highlight(false);}}}
      onKeyDown=${hotkey} onPaste=${paste} onDrop=${drop}>
      <${Modes} value=${doc.mode} change=${mode} busy=${busy}/>
      ${!items.length&&header(null)}
      ${editing?html`<${Region} key=${tool+'/'+active} ...${controls}/>`:html`
        ${items.length?html`<${Preview} ...${controls} aim=${aim} warn=${warn}/>`:
          html`<${Start} choose=${choose} busy=${busy}/>`}
        ${!!items.length&&tool&&html`<${Controls} ...${controls}/>`}
        ${!!items.length&&!tool&&html`<div class="ls-count">
          <small>${items.length+(translated?' 張圖片':' 張')}</small>
          ${!!needs&&html`<button type="button" disabled=${busy} onClick=${()=>{panel('seams');
            select(items.findIndex((f,i)=>i<items.length-1&&!connection(doc,i).manual&&!connection(doc,i).guess?.matched));}}>檢查接縫 · ${needs}</button>`}
          ${!!art.skipped.length&&html`<button type="button" disabled=${busy} onClick=${()=>{panel('seams');select(art.skipped[0]-1);}}>重複圖片 · ${art.skipped.length}</button>`}
          ${doc.mode==='free'&&html`<button type="button" disabled=${busy} onClick=${()=>panel('arrange')}>排列與尺寸</button>`}
        </div>`}
      `}
      <${Tray} ...${controls}/>
      ${(busy||issue)&&html`<div class="ls-message" role=${busy?'status':'alert'}>
        <span>${task||issue}</span>
        ${busy?html`<${Btn} size="s" onClick=${stop}>停止</${Btn}>`:html`<${IconBtn} n="x" label="關閉提示" size="s" onClick=${()=>warn('')}/>`}
      </div>`}
    </section>
  </${Page}>`;
}
