import { publicLink } from '../living/web.mjs';

const tidy=(t,n)=>String(t??'').replace(/\s+/g,' ').trim().slice(0,n);
const required=(t,n,name)=>{
  const x=String(t??'').trim();
  if(!x||x.length>n)throw Error('請填寫'+name+'，最多 '+n.toLocaleString('en-US')+' 字。');
  return x;
};
export const positions=['相關背景','支持','補充','不同觀點','仍待查證'];
export const topicTitle=x=>required(x,120,'研究問題');
export function origin(x,id,today){
  const text=String(x.text||'').trim(),url=publicLink(x.url);
  if(!text&&!url)throw Error('請提供來源網址或可核對的文字。');
  if(text.length>80000)throw Error('請選擇 80,000 字以內的內容。');
  return {id,title:required(x.title,300,'來源標題'),text,url,format:tidy(x.format,32)||'手動摘錄',
    author:tidy(x.author,160),publisher:tidy(x.publisher,130),published:tidy(x.published,64),
    provider:tidy(x.provider,60),retrieved:today};
}
export const keyOf=x=>x.url?publicLink(x.url).replace(/\/$/,''):x.title.trim()+'\n'+x.text;
export function include(list,additions){
  const seen=new Set(list.map(keyOf));
  let n=list.reduce((n,s)=>n+s.text.length,0),rows=[];
  for(const s of additions){
    const k=keyOf(s);
    if(seen.has(k))continue;
    n+=s.text.length;
    if(n>300000||list.length+rows.length>=60)throw Error('這份研究最多可收錄 60 份來源、合計 30 萬字，請分成兩份研究。');
    rows.push(s);seen.add(k);
  }
  return [...list,...rows];
}
export function cite(s,style='short'){
  const year=s.published?.match(/\d{4}/)?.[0],date=year||'無日期';
  if(style==='apa')return [s.author?s.author+'.':s.title+'.','('+date+').',s.author&&s.title+'.',s.publisher&&s.publisher+'.',s.url].filter(Boolean).join(' ');
  if(style==='mla')return [s.author&&s.author+'.','“'+s.title+'.”',s.publisher&&s.publisher+',',!!s.published&&s.published+'.',s.url,s.url&&s.retrieved&&'查閱日期 '+s.retrieved+'.'].filter(Boolean).join(' ');
  return [s.author,s.title,s.publisher,s.published,s.url,s.url&&s.retrieved&&'查閱於 '+s.retrieved].filter(Boolean).join(' · ');
}
export function evidence(s,x,id){
  if(!s?.text)throw Error('這份資料還沒有可核對的內文。');
  const quote=required(x.quote,800,'原文'),at=s.text.indexOf(quote);
  if(at<0)throw Error('在這份來源中找不到相同的原文，請核對字句與標點。');
  const topic=required(x.topic,64,'比較項目');
  return {id,sid:s.id,topic,quote,at,stance:positions.includes(x.stance)?x.stance:positions[0],note:tidy(x.note,500)};
}
export function excerpts(text,query='',size=320,max=16){
  const pieces=text.split(/[\r\n]+|[。？！!?]+(?=[^\s」』”])/).map(s=>s.trim()).filter(Boolean);
  const words=tidy(query,240).toLowerCase().split(/[\s、，,.。？!！?]+/).filter(Boolean);
  const lines=[];
  for(const piece of pieces){
    for(let i=0;i<piece.length;i+=size){
      const part=piece.slice(i,i+size);
      const score=words.filter(w=>part.toLowerCase().includes(w)).length;
      if(!words.length||score)lines.push({value:part,score});
      if(lines.length>=2000)break;
    }
  }
  return lines.sort((a,b)=>b.score-a.score).slice(0,max).map(r=>r.value);
}
export function matrix(d){
  const groups=new Map();
  for(const e of d.evidence){
    const i=d.sources.findIndex(x=>x.id===e.sid);
    if(i<0||d.sources[i].text.indexOf(e.quote)===-1)continue;
    const list=groups.get(e.topic)||[];
    list.push({...e,index:i+1});
    groups.set(e.topic,list);
  }
  return [...groups].map(([topic,rows])=>({topic,rows,count:new Set(rows.map(e=>e.sid)).size}));
}
export function packet(d){
  const facts=matrix(d).flatMap(g=>g.rows);
  const slots=new Map(),evidence=facts.map((x,i)=>{
    if(!slots.has(x.index))slots.set(x.index,slots.size+1);
    return {number:i+1,source:slots.get(x.index),theme:x.topic,stance:x.stance,quote:x.quote};
  });
  if(slots.size<2)throw Error('請先從至少兩份來源各選一段可核對的引文。');
  const data={question:d.title,sources:[...slots].map(([i,n])=>({number:n,title:d.sources[i-1].title})),evidence};
  if(JSON.stringify(data).length>24000)throw Error('引文過長，請縮短後再整理。');
  return {facts,data};
}
export function checkedReport(d,payload){
  const {facts}=packet(d);
  if(!Array.isArray(payload?.sections)||!payload.sections.length||payload.sections.length>15)throw Error('報告缺少可核對的章節。');
  const used=new Set();
  const sections=payload.sections.map(s=>{
    const heading=required(s?.heading,80,'章節標題'),text=required(s?.text,1200,'說明');
    if(/https?:|\[[0-9]+\]|[\u0000-\u0008<>]/i.test(heading+text))throw Error('模型加入了不在來源中的引註格式，已保留原稿。');
    if(!Array.isArray(s.refs)||!s.refs.length||s.refs.length>16)throw Error('每段都要有引文。');
    const refs=[...new Set(s.refs)].map(i=>{
      if(!Number.isInteger(i)||i<1||i>facts.length)throw Error('找不到這個引文編號。');
      const x=facts[i-1];
      used.add(x.sid);return x.id;
    });
    return {heading,text,refs};
  });
  if(used.size<2)throw Error('報告僅引用一份來源，請重新比較。');
  return sections;
}
export function review(d,sections=d.report||[]){
  const rows=matrix(d).flatMap(g=>g.rows);
  const lookup=new Map(rows.map(e=>[e.id,e]));
  return sections.map(s=>({...s,evidence:s.refs.map(id=>lookup.get(id)).filter(Boolean)}))
    .filter(s=>s.evidence.length&&s.evidence.length===s.refs.length);
}
// 外部網站、引文或模型產生的內容應當成文字，避免 Markdown 閱讀器依指示連線取圖。
const printable=v=>String(v).replace(/[\\[\]<>`*_|!#]/g,'\\$&').replace(/(^|\n)( {0,3})([-+>] |\d+\. )/g,'$1$2\\$3');
export function documentText(d,style='short',sections=d.report||[]){
  const out=['# '+printable(d.title),''];
  for(const s of review(d,sections)){
    const links=[...new Set(s.evidence.map(x=>x.index))].map(i=>'['+i+']').join(' ');
    out.push('## '+printable(s.heading),'',printable(s.text)+' '+links,'');
  }
  for(const g of matrix(d)){
    out.push('## '+printable(g.topic),'');
    for(const q of g.rows)out.push(`- ${printable(q.stance)} [${q.index}] 「${printable(q.quote)}」`+(q.note?'　'+printable(q.note):''));
    out.push('');
  }
  out.push('## 參考資料','');
  d.sources.forEach((s,i)=>out.push(`[${i+1}] ${printable(cite(s,style))}`,''));
  return out.join('\n');
}
