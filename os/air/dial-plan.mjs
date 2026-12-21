// Shared clock for the public radio and the ANGEL.NET sheet. No client ID,
// local time zone, random state or audience signal enters the programme.
import {lengthMs,trackNames} from './music.mjs';
import {storyList} from './letters.mjs';

const breaks=['rain','sunrise','pool','kite','midnight','garden','orbit','paper','signal'];
const stories=storyList();
export const dialBands=Object.freeze({sun:'晴雨音樂台',tide:'潮線故事台'});
export const dialStep=480000;
export const dialURL=band=>typeof band==='string'&&Object.hasOwn(dialBands,band)
  ?'https://watermelon0307.github.io/docs/angel-fm-dial.html#station='+band:null;
export const dialHash=value=>value==='#station=tide'?'tide':'sun';
const mod=(a,n)=>((a%n)+n)%n;

// Keep every piece once per set. Select different opening pieces and
// shuffle the rest. The last piece cannot also open the following set.
function setAt(n){
  let seed=(Math.imul(n,48271)^0x6d2b79f5)>>>0;
  const ids=breaks.slice();
  const first=mod(n,ids.length);
  [ids[0],ids[first]]=[ids[first],ids[0]];
  for(let i=ids.length-1;i>1;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=1+seed%i;
    [ids[j],ids[i]]=[ids[i],ids[j]];
  }
  if(ids.at(-1)===breaks[mod(n+1,ids.length)]){
    [ids[8],ids[7]]=[ids[7],ids[8]];
  }
  return ids;
}
function music(start,track){
  return {start,end:start+lengthMs,track,title:trackNames[track]};
}
export function dialAt(band,ms){
  if(!Number.isSafeInteger(ms)||Math.abs(ms)>8640000000000000-dialStep)throw RangeError('time');
  if(band==='sun'){
    const slot=Math.floor(ms/lengthMs),n=Math.floor(slot/breaks.length);
    return music(slot*lengthMs,setAt(n)[slot-n*breaks.length]);
  }
  if(band!=='tide')throw RangeError('band');
  const n=Math.floor(ms/dialStep),start=n*dialStep;
  const story=stories[mod(n,stories.length)];
  const after=start+story.total;
  if(ms<after)return {start,end:after,story,title:story.title};
  const i=Math.floor((ms-after)/lengthMs);
  return music(after+i*lengthMs,setAt(n+17)[i]);
}

// Snap to the actual start of the current item, even when entered
// midway through a story. No zero-length items at the day boundary.
export function dialList(band,ms,count=6){
  if(!Number.isInteger(count)||count<1||count>32)throw RangeError('count');
  const result=[];
  for(let i=0;i<count;i++){
    const item=dialAt(band,ms);
    result.push(item);ms=item.end;
  }
  return result;
}
export function dialCaption(item,ms){
  if(!item.story||ms<item.start||ms>=item.end)return '';
  const at=ms-item.start;
  return item.story.cues.find(c=>at>=c.from&&at<c.to)?.text||'配樂 · '+
    item.story.chapters.filter(c=>at>=c.from).at(-1).name;
}
