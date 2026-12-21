// Only the current viewer's reviewed, already interleaved timeline reaches
// this module. Never copy a search term or a transcript to persistent storage.
import {lengthMs,trackNames} from './music.mjs';
import {t} from './strings.mjs';

const norm=value=>value.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const music=e=>e.kind==='play'&&Object.hasOwn(trackNames,e.track);
const segment=e=>music(e)||e.kind==='note'||e.kind==='cast';
const span=e=>Math.min(lengthMs,Math.max(1,e.lengthMs??lengthMs));
const kinds={
  all:()=>true,stage:segment,music,hosts:e=>e.kind==='note'||e.kind==='cast',
  roles:e=>e.kind==='cast',questions:e=>e.kind==='question',
  requests:e=>e.kind==='song',chat:e=>e.kind==='chat',mine:e=>!!e.mine
};
export const filters=Object.keys(kinds);
export const stampMs=value=>{
  const n=Math.max(0,Math.floor(value/1000));
  return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
};
export const pageSize=8;
const minTime=(e,speed)=>Math.round(Math.min(12000,Math.max(2600,1700+115*(e.text?.length||0)))/speed);

// The reading track omits long silences. Songs remain at their original
// tempo, including when a listener chooses faster captions. The music track
// contains only the elapsed portions of actual cues, never the pending list.
function sequence(entries,mode,speed){
  const list=[];
  let duration=0,score=null;
  for(let i=0;i<entries.length;i++){
    const e=entries[i];
    if(e.kind==='stop')score=null;
    if(!kinds[mode](e))continue;
    let ms=minTime(e,speed);
    if(music(e)){
      const gap=Date.parse(entries[i+1]?.at)-Date.parse(e.at);
      const actual=span(e);
      ms=mode==='music'?actual:Math.min(actual,Math.max(2600,Number.isFinite(gap)?gap:actual));
      score={entry:e,start:duration,end:duration+actual};
    }
    if(score&&duration>=score.end)score=null;
    list.push({index:i,start:duration,end:duration+ms,score});
    duration+=ms;
  }
  return {list,duration};
}
function locate(list,time){
  let first=0,last=list.length-1;
  while(first<last){
    const mid=(first+last)>>1;
    if(list[mid].end<=time)first=mid+1;
    else last=mid;
  }
  return first;
}
export class ReplayDeck{
  constructor(entries){
    if(!entries.length)throw Error('Empty replay');
    this.entries=entries;
    this.lines=entries.map(e=>{
      const title=Object.hasOwn(trackNames,e.track)?t(trackNames[e.track]):null;
      return norm([e.text,e.artist,e.name,title].filter(Boolean).join(' '));
    });
    this.modes=['all','stage','music'].filter(mode=>entries.some(kinds[mode]));
    this.mode='all';this.speed=1;
    this.at=0;this.since=null;
    Object.assign(this,sequence(entries,'all',1));
  }
  find(kind,query){
    if(!filters.includes(kind))return [];
    const terms=norm(String(query||'').slice(0,100)).split(' ');
    const hits=[];
    for(let i=0;i<this.entries.length;i++){
      if(kinds[kind](this.entries[i])&&terms.every(word=>this.lines[i].includes(word)))hits.push(i);
    }
    return hits;
  }
  get rolling(){return this.since!==null;}
  get done(){return this.at>=this.duration;}
  get current(){return locate(this.list,this.at);}
  get index(){return this.list[this.current].index;}
  get entry(){return this.entries[this.index];}
  get offset(){return this.at-this.list[this.current].start;}
  cue(){
    const score=this.list[this.current].score;
    if(!this.rolling||!score||this.at>=score.end)return null;
    // ScorePlayer accepts milliseconds on any common time base.
    return {...score.entry,cue:new Date(score.start).toISOString(),lengthMs:score.end-score.start};
  }
  pause(now){
    this.tick(now);
    this.since=null;
  }
  tick(now){
    if(!this.rolling)return;
    this.at=Math.min(this.duration,this.at+Math.max(0,now-this.since));
    this.since=this.done?null:Math.max(now,this.since);
  }
  play(now){
    if(this.rolling)return;
    if(this.done)this.at=0;
    this.since=now;
  }
  seek(at){
    if(!Number.isFinite(at))return;
    this.since=null;
    this.at=Math.min(this.duration,Math.max(0,at));
  }
  skip(delta,now){
    const rolling=this.rolling;
    const line=this.list[this.current+delta];
    if(!line)return;
    this.seek(line.start);
    if(rolling)this.play(now);
  }
  select(mode,speed=this.speed,index=this.index,offset=0){
    if(!this.modes.includes(mode)||![1,1.5,2].includes(speed))return false;
    const seq=sequence(this.entries,mode,speed);
    const row=seq.list.find(line=>line.index>=index)??seq.list[0];
    this.mode=mode;this.speed=speed;
    Object.assign(this,seq);
    this.seek(row.start+(row.index===index?Math.min(Math.max(0,offset),row.end-row.start-1):0));
    return true;
  }
  jump(index,offset=0){
    if(!Number.isInteger(index)||index<0||index>=this.entries.length)return false;
    return this.select(kinds[this.mode](this.entries[index])?this.mode:'all',this.speed,index,offset);
  }
}
