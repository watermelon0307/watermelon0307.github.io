import assert from 'node:assert/strict';
import {start} from '../look-test/rig.mjs';

const rig=await start();
try {
  const m=await rig.chatWith(0);
  await m.waitForFunction(()=>window.YWQuickChat && window.YWQL && window.WXM?.kit);
  await m.evaluate(([one,two])=>{
    document.querySelector('.xm-banner [data-ban="x"]')?.click();
    const Q=YWQuick, {chars,cfg}=Q.KEYS;
    const book={[one]:{rk:'一號',grp:'收藏'},[two]:{rk:'二號',grp:'OC'}};
    for(let i=0;i<119;i++)book['extra_'+i]={grp:'收藏',rk:'測試角色 '+i,sig:{t:'原來的簽名 '+i,lock:true}};
    localStorage.setItem(chars,JSON.stringify(book));
    window.desk={book,one,two,writes:0,notifications:0,cfg:0};
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k===chars)desk.writes++;
      if(k===cfg)desk.cfg++;
      if(k===desk.block)throw new DOMException('full','QuotaExceededError');
      return set.call(this,k,v);
    };
    Q.on(k=>{if(k===chars)desk.notifications++;});
    YWQL.groups();
  },rig.ids.map(x=>x.id));
  const change=async(value,i=0)=>m.evaluate(({value,i})=>{
    const Q=YWQuick;
    const input=document.querySelector('.yq-s.in [data-f="n"][data-v="'+i+'"]');
    desk.writes=desk.notifications=desk.cfg=0;
    const start=performance.now();
    input.value=value;
    input.dispatchEvent(new Event('change',{bubbles:true}));
    return {ms:Math.round((performance.now()-start)*10)/10,chars:desk.writes,cfg:desk.cfg,notifications:desk.notifications,
      changed:Object.values(Q.chars()).filter(c=>c.grp===value).length,
      group:Q.groups()[i][0],top:Q.char(desk.one),other:Q.char(desk.two)};
  },{value,i});
  const wait=selector=>m.locator('.yq-s.in '+selector).first().waitFor();
  await wait('[data-f="n"]');
  await m.evaluate(()=>desk.block=YWQuick.KEYS.cfg);
  const denied=await change('寫入失敗');
  assert.equal(denied.changed,0);
  assert.equal(denied.notifications,0);
  assert.equal(denied.group,'收藏');
  assert.equal(denied.top.grp,'收藏');
  await m.evaluate(()=>desk.block=null);
  const before=await change('圖書館');
  console.log('120 characters, rename',before);
  assert.equal(before.changed,120);
  assert.equal(before.chars,1,'rewrite the shared character book once');
  assert.equal(before.notifications,1);
  assert.equal(before.cfg,1);
  assert.deepEqual(before.top,{rk:'一號',grp:'圖書館'});
  assert.deepEqual(before.other,{rk:'二號',grp:'OC'});
  assert.equal(before.group,'圖書館');
  const revert=()=>m.evaluate(()=>{
    const q=YWQuick;
    q.setChar(desk.one,{rk:'保留另一個修改'});
    return !!q.undo() && q.groups()[0][0]==='收藏' && q.char(desk.one).grp==='收藏' &&
      q.char(desk.one).rk==='保留另一個修改' && q.char('extra_51').sig.lock;
  });
  assert.ok(await revert(),'undo should restore everyone without replacing unrelated fields');
  await m.evaluate(()=>{YWQuick.sheets().forEach(s=>s.close());});
  await m.locator('.yq-s').waitFor({state:'detached'});
  await m.evaluate(()=>YWQL.batch());
  const tap=selector=>m.locator('.yq-s.in '+selector).first().click({timeout:7000});
  await tap('[data-q="all"]');
  await tap('[data-q="grp"]');
  await wait('[data-q="g"]');
  await m.evaluate(()=>{desk.writes=desk.notifications=0;desk.block=YWQuick.KEYS.chars;});
  await tap('[data-q="g"][data-v="學習助手"]');
  assert.ok(await m.locator('.yq-s.in [data-q="g"]').first().isVisible());
  assert.deepEqual(await m.evaluate(()=>[YWQuick.char(desk.one).grp,YWQuick.char(desk.two).grp]),['收藏','OC']);
  await m.evaluate(()=>{desk.block=null;desk.writes=0;});
  await tap('[data-q="g"][data-v="學習助手"]');
  assert.deepEqual(await m.evaluate(()=>[desk.writes,desk.notifications,YWQuick.char(desk.one).grp,YWQuick.char(desk.two).grp]),
    [1,1,'學習助手','學習助手']);
  assert.deepEqual(await m.evaluate(()=>{YWQuick.undo();return [YWQuick.char(desk.one).grp,YWQuick.char(desk.two).grp];}),['收藏','OC']);
  console.log('PASS group rename and undo preserve fields, retry and roll back rejected writes, real inbox selection');
} finally { await rig.close(); }
