// Real direct history, including rows outside the virtualized screen.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {makeRooms} from '../check/vn-fixture.mjs';

const count=144;
await withAngel(async page=>{
  const {open,move}=await makeRooms(page);
  await page.evaluate(async count=>{
    const {db}=YWVecMemApp;
    const at=Date.now()-5*60*1000;
    db.tx(()=>{
      for(let i=0;i<count;i++)db.run(
        "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'direct1',?,'text',?,'{}',?)",
        'm_select'+i,i%2?'user':'islet','一起選取第 '+i+' 則',at+i*1000);
    });
    await __yuwenLocal.flush();
  },count);
  const f=await open(false);
  await move(f,false,1);
  await f.waitForFunction(()=>WOS.instance()?.__xops && WOS.instance().__xmApi);
  await f.evaluate(async n=>{
    const I=WOS.instance(), key=I.state.who;
    const messages=()=>I.state.threads[key];
    window.rowId=i=>String(messages().find(m=>m.sid==='m_select'+i).id);
    window.alignRow=(i,block)=>{
      WOS.chatScroll?.release();
      const id=CSS.escape(rowId(i));
      const row=document.querySelector('#msglist [data-xmid="'+id+'"],#msglist [data-window-mid="'+id+'"]');
      if(!row)throw Error('Missing row '+i);
      row.scrollIntoView({block,behavior:'instant'});
    };
    for(let i=0;i<15 && messages().length<n;i++)await I.__loadOlder(key);
    if(messages().length!==n)throw Error('Expected '+n+' rows, got '+messages().length);
  },count);
  await f.waitForFunction(()=>document.querySelectorAll('#msglist .cr-row').length>=100);
  const align=async(i,block)=>f.evaluate(([i,b])=>alignRow(i,b),[i,block]);
  const selected=()=>f.evaluate(()=>Number(document.querySelector('.xo-bar .xo-bhd i')?.textContent||0));
  const action=f.locator('.xo-reach');
  const ready=up=>f.waitForFunction(up=>{
    const el=document.querySelector('.xo-reach'),bar=document.querySelector('.xo-bar');
    if(!el||el.classList.contains('up')!==up)return false;
    const box=el.getBoundingClientRect();
    const gap=up?box.top-document.getElementById('msglist').getBoundingClientRect().top:
      bar.getBoundingClientRect().top-box.bottom;
    return box.height>=40 && gap>=0 && gap<35;
  },up);
  await align(108,'center');
  await f.waitForFunction(()=>document.querySelector('#msglist [data-xmid="'+rowId(108)+'"]'));
  await f.evaluate(()=>{
    const I=WOS.instance(),who=I.state.who;
    I.__xops.multi({who,m:I.__xmApi.msgById(who,rowId(108))});
  });
  assert.equal(await selected(),1);
  await align(42,'start');
  await ready(true);
  // Hold one actual row in the same spacer state as a fast viewport
  // jump. The visible range must not be advertised until it fills in.
  await f.evaluate(()=>{
    const list=document.getElementById('msglist'), box=list.getBoundingClientRect();
    const row=Array.from(list.querySelectorAll(':scope > .cr-row')).find(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=box.top && r.bottom<box.bottom && el.querySelector('[data-xmid]');
    });
    row.dataset.windowMid=row.querySelector('[data-xmid]').dataset.xmid;
    row.dataset.rangePending='1';
    list.dispatchEvent(new Event('scroll'));
  });
  await action.waitFor({state:'detached',timeout:3000});
  await f.evaluate(()=>{
    const row=document.querySelector('[data-range-pending]');
    delete row.dataset.windowMid;
    delete row.dataset.rangePending;
    row.parentNode.dispatchEvent(new Event('scroll'));
  });
  await ready(true);
  const extra=Number((await action.innerText()).match(/\d+/)[0]);
  assert.ok(extra>40 && extra<90);
  await action.click();
  assert.equal(await selected(),1+extra);
  await action.waitFor({state:'detached'});
  await align(143,'end');
  await ready(false);
  const more=Number((await action.innerText()).match(/\d+/)[0]);
  assert.ok(more>10 && more<=35);
  await page.evaluate(()=>{WarmthOS.nav('Settings.dc.html',{});});
  await f.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  assert.equal(await action.count(),0);
  await page.evaluate(()=>WarmthOS.back());
  await f.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'));
  await ready(false);
  assert.equal(await selected(),1+extra);
  console.log('✓ Both ends of a virtual list, resuming selection after a covered chat');

  const measure=await f.evaluate(()=>{
    const root=WOS.root(), query=root.querySelectorAll;
    let scans=0;
    root.querySelectorAll=function(selector){
      if (selector.includes('data-xmid')||selector.includes('xo-sel')) scans++;
      return query.call(this,selector);
    };
    try{
      const start=performance.now();
      const ops=WOS.instance().__xops;
      ops.pickTo(rowId(0));
      ops.pickTo(rowId(143));
      return {scans,ms:Math.round(10*(performance.now()-start))/10};
    }finally{delete root.querySelectorAll;}
  });
  console.log('Select range',JSON.stringify(measure));
  assert.equal(await selected(),count);
  assert.ok(measure.scans<=2,'one pass over mounted cells per range');
  await action.waitFor({state:'detached'});
  await align(40,'center');
  await f.waitForFunction(()=>document.querySelector('#msglist [data-xmid="'+rowId(40)+'"].xo-sel'));
  await f.evaluate(()=>WOS.instance().__xops.toggle(rowId(40)));
  assert.equal(await selected(),count-1);
  assert.equal(await f.evaluate(()=>!!document.querySelector('#msglist [data-xmid="'+rowId(40)+'"].xo-sel')),false);
  await f.evaluate(()=>{
    const I=WOS.instance();
    I.__xops.multi({who:I.state.who,m:I.__xmApi.msgById(I.state.who,rowId(40))});
  });
  assert.equal(await selected(),1);
  assert.equal(await f.locator('.xo-bar').count(),1);
  await move(f,false,2,false);
  await f.locator('.xo-bar').waitFor({state:'detached'});
  assert.equal(await f.locator('.xo-sel,.xo-reach').count(),0);
  assert.deepEqual(await page.evaluate(()=>[sim.calls,YWVecMemApp.db.get("SELECT count(*) n FROM messages WHERE conversation_id='direct1'").n]),[0,count]);
  console.log('✓ One pass per range, stable marks on remount, no duplicate toolbar or cross-room selection');
},{width:390,height:844},page=>page.setDefaultTimeout(35000),{mobileTouch:true});
