// 聽寫與朗讀。用的是瀏覽器內建的語音功能；有些瀏覽器會把聲音送到廠商的伺服器辨識，所以純本機模式下只在能離線辨識時才開。
import { signal, effect, useRef, useState, useLayoutEffect } from './lib.mjs';
import { settings } from './settings.mjs';

const SR = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
export const canListen = () => !!SR();
export const listening = signal(null);                                            // 正在聽的是誰（給畫面顯示錄音中的提示）
const WHY = { 'not-allowed': '沒有麥克風權限。到瀏覽器的網站設定打開麥克風，再試一次。', 'service-not-allowed': '這個瀏覽器目前不允許語音辨識。', 'no-speech': '沒有聽到聲音。', 'audio-capture': '找不到麥克風。', network: '語音辨識需要網路，現在連不上。', 'language-not-supported': '這個瀏覽器不支援這個語言的語音辨識。' };
export const LANGS = [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（簡體）'], ['yue-Hant-HK', '粵語'], ['ja-JP', '日文'], ['ko-KR', '韓文'], ['en-US', '英文']];
// 這台裝置能不能不連網辨識（較新的瀏覽器才有）
export async function localReady(lang) {
  const S=SR();
  if(typeof S?.available!=='function')return false;
  // Headless Chrome 會公開整套語言包 API，但沒有裝置端辨識服務。
  // 查詢可能直接結束分頁，無法用 catch 復原。純本機模式下沿用不支援時的鍵盤備援。
  if(typeof S.install==='function'&&/\bHeadlessChrome\//.test(window.navigator?.userAgent||''))return false;
  try{return (await S.available({langs:[lang],processLocally:true}))==='available';}
  catch{return false;}
}

// 一次只有一個聽寫工作。後來開啟的前景輸入會取消舊工作，晚回來的片段不能送到新頁面。
let microphone;
// 錄原音的期間不讓其他聽寫工作啟用辨識，結束後再讓出同一頁的麥克風。
export function reserveRecording(){
  if(microphone && !microphone.background)throw new Error('麥克風正在使用中。');
  microphone?.abort();
  const owner={exclusive:true}, session={who:'recorder',at:Date.now()};
  microphone=owner;
  listening.value=session;
  return ()=>{
    if(microphone===owner)microphone=null;
    if(listening.peek()===session)listening.value=null;
  };
}
export async function listen({ lang = settings.peek('voice.lang', 'zh-TW'), onText, continuous = false, localOnly = false, who = 'voice', signal } = {}) {
  const S = SR();
  if (!S) throw new Error('這個瀏覽器沒有語音辨識。可以改用鍵盤上的麥克風聽寫，或先錄音再處理。');
  const cancelled = () => new DOMException('已停止','AbortError');
  const page=globalThis.document;
  if (signal?.aborted||page?.hidden) throw cancelled();
  if (microphone && (continuous || microphone.exclusive)) throw new Error('麥克風正在使用中。');
  const requireLocal = localOnly || settings.peek('ai.localOnly', false);
  let r, closed = false, stopping = false, release, timer, complete = false;
  let resolve, reject;
  const done = new Promise((ok, no) => { resolve = ok; reject = no; });
  const session = { who, at: Date.now() };
  const owner = { abort, background: continuous };
  const finish = (text, error) => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    release?.();
    signal?.removeEventListener('abort', abort);
    page?.removeEventListener?.('visibilitychange', hidden);
    window.removeEventListener?.('pagehide',abort);
    if (microphone === owner) microphone = null;
    if (listening.peek() === session) listening.value = null;
    if (error) reject(error);
    else resolve(text);
  };
  function discard(error) {
    if (closed) return;
    finish('',error);
    try { if (r?.abort) r.abort(); else r?.stop(); } catch { /* 已關閉 */ }
  }
  function abort() { discard(); }
  function hidden(){if(page?.hidden)abort();}
  microphone?.abort();
  microphone = owner;
  signal?.addEventListener('abort', abort, { once:true });
  page?.addEventListener?.('visibilitychange', hidden);
  window.addEventListener?.('pagehide', abort);
  // 取消時不必等語言包查詢回來。先開始的查詢也不能在取消後打開麥克風。
  const local = await Promise.race([localReady(lang), done.then(() => false, () => false)]);
  if (closed) throw cancelled();
  try {
    r = new S();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = continuous;
    if (local && 'processLocally' in r) r.processLocally = true;
    if (!local || r.processLocally !== true) {
      if (settings.peek('ai.localOnly', false) || requireLocal && !localOnly)
        throw new Error('目前是純本機模式，這台裝置無法離線聽寫。可以改用鍵盤輸入。');
      if (localOnly) throw new Error('現在無法離線聽寫，請重新選擇語音輸入。');
      release = effect(() => {
        if (settings.get('ai.localOnly', false)) discard(Error('已改用純本機模式，已停止線上聽寫。'));
      });
    }
    let prefix = '', confirmed = '', value = '';
    r.onresult = (event) => {
      if (closed) return;
      if(page?.hidden)return abort();
      // results 是這一輪的完整快照。resultIndex 之前也可能有暫時文字，不能直接接在舊稿後。
      const rows = event.results;
      let next = prefix, fixed = prefix, final = !!rows.length;
      for (let i = 0; i < rows.length; i++) {
        const part = rows[i][0]?.transcript || '';
        next += part;
        if (rows[i].isFinal) fixed += part;
        else final = false;
      }
      confirmed = fixed;
      if (value === next && final === complete) return;
      value = next;
      complete = final;
      onText?.(value, final);
    };
    r.onerror = (e) => {
      if (closed) return;
      if (e.error === 'aborted') return finish('');
      if (e.error === 'no-speech' && (confirmed || continuous)) return;
      const error = new Error(WHY[e.error] || '語音辨識停住了，再試一次。');
      error.code = e.error;
      finish('',error);
    };
    r.onend = () => {
      if (closed) return;
      if(page?.hidden)return abort();
      if (continuous && !stopping) {
        prefix = value = confirmed;
        try { r.start(); return; } catch { /* 瀏覽器禁止重開時只留下已確認的文字 */ }
      }
      finish(value.trim());
    };
    listening.value = session;
    if (closed) throw cancelled();
    r.start();
  } catch (e) {
    finish('');
    throw e;
  }
  const stop = () => {
    if (closed || stopping) return;
    stopping = true;
    // 有些裝置沒有送出結束事件，不能把尚未確認的半句自動交給對話。
    timer = setTimeout(() => discard(Error('聽寫沒有完成。請再試一次或改用文字。')), 6000);
    try { r.stop(); } catch { abort(); }
  };
  return { stop, abort, done, get complete() { return complete; } };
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
      if (!job.ctl.signal.aborted && e.name !== 'AbortError') onError(e);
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
// 過長的一句在部分瀏覽器會中途停止。保留原文的位置，讓字幕和朗讀同步。
export function* speechParts(input) {
  const text = String(input);
  const limit = 160;
  for (const match of text.matchAll(/[^。！？!?\n\r；;]+[。！？!?\n\r；;]*/g)) {
    const s = match[0];
    let a = 0, segments;
    while (a < s.length) {
      let b = Math.min(a + limit, s.length);
      if (b < s.length) {
        // 優先從停頓或單字之間斷開，切長字串時避開半個代理對。
        const first = a + limit / 2;
        let i = b;
        while (i > first && !/[\s，、,:：]/.test(s[i - 1])) i--;
        if (i > first) b = i;
        else {
          // 代理對、組合字與家庭表情符號盡量留在同一段。異常超長的單字元仍要向前切。
          if (typeof Intl.Segmenter === 'function') {
            segments ??= new Intl.Segmenter().segment(s);
            const start = segments.containing?.(b)?.index;
            if (start > a) b = start;
          }
          if (/[\uD800-\uDBFF]/.test(s[b - 1])) b--;
        }
      }
      const raw = s.slice(a,b);
      const part = raw.trim();
      if (part) yield {text:part, at:match.index + a + raw.indexOf(part)};
      a = b;
    }
  }
}
const locale = l => String(l).replaceAll('_', '-').toLowerCase();
function voiceFor(list, lang, requested, local) {
  const tag = locale(lang), family = tag.split('-')[0];
  const pool = list.filter(v => locale(v.lang).split('-')[0] === family && (!local || v.localService));
  const chosen = requested || settings.peek('voice.name', {})[lang];
  return (chosen && pool.find(v => v.voiceURI === chosen))
    || pool.find(v => locale(v.lang) === tag) || pool[0] || null;
}
const langOf = (t) => (/[\u3040-\u30ff]/.test(t) ? 'ja-JP' : /[\uac00-\ud7af]/.test(t) ? 'ko-KR' : /[\u3400-\u9fff]/.test(t) ? 'zh-TW' : 'en-US');
// 一句一句念，念到哪裡會回報（畫面可以跟著標）。純本機模式下只用裝置上的聲音
// 同一則訊息可以重播。用這一次播放的物件判斷，避免等待聲音清單時已停止的回合再次出聲。
let active=null;
export async function speak(text, { id='x',lang,rate=settings.peek('voice.rate',1),pitch=1,voice,localOnly=false,onPart,onCue,onEnd }={}){
  if(!canSpeak())throw Error('這個瀏覽器沒有朗讀功能。');
  stopSpeak();
  const parts=speechParts(text);
  const requireLocal=localOnly||settings.peek('ai.localOnly',false);
  const run={id,at:0,cancel:null,played:false};
  active=run;speaking.value={id,at:0};
  const release=effect(()=>{
    if(settings.get('ai.localOnly',false)&&active===run&&run.remote)stopSpeak();
  });
  try{
    const all=await voices();
    for(const p of parts){
      if(active!==run||run.stopped)break;
      const l=lang||langOf(p.text),only=requireLocal||settings.peek('ai.localOnly',false);
      const u=new SpeechSynthesisUtterance(p.text.trim());
      u.lang=l;u.rate=rate;u.pitch=pitch;
      u.voice=voiceFor(all,l,voice,only);
      if(only&&!u.voice)throw Error('純本機模式下，這台裝置沒有這個語言的離線聲音。');
      run.remote=!u.voice?.localService;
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
        u.onend=()=>{if(!done)run.played=true;finish();};
        u.onerror=e=>{
          run.stopped=true;
          finish(['interrupted','canceled'].includes(e.error)?null:Error('無法朗讀，請檢查這個語言的裝置語音。'));
        };
        try{speechSynthesis.speak(u);}catch(e){finish(e);}
      });
    }
    return {id,at:0,completed:run.played&&!run.stopped&&active===run};
  }finally{
    release();
    if(active===run){active=null;speaking.value=null;onEnd?.();}
  }
}
export function stopSpeak(){
  const old=active;
  old?.cancel?.();
  active=null;speaking.value=null;
  if(canSpeak())speechSynthesis.cancel();
}
