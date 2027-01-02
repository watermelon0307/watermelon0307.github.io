// Local route only. Never opens the microphone or connects to STT.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async page=>{
  const r=await page.evaluate(async()=>{
    const {id,at}=promptTest,{db}=YWVecMemApp;
    const room='audio_hint_room',test='probe'.repeat(52000);
    const settings=extra=>db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify(extra),room);
    db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,'direct',?,'{}',?)",
      room,JSON.stringify([id]),at);
    const set=(extra={},kind='custom')=>db.run('UPDATE characters SET avatar=?,kind=?,data=? WHERE id=?',
      test,kind,typeof extra==='string'?extra:JSON.stringify({proactiveOff:true,speech:{callUser:'小川'},...extra}),id);
    const who=(name,avatar='')=>db.setSetting('user',{...db.getSetting('user',{}),nickname:name,avatar});
    const get=async()=>{
      const response=await fetch('/api/characters/'+id+'/asr-hints?conversationId='+room);
      const data=await response.json();
      return response.status===200?data.hints:response.status;
    };
    const big=()=>set({persona:test,versions:[{id:'one',name:'基本',fields:{personality:test}}]});
    big();who('若雪',test);settings({wallpaper:test});
    const reads=[],raw=db.get;
    db.get=function(sql,...args){
      const row=raw.call(this,sql,...args);
      if(args.includes(room)||args.includes('user')||args.includes(id)){
        const len=JSON.stringify(row??null).length;
        reads.push([sql.includes('FROM characters')?'role':sql.includes('FROM conversations')?'room':'other',len]);
      }
      return row;
    };
    const start=await get();db.get=raw;
    const ms=[];
    for(let i=0;i<7;i++){
      const t=performance.now();
      await get();
      ms.push(performance.now()-t);
    }
    const untouched=db.get("SELECT avatar FROM characters WHERE id=?",id).avatar===test&&
      db.getSetting('user',{}).avatar===test&&JSON.parse(db.get('SELECT settings FROM conversations WHERE id=?',room).settings).wallpaper===test;
    who('薇風');
    const rename=await get();
    const privacy={};
    for(const [key,extra]of Object.entries({quiet:{quiet:true},isolated:{noRecall:true},novel:{mode:'novel'},badSeal:{sealAt:-1}})){
      settings(extra);privacy[key]=await get();
    }
    settings({});
    for(const [key,memoryPrefs]of Object.entries({off:{longTerm:false},bad:{longTerm:1},invalid:null})){
      set({memoryPrefs});privacy[key]=await get();
    }
    const blocked={};
    for(const [key,extra]of Object.entries({out:{blocked:{at:at}},incoming:{blockedMe:{at}},
        dm:{rel:{restrict:{dm:false}}},voice:{rel:{restrict:{voice:false}}},
        left:{rel:{unfriend:true}},pause:{rel:{pause:{at,autoResume:false}}},sandbox:{sandbox:true}})){
      set(extra);blocked[key]=await get();
    }
    set({},'npc');blocked.npc=await get();
    set({blockedMe:{at,until:at+1},rel:{pause:{at,until:at+200}}});
    const expired=await get();
    set('{');blocked.broken=await get();
    set('[]');blocked.array=await get();
    set();db.run("UPDATE conversations SET settings='[' WHERE id=?",room);
    const corrupt=await get();
    return {start,rename,privacy,blocked,untouched,expired,corrupt,reads,mid:ms.sort((a,b)=>a-b)[3]};
  });
  const size=r.reads.reduce((x,row)=>x+row[1],0);
  console.log('ASR local projected fields',JSON.stringify({reads:r.reads,size,median:r.mid,blocked:r.blocked}));
  assert.deepEqual(r.start.slice(0,3),['曉嵐','小川','若雪']);
  assert.deepEqual(r.rename.slice(0,3),['曉嵐','小川','薇風']);
  assert.deepEqual(r.expired.slice(0,3),r.rename.slice(0,3));
  for(const [mode,list] of Object.entries(r.privacy))assert.deepEqual(list,['曉嵐'],mode);
  for(const [mode,status] of Object.entries(r.blocked))assert.equal(status,404,mode);
  assert.deepEqual(r.corrupt,['曉嵐']);
  assert.equal(r.untouched,true);
  assert.equal(r.reads.filter(([kind])=>kind==='role').length,1);
  assert.equal(r.reads.filter(([kind])=>kind==='room').length,1);
  assert.ok(size<2048);
});
