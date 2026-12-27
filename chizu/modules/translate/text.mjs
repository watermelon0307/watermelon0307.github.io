// 時間碼、字幕序號、Markdown 程式碼和純空白保留在本機；模型只接收要翻譯的段落。
export const languages=[
  ['zh-Hant','繁體中文'],['zh-Hans','簡體中文'],['en','英文'],['ja','日文'],['ko','韓文'],
  ['fr','法文'],['de','德文'],['es','西班牙文'],['pt','葡萄牙文'],['it','義大利文'],
  ['nl','荷蘭文'],['vi','越南文'],['th','泰文'],['id','印尼文'],['ms','馬來文'],
  ['ar','阿拉伯文'],['hi','印地文'],['tr','土耳其文'],['ru','俄文'],['uk','烏克蘭文'],
  ['pl','波蘭文'],['sv','瑞典文'],['fil','菲律賓文'],['yue','粵語']
].map(([v,label])=>({v,label}));
export const nameOf=k=>languages.find(x=>x.v===k)?.label||'自動辨識';
export const latinOrCjk=text=>{
  const s=text.trim();
  if(/[\u3040-\u30ff]/.test(s))return 'ja';
  if(/[\uac00-\ud7af]/.test(s))return 'ko';
  if(/[\u0e00-\u0e7f]/.test(s))return 'th';
  if(/[\u0600-\u06ff]/.test(s))return 'ar';
  if(/[\u0900-\u097f]/.test(s))return 'hi';
  if(/[\u3400-\u9fff]/.test(s))return 'zh';
  return '';
};
const timeCode=/^\s*(?:\d{1,3}:)?\d\d:\d\d[.,]\d{3}\s*-->\s*(?:\d{1,3}:)?\d\d:\d\d[.,]\d{3}/;
const stamp=/^(\s*(?:\[(?:p\.\d+|\d+:\d+(?::\d+)?)\]|#{1,6}\s+|[-*+]\s+|>\s+)?\s*)/;
const marker=/^\s*(?:\u0060{3,}|\u007e{3,})/;
export function splitSource(text){
  if(!text?.trim()||text.length>100000)throw Error('請輸入十萬字以內的內容。');
  const lines=text.replace(/\r\n?/g,'\n').split('\n');
  const pieces=[],blocks=[];
  let code='',vttBlock=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i],s=line.trim(),fence=marker.exec(line)?.[0].trim()[0];
    if(fence&&(code===''||code===fence)){
      code=code?'':fence;
      pieces.push({raw:line});continue;
    }
    if(!s)vttBlock=false;
    if(/^WEBVTT\b/.test(lines[0])&&/^(?:NOTE|STYLE|REGION)(?:$|\s)/.test(s))vttBlock=true;
    if(code||vttBlock||!s||timeCode.test(line)||(timeCode.test(lines[i+1]||'')&&(!i||!lines[i-1].trim()||/^\d+$/.test(s)))||
       /^WEBVTT\b|^\[p\.\d+\]$|^https?:\/\/\S+$|^[\d.\s=+/*_#-]+$/i.test(s)){
      pieces.push({raw:line});continue;
    }
    const prefix=stamp.exec(line)[0],content=line.slice(prefix.length).trimEnd();
    if(!content){pieces.push({raw:line});continue;}
    const refs=[];
    // 使用 code point 切段，不會把表意文字或表情符號的代理對切開。
    const chars=Array.from(content);
    for(let j=0;j<chars.length;){
      let end=Math.min(j+640,chars.length);
      if(end<chars.length)for(let n=end;n>j+360;n--)if(/[\s。！？；.?!]/.test(chars[n-1])){end=n;break;}
      const raw=chars.slice(j,end).join('');
      if(raw.trim()){
        refs.push({id:blocks.length,before:raw.slice(0,raw.length-raw.trimStart().length),gap:raw.slice(raw.trimEnd().length)});
        blocks.push({id:blocks.length,source:raw.trim()});
      }else refs[refs.length-1].gap+=raw;
      j=end;
    }
    pieces.push({prefix,refs,suffix:line.slice(prefix.length+content.length)});
  }
  if(!blocks.length)throw Error('沒有需要翻譯的文字。');
  return {blocks,pieces};
}
export function assemble(doc,translations={},bilingual=false){
  return doc.pieces.map(item=>{
    if('raw' in item)return item.raw;
    const render=(map,original=false)=>item.prefix+item.refs.map(r=>{
      const text=original?doc.blocks[r.id].source:map[r.id]||doc.blocks[r.id].source;
      return r.before+text+r.gap;
    }).join('')+item.suffix;
    return bilingual?render({},true)+'\n'+render(translations):render(translations);
  }).join('\n');
}
export function glossary(text){
  const terms=new Map();
  for(const row of String(text||'').split(/\r?\n/)){
    if(!row.trim())continue;
    const m=(row.includes('\t')?/^([^\t]+)\t([^\t]+)$/:/^(.+?)\s*(?:=>|＝|=|→)\s*(.+)$/).exec(row);
    const a=m?.[1].trim(),b=m?.[2].trim();
    if(!a||!b||a.length>120||b.length>250)throw Error('術語表每行請填「原文 = 譯文」。');
    if(terms.has(a)&&terms.get(a)!==b)throw Error('同一個術語有兩種譯法，請先核對。');
    terms.set(a,b);
    if(terms.size>500)throw Error('請分成每份最多 500 個術語。');
  }
  return [...terms].sort((a,b)=>b[0].length-a[0].length);
}
export function groupForAI(rows,limit=2600){
  const groups=[];let batch=[],n=0;
  for(const row of rows){
    const size=JSON.stringify(row).length;
    if(batch.length&&(n+size>limit||batch.length>=20)){groups.push(batch);batch=[];n=0;}
    batch.push(row);n+=size;
  }
  if(batch.length)groups.push(batch);
  return groups;
}
export function readTranslations(request,data){
  const rows=data?.translations;
  if(!Array.isArray(rows)||rows.length!==request.length)throw Error('模型回傳的段落不完整。可保留已完成的內容再試。');
  const wanted=new Set(request.map(r=>r.id)),map={};
  for(const r of rows){
    if(!r||!wanted.delete(r.id)||typeof r.text!=='string'||!r.text.trim()||r.text.length>8000)
      throw Error('段落編號或文字不完整，請重試。');
    map[r.id]=r.text.trim().replace(/[\r\n]+/g,' ');
  }
  return map;
}
export function exactTerms(blocks,terms){
  const termMap=new Map(terms),out={};
  for(const b of blocks)if(termMap.has(b.source))out[b.id]=termMap.get(b.source);
  return out;
}
export function languageTag(code){
  return ({'zh-Hant':'zh-TW','zh-Hans':'zh-CN',ja:'ja-JP',en:'en-US',ko:'ko-KR',yue:'yue-Hant-HK'})[code]||code;
}
