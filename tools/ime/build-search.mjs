// A small reverse index for local names. Only isolated characters from the
// bundled IME enter this file. No phrase frequencies, learning or user data.
// Source notices and redistribution terms: docs/ime.md and os/ime/data/.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'

const require=createRequire(import.meta.url)
const core=require('../../os/ime/ime.js')
const zh=require('../../os/ime/zh.js')
const bundle=new URL('../../os/ime/data/zh.bin',import.meta.url)
const dest=new URL('../../os/finder/readings.json',import.meta.url)
const bytes=gunzipSync(readFileSync(bundle).subarray(8))
const lex=zh.open(core.unpack(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)))
const groups=new Map()
for(let g=0;g<lex.G;g++){
  if(lex.klen[g]!==1)continue
  const sound=lex.syl[lex.keys[g].charCodeAt(0)]
  assert.match(sound,/^[a-z]{1,6}$/)
  if(!groups.has(sound))groups.set(sound,new Set())
  const letters=groups.get(sound)
  for(let i=0;i<lex.wstart[g+1]-lex.wstart[g];i++){
    for(const ch of [lex.text(g,i),lex.hans(g,i)])
      if(typeof ch==='string'&&/^[\u3400-\u9fff]$/u.test(ch))letters.add(ch)
  }
}
const lines=[...groups.keys()].sort().map(key=>[key,[...groups.get(key)].sort().join('')])
const doc=JSON.stringify({
  version:1,source:'os/ime/data/zh.bin',notices:'docs/ime.md',
  licenses:['jieba','pinyin-data','phrase-pinyin-data','unicode','opencc'].map(k=>'os/ime/data/LICENSE-'+k+'.txt')
}).slice(0,-1)+',\n"syllables":[\n'+lines.map(pair=>JSON.stringify(pair)).join(',\n')+'\n]}\n'
assert.ok(lines.length>=400&&lines.every(([,glyphs])=>glyphs))
if(process.argv.includes('--write'))writeFileSync(dest,doc)
else assert.equal(readFileSync(dest,'utf8')===doc,true,'Regenerate with node tools/ime/build-search.mjs --write')
console.log('Local readings',lines.length,'syllables',new Set(lines.map(l=>l[1]).join('')).size,'characters',Buffer.byteLength(doc),'bytes')
