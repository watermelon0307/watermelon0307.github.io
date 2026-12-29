import assert from 'node:assert/strict';

// An isolated local conversation, no account, network provider or billing.
// Fail the second insert after the first would normally have been published.
export async function verifyPictureBatch(page) {
  const result=await page.evaluate(async()=>{
    const {db,bus}=YWVecMemApp,room='room_1',events=[];
    const images=[{url:'/uploads/one.jpg',album:{name:'院子',at:1712132811043,ctx:['m_cat01']}},
      {url:'/uploads/two.jpg',ocr:'標記',video:{dur:2,frames:['/uploads/two.jpg','/uploads/three.jpg']}}];
    const body={operationId:'repeat_test_11223344',images,text:'今天'};
    const send=async(patch={})=>{
      const response=await fetch('/api/conversations/'+room+'/messages',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...patch})
      });
      const data=await response.json().catch(()=>({}));
      return {status:response.status,duplicate:!!data.dup};
    };
    const n=()=>db.get("SELECT count(*) n FROM messages WHERE conversation_id=? AND kind='image'",room).n;
    const stop=bus.subscribe(({type,message})=>{
      if(type==='message'&&message.sender==='user'&&message.kind==='image')events.push(n());
    });
    const run=db.run;
    let writes=0,fault,failed;
    try {
      db.run=function(query,...args){
        if(query.startsWith('INSERT INTO messages(')&&args[1]===room&&++writes===2)throw Error('test cancelled batch');
        return run.call(this,query,...args);
      };
      fault=await send();
      failed={writes,rows:n(),events:events.slice()};
    } finally { db.run=run; }
    const first=await send();
    const again=await send();
    const changes=[];
    for(const patch of [
      {images:[{...images[0],url:'/uploads/changed.jpg'},images[1]]},
      {images:[{url:images[0].url},images[1]]},
      {images:[images[0],{...images[1],ocr:'新字'}]},
      {images:[images[0],{...images[1],video:{dur:2,frames:['/uploads/four.jpg']}}]},
      {text:'不同的說明'}
    ])changes.push((await send(patch)).status);
    stop();
    return {fault,failed,first,again,changes,events,rows:n()};
  });
  console.log('batch rollback, publication and receipt checks',result);
  assert.ok(result.fault.status>=400);
  assert.deepEqual(result.failed,{writes:2,rows:0,events:[]});
  assert.deepEqual(result.first,{status:200,duplicate:false});
  assert.deepEqual(result.again,{status:200,duplicate:true});
  assert.deepEqual(result.changes,[409,409,409,409,409]);
  assert.equal(result.rows,2);
  assert.deepEqual(result.events,[2,2]);
}
