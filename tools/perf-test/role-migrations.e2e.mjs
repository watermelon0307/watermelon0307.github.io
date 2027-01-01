// Exercise the deployed data layer and real migrations against disposable
// SQLite instances. Only the loopback fixture can call these private functions.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {localBrowser} from "../check/browser-fixture.mjs";
import {loadRosterPage} from "./role-migration-fixture.mjs";
import {readLibrary} from "../roles/library.mjs";

const {page,browser,srv,base}=await localBrowser();
const errors=[];
try{
  page.on("pageerror",e=>errors.push(e.name));
  const source=await readFile(new URL("../../index.app.js",import.meta.url),"utf8");
  const {cards,links}=readLibrary(source);
  const sample={ids:cards.map(c=>c.id),pairs:links.map(([a,b])=>[a,b])};
  await loadRosterPage({page,base},source);
  const result=await page.evaluate(({ids,pairs})=>{
    const {create,run,seed}=__catalogProbe;
    const make=db=>({...YWVecMemApp,db,now:()=>new Date(1798804800000),bus:{publish(){}}});
    function measure(e,fn=run) {
      const {db}=e;
      const count={reads:0,writes:0,payloads:0},profiles=new Set();
      for(const name of ["get","all","run"]){
        const exec=db[name];
        db[name]=function(sql,...values){
          if(name==="run")count.writes++;
          else {
            count.reads++;
            if(/SELECT\s+\*\s+FROM characters/i.test(sql)){
              count.payloads++;
              profiles.add(values[0]);
            }
          }
          return exec.call(this,sql,...values);
        };
      }
      try{fn(e)}
      finally{for(const name of ["get","all","run"])delete db[name]}
      return {count,profiles};
    }
    const check=(value,why)=>{if(!value)throw Error(why)};
    const add=(db,id,kind="custom",data={})=>db.run(
      "INSERT INTO characters(id,kind,name,avatar,data,created_at,updated_at) VALUES(?,?,'測試','private.png',?,1,1)",
      id,kind,JSON.stringify(data));
    const stats={};
    // Empty and fully initialized catalog, including the migration receipts
    // that must stay absent until the matching role has actually been added.
    const db=create();
    try{
      const e=make(db);
      const flags=()=>JSON.stringify(db.all("SELECT key,value FROM settings ORDER BY key"));
      stats.initial=measure(e).count;
      const receipt=flags();
      const marks=JSON.parse(receipt);
      check(marks.length===15,"unexpected initial receipt set");
      for(const {key,value} of marks){
        const expected=key==="officials_added_v1"?JSON.stringify(e.data.officials.filter(o=>!o.library).map(o=>o.id)):"true";
        check(value===expected,"different setting encoding");
      }
      check(db.getSetting("seeded_officials")===true && db.getSetting("officials_load_v5")===true,"missing initial receipts");
      check(!db.get("SELECT 1 FROM settings WHERE key='officials_load_v6'"),"premature delayed receipt");
      stats.again=measure(e).count;
      check(receipt===flags() && !db.get("SELECT 1 FROM characters"),"empty catalog changed");
      // Receipts must be checked anew after a rollback or an imported save.
      let rolledBack=false;
      try{
        db.tx(()=>{
          db.run("DELETE FROM settings WHERE key='officials_voice_v1'");
          db.setSetting("officials_school_v1",false);
          run(e);
          check(db.getSetting("officials_voice_v1")===true && db.getSetting("officials_school_v1")===true,"missing repair");
          throw Error("rollback probe");
        });
      }catch(error){
        if(error.message!=="rollback probe")throw error;
        rolledBack=true;
      }
      check(rolledBack && receipt===flags(),"rollback mismatch");
      for(const key of ["officials_load_v8","officials_avatar_v2"]){
        let malformed=false;
        try{
          db.tx(()=>{
            db.run("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)",key,"{");
            run(e);
          });
        }catch(error){if(!(error instanceof SyntaxError))throw error;malformed=true;}
        check(malformed && receipt===flags(),"bad migration receipt ignored");
      }

      const row=id=>db.get("SELECT * FROM characters WHERE id=?",id);
      const id="official_load";
      add(db,id,"custom",{persona:"自己編輯的角色"});
      const own=JSON.stringify(row(id));
      run(e);
      check(JSON.stringify(row(id))===own && receipt===flags(),"custom role was migrated");
      db.run("DELETE FROM characters WHERE id=?",id);
      // A new official arrives AFTER the receipts were already saved.
      // Reconciliation must happen before the version guard, on this open.
      const data=Object.create(e.data);
      Object.defineProperty(data,"officials",{value:[{id,name:"測試",avatar:"new.png",
        data:{persona:"自訂描述",birthday:"12-01",saveProfile:{food:"鳳梨"}}}]});
      const updated={...e,data};
      db.setSetting("officials_added_v1",[]);
      run(updated);
      const added=row(id), value=JSON.parse(added.data);
      check(added.kind==="official" && value.versions?.length && db.getSetting("officials_load_v6")===true,"late install missed");
      check(value.saveProfile?.food==="鳳梨","local preference overwritten");
      const stable=JSON.stringify(added);
      run(updated);
      check(JSON.stringify(row(id))===stable,"repeat overwrote an installed role");
    }finally{db.raw.close()}

    // A missing seed flag is not proof of a new database. The two tables
    // may have been imported independently. Neither should be overwritten.
    for(const which of ["existing-role","existing-setting","write-failure"]){
      const legacy=create();
      try{
        const e=make(legacy);
        if(which==="existing-role")add(legacy,"mine","custom",{persona:"手動設定"});
        if(which==="existing-setting")legacy.setSetting("keep",{text:"保留"});
        if(which==="write-failure"){
          legacy.raw.exec("CREATE TRIGGER reject_seed BEFORE INSERT ON settings "+
            "WHEN new.key='officials_voice_v1' BEGIN SELECT RAISE(ABORT,'seed fixture'); END;");
          let rejected=false;
          try{run(e)}catch(error){rejected=/seed fixture/.test(error.message)}
          check(rejected && !legacy.get("SELECT 1 FROM settings"),"failed batch left partial settings");
          legacy.raw.exec("DROP TRIGGER reject_seed");
        }
        const snapshot=()=>JSON.stringify(legacy.all("SELECT * FROM characters"));
        const before=snapshot();
        const pass=measure(e).count;
        if(which!=="write-failure")check(pass.writes>2,"partially populated save treated as new");
        if(which==="existing-setting")check(legacy.getSetting("keep")?.text==="保留","setting changed");
        check(before===snapshot() && legacy.getSetting("seeded_officials")===true,"legacy state changed");
      }finally{legacy.raw.close()}
    }

    // A different database with the entire catalog. Use the real ID graph
    // with synthetic labels. Do not read or export anyone's relationship text.
    const book=create();
    try{
      const e=make(book);
      const relations=pairs.map(([a,b])=>[a,b,"同學","夥伴"]);
      const note=(a,b)=>book.get("SELECT description v FROM relations WHERE a=? AND b=?",a,b)?.v;
      const put=(a,b,d)=>book.run("INSERT OR REPLACE INTO relations VALUES(?,?,?)",a,b,d);
      const clear=(a,b)=>book.run("DELETE FROM relations WHERE a=? AND b=?",a,b);
      const snapshot=()=>JSON.stringify(book.all("SELECT * FROM relations ORDER BY a,b"));
      book.tx(()=>{
        for(const id of ids)add(book,id);
        for(const [a,b] of pairs)put(a,b,"自己填寫");
      });
      const before=snapshot();
      stats.count=relations.length;
      stats.full=measure(e,ctx=>seed(ctx,relations)).count;
      check(snapshot()===before && !book.get("SELECT 1 FROM settings"),"existing links or account changed");
      const [a,b]=pairs.find(([a,b])=>a!==b);
      clear(a,b);put(b,a,"反向備註");
      const pending=[
        [a,b,"較早的稱呼","不能取代反向備註"],
        [a,b,"不能搶先","不能改寫"],
        [a,"absent","不可加入","不可加入"],
        ...relations
      ];
      // Seeding a missing link must still run both role policy checks.
      const missing=measure(e,ctx=>seed(ctx,pending));
      stats.missing=missing.count;
      check([...missing.profiles].every(key=>key===a||key===b),"unrelated profile read");
      check(note(a,b)==="較早的稱呼" && note(b,a)==="反向備註" && note(a,"absent")==null,"ordering or reverse direction");
      clear(a,b);clear(b,a);
      seed(e,[[b,a,"對方先加入","我的備註"],...pending]);
      check(note(b,a)==="對方先加入" && note(a,b)==="我的備註","in-pass reverse conflict");
      clear(a,b);clear(b,a);
      seed(e,[[a,b,"小清單","同事"]]);
      check(note(a,b)==="小清單" && note(b,a)==="同事","tiny catalog path");
    }finally{book.raw.close()}
    return stats;
  },sample);
  console.log("Migration reads",JSON.stringify(result));
  assert.ok(result.initial.reads<=10);
  assert.ok(result.initial.writes<=2);
  assert.ok(result.again.reads<=6);
  assert.equal(result.again.writes,0);
  assert.equal(result.again.payloads,0);
  assert.ok(result.count>=8);
  assert.equal(result.full.writes,0);
  assert.equal(result.full.payloads,0);
  assert.ok(result.full.reads<=2);
  assert.ok(result.missing.payloads<=2);
  assert.ok(result.missing.reads<12);
  assert.deepEqual(errors,[]);
  console.log("✓ Empty, partial, restored and mixed role saves, delayed install, private labels and link order");
}finally{await browser.close();srv.close()}
