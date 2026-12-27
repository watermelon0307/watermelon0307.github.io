// Role data stays in the same shell and the existing gzip container.
// This function is also embedded in index.app.js (checked by library.test.mjs)
// so even the fallback decoder and the first offline boot need no new module.
export function ywRoleJSON(bytes) {
  // Plain UTF-8, including gzip archives and data URLs from earlier releases.
  if (bytes[0]!==87 || bytes[1]!==82 || bytes[2]!==80)
    return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  const bad=()=>{ throw new Error("Invalid role dictionary"); };
  if (bytes.length<12 || bytes[3]!==1 || bytes[5]!==0) bad();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const single=bytes[4], count=view.getUint16(6,true), units=view.getUint32(8,true);
  let pos=12+count*2;
  if (!count || count>single+256*(256-single) || !units || units>16*1024*1024 ||
      pos+units>bytes.length || bytes.length>pos+units*2) bad();
  const text=new Uint8Array(units*2);
  for (let i=0;i<text.length;i+=2) {
    let index=bytes[pos++];
    if (index>=single) index=single+(index-single)*256+bytes[pos++];
    if (!(index<count)) bad();
    text[i]=bytes[12+2*index];
    text[i+1]=bytes[13+2*index];
  }
  if (pos!==bytes.length) bad();
  return new TextDecoder("utf-16le",{fatal:true}).decode(text);
}

// WRP v1. The header is followed by a frequency-sorted table of UTF-16
// code units (little endian). Common units take one byte, others two.
// Use code units, not graphemes: do not normalize, parse, sort JSON keys,
// or change the original punctuation, whitespace or order of the cards.
export function encodeRoles(plain) {
  if (plain[0]===239 && plain[1]===187 && plain[2]===191) return plain
  const source=new TextDecoder('utf-8',{fatal:true}).decode(plain)
  if (source.length<512 || source.length>16*1024*1024) return plain
  const frequency=new Uint32Array(65536)
  for (let i=0;i<source.length;i++) frequency[source.charCodeAt(i)]++
  const table=[]
  for (let i=0;i<frequency.length;i++) if (frequency[i]) table.push(i)
  table.sort((a,b)=>frequency[b]-frequency[a] || a-b)
  const single=Math.min(232,Math.floor((65536-table.length)/255))
  if (single<1) return plain
  let length=12+2*table.length+source.length
  for (let i=single;i<table.length;i++) length+=frequency[table[i]]
  if (length>=plain.length) return plain
  const blob=new Uint8Array(length)
  const view=new DataView(blob.buffer)
  blob.set([87,82,80,1,single,0])
  view.setUint16(6,table.length,true)
  view.setUint32(8,source.length,true)
  const rank=new Uint16Array(65536)
  for (let i=0;i<table.length;i++) {
    view.setUint16(12+i*2,table[i],true)
    rank[table[i]]=i
  }
  let pos=12+2*table.length
  for (let i=0;i<source.length;i++) {
    const n=rank[source.charCodeAt(i)]
    if (n<single) blob[pos++]=n
    else {
      blob[pos++]=single+((n-single)>>>8)
      blob[pos++]=(n-single)&255
    }
  }
  return blob
}
