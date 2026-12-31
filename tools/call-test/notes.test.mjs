// Only the role's local call memory is in scope. No speech or uploads.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('function ywAutoCallNote('),src.indexOf('function ywInstallCallContext('));
const writes=[];let updates=0;
for(const reason of ['default','empty','denied','owner','quiet','noRecall','hidden','secret','sensitive','scrub','enabled']) {
  const scope={
    YWIdn:{isCurrent:()=>reason!=='owner'},
    localStorage:{getItem(k){
      assert.equal(k,'warmth.local.call.memory');
      if(reason==='denied')throw Error('unavailable');
      return reason==='default'?null:'on';
    }},
    ywNoMemWhy:()=>reason==='quiet'?'quiet':'',
    ywMainRow:()=>({settings:{noRecall:reason==='hidden'}}),st:s=>s,
    ywPMSecret:text=>reason==='secret'?null:reason==='scrub'?'':text,
    ywSensHold:()=>reason==='sensitive',
    cv:()=>'',ot:()=>({nickname:'我'}),
    ywMemPut:(e,cid,t,o)=>{writes.push([cid,t.content,t.reviewed,o.source]);return "added";},
    ywMemoryChanged(){updates++}
  };
  const auto=vm.runInNewContext(fn+'\nywAutoCallNote',scope);
  auto({},{characterId:'role'},{id:'chat',settings:{noRecall:reason==='noRecall'}},reason==='empty'?[]:['日本語','中文'],34);
  assert.equal(writes.length,reason==='enabled'?1:0,reason);
}
assert.equal(updates,1);
assert.deepEqual(writes[0],['role','你們通了  的電話。我說了：「日本語」「中文」',null,'call']);
console.log('✓ Call memory requires opt-in, long-term access, visible recall and safe content. Restricted storage never blocks hangup.');
