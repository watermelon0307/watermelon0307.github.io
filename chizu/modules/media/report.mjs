// 不會呼叫模型、存檔、讀全站索引。整理結果、引用位置與待辦都只從已選文字產生。
import {summarize} from '../../text/summary.mjs';
import {extractTasks} from '../../text/tasks.mjs';
import {keywords} from '../../text/keywords.mjs';
import {compareVersions,versionText,excerpt} from '../../text/versions.mjs';
import {parseTrack,when,chapters,chapterTitle} from './timeline.mjs';

const LIMIT=50000;
const focus=s=>excerpt(s.trim().replace(/[ \r\n\t]+/g,' '),0,280);
const names=f=>'['+(f.index+1)+'] '+f.name.replace(/[\r\n]/g,' ');
const words=(text,top)=>keywords(text,{top}).map(k=>k.word);

function readDoc(f,index,mode,strict){
  const timed=mode==='時間軸與章節';
  const raw=f.text.replace(/\r\n?/g,'\n'),track=f.stats||mode==='程式解釋'?[]:parseTrack(raw,timed&&strict,!timed);
  const sample=track.length?track.map(r=>r.text).join('\n'):raw;
  // 摘錄稿和原文使用不同座標。重複的句子和排過序的字幕，必須依段落而非文字搜尋對位。
  let start=0;
  const segments=[];
  for(const r of track){
    if(start>=LIMIT)break;
    const length=Math.min(LIMIT-start,r.text.length);
    segments.push({...r,start,to:r.from+length,text:r.text.slice(0,length)});
    start+=r.text.length+1;
  }
  return {name:f.name,index,raw,track,segments,stats:f.stats,body:sample.slice(0,LIMIT),partial:sample.length>LIMIT};
}
function anchor(doc,from,to){
  const before=doc.raw.slice(0,from);
  const page=/\.pdf$/i.test(doc.name)?[...before.matchAll(/^\[p\.(\d+)\]$/gm)].at(-1)?.[1]:null;
  const line=1+(before.match(/\n/g)||[]).length;
  return {index:doc.index,from,to,line,page,text:doc.raw.slice(from,to)};
}
const range=(doc,row)=>row.t==null?anchor(doc,row.from,row.to):
  {index:doc.index,from:row.from,to:row.to,stamp:when(row),text:row.text};
function referenceAt(doc,from,to){
  if(!doc.track.length)return anchor(doc,from,to);
  const row=doc.segments.find(r=>from>=r.start&&from<r.start+r.text.length);
  if(!row)return null;
  const a=row.from+from-row.start,b=Math.min(row.to,row.from+to-row.start);
  return range(doc,{...row,from:a,to:b,text:doc.raw.slice(a,b)});
}
const label=ref=>ref.stamp||(ref.page?'p.'+ref.page+' · ':'')+'第 '+ref.line+' 行';
const bullet=ref=>'- '+label(ref)+'　'+focus(ref.text);
function points(doc){
  const short=doc.segments.length>0&&doc.segments.length<=6;
  if(short)return doc.segments.map(row=>range(doc,row));
  const found=summarize(doc.body,{mode:'points',max:5});
  const spans=found.sourceSpans.slice(0,6);
  if(!spans.length)spans.push([0,Math.min(500,doc.body.length)]);
  if(!doc.track.length)return spans.map(([a,b])=>anchor(doc,a,b)).filter(ref=>ref.text.trim());
  const result=[];
  for(const row of doc.segments){
    if(spans.some(([a,b])=>a<row.start+row.text.length&&b>row.start))result.push(range(doc,row));
    if(result.length===6)break;
  }
  return result;
}
function where(doc,re){
  const out=[];
  for(const m of doc.body.matchAll(/^[^\n]+/gm)){
    if(!re.test(m[0]))continue;
    const ref=referenceAt(doc,m.index,m.index+m[0].length);
    if(ref)out.push(ref);
    if(out.length>=6)break;
  }
  return out;
}

function notes(doc,mode,refs,todos){
  const slide=mode==='簡報大綱';
  const parts=['## '+names(doc)],used=new Set();
  function group(title,list){
    if(!list.length)return;
    if(title)parts.push('### '+title);
    for(const ref of list){
      parts.push(slide?'- '+focus(ref.text):bullet(ref));
      if(!used.has(ref.from)){refs.push(ref);used.add(ref.from);}
    }
  }
  const sample=doc.body;
  if(mode==='程式解釋'){
    const signatures=where(doc,/^\s*(?:(?:export|default|public|private|async|static)\s+)*(?:class |function |def |fn |const |interface |type |struct |enum |void )/);
    parts.push('共 '+doc.raw.split('\n').length+' 行。以下為本機文字摘錄，沒有執行程式。');
    group('宣告',signatures);
    group('註解與標記',where(doc,/^\s*(?:\/\/|# |\/\*)|\b(?:TODO|FIXME)\b/));
    if(!used.size)group('檔案開頭',[anchor(doc,0,Math.min(500,sample.length))]);
  }else if(doc.stats){
    parts.push(doc.stats);
  }else{
    if(mode==='課堂筆記'||mode==='研究報告'){
      const terms=words(sample,5);
      if(terms.length)parts.push('關鍵詞 · '+terms.join('、'));
    }
    group(mode==='研究報告'?'原文摘錄':mode==='重點摘要'||slide?'':'重點',points(doc));
  }
  if(mode==='會議紀錄'){
    group('決議原文',where(doc,/^(?:[\s·＊*•-]*)(?:決議|决议|結論|结论|共識|共识|決定|决定|已確認|已确认|agreed|decisions?)(?:[ \t:：，,]|$)/i));
    if(todos.length)parts.push('### 待辦建議',...todos.map(t=>'- '+[t.due,t.dueTime,t.title].filter(Boolean).join(' ')));
  }
  if(['會議紀錄','課堂筆記','研究報告'].includes(mode))
    group('待釐清',where(doc,/[?？]\s*$|^(?:待確認|待确认|待釐清|未決|未决|問題|问题|question)[ \t:：]/i));
  if(doc.partial&&!doc.stats)parts.push('（僅整理前 5 萬字）');
  return parts.join('\n');
}

function chronological(docs,seconds,refs){
  const report=['# 時間軸與章節'];
  for(const doc of docs){
    const groups=chapters(doc.track,seconds);
    report.push('## '+names(doc));
    if(!groups.length){report.push('沒有時間標記，未加入時間軸。');continue;}
    report.push(groups.length+' 個章節 · '+doc.track.length+' 段');
    for(let i=0;i<groups.length;i++){
      const g=groups[i];
      if(i<24)report.push('- '+when(g)+'　'+chapterTitle(g));
      for(const row of g.rows)refs.push({...range(doc,row),chapter:i+1});
    }
    if(groups.length>24)report.push('僅列前 24 章，可另存完整時間軸。');
  }
  if(!refs.length)throw Error('找不到有效時間。請加入字幕、選格筆記或帶時間的逐字稿。');
  return report.join('\n\n');
}

export function prepareReport(files,{mode,now,trim=false,interval=0,extrasOnly=false}){
  const comparing=mode==='版本比較',timeline=mode==='時間軸與章節';
  if(comparing&&files.length!==2)throw Error('版本比較請勾選兩份來源。');
  if(files.reduce((total,f)=>total+f.text.length+1,-1)>500000)throw Error('文字超過 50 萬字，請先分段。');
  const docs=files.map((f,i)=>readDoc(f,i,mode,!extrasOnly));
  const suggestions=comparing?docs.slice(1):timeline?docs.filter(d=>d.track.length):docs;
  const tasks=[],seen=new Set(),bySource=new Map();
  let characters=0;
  for(const doc of suggestions){
    if(tasks.length>=30||characters>=LIMIT)break;
    const sample=doc.body.slice(0,LIMIT-characters);
    characters+=sample.length+1;
    if(doc.stats)continue;
    const todos=extractTasks(sample,{now}).slice(0,30);
    bySource.set(doc,todos);
    for(const task of todos){
      const key=JSON.stringify([task.title,task.due,task.dueTime,task.assignee]);
      if(seen.has(key))continue;
      seen.add(key);tasks.push({...task,origin:referenceAt(doc,...task.span)});
      if(tasks.length>=30)break;
    }
  }
  const tags=words(suggestions.map(d=>d.body).join('\n').slice(0,LIMIT),5);
  const out={tasks,tags,comparison:null,references:[]};
  if(extrasOnly)return out;
  if(comparing){
    const names=files.map(f=>f.name);
    out.comparison={...compareVersions(files[0].text,files[1].text,{trim}),names};
    out.text=versionText(out.comparison,names);
  }else if(timeline){
    out.text=chronological(docs,interval,out.references);
  }else{
    const head=mode==='簡報大綱'?'# '+(files.length===1?docs[0].name:'簡報大綱'):
      mode==='重點摘要'?'本機整理':mode==='研究報告'?'# 研究報告\n僅整理已選文件，未搜尋網路。':
      mode==='程式解釋'?'# 程式結構':'# '+mode;
    const sections=docs.map(d=>notes(d,mode,out.references,bySource.get(d)||[]));
    out.text=[head,...sections].join('\n\n');
  }
  return out;
}
