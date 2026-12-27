// The app and the public catalog must always come from the same roster.
// Accept the legacy data URL too, so older branches and comparisons still work.
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const fingerprint=/const ywRoleArchiveHash="([a-f0-9]{64})";/
const hash=url=>createHash('sha256').update(url).digest('hex')

export function readLibrary(source) {
  const text = source.toString()
  const name = text.match(/"\.\.\/data\/official-characters\.json"\s*:\s*([\w$]+)/)?.[1]
  assert.ok(name,'Missing official-characters mapping')
  const token = name.replaceAll('$','\\$')
  const match = text.match(new RegExp('(?:^|[\\s,;])'+token+'\\s*=\\s*"(data:application/(json|gzip);base64,([a-zA-Z0-9+/=]+))"'))
  assert.ok(match,'Missing embedded official-characters data')
  const [,url,encoding,payload] = match
  const stamp=text.match(fingerprint)
  if (stamp) assert.equal(stamp[1],hash(url),'Mismatched recovery fingerprint')
  const packed = Buffer.from(payload,'base64')
  assert.equal(packed.toString('base64'),payload,'Invalid role data encoding')
  const bytes = encoding==='gzip' ? gunzipSync(packed,{maxOutputLength:32*1024*1024}) : packed
  const cards = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  assert.ok(Array.isArray(cards) && cards.length,'Empty role library')
  return {name,bytes,cards,url,encoding}
}

export function storeLibrary(source, archive, bytes) {
  assert.ok(source.indexOf(archive.url)>=0 && source.indexOf(archive.url)===source.lastIndexOf(archive.url),'Stale role data')
  const plain=Buffer.from(bytes)
  assert.ok(plain.length>0 && plain.length<=32*1024*1024,'Role library exceeds the client limit')
  // Different zlib versions can encode identical material differently.
  // Do not rewrite a clean release solely because the build host changed.
  if (archive.encoding==='gzip' && plain.equals(archive.bytes)) return source
  const output='data:application/gzip;base64,'+gzipSync(plain,{level:9}).toString('base64')
  const result=source.replace(archive.url,()=>output)
    .replace(fingerprint,()=> 'const ywRoleArchiveHash="'+hash(output)+'";')
  assert.ok(readLibrary(result).bytes.equals(plain),'Role round-trip changed the content')
  return result
}
