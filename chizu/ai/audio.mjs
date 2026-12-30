// 錄音轉文字：用使用者自己加的、有語音模型的連線（OpenAI 相容的 /audio/transcriptions）。影音庫、錄音機、會議、字幕、Flow 共用。
// 連線要多填一個 audioModel（例如 whisper-1，或自己電腦上的語音服務）；ai.route.audio 指定用哪一個連線，沒指定就用第一個有填的。
import { effect } from '../core/lib.mjs';
import { me } from '../core/account.mjs';
import { readState, areaOf } from '../core/privacy.mjs';
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { providers, isLocal, localOnly, AIError } from './providers.mjs';
import { addUse, overLimit } from './limits.mjs';

export const MAX_AUDIO = 24 * 1024 * 1024;                                                       // 多數服務一次最多 25 MB
export const speechProvider=p=>p?.type==='openai'&&typeof p.audioModel==='string'&&!!p.audioModel.trim();
export const canTranscribe=p=>speechProvider(p)&&!(localOnly()&&!isLocal(p));
export function transcriber() {
  const list=providers(), want=settings.get('ai.route',{}).audio;
  // 指定的語音服務停用或移除時不能改送另一家。只有使用者選了「自動」才從清單選擇。
  if(want==='off')return null;
  return list.find(p=>(!want||p.id===want)&&canTranscribe(p))||null;
}
export function speechURL(p) {
  try {
    const url=new URL(p.base);
    if(url.username||url.password||url.search||url.hash||!url.hostname||
       !(url.protocol==='https:'||url.protocol==='http:'&&isLocal(p)))return null;
    url.pathname=url.pathname.replace(/\/+$/,'')+'/audio/transcriptions';
    return url;
  } catch {return null;}
}
const sameService = (a, b) => !!b && ['id','name','type','base','secret','audioModel','audioFormat'].every(k=>a[k]===b[k]);
export function serviceLabel(p){
  const host=speechURL(p)?.host;
  if(!host)throw new AIError('語音服務的網址不正確，請先檢查模型設定。','url');
  return [p.name,host,p.audioModel].filter(Boolean).join(' · ');
}

/** 聲音檔 → { text, lines:[{ t, end, text }], lang }。手動選檔須確認目的地，已獲授權的工作流沿用外層確認。 */
export async function transcribe(blob, {
  name = blob.name || 'audio.webm', lang = '', prompt = '', signal, consent, canSend = () => true
} = {}) {
  const selected = transcriber();
  if (!selected) throw new AIError('還沒有可以聽錄音的模型。到模型中心，在一個連線裡填上語音模型的名稱（例如 whisper-1）就能用。', 'none');
  if (!blob.size) throw new AIError('錄音是空的，請換一個檔案。','empty');
  if (blob.size > MAX_AUDIO) throw new AIError('錄音超過 24 MB，請先分段。','size');
  // 服務、模型與帳號要和確認時相同。讀取金鑰或等待回應時改設定也要中止。
  const p={...selected}, owner=me.peek().id;
  const request=new AbortController(), abort=()=>request.abort();
  const allowed=()=>readState(areaOf('know'))!=='off' && me.value.id===owner
    && sameService(p,transcriber()) && canSend();
  function check(){
    if(signal?.aborted) throw new DOMException('已停止','AbortError');
    if(readState(areaOf('know'))==='off')throw new AIError('尚未授權 AI 處理錄音。','permission');
    if(request.signal.aborted||!allowed())throw new AIError('語音服務或權限已變更，請重新確認。','changed');
  }
  check();
  const over=!isLocal(p)&&overLimit(id=>isLocal(providers().find(x=>x.id===id)||{}));
  if(over)throw new AIError(over.text,'limit');
  signal?.addEventListener('abort',abort,{once:true});
  const release=effect(()=>{if(!allowed())abort();});
  try{
    const label=serviceLabel(p);
    if(consent&&!await consent(label,name))return null;
    check();
    const url=speechURL(p).href;
    const key=p.secret?await secrets.use(p.secret,new URL(url).hostname):'';
    check();
    const form=new FormData(), t0=performance.now();
    // 有些語音服務只回文字。格式由連線指定，不因服務拒絕而重傳音檔或重複計費。
    const format=['json','text'].includes(p.audioFormat)?p.audioFormat:'verbose_json';
    form.append('file',blob,name);form.append('model',p.audioModel);form.append('response_format',format);
    if(lang)form.append('language',lang.split('-')[0]);
    if(prompt)form.append('prompt',prompt);
    let r,raw;
    try{
      r=await fetch(url,{method:'POST',signal:request.signal,redirect:'error',credentials:'omit',
        headers:key?{Authorization:'Bearer '+key}:{},body:form});
      check();
      raw=await r.text();
    }catch(e){
      check();
      if(e.name==='AbortError')throw e;
      throw new AIError('連不到 '+p.name+'，請檢查網路與語音服務設定。','net');
    }
    check();
    let j=null;
    try{j=JSON.parse(raw);}catch{ /* 有些服務直接回文字 */ }
    if(!r.ok)throw new AIError(r.status===401||r.status===403?p.name+' 說金鑰不對或沒有權限'
      :r.status===404?p.name+' 沒有「'+p.audioModel+'」這個語音模型，或不支援聽錄音'
      :r.status===429?'太頻繁了，休息一下再試':p.name+' 回報：'+(secrets.redact(j?.error?.message||raw.slice(0,160))||r.status),
      r.status===401?'auth':r.status);
    const result=transcriptOf(format==='text'&&typeof j!=='object'?null:j,raw,lang);
    addUse(p.id,{calls:1,ms:Math.round(performance.now()-t0)});
    return result;
  }finally{
    release();
    signal?.removeEventListener('abort',abort);
  }
}

export function transcriptOf(j,raw='',lang=''){
  const lines=(Array.isArray(j?.segments)?j.segments:[]).flatMap(s=>{
    const text=typeof s?.text==='string'?s.text.trim():'';
    if(!text)return [];
    const at=Number(s.start),end=Number(s.end);
    const timed=s.start!=null&&s.start!==''&&Number.isFinite(at)&&at>=0;
    return [{t:timed?at:0,end:timed&&Number.isFinite(end)&&end>at?end:0,text}];
  });
  const literal=typeof j==='string'?j:j==null&&!/^\s*<(?:!doctype|html)\b/i.test(raw)?raw:'';
  const text=(typeof j?.text==='string'?j.text:literal).trim()||lines.map(l=>l.text).join('\n');
  if(!text)throw new AIError('沒有辨識出文字，請檢查錄音或匯入字幕。','empty');
  if(text.length>500000||lines.reduce((n,l)=>n+l.text.length,0)>500000)throw new AIError('文字超過 50 萬字，請先分段。','size');
  return {text,lines:lines.length?lines:[{t:0,end:0,text}],lang:j?.language||lang};
}
