// Transaction state drives idle saves, backup and memory cache isolation. Run on
// a second SQLite database. No query or data from the active profile is logged.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window || location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_transactions',login:'fixture',nick:'本機測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db?.raw?.db,null,{timeout:45000});
  const result=await page.evaluate(()=>{
    const db=new (YWVecMemApp.db.constructor)(':memory:');
    const raw=db.raw, sql=raw.db, calls=[];
    const check=(v,msg)=>{if(!v) throw Error(msg)};
    const expectFailure=(fn,label)=>{
      let threw=false;
      try{fn()}catch{threw=true}
      check(threw,label);
    };
    const state=(open,label)=>check(!!raw.inTx===open,label);
    const tally=()=>db.get('SELECT count(*) AS n FROM trial').n;
    const insert=n=>db.run('INSERT INTO trial VALUES (?)',n);
    const exec=sql.exec;
    try{
      raw.exec('CREATE TABLE trial(n INTEGER PRIMARY KEY)');
      sql.exec=function(statement,...args){
        calls.push(statement);
        return exec.call(this,statement,...args);
      };
      const result=db.tx(()=>{
        state(true,'outer open');
        insert(1);
        return 'done';
      });
      state(false,'closed after commit');
      const simple=calls.length;
      calls.length=0;
      check(result==='done'&&tally()===1,'committed once');
      expectFailure(()=>db.tx(()=>{
        insert(2);
        insert(1);
      }),'duplicate would fail');
      state(false,'closed after rollback');
      const rollback=calls.length;
      sql.exec=exec;
      check(tally()===1,'outer rollback kept first insert');
      db.tx(()=>{
        insert(3);
        expectFailure(()=>db.tx(()=>{insert(4);insert(1)}),'nested conflict');
        state(true,'nested rollback preserves parent');
        check(tally()===2,'savepoint rollback');
        db.tx(()=>insert(5));
        state(true,'release preserves parent');
      });
      state(false,'nested complete');
      check(tally()===3,'preserve outer writes');

      raw.exec('SAVEPOINT first');
      state(true,'savepoint starts a transaction');
      raw.exec('SAVEPOINT inner; ROLLBACK TO inner; RELEASE inner');
      state(true,'release inner');
      raw.exec('RELEASE first');
      state(false,'release outer commits');
      raw.exec("BEGIN; INSERT INTO trial VALUES (6); END; BEGIN");
      state(true,'final statement controls state');
      expectFailure(()=>raw.exec('BEGIN'),'second begin refused');
      state(true,'double begin preserves transaction');
      raw.exec('COMMIT; BEGIN IMMEDIATE; ROLLBACK;');
      state(false,'closed after batch');
      expectFailure(()=>raw.exec('COMMIT'),'nothing pending');
      state(false,'failed commit outside a transaction');

      // A failed deferred foreign key check leaves a transaction open.
      raw.exec('PRAGMA foreign_keys=ON; CREATE TABLE child(n REFERENCES trial(n) DEFERRABLE INITIALLY DEFERRED)');
      raw.exec('BEGIN');
      raw.exec('INSERT INTO child VALUES (900)');
      expectFailure(()=>raw.exec('COMMIT'),'deferred constraint');
      state(true,'failed commit must not open the snapshot gate');
      raw.exec('ROLLBACK');
      state(false,'rollback clears failed commit');
      check(db.get('SELECT count(*) AS n FROM child').n===0,'rolled back child');
      expectFailure(()=>raw.exec('BEGIN; INSERT OR ROLLBACK INTO trial VALUES (1); COMMIT'),'failed batch');
      state(false,'rolled back before end of script');

      // A full export must represent only the committed rows.
      const copy=new sql.constructor(sql.export());
      try{
        check(copy.exec('PRAGMA quick_check')[0].values[0][0]==='ok','snapshot integrity');
        check(copy.exec('SELECT n FROM trial ORDER BY n')[0].values.flat().join(',')==='1,3,5,6','snapshot contents');
      }finally{copy.close()}
      return {simple,rollback};
    }finally{
      sql.exec=exec;
      raw.close();
    }
  });
  console.log('Transaction statements',result);
  const migration=await page.evaluate(()=>{
    const Store=YWVecMemApp.db.constructor, Sql=YWVecMemApp.db.raw.db.constructor;
    // A save from before the three optional features. Include an unknown
    // column and table to detect accidental projection or replacement.
    const seed=new Sql();
    seed.exec(`
      CREATE TABLE turns(id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL,active_variant INTEGER NOT NULL,
        variant_count INTEGER NOT NULL,created_at INTEGER NOT NULL,extra BLOB);
      INSERT INTO turns VALUES('turn','room',0,1,7,X'0001FF');
      CREATE TABLE stickers_ai(id TEXT PRIMARY KEY,character_id TEXT,name TEXT NOT NULL,
        meaning TEXT NOT NULL,url TEXT NOT NULL,created_at INTEGER NOT NULL);
      INSERT INTO stickers_ai VALUES('s','ch','雲','輕鬆','local.png',4);
      CREATE TABLE pay_drafts(id TEXT PRIMARY KEY, at INTEGER NOT NULL,amount REAL NOT NULL,dir TEXT NOT NULL,
        cat TEXT NOT NULL,title TEXT NOT NULL,char_id TEXT,msg_id TEXT,status TEXT NOT NULL);
      INSERT INTO pay_drafts VALUES('a',7,16,'out','read','書籍','ch','m','pending');
      CREATE TABLE extras(x TEXT); INSERT INTO extras VALUES('留下');
    `);
    const bytes=seed.export();
    seed.close();
    const open=(bytes,broken=false)=>{
      const sql=new Sql(bytes), prepared={key:'',bytes:undefined,db:sql};
      if(broken==='index')sql.exec('CREATE TABLE idx_pay_request_open (t TEXT)');
      const before=JSON.stringify(sql.exec('SELECT * FROM sqlite_schema ORDER BY name'));
      let columns=0,lookups=0;
      const all=Store.prototype.all;
      Store.prototype.all=function(statement,...args){
        if(broken==='read' && /CROSS JOIN .* LIMIT 0$/.test(statement))throw Error('schema read interrupted');
        const rows=all.call(this,statement,...args);
        if(/pragma\s+table_info/i.test(statement)||/CROSS JOIN .* LIMIT 0$/.test(statement)){
          columns+=rows.length;
          lookups++;
        }
        return rows;
      };
      try{
        let db;
        try{db=new Store(':memory:',prepared)}
        catch(e){
          const marker=broken==='index'?'idx_pay_request_open':'schema read interrupted';
          if(!broken||!String(e).includes(marker))throw e;
          const after=JSON.stringify(sql.exec('SELECT * FROM sqlite_schema ORDER BY name'));
          if(after!==before||prepared.handle.inTx||sql.exec('SELECT title FROM pay_drafts')[0].values[0][0]!=='書籍')
            throw Error('a failed migration changed this save');
          return true;
        }
        if(broken)throw Error('migration must stop on an unexpected error');
        const check={
          turn:db.get('SELECT user_message_id,hex(extra) AS extra FROM turns'),
          payment:db.get('SELECT title,amount,kind,note,expires_at,done_at,src FROM pay_drafts'),
          sticker:db.get('SELECT name,cat_id FROM stickers_ai'),
          other:db.get('SELECT x FROM extras').x,
          valid:sql.exec('PRAGMA quick_check')[0].values[0][0],
          version:sql.exec('PRAGMA schema_version')[0].values[0][0]
        };
        return {check,bytes:sql.export(),lookups,columns};
      }finally{
        Store.prototype.all=all;
        if(prepared.handle)prepared.handle.finishOpen(false);
        else sql.close();
      }
    };
    const first=open(bytes), next=open(first.bytes);
    return {first:first.check,next:next.check,reverted:open(bytes,'index')&&open(bytes,'read'),
      reads:[first.lookups,next.lookups],rows:[first.columns,next.columns]};
  });
  assert.deepEqual(migration.first,migration.next,'reopening a migrated save must not modify its schema');
  assert.deepEqual(migration.first.turn,{user_message_id:null,extra:'0001FF'});
  assert.deepEqual(migration.first.sticker,{name:'雲',cat_id:null});
  assert.deepEqual(migration.first.payment,{title:'書籍',amount:16,kind:'bill',note:'',expires_at:null,done_at:null,src:''});
  assert.equal(migration.first.other,'留下');
  assert.equal(migration.first.valid,'ok');
  assert.equal(migration.reverted,true);
  console.log('Migration reads',migration.reads,'rows',migration.rows);
  assert.ok(migration.reads[0]>1 && migration.rows[0]>0,'legacy saves still inspect the existing columns');
  assert.equal(migration.reads[1],1,'one schema check on a current save');
  assert.equal(migration.rows[1],0,'the schema check reads no user rows');
  assert.deepEqual(errors,[]);
  assert.deepEqual(result,{simple:2,rollback:2},'one BEGIN, one COMMIT or ROLLBACK, no probe transaction');
}finally{await browser.close();srv.close()}
