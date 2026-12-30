import {html,useLayoutEffect,useEffect,useState,useRef} from '../../core/lib.mjs';
import {Btn,IconBtn,Face,Input,download,Select} from '../../core/ui.mjs';
import {speaking,stopSpeak} from '../../core/speech.mjs';
import {startRecording,canRecord} from './recorder.mjs';
import {MAX_AUDIO} from '../../ai/audio.mjs';
import {clock} from './transcript.mjs';

function Watch({room,phase}){
  const [,tick]=useState(0);
  useEffect(()=>{
    if(phase!=='recording')return;
    const t=setInterval(()=>tick(x=>x+1),250);
    return ()=>clearInterval(t);
  },[phase]);
  return html`<time class="vs-clock">${clock(room.recording?.elapsed()||0)}</time>`;
}

function MarkerList({marks,change,seek,disabled}){
  if(!marks.length)return null;
  const patch=(idx,text)=>change(marks.map((m,i)=>idx===i?{...m,text}:m));
  return html`<div class="vs-markers">
    <b>時間標記</b>
    ${marks.map((m,i)=>html`<div key=${m.id}>
      <button type="button" disabled=${!seek} onClick=${()=>seek(m.t)}>${clock(m.t,Math.round(m.t*1000)%1000!==0)}</button>
      <${Input} aria-label=${'標記 '+(i+1)} placeholder="寫下重點" value=${m.text} disabled=${disabled}
        onInput=${v=>patch(i,v)} />
      <${IconBtn} n="x" label=${'移除標記 '+(i+1)} disabled=${disabled} onClick=${()=>change(marks.filter((_,k)=>k!==i))}/>
    </div>`)}
  </div>`;
}

export function Sound({room,state,report,disabled,player,time,position,seek,reset,upload,reading}){
  const {file,seconds,marks}=room.data.value;
  const {phase,canPause}=state||{};
  const live=useRef(true);
  const [failed,fail]=useState(false),[rate,speed]=useState(1);
  useLayoutEffect(()=>{
    live.current=true;
    const hide=()=>{room.recording?.stop();player.current?.pause();};
    const check=()=>{if(document.hidden)hide();};
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pagehide',hide);
    return ()=>{
      live.current=false;
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('pagehide',hide);
    };
  },[room]);
  useLayoutEffect(()=>{
    fail(false);position(0);
    if(!file)return;
    const el=player.current,url=URL.createObjectURL(file);
    el.src=url;
    el.playbackRate=rate;
    return ()=>{
      el.pause();el.removeAttribute('src');el.load();
      URL.revokeObjectURL(url);
    };
  },[file]);
  function record(){
    if(disabled||room.recording||file||!room.live())return;
    report('');
    if(speaking.peek())stopSpeak();
    try{
      const job=startRecording({setState:s=>{if(room.live())room.state.value=s;},limit:MAX_AUDIO});
      room.recording=job;
      job.done.then(r=>{
        if(!r||!room.live())return;
        room.change({file:r.file,seconds:r.seconds,recorded:true,audioPending:true});
        if(r.limitHit&&live.current)report('錄音已達轉文字容量，請先下載音檔。');
      }).catch(e=>{
        if(room.live()){
          room.change({marks:[]});
          if(live.current)report(e.message);
        }
      }).finally(()=>{
        if(room.recording===job){room.recording=null;room.state.value=null;}
      });
    }catch(e){report(e.message);}
  }
  function mark(){
    if(disabled)return;
    const t=room.recording?.elapsed()??(failed?time:player.current?.currentTime);
    if(!Number.isFinite(t))return;
    const m={id:++room.serial,t,text:''};
    room.change({marks:[...marks,m].sort((a,b)=>a.t-b.t)});
  }
  const label={waiting:'等待麥克風授權',recording:'錄音中',paused:'已暫停',stopping:'正在結束錄音'};
  return html`<section class="vs-card vs-sound">
    ${file?html`
      <div class="vs-title">
        <b translate="no">${file.name}</b>
        <small>${file.size<1024?file.size+' B':file.size<1048576?Math.ceil(file.size/1024)+' KB':(file.size/1048576).toFixed(2)+' MB'}</small>
        <${IconBtn} n="x" label="移除音檔" disabled=${disabled} onClick=${reset}/>
      </div>
      <audio aria-label="錄音播放" controls preload="metadata" ref=${player}
        onPlay=${()=>{if(speaking.peek()?.id==='voice:'+room.id)stopSpeak();}}
        onLoadedMetadata=${e=>{e.currentTarget.playbackRate=rate;}}
        onTimeUpdate=${e=>position(e.currentTarget.currentTime)} onError=${()=>fail(true)} />
      ${failed&&html`<small role="alert">無法播放，請檢查音訊輸出或檔案格式。仍可下載原檔。</small>`}
      <div class="vs-line">
        ${seconds>0&&html`<small>${clock(seconds)}</small>`}
        <${Select} size="s" label="播放速度" value=${rate}
          options=${[.5,.75,1,1.25,1.5,2].map(v=>({v,label:v+'×'}))}
          onChange=${n=>{speed(n);player.current.playbackRate=n;}} />
        <${Btn} size="s" icon="flag" disabled=${disabled} onClick=${mark}>加標記</${Btn}>
        <${Btn} size="s" icon="download" onClick=${()=>{download(file,file.name);room.change({audioPending:false});}}>下載音檔</${Btn}>
      </div>
      ${reading}`
      :html`
      <div class="vs-timer" data-phase=${phase||'idle'}>
        <${Face} size=${64} mood=${phase==='recording'?'listen':'idle'} />
        <div>
          <b role="status">${phase?label[phase]:'錄音筆'}</b>
          <${Watch} room=${room} phase=${phase}/>
        </div>
      </div>
      <div class="vs-line">
        ${!phase?html`
          ${canRecord()&&html`<${Btn} kind="primary" icon="mic" disabled=${disabled} onClick=${record}>開始錄音</${Btn}>`}
          <${Btn} icon="upload" disabled=${disabled} onClick=${upload}>匯入音檔</${Btn}>`
          :html`
          <${Btn} kind="primary" icon="square" disabled=${phase==='stopping'} onClick=${()=>room.recording?.stop()}>
            ${phase==='waiting'?'取消錄音':'完成錄音'}</${Btn}>
          ${['recording','paused'].includes(phase)&&html`
            ${canPause&&html`<${Btn} icon=${phase==='paused'?'play':'pause'} onClick=${()=>room.recording?.pause()}>
              ${phase==='paused'?'繼續錄音':'暫停'}</${Btn}>`}
            <${Btn} icon="flag" onClick=${mark}>加標記</${Btn}>`}`}
      </div>
      <small>${canRecord()?'錄音前請先取得同意。離開頁面或切到背景會停止錄音。':'這個瀏覽器無法錄音，可以匯入音檔或字幕。'}</small>`}
    <${MarkerList} marks=${marks} change=${marks=>room.change({marks})} disabled=${disabled} seek=${file?seek:null}/>
  </section>`;
}
