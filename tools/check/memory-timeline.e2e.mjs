// Real memory hall and database. Count date bucketing, not machine-dependent
// milliseconds. A repeated view must only format the visible page.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(55000);
  const total=6400;
  await page.evaluate(n=>{
    const {db}=YWVecMemApp, start=new Date(2026,10,13,10).getTime();
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('archive','custom','檔案',?,?,?)",
      JSON.stringify({proactiveOff:true}),start,start);
    db.tx(()=>{
      for(let i=0;i<n;i++){
        const at=new Date(2026,10-Math.floor(i/100),13,10,0,0,999-i%100).getTime();
        const content=i?'第 '+i+' 筆':('長'.repeat(510)+'👩‍🔬'+'文'.repeat(600)+'最後一句');
        db.run("INSERT INTO memories(id,character_id,kind,content,importance,source,created_at) VALUES(?,'archive','event',?,3,'user',?)",
          'entry'+i,content,at);
      }
    });
    sessionStorage.setItem('warmth.memory.char','archive');
    WarmthOS.nav('Memory.html',{});
  },total);
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Memory"]'));
  const hall=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await hall.waitForFunction(()=>window.MM?.S.cid==='archive' && !MM.S.loading);
  assert.equal(await hall.evaluate(()=>MM.S.active.length),total);
  const result=await hall.evaluate(()=>{
    const Native=Date;
    let work=0,sorts=0,reads=0;
    const order=Array.prototype.sort,get=Storage.prototype.getItem;
    window.Date=new Proxy(Native,{construct(t,args){if(typeof args[0]==='number')work++;return new t(...args);}});
    Array.prototype.sort=function(...args){if(this.length>=6400)sorts++;return order.apply(this,args);};
    Storage.prototype.getItem=function(k){if(k==='warmth.mem.meta.archive')reads++;return get.call(this,k);};
    const mark=action=>{
      work=sorts=reads=0;
      const begin=performance.now();
      action();
      return {work,sorts,reads,ms:Math.round(performance.now()-begin),
        rows:document.querySelectorAll('.mm-tl [data-m=mem]').length,
        first:document.querySelector('.mm-tl [data-m=mem]')?.dataset.id};
    };
    try {
      const draw=()=>MM.render();
      const go=sel=>document.querySelector(sel).click();
      const open=mark(()=>MM.go('time'));
      const repeat=mark(draw);
      const later=mark(()=>go('[data-m=tlsel]:nth-child(2)'));
      const previous=mark(()=>go('[data-m=tlsel]:first-child'));
      const year=mark(()=>go('[data-m=tl][data-v=year]'));
      const second=mark(draw);
      const month=mark(()=>go('[data-m=tl][data-v=month]'));
      return {open,repeat,later,previous,year,second,month};
    } finally {
      window.Date=Native;
      Array.prototype.sort=order;Storage.prototype.getItem=get;
    }
  });
  console.log('timeline',JSON.stringify(result));
  for(const [key,read] of Object.entries(result)){
    assert.equal(read.rows,24,key);
    assert.equal(read.first,key==='later'?'entry100':'entry0',key);
    assert.equal(read.sorts,key==='open'?1:0,key);
    assert.ok(read.reads<=1,key);
    if(['repeat','later','previous','second'].includes(key))assert.ok(read.work<200,key);
  }
  const selected=hall.locator('[data-m=tlsel][aria-selected=true]');
  await hall.evaluate(()=>window.film=document.querySelector('.mm-film'));
  const first=()=>hall.locator('.mm-tl [data-m=mem]').first().getAttribute('data-id');
  await selected.press('ArrowRight');
  assert.equal(await first(),'entry100');
  assert.ok(await selected.evaluate(n=>n===document.activeElement && n.tabIndex===0 &&
    n.parentElement===window.film && n.parentElement.querySelectorAll('[tabindex="0"]').length===1));
  await selected.press('End');
  assert.equal(await first(),'entry2300');
  await selected.press('Home');
  assert.equal(await first(),'entry0');
  const byPage=(key,n)=>hall.locator('[data-m='+key+'][data-v="'+n+'"]').first();
  await byPage('time-page',1).click();
  assert.equal(await first(),'entry24');
  assert.equal(await hall.evaluate(()=>document.querySelector('.mm-film')===window.film),true);
  await byPage('period-page',1).click();
  assert.equal(await first(),'entry2400');
  await byPage('period-page',0).click();
  assert.equal(await first(),'entry0');
  const long=hall.locator('.mm-tl [data-id=entry0]');
  assert.equal(await long.locator('.ct').textContent(),'長'.repeat(510)+'…');
  await long.click();
  await hall.locator('#msheet [data-m=card]').waitFor();
  assert.equal(await hall.locator('#msheet .mm-big').textContent(),'長'.repeat(510)+'👩‍🔬'+'文'.repeat(600)+'最後一句');
  await hall.locator('#msheet .mm-pull').click();
  await hall.locator('.mm-sheet').waitFor({state:'detached'});
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    db.run("UPDATE memories SET created_at=?,content='已調整' WHERE id='entry100'",
      new Date(2026,10,28).getTime());
    bus.publish({type:'memory_change',characterId:'archive'});
  });
  await hall.waitForFunction(()=>document.querySelector('.mm-tl [data-m=mem]')?.dataset.id==='entry100');
  assert.match(await hall.locator('.mm-tl [data-m=mem]').first().textContent(),/已調整/);
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  await hall.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await hall.evaluate(()=>MM.render());
  assert.equal(await hall.locator('.mm-tl [data-m=mem]').first().getAttribute('data-id'),'entry100');
  console.log('✓ 64 months, full detail, revision changes and reentry');
},{width:390,height:844});
