// The two static documents must work after the origin is disconnected.
// Compare every projected translation and format with the main catalog.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read=file=>readFile(new URL('../../os/'+file,import.meta.url),'utf8');
const source=await read('i18n.js');
const keys=Array.from(source.matchAll(/^    '((?:chat|cv|lib|find|group|gcall)\.[^']+)':/gm),m=>m[1]);
assert.ok(keys.length>120);
function language(script){
  const data={module:{exports:{}}};
  runInNewContext(script,data,{timeout:3000});
  return data.module.exports;
}
const catalog=language(source);
const now=new Date(2026,11,31,23,58).getTime();
for(const file of ['Main.dc.html','Group.html']){
  const page=await read(file);
  assert.doesNotMatch(page,/<script\b[^>]*\bsrc="i18n\.js"/i);
  const blocks=[...page.matchAll(/<script data-chat-locale="os\/i18n\.js">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length,1);
  const script=blocks[0][1];
  assert.ok(Buffer.byteLength(script)<52*1024);
  assert.doesNotMatch(script,/<!--|<\/script/i);
  const small=language(script);
  assert.deepEqual([...small.missingTranslations(keys)],[]);
  for(const {code} of catalog.langs()){
    for(const api of [catalog,small])api.setLang(code);
    assert.equal(small.lang(),code);
    for(const key of keys)assert.equal(small.t(key),catalog.t(key),code+' '+key);
    for(const style of ['date','time','list','full','detail','day']){
      for(const at of [0,now-86400000,now,now+3600000,NaN]){
        assert.equal(small.chatDate(at,style,now),catalog.chatDate(at,style,now));
      }
    }
    assert.equal(small.searchCount(10321),catalog.searchCount(10321));
    assert.equal(small.t('chat.missing','備用'),'備用');
  }
  small.extend({'extra.title':{en:'Test'}});
  assert.equal(catalog.t('extra.title'),'extra.title');
  console.log(file,keys.length,'keys in five languages, dates across midnight and search counts agree');
}
