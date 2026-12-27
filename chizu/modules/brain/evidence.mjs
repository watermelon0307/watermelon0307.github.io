// 本機問答只摘錄可定位的原文。權重決定順序，不是答案正確的機率。
import {fold} from '../../text/hans.mjs';
import {tokens} from '../../text/seg.mjs';
import {isStop} from '../../text/lexicon.mjs';
import {synonymsOfFolded} from '../../text/synonyms.mjs';

const noise=new Set(('查 查找 找 找出 搜 搜寻 搜索 帮 帮忙 告诉 笔记 知识库 根据 记录 资料 内容 提到 写过 什么 什么时候 哪些 多少 何时'+
  ' 里面 有没有 请问 相关 请 回答 问题 整理 事情 关于 我的 一下 了吗 说明 哪里 为何 怎么 怎么样 为什么'+
  ' show tell find according notes know explain when which where how what why who whom please'+
  ' いつ なに どこ どう メモ 언제 어디 누구').split(' '));
const unit=/^[\u3040-\u30ff\u3400-\u9fff]$/;
const cues=[
  [/时间|日期|什么时候|哪天|几号|几月|何时|几[点时]|截止|几点|期限|when\b|date\b|deadline\b|いつ|언제/,/\d{1,4}(?: *[年月日周号点时分:/.-])|(?:周|星期|礼拜)[一二三四五六日天]|上午|下午|晚上|中午|截至|截止|缴交|due\b|by\b|deadline\b/],
  [/多少|几[个人次份]|金额|价钱|how (?:much|many)|いくら|얼마/,/[0-9]|[一二三四五六七八九十百千]{1,6}[万人份次元]/],
  [/哪里|哪边|地点|哪一层|地址|场地|where\b|どこ|어디/,/地点|大楼|教室|[区市路街馆楼层室站]|room\b|floor\b/],
  [/谁|哪位|负责|who\b|担当|누구/,/负责|联络|交给|担任|主讲|讲师|老师|负责人|assigned to|owner/],
  [/原因|为什么|为何|why\b|どうして|왜/,/原因|由于|因为|导致|因此|所以|because|due to/]
];
function terms(text){
  const out=[];
  for(const t of tokens(text)){
    const w=t.text,prev=out[out.length-1];
    if(t.type==='punct'||isStop(w)||noise.has(w))continue;
    if(unit.test(w)&&prev?.single&&prev.to===t.from){
      prev.text+=w;
      prev.to=t.to;
    }else out.push({text:w,to:t.to,single:unit.test(w)});
  }
  return out.map(x=>x.text);
}
export function intent(input){
  const question=String(input??'').trim();
  if(!question||question.length>360)throw Error('請輸入 1 至 360 字的問題。');
  const text=fold(question);
  const strict=[];
  const rest=text.replace(/「([^」]{1,140})」|“([^”]{1,140})”|"([^"]{1,140})"/g,(_,a,b,c)=>{
    const x=(a||b||c).trim();
    if(x)strict.push(x);
    return ' ';
  });
  const unique=[...new Set([...strict,...terms(rest)])];
  if(!unique.length)throw Error('請加入主題，或用引號框住要找的原文。');
  if(unique.length>28)throw Error('問題太長，請留一個重點。');
  const groups=unique.map(word=>{
    const exact=strict.includes(word),variations=new Set(exact?[]:synonymsOfFolded(word));
    variations.delete(word);
    if(!exact&&/^[a-z]{4,}s$/.test(word))variations.add(word.slice(0,-1));
    return {word,exact,alts:[...variations].filter(s=>s.length>1).slice(0,12),
      weight:exact?5:word.length===1?0.42:word.length>3?1.6:1};
  });
  return {question,groups,cue:cues.find(([pattern])=>pattern.test(text))?.[1]};
}

// 摘錄保留段落與 UTF-16 位置。沒有標點的長段落留重疊區，避免漏掉跨界的關鍵字。
export function* passages(text){
  let paragraph=0;
  for(const line of text.matchAll(/[^\r\n]+/g)){
    const body=line[0].trim();
    if(!body)continue;
    paragraph++;
    const start=line.index+line[0].indexOf(body);
    let from=0;
    while(from<body.length){
      let to=from+300,cut=false;
      if(to<body.length){
        const end=body.slice(from+120,to).search(/[。！？!?](?:[」』”])?|[.](?=\s)/);
        if(end>=0)to=from+120+end+1;
        else cut=true;
        if(/[\udc00-\udfff]/.test(body[to]))to--;
      }else to=body.length;
      const raw=body.slice(from,to),quote=raw.trim();
      if(quote){
        const at=start+from+raw.indexOf(quote);
        yield {quote,at,paragraph};
      }
      from=cut?to-144:to;
      if(/[\udc00-\udfff]/.test(body[from]))from++;
    }
  }
}
function locate(text,word){
  let i=-1;
  do {
    i=text.indexOf(word,i+1);
    if(i<0)return -1;
    if(/^[a-z0-9]/.test(word)&&/[a-z0-9]/.test(text[i-1]||''))continue;
    if(/[a-z0-9]$/.test(word)&&/[a-z0-9]/.test(text[i+word.length]||''))continue;
    return i;
  }while(i<text.length);
  return -1;
}
function weight(ctx,title,quote){
  const text=fold(quote),marks=[];
  let match=0,words=0,main=0,score=0;
  for(const {word,alts,weight,exact} of ctx.groups){
    const direct=locate(text,word),caption=locate(title,word)>=0;
    let at=direct,term=word;
    if(at<0){
      if(exact)return;
      for(const a of alts){
        const index=locate(text,a);
        if(index>=0){at=index;term=a;break;}
      }
    }
    if(at<0&&!caption)continue;
    match++;
    if(weight>=1||ctx.groups.length===1)main++;
    if(at>=0){
      marks.push([at,at+term.length]);
      score+=weight*(direct>=0?3:1.6);
      words++;
    }
    if(caption)score+=weight*1.55;
  }
  if(!match||!main||(!words&&match<ctx.groups.length))return;
  if(match<Math.ceil(ctx.groups.length/2))return;
  const order=marks.sort((a,b)=>a[0]-b[0]);
  if(words>1)score+=Math.min(words,4)/(1+(order[order.length-1][0]-order[0][0])/60);
  if(ctx.cue?.test(text))score+=3.1;
  if(/[?？]\s*$/.test(quote))score-=1.5;
  const ranges=[];
  for(const pair of order){
    const last=ranges[ranges.length-1];
    if(last&&last[1]>=pair[0])last[1]=Math.max(last[1],pair[1]);
    else ranges.push(pair);
  }
  return {score:score+match/ctx.groups.length*2,marks:ranges};
}
const rank=(a,b)=>b.score-a.score||a.at-b.at;
export function* inspect(doc,ctx){
  const title=fold(doc.title),picks=[];
  let n=0;
  for(const row of passages(doc.text)){
    const hit=weight(ctx,title,row.quote);
    if(hit){
      const item={...row,...hit,id:doc.id};
      const twin=picks.findIndex(p=>p.quote===item.quote||(p.paragraph===item.paragraph&&p.at+p.quote.length>item.at));
      if(twin===-1||rank(item,picks[twin])<0){
        if(twin!==-1)picks.splice(twin,1);
        picks.push(item);
        picks.sort(rank);
        if(picks.length>3)picks.pop();
      }
    }
    if(++n%64===0)yield;
  }
  return picks;
}
export function choose(list,limit=8){
  const sorted=list.slice().sort(rank),picked=[],seen=new Set(),more=[];
  for(const x of sorted){
    if(seen.has(x.id))more.push(x);
    else{picked.push(x);seen.add(x.id);}
    if(picked.length===limit)break;
  }
  return picked.concat(more).slice(0,limit);
}
export function excerpt(doc,item,margin=220){
  if(doc?.id!==item.id||doc.text.slice(item.at,item.at+item.quote.length)!==item.quote)throw Error('來源已變更，請重新查詢。');
  const end=item.at+item.quote.length;
  const a=Math.max(0,item.at-margin),b=end+margin;
  const border=i=>/[\udc00-\udfff]/.test(doc.text[i])?i-1:i;
  return {before:doc.text.slice(border(a),item.at),after:doc.text.slice(end,border(b))};
}

// 模型的每段回答都必須能在送出的那一段中找到逐字引文。未引用的推論不混入本機摘錄。
export function grounded(reply,passages){
  let parsed;
  try{
    parsed=JSON.parse(String(reply).trim().replace(/^`{3}(?:json)?\s*/i,'').replace(/\s*`{3}$/,''));
  }catch{return [];}
  if(!Array.isArray(parsed))return [];
  return parsed.flatMap(row=>{
    const n=row?.source,line=typeof row?.answer==='string'?row.answer.trim():'',quote=typeof row?.quote==='string'?row.quote.trim():'';
    if(!Number.isInteger(n)||n<1||n>passages.length||!line||line.length>400||quote.length<4||!passages[n-1].quote.includes(quote))return [];
    return [{source:n,answer:line,quote}];
  }).slice(0,6);
}
