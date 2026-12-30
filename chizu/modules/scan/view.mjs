import {html,useState,useRef,useMemo,useLayoutEffect,useEffect} from '../../core/lib.mjs';
import {lang} from '../../core/lang.mjs';
import {Page,Btn,Icon,IconBtn,ReloadBtn,confirm,pickFiles,sheet,hasLayer,inField,loadCSS} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {usePane,useBare,split} from '../../core/router.mjs';
import {draftKey} from '../../core/workspace.mjs';
import {isOn} from '../../core/registry.mjs';
import {sessionFor,leave,blank,finished} from './draft.mjs';
import {LIMIT,selected} from './model.mjs';
import {photo} from './image.mjs';
import {screenshot} from '../chat/media.mjs';
import {style} from './editor.mjs';
import {operations} from './actions.mjs';
import {Intake,Board} from './board.mjs';
import {Film} from './film.mjs';
import {Words,Export} from './controls.mjs';

export default function Scan({query={}}){
  return query.tool==='stitch'?html`<${LongStitch} token=${query.from}/>`:html`<${ScanPage} output=${query.tool==='pages'}/>`;
}

// 載入重試只改靜態模組的版本參數。成功前不取用一次性交接的圖片。
let editor,attempt=0;
function loadEditor(){
  if(!editor){
    const url=new URL('./stitch/view.mjs',import.meta.url);
    if(attempt)url.searchParams.set('retry',attempt);
    editor=import(url.href).catch(e=>{editor=null;attempt++;throw e;});
  }
  return Promise.all([editor,loadCSS(new URL('./stitch/style.css',import.meta.url).href)]);
}
function LongStitch({token}){
  const pane=usePane(),[page,show]=useState(null),[issue,warn]=useState(false),[tries,retry]=useState(0);
  useEffect(()=>{
    let live=true;
    loadEditor().then(([module,style])=>{
      if(!live)return;
      if(style?.type==='error')warn(true);
      else show(module);
    },()=>{if(live)warn(true);});
    return ()=>{live=false;};
  },[tries]);
  if(page)return html`<${page.default} token=${token}/>`;
  return html`<${Page} title="長圖拼接" back=${()=>pane.go('#/scan')}>
    ${issue?html`<div class="im-line">
      <small role="alert">無法打開長圖拼接。</small>
      <${Btn} icon="arrow-clockwise" onClick=${()=>{warn(false);retry(n=>n+1);}}>再試一次</${Btn}>
      ${tries>0&&html`<${ReloadBtn} kind="plain">重新載入整頁</${ReloadBtn}>`}
    </div>`:html`<small role="status">載入中…</small>`}
  </${Page}>`;
}
function ScanPage({output}){
  const pane=usePane(),id=draftKey(pane),owner=me.value.id;
  useBare(output&&pane.id==='main'&&!split.value);
  const room=useMemo(()=>(output?finished.sessionFor:sessionFor)(id,owner),[id,owner,output]);
  return html`<${Page} title=${output?'拼接成品':'影像工具'} class="im-page"
    back=${output?()=>pane.go('#/scan?tool=stitch'):undefined}>
    <${Studio} room=${room} key=${JSON.stringify([id,owner,output])} output=${output} pane=${pane}/>
  </${Page}>`;
}

export async function review({initial,goal,active,limit=6}){
  const owner=me.peek().id;
  await style();
  if(!active()||me.peek().id!==owner||!isOn('scan'))return;
  const room=sessionFor(Symbol('scan'),owner);
  const modal=sheet(({close})=>{
    if(!active()||owner!==me.value.id||!isOn('scan')){
      queueMicrotask(()=>close());return null;
    }
    return html`<${Studio} room=${room} initial=${initial} goal=${goal}
      limit=${limit} active=${active} done=${close}/>`;
  },{title:'影像工具',size:'l',icon:'scan'});
  try{return await modal.done;}finally{leave(room,true);}
}

function Studio({room,pane,output,initial,goal,limit,active=()=>true,done}){
  const player=useRef(null),mounted=useRef(true),first=useRef(true),root=useRef(null);
  const [task,wait]=useState(''),[result,info]=useState(''),[error,warn]=useState('');
  const {pages,current,removed,clip}=room.data.value;
  const page=pages.find(p=>p.id===current)||pages[0],n=selected(pages).length;
  const busy=!!task,full=pages.length>=LIMIT,empty=!pages.length&&!clip;
  const share=!!navigator.mediaDevices?.getDisplayMedia;
  const usable=()=>mounted.current&&room.live()&&isOn('scan')&&active();
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;(output?finished.leave:leave)(room,!!goal);};
  },[room]);

  function cancel(){
    const operation=room.controller;
    room.controller=null;
    operation?.abort();
    wait('');info('已停止。');
  }
  async function run(label,fn){
    if(!usable()||room.controller)return;
    const ctl=room.controller=new AbortController();
    const live=()=>usable()&&room.controller===ctl&&!ctl.signal.aborted;
    const progress=v=>{if(live())wait(v);};
    wait(label);info('');warn('');player.current?.pause();
    try{
      const message=await fn(live,ctl.signal,progress);
      if(typeof message==='string'&&live())info(message);
    }catch(e){
      if(live()&&e.name!=='AbortError'&&e.name!=='NotAllowedError')
        warn(e.name==='NotReadableError'?'無法讀取畫面，請改附截圖。':e.message||'處理沒有完成，請再試一次。');
    }finally{
      if(room.controller===ctl){room.controller=null;if(mounted.current)wait('');}
    }
  }
  const {accept,append,act,select,deliver,reviewList}=operations({room,player,pane,run,done});
  const ingest=files=>files.length&&run('讀取檔案',(...args)=>accept(files,...args));
  useEffect(()=>{
    if(!initial?.length||!first.current)return;
    first.current=false;ingest(initial);
  },[]);
  async function open(key){
    if(busy||!usable()||full)return;
    if(key==='screen'&&share){
      // 在使用者點擊的這次事件內要求一次螢幕授權。導覽離開時，晚到的串流仍會立即關閉。
      return run('等待分享畫面',async(live,signal,progress)=>{
        const file=await screenshot(live);
        if(!live())return;
        progress('處理截圖');
        const item=await photo(file,'截圖 '+(room.data.peek().number+1));
        if(live())await append([item],live);
      });
    }
    const input=key==='video'?{accept:'video/*,.mp4,.mov,.webm,.m4v'}:
      key==='camera'?{accept:'image/*',capture:'environment'}:{accept:'image/*',multiple:true};
    const files=await pickFiles(input);
    if(usable())ingest(files);
  }
  function stitch(){
    if(busy||!pane||!usable())return;
    if(!n&&!clip)return pane.go('#/scan?tool=stitch');
    return run('準備拼接',async live=>{
      const {start}=await import('./stitch/draft.mjs');
      if(live())start(pane,n?selected(pages):[clip.file]);
    });
  }
  function drop(e){
    e.preventDefault();e.stopPropagation();
    const files=[...(e.dataTransfer?.files||[])];
    if(!output&&!busy&&files.length)ingest(files);
  }
  function paste(e){
    if(output||e.defaultPrevented||inField(e.target)||!usable()||!goal&&hasLayer())return;
    const files=[...(e.clipboardData?.files||[])];
    if(!files.length||busy)return;
    e.preventDefault();e.stopPropagation();ingest(files);
  }
  useLayoutEffect(()=>{
    if(output||pane?.id!=='main'||goal)return;
    // 直接開啟後，瀏覽器可能仍將貼上送給 body。只交給主畫面，避免並排或對話窗重複接收。
    const pasteHere=e=>{
      if(e.target===document.body||e.target===document.documentElement||e.target===document)paste(e);
    };
    document.addEventListener('paste',pasteHere);
    return ()=>document.removeEventListener('paste',pasteHere);
  },[room,busy,goal,pane?.id]);
  const clear=()=>run('清空畫面',async live=>{
    if(!await confirm({title:'清空畫面？',text:'會清除這裡的畫面、影片和文字。已儲存的筆記與原始檔案會保留。',ok:'清空',danger:true}))return;
    if(live())room.update(blank());
  });
  const remove=()=>run('關閉影片',async live=>{
    if(!await confirm({title:'關閉影片？',text:'會移除播放器和字幕，已擷取的畫面仍會保留。',ok:'關閉影片'}))return;
    if(live())room.update({clip:null,cues:[]});
  });
  return html`<div ref=${root} class=${'im-wrap'+(goal?' im-embedded':'')} onPaste=${paste}
    onDragOver=${e=>e.preventDefault()} onDrop=${drop} tabindex="0" role="region" aria-label="影像編輯區">
    <div class="im-grid">
      <div class="im-column">
        ${output&&empty&&html`<section class="im-card">
          <b>目前沒有拼接成品</b>
          <${Btn} onClick=${()=>pane.go('#/scan?tool=stitch')}>回長圖拼接</${Btn}>
        </section>`}
        ${!output&&html`<${Intake} empty=${empty} share=${share} full=${full} busy=${busy} open=${open}/>`}
        ${!output&&!goal&&html`<button class="im-stitch" type="button" disabled=${busy||!empty&&!n&&!clip} onClick=${stitch}>
          <i><${Icon} n="rows-2" size=${22}/></i>
          <span><b>長圖拼接</b>${(n||clip||lang!=='en')&&html`<small class=${n||clip?'':'im-english'}>${n?'已選 '+n+' 張':clip?'滾動錄影轉長圖':'Long Stitch'}</small>`}</span>
          <${Icon} n="caret-right" size=${18}/>
        </button>`}
        ${!output&&full&&html`<small>已加入 24 張，請先匯出一部分。</small>`}
        ${removed&&html`<div class="im-title im-undo">
          <small>已移除一張畫面。</small>
          <${Btn} icon="arrow-counter-clockwise" size="s" disabled=${busy||full} onClick=${()=>act('undo')}>復原移除</${Btn}>
        </div>`}
        ${clip&&html`<${Film} key=${clip.id} player=${player} room=${room} run=${run} busy=${busy} append=${append} remove=${remove}/>`}
        ${page&&html`<${Board} pages=${pages} page=${page} busy=${busy} select=${select} act=${act}/>`}
        ${goal==='images'&&page&&html`<section class="im-card">
          <${Btn} disabled=${busy||!n||n>limit} kind="primary" icon="check" onClick=${()=>deliver('images')}>加入對話草稿 · ${n} 張</${Btn}>
          <small>還能放 ${limit} 張。只有勾選的畫面會加入草稿，送出前仍可移除。</small>
        </section>`}

      </div>
      ${page&&goal!=='images'&&html`<div class="im-column">
        <${Words} room=${room} page=${page} run=${run} busy=${busy} pane=${pane} standalone=${!goal}/>
        <${Export} room=${room} busy=${busy} goal=${goal} deliver=${deliver} reviewList=${reviewList}/>
      </div>`}
    </div>
    ${(!empty||removed)&&html`<div class="im-tray">
      <small>${goal?'離開視窗後，這裡的暫存內容會清除。':'重新整理或離開 15 分鐘後清除暫存，請先儲存。'}</small>
      <${Btn} disabled=${busy} kind="ghost" size="s" icon="trash" onClick=${clear}>清空畫面</${Btn}>
    </div>`}
    <div class="im-notice" aria-live="polite">
      ${busy&&html`<div role="status"><span>${task}…</span>
        <${Btn} size="s" icon="stop" onClick=${cancel}>停止</${Btn}></div>`}
      ${!busy&&(error||result)&&html`<div class=${error?'im-warning':''} role=${error?'alert':'status'}>
        <span>${error||result}</span>
        <${IconBtn} n="x" size="s" label="關閉提示" onClick=${()=>{warn('');info('');}}/>
      </div>`}
    </div>
  </div>`;
}
