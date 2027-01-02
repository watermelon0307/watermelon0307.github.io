// Local, lexical retrieval only. No global index or retained results: after a
// branch switch the caller supplies just that branch's earlier visible lines.
const maxBytes=256*1024;
const invalid=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;
const require=(test,code='bad_book')=>{if(!test)throw Error(code);};
export async function readBook(file){
  require(file&&typeof file.name==='string'&&/\.txt$/i.test(file.name)&&
    file.name.length<=160&&!invalid.test(file.name)&&!/[\\/\n\r\t]/.test(file.name));
  require(file.size<=maxBytes,'too_large');
  const bytes=await file.arrayBuffer();
  require(bytes.byteLength<=maxBytes,'too_large');
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('bad_book');}
  text=text.replace(/\r\n?/g,'\n').trim();
  require(text&&!invalid.test(text));
  return {name:file.name,text};
}
const ignored=new Set('the and that this is it an to of in on from for with are you how what where when i 我們 我们 你們 你们 什麼 什么 這個 这个 那個 那个 那裡 哪里 這裡 這是 这是 怎麼 怎么 可以 想要 還有 还有 然後 然后'.split(' '));
const cjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu;
function words(input){
  const terms=new Set();
  const value=input.normalize('NFKC').toLowerCase();
  // Whole Latin words and adjacent CJK pairs also work without a tokenizer.
  for(const run of value.match(cjk)||[]){
    const chars=Array.from(run);
    for(let j=1;j<chars.length;j++)terms.add(chars[j-1]+chars[j]);
    if(chars.length===1&&value.trim()===run)terms.add(run);
  }
  for(const token of value.replace(cjk,' ').match(/[\p{L}\p{N}]{2,}/gu)||[])terms.add(token);
  for(const term of ignored)terms.delete(term);
  return terms;
}
function clip(text,n){
  if(n<=0)return '';
  return text.slice(0,n).replace(/[\uD800-\uDBFF]$/u,'');
}

export function recall({book,lines=[],query,limit=1800}){
  if(!Number.isSafeInteger(limit)||limit<=0||typeof query!=='string')return '';
  const keys=words(clip(query,512));
  if(!keys.size)return '';
  const matches=[];
  function find(text,prefix){
    if(typeof text!=='string')return;
    for(const part of text.split(/\n+/u)){
      const paragraph=part.trim();
      if(!paragraph)continue;
      const chars=Array.from(paragraph);
      for(let start=0;start<chars.length;start+=320){
        const segment=chars.slice(start,start+352).join('');
        let score=0;
        for(const term of words(segment))if(keys.has(term))score++;
        if(!score&&keys.size===1){
          const [single]=keys;
          if(Array.from(single).length===1&&segment.includes(single))score=1;
        }
        if(score)matches.push({segment,score,prefix,index:matches.length});
        if(start+352>=chars.length)break;
      }
    }
  }
  find(book?.text,'[世界書] ');
  for(const line of lines){
    const who=typeof line?.who==='string'?clip(line.who.trim(),40):'';
    const time=typeof line?.time==='string'?clip(line.time.trim(),60):'';
    find(line?.text,'[前情] '+(time?time+'　':'')+(who?who+'　':''));
  }
  matches.sort((a,b)=>b.score-a.score||b.index-a.index);
  const seen=new Set();
  let output='';
  for(const {segment,prefix} of matches){
    if(seen.has(segment))continue;
    const label=(output?'\n':'')+prefix;
    const excerpt=clip(segment,limit-output.length-label.length);
    if(!excerpt)continue;
    seen.add(segment);
    output+=label+excerpt;
    if(output.length>=limit)break;
  }
  return output;
}
