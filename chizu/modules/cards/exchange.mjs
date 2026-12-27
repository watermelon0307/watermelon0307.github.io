import { parseDelimited,toDelimited } from '../../calc/csv.mjs';
import { maxBatch,cardFields,fingerprint } from './model.mjs';

const row=(v,i)=>{
  try{
    const [front,back,hint,...extra]=Array.isArray(v)?v:[v?.front,v?.back,v?.hint];
    if(extra.some(x=>String(x).trim())||[front,back,hint].some(x=>x!=null&&!['string','number'].includes(typeof x)))throw Error('請依序填入正面、背面和提示。');
    return cardFields({front,back,hint});
  }catch(e){throw Error('第 '+(i+1)+' 筆 · '+e.message);}
};
const header=/^(?:正面|題目|问题|問題|原文|front|term|question)$/i;
const answer=/^(?:背面|答案|譯文|译文|back|definition|answer)$/i;
export function parseCards(value,format=''){
  const text=String(value||'').replace(/^\uFEFF/,'').trim();
  if(!text)throw Error('請先輸入卡片內容。');
  if(text.length>1000000)throw Error('每次匯入請控制在 1 MB 以內。');
  let list;
  if(format==='json'||/^\[\s*[{[]/.test(text)){
    try{list=JSON.parse(text);}catch{throw Error('請檢查 JSON 格式。');}
    if(!Array.isArray(list))throw Error('請使用由正面與背面組成的 JSON 陣列。');
  }else{
    const lines=text.split(/\r?\n/);
    const splitLines=!['tsv','csv'].includes(format)&&!text.includes('\t')&&lines.every(l=>!l.trim()||l.includes('＝')||/\s=\s/.test(l));
    if(splitLines)list=lines.filter(l=>l.trim()).map(l=>l.split(/\s*＝\s*|\s+=\s+/));
    else{
      const {rows,broken}=parseDelimited(text,{delimiter:format==='tsv'?'\t':null});
      if(broken)throw Error('引號沒有成對，請檢查匯入檔。');
      list=rows.filter(r=>r.some(c=>c.trim()));
    }
    if(header.test(list[0]?.[0]?.trim())&&answer.test(list[0]?.[1]?.trim()))list.shift();
  }
  if(!list.length||list.length>maxBatch)throw Error('一次可以加入 1 到 500 張卡片。');
  return list.map(row);
}
export async function fromText(text,style='mix'){
  const src=String(text||'').trim();
  if(src.length>20000)throw Error('請先選取兩萬字以內的段落。');
  const {quizFrom}=await import('../../text/cards.mjs');
  const rows=quizFrom(src,{count:24,types:style==='cloze'?['cloze']:style==='short'?['short']:['cloze','short']});
  if(!rows.length)throw Error('沒有找到適合出題的段落。可以試試有定義或因果關係的內容，或手動寫一張卡。');
  return rows.map(({q,answer})=>[q,answer]).map(row);
}
export function choices(rows,saved){
  const seen=new Set(saved.map(fingerprint));
  return rows.map(c=>{
    const key=fingerprint(c),pick=!seen.has(key);
    seen.add(key);
    return {...c,pick,duplicate:!pick};
  });
}
export const exportCards=(cards,format)=>format==='json'?
  JSON.stringify(cards.map(c=>({front:c.front,back:c.back,hint:c.hint||''})),null,2):
  '\uFEFF'+toDelimited([['正面','背面','提示'],...cards.map(c=>[c.front,c.back,c.hint||''])],format==='tsv'?'\t':',',{guard:true});
