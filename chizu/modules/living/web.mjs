// 公開來源採一次性讀取。只容許 HTTPS，略過瀏覽器登入資料和重新導向，不下載正文中引用的資產。
import { extractArticle } from '../../fmt/readable.mjs';

export function publicLink(raw){
  if(!raw)return '';
  let u;
  try{u=new URL(String(raw));}catch{throw Error('請填完整的 HTTPS 網址。');}
  if(u.protocol!=='https:'||u.username||u.password||u.href.length>2048)
    throw Error('請使用沒有帳號密碼的 HTTPS 網址。');
  u.hash='';
  return u.href;
}
export function videoPlatform(url){
  return /^(.*\.)?(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|xiaohongshu\.com|xhslink\.com)$/.test(new URL(url).hostname);
}
export async function payload(raw,{json=false,signal,limit=5000000}={}){
  const url=publicLink(raw);
  if(!url)throw Error('請填寫網址。');
  const ac=new AbortController(),stop=()=>ac.abort(),timer=setTimeout(stop,20000);
  signal?.addEventListener('abort',stop,{once:true});
  const size=()=>{stop();throw Error('檔案太大，請改貼摘錄。');};
  try{
    if(signal?.aborted)throw Error('已停止。');
    const r=await fetch(url,{signal:ac.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
    const mime=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!r.ok)throw Error('來源暫時無法讀取。');
    if(json?!/(?:\/|\+)json$/.test(mime):!['text/html','text/plain','application/xhtml+xml'].includes(mime))throw Error('來源格式無法辨識。');
    if(Number(r.headers.get('content-length'))>limit)size();
    const reader=r.body?.getReader(),decoder=new TextDecoder();
    let text='',n=0;
    if(reader){
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        n+=value.byteLength;
        if(n>limit)size();
        text+=decoder.decode(value,{stream:true});
      }
      text+=decoder.decode();
    }else{
      const buf=await r.arrayBuffer();if(buf.byteLength>limit)size();
      text=decoder.decode(buf);
    }
    return json?JSON.parse(text):{mime,text};
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
}
export async function articleAt(raw,signal){
  const url=publicLink(raw);
  if(!url||videoPlatform(url))throw Error('請使用文章連結，或上傳檔案、字幕與文字。');
  const {mime,text}=await payload(url,{signal});
  const row=mime==='text/plain'?{text}:extractArticle(text,url);
  if(!row.text?.trim())throw Error('網頁沒有可讀的內文，請貼上文字。');
  return {title:row.title||new URL(url).host,url,author:row.byline||'',published:row.published||'',publisher:row.siteName||'',text:row.text.trim()};
}
