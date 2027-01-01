// Disposable profiles and the production SQLite handlers. Count rows, never
// log a portrait, name, balance, transaction title or payment note.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const app=YWVecMemApp,db=app.db;
    const marker='角色資料只留本機'.repeat(160);
    const picture='data:image/png;base64,'+'A'.repeat(8192);
    const time=sim.now=new Date(2026,9,17,16,0,0).getTime();
    const n=320;
    function id(i){return 'w'+i;}
    const observed=[],saved=[];
    const epoch='2026-10', day=86400000;
    db.tx(()=>{
      for(let i=0;i<=n;i++){
        const kind=i===0?'npc':i===1?'official':'custom';
        db.run("INSERT INTO characters(id,name,kind,data,avatar,pinned,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
          id(i),'角色'+i,kind,JSON.stringify({occupation:'上班族',persona:marker}),picture,i===1?1:0,10000+i,10000+i);
        if(i>0&&i<=60){
          db.setSetting('pay:forTa:'+id(i),{limit:i+60,period:i%2?'day':'month',frozen:i===3,on:i!==4});
          for(const [k,offset] of [0,day,day*25].entries()){
            const at=time-offset;
            db.run("INSERT INTO pay_drafts(id,at,amount,title,cat,char_id,status,kind,done_at) VALUES(?,?,?,?,?,?,'paid','request',?)",
              'd'+i+'_'+k,at,11+k,'測試','其他',id(i),at);
          }
        }
      }
      // Simulate a prior month. Ordinary reads must not award the same
      // character twice, including on the first transfer after rollover.
      db.run("INSERT INTO pay_char(char_id,job,income,card4,month) VALUES('w1','美術',4000,'2212','2026-09')");
      for(let i=0;i<1200;i++) {
        const who=i%19===0?'gone':id(i%n+1);
        db.run("INSERT INTO pay_tx(id,at,amount,kind,title,cat,char_id) VALUES(?,?,?,?,?,?,?)",
          't'+i,time,-1,'b9_transfer','流水','其他',who);
      }
    });
    const ids=db.all("SELECT id FROM characters WHERE kind<>'npc' ORDER BY pinned DESC,kind='official',created_at").slice(0,60).map(r=>r.id);
    for(const op of ['get','all']){
      const original=db[op];
      db[op]=function(sql,...args){
        const result=original.call(this,sql,...args), cost=window.measuringPay&&observed.at(-1);
        if(cost){
          cost.sql++;
          if(Array.isArray(result)&&/FROM pay_tx\b/i.test(sql))cost.ledgerRows+=result.length;
          if(/\bFROM\s+pay_drafts\b/i.test(sql))cost.requests++;
          if(/\b(?:FROM|JOIN)\s+characters\b/i.test(sql)) {
            const rows=Array.isArray(result)?result:result?[result]:[];
            if (/\bFROM\s+characters\b/i.test(sql))cost.people+=rows.length;
            for(const row of rows){
              if(row.avatar===picture)cost.avatars++;
              if(String(row.data||'').includes(marker))cost.profiles++;
            }
          }
        }
        return result;
      };
      saved.push(()=>{db[op]=original});
    }
    const read=async (path)=>{
      const cost={sql:0,ledgerRows:0,requests:0,people:0,avatars:0,profiles:0,bytes:0};
      observed.push(cost);
      const res=await fetch('/api/'+path), text=await res.text();
      if(!res.ok)throw Error('read failed '+res.status);
      cost.bytes=new TextEncoder().encode(text).length;
      return JSON.parse(text);
    };
    try {
      const first=await read('pay?view=summary'),warm=await read('pay?view=summary');
      const ledger=await read('pay/tx?month='+epoch),full=await read('pay');
      const state=()=>[db.get("SELECT wallet FROM characters WHERE id='w1'").wallet,
        db.get("SELECT wallet FROM characters WHERE id='w61'").wallet,db.get('SELECT count(*) count FROM pay_char').count];
      const matches=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      const stripped=body=>{
        const {avatarRevision,chars,...rest}=body;
        return {...rest,tx:rest.tx.slice(0,8),chars:chars.map(({avatar,...c})=>c)};
      };
      const cfg=warm.ask.cards;
      return {observed,state:state(),roster:matches(ids,first.chars.map(c=>c.id))&&matches(ids,cfg.map(c=>c.charId)),
        same:matches(stripped(full),stripped(first))&&matches(first,warm),
        wallet:full.chars.length===60&&full.chars.every(c=>c.avatar===picture)&&full.chars[0].job==='美術'&&
          full.chars[0].card4==='2212'&&first.chars.every(c=>!c.avatar)&&!!first.avatarRevision,
        request:cfg.every((c,i)=>c.used===(i%2?23:11)&&c.count===3&&c.today===1&&c.left===c.limit-c.used&&
          c.frozen===(i===2)&&c.on!==(i===3)),
        ledger:ledger.tx.length===1000&&ledger.tx.every((r,i)=>r.id==='t'+(1199-i)&&
          r.charName===((1199-i)%19===0?'TA':'角色'+((1199-i)%n+1)))&&matches(warm.tx,ledger.tx.slice(0,8))&&matches(full.tx,ledger.tx.slice(0,80)),
        stats:warm.month.expense===1200&&warm.month.byCat['其他']===1200&&warm.month.income===0,
        model:sim.calls};
    }finally{for(const restore of saved)restore();}
  });
  console.log('wallet reads',JSON.stringify(report));
  assert.deepEqual(report.state,[1400,200,60]);
  for(const field of ['same','roster','ledger','stats','request','wallet'])assert.equal(report[field],true,field);
  assert.equal(report.model,0);
  const [first,warm,ledger,legacy]=report.observed;
  assert.ok(first.sql>0&&warm.sql>0&&ledger.sql>0&&legacy.sql>0);
  assert.ok(warm.sql<40 && warm.requests<=8 && warm.profiles===0);
  assert.ok(first.avatars===0 && warm.avatars===0 && warm.bytes<legacy.bytes/3);
  assert.ok(ledger.sql<=3&&ledger.people===0&&ledger.profiles===0&&ledger.avatars===0);
  assert.equal(legacy.avatars,60);
  assert.ok(warm.ledgerRows<=10&&legacy.ledgerRows<=82);
  console.log('✓ 320 位角色與 1,200 筆交易，月份換算、排序和卡片統計相符，清單與月流水不讀頭像');
},undefined,async page=>{
  // Only count synchronous work from these two real handlers. This excludes
  // unrelated reminder jobs and fetching the fixture's initial profile.
  const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const body=src.replace('function ypView(', 'function ypView(...args){window.measuringPay=true;try{return budgetView(...args)}finally{window.measuringPay=false;}}\nfunction budgetView(')
    .replace('i.get("/api/pay/tx", (c) => {','i.get("/api/pay/tx", (c) => {window.measuringPay=true;try{')
    .replace('}), i.put("/api/pay/profile",','}finally{window.measuringPay=false;}}), i.put("/api/pay/profile",');
  await page.route('**/index.app.js*',route=>route.fulfill({status:200,contentType:'text/javascript',body}));
});
