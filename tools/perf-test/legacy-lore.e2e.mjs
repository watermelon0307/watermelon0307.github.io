// Exercise the old role/global world book through the real local database,
// prompt builder, provider boundary and follow-up dispatch. No network AI.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async page=>{
  const report=await page.evaluate(async()=>{
    const e=YWVecMemApp, {db}=e, f=promptTest, {id,at}=f;
    const marker='玻璃渡口', entry='緋色木橋', roomA='reader_story_';
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    e.data.tuning.lore.scanMessages=3;
    const put=(row,owner,word,value)=>db.run(`INSERT INTO lore
      (id,character_id,title,content,keywords,created_at,updated_at,sticky)
      VALUES(?,?,'一段設定',?,?,?,?,3)`, row,owner,value,JSON.stringify([word]),at,at);
    put('target',id,marker,entry);
    put('public',null,'共用景色','開在山頂的小店');
    put('elsewhere','another',marker,'未授權場景');
    const key=name=>'lore_state:'+roomA+name+':'+id;
    const state=name=>db.getSetting(key(name),null);
    const source=name=>'token_'+name;
    const open=(name,meta={},kind='text',options={})=>{
      const room=roomA+name;
      db.run(`INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at)
        VALUES(?,'direct','小路',?,?,?,?,?)`,room,JSON.stringify([id]),JSON.stringify(options),at,at,at);
      db.run(`INSERT INTO messages(id,conversation_id,created_at,sender,content,kind,meta)
        VALUES(?,?,?,'user',?,?,?)`,source(name),room,at,kind==='image'?'圖片':marker,kind,
        typeof meta==='string'?meta:JSON.stringify(meta));
    };
    const firstPage='SELECT m.* FROM messages m LEFT JOIN turns t';
    let count=0,leaks=0;
    const all=db.all;
    db.all=function(sql,...args) {
      if(sql.startsWith(firstPage)) count++;
      return all.call(this,sql,...args);
    };
    async function turn(name,{change,regen,empty=false,fail=false,options={},text='再走走。'}={}) {
      const room=roomA+name;
      if(!regen) f.Et(e,{conversationId:room,sender:'user',content:text});
      const seen=[];
      let reads;
      e.llm.get=()=>({name:'offline',model:'fixture',stream:async(body,write,hooks)=>{
        if(body.purpose!=='chat')return '';
        // Post-delivery operations (e.g. the recent-sticker check) run
        // after this boundary. Count only page reads used for the prompt.
        reads??=count;
        const context=String(body.context);
        if(context.includes('未授權場景'))leaks++;
        seen.push([context.includes(entry),context.includes('開在山頂的小店')]);
        if(fail) throw Error('offline');
        if(empty)return '';
        const reply='好，沿著河岸走。';
        write?.(reply+'\n');
        if(change && seen.length===1) {
          change();
          hooks.onFinish({truncated:true,reason:'length'});
        }
        return reply;
      }});
      count=0;
      if(regen) await f.mY(e,regen);
      else await f.Ul(e,{live:true,conv:f.Xn(db,room),character:f.zA(db,id),allowActions:false,...options});
      return {seen,reads};
    }
    const flags={sealed:{},hidden:{hidden:true},rejected:{rejected:true},failed:{error:true},retracted:{recalled:true},
      visit:{visit:{id:'other'}},forgot:{forgot:true},broken:'{',array:'[]',empty:'null',inactive:{},removed:{}};
    const checks={};
    for(const [name,meta] of Object.entries(flags)){
      open(name,meta,'text',name==='sealed'?{sealAt:at}:{});
      if(name==='inactive')db.run("UPDATE messages SET turn_id='other_version',variant=1 WHERE id=?",source(name));
      if(name==='removed')db.run("UPDATE messages SET deleted_at=? WHERE id=?",at+1,source(name));
      checks[name]=(await turn(name)).seen;
    }
    open('latest');
    const normal=await turn('latest',{text:'共用景色'});
    const first=state('latest');
    open('voice',{},'voice');
    const voice=await turn('voice');
    open('caption',{caption:marker},'image',{contextSize:6});
    const caption=await turn('caption');
    open('earlier',{},'text',{contextSize:80});
    const earlier=await turn('earlier',{options:{historyBefore:at}});
    open('retry');
    const failed=await turn('retry',{fail:true}),afterFailure=state('retry');
    const retry=await turn('retry');
    open('continue');
    const continued=await turn('continue',{change:()=>{}});
    const old=state('continue');
    const {turn_id:regen}=db.get("SELECT turn_id FROM messages WHERE conversation_id=? AND sender=? AND turn_id IS NOT NULL LIMIT 1",roomA+'continue',id);
    const reroll=await turn('continue',{regen}),preserved=JSON.stringify(old)===JSON.stringify(state('continue'));
    const savedModes={};
    for(const mode of ['novel','face']){
      open(mode,{},'text',{mode});
      await turn(mode);
      savedModes[mode]=!!state(mode)?.sources?.target?.includes(source(mode));
    }
    open('emptyReply');
    await turn('emptyReply',{empty:true});
    open('withdraw');
    const withdrawal=await turn('withdraw',{change:()=>{
      db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({recalled:true}),source('withdraw'));
    }});
    const carry=[];
    for(let i=0;i<45;i++) f.Et(e,{conversationId:roomA+'latest',sender:'user',content:'往前走'+i});
    carry.push((await turn('latest')).seen);
    db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({hidden:true}),source('latest'));
    carry.push((await turn('latest')).seen);
    open('changed');
    const changed=await turn('changed',{change:()=>db.run("UPDATE lore SET enabled=0 WHERE id='target'")});
    const stale=state('changed');
    db.run('UPDATE lore SET enabled=0');
    db.setSetting(key('disabled'),{sticky:{target:3},cooldown:{}});
    open('disabled');
    const disabled=await turn('disabled');
    return {checks,savedModes,emptyReply:state('emptyReply'),continued,reroll,preserved,normal,voice,caption,earlier,failed,retry,afterFailure,withdrawal,changed,stale,
      carry,disabled,clear:state('disabled'),withdrawn:state('withdraw'),leaks,
      tracked:first?.sources?.target?.includes(source('latest')),private:![marker,entry].some(v=>JSON.stringify(first).includes(v)),
      untouched:db.get('SELECT content FROM messages WHERE id=?',source('latest')).content===marker};
  });
  const missed=[[false,false]],hit=[[true,false]];
  for(const [name,found] of Object.entries(report.checks))assert.deepEqual(found,missed,name);
  assert.deepEqual(report.normal,{seen:[[true,true]],reads:1});
  for(const name of ['voice','caption','failed','retry','withdrawal','changed'])assert.deepEqual(report[name].seen,hit,name);
  assert.deepEqual(report.continued.seen,hit.concat(hit));
  assert.deepEqual(report.reroll.seen,missed);
  assert.equal(report.preserved,true);
  assert.deepEqual(report.savedModes,{novel:true,face:true});
  assert.equal(report.emptyReply,null);
  assert.deepEqual(report.earlier.seen,missed);
  assert.deepEqual(report.disabled,{seen:missed,reads:1});
  assert.deepEqual(report.carry,[[[true,true]],[[false,true]]]);
  for(const k of ['clear','withdrawn','stale','afterFailure'])assert.equal(report[k],null,k);
  for(const k of ['tracked','private','untouched'])assert.equal(report[k],true,k);
  assert.equal(report.leaks,0);
  console.log('Legacy world book only reuses live sources. Retry, ownership, hidden rows and bounded reads passed.');
});
