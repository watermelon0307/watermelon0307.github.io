import {html,useLayoutEffect,useMemo,useRef,useState} from '../../core/lib.mjs';
import {Page,Btn,IconBtn,Input,toast,confirm,pickFiles} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {settings} from '../../core/settings.mjs';
import {draftKey} from '../../core/workspace.mjs';
import {usePane} from '../../core/router.mjs';
import {store} from '../../core/store.mjs';
import {nowISO} from '../../core/time.mjs';
import {isOn} from '../../core/registry.mjs';
import {speaking,stopSpeak} from '../../core/speech.mjs';
import {readState,areaOf} from '../../core/privacy.mjs';
import {transcriber,transcribe,MAX_AUDIO} from '../../ai/audio.mjs';
import {consent} from '../chat/media.mjs';
import {roomFor,blank,leave} from './draft.mjs';
import {Sound} from './player.mjs';
import {Transcript,Output} from './editor.mjs';
import {highlights,plain,safeName,rowsOf,asNotes,asCaptions,canExport,TEXT_LIMIT} from './transcript.mjs';

const audioTypes='audio/*,.m4a,.aac,.mp3,.wav,.ogg,.flac,.webm,.opus';
const textTypes='.srt,.vtt,.txt,.md,text/plain,text/vtt';
const replace=(title,text)=>confirm({title,text,ok:'替換',danger:true});

export default function Voice(){
  const pane=usePane(),id=draftKey(pane),owner=me.value.id;
  const room=useMemo(()=>roomFor(id,owner),[id,owner]);
  return html`<${Studio} key=${JSON.stringify([id,owner])} room=${room} pane=${pane}/>`;
}
function Studio({room,pane}){
  const data=room.data.value,{title,file,rows,marks}=data,{change}=room;
  const [time,position]=useState(0),[error,report]=useState(''),[task,wait]=useState(''),[hearing,setHearing]=useState(false);
  const [lang,setLang]=settings.use('voice.lang','zh-TW');
  const player=useRef(null),mounted=useRef(true);
  const state=room.state.value, busy=!!task||!!state||hearing;
  const ready=()=>mounted.current&&room.live()&&isOn('voice');
  const provider=transcriber(), off=readState(areaOf('know'))==='off';
  const cancelRead=()=>{if(speaking.peek()?.id==='voice:'+room.id)stopSpeak();};
  const pause=()=>{player.current?.pause();cancelRead();};
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;leave(room);};
  },[room]);

  // 模型、檔案與筆記載入都可能跨過一次導覽。只有發起操作的這一頁可以交付結果。
  async function run(label,fn){
    if(!ready()||room.controller||room.state.peek()||hearing)return;
    const controller=room.controller=new AbortController();
    const live=()=>ready()&&!controller.signal.aborted&&room.controller===controller;
    wait(label);report('');pause();
    try{await fn(live,controller.signal);}
    catch(e){if(live()&&e.name!=='AbortError')report(e.message);}
    finally{
      if(room.controller===controller)room.controller=null;
      if(mounted.current)wait('');
    }
  }
  async function upload(audio){
    if(busy)return;
    const [picked]=await pickFiles({accept:audio?audioTypes:textTypes});
    if(!picked||!ready())return;
    return run('讀取檔案',async live=>{
      if(!picked.size)throw Error('檔案是空的。');
      if(audio){
        if(!/^audio\//.test(picked.type)&&!(/\.(m4a|aac|mp3|wav|ogg|flac|webm|opus)$/i.test(picked.name)))
          throw Error('請選擇音訊檔案。');
        change({file:picked,title:title||safeName(picked.name),recorded:false,audioPending:false,marks:[],seconds:0});
        return;
      }
      if(picked.size>TEXT_LIMIT*4)throw Error('文字超過 50 萬字，請先分段。');
      const text=(await picked.text()).replace(/^\uFEFF/,'').trim();
      if(!live())return;
      if(!text||text.includes('\0'))throw Error('檔案裡沒有文字。');
      if(text.length>TEXT_LIMIT)throw Error('文字超過 50 萬字，請先分段。');
      const next=/\.(srt|vtt)$/i.test(picked.name)||picked.type==='text/vtt'?rowsOf(text):[{text}];
      if(plain(rows)&&!await replace('替換逐字稿？','目前的逐字稿和整理結果會被替換。'))return;
      if(live()){room.version++;change({rows:next,textPending:false,outline:null,title:title||safeName(picked.name)});}
    });
  }
  function convert(){
    return run('轉文字中',async(live,signal)=>{
      if(plain(rows)&&!await replace('重新辨識錄音？','成功後才會替換目前的逐字稿。'))return;
      if(!live())return;
      const output=await transcribe(file,{consent,signal,canSend:()=>live()&&room.data.peek().file===file});
      if(!output||!live())return;
      room.version++;
      const next=output.lines.some(r=>r.end>r.t)?output.lines.slice().sort((a,b)=>a.t-b.t):[{text:output.text}];
      change({rows:next,outline:null,title:title||safeName(file.name)});
    });
  }
  function arrange(){
    return run('準備文字',async live=>{
      const {sendText}=await import('../media/transfer.mjs');
      if(!live()||room.data.peek().rows!==rows)return;
      sendText(pane,'voice',canExport(rows)?asCaptions(rows):plain(rows),safeName(title));
    });
  }
  async function translate(){
    return run('準備翻譯',async live=>{
      const {openText}=await import('../translate/draft.mjs');
      if(!live()||!isOn('translate'))return;
      const timed=canExport(rows);
      openText(pane,'voice',timed?asCaptions(rows):plain(rows),safeName(title)+(timed?'.srt':'.txt'));
    });
  }
  // 清單另存於同一個暫存工作區。部分完成或關閉都不能改掉逐字稿和原有的快速建立草稿。
  const review=(kind,text)=>run('整理中',async(live,signal)=>{
    const pending=data.review?.[kind];
    if(pending?.done&&!await confirm({title:'重新整理這份清單？',text:'已處理過這份清單，重新建立可能造成重複。',ok:'重新整理'}))return;
    const {openCapture}=await import('../../shell/capture.mjs');
    if(!live()||room.data.peek().rows!==rows||kind==='tasks'&&!isOn('tasks'))return;
    const onDraft=(next,done=false)=>{
      if(live()&&room.data.peek().rows===rows)change({review:{...room.data.peek().review,[kind]:{text:next,done}}});
    };
    const draft=pending&&!pending.done?pending.text:text;
    await openCapture({text:draft,list:true,onDraft,signal})?.done;
  });
  const summarize=()=>run('整理中',async live=>{
    const outline=await highlights(plain(rows),nowISO());
    if(live())change({outline});
  });
  const save=()=>run('儲存中',async live=>{
    const [{makeNote},{newBlock}]=await Promise.all([import('../notes/data.mjs'),import('../../fmt/blocks.mjs')]);
    if(!live()||!isOn('notes'))return;
    const blocks=asNotes(data).split(/\n{2,}/).map(content=>newBlock('paragraph',{content}));
    const saved=store.tx('儲存語音筆記',()=>makeNote({title:title.trim()||'語音筆記',blocks,tags:['逐字稿']}));
    change({textPending:false,marksPending:false});
    toast('已存成筆記',{undo:true,action:{label:'打開',run:()=>pane.go('#/notes/'+saved.id)}});
  });
  async function reset(all){
    if(busy)return;
    const ok=await confirm({title:all?'清空工作區？':'移除音檔？',
      text:all?'音檔、標記和未儲存的文字會清除。':'會一併移除時間標記，保留逐字稿。',ok:all?'清空':'移除',danger:true});
    if(!ok||!ready()||data!==room.data.peek())return;
    pause();report('');room.version++;
    change(all?blank():{file:null,recorded:false,audioPending:false,seconds:0,marks:[]});
  }
  const seek=at=>{
    const el=player.current;
    if(!el)return;
    cancelRead();
    if(Number.isFinite(el.duration)&&at>el.duration){report('這個時間已超過音檔長度。');return;}
    // 點時間只移動播放位置。暫停校稿時不主動出聲，播放中則從新位置繼續。
    position(at);report('');
    if(!el.error)try{el.currentTime=at;}catch{report('請先按播放，再試一次。');}
  };
  const reading=file&&html`<div class="vs-convert">
    ${file.size>MAX_AUDIO?html`<small>錄音超過 24 MB，請先分段。</small>`
      :off?html`<small>尚未授權 AI 處理錄音。</small>
        <${Btn} size="s" onClick=${()=>pane.go('#/settings/privacy')}>隱私與安全</${Btn}>`
      :provider?html`
        <${Btn} icon="audio-lines" kind="primary" disabled=${busy} onClick=${convert}>轉成逐字稿</${Btn}>
        <small translate="no">${provider.name} · ${provider.audioModel}</small>`
      :html`
        <small>${settings.get('ai.route',{}).audio==='off'?'已停用錄音轉文字。':
          settings.get('ai.route',{}).audio?'指定的語音服務目前無法使用，請檢查連線設定。':
          '可在模型中心設定語音模型，或直接匯入字幕。'}</small>
        <${Btn} size="s" onClick=${()=>pane.go('#/agents/models')}>模型中心</${Btn}>`}
  </div>`;
  const clearable=file||rows.length||title||marks.length;
  return html`<${Page} title="語音工作室" class="vs-page"
    actions=${clearable?html`<${IconBtn} n="trash" label="清空工作區" disabled=${busy} onClick=${()=>reset(true)}/>`:null}>
    <div class="vs-grid">
      <div class="vs-column">
        <${Input} aria-label="語音筆記標題" placeholder="語音筆記標題" maxlength="120" disabled=${busy}
          value=${title} onInput=${title=>change({title})}/>
        <${Sound} room=${room} state=${state} report=${report} disabled=${!!task||hearing} player=${player}
          time=${time} position=${position} seek=${seek} upload=${()=>upload(true)} reset=${()=>reset(false)} reading=${reading}/>
        <small class="vs-help">暫存於此分頁。重新整理或離開工作室 15 分鐘會清除，請先下載音檔並儲存文字。</small>
      </div>
      <div class="vs-column">
        ${task&&html`<div class="vs-progress" role="status">
          <span>${task}</span>${task==='轉文字中'&&html`<${Btn} size="s" onClick=${()=>room.controller?.abort()}>停止</${Btn}>`}
        </div>`}
        ${error&&html`<p class="vs-error" role="alert">${error}</p>`}
        <${Transcript} room=${room} time=${time} player=${player} seek=${seek} busy=${!!task||!!state}
          setHearing=${setHearing} report=${report} upload=${()=>upload(false)} readingLang=${lang} setLang=${setLang}/>
        <${Output} room=${room} busy=${busy} summarize=${summarize}
          review=${(isOn('tasks')||isOn('calendar')||isOn('ledger'))&&review} tasks=${isOn('tasks')}
          arrange=${isOn('media')&&arrange} save=${isOn('notes')&&save} translate=${isOn('translate')&&translate}/>
      </div>
    </div>
  </${Page}>`;
}
