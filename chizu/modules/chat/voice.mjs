import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, sheet, toast, Toggle, Select, cx } from '../../core/ui.mjs';
import { Face, mascotOn } from '../../core/ui/face.mjs';
import { listen, listening as inputOwner, canListen, canSpeak, speak, stopSpeak, speaking, LANGS } from '../../core/speech.mjs';
import { settings } from '../../core/settings.mjs';
import { current } from './session.mjs';

export function openVoice(s) {
  return sheet(({close}) => html`<${Voice} s=${s} close=${close} />`, { title: '語音對話', size: 's', icon: 'headphones' });
}
const languages = LANGS.map(([v,label]) => ({v,label}));

function Voice({s,close}) {
  const canvas=useRef(), cue=useRef(null), mode=useRef('idle'), captions=useRef(null);
  const token=useRef(0), retrying=useRef(false), mic=useRef(), cancel=useRef(), finishAsked=useRef(false), voiceId=useRef();
  const [phase,update]=useState('idle'), [words,set]=useState(''), [portrait,show]=useState('loading');
  const [phrase,highlight]=useState(null), [draft,edit]=useState(''), [error,warn]=useState('');
  // 連續對話只在這次開啟的面板有效。文字輸入、取消、離開與朗讀中斷都不會重新啟用麥克風。
  const follow=useRef(false), timeout=useRef(), previous=useRef('');
  const [continuous,check]=useState(false);
  const optIn=on=>{follow.current=on;check(on);};
  const [review,setReview]=settings.use('voice.review',false);
  const [lang,setLang]=settings.use('voice.lang','zh-TW');
  const [read,setRead]=settings.use('voice.chatRead',true);
  const local=settings.get('ai.localOnly',false);
  const supported=canListen(), mascot=mascotOn();
  const pending=s.messages.value.at(-1)?.parts?.some(p=>p.status==='ask'||(['ask','grant'].includes(p.t)&&!p.done));
  const change=v=>{
    if(v!=='talk'){cue.current=null;highlight(null);}
    mode.current=v;
    mode.wake?.();
    update(v);
  };
  function endTurn(keepQuestion=false) {
    token.current++;
    clearTimeout(timeout.current);
    finishAsked.current=false;
    cancel.current?.abort();cancel.current=null;
    mic.current=null;
    if(mode.current==='talk'&&speaking.peek()?.id===voiceId.current)stopSpeak();
    if(!keepQuestion&&mode.current==='wait')s.stop();
    change('idle');
  }
  const stop=()=>{
    const retry=mode.current==='listen'&&retrying.current;
    optIn(false);
    if(mode.current==='listen')set(previous.current);
    if(mode.current==='wait')set('');
    endTurn();
    if(retry)change('edit');
  };
  const finish=()=>{finishAsked.current=true;mic.current?.stop();};
  useEffect(()=>{
    let alive=true,dispose;
    if(!mascot){show('loading');return;}
    const flat=()=>{if(alive){dispose?.();show('flat');}};
    const ready=()=>{if(alive)show('ready');};
    import('./avatar.mjs').then(m=>{if(alive)dispose=m.avatar(canvas.current,mode,cue,flat,ready);}).catch(flat);
    return ()=>{alive=false;dispose?.();};
  },[mascot]);
  useLayoutEffect(()=>{
    const leave=()=>{
      optIn(false);
      if(mode.current==='idle'||mode.current==='edit')return;
      if(mode.current!=='talk')set('');
      const restore=mode.current==='listen'&&retrying.current;
      endTurn();
      if(restore)change('edit');
    };
    const hidden=()=>{if(document.hidden)leave();};
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('pagehide',leave);
    return ()=>{
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('pagehide',leave);
      follow.current=false;
      endTurn();
    };
  },[]);
  useEffect(()=>{
    if(current.value!==s){endTurn();close();return;}
    if(pending){
      // 只收起語音面板。需要核對的步驟留在文字對話，不能替使用者回答。
      endTurn(true);
      close();
      toast('請在對話裡確認這一步');
    }
  },[pending,current.value]);

  useEffect(()=>{
    if(!read){
      if(follow.current&&previous.current&&mode.current==='listen'){stop();return;}
      optIn(false);
      if(mode.current==='talk'&&speaking.peek()?.id===voiceId.current)stopSpeak();
    }
  },[read]);

  function type() {
    optIn(false);
    endTurn();
    warn('');set('');
    change('edit');
  }
  async function send(text, at=token.current) {
    text=text.trim();
    if(!text||at!==token.current||mode.current==='wait'||current.peek()!==s)return;
    if(s.busy.peek()){edit(text);change('edit');return;}
    const live=()=>token.current===at&&current.peek()===s;
    warn('');edit('');set(text);
    change('wait');
    try {
      const answer=await s.send(text);
      if(!live())return;
      const reply=answer?.parts?.filter(p=>p.t==='text'||p.t==='step')
        .map(p=>p.text||p.message).filter(Boolean).join('。');
      const caption=reply?.replace(/[*_#>|]/g,'')||answer?.error?.message||'';
      set(caption);
      if(reply&&answer.state!=='stopped'&&settings.peek('voice.chatRead',true)&&canSpeak()){
        voiceId.current=answer.id;
        change('talk');
        const result=await speak(caption,{id:answer.id,
          onPart:p=>{if(live())highlight({left:p.at,right:p.at+p.text.length});},
          onCue:event=>{if(live())cue.current=event.type==='end'?null:event;}
        });
        if(result.completed&&live()&&follow.current&&!answer.error&&!document.hidden&&
           !s.busy.peek()&&!inputOwner.peek()&&canListen()&&settings.peek('voice.chatRead',true)&&
           local===settings.peek('ai.localOnly',false)){
          // 下一輪保留剛才的字幕。等待期間按停止也可以撤回。
          timeout.current=setTimeout(()=>{
            if(!live()||!follow.current||document.hidden||s.busy.peek()||inputOwner.peek()||
               speaking.peek()||!settings.peek('voice.chatRead',true)||local!==settings.peek('ai.localOnly',false)){
              if(live()){optIn(false);change('idle');}
              return;
            }
            turn(caption);
          },260);
          return;
        }
      }
      if(live()){optIn(false);change('idle');}
    }catch(e){
      if(live()){
        optIn(false);
        if(mode.current==='wait'){edit(text);set('');change('edit');}
        else change('idle');
        warn(e.message);
      }
    }
  }
  async function turn(last='') {
    const retry=retrying.current=mode.current==='edit';
    endTurn();
    previous.current=last;
    const at=token.current,live=()=>token.current===at&&current.peek()===s;
    change('listen');set(last);warn('');
    if(last){
      timeout.current=setTimeout(()=>{
        if(live()&&mode.current==='listen'){stop();warn('沒有聽到下一句，已停止收音。');}
      },12000);
    }
    try{
      cancel.current=new AbortController();
      const capture=await listen({
        who:'chat',lang:settings.peek('voice.lang',lang),signal:cancel.current.signal,
        onText:t=>{if(live()){if(t.trim())clearTimeout(timeout.current);set(t||last);}}
      });
      if(!live()){capture.abort();return;}
      mic.current=capture;
      if(finishAsked.current)capture.stop();
      const text=await capture.done;
      if(!live())return;
      mic.current=null;
      clearTimeout(timeout.current);
      if(!text){optIn(false);set(last);change(retry?'edit':'idle');return;}
      // 暫時文字、重說和中途開啟核對都要回到編輯，避免把未確認的內容傳出去。
      if(!capture.complete||review||retry||settings.peek('voice.review',false)){
        edit(text);set('');change('edit');
      }else await send(text,at);
    }catch(e){
      if(live()){
        clearTimeout(timeout.current);
        optIn(false);set(last);change(retry?'edit':'idle');
        if(e.name!=='AbortError')warn(e.message);
      }
    }
  }
  const editing=phase==='edit',idle=phase==='idle', listening=phase==='listen';
  const active=phase==='talk'||phase==='wait';
  const caption=phase==='talk'&&phrase?html`${words.slice(0,phrase.left)}<mark translate="no">${words.slice(phrase.left,phrase.right)}</mark>${words.slice(phrase.right)}`:words;
  useEffect(()=>{
    // 直接捲字幕區，不捲動整個對話。2D 後備角色也能逐句跟讀。
    const el=captions.current;
    if(!el)return;
    const mark=el.querySelector('mark');
    if(mark){
      const box=el.getBoundingClientRect(), line=mark.getBoundingClientRect();
      if(line.bottom>box.bottom||line.top<box.top)el.scrollTop+=line.top-box.top;
    }else if(listening)el.scrollTop=el.scrollHeight;
    else el.scrollTop=0;
  },[phrase,phase,words]);
  const status={idle:words?'芝芝的回覆':supported?'準備好了':'文字對話',listen:'我在聽…',wait:'芝芝在想',talk:'朗讀中',edit:'確認文字'};
  const hint=!supported?'瀏覽器不支援聽寫，可以打字或用鍵盤的麥克風。':review?'說完後先核對文字，按送出才會傳送。':'說完會直接送出。';
  const blocked=s.busy.value&&(idle||editing);
  return html`<div class=${cx('ch-voice',editing&&'is-editing')} data-phase=${phase}>
    <div class="ch-voice-face" aria-hidden="true" data-avatar=${mascot?portrait:'off'}>
      ${mascot&&portrait!=='flat'&&html`<canvas ref=${canvas} />`}
      ${(!mascot||portrait!=='ready')&&html`<${Face} mood=${phase==='wait'?'work':listening?'listen':'idle'} size=${!mascot?54:editing?68:108}/>`}
    </div>
    <b role="status">${status[phase]}</b>
    ${error&&html`<p role="alert">${error}</p>`}
    ${editing?html`
      <textarea translate="no" value=${draft} onInput=${e=>edit(e.currentTarget.value)} aria-label="確認文字"
        placeholder="輸入想跟芝芝說的話" rows="4" />
      <div class="ch-voice-actions">
        <${Btn} kind="plain" onClick=${()=>{optIn(false);edit('');warn('');change('idle');}}>取消</${Btn}>
        ${supported&&html`<${Btn} icon="mic" disabled=${blocked} onClick=${()=>turn()}>重說</${Btn}>`}
        <${Btn} kind="primary" icon="arrow-up" disabled=${blocked||!draft.trim()} onClick=${()=>send(draft)}>送出</${Btn}>
      </div>`
      :html`
      <p ref=${captions} class="ch-voice-text" translate=${words?'no':undefined}>${caption||(idle?hint:'')}</p>
      <div class="ch-voice-actions">
        ${supported&&html`<${Btn} kind="primary" icon="mic" disabled=${blocked} onClick=${listening?finish:()=>turn()}>
          ${listening?'說完了':active?'打斷並說話':'開始說話'}</${Btn}>`}
        ${(idle||!supported)&&html`<${Btn} kind=${supported?'soft':'primary'} disabled=${blocked} onClick=${type}>
          ${active?'打斷並輸入':'用文字'}</${Btn}>`}
        ${!idle&&html`<${IconBtn} n="stop" label="停止" onClick=${stop} />`}
      </div>`}
    ${(idle||editing)&&html`<div class="ch-voice-options">
      ${supported&&html`<div><span>說話語言</span>
        <${Select} label="說話語言" size="s" value=${lang} onChange=${setLang} options=${languages}/></div>`}
      ${supported&&!editing&&html`<div><span>送出前確認</span>
        <${Toggle} on=${review} label="送出前確認" onChange=${setReview}/></div>`}
      ${canSpeak()&&html`<div><span>朗讀回覆</span><${Toggle} on=${read} label="朗讀回覆" onChange=${setRead}/></div>`}
      ${supported&&canSpeak()&&read&&idle&&html`<div><span>連續對話</span>
        <${Toggle} on=${continuous} label="連續對話" onChange=${optIn}/></div>`}
    </div>`}
    ${continuous&&html`<small>${idle?'朗讀完會再聽下一句。按停止或離開就會關閉。':'連續對話中'}</small>`}
    ${(idle||editing)&&(supported||read&&canSpeak())&&html`<small>${local
      ?'純本機模式只使用裝置語音。':'瀏覽器可能使用線上語音服務。'}</small>`}
  </div>`;
}
