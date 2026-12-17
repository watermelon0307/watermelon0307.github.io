// Redaction must cover every field included in a selection, including
// display names and media annotations. Return only flags, never prompt data.
import assert from 'node:assert/strict';
import {memoFixture} from './memo-fixture.mjs';
const r=await memoFixture(async()=>{
  const h=window.memo,{app,db}=h;
  const old=db.getSetting('user',{});
  const secret='測試密碼：DEMO123456',phone='0900-000-000';
  const hasPrivate=s=>s.includes('0900')||s.includes('DEMO')||s.includes('123巷');
  const cases={};
  for(const [tag,name] of Object.entries({hard:secret,phone,street:'星河路123巷8號',plain:'小夏'})){
    const s=h.seed('names_'+tag);
    db.setSetting('user',{nickname:name});
    testMemo.sc(app,s.role,{name:tag==='hard'?phone:secret});
    db.run("UPDATE messages SET sender=? WHERE id=?",s.role,s.ids[1]);
    let called=false,clean=false,kept=false;
    h.hook=async input=>{
      const text=JSON.stringify(input.messages);
      called=true;
      clean=!hasPrivate(text);
      kept=text.includes('小夏');
    };
    const d=await s.draft();
    h.model='mock';
    const local=await s.draft();
    h.model='recording';
    h.hook=null;
    db.setSetting('user',{nickname:'阿岑'});
    const outdated=await s.put(s.body(d));
    cases[tag]={called,clean,kept,draft:d.status,local:local.status===200&&!hasPrivate(JSON.stringify(local.draft)),
      stale:outdated.status,written:s.count()};
  }
  db.setSetting('user',old);
  const badScan=[];
  const original=window.ywMind;
  for(const pm of [null,{secrets(){throw Error('unavailable');}},{secrets(){return {};}}]){
    const s=h.seed('unavailable_'+badScan.length),before=h.calls.length;
    try{
      window.ywMind={...original,pm};
      const d=await s.draft();
      badScan.push([d.status,h.calls.length-before,!!d.draft]);
    }finally{window.ywMind=original;}
  }
  const media={};
  for(const [tag,kind,meta] of [
    ['caption','image',{caption:secret}],['ocr','image',{ocr:'字'.repeat(76)+'password:DEMO123456'}],
    ['transcript','voice',{transcript:secret}],['note','action',{action:{note:secret,type:'remind'}}],
    ['badMeta','text',{noMem:'true'}],['badTime','text',{edited:-1}],['denied','text',{rejected:true}],
    ['badContent','text',{noMem:{}}]
  ]){
    const s=h.seed('media_'+tag,meta),before=h.calls.length;
    db.run('UPDATE messages SET kind=? WHERE id=?',kind,s.ids[1]);
    const d=await s.draft();
    media[tag]=[d.status,h.calls.length-before,!!d.draft];
  }
  const s=h.seed('large');
  db.tx(()=>{
    for(let i=2;i<61;i++){
      const id='many_'+i;
      s.ids.push(id);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'user','text','拿書',?)",id,s.room,h.at+i);
    }
  });
  const tooMany=await s.draft();
  s.ids.pop();
  const exact=await s.draft([...s.ids].reverse());
  const done=await s.put(s.body(exact,[{content:'還書日'}]));
  const sources=db.get("SELECT count(*) n FROM memory_inputs WHERE conversation_id=?",s.room)?.n;
  const filtered=h.seed('returned');
  const get=app.llm.get;
  let reply;
  try{
    app.llm.get=()=>({name:'recording',stream:async()=>JSON.stringify({memories:[
      {content:'字'.repeat(296)+'password:DEMO123456'},{content:'圖書館'+phone},{content:secret}
    ]})});
    const candidate=await filtered.draft();
    reply={status:candidate.status,ai:candidate.ai,count:candidate.draft?.length,
      clean:!hasPrivate(JSON.stringify(candidate.draft))&&candidate.draft[0]?.content==='圖書館（電話略）'};
  }finally{app.llm.get=get;}
  return {cases,badScan,media,reply,large:[tooMany.status,exact.status,exact.count,done.status,sources]};
});
for(const [tag,x] of Object.entries(r.cases))
  assert.deepEqual(x,{called:true,clean:true,kept:tag==='plain',draft:200,local:true,stale:409,written:0},tag);
for(const x of [...r.badScan,...Object.values(r.media)])assert.deepEqual(x,[400,0,false]);
assert.deepEqual(r.reply,{status:200,ai:true,count:1,clean:true});
assert.deepEqual(r.large,[400,200,60,200,60]);
console.log('✓ 暱稱、角色名、媒體文字和模型輸出先經過濾，缺少檢查器即停止。60 則均保存出處，61 則整批拒絕');
