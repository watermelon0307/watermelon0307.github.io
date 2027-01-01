// Local SQLite and application service. No remote provider, cloud or user accounts.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const now=sim.now=new Date(2026,9,17,16,0).getTime(), start=new Date(2026,9,1).getTime(), end=new Date(2026,10,1).getTime();
    const image='data:image/png;base64,'+'A'.repeat(64000);
    db.tx(()=>{
      function add(id,at,amount,kind='bill',cat='其他',src='manual',meta='{}'){
        db.run('INSERT INTO pay_tx(id,at,amount,kind,title,cat,src,meta) VALUES(?,?,?,?,?,?,?,?)',
          id,at,amount,kind,'流水 '+id,cat,src,meta);
      }
      add('previous',start-1,-7777);
      add('outside',end,5555);
      add('start',start,4);
      for(let i=0;i<1200;i++)add('r'+i,now,-1);
      add('opening',now,4000,'pay_init');
      add('card',now,-41,'bill','其他','card');
      add('bad-json',now,-3.75,'bill','交通','manual','not-json');
      add('last',end-1,-2.5,'bill','交通','manual',JSON.stringify({img:image,refunded:true}));
    });
    const queries=[];
    async function data(path){
      const response=await fetch('/api/pay'+(path.startsWith('?')?'':'/')+path);
      if(!response.ok) throw Error('failed '+response.status);
      if(!/no-store/.test(response.headers.get('cache-control')||''))throw Error('cacheable ledger');
      return response.json();
    }
    const summary=await data('?view=summary'), list='ledger?month=2026-10';
    const get=db.all;
    db.all=function(sql,...args){
      if(sql.startsWith('WITH days(day,')||sql.includes('t.rowid) < ')) {
        const plan=get.call(this,'EXPLAIN QUERY PLAN '+sql,...args);
        queries.push(plan.some(r=>r.detail.includes('idx_pay_tx_at')&&r.detail.includes('SEARCH')));
      }
      return get.call(this,sql,...args);
    };
    try{
      const expected=get.call(db,'SELECT id FROM pay_tx WHERE at>=? AND at<? ORDER BY at DESC,rowid DESC',start,end).map(r=>r.id);
      let current=await data(list);
      const first=current, pages=[], maxBytes=[];
      for(let i=0;i<35;i++){
        if(JSON.stringify(current.summary)!==JSON.stringify(first.summary))throw Error('summary changed');
        if(current.tx.length>40||!current.tx.length)throw Error('wrong page size');
        pages.push(current.tx.map(r=>r.id));
        maxBytes.push(JSON.stringify(current).length);
        if(!current.older)break;
        current=await data(list+'&before='+encodeURIComponent(current.older));
      }
      const next=await data(list+'&after='+encodeURIComponent(current.newer));
      const item=await data('receipt?id=last');
      const statuses=await Promise.all(['ledger?month=2026-13',list+'&before=outside',list+'&before=last&after=start',
        list+'&after=missing','receipt?id=missing','receipt?id='].map(p=>fetch('/api/pay/'+p).then(r=>r.status)));
      const original=await data('tx?month=2026-10');
      const empty=await data('ledger?month=2026-02');
      const flags=[...summary.tx,...first.tx].filter(r=>r.id==='last');
      return {count:pages.flat().length,pages:pages.length,
        order:JSON.stringify(pages.flat())===JSON.stringify(expected)&&first.newer===null&&current.older===null,
        back:JSON.stringify(next.tx.map(r=>r.id))===JSON.stringify(pages.at(-2)),
        home:summary.month, totals:first.summary, recent:summary.tx.length, full:original.tx.length,
        receipt:item.id==='last'&&item.img===image&&item.refunded&&flags.length===2&&flags.every(r=>!r.img&&r.hasImage&&r.refunded),
        slim:Math.max(...maxBytes)<20000, statuses, empty:[empty.tx.length,empty.summary.total,empty.older,empty.newer],
        indexed:queries.length>=61&&queries.every(Boolean), ai:sim.calls};
    }finally{db.all=get;}
  });
  console.log('ledger coverage',JSON.stringify(report));
  assert.deepEqual(report.home,{key:'2026-10',income:4,expense:1206.25,cardSpend:41,byCat:{其他:1200,交通:6.25}});
  assert.equal(report.count,1205);
  assert.equal(report.pages,31);
  assert.equal(report.full,1000);
  assert.equal(report.recent,8);
  for (const flag of ['order','back','receipt','slim','indexed']) assert.ok(report[flag],flag);
  assert.deepEqual(report.statuses,[400,409,400,409,404,400]);
  assert.deepEqual(report.empty,[0,0,null,null]);
  assert.deepEqual(report.totals,{income:4,expense:1206.25,total:1205,byCat:{其他:1200,交通:6.25},
    day:{17:1203.75,31:2.5},net:{1:4,17:-1203.75,31:-2.5}});
  assert.equal(report.ai,0);
  console.log('✓ 全月合計、跨日邊界、同時間 1,200 筆、雙向分頁、附件延後讀取與舊版相容');
});
