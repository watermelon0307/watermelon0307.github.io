// Real sql.js with separate in-memory databases. A compiled read is reusable,
// but settings, role policy, permissions and result objects never are.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const stats=await page.evaluate(()=>{
    const DB=YWVecMemApp.db.constructor;
    const left=new DB(':memory:'),right=new DB(':memory:');
    try {
      const raw=left.raw,db=raw.db;
      const query='SELECT value FROM settings WHERE key = ?';
      const read=()=>left.getSetting('book',null);
      const check=(condition,note)=>{if(!condition)throw Error(note);};
      const save=name=>left.setSetting('book',{name,nested:{allowed:false}});
      save('initial');
      right.setSetting('book',{name:'right'});
      raw.exportSnapshot();
      let compiled=0,released=0;
      const prepare=db.prepare;
      db.prepare=function(sql,...params){
        const stmt=prepare.call(this,sql,...params);
        if(sql===query){
          compiled++;
          const release=stmt.free;
          stmt.free=function(){released++;return release.call(this);};
        }
        return stmt;
      };
      const first=read();
      first.nested.allowed=true;
      check(!read().nested.allowed,'object was reused');
      const reads=2000;
      for(let i=0;i<reads;i++){
        const key=i%2?'book':'missing';
        check((left.get(query,key)?.value!==undefined)===!!(i%2),'binding retained');
      }
      const total=compiled;
      check(right.getSetting('book',null)?.name==='right','cross database');
      const abort=new Error('rollback');
      try {
        left.tx(()=>{
          save('outer');
          try {
            left.tx(()=>{
              save('inside');
              check(read().name==='inside','inner write');
              throw abort;
            });
          } catch(err){if(err!==abort)throw err;}
          check(read().name==='outer','savepoint');
          throw abort;
        });
      } catch(err){if(err!==abort)throw err;}
      check(read().name==='initial','rollback');
      db.run("UPDATE settings SET value=? WHERE key='book'",[JSON.stringify({name:'direct'})]);
      check(read().name==='direct','out of band write');
      db.exec("CREATE TEMP TRIGGER fixture AFTER UPDATE ON settings WHEN NEW.key='trigger_key' "+
        "BEGIN UPDATE settings SET value='42' WHERE key='book'; END;");
      left.setSetting('trigger_key',1);
      left.setSetting('trigger_key',2);
      check(read()===42,'trigger');
      // A raw export invalidates existing handles. A normal export also
      // reinstalls the search functions and must free its idle readers.
      db.export();
      check(read()===42,'raw export');
      raw.exportSnapshot();
      check(compiled===released,'export retained handles');
      check(read()===42,'export snapshot');
      db.run("DELETE FROM settings WHERE key='book'");
      check(read()===null,'removed row');
      db.run('ALTER TABLE settings RENAME TO settings_hidden');
      let missing=false;
      try { read(); } catch { missing=true; }
      check(missing,'unexpected success after DDL');
      db.run('ALTER TABLE settings_hidden RENAME TO settings');
      save('renewed');
      check(read().name==='renewed','failed plan retained');
      raw.exportSnapshot();
      return {reads,total,compiled,released};
    }finally{left.raw.close();right.raw.close();}
  });
  console.log('SQLite fixed reads',stats);
  assert.equal(stats.total,1);
  assert.equal(stats.compiled,stats.released);
});
