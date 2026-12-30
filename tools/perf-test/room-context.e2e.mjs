// Exercise the real room, style, emotion and energy reducers. The comparison
// below runs the complete catalog path on the same synthetic save, with no
// dependence on external assets, requests or wall clock time.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from '../check/angel-fixture.mjs';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const marker='e.scheduler.start(5e3)';
assert.equal(source.split(marker).length,2);
const body=source.replace(marker,
  'window.testHouse={BDA,EDA,Dr,GS,yc,ZJ,wc,KJ,Sn,_yA,Pm}');
await withAngel(async page=>{
  const results=await page.evaluate(()=>{
    const e=YWVecMemApp,{db}=e;
    const {BDA,EDA,Dr,GS,yc,ZJ,wc,KJ,Sn,_yA,Pm}=testHouse;
    const who='reader';
    angelAdd(who);
    angelAdd('writer');
    const add=(key,item,from,to,slot='floor',name=item,created=8)=>db.run(
      'INSERT INTO inventory(id,item,from_id,to_id,created_at,data) VALUES(?,?,?,?,?,?)',
      key,item,from,to,created,JSON.stringify({name,homeSlot:slot}));
    db.tx(()=>{
      const large='x'.repeat(1024);
      db.run("WITH RECURSIVE series(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM series WHERE i<4096) "+
        "INSERT INTO inventory(id,item,from_id,to_id,created_at,data) "+
        "SELECT 'other-'||i,'book-'||i,'user','writer',i,json_object('image',?,'name','不相關','homeSlot','table') FROM series",large);
      // Same item id, different actors, source, time and labels. Keep
      // the original name at a tie, with gift source precedence unchanged.
      add('f0','lamp','writer','user','wall','PRIVATE_ITEM',1);
      add('f1','lamp','user','user','wall','微光');
      add('f2','lamp','user',who,'wall','送出');
      add('f3','lamp',who,'user','wall','回禮');
      add('f4','window','user',who,'window','花窗');
      add('f5','mug','user','user','table','馬克杯');
      add('f6','note','user',who,'note','不能擺放');
      add('f7','a:b?','user',who,'floor','地毯');
      add('f8','plant',who,'writer','table','PRIVATE_FLOWER');
    });
    let reads=0,rows=0;
    const all=db.all;
    db.all=function(sql,...values){
      const result=all.call(this,sql,...values);
      if(/\bFROM inventory\b/i.test(sql)){++reads;rows+=result.length;}
      return result;
    };
    const same=(a,b,reason)=>{
      if(JSON.stringify(a)!==JSON.stringify(b))throw Error('room context mismatch '+reason);
    };
    const cases=[];
    const snapshot=()=>db.get('SELECT total_changes() n').n;
    function check(label){
      reads=rows=0;
      const start=snapshot(),at=performance.now();
      const first=BDA(e,who),second=EDA(e,who);
      const took=+(performance.now()-at).toFixed(1);
      const sample={label,took,reads,rows};
      if(snapshot()!==start)throw Error('read-only context persisted room data');
      const room=Dr(e,who,false);
      const def=wc();
      // Compare against migration using the full, decorated catalog.
      if(!db.getSetting(Pm(who),null)) {
        const placed=db.getSetting('home:'+who,[]).map(f=>f.id);
        same(room.furniture,_yA({base:def.base,placed,layout:KJ(e,who),
          catalog:Object.fromEntries(yc(e,who)),room:def.room,grid:Sn(e).grid,now:e.now().getTime()}),label);
      }
      const catalog=yc(e,who,room.furniture);
      const full=GS(e,who,room,catalog);
      same(GS(e,who,room),full,label);
      same(first,full.bonus.emotionRecoverMul,label);
      const energy=Sn(e).warmth;
      same(second,full.warmth.total>=energy.energyBonusAt?1+energy.energyRecoverBonus:1,label);
      cases.push(sample);
      return room;
    }
    check('untouched');
    db.setSetting('home:'+who,[{id:'gift:lamp'},{id:'gift:mug'},{id:'gift:a:b?'},{id:'gift:not-owned'}]);
    const migrated=check('legacy');
    const borrowed=migrated.furniture.find(x=>x.key==='gift:lamp');
    if(!borrowed||borrowed.source!=='ta'||migrated.furniture.some(x=>x.key==='gift:not-owned'))
      throw Error('placement or provenance');
    // Stale historical items must keep their fallback style. Add all
    // supported models as well as a known key missing from the inventory.
    const extra=[...Object.keys(wc().gifts||{}),'missing-item'];
    for(const item of extra)migrated.furniture.push({key:'gift:'+item,room:'living',source:'own'});
    db.setSetting(Pm(who),migrated);
    check('saved');
    reads=rows=0;
    const visible=ZJ(e,who).filter(x=>x.gift).map(x=>[x.id,x.name,x.gift]);
    const full={reads,rows};
    add('f9','lamp','user',who,'floor','新名字',2);
    const fresh=ZJ(e,who).find(x=>x.id==='gift:lamp');
    return {cases,visible,full,fresh:fresh?.name,models:extra.length,calls:sim.calls};
  });
  console.log('Room context',JSON.stringify(results));
  assert.deepEqual(results.visible,[['gift:lamp','微光','ta'],['gift:window','花窗','you'],
    ['gift:mug','馬克杯','own'],['gift:a:b?','地毯','you']]);
  assert.equal(results.fresh,'新名字');
  assert.equal(results.calls,0);
  assert.deepEqual(results.cases.map(v=>v.rows),[0,10,0]);
  assert.deepEqual(results.cases.map(v=>v.reads),[0,2,0]);
  assert.equal(results.full.rows,7);
},undefined,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
