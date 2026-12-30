import {html,useState,useRef,useMemo,useLayoutEffect,useEffect} from '../../core/lib.mjs';
import {Page,Btn,Icon,IconBtn,confirm,pickFiles,sheet,hasLayer,inField} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {usePane} from '../../core/router.mjs';
import {draftKey} from '../../core/workspace.mjs';
import {isOn} from '../../core/registry.mjs';
import {sessionFor,leave,blank} from './draft.mjs';
import {LIMIT,selected} from './model.mjs';
import {photo} from './image.mjs';
import {screenshot} from '../chat/media.mjs';
import {style} from './editor.mjs';
import {operations} from './actions.mjs';
import {Intake,Board} from './board.mjs';
import {Film} from './film.mjs';
import {Words,Export} from './controls.mjs';

export default function Scan(){
  const pane=usePane(),id=draftKey(pane),owner=me.value.id;
  const room=useMemo(()=>sessionFor(id,owner),[id,owner]);
  return html`<${Page} title="影像工作室" class="im-page">
    <${Studio} room=${room} key=${JSON.stringify([id,owner])} pane=${pane}/>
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
  },{title:'影像工作室',size:'l',icon:'scan'});
  try{return await modal.done;}finally{leave(room,true);}
}

function Studio({room,pane,initial,goal,limit,active=()=>true,done}){
  const player=useRef(null),mounted=useRef(true),first=useRef(true),root=useRef(null);
  const [task,wait]=useState(''),[result,info]=useState(''),[error,warn]=useState('');
  const {pages,current,removed,clip}=room.data.value;
  const page=pages.find(p=>p.id===current)||pages[0],n=selected(pages).length;
  const busy=!!task,full=pages.length>=LIMIT,empty=!pages.length&&!clip;
  const share=!!navigator.mediaDevices?.getDisplayMedia;
  const usable=()=>mounted.current&&room.live()&&isOn('scan')&&active();
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;leave(room,!!goal);};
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
    if(key==='screen'){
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
  function drop(e){
    e.preventDefault();e.stopPropagation();
    const files=[...(e.dataTransfer?.files||[])];
    if(!busy&&files.length)ingest(files);
  }
  function paste(e){
    if(e.defaultPrevented||inField(e.target)||!usable()||!goal&&hasLayer())return;
    const files=[...(e.clipboardData?.files||[])];
    if(!files.length||busy)return;
    e.preventDefault();e.stopPropagation();ingest(files);
  }
  useLayoutEffect(()=>{
    if(pane?.id!=='main'||goal)return;
    // 直接開啟後，瀏覽器可能仍將貼上送給 body。只交給主畫面，避免並排或對話窗重複接收。
    const pasteHere=e=>{
      if(e.target===document.body||e.target===document.documentElement||e.target===document)paste(e);
    };
    document.addEventListener('paste',pasteHere);
    return ()=>document.removeEventListener('paste',pasteHere);
  },[room,busy,goal,pane?.id]);
  const clear=()=>run('清空工作室',async live=>{
    if(!await confirm({title:'清空工作室？',text:'會清除這裡的畫面、影片和文字。已儲存的筆記與原始檔案會保留。',ok:'清空',danger:true}))return;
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
        <${Intake} empty=${empty} share=${share} full=${full} busy=${busy} open=${open}/>
        ${full&&html`<small>已加入 24 張，請先匯出一部分。</small>`}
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
        ${!goal&&empty&&html`<section class="im-guide">
          <div><${Icon} n="shield-check" size=${22}/><div><b>先在裝置處理</b>
            <small>離線也可校對，AI 看圖前會先確認。</small></div></div>
          <div><${Icon} n="eye-off" size=${22}/><div><b>只保留需要的部分</b>
            <small>遮蔽會產生新圖，原檔保持不變。</small></div></div>
        </section>`}
      </div>
      ${page&&goal!=='images'&&html`<div class="im-column">
        <${Words} room=${room} page=${page} run=${run} busy=${busy} pane=${pane} standalone=${!goal}/>
        <${Export} room=${room} busy=${busy} goal=${goal} deliver=${deliver} reviewList=${reviewList}/>
      </div>`}
    </div>
    <div class="im-tray">
      <small>${goal?'離開視窗後，這裡的暫存內容會清除。':'重新整理或離開 15 分鐘後清除暫存，請先儲存。'}</small>
      ${(!empty||removed)&&html`<${Btn} disabled=${busy} kind="ghost" size="s" icon="trash" onClick=${clear}>清空工作室</${Btn}>`}
    </div>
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
