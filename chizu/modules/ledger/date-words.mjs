// 記帳省略年份時，月日指向最近已發生的那天。明寫的年份要原樣保留，交由待確認處理。
import {makeDate,addMonths,addDays,weekday,toNumber} from '../../text/when.mjs';

const offset={大前天:-3,前天:-2,前晚:-2,昨天:-1,昨日:-1,昨晚:-1,今天:0,今日:0,今晚:0,今早:0,剛剛:0,剛才:0};
const when=/大前天|前天|前晚|昨天|昨日|昨晚|今天|今日|今晚|今早|剛剛|剛才/g;
const yearWords={前年:-2,去年:-1,今年:0,明年:1,後年:2};
const separator=/(?:^|[^\d/.])((?:(\d{3,4})[ \t]*([./-])[ \t]*|(前年|去年|今年|明年|後年)[ \t]*)?(\d{1,2})[ \t]*([./-])[ \t]*(\d{1,2})(?:日|號|号)?)(?![\d/])/g;
const written=/((?:(?:民[國国])?([0-9]{3,4}|[〇零一二三四五六七八九]{4})年|(前年|去年|今年|明年|後年)[ \t]*)?(\d{1,2}|[〇零一二三四五六七八九十]{1,3})[ \t]*月[ \t]*(\d{1,2}|[〇零一二三四五六七八九十]{1,3})(?:[ \t]*[日號号]|(?![\d元塊块筆件份次])))/g;
const month=/((上上|上|這|这|本|下)[個个]?月[ \t]*(\d{1,2}|[〇零一二三四五六七八九十]{1,3})[ \t]*[日號号])/g;
const week=/((上上|上|這|这|本|下)[個个]?(?:週|周|禮拜|礼拜|星期)([一二三四五六日天1-7]))/g;
const normalize=s=>s.replace(/[０-９．／－]/g,x=>String.fromCharCode(x.charCodeAt(0)-0xfee0));
const move=word=>({上上:-2,上:-1,下:1}[word]||0);
const n=s=>toNumber(s);
function fromYear(T,raw,word,m,d){
  const y=raw?n(raw)+(raw.length===3?1911:0):Number(T.slice(0,4))+(yearWords[word]||0);
  const value=makeDate(y,m,d);
  if(!raw&&!word&&('0'+m).slice(-2)+'-'+('0'+d).slice(-2)>T.slice(5))return makeDate(y-1,m,d);
  return value;
}
export function dateSpans(value,T){
  const text=normalize(String(value||''));
  const spans=[];
  const take=(match,date)=>{
    const token=match[1]||match[0],end=match.index+match[0].length;
    spans.push({date,start:end-token.length,end,raw:token.trim()});
  };
  for(const m of text.matchAll(separator)){
    // 7-11、金額小數與折扣比例不是月日。
    if(m[2]?m[3]!==m[6]:m[6]!=='/')continue;
    if(!m[2]&&/^[ \t]*(?:折|件|打(?!車|车|的|卡)|份|杯|瓶|公斤|公升|人(?!民幣|民币)|盒)/.test(text.slice(m.index+m[0].length)))continue;
    take(m,fromYear(T,m[2],m[4],+m[5],+m[7]));
  }
  for(const m of text.matchAll(written))take(m,fromYear(T,m[2],m[3],n(m[4]),n(m[5])));
  for(const m of text.matchAll(month)){
    const [y,mon]=addMonths(T,move(m[2])).split('-');
    take(m,makeDate(+y,+mon,n(m[3])));
  }
  for(const m of text.matchAll(week)){
    const w=/[日天]/.test(m[3])?7:n(m[3]);
    take(m,addDays(T,7*move(m[2])+w-weekday(T)));
  }
  for(const m of text.matchAll(when))take(m,addDays(T,offset[m[0]]));
  return spans.sort((a,b)=>a.start-b.start);
}

export function withoutDates(text,spans,fill=' '){
  let result='',at=0;
  for(const span of spans){
    if(span.start<at)continue;
    result+=text.slice(at,span.start)+fill.repeat(span.end-span.start);
    at=span.end;
  }
  return result+text.slice(at);
}
