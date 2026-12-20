// Portable single-file build. Include only the pure transport codec, local
// synthesizer and reader. No imports from the app shell or the file API.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {validPacket,programme,subtitles} from '../../os/air/program-file.mjs';
const root=new URL('../../',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const example=JSON.parse(await read('docs/angel-fm-example.fm.json'));
const data=programme(validPacket(example));
assert.equal(data.total,192000);
const pure=s=>s.replace(/^import [^\n]+\n/gm,'');
const music=await read('os/air/music.mjs');
const codec=pure((await read('os/air/program-file.mjs')).split('const usable=')[0]);
const wav=pure(await read('os/air/wav.mjs'));
const compressed=pure(await read('os/air/compressed.mjs'));
const voice=pure(await read('os/air/voiceover.mjs'));
const reader=pure(await read('os/air/reader.mjs'));
const js=[music,codec,wav,compressed,voice,reader,'mountReader('+JSON.stringify(example).replaceAll('<','\\u003c')+');'].join('\n');
const css=await read('tools/air-test/reader.css');
assert(!/^import |<\/script/i.test(js)&&!/<\/style/i.test(css));
const html=(await read('tools/air-test/reader.template.html')).replace('/* STYLE */',()=>css).replace('/* PLAYER */',()=>js);
for(const [name,content] of [['angel-fm-player.html',html],['angel-fm-example.srt',subtitles(data).replaceAll('\r\n','\n').trimEnd()+'\n']]){
  const path='docs/'+name;
  if(process.argv.includes('--write'))await writeFile(new URL(path,root),content);
  else assert.equal((await read(path))===content,true,'run node tools/air-test/reader-build.mjs --write');
}
console.log('Offline ANGEL FM reader',Buffer.byteLength(html),'bytes');
