import assert from 'node:assert/strict';
import {sandbox} from './guest-fixture.mjs';
const {win,load}=sandbox();
Object.assign(win,{URL,Blob,atob});
load('link-media');
let calls=0,current;
const a=win.WarmthLinkMedia({L:{rpc:async(name,args)=>{
  assert.equal(name,'asset');assert.equal(args.p_id,41);
  calls++;
  return {...current,data:'Qm9vaw=='};
}}});
for(const [name,mime,expected,filename] of [
  ['語音訊息','audio/ogg','語音訊息','語音訊息.ogg'],
  ['','audio/webm','語音訊息','語音訊息.webm'],
  ['.mp4','video/mp4','影片','影片.mp4'],
  [' . ','image/png','圖片','圖片.png'],
  ['','text/plain','附件','附件.txt'],
  ['陽台.md','text/markdown','陽台.md','陽台.md'],
  ['sample.html','application/pdf','sample.html','sample.pdf']
]){
  current=Object.freeze({name,mime});
  const before=calls;
  assert.equal(a.label(current),expected);
  assert.equal(calls,before);
  const data=await a.asset(41);
  assert.equal(data.name,filename);
  assert.equal(current.name,name);
  URL.revokeObjectURL(data.url);
}
current={name:'blocked.html',mime:'text/html'};
await assert.rejects(a.asset(41));
console.log('Seven attachment label cases. No eager downloads. File extension follows the allowed media type.');
