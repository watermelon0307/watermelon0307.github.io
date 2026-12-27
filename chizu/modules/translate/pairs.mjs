import { parseDelimited,toDelimited } from '../../calc/csv.mjs';
import { glossary } from './text.mjs';
const clean=x=>String(x||'').replace(/\s+/g,' ').trim();
const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function readPairs(text,from,to){
  let pairs;
  if(/^\s*(?:<\?xml|<tmx)/i.test(text)){
    if(!globalThis.DOMParser||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('不支援這份術語表 XML。');
    const xml=new DOMParser().parseFromString(text,'application/xml');
    if(xml.documentElement.localName!=='tmx'||xml.querySelector('parsererror'))throw Error('檔案並非有效 TMX。');
    pairs=Array.from(xml.querySelectorAll('tu')).map(row=>{
      const parts=Array.from(row.querySelectorAll('tuv')).map(v=>({k:v.getAttribute('xml:lang')||v.getAttribute('lang'),s:clean(v.querySelector('seg')?.textContent)}));
      const pick=code=>{
        const canon=k=>String(k).toLowerCase().replace('_','-').replace(/^zh-(tw|hk|mo)$/, 'zh-hant').replace(/^zh-(cn|sg)$/, 'zh-hans');
        return parts.find(x=>canon(x.k)===canon(code))||parts.find(x=>canon(x.k).split('-')[0]===code);
      };
      const target=pick(to),source=from==='auto'?parts.find(p=>p!==target):pick(from);
      return [source?.s,target?.s];
    }).filter(r=>r.every(Boolean));
  }else{
    const {rows,broken}=parseDelimited(text);
    if(broken)throw Error('術語表的引號沒有配對，請先修正檔案。');
    pairs=rows.map(r=>r.map(clean)).filter(r=>r[0]&&r[1]);
    if(/^(原文|來源|source|term)$/i.test(pairs[0]?.[0]))pairs.shift();
  }
  if(!pairs.length)throw Error('找不到對應語言的兩欄原文和譯文。');
  return glossary(pairs.map(([a,b])=>a+'\t'+b).join('\n')).map(p=>p.join(/[=＝→]/.test(p[0])?'\t':' = ')).join('\n');
}
export const asCSV=pairs=>'\uFEFF'+toDelimited([['原文','譯文'],...pairs],',',{guard:true});
export function asTMX(pairs,from,to){
  if(from==='auto')throw Error('匯出 TMX 前請先選擇原文語言。');
  const part=(code,s)=>`<tuv xml:lang="${esc(code)}"><seg>${esc(s)}</seg></tuv>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<tmx version="1.4"><header creationtool="Chizu" creationtoolversion="1" segtype="sentence" o-tmf="Chizu" adminlang="zh-Hant" srclang="${esc(from)}" datatype="plaintext"/><body>${pairs.map(([a,b])=>'<tu>'+part(from,a)+part(to,b)+'</tu>').join('\n')}</body></tmx>`;
}
