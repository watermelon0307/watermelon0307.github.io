// One short-lived worker per open thread. Store normalized text in compact
// pages rather than two strings, a Set and many posting references per row.
// Positions are SQLite rowids, never row numbers. The owner still verifies
// every candidate against the current database and visibility predicates.
'use strict';
importScripts('./chat-search.js');
const decoder=new TextDecoder('utf-8',{fatal:true});
const pages=[];
let footprint=0, count=0, overflow=false;
const MAX_ROWS=128000;
const MiB=1024*1024;
let limit=(self.navigator?.deviceMemory<=2?12:24)*MiB;
const normalText=/^[\t\n\r\x20-\x40\x5b-\x7e\u3001\u3002\u3041-\u3096\u3400-\u9fff]*$/;

// A picker may prepare an index before there is a search term. Never turn
// that background work into an unbounded scan. An explicit search can finish
// in fixed space: keep only short rowid hints and discard processed pages.
let probe=null, partial=null, capacity=false;
function discard() {
  pages.length=outliers.length=footprint=count=0;
}
// A dense history that spills out of the text cache may retain a short-lived
// directory. Each 512-row range gets 4 KiB (at most 1.2 MiB per database).
// Hash collisions, joins across rows and captions can only add work. Every
// hit still needs a full scan of that range and the owner's final SQL check.
// Work in UTF-16 code units like String.indexOf, including split surrogates.
const {BLOCK, WORDS, addText, missesSlices}=self.WarmthSearch.blocks || {};
const PART=WORDS/4;
// Word offset within one page, from the rowid (never the index of
// a visible row). Gaps and hidden rows must not shift slice boundaries.
function sliceOf(pos,lo) { return Math.floor(((pos-lo)%BLOCK)/128)*PART; }
let directory, range, preparing=false, blocksOnly=false;
function startDirectory({lo,hi}) {
  if (self.WarmthSearch.blocks?.format!==1 || !addText || !missesSlices || BLOCK!==512 || PART!==256) return;
  const length=Math.ceil((hi-lo+1)/BLOCK);
  if (Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && length>0 && length<=300)
    directory={format:2,lo,hi,bits:new Uint32Array(length*WORDS)};
}
function summarize() {
  const {lo,hi,bits}=directory;
  for (const pos of outliers) {
    // No searchable text was transferred for an outlier. Always read it.
    if (pos<lo || pos>hi) { directory=null; return; }
    const at=Math.floor((pos-lo)/BLOCK)*WORDS+sliceOf(pos,lo);
    bits.fill(0xffffffff,at,at+PART);
  }
  for (const {ids,text,offsets} of pages) {
    const slot=Math.floor((ids[0]-lo)/BLOCK);
    const stride=offsets.length===ids.length+1 ? 1 : 3;
    for (let i=0;i<ids.length;) {
      const start=offsets[stride*i], at=sliceOf(ids[i],lo);
      do {
        const pos=ids[i++];
        if (pos<lo || pos>hi || Math.floor((pos-lo)/BLOCK)!==slot) {
          directory=null;
          return;
        }
      } while (i<ids.length && sliceOf(ids[i],lo)===at);
      // Include both normalized strings, even when folding changed length.
      addText(bits,slot*WORDS+at,text.slice(start,offsets[stride*i]),PART-1);
    }
  }
}
function collect() {
  // A visible picker can finish the same pass even if it hasn't received
  // a term yet. Once the first text page is dropped, never answer a query
  // with only the remaining pages. Send the complete directory or nothing.
  if (blocksOnly || (preparing && !probe && range)) {
    if (!blocksOnly) {
      startDirectory(range);
      range=null;
      blocksOnly=true;
    }
    if (directory) summarize();
    discard();
    return !!directory;
  }
  if (!probe || typeof probe.includeCaption!=='boolean') return false;
  const {needle,includeCaption}=probe;
  const ids=search(needle,includeCaption);
  if (!ids) return false;
  if (range) { startDirectory(range); range=null; }
  if (directory) summarize();
  partial={needle,includeCaption,ids};
  discard();
  return true;
}
function reserve(n,bytes) {
  if (overflow || bytes>limit) return false;
  if (footprint+bytes>limit || count+n>MAX_ROWS) {
    capacity=true;
    if (!collect()) return false;
  }
  footprint+=bytes;
  count+=n;
  return true;
}

function append(batch) {
  if (overflow || batch.length>512) return false;
  if (!batch.length) return true;
  const ids=new Float64Array(batch.length);
  // [start of plain, end of plain, start with captions] and one final
  // sentinel. The next row's first offset also ends this row's caption.
  const offsets=new Uint32Array(batch.length*3+1);
  let size=0;
  const strings=[];
  const metadata=ids.byteLength+offsets.byteLength+256;
  for (let i=0; i<batch.length; i++) {
    const {pos,content,sub,caption}=batch[i];
    if (!Number.isSafeInteger(pos)) return false;
    // These code points already match the shared NFKC, case and
    // kana folding rules. Mixed or combining text takes the full path.
    const normal=sub==='' && normalText.test(content)
      ? content+' ' : WarmthSearch.fold(content+' '+sub);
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
    if (metadata+2*size>limit) return false;
  }
  offsets[batch.length*3]=size;
  if (!reserve(batch.length,metadata+size*2)) return false;
  pages.push({ids,offsets,text:strings.join('')});
  return true;
}
function search(needle,withCaption) {
  if (overflow || blocksOnly || typeof needle!=='string' || !needle) return null;
  if (partial && (needle!==partial.needle || withCaption!==partial.includeCaption)) return null;
  const result=partial ? partial.ids.concat(outliers) : outliers.slice();
  if (result.length>1500) return null;
  for (const {ids,offsets,text} of pages) {
    const plain=offsets.length===ids.length+1;
    let at=text.indexOf(needle);
    if (at<0) continue;
    for(let i=0;i<ids.length;i++) {
      const k=plain?i:i*3+(withCaption?2:0);
      const start=offsets[k], end=offsets[k+1]-(plain&&!withCaption?1:0);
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
// Oversize records are verified by the authoritative final SQL query.
const outliers=[];
// SQLite serializes one bounded page. Parse it here, off the UI thread.
// Hidden rows carry only a cursor; captions and bodies never leave SQLite.
function appendPage(packed) {
  if (typeof packed!=='string' || !packed || packed.length>limit) return false;
  let rows;
  try { rows=JSON.parse('['+packed+']'); } catch { return false; }
  if (!rows.length || rows.length>512) return false;
  const visible=[];
  for (const row of rows) {
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || !Number.isSafeInteger(row[1])) return false;
    if (row.length===2) continue;
    if (row.length===3 && row[2]===null) {
      if (outliers.length>=192) return false;
      outliers.push(row[0]);
      continue;
    }
    if ((row.length!==3 && row.length!==5) || typeof row[2]!=='string') return false;
    const [pos,,content,sub='',caption='']=row;
    if (typeof sub!=='string' || typeof caption!=='string') return false;
    visible.push({pos,content,sub,caption});
  }
  if (!append(visible)) return false;
  const [pos,ts]=rows[rows.length-1];
  return {rows:rows.length,visible:visible.length,pos,ts};
}
// Layout 2 uses a raw UTF-8 page and a same-order rowid vector. Split on
// the invalid UTF-8 byte 0xff. An actual U+001E in imported text must not
// split a message, so decode those rare pages one record at a time.
// A page of ordinary messages has a one-character tag and a
// one-character separator. Their combined width exactly funds the two
// boundary spaces required by SQLite's body/caption expressions.
// Return null for a mixed page so the per-row decoder can handle it.
function appendPlain(packed,keys) {
  if (packed[0]!=='T') return null;
  const n=keys.length;
  let text=packed.slice(1).replace(/\x1eT/g,'  ')+'  ';
  if (!normalText.test(text)) {
    // A remaining separator means a caption, outlier or hidden row. Literal
    // U+001E already went to the per-record decoder in appendCompact.
    if (packed.length>65536 || text.includes('\x1e')) return null;
    // Fold ordinary multilingual text once per bounded page. The space
    // and control character isolate normalization and final-sigma context.
    // Keep the separator while locating rows, since NFKC can change widths.
    packed=WarmthSearch.fold(packed.slice(1).replaceAll('\x1eT',' \x1e'));
    text=packed.replaceAll('\x1e',' ')+'  ';
  }
  const ids=new Float64Array(n), offsets=new Uint32Array(n+1);
  const bytes=ids.byteLength+offsets.byteLength+256+2*text.length;
  if (!reserve(n,bytes)) return false;
  let start=0;
  for (let i=0;i<n;i++) {
    if (!Number.isSafeInteger(keys[i])) return false;
    const next=packed.indexOf('\x1e',start);
    if ((next===-1)!==(i===n-1)) return false;
    ids[i]=keys[i];
    offsets[i]=start;
    start=next+1;
  }
  offsets[n]=text.length;
  pages.push({ids,offsets,text});
  return {visible:n};
}
// Oversize histories are consumed one batch at a time. Once no text
// pages will be retained, build the same directory without constructing
// JS strings for every ordinary non-matching page. Fall back for hits,
// unrecognized bytes, captions, and anything requiring Unicode folding.
const simpleBits=new Uint32Array(WORDS||0);
const {pair,triple}=self.WarmthSearch.blocks||{};
function plainSymbol(c) {
  return (c>=0x2600 && c<=0x27bf) || (c>=0x2018 && c<=0x201f) ||
    c===0x200d || c===0xfe0e || c===0xfe0f || c===0x2013 || c===0x2014 || c===0x22ef;
}
function skipPlainPage(bytes,ids) {
  if (!directory || bytes[0]!==84 ||
      !pair || !triple || !missesSlices) return false;
  // A single letter cannot exclude a block. Let the ordinary scan
  // handle very common terms rather than hashing each hit twice.
  if (!blocksOnly && (!partial || partial.needle.length<2 || partial.ids.length>=64)) return false;
  const {lo,hi,bits}=directory, slot=Math.floor((ids[0]-lo)/BLOCK);
  for (const pos of ids) {
    if (!Number.isSafeInteger(pos) || pos<lo || pos>hi ||
        Math.floor((pos-lo)/BLOCK)!==slot) return false;
  }
  const mask=simpleBits;
  mask.fill(0);
  // Two leading spaces can add candidates at the start of a block,
  // but never remove a match. The final SQL still checks the actual rows.
  let b=32, ab=pair(32,32), rows=1;
  let at=sliceOf(ids[0],lo), next=at;
  for (let i=1;i<=bytes.length;i++) {
    let c=i===bytes.length?255:bytes[i];
    if (c===255) {
      // Each T row has no caption or subtitle. Index both boundary
      // spaces (one for each empty field), just as appendPlain does.
      if (i<bytes.length && (++rows>ids.length || bytes[++i]!==84)) return false;
      const p=ab>>>17,t=triple(ab,32);
      mask[at+((p>>>5)&255)]|=1<<(p&31);
      mask[at+((t>>>5)&255)]|=1<<(t&31);
      next=sliceOf(ids[rows-1],lo);
      ab=pair(b,32);
      b=c=32;
    } else if (c>=226 && c<=239) {
      // A small closed subset of UTF-8. Keep combining accents and
      // compatibility ideographs on the normalizer path. Never decode a short tail.
      if (c===238 || i+2>=bytes.length) return false;
      const d=bytes[++i], e=bytes[++i];
      if ((d&192)!==128 || (e&192)!==128) return false;
      c=((c&15)<<12)|((d&63)<<6)|(e&63);
      if (c>=0xff01 && c<=0xff5e) c-=0xfee0;
      else if (c===0x3000) c=32;
      else if ((c>=0x30a1 && c<=0x30f6) || (c>=0x30fd && c<=0x30fe)) c-=96;
      else if (!(c>=0x3400 && c<=0x9fff) && !(c>=0xac00 && c<=0xd7a3) &&
               !(c>=0x3001 && c<=0x3011) && !(c>=0x3041 && c<=0x3096) &&
               !(c>=0x30fb && c<=0x30fc) && !plainSymbol(c)) return false;
    } else if (c===195) {
      // Precomposed Latin-1 letters (U+00C0..FF). The multiplication
      // sign between the two uppercase runs has no lowercase mapping.
      const d=bytes[++i];
      if ((d&192)!==128) return false;
      c=0xc0|(d&63);
      if (c<=0xde && c!==0xd7) c+=32;
    } else if (c===240) {
      // Emoji and regional indicators that already match NFKC and lower
      // case. Include both UTF-16 units, even for a query splitting a pair.
      if (i+3>=bytes.length || bytes[++i]!==159) return false;
      const d=bytes[++i],e=bytes[++i];
      if ((d&192)!==128 || (e&192)!==128) return false;
      const cp=0x1f000|((d&63)<<6)|(e&63);
      if (!(cp>=0x1f300 && cp<=0x1faff) && !(cp>=0x1f1e6 && cp<=0x1f1ff)) return false;
      const lead=0xd800+((cp-0x10000)>>>10);
      const p=ab>>>17,t=triple(ab,lead);
      mask[at+((p>>>5)&255)]|=1<<(p&31);
      mask[at+((t>>>5)&255)]|=1<<(t&31);
      ab=pair(b,lead);
      b=lead;
      c=0xdc00|(cp&1023);
    } else if (c===30 || c>=128) return false;
    if (c>=65 && c<=90) c+=32;
    const p=ab>>>17, t=triple(ab,c);
    mask[at+((p>>>5)&255)]|=1<<(p&31);
    mask[at+((t>>>5)&255)]|=1<<(t&31);
    ab=pair(b,c);
    b=c;
    if (at!==next) {
      const last=ab>>>17;
      mask[at+((last>>>5)&255)]|=1<<(last&31);
      at=next;
    }
  }
  if (rows!==ids.length) return false;
  const last=ab>>>17;
  mask[at+((last>>>5)&255)]|=1<<(last&31);
  if (!blocksOnly && !missesSlices(mask,partial.needle)) return false;
  for (let j=0,at=slot*WORDS;j<WORDS;j++) bits[at+j]|=mask[j];
  return true;
}
// A D marker and a JSON entry are the only exceptions handled here.
// For the negative check, replace them with whitespace-only T records.
// Keep the plain-text loop unchanged and restore every byte even on
// fallback. The originals, never the blank fields, determine exact hits.
function skipSparsePage(bytes,ids) {
  const omitted=[], extras=[];
  let count=0, saved=0;
  for (let start=0; start<bytes.length;) {
    if (++count>ids.length) return false;
    const next=bytes.indexOf(255,start);
    const end=next<0?bytes.length:next;
    if (bytes[start]===68) {
      if (start+1!==end) return false;
      omitted.push(start);
    } else if (bytes[start]===91) {
      saved+=end-start;
      // Fall back to normal decoding on dense or heavy metadata pages.
      if (extras.length>=32 || saved>65536) return false;
      extras.push({start,pos:ids[count-1],entry:bytes.slice(start,end)});
    } else if (bytes[start]!==84) return false;
    start=end+1;
  }
  if (count!==ids.length || !(extras.length || omitted.length)) return false;
  try {
    for (const i of omitted) bytes[i]=84;
    for (const {start,entry} of extras) {
      bytes[start]=84;
      bytes.fill(32,start+1,start+entry.length);
    }
    if (!skipPlainPage(bytes,ids)) return false;
  } finally {
    for (const i of omitted) bytes[i]=68;
    for (const {start,entry} of extras) bytes.set(entry,start);
  }
  if (extras.length) {
    const rows=extras.map(({pos,entry})=>fieldRow(pos,decoder.decode(entry)));
    if (!append(rows)) throw Error('unavailable search page');
  }
  return {visible:ids.length-omitted.length};
}
function fieldRow(pos,entry) {
  const values=JSON.parse(entry);
  if (!Array.isArray(values) || values.length!==3 || !values.every(x=>typeof x==='string'))
    throw Error('invalid search fields');
  const [content,sub,caption]=values;
  return {pos,content,sub,caption};
}
function appendCompact(bytes,keys) {
  if (typeof keys!=='string' || keys.length>12288 || bytes.byteLength>limit) return false;
  const ids=JSON.parse(keys);
  if (!Array.isArray(ids) || !ids.length || ids.length>512) return false;
  if (skipPlainPage(bytes,ids)) return {visible:ids.length};
  if (directory && (bytes.includes(68) || bytes.includes(91))) {
    const skipped=skipSparsePage(bytes,ids);
    if (skipped) return skipped;
  }
  let entries;
  if (bytes.includes(30)) {
    entries=[];
    let start=0;
    for (let next=bytes.indexOf(255);next!==-1;next=bytes.indexOf(255,start)) {
      if (entries.length>=ids.length) return false;
      entries.push(decoder.decode(bytes.subarray(start,next)));
      start=next+1;
    }
    entries.push(decoder.decode(bytes.subarray(start)));
  } else {
    // These transferred bytes belong to this worker alone. Decode once.
    for (let i=bytes.indexOf(255);i!==-1;i=bytes.indexOf(255,i+1)) bytes[i]=30;
    const packed=decoder.decode(bytes);
    const plain=appendPlain(packed,ids);
    if (plain!==null) return plain;
    entries=packed.split('\x1e');
  }
  if (entries.length!==ids.length) return false;
  const visible=[];
  for (let i=0; i<ids.length; i++) {
    const pos=ids[i], row=entries[i];
    if (!Number.isSafeInteger(pos)) return false;
    if (row==='D') continue;
    if (row==='L') {
      if (outliers.length>=192) return false;
      outliers.push(pos);
    } else if (row[0]==='T') {
      visible.push({pos,content:row.slice(1),sub:'',caption:''});
    } else visible.push(fieldRow(pos,row));
  }
  if (!append(visible)) return false;
  return {visible:visible.length};
}
onmessage=({data})=>{
  const {id,batch,needle,includeCaption}=data;
  if (data.finishBlocks===true) {
    const built=!overflow && blocksOnly && !pages.length && !outliers.length && directory;
    if (built) postMessage({id,value:built},[built.bits.buffer]);
    else postMessage({id,value:null});
    directory=null;
    discard();
    overflow=true;
    return;
  }
  if (batch || data.packed!=null || data.buffers) {
    let value=false;
    try {
      if (data.buffers) {
        if (!Array.isArray(data.buffers) || !data.buffers.length || data.buffers.length>4)
          throw Error('invalid page count');
        // Hosts without deviceMemory (including WebKit) can still request
        // the small budget. Only ever lower it during this worker's life.
        if (data.lowMemory===true) limit=12*MiB;
        const compact=data.keys!==undefined;
        if (compact && (!Array.isArray(data.keys) || data.keys.length!==data.buffers.length)) throw Error('incomplete page');
        probe=compact && data.bounded===true ? data.probe : null;
        if (data.range && compact && data.bounded && !partial && !pages.length && !directory) {
          range=data.range;
          preparing=data.prepareBlocks===true && !probe && self.WarmthSearch.blocks?.format===1;
        }
        let visible=0, index=0;
        for(const part of data.buffers) {
          if (!(part instanceof Uint8Array) || !part.length) throw Error('invalid page');
          const page=compact ? appendCompact(part,data.keys[index++]) : appendPage(decoder.decode(part).replaceAll('\x1e',','));
          if (!page) throw Error('invalid search block');
          visible+=page.visible;
        }
        // After spilling, release every subsequent batch before replying.
        // A mismatched request or a broad result must fall back to SQL.
        // For dense, long imports collect each batch alongside the next
        // SQLite read. Waiting for a hard overflow would hash up to 24 MiB
        // in one burst while the reader was idle. This estimate only
        // influences retention. All rows still go through search() and SQL.
        const projected=range && (probe || preparing) && count>=4096 && footprint>=MiB &&
          footprint*(range.hi-range.lo+1)>limit*count*1.08;
        if ((partial || blocksOnly || probe?.scanOnly || projected) && !collect()) throw Error('incomplete scan');
        value=compact ? {visible,layout:2,limited:!!partial} : {visible};
        if (blocksOnly) value.blocksOnly=true;
      } else value=batch ? append(batch) : appendPage(data.separated ? data.packed.replaceAll('\x1e',',') : data.packed);
    } catch { /* Reject the entire hint on bad UTF-8. SQL remains authoritative. */ }
    probe=null;
    if (!value) {
      overflow=true;
      discard();
      directory=partial=null;
      if (data.bounded===true && capacity) value={layout:2,limited:true};
    }
    postMessage({id,value});
  } else {
    const ids=search(needle,includeCaption);
    if (ids && partial && directory && data.takeDirectory) {
      postMessage({id,value:{ids,directory}},[directory.bits.buffer]);
      directory=null;
    } else postMessage({id,value:ids});
  }
};
