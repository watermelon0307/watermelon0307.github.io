// The simulated balance, ledger, message state and reply are inspected in
// one disposable local profile. The provider must not be used for a removed
// conversation or on any failed confirmation.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async (page,base)=>{
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const id='reader-safepay',now=sim.now;
    angelAdd(id);
    db.setSetting('wallet_user',1000);
    db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES('main','direct',?,'{}',?)",
      JSON.stringify([id]),now);
    function add(key,expires=now+600000,amount=128){
      db.run("INSERT INTO pay_drafts(id,at,amount,cat,title,char_id,msg_id,status,kind,expires_at) VALUES(?,?,?,'文具','測試鉛筆',?,?,'ask','request',?)",
        key,now,amount,id,'removed_'+key,expires);
    }
    async function settle(key,value=128){
      const response=await fetch('/api/pay/ask/'+key+'/pay',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({confirm:true,amount:value})
      });
      const data=await response.json().catch(()=>({}));
      return [response.status,data.code||data.again||'',db.getSetting('wallet_user'),
        db.get("SELECT status FROM pay_drafts WHERE id=?",key).status,
        db.get("SELECT COUNT(*) n FROM pay_tx WHERE kind='pay_ask'").n];
    }
    add('late',now-5);
    const expired=await settle('late');
    add('broken');
    db.run("CREATE TRIGGER qa_pay BEFORE INSERT ON pay_tx WHEN NEW.kind='pay_ask' BEGIN SELECT RAISE(ABORT,'fixture error'); END");
    const failed=await settle('broken');
    db.run('DROP TRIGGER qa_pay');
    const retry=await settle('broken');
    const repeat=await settle('broken');
    const rows=db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id='main'").n;
    const mem=db.get('SELECT COUNT(*) n FROM memories WHERE character_id=?',id).n;
    return {expired,failed,retry,repeat,rows,mem,model:sim.calls};
  });
  console.log('checkout guard',JSON.stringify(result));
  if(process.env.STATE_BASELINE==='1')return;
  assert.deepEqual(result,{
    expired:[410,'EXPIRED',1000,'expired',0],
    failed:[503,'LEDGER',1000,'ask',0],
    retry:[200,'',872,'paid',1],repeat:[200,true,872,'paid',1],
    rows:0,mem:0,model:0
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.deepEqual(await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    return [db.getSetting('wallet_user'),db.get("SELECT status FROM pay_drafts WHERE id='broken'").status,
      db.get("SELECT COUNT(*) n FROM pay_tx WHERE kind='pay_ask'").n];
  }),[872,'paid',1]);
});
