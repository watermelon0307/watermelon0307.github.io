// Verify the exact public roster pinned by a release. Accept earlier
// embedded data URLs so comparisons and recovery checks stay possible.
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {encodeRoles,ywRoleJSON} from './archive-codec.mjs'

const fingerprint=/const ywRoleArchiveHash="([a-f0-9]{64})";/
const length=/const ywRoleArchiveSize=(\d+);/
const trailer=/const ywRoleTrailer="([a-f0-9]{16})";/
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const archivePath=/^\.\/roles\/packs\/([a-f0-9]{64})\.bin$/
const local=file=>readFileSync(new URL('../../'+file,import.meta.url))
const footer=buf=>buf.subarray(-8).toString('hex')

// Derive the bootstrap subset from the same public release, with the
// original order and all fields. Library-only fan cards are never seeded
// into a new save or selected by the independent social roster.
const starter=/^const ywRoleStarter=(\{[^\r\n]*\});$/m
const forStartup=rows=>rows.filter(row=>!row.fan||!row.library)
// Linked releases end the decoded archive with a newline and a second
// JSON value. Keep the original card bytes intact (including any BOM).
// Earlier archives and embedded snapshots remain readable as before.
const linked=source=>source.includes('const ywRosterLinks=new WeakMap();')
function checkLinks(links,rows) {
  const ids=new Set(rows.map(c=>c.id))
  assert.ok(Array.isArray(links)&&links.every(pair=>Array.isArray(pair)&&pair.length===4&&
    pair.every(v=>typeof v==='string')&&ids.has(pair[0])&&ids.has(pair[1])), 'Invalid public relationships')
}
function combined(cards,links) {
  return links==null?cards:Buffer.concat([cards,Buffer.from('\n'+JSON.stringify(links))])
}
function initialLinks(links,rows) {
  if (links==null) return
  const ids=new Set(rows.map(c=>c.id))
  return links.filter(([a,b])=>ids.has(a)&&ids.has(b))
}
export function withStarter(source,cards,stamp,links) {
  if(!starter.test(source))return source
  const subset=forStartup(cards)
  const plain=combined(Buffer.from(JSON.stringify(subset)),initialLinks(links,subset))
  const bytes=gzipSync(encodeRoles(plain),{level:9})
  const payload={stamp,digest:hash(bytes),count:subset.length,base64:bytes.toString('base64')}
  return source.replace(starter,()=> 'const ywRoleStarter='+JSON.stringify(payload)+';')
}
function checkStarter(source,rows,stamp,links) {
  if(!source.includes('const ywRoleStarter='))return
  const match=source.match(starter)
  assert.ok(match,'Malformed bootstrap roster')
  const seed=JSON.parse(match[1])
  assert.equal(seed.stamp,stamp,'Stale bootstrap roster')
  const bytes=Buffer.from(seed.base64,'base64')
  assert.equal(hash(bytes),seed.digest,'Corrupt bootstrap roster')
  const plain=ywRoleJSON(gunzipSync(bytes,{maxOutputLength:32*1024*1024}))
  const subset=forStartup(rows)
  assert.equal(seed.count,subset.length)
  assert.equal(hash(plain),hash(combined(Buffer.from(JSON.stringify(subset)),initialLinks(links,subset))),
    'Mismatched bootstrap cards or relationships')
}

export function readLibrary(source, resolve=local) {
  const text=source.toString()
  const name=text.match(/"\.\.\/data\/official-characters\.json"\s*:\s*([\w$]+)/)?.[1]
  assert.ok(name,'Missing official-characters mapping')
  const token=name.replaceAll('$','\\$')
  const url=text.match(new RegExp('(?:^|[\\s,;])'+token+'\\s*=\\s*"([^"]+)"'))?.[1]
  assert.ok(url,'Missing official-characters data')
  const stamp=text.match(fingerprint)?.[1]
  const id=url.match(archivePath)?.[1]
  let file,packed,encoding
  if (id) {
    // No paths outside the versioned public pack directory are resolved.
    assert.equal(id,stamp,'Mismatched archive fingerprint')
    const size=Number(text.match(length)?.[1])
    assert.ok(size>18 && size<=12*1024*1024,'Invalid role archive size')
    file=url.slice(2)
    packed=Buffer.from(resolve(file))
    assert.equal(packed.length,size,'Incomplete role archive')
    assert.equal(hash(packed),id,'Mismatched archive bytes')
    assert.equal(footer(packed),text.match(trailer)?.[1],'Invalid role archive trailer')
    encoding='gzip'
  } else {
    const parts=url.match(/^data:application\/(json|gzip);base64,([a-zA-Z0-9+/=]+)$/)
    assert.ok(parts,'Invalid role archive path or data URL')
    if (stamp) assert.equal(stamp,hash(url),'Mismatched recovery fingerprint')
    encoding=parts[1]
    packed=Buffer.from(parts[2],'base64')
    assert.equal(packed.toString('base64'),parts[2],'Invalid role data encoding')
  }
  const data = encoding==='gzip' ? gunzipSync(packed,{maxOutputLength:32*1024*1024}) : packed
  const words=data[0]===87 && data[1]===82 && data[2]===80
  const decoded=words?Buffer.from(ywRoleJSON(data)):data
  let links,bytes=decoded
  if (linked(text)) {
    const boundary=decoded.lastIndexOf(10)
    assert.ok(boundary>0,'Missing public relationships')
    links=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decoded.subarray(boundary+1)))
    bytes=decoded.subarray(0,boundary)
  }
  assert.ok(bytes.length<=32*1024*1024,'Decoded role library exceeds client limit')
  const cards=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  assert.ok(Array.isArray(cards) && cards.length,'Empty role library')
  if(linked(text))checkLinks(links,cards)
  if(id)checkStarter(text,cards,id,links)
  return {name,bytes,cards,links,url,encoding,file,packed}
}

export function storeLibrary(source, archive, bytes, {repack=false,onPack,links=archive.links}={}) {
  assert.ok(source.indexOf(archive.url)>=0 && source.indexOf(archive.url)===source.lastIndexOf(archive.url),'Stale role data')
  const plain=Buffer.from(bytes)
  assert.ok(plain.length>0 && plain.length<=32*1024*1024,'Role library exceeds the client limit')
  // Different zlib versions can encode identical material differently.
  // Do not rewrite a clean release solely because the build host changed.
  assert.equal(linked(source),Array.isArray(links),'Client and archive layout differ')
  if (!repack && archive.encoding==='gzip' && plain.equals(archive.bytes) &&
      JSON.stringify(links)===JSON.stringify(archive.links)) return source
  const body=combined(plain,links)
  assert.ok(body.length<=32*1024*1024,'Combined public library exceeds the client limit')
  const gzip=input=>gzipSync(input,{level:9})
  let chosen=gzip(body)
  // Never put a new format into an older client that cannot read it.
  if (source.includes(ywRoleJSON.toString())) {
    const coded=encodeRoles(body)
    if (coded!==body) {
      const smaller=gzip(coded)
      if (smaller.length<chosen.length) chosen=smaller
    }
  }
  if (archive.file) {
    assert.equal(typeof onPack,'function','A changed external library needs a pack writer')
    const id=hash(chosen)
    const url='./roles/packs/'+id+'.bin'
    const result=withStarter(source,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain)),id,links).replace(archive.url,url)
      .replace(fingerprint,'const ywRoleArchiveHash="'+id+'";')
      .replace(length,'const ywRoleArchiveSize='+chosen.length+';')
      .replace(trailer,'const ywRoleTrailer="'+footer(chosen)+'";')
    const next=readLibrary(result,file=>{
      assert.equal(file,url.slice(2))
      return chosen
    })
    assert.ok(next.bytes.equals(plain),'Role round-trip changed the content')
    assert.deepEqual(next.links,links,'Role round-trip changed the relationships')
    onPack(next)
    return result
  }
  const output='data:application/gzip;base64,'+chosen.toString('base64')
  const result=source.replace(archive.url,()=>output)
    .replace(fingerprint,()=> 'const ywRoleArchiveHash="'+hash(output)+'";')
  assert.ok(readLibrary(result).bytes.equals(plain),'Role round-trip changed the content')
  return result
}

// Update the preload and the offline manifest together. A stale or duplicate
// pin is a build error, even in --check mode. Leave earlier releases intact.
export function bindLibrary(html,worker,previous,next=previous) {
  assert.ok(previous.file && next.file,'Expected an external library')
  const replaceOnce=(text,before,after)=>{
    assert.equal(text.split(before).length,2,'Missing or ambiguous role pack pin')
    return text.replace(before,after)
  }
  const attr=archive=>'data-yw-roster="'+archive.url+'"'
  const pin=archive=>'const ROLE_PACK = '+JSON.stringify([archive.file,archive.packed.length,hash(archive.packed)])+';'
  assert.equal(html.split('data-yw-roster=').length,2,'Ambiguous catalog preload')
  assert.equal(worker.split('const ROLE_PACK =').length,2,'Ambiguous catalog manifest')
  return [replaceOnce(html,attr(previous),attr(next)),replaceOnce(worker,pin(previous),pin(next))]
}
