import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, sheet, toast } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { listen, canListen, canSpeak, speak, stopSpeak } from '../../core/speech.mjs';
import { current } from './session.mjs';

export function openVoice(s) {
  return sheet(({close}) => html`<${Voice} s=${s} close=${close} />`, { title: '語音對話', size: 's', icon: 'headphones' });
}
function Voice({s, close}) {
  const finishAsked=useRef(false);
  const canvas = useRef(),cue=useRef(null),cancel=useRef(null), mode = useRef('idle'), token = useRef(0), mic = useRef(null);
  const [phase, update] = useState('idle'), [words, set] = useState(''), [flat, fallback] = useState(false);
  const pending = s.messages.value.at(-1)?.parts?.some(p => p.status === 'ask' || (['ask','grant'].includes(p.t) && !p.done));
  const [phrase,highlight]=useState(null);
  const change = v => {
    if(v!=='talk'){cue.current=null;highlight(null);}
    mode.current=v;mode.wake?.();update(v);
  };
  function endTurn(keepQuestion=false) {
    token.current++;
    finishAsked.current=false;
    cancel.current?.abort();cancel.current=null;
    mic.current=null;
    if (mode.current === 'talk') stopSpeak();
    if (!keepQuestion && mode.current === 'wait') s.stop();
    change('idle');
  }
  const stop=()=>endTurn();
  const finish=()=>{finishAsked.current=true;mic.current?.stop();};
  useEffect(() => {
    let alive = true, dispose;
    const flat=()=>{if(alive){dispose?.();fallback(true);}};
    const hidden=()=>{if(document.hidden&&mode.current!=='idle')stop();};
    import('./avatar.mjs').then(m=>{if(alive)dispose=m.avatar(canvas.current,mode,cue,flat);}).catch(flat);
    document.addEventListener('visibilitychange',hidden);
    return ()=>{alive=false;document.removeEventListener('visibilitychange',hidden);dispose?.();stop();};
  }, []);
  useEffect(() => {
    if (current.value !== s){stop();close();return;}
    if (pending) {
      // 停止語音，不取消需要在文字對話裡回覆的確認。
      endTurn(true);
      close();
      toast('請在對話裡確認這一步');
    }
  }, [pending,current.value]);
  async function turn() {
    stop();
    const at = token.current, live = () => token.current === at;
    change('listen'); set('');
    try {
      cancel.current=new AbortController();
      const capture = await listen({ who:'chat',signal:cancel.current.signal, onText: t => { if (live()) set(t); } });
      if (!live()) { capture.stop(); return; }
      mic.current = capture;
      if(finishAsked.current)capture.stop();
      const text = await capture.done;
      if (!live()) return;
      mic.current = null;
      if (!text) { change('idle'); return; }
      change('wait');
      const answer = await s.send(text);
      if (!live()) return;
      const reply = answer?.parts.filter(p => p.t === 'text' || p.t === 'step').map(p => p.text || p.message).filter(Boolean).join('。');
      set(reply || answer?.error?.message || '');
      if (reply && canSpeak()) {
        change('talk');
        const text=reply.replace(/[*_#>|]/g,'');
        set(text);
        await speak(text,{id:answer.id,
          onPart:p=>{if(live())highlight({left:p.at,right:p.at+p.text.length});},
          onCue:event=>{if(live())cue.current=event.type==='end'?null:event;}
        });
      }
      if (live()) change('idle');
    } catch(e) { if (live()) { set(e.message); change('idle'); } }
  }
  const caption=phase==='talk'&&phrase?html`${words.slice(0,phrase.left)}<mark>${words.slice(phrase.left,phrase.right)}</mark>${words.slice(phrase.right)}`:words;
  useEffect(()=>{
    if(phase==='talk'&&phrase)canvas.current?.parentElement?.querySelector('mark')?.scrollIntoView({block:'nearest'});
  },[phrase,phase]);
  const blocked = !canListen() || (s.busy.value && phase === 'idle');
  return html`<div class="ch-voice">
    ${flat ? html`<${Face} mood=${phase === 'wait' ? 'work' : 'idle'} size=${120}/>` : html`<canvas ref=${canvas} aria-label="芝芝" />`}
    <b role="status">${({ idle:'語音對話', listen:'我在聽…', wait:'芝芝在想', talk:'朗讀中' })[phase]}</b>
    <p>${!canListen() ? '這個瀏覽器沒有語音辨識。可以改用鍵盤上的麥克風聽寫，或先錄音再處理。' : caption || '說完會直接送出。瀏覽器可能將聲音交給語音服務辨識。'}</p>
    <div><${Btn} kind="primary" icon="mic" disabled=${blocked} onClick=${phase === 'listen' ? finish : turn}>
      ${phase === 'listen' ? '說完了' : phase === 'idle' ? '開始說話' : '打斷並說話'}</${Btn}>
      ${phase !== 'idle' && html`<${IconBtn} n="stop" label="停止" onClick=${stop} />`}</div>
  </div>`;
}
