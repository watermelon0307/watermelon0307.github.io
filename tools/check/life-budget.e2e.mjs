// Instrument the local database while the actual desktop and life services run.
// Never store note text, portraits or wallet details in a benchmark report.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const avatar="data:image/png;base64,"+"A".repeat(8192);
    const lorem="只有這個角色知道的設定".repeat(120);
    db.tx(()=>{
      for(let i=0;i<242;i++){
        const kind=i===0?'npc':i===1?'official':'custom';
        const data=JSON.stringify({birthday:i===1?' 2024/02/29 ':'2024-02-29',persona:lorem,
          anniversaries:i===1?[null,{date:'2022-02-28',label:'第一次合奏'}]:[]});
        db.run("INSERT INTO characters(id,name,kind,data,avatar,pinned,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
          'day'+i,'日程 '+i,kind,data,avatar,i===0?10:0,10000+i,10000+i);
      }
    });
    const shape=async path=>{
      const cost={rows:0,portraits:0,profiles:0,tx:0};
      const saved=[];
      for(const verb of ['get','all']){
        const method=db[verb];
        db[verb]=function(sql,...params){
          const result=method.call(this,sql,...params);
          if(window.dailyMeasurement!==path.split('?')[0])return result;
          if(/\bFROM\s+characters\b/i.test(sql)){
            for(const row of Array.isArray(result)?result:result?[result]:[]){
              cost.rows++;
              if(row.avatar===avatar)cost.portraits++;
              if(Object.values(row).some(v=>typeof v==='string'&&v.includes(lorem)))cost.profiles++;
            }
          }
          if(/\bFROM\s+wallet_tx\b/i.test(sql))cost.tx++;
          return result;
        };
        saved.push(()=>{db[verb]=method});
      }
      try{
        const res=await fetch('/api/life/'+path);
        if(!res.ok)throw Error('HTTP '+res.status);
        return {body:await res.json(),cost};
      }finally{for(const restore of saved)restore()}
    };
    db.run("UPDATE characters SET pinned=1 WHERE id='day1'");
    const first=await shape('today');
    const days=await shape('days');
    const dateRange='calendar?from=2027-02-28&to=2027-02-28&src=birthday,anniversary';
    const agenda=await shape(dateRange+'&limit=10');
    const exact=await shape(dateRange+'&char=day1');
    const clock=await shape('calendar?from=2027-02-28&to=2027-02-28&src=plan&char=day1');
    const resident=await shape(dateRange+'&char=day0');
    const count=await shape(dateRange+'&summary=total');
    const saved=db.get("SELECT avatar,data FROM characters WHERE id='day1'");
    const wallet=await shape('wallet');
    const listed=wallet.body.characters.filter(c=>c.id.startsWith('day'));
    const privateFree=!JSON.stringify(first.body).includes(lorem)&&!JSON.stringify(days.body).includes(avatar);
    const cases=[];
    for(const pin of [0,3,1,0]){
      db.run("UPDATE characters SET pinned=? WHERE id='day1'",pin);
      db.run("UPDATE characters SET pinned=? WHERE id='day45'",pin===3?1:pin);
      const all=db.all("SELECT id,pinned,kind FROM characters WHERE kind<>'npc' ORDER BY pinned DESC,kind='official',created_at");
      const ref=(all.find(r=>r.pinned)||all.find(r=>r.kind!=='official')||all[0])?.id||null;
      const next=await shape('today');
      cases.push(next.body.careTarget===ref);
    }
    return {
      today:first.cost,days:days.cost,wallet:wallet.cost,listed:listed.length,
      agenda:agenda.cost,exact:exact.cost,clock:clock.cost,resident:resident.cost,count:count.cost,
      named:agenda.body.items.every(x=>!x.char?.startsWith('day')||x.charName==='日程 '+x.char.slice(3)),
      preserved:saved.avatar===avatar&&JSON.parse(saved.data).persona===lorem,
      leap:exact.body.items.map(x=>[x.src,x.date,x.charName,x.title]),
      explicit:resident.body.items[0]?.char==='day0',
      matches:count.body.total>=242&&count.body.total===agenda.body.total&&agenda.body.items.length===10,
      dates:days.body.items.filter(day=>day.key.startsWith('birthday:day')).length,
      selected:first.body.careTarget==='day1',caseOrder:cases.every(Boolean),privateFree,
      summary:first.body.wallet===wallet.body.user&&JSON.stringify(first.body.walletCurrency)===JSON.stringify(wallet.body.currency),
      intact:listed[0].id==='day1'&&listed.every(c=>c.avatar===avatar&&c.wallet===200&&!('data' in c)),
      model:sim.calls
    };
  });
  console.log('life reads',JSON.stringify(report));
  assert.equal(report.listed,241);
  assert.equal(report.dates,241);
  assert.equal(report.days.rows,241);
  assert.ok(report.selected && report.caseOrder && report.summary && report.intact && report.privateFree);
  assert.equal(report.model,0);
  assert.deepEqual(report.today,{rows:1,portraits:0,profiles:0,tx:0});
  assert.ok(report.matches && report.named && report.preserved && report.explicit);
  assert.deepEqual(report.leap,[
    ['anniversary','2027-02-28','日程 1','第一次合奏'],
    ['birthday','2027-02-28','日程 1','日程 1 的生日']
  ]);
  for(const read of ['agenda','days','exact','resident','clock','count']){
    assert.equal(report[read].portraits,0,read+' portraits');
    assert.equal(report[read].profiles,0,read+' narratives');
    assert.ok(report[read].rows<=(['exact','resident','clock'].includes(read)?1:report.days.rows),read+' repeated profiles');
  }
  assert.equal(report.wallet.profiles,0);
  assert.equal(report.wallet.portraits,241);
},undefined,async page=>{
  // Observe only synchronous work done by each real handler. The reminder
  // scheduler can scan roles independently while its module is downloading.
  const src=await readFile(new URL('../../yw-life-routes.mjs',import.meta.url),'utf8');
  assert.ok(src.includes('export function create('));
  const body=src.replace('export function create(', 'function realCreate(')+`
export function create(...args) {
  const handlers=realCreate(...args);
  for (const name of ['today','days','wallet','calendar']) {
    const key='get_life_'+name, handler=handlers[key];
    handlers[key]=(...args)=>{
      window.dailyMeasurement=name;
      try { return handler(...args); }
      finally { window.dailyMeasurement=null; }
    };
  }
  return handlers;
}`;
  await page.route('**/yw-life-routes.mjs*',route=>route.fulfill({status:200,contentType:'text/javascript',body}));
});
console.log('✓ 今日摘要只選一個角色代號，生日和紀念日不讀頭像或長文，錢包保留頭像和正確餘額。');
