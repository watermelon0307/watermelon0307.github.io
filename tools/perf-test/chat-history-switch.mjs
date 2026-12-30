// Hold actual SQLite pages after the read, including responses which ignore
// cancellation. Visiting another chat must not wait for or inherit this page.
import assert from 'node:assert/strict';

export async function historySwitch(frame,select) {
  await frame.evaluate(()=>{
    const request=WOS.api;
    window.pagesPending=[];
    WOS.api=async function(path,options){
      if(!path.includes('/messages?limit=40&before='))return request.apply(this,arguments);
      const row={id:path.split('/')[3],signal:options?.signal};
      const gate=new Promise(resolve=>{row.release=resolve;});
      pagesPending.push(row);
      const result=await request.apply(this,arguments);
      row.ready=true;
      const fail=await gate;
      if(fail)throw Error('舊分頁讀取失敗');
      return result;
    };
  });
  const begin=async(n,count)=>{
    await select(frame,n);
    await frame.waitForFunction(()=>{
      const i=WOS.instance();
      // A cached room may have data before React commits the new list.
      return WOS.chatScroll.readyFor(i.state.who) && i.__threadLoaded(i.state.who) && document.getElementById('msglist')?.scrollHeight>1200;
    });
    const info=await frame.evaluate(()=>{
      const i=WOS.instance(),list=document.getElementById('msglist');
      WOS.chatScroll.release();
      list.scrollTop=48;
      list.dispatchEvent(new Event('scroll'));
      // Duplicate signals and retry taps while that page is already in flight.
      list.dispatchEvent(new Event('scroll'));
      i.__retryOlder();
      return pagesPending.map(p=>p.id);
    });
    console.log('current and requested rooms',n,info);
    assert.equal(info.length,count,'an unrelated pending history read must not block this room');
    assert.equal(info.at(-1),'room_'+n);
    await frame.waitForFunction(k=>pagesPending[k]?.ready,count-1);
  };
  const release=async(index,fail=false)=>frame.evaluate(async([index,fail])=>{
    const request=pagesPending[index];
    request.release(fail);
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    return !!request.signal?.aborted;
  },[index,fail]);
  const visible=async()=>frame.evaluate(()=>{
    const i=WOS.instance(),key=i.state.who,list=i.state.threads[key];
    const tip=document.querySelector('.yw-older');
    return {first:list.find(m=>m.sid)?.sid,count:list.filter(m=>m.sid).length,
      status:i.__threadStatus(key),loading:!!tip && tip.style.opacity==='1' && tip.textContent.includes('正在載入')};
  });
  const waiting=()=>frame.waitForFunction(()=>{
    const tip=document.querySelector('.yw-older');
    return tip?.style.opacity==='1' && tip.textContent.includes('正在載入');
  });
  await begin(1,1);
  await begin(2,2);
  await begin(1,3);
  await waiting();
  const before=await visible();
  assert.equal(before.first,'read_1_91');
  assert.ok(await release(0));
  assert.deepEqual(await visible(),before,'a late success cleared or moved the active page');
  assert.ok(await release(1,true));
  assert.deepEqual(await visible(),before,'a late error replaced the active status');
  await frame.evaluate(()=>WOS.instance().__retryOlder());
  assert.equal(await frame.evaluate(()=>pagesPending.length),3);
  assert.equal(await release(2),false);
  await frame.waitForFunction(()=>{
    const i=WOS.instance(),list=i.state.threads[i.state.who];
    return list.some(m=>m.sid==='read_1_51') && document.querySelector('.yw-older')?.style.opacity==='0';
  });
  const result=await frame.evaluate(()=>{
    const i=WOS.instance(),list=i.state.threads[i.state.who].map(m=>m.sid).filter(Boolean);
    return {unique:new Set(list).size===list.length,isolated:list.every(id=>id.startsWith('read_1_')),
      second:i.__threadStatus(i.__live.keyOfConv.room_2),active:i.__threadStatus(i.state.who)};
  });
  assert.deepEqual(result,{unique:true,isolated:true,second:'',active:''});
  // A real failure in the current room stays recoverable. The hidden
  // indicator must not keep a focusable retry button after recovery.
  await begin(3,4);
  assert.equal(await release(3,true),false);
  const retry=frame.locator('.yw-older button');
  await retry.waitFor();
  assert.equal((await visible()).status,'older');
  await retry.click();
  await frame.waitForFunction(()=>pagesPending.length===5 && pagesPending[4].ready);
  assert.equal(await retry.count(),0);
  assert.equal(await release(4),false);
  await frame.waitForFunction(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].some(m=>m.sid==='read_3_51') && !i.__threadStatus(i.state.who);
  });
  assert.equal(await retry.count(),0);
  console.log('PASS independent history queues, same-room return, delayed success/error, no duplicate messages');
  // A second activation can arrive via a pinned tab or a shortcut while
  // the reader is typing. It must not become a "clear the draft" action.
  const field=frame.locator('#draft');
  await field.fill('還在輸入，請先保留。');
  const same=await frame.evaluate(async()=>{
    const i=WOS.instance(), k=i.state.who;
    const text=i.state.draft;
    const room=i.__viewingConv();
    const saved=()=>WOS.draftStore('direct',4000).get(room);
    const before=saved()===text && text==='還在輸入，請先保留。';
    i.setState({replyTo:{text:'要引用的上一句',who:'自己'}});
    const api=WOS.api, read='/api/conversations/'+encodeURIComponent(room)+'/read';
    let repeats=0;
    WOS.api=function(path){ if(path===read) ++repeats;return api.apply(this,arguments); };
    try {
      i.openChat(k);
      i.openChat(k);
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
      return [before,room,i.state.draft===text,document.getElementById('draft').value===text,
        saved()===text,i.state.replyTo?.text==='要引用的上一句',repeats];
    } finally {WOS.api=api;}
  });
  assert.deepEqual(same,[true,'room_3',true,true,true,true,0]);
  await select(frame,1);
  assert.equal(await field.inputValue(),'');
  await select(frame,3);
  assert.equal(await field.inputValue(),'還在輸入，請先保留。');
  await field.fill('');
  assert.equal(await frame.evaluate(()=>WOS.draftStore('direct',4000).get('room_3')),'');
  console.log('PASS repeat open keeps the composer and reply, genuine edits and room changes still work');
}
