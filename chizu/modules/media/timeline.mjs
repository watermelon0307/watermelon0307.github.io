// 字幕、語音逐字稿和選格筆記都可定位。沒有時間的資料不能猜出播放時間。
import {clock,rowsOf} from '../voice/transcript.mjs';
import {excerpt} from '../../text/versions.mjs';

import {cue,line} from './markers.mjs';

function seconds(code){
  const parts=code.replace(',','.').split(':').map(Number);
  if(parts.at(-1)>=60||parts.length===3&&parts[1]>=60)return NaN;
  return parts.reduce((n,x)=>n*60+x,0);
}
function markedLines(text,includeIntro){
  const found=[...text.matchAll(line)],rows=[];
  for(let i=0;i<found.length;i++){
    const m=found[i],t=seconds(m[1]||m[3]);
    const at=m.index+m[0].length;
    const rest=text.slice(at,found[i+1]?.index);
    if(!Number.isFinite(t))return [];
    const body=rest.trim();
    if(!body)continue;
    const from=at+rest.length-rest.trimStart().length;
    rows.push({t,end:null,channel:m[2]||'',text:body,from,to:from+body.length});
  }
  if(includeIntro&&rows.length){
    const intro=text.slice(0,found[0].index).trim();
    if(intro){
      const from=text.indexOf(intro);
      rows.unshift({t:null,text:intro,from,to:from+intro.length});
    }
  }
  return rows;
}
export function parseTrack(text,strict=false,includeIntro=false){
  if(cue.test(text)||/^\s*WEBVTT(?:\s|$)/.test(text)){
    try{return rowsOf(text,{ranges:true});}
    catch(e){if(strict)throw e;return [];}
  }
  return markedLines(text.replace(/\r\n?/g,'\n'),includeIntro);
}
export function when(row){
  const tick=n=>clock(n,Math.abs(n-Math.round(n))>.0001);
  return (row.channel?row.channel+' · ':'')+tick(row.t)+(row.end!=null?'–'+tick(row.end):'');
}
export function chapters(rows,seconds=0){
  const grouped=new Map();
  for(const cue of rows){
    const channel=cue.channel||'';
    if(!grouped.has(channel))grouped.set(channel,[]);
    grouped.get(channel).push(cue);
  }
  const list=[];
  for(const track of grouped.values()){
    track.sort((a,b)=>a.t-b.t);
    const duration=track.at(-1).t-track[0].t;
    const width=seconds>0?seconds:duration<=120?30:duration<=600?60:duration<=3600?300:600;
    let current;
    for(const row of track){
      const slot=Math.floor((row.t+.00001)/width);
      if(current?.slot!==slot){
        current={slot,channel:row.channel,t:row.t,rows:[]};
        list.push(current);
      }
      current.rows.push(row);
    }
  }
  return list;
}

export function chapterTitle(group){
  return excerpt(group.rows[0].text.replace(/[\r\n\t ]+/g,' ').trim(),0,46);
}
export const timelineEntry=(row,index)=>'['+(index+1)+'] '+when(row)+'\n'+row.text;

export function timelineText(files,seconds=0){
  const out=['# 時間軸與章節'];
  let count=0;
  for(const [index,f] of files.entries()){
    const rows=parseTrack(f.text,true);
    if(!rows.length)continue;
    out.push('## ['+(index+1)+'] '+f.name);
    for(const group of chapters(rows,seconds)){
      out.push('### '+when(group)+'　'+chapterTitle(group));
      for(const row of group.rows)out.push(timelineEntry(row,index));
    }
    count+=rows.length;
  }
  if(!count)throw Error('找不到有效時間。請加入字幕、選格筆記或帶時間的逐字稿。');
  return out.join('\n\n');
}
