// 僅供畫面上的文字搜尋。對帳編號、退款配對、分類規則與原始欄位保留原值。
import {fold} from '../../text/hans.mjs';

const normalize=value=>fold(String(value??'').normalize('NFKC').toLowerCase()).replaceAll('账','帐');

// 有日期分隔符或年月單位才查日期，避免查編號 12 時命中整個十二月。
function dateKey(word){
  if(/^\d{4}年$/.test(word))return word.slice(0,4)+'-';
  const found=/^(\d{4})[./-](\d{1,2})$/.exec(word)
    ||/^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(word)
    ||/^(?:(\d{4})年)?(\d{1,2})月(?:(\d{1,2})日?)?$/.exec(word)
    ||/^(?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})$/.exec(word);
  if(!found)return '';
  const [,y='',m,d]=found;
  if(+m<1||+m>12||(d&&(+d<1||+d>31)))return '';
  return y+'-'+m.padStart(2,'0')+(d?'-'+d.padStart(2,'0'):'');
}

function parts(query){
  const q=query&&normalize(query).trim();
  return q?[...new Set(q.split(/\s+/))].map(word=>({word,date:dateKey(word)})):[];
}

// 每個詞都要出現在同一筆紀錄，欄位之間不拼成新詞。
export function textFilter(query){
  const terms=parts(query);
  if(!terms.length)return null;
  return (fields,...dates)=>{
    let text;
    return terms.every(({word,date})=>{
      if(date&&dates.some(Boolean)){
        const at=date.startsWith('-')?4:0;
        return dates.some(d=>typeof d==='string'&&d.startsWith(date,at));
      }
      text??=normalize(fields.join('\n'));
      return text.includes(word);
    });
  };
}

// 顯示命中的原欄位，不把比對用的簡體字、半形字寫回畫面。
export function hitField(query){
  const words=parts(query).filter(t=>!t.date).map(t=>t.word);
  if(!words.length)return null;
  return value=>{
    const text=normalize(value);
    return words.some(word=>text.includes(word));
  };
}
