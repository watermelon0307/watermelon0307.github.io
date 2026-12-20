// Two fictional characters, loopback server and a disposable SQLite profile.
// KNOWLEDGE_MODEL_FILE optionally supplies real local inference.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
import {withInference} from '../knowledge-test/inference.mjs';

const run=lab=>withAngel(async page=>{
  page.setDefaultTimeout(20000);
  const caps=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e;
    db.setSetting('user',{...db.getSetting('user',{}),nickname:'PRIVATE_PLAYER'});
    for(const [id,persona,length] of [
      ['blue','修老相機的工匠，剛修好一台雙鏡頭相機，珍惜物件。','short'],
      ['green','在畫室教水彩的老師，畫一條海邊的街，喜歡聊光影。','long']]){
      angelAdd(id,{age:26,privacyLock:{phone:false},persona,speech:{length,callUser:'PRIVATE_NAMES'},likes:['街道寫生']});
      const date=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",id).date;
      const extra={date,npc:[],ledger:[],photos:[],src:{npc:'ai',ledger:'ai',photos:'ai'}};
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone_extra',?,?)",date,id,JSON.stringify(extra));
      db.run("UPDATE characters SET name='千影' WHERE id=?",id);
    }
    await api('relations',{a:'blue',b:'green',aSeesB:'一起辦展覽的畫家',bSeesA:'幫畫室修相機的技師'});
    window.readPair=id=>api('characters/'+id+'/phone/extras');
    const t=e.data.tuning.peek.aichat, initial=await api('proactive');
    const before=await readPair('blue');
    if(initial.aiChats!==false || before.chats.length)throw Error('unconfigured pair enabled');
    await api('proactive',{aiChats:true},'PUT');
    window.peerExample=()=>JSON.stringify({lines:Array.from({length:t.roundsMin*2},(_,i)=>({
      speaker:i%2?'B':'A',text:i%2?'畫室那幅快完成了。':'老相機修好了。'}))});
    window.peerRequests=[];
    sim.model={name:'fixture',model:'test',async stream(q){peerRequests.push(q);return peerExample();}};
    return {min:t.roundsMin,max:t.roundsMax,length:t.maxLineChars};
  });
  console.log('Dialogue limits',caps);
  if(lab)await lab.connect(page);
  const first=await page.evaluate(()=>readPair('blue'));
  if(lab)console.log('Local model answer for fictional fixtures',lab.answers[0]);
  const other=await page.evaluate(()=>readPair('green'));
  const requests=lab?lab.requests:await page.evaluate(()=>peerRequests);
  assert.equal(requests.length,1);
  const prompt=JSON.stringify(requests[0].messages);
  for(const fact of ['老相機','水彩','一起辦展覽的畫家','幫畫室修相機的技師','惜字如金','A','B'])assert(prompt.includes(fact),fact);
  assert.doesNotMatch(prompt,/PRIVATE_|phone-link|秘密|日記|chatlog/);
  assert.equal(first.chats.length,1,JSON.stringify(first.chats));
  assert.equal(first.chats[0].id,other.chats[0].id);
  assert.equal(first.chats[0].source,'relation');
  assert.match(first.chats[0].with,/^千影 · [A-Z0-9]+$/);
  assert.notEqual(first.chats[0].with,other.chats[0].with);
  assert(first.chats[0].lines.length>=caps.min*2);
  for(const [i,line] of first.chats[0].lines.entries()){
    const flipped=other.chats[0].lines[i];
    assert.equal(line.text,flipped.text);
    assert.equal(line.self,!flipped.self);
    if(i)assert.notEqual(line.self,first.chats[0].lines[i-1].self);
    if(lab)assert(lab.answers[0].includes(line.text));
  }
  assert.doesNotMatch(JSON.stringify(first.chats),/blue|green|PRIVATE_|offer_|pl_/);
  const results=await page.evaluate(async()=>{
    const q=()=>api('characters/blue/phone/links');
    const view=await q(),peer=(await api('characters/green/phone/links')).links[0];
    const off=await api('characters/blue/phone/links',{token:view.links[0].token,on:false},'PUT');
    const response=await fetch('/api/characters/green/phone/links',{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({token:peer.token,on:false})});
    return {off,count:peer.count,status:response.status,empty:(await readPair('green')).chats.length,
      stored:YWVecMemApp.db.get('SELECT count(*) n FROM ai_chats').n};
  });
  assert.deepEqual(results,{off:{ok:true},count:1,status:409,empty:0,stored:1});
  console.log('PASS distinct speakers with matching names, directed roles, no private profile, grant invalidation across phones.');
},{width:390,height:844},lab?.intercept,{mobileTouch:true});
if(process.env.KNOWLEDGE_MODEL_FILE)await withInference(run,{maxTokens:700});
else await run();
