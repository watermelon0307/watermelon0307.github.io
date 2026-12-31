import assert from 'node:assert/strict';
import {smsFixture} from './sms-fixture.mjs';

await smsFixture(16,async ({launch})=>{
  const f=await launch('Messages');
  const read=fn=>f.evaluate(fn);
  const reload=async (ok=true)=>{
    await Promise.all([f.waitForNavigation({waitUntil:'domcontentloaded'}),f.evaluate(()=>location.reload())]);
    if (ok) await f.waitForFunction(()=>!!window.WOS?.instance()?.state.data?.convs?.ctester0 && !WOS.instance()._rosterPending);
    else await f.locator('.sms-issue').waitFor();
  };
  const issue=async why=>{
    await f.locator('.sms-issue').waitFor();
    assert.equal(await read(()=>WOS.instance().state.saveIssue),why);
  };
  const data=await read(()=>{
    const s=window.sms=WOS.instance();
    s.cfgSet('npc',0);
    s.saveNow();
    const raw=window.last=localStorage.getItem('warmth.msg');
    const get=s.ls.bind(s), take=get();
    window.restoreStorage=()=>s.ls=get;
    s.ls=()=>({getItem:key=>take.getItem(key),setItem(){throw new DOMException('full','QuotaExceededError')}});
    s.open('ctester0');
    s.kbPut('暫留草稿',4);
    if(s.saveNow() || !s._dirty)throw Error('expected blocked write');
    return [localStorage.getItem('warmth.msg')===raw,s.conv().draft];
  });
  assert.deepEqual(data,[true,'暫留草稿']);
  await issue('failed');
  await read(()=>restoreStorage());
  await f.getByText('重試儲存',{exact:true}).tap();
  await f.locator('.sms-issue').waitFor({state:'detached'});
  assert.equal(await read(()=>JSON.parse(localStorage.getItem('warmth.msg')).convs.ctester0.draft),'暫留草稿');
  await read(()=>{
    const s=WOS.instance();
    const d=JSON.parse(localStorage.getItem('warmth.msg'));
    d.convs.ctester0.draft='另一視窗';
    s.kbPut('本地未存',4);
    localStorage.setItem('warmth.msg',JSON.stringify(d));
    window.dispatchEvent(new CustomEvent('wos:closing'));
  });
  await issue('changed');
  await f.waitForTimeout(420);
  assert.deepEqual(await read(()=>[JSON.parse(localStorage.getItem('warmth.msg')).convs.ctester0.draft,WOS.instance().conv().draft]),['另一視窗','本地未存']);
  const asFile=async()=>{
    await read(()=>{
      // Inspect the real Blob at the local download boundary, never use
      // a network URL or surface these test contents in a log.
      const orig=URL.createObjectURL;
      URL.createObjectURL=function(b){window.copy=b;return orig.call(URL,b)};
      HTMLAnchorElement.prototype.click=function(){window.saved=this.download};
    });
    await f.getByText('另存副本',{exact:true}).tap();
    await f.waitForFunction(()=>window.saved?.startsWith('warmth-sms-'));
    return await read(()=>window.copy.text());
  };
  assert.equal(JSON.parse(await asFile()).convs.ctester0.draft,'本地未存');
  await reload();
  const well=await read(()=>localStorage.getItem('warmth.msg'));
  for(const bad of ['{','null','', '{"v":2,"convs":{}}', '{"v":1,"convs":{"a":{"msgs":[null]}}}',
    '{"v":1,"convs":{"b":{"msgs":[{"id":1,"at":0},{"id":1,"at":2}]}}}']){
    await read(()=>WOS.instance().saveNow());
    await f.evaluate(raw=>localStorage.setItem('warmth.msg',raw),bad);
    await reload(false);
    await issue('invalid');
    await f.waitForTimeout(330);
    assert.equal(await read(()=>localStorage.getItem('warmth.msg')),bad);
    assert.equal(await asFile(),bad);
    assert.equal(await f.locator('#llist, #mlist').count(),0);
  }
  await f.evaluate(raw=>localStorage.setItem('warmth.msg',raw),well);
  await reload();
  const result=await read(async()=>{
    const inst=WOS.instance();
    const start=!!inst._clk && !!inst._eng;
    window.dispatchEvent(new CustomEvent('wos:cover'));
    const off=!inst._clk && !inst._eng;
    window.dispatchEvent(new CustomEvent('wos:uncover'));
    const again=!!inst._clk && !!inst._eng;
    const raw=localStorage.getItem('warmth.msg');
    inst.open('ctester0');
    inst.kbPut('換帳號前',4);
    top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'sms-other'}}));
    await new Promise(resolve=>setTimeout(resolve,500));
    return [start,off,again,!!inst._retired,!inst.state.data,raw===localStorage.getItem('warmth.msg')];
  });
  assert.deepEqual(result,[true,true,true,true,true,true]);
  console.log('PASS storage refused, copy, retry, conflict, six invalid snapshots, old-owner retirement, idle clocks');

});
