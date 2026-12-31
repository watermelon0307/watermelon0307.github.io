// Real, separate sql.js databases in an isolated loopback browser. Exercise
// growth, rollback, truncate and legacy fallback without touching saved chats.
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
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_sqlgrow',login:'fixture',nick:'本機測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db?.raw?.db,null,{timeout:45000});
  const result=await page.evaluate(()=>{
    const Sql=YWVecMemApp.db.raw.db.constructor;
    const AB=globalThis.ArrayBuffer, resize=Object.getOwnPropertyDescriptor(AB.prototype,'resize');
    const check=(ok,why)=>{if(!ok)throw Error(why)};
    const stats={};
    const cases=typeof resize?.value==='function'?['modern','unsupported','blocked','failed','afterImport']:['unsupported'];
    for(const mode of cases){
      let db, parallel, saved, duplicate, attempts=0, resizes=0;
      try{
        // Synchronous, restore the intrinsics before yielding to the app.
        if(mode==='unsupported')Object.defineProperty(AB.prototype,'resize',{configurable:true,value:undefined});
        else Object.defineProperty(AB.prototype,'resize',{...resize,value(size){
          ++resizes;
          if(mode==='failed')throw new RangeError('simulated allocation failure');
          return resize.value.call(this,size);
        }});
        if(mode==='blocked')globalThis.ArrayBuffer=new Proxy(AB,{construct(target,args){
          if(args[1]?.maxByteLength){++attempts;throw new RangeError('simulated reservation failure')}
          return Reflect.construct(target,args);
        }});
        const all=new Set();
        const make=bytes=>{const d=new Sql(bytes);all.add(d);return d};
        const close=d=>{d.close();all.delete(d)};
        const cell=(d,sql)=>d.exec(sql)[0]?.values[0]?.[0];
        const verify=(d,n)=>{
          check(cell(d,'PRAGMA integrity_check')==='ok','integrity '+mode);
          check(cell(d,'SELECT count(*) FROM docs')===n,'count '+mode);
          check(cell(d,"SELECT count(*) FROM docs WHERE body != printf('%06d',n) || replace(hex(zeroblob(8192)), '00','字') || '舟'")===0,'content '+mode);
          check(cell(d,"SELECT sum(n) FROM docs")===n*(n+1)/2,'ids '+mode);
          check(cell(d,"SELECT count(*) FROM docs WHERE hex(bytes) != hex(zeroblob(960+n))")===0,'binary '+mode);
        };
        const fill=(d,from,to)=>d.exec("WITH RECURSIVE seq(i) AS (SELECT "+from+" UNION ALL SELECT i+1 FROM seq WHERE i<"+to+
          ") INSERT INTO docs SELECT i,printf('%06d',i)||replace(hex(zeroblob(8192)), '00','字')||'舟',zeroblob(960+i) FROM seq");
        db=make();
        db.exec("PRAGMA cache_size=24; CREATE TABLE docs(n INTEGER PRIMARY KEY, body TEXT, bytes BLOB);");
        fill(db,1,224);
        saved=db.export();
        const source=saved.slice();
        parallel=make(source);
        if(mode==='afterImport'){
          close(db);
          db=make(source);
        }
        const length=saved.length;
        db.exec('PRAGMA cache_size=24; BEGIN');
        fill(db,225,460);
        db.exec('SAVEPOINT trial');
        fill(db,461,505);
        db.exec('ROLLBACK TO trial; RELEASE trial; ROLLBACK');
        verify(db,224);
        db.exec('BEGIN');
        fill(db,225,430);
        db.exec('COMMIT');
        verify(db,430);
        verify(parallel,224);
        const expanded=db.export();
        check(saved.length===length && source.length===length && source.every((v,i)=>saved[i]===v),'detached or mutated input');
        check(expanded.length===cell(db,'PRAGMA page_size')*cell(db,'PRAGMA page_count'),'unused capacity escaped');
        check(expanded.length>length && expanded.buffer.resizable!==true,'expected independent fixed length snapshot');
        duplicate=make(expanded);
        verify(duplicate,430);
        db.exec("DELETE FROM docs WHERE n>20; VACUUM");
        check(db.export().length<length,'truncate');
        fill(db,21,245);
        verify(db,245);
        verify(duplicate,430);
        if(mode==='blocked')check(attempts===1 && resizes===0,'reservation fallback unused');
        if(mode==='failed')check(resizes===1,'repeated failed resize '+resizes);
        if(mode==='modern'||mode==='afterImport')check(resizes>=1,'resize path unused '+mode);
        stats[mode]={before:length,expanded:expanded.length,resizes,attempts};
        for(const d of all)d.close();
      }finally{
        globalThis.ArrayBuffer=AB;
        if(resize)Object.defineProperty(AB.prototype,'resize',resize);
        else delete AB.prototype.resize;
      }
    }
    return stats;
  });
  console.log('SQLite allocation',result);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
