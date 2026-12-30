import {html,useEffect,useLayoutEffect,useRef,useState,useMemo} from '../../core/lib.mjs';
import {Btn,IconBtn,Input,Check,Search,pickFiles} from '../../core/ui.mjs';
import {clock,activeCue,rowsOf} from '../voice/transcript.mjs';
import {seek,sampleVideo} from '../chat/media.mjs';
import {position,samples,LIMIT,captionAt} from './model.mjs';
import {editCaption,saveCaptions} from './captions.mjs';
import {still} from './image.mjs';

// 播放進度與區間只跟著這次開啟的本機影片，清除或更換後不沿用。回到畫面不自動播放。
const positions=new WeakMap();

function Steps({time,duration,jump,disabled}){
  const [value,set]=useState('');
  const go=()=>{if(value.trim())jump(position(value));};
  return html`<details class="im-stepper">
    <summary>精確定位</summary>
    <div class="im-step-line">
      <${Input} value=${value} onInput=${set} placeholder="01:23.500" aria-label="秒數或時間碼" disabled=${disabled}
        onKeyDown=${e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go();}}}/>
      <${Btn} disabled=${disabled||!value.trim()} onClick=${go}>前往</${Btn}>
    </div>
    <div class="im-line">
      <${Btn} icon="caret-left" size="s" disabled=${disabled||!time} onClick=${()=>jump(Math.max(0,time-.1))}>−0.1 s</${Btn}>
      <${Btn} icon="caret-right" size="s" disabled=${disabled||time>=duration} onClick=${()=>jump(Math.min(duration,time+.1))}>+0.1 s</${Btn}>
      <small>可輸入秒數或時間碼。</small>
    </div>
  </details>`;
}

function Cues({cues,time,jump,duration,busy,edit}){
  const [term,set]=useState(''),[limit,show]=useState(40);
  const matches=useMemo(()=>{
    const word=term.trim().toLowerCase();
    return cues.filter(c=>!word||c.text.toLowerCase().includes(word));
  },[term,cues]);
  const idx=activeCue(cues,time);
  return html`<details class="im-cues">
    <summary>查看字幕 · ${cues.length} 段</summary>
    <${Search} value=${term} placeholder="搜尋字幕" aria-label="搜尋字幕" onInput=${v=>{set(v);show(40);}}/>
    <div>
      ${matches.slice(0,limit).map((c,i)=>html`<div class="im-row" key=${i}><button class="im-cue" type="button" disabled=${busy||c.t>=duration}
        aria-current=${c===cues[idx]?'true':undefined} onClick=${()=>jump(c.t)}>
        <time>${clock(c.t,Math.round(c.t*1000)%1000!==0)}</time><span translate="no">${c.text}</span>
      </button><${IconBtn} n="pencil" label="編輯字幕" disabled=${busy} onClick=${()=>edit(cues.indexOf(c))}/></div>`)}
      ${!matches.length&&html`<small>沒有相符的字幕。</small>`}
      ${matches.length>limit&&html`<${Btn} onClick=${()=>show(limit+40)}>更多字幕</${Btn}>`}
    </div>
  </details>`;
}

export function Film({room,run,busy,append,player,remove}){
  const {clip,cues,pages}=room.data.value;
  const resume=useRef(positions.get(clip)||{}).current;
  const [loaded,ready]=useState(false),[failure,error]=useState(''),[time,mark]=useState(0),[duration,length]=useState(0);
  const [count,setCount]=useState(resume.count??6),[start,from]=useState(resume.start||''),[stop,to]=useState(resume.stop||''),[include,link]=useState(false);
  const mounted=useRef(true),range=useRef(),restore=useRef(true);
  range.current={count,start,stop};
  const disabled=busy||!loaded||!!failure;
  const current=captionAt(cues,time);
  const left=LIMIT-pages.length;
  useLayoutEffect(()=>{
    const video=player.current;
    const url=URL.createObjectURL(clip.file);
    mounted.current=true;
    video.muted=true;
    video.src=url;
    const quiet=()=>{if(document.hidden)video.pause();};
    document.addEventListener('visibilitychange',quiet);
    return ()=>{
      positions.set(clip,{...range.current,time:video.currentTime});
      mounted.current=false;
      document.removeEventListener('visibilitychange',quiet);
      video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
    };
  },[clip.file]);
  useEffect(()=>{if(busy)player.current?.pause();},[busy]);
  function metadata(){
    const d=player.current?.duration;
    if(!Number.isFinite(d)||d<=0)return;
    if(restore.current){
      restore.current=false;
      if(resume.time>0&&resume.time<d){
        try{player.current.currentTime=resume.time;}catch{/* 裝置不支援定位時保留原播放位置 */}
      }
    }
    length(d);
  }
  function check(){
    const v=player.current;
    if(!v?.videoWidth||!Number.isFinite(v.duration)||v.duration<=0){
      error('讀不到影片長度或畫面，請改用其他檔案。');return;
    }
    metadata();ready(true);
  }
  function refresh(){
    if(mounted.current&&player.current)mark(player.current.currentTime||0);
  }
  function jump(t){
    if(!disabled)run('定位畫面',async live=>{
      await seek(player.current,t,live);
      if(live())refresh();
    });
  }
  function edit(index=-1){
    if(disabled)return;
    run(index<0?'新增字幕':'編輯字幕',async(live,signal)=>{
      const at=player.current?.currentTime??time;
      const next=await editCaption({rows:cues,index,at,end:duration,live,signal});
      if(!live()||!next||room.data.peek().cues!==cues)return;
      room.update({cues:next,dirty:true});
      if(!next.length)link(false);
    });
  }
  function subtitle(){
    if(busy)return;
    pickFiles({accept:'.srt,.vtt,text/vtt'}).then(([file])=>{
      if(!file||!mounted.current)return;
      run('讀取字幕',async live=>{
        if(file.size>2400000)throw Error('字幕檔太長，請分段匯入。');
        const next=rowsOf(await file.text());
        if(live()){room.update({cues:next});link(false);}
      });
    });
  }
  function capture(batch){
    if(disabled)return;
    run(batch?'擷取分鏡':'擷取畫面',async(live,signal,progress)=>{
      const back=player.current.currentTime;
      const times=batch?samples(duration,count,start.trim()?Number(start):0,stop.trim()?Number(stop):duration):[back];
      if(times.length>left)throw Error('剩下 '+left+' 個位置，請減少擷取張數。');
      const pictures=[];
      await sampleVideo(clip.file,live,async video=>{
        for(const t of times){
          if(!live())return;
          progress('擷取畫面 '+(pictures.length+1)+' / '+times.length);
          await seek(video,t,live);
          if(!live())return;
          const at=video.currentTime;
          const page=await still(video,clip.name,at);
          if(!live())return;
          pictures.push({...page,clip:clip.id,video:clip.number,text:include?captionAt(cues,at):''});
        }
      });
      if(live())await append(pictures,live);
    });
  }
  const limit=duration?Math.floor(duration*1000)/1000:0;
  const edge=(label,value,change,placeholder)=>html`<label>
    <span>${label}</span>
    <${Input} value=${value} type="number" inputmode="decimal" min="0" max=${limit} step=".001"
      disabled=${busy} placeholder=${placeholder} aria-label=${label} onInput=${change}/>
    <${Btn} size="s" kind="ghost" disabled=${disabled} onClick=${()=>change(String(Math.floor(time*1000)/1000))}>用目前時間</${Btn}>
  </label>`;
  return html`<section class="im-card im-film" aria-label="影片時間軸">
    <div class="im-title"><b><span>${clip.name}</span> · V${clip.number}</b>
      <${IconBtn} label="關閉影片" n="x" disabled=${busy} onClick=${remove}/></div>
    <video ref=${player} playsinline muted controls=${!busy} preload="auto" aria-label="本機影片"
      onLoadedMetadata=${metadata} onLoadedData=${check} onTimeUpdate=${refresh} onSeeked=${refresh}
      onError=${()=>{if(mounted.current)error('這個瀏覽器無法播放，請改用 MP4、截圖或字幕。');}}/>
    ${failure?html`<small role="alert">${failure}</small>`:html`
      <div class="im-title"><time>${clock(time,true)} / ${clock(duration)}</time>
        <${Btn} size="s" icon="camera" kind="primary" disabled=${disabled||!left} onClick=${()=>capture(false)}>擷取這一格</${Btn}></div>
      <${Steps} time=${time} duration=${duration} jump=${jump} disabled=${disabled}/>
      ${current&&html`<div class="im-current" lang="" translate="no" data-private>${current}</div>`}
      <div class="im-line">
        <${Btn} size="s" icon="subtitles" disabled=${disabled} onClick=${subtitle}>${cues.length?'更換字幕':'匯入字幕'}</${Btn}>
        ${cues.length?html`<${Check} label="擷取時帶入字幕" on=${include} disabled=${busy} onChange=${link}/>
          <span>擷取時帶入字幕</span>
          <${IconBtn} n="x" label="移除字幕" disabled=${busy} onClick=${()=>{room.update({cues:[]});link(false);}}/>`:html`<small>SRT / WebVTT</small>`}
      </div>
      <div class="im-line">
        <${Btn} size="s" icon="plus" disabled=${disabled} onClick=${()=>edit()}>新增字幕</${Btn}>
        ${!!cues.length&&['srt','vtt'].map(type=>html`<${Btn} size="s" disabled=${busy} icon="download"
          onClick=${()=>saveCaptions(cues,type)}>${type.toUpperCase()}</${Btn}>`)}
      </div>
      ${!!cues.length&&html`<${Cues} edit=${edit} cues=${cues} time=${time} jump=${jump} duration=${duration} busy=${disabled}/>`}
      <details class="im-batch"><summary>批次擷取</summary>
        <div class="im-pair">${edge('開始秒數',start,from,'0')}${edge('結束秒數',stop,to,String(limit))}</div>
        <div class="im-title"><label><span>張數</span> <input class="im-count" aria-label="擷取張數" type="number" min="1" max="6"
          disabled=${busy} value=${count} onInput=${e=>setCount(Number(e.currentTarget.value))}/></label>
          <${Btn} icon="film-strip" disabled=${disabled||!left} onClick=${()=>capture(true)}>平均擷取</${Btn}></div>
        <small>每次一到六張。留空會使用整段影片，現在還能放 ${left} 張。</small>
      </details>
    `}
  </section>`;
}
