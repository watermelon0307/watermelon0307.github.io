// 聽寫與朗讀。用的是瀏覽器內建的語音功能；有些瀏覽器會把聲音送到廠商的伺服器辨識，所以純本機模式下只在能離線辨識時才開。
import { signal, useRef, useState, useLayoutEffect } from './lib.mjs';
import { settings } from './settings.mjs';

const SR = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
export const canListen = () => !!SR();
export const listening = signal(null);                                            // 正在聽的是誰（給畫面顯示錄音中的提示）
const WHY = { 'not-allowed': '沒有麥克風權限。到瀏覽器的網站設定打開麥克風，再試一次。', 'service-not-allowed': '這個瀏覽器目前不允許語音辨識。', 'no-speech': '沒有聽到聲音。', 'audio-capture': '找不到麥克風。', network: '語音辨識需要網路，現在連不上。', 'language-not-supported': '這個瀏覽器不支援這個語言的語音辨識。' };
export const LANGS = [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（簡體）'], ['yue-Hant-HK', '粵語'], ['ja-JP', '日文'], ['ko-KR', '韓文'], ['en-US', '英文']];
// 這台裝置能不能不連網辨識（較新的瀏覽器才有）
export async function localReady(lang) { const S = SR(); if (!S?.available) return false; try { return (await S.available({ langs: [lang], processLocally: true })) === 'available'; } catch { return false; } }

// onText(整段文字, 是否已確定)。回傳 { stop(), done }；done 會在結束時給最後的文字
export async function listen({ lang = settings.peek('voice.lang', 'zh-TW'), onText, onLevel, continuous = false, who = 'voice', signal:cancel } = {}) {
  const S = SR(); if (!S) throw new Error('這個瀏覽器沒有語音辨識。可以改用鍵盤上的麥克風聽寫，或先錄音再處理。');
  const local = await localReady(lang);
  if(cancel?.aborted)throw new DOMException('已停止','AbortError');
  const r = new S();
  if (settings.peek('ai.localOnly', false) && (!local || !('processLocally' in r))) throw new Error('目前是純本機模式，而這個瀏覽器的語音辨識要連網。可以用鍵盤的聽寫，或到設定關閉純本機模式。');
  r.lang = lang; r.interimResults = true; r.continuous = continuous; if (local && 'processLocally' in r) r.processLocally = true;
  if(settings.peek('ai.localOnly',false)&&!r.processLocally)throw new Error('這台裝置無法離線聽寫。');
  let fixed = '', tail = '', stopped = false, ok, no; const done = new Promise((a, b) => { ok = a; no = b; }); done.catch(() => {});
  const session={who,at:Date.now()};
  const unlink=()=>{
    if(listening.peek()===session)listening.value=null;
    cancel?.removeEventListener('abort',abort);
  };
  function abort(){
    stopped=true;unlink();ok('');
    try{if(r.abort)r.abort();else r.stop();}catch{ /* 已關閉 */ }
  }
  r.onresult = (e) => { if(cancel?.aborted)return;tail = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fixed += t; else tail += t; } onText?.(fixed + tail, !tail); };
  r.onerror = (e) => { if (e.error === 'aborted' || (e.error === 'no-speech' && (fixed || continuous))) return; stopped = true;unlink(); const x = new Error(WHY[e.error] || '語音辨識停住了，再試一次。'); x.code = e.error; no(x); };
  r.onend = () => { if (continuous && !stopped) { try { r.start(); return; } catch { /* 瀏覽器不讓自動重開，就結束 */ } } unlink(); ok((fixed + tail).trim()); };
  listening.value=session;
  cancel?.addEventListener('abort',abort,{once:true});
  try{r.start();}catch(e){unlink();throw e;}
  return { stop() { stopped = true; try { r.stop(); } catch { /* 已經停了 */ } }, done };
}

// 輸入列在切頁或改字時就不再接收舊片段。等待瀏覽器回報聽寫能力也算同一次工作。
export function useDictation(who, onText, onError) {
  const jobRef = useRef(null), [mic, status] = useState('');
  const cancelDictation = () => {
    const job = jobRef.current;
    if (!job) return;
    jobRef.current = null;
    job.ctl.abort();
    status('');
  };
  useLayoutEffect(() => {
    window.addEventListener('pagehide', cancelDictation);
    return () => {
      window.removeEventListener('pagehide', cancelDictation);
      jobRef.current?.ctl.abort();
      jobRef.current = null;
    };
  }, []);
  const talk = async () => {
    const active = jobRef.current;
    if (active) {
      if (active.listener) active.listener.stop();
      else cancelDictation();
      return;
    }
    const job = { ctl: new AbortController() };
    jobRef.current = job;
    status('waiting');
    try {
      job.listener = await listen({ who, signal: job.ctl.signal, onText: (value, final) => {
        if (jobRef.current === job) onText(value, final);
      } });
      if (jobRef.current !== job) return;
      status('listening');
      const result = await job.listener.done;
      // 小金庫等整段聽完才拆帳。取消與切頁後不再交付結果。
      if (jobRef.current === job) return result;
    } catch (e) {
      if (!job.ctl.signal.aborted) onError(e);
    } finally {
      if (jobRef.current === job) {
        jobRef.current = null;
        status('');
      }
    }
  };
  return { mic, talk, cancelDictation };
}

// ---- 朗讀 ----
export const speaking = signal(null);                                             // { id, text, at } 正在念的內容
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
export const voices = () => new Promise(ok=>{
  if(!canSpeak())return ok([]);
  const list=speechSynthesis.getVoices();
  if(list.length)return ok(list);
  const timer=setTimeout(finish,1200);
  function finish(){
    clearTimeout(timer);
    speechSynthesis.removeEventListener?.('voiceschanged',finish);
    ok(speechSynthesis.getVoices());
  }
  speechSynthesis.addEventListener?.('voiceschanged',finish,{once:true});
});
const langOf = (t) => (/[\u3040-\u30ff]/.test(t) ? 'ja-JP' : /[\uac00-\ud7af]/.test(t) ? 'ko-KR' : /[\u3400-\u9fff]/.test(t) ? 'zh-TW' : 'en-US');
// 一句一句念，念到哪裡會回報（畫面可以跟著標）。純本機模式下只用裝置上的聲音
// 同一則訊息可以重播。用這一次播放的物件判斷，避免等待聲音清單時已停止的回合再次出聲。
let active=null;
export async function speak(text, { id='x',lang,rate=settings.peek('voice.rate',1),pitch=1,voice,localOnly=false,onPart,onCue,onEnd }={}){
  if(!canSpeak())throw Error('這個瀏覽器沒有朗讀功能。');
  stopSpeak();
  const parts = [...String(text).matchAll(/[^。！？!?\n；;]+[。！？!?\n；;]*/g)].map((m) => ({ text: m[0], at: m.index })).filter((p) => p.text.trim()); if (!parts.length) return;
  const run={id,at:0,cancel:null};
  active=run;speaking.value={id,at:0};
  try{
    const all=await voices();
    for(const p of parts){
      if(active!==run||run.stopped)break;
      const l=lang||langOf(p.text),only=localOnly||settings.peek('ai.localOnly',false);
      const u=new SpeechSynthesisUtterance(p.text.trim());
      u.lang=l;u.rate=rate;u.pitch=pitch;
      const pool = all.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(l.slice(0, 2)) && (!only || v.localService)); const own = voice || settings.peek('voice.name', {})[LANGS.find(([k]) => k.slice(0, 2) === l.slice(0, 2) && settings.peek('voice.name', {})[k])?.[0]]; u.voice = (own && all.find((v) => v.voiceURI === own && (!only || v.localService))) || pool.find((v) => v.lang.replace('_', '-') === l) || pool[0] || null;
      if(only&&!u.voice)throw Error('純本機模式下，這台裝置沒有這個語言的離線聲音。');
      onPart?.(p);
      if(active!==run||run.stopped)break;
      speaking.value={id,at:p.at,len:p.text.length};
      await new Promise((resolve,reject)=>{
        let done=false;
        const emit=(type,event)=>{
          if(done||active!==run)return;
          const index=Math.min(u.text.length,Math.max(0,Number(event?.charIndex)||0));
          onCue?.({type,text:u.text,index,rate:u.rate,at:performance.now()});
        };
        function finish(reason){
          if(done)return;
          emit('end');
          done=true;
          u.onboundary=u.onstart=u.onpause=u.onresume=u.onend=u.onerror=null;
          run.cancel=null;
          if(reason)reject(reason);else resolve();
        }
        run.cancel=()=>finish();
        u.onstart=e=>emit('start',e);
        u.onboundary=e=>emit('word',e);
        u.onpause=e=>emit('pause',e);
        u.onresume=e=>emit('resume',e);
        u.onend=()=>finish();
        u.onerror=e=>{
          run.stopped=true;
          finish(['interrupted','canceled'].includes(e.error)?null:Error('無法朗讀，請檢查這個語言的裝置語音。'));
        };
        try{speechSynthesis.speak(u);}catch(e){finish(e);}
      });
    }
    return {id,at:0};
  }finally{
    if(active===run){active=null;speaking.value=null;onEnd?.();}
  }
}
export function stopSpeak(){
  const old=active;
  old?.cancel?.();
  active=null;speaking.value=null;
  if(canSpeak())speechSynthesis.cancel();
}
