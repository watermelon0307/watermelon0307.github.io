import {html,useEffect,useRef,useState,useMemo} from '../../core/lib.mjs';
import {Btn,IconBtn,Input,Select,Field,sheet,download,copyText,toast} from '../../core/ui.mjs';
import {settings} from '../../core/settings.mjs';
import {useDictation,canListen,canSpeak,speak,stopSpeak,speaking,LANGS} from '../../core/speech.mjs';
import {activeCue,clock,correctedTime,shiftTimes,secondsFor,canExport,asCaptions,asNotes,hasTime,plain,safeName,TEXT_LIMIT} from './transcript.mjs';

const PAGE=40;
function TimeEditor({rows,i,commit,close,at}){
  const decimal=n=>Number.isFinite(n)?String(Math.round(n*1000)/1000):'';
  const row=rows[i],[from,start]=useState(decimal(row.t)),[to,end]=useState(decimal(row.end));
  let value,error;
  try{value=correctedTime(rows,i,from,to);}catch(e){error=e.message;}
  function input(label,v,update){
    return html`<${Field} label=${label} end=${Number.isFinite(at)&&html`
      <${Btn} kind="plain" size="s" onClick=${()=>update(decimal(at))}>用播放位置</${Btn}>`}>
      <${Input} aria-label=${label} inputmode="decimal" value=${v} onInput=${update} maxlength="18" />
    </${Field}>`;
  }
  return html`<div class="cz-form">
    <p translate="no" class="cz-dim">${row.text.slice(0,160)}</p>
    ${input('開始秒數',from,start)}
    ${input('結束秒數',to,end)}
    ${error?html`<span role="alert">${error}</span>`:html`
      <span role="status" translate="no">${clock(value.t,true)} → ${clock(value.end,true)}</span>`}
    <footer class="cz-out-f">
      <${Btn} onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" disabled=${!value} onClick=${()=>{if(value){close();commit(value);}}}>套用時間</${Btn}>
    </footer>
  </div>`;
}

function ShiftEditor({rows,commit,close}){
  const [amount,set]=useState(''),[direction,choose]=useState(1);
  const {value,error}=useMemo(()=>{
    if(!amount.trim())return {};
    try{return {value:shiftTimes(rows,amount,direction)};}
    catch(e){return {error:e.message};}
  },[rows,amount,direction]);
  const range=data=>clock(data[0].t,true)+' → '+clock(secondsFor(data),true);
  return html`<div class="cz-form">
    <p class="cz-dim">所有字幕一起移動，音檔和標記位置不變。</p>
    <div class="vs-line">
      ${[[1,'延後'],[-1,'提前']].map(([n,label])=>html`<${Btn} kind=${direction===n?'primary':'soft'}
        aria-pressed=${direction===n} onClick=${()=>choose(n)}>${label}</${Btn}>`)}
    </div>
    <${Field} label="移動秒數">
      <${Input} aria-label="移動秒數" inputmode="decimal" placeholder="0.500" value=${amount} onInput=${set} maxlength="12" />
    </${Field}>
    <div><small>原始時間</small><div translate="no">${range(rows)}</div></div>
    ${error?html`<span role="alert">${error}</span>`:value&&html`
      <div role="status"><small>調整後</small><div translate="no">${range(value)}</div></div>`}
    <footer class="cz-out-f">
      <${Btn} onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" disabled=${!value} onClick=${()=>{if(value){close();commit(value);}}}>套用時間</${Btn}>
    </footer>
  </div>`;
}

function Cues({rows,onEdit,adjust,undo,time,seek,disabled,length}){
  const [filter,set]=useState(''),[page,go]=useState(0);
  const needle=filter.trim().toLowerCase();
  // 改掉關鍵字時保留正在輸入的這一列，否則會在第一個字就失去焦點。
  const [editing,keep]=useState(-1);
  const matches=useMemo(()=>{
    const result=[];
    for(let i=0;i<rows.length;i++)if(!needle||i===editing||rows[i].text.toLowerCase().includes(needle))result.push(i);
    return result;
  },[rows,needle,editing]);
  const pages=Math.ceil(matches.length/PAGE), current=Math.max(0,Math.min(page,pages-1));
  const k=activeCue(rows,time),ref=useRef(null);
  function locate(){
    set('');go(Math.floor(k/PAGE));
    requestAnimationFrame(()=>ref.current?.querySelector('[data-cue="'+k+'"]')?.scrollIntoView({block:'nearest'}));
  }
  return html`<div class="vs-cues" ref=${ref}>
    <div class="vs-line">
      <${Input} icon="magnifying-glass" aria-label="搜尋逐字稿" placeholder="搜尋逐字稿" clear value=${filter} onFocus=${()=>keep(-1)} onInput=${v=>{keep(-1);set(v);go(0);}}/>
      <small>${matches.length} / ${rows.length}</small>
      ${rows.every(hasTime)&&html`<${Btn} size="s" disabled=${disabled}
        onClick=${e=>adjust(null,e.currentTarget)}>整份校時</${Btn}>`}
      ${undo&&html`<${Btn} size="s" disabled=${disabled} onClick=${undo}>撤銷校時</${Btn}>`}
      ${seek&&k>=0&&html`<${Btn} size="s" onClick=${locate}>目前這句</${Btn}>`}
    </div>
    ${!matches.length&&html`<small>沒有相符的文字</small>`}
    <div class="vs-cue-list">
      ${matches.slice(current*PAGE,(current+1)*PAGE).map(i=>html`
        <div key=${i} data-cue=${i} aria-current=${seek&&k===i?'true':undefined}>
          <button type="button" class="vs-seek" disabled=${!seek||!hasTime(rows[i])} onClick=${()=>seek(rows[i].t)}>
            ${hasTime(rows[i])?clock(rows[i].t,true):'—'}</button>
          <${IconBtn} n="clock" size="s" label=${'調整字幕時間 '+(i+1)} disabled=${disabled}
            onClick=${e=>adjust(i,e.currentTarget)} />
          <textarea aria-label=${'字幕 '+(i+1)} translate="no" rows="2" disabled=${disabled}
            maxLength=${Math.max(0,TEXT_LIMIT-length+rows[i].text.length)} onFocus=${()=>keep(i)}
            value=${rows[i].text} onInput=${e=>onEdit(i,e.currentTarget.value)} />
        </div>`)}
    </div>
    ${pages>1&&html`<div class="vs-line">
      <${Btn} size="s" disabled=${!current} onClick=${()=>go(current-1)}>上一頁</${Btn}>
      <small>${current+1} / ${pages}</small>
      <${Btn} size="s" disabled=${current>=pages-1} onClick=${()=>go(current+1)}>下一頁</${Btn}>
    </div>`}
  </div>`;
}

export function Transcript({room,time,player,seek,busy,setHearing,report,upload,readingLang,setLang}){
  const {file,rows}=room.data.value;
  const {text,timed,raw}=useMemo(()=>({text:plain(rows),timed:rows.some(hasTime),raw:rows.map(r=>r.text).join('\n')}),[rows]);
  const local=settings.get('ai.localOnly',false);
  const prefix=useRef('');
  const speakId='voice:'+room.id, reading=speaking.value?.id===speakId;
  function quiet(){if(speaking.peek()?.id===speakId)stopSpeak();}
  const change=rows=>{
    quiet();
    room.change({rows,outline:null});
  };
  // 校時不改內容，保留本機整理結果和已核對的項目。撤銷只還原時間，不覆寫剛輸入的字。
  const before=useRef(null);
  const retime=next=>{
    const data=room.data.peek();
    if(!room.live()||data.rows!==rows||busy)return;
    room.change({rows:next,review:data.review});
  };
  const undo=before.current?.version===room.version&&before.current.rows.length===rows.length&&(()=>{
    const saved=before.current.rows;
    before.current=null;
    retime(rows.map((r,i)=>({...r,t:saved[i].t,end:saved[i].end})));
  });
  function adjust(i,trigger){
    quiet();
    const el=player.current;
    el?.pause();
    const at=el?.readyState?el.currentTime:null;
    const commit=value=>{
      if(!trigger.isConnected||!room.live()||room.data.peek().rows!==rows)return;
      before.current={version:room.version,rows:rows.map(({t,end})=>({t,end}))};
      retime(i===null?value:rows.map((r,k)=>k===i?value:r));
    };
    if(i===null)return sheet(({close})=>html`<${ShiftEditor} rows=${rows} commit=${commit} close=${close}/>`,
      {title:'整份校時',size:'s'});
    sheet(({close})=>html`<${TimeEditor} rows=${rows} i=${i} at=${at} commit=${commit} close=${close}/>`,
      {title:'調整字幕時間 '+(i+1),size:'s'});
  }
  const put=value=>change(value?[{text:value}]:[]);
  const {mic,talk,cancelDictation}=useDictation('studio',value=>{
    const next=[prefix.current,value].filter(Boolean).join('\n');
    if(next.length>TEXT_LIMIT){report('文字超過 50 萬字，請先分段。');return;}
    put(next);
  },e=>report(e.message));
  useEffect(()=>setHearing(!!mic),[mic]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden){cancelDictation();quiet();}};
    document.addEventListener('visibilitychange',hide);
    return ()=>{quiet();document.removeEventListener('visibilitychange',hide);};
  },[room]);
  function dictate(){
    if(!mic){prefix.current=raw;player.current?.pause();quiet();report('');}
    return talk();
  }
  async function read(){
    if(reading)return quiet();
    player.current?.pause();
    report('');
    try{await speak(text,{id:speakId});}
    catch(e){if(room.live())report(e.message);}
  }
  return html`<section class="vs-card vs-transcript">
    <div class="vs-title">
      <b>逐字稿</b>
      <div class="vs-line">
        ${canSpeak()&&text&&html`<${IconBtn} n=${reading?'square':'volume-2'} label=${reading?'停止朗讀':'朗讀'}
          disabled=${!reading&&(busy||!!mic)} onClick=${read}/>`}
        <${Btn} icon="captions" size="s" disabled=${busy||!!mic} onClick=${upload}>匯入字幕或文字</${Btn}>
      </div>
    </div>
    ${timed?html`<${Cues} key=${room.version} rows=${rows} length=${raw.length} adjust=${adjust} undo=${undo} time=${time} seek=${file?seek:null} disabled=${busy}
      onEdit=${(i,text)=>change(rows.map((r,k)=>k===i?{...r,text}:r))}/>`:
      html`<textarea translate="no" aria-label="逐字稿" value=${raw} maxLength=${TEXT_LIMIT} rows="7" disabled=${busy}
        placeholder="貼上文字，或用聽寫記下想法…" onInput=${e=>{cancelDictation();put(e.currentTarget.value);}} />`}
    ${!timed&&canListen()&&html`<div class="vs-line">
      <${Btn} icon=${mic?'square':'mic'} disabled=${busy&&!mic} onClick=${dictate}>
        ${mic==='waiting'?'取消聽寫':mic?'說完了':'開始聽寫'}</${Btn}>
      <${Select} value=${readingLang} label="說話語言" size="s" disabled=${busy||!!mic}
        options=${LANGS.map(([v,label])=>({v,label}))} onChange=${setLang}/>
    </div>`}
    ${((!timed&&canListen())||canSpeak()&&text)&&html`<small>${local?'純本機模式只使用裝置語音。':'瀏覽器可能使用線上語音服務。'}</small>`}
  </section>`;
}

export function Output({room,busy,summarize,save,translate,arrange,review,tasks}){
  const data=room.data.value,{rows,title,outline,marks}=data;
  const {text,ready}=useMemo(()=>({text:plain(rows),ready:canExport(rows)}),[rows]),base=safeName(title);
  const brief=useMemo(()=>text.length<=2000&&text.split('\n',33).length<=32,[text]);
  function preview(kind,label,source){
    const state=data.review?.[kind];
    return html`<${Btn} size="s" disabled=${busy} icon="list-checks" onClick=${()=>review(kind,source)}>
      ${state?.done?'重新整理清單':state?'繼續整理':label}</${Btn}>`;
  }
  const copy=async()=>{
    try{await copyText(text);toast('已複製文字');}catch(e){toast(e.message,{tone:'warn'});}
  };
  function exportText(source,suffix,type){
    download(source,base+'.'+suffix,type);
    room.change({textPending:false,...(suffix==='md'&&{marksPending:false})});
  }
  if(!text&&!marks.length)return null;
  return html`<section class="vs-card vs-output">
    <div class="vs-title"><b>整理與匯出</b>
      <div class="vs-line">
        ${text&&html`<${Btn} disabled=${busy} size="s" icon="highlighter" onClick=${summarize}>本機整理</${Btn}>`}
        ${text&&brief&&review&&preview('lines','分行整理',text)}
      </div>
    </div>
    ${outline&&html`<div class="vs-summary" role="status">
      ${outline.short&&!outline.points.length&&html`<small>內容簡短，保留原文即可。</small>`}
      ${outline.partial&&html`<small>僅整理前 5 萬字。</small>`}
      ${outline.points.length>0&&html`<b>重點</b><ul>${outline.points.map(t=>html`<li translate="no">${t}</li>`)}</ul>`}
      ${outline.tasks.length>0&&html`<b>待辦建議</b><ul>${outline.tasks.map(t=>html`<li translate="no">${t}</li>`)}</ul>
        ${!brief&&review&&tasks&&preview('tasks','核對待辦',outline.tasks.map(t=>'待辦 '+t).join('\n'))}`}
    </div>`}
    <div class="vs-line">
      ${save&&html`<${Btn} kind="primary" icon="note-pencil" disabled=${busy} onClick=${save}>存成筆記</${Btn}>`}
      ${text&&arrange&&html`<${Btn} icon="file-text" disabled=${busy} onClick=${arrange}>整理逐字稿</${Btn}>`}
      ${text&&translate&&html`<${Btn} icon="translate" disabled=${busy} onClick=${translate}>雙語翻譯</${Btn}>`}
      ${text&&html`<${Btn} disabled=${busy} icon="copy" onClick=${copy}>複製文字</${Btn}>`}
    </div>
    <div class="vs-line">
      ${text&&html`<${Btn} size="s" disabled=${busy} onClick=${()=>exportText(text,'txt','text/plain;charset=utf-8')}>TXT</${Btn}>`}
      <${Btn} size="s" disabled=${busy} onClick=${()=>exportText(asNotes(data),'md','text/markdown;charset=utf-8')}>Markdown</${Btn}>
      ${ready&&['srt','vtt'].map(type=>html`<${Btn} size="s" disabled=${busy}
        onClick=${()=>exportText(asCaptions(rows,type),type,type==='srt'?'application/x-subrip':'text/vtt') }>${type.toUpperCase()}</${Btn}>`)}
    </div>
    ${(!ready||data.file)&&html`<small>${ready?'點選時間可跳到音檔中的位置。':'字幕匯出需要每句的文字和起訖時間。'}</small>`}
  </section>`;
}
