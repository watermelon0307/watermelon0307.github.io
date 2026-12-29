// Real embedded SQLite and IndexedDB, with a controlled interruption at
// the snapshot boundary. All posts stay private in a disposable profile.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async(page,base)=>{
  const records=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    await (await fetch('/api/an/home')).json();
    const raw=db.raw;
    const postToken='a'.repeat(32),replyToken='b'.repeat(32);
    const send=async(path,input)=>{
      const r=await fetch('/api/an/post'+path,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(input)});
      return {status:r.status,data:await r.json()};
    };
    async function exercise(path,input){
      await raw.flush();
      const writer=raw.writeSnapshot;
      let enter,release,ack=false;
      const stalled=new Promise(resolve=>{enter=resolve});
      const wait=new Promise(resolve=>{release=resolve});
      try{
        raw.writeSnapshot=async function(bytes,automatic){
          if(automatic)return writer.apply(this,arguments);
          enter();
          await wait;
          throw new DOMException('test quota','QuotaExceededError');
        };
        const call=send(path,input).then(result=>{ack=true;return result});
        await Promise.race([stalled,call]);
        const early=ack;
        release();
        const failure=await call;
        const warned=!!document.getElementById('yw-write-failure');
        raw.writeSnapshot=writer;
        const retry=await send(path,input);
        const conflict=await send(path,{...input,text:'另一段內容'});
        const duplicate=await send(path,input);
        return {early,warned,id:retry.data.id,retry:retry.data.duplicate,duplicate:duplicate.data.duplicate,
          statuses:[failure.status,retry.status,conflict.status,duplicate.status],
          same:retry.data.id===duplicate.data.id,cleared:!raw.saveFailed&&!document.getElementById('yw-write-failure'),
          safe:!JSON.stringify(failure.data).includes('SYNTHETIC_')};
      }finally{
        release();
        raw.writeSnapshot=writer;
      }
    }
    const badPost=await send('',{text:'SYNTHETIC_POST',vis:'private',operationId:'short'});
    const post=await exercise('',{text:'SYNTHETIC_POST',vis:'private',operationId:postToken});
    const comment=await exercise('/'+post.id+'/comment',{text:'SYNTHETIC_COMMENT',operationId:replyToken});
    const badComment=await send('/'+post.id+'/comment',{text:'SYNTHETIC_COMMENT',operationId:{value:replyToken}});
    return {post,comment,calls:sim.calls,invalid:[badPost.status,badComment.status]};
  });
  assert.equal(records.calls,0);
  assert.deepEqual(records.invalid,[400,400]);
  for (const [key,id] of [['post','ap_request_'+'a'.repeat(32)],['comment','ac_request_'+'b'.repeat(32)]]) {
    assert.deepEqual(records[key],{early:false,warned:true,id,retry:true,duplicate:true,
      statuses:[507,200,409,200],same:true,cleared:true,safe:true},key);
  }
  // Do not call a manual save before exiting. A successful response must
  // be sufficient to survive reopening the original conversation.
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  const rows=await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    return [db.all("SELECT id,vis FROM an_posts WHERE text='SYNTHETIC_POST'"),
      db.all("SELECT id,post FROM an_comments WHERE text='SYNTHETIC_COMMENT'")];
  });
  assert.deepEqual(rows,[[{id:records.post.id,vis:'private'}],[{id:records.comment.id,post:records.post.id}]]);
  console.log('✓ 貼文與留言等候儲存、容量不足、重試和衝突處理，立即重開仍各一筆');
});
