// One short-lived worker per open thread. Store normalized text in compact
// pages rather than two strings, a Set and many posting references per row.
// Positions are SQLite rowids, never row numbers. The owner still verifies
// every candidate against the current database and visibility predicates.
'use strict';
importScripts('./chat-search.js');
const pages=[];
let footprint=0, count=0, overflow=false;
const MAX_ROWS=128000;
const MiB=1024*1024;
const limit=(self.navigator?.deviceMemory<=2?12:24)*MiB;
function append(batch) {
  if (overflow || count+batch.length>MAX_ROWS || batch.length>512) return false;
  if (!batch.length) return true;
  const ids=new Float64Array(batch.length);
  // [start of plain, end of plain, start with captions] and one final
  // sentinel. The next row's first offset also ends this row's caption.
  const offsets=new Uint32Array(batch.length*3+1);
  let size=0;
  const strings=[];
  footprint+=ids.byteLength+offsets.byteLength+256;
  for (let i=0; i<batch.length; i++) {
    const {pos,content,sub,caption}=batch[i];
    if (!Number.isSafeInteger(pos)) return false;
    const normal=WarmthSearch.fold(content+' '+sub);
    const k=i*3;
    ids[i]=pos;
    offsets[k]=size;
    strings.push(normal);
    size+=normal.length;
    offsets[k+1]=size;
    if (sub==='' && caption==='') {
      // Both SQL expressions share this string. Preserve the second space,
      // including its exact boundary, for searches with captions.
      offsets[k+2]=offsets[k];
      strings.push(' ');
      size++;
    } else {
      const full=WarmthSearch.fold(content+' '+caption+' '+sub);
      offsets[k+2]=size;
      strings.push(full);
      size+=full.length;
    }
    if (footprint+2*size>limit) return false;
  }
  offsets[batch.length*3]=size;
  footprint+=size*2;
  pages.push({ids,offsets,text:strings.join('')});
  count+=batch.length;
  return true;
}
function search(needle,withCaption) {
  if (overflow || typeof needle!=='string' || !needle) return null;
  const result=[];
  for (const {ids,offsets,text} of pages) {
    let at=text.indexOf(needle);
    if (at<0) continue;
    for(let i=0;i<ids.length;i++) {
      const k=i*3+(withCaption?2:0);
      const start=offsets[k], end=offsets[k+1];
      // At most one result per row. An earlier match might be from the
      // other search mode, or straddle a row boundary. Never skip ahead
      // by the needle length, as the first real match can overlap it.
      if (at<start) at=text.indexOf(needle,start);
      if (at<0) break;
      if (at+needle.length<=end) {
        result.push(ids[i]);
        if (result.length>1500) return null; // Ordered SQL LIMIT for broad queries.
      }
    }
  }
  return result;
}
onmessage=({data})=>{
  const {id,batch,needle,includeCaption}=data;
  if (batch) {
    if (!append(batch)) { overflow=true;pages.length=0; }
    postMessage({id,value:!overflow});
  } else postMessage({id,value:search(needle,includeCaption)});
};
