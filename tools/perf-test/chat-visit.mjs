import assert from 'node:assert/strict';

export async function verifyVisit(frame,select) {
  await frame.evaluate(()=>{
    const send=WOS.api;
    window.visitProbe={reads:[],settle:()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))};
    WOS.api=async function(path,opts) {
      if (!path.endsWith('/burst') || opts?.body) return send.apply(this,arguments);
      const hit={path,signal:opts?.signal};
      visitProbe.reads.push(hit);
      if (path.includes('/room_3/') && !visitProbe.unavailable) {
        visitProbe.unavailable=true;
        throw Object.assign(Error('暫時讀不到'),{status:503});
      }
      const result=await send.apply(this,arguments);
      if (path.includes('/room_2/')) await new Promise(resolve=>{hit.release=resolve;});
      hit.done=true;
      return result;
    };
  });
  const enter=async n=>{
    await select(frame,n);
    await frame.waitForFunction(()=>{
      const i=WOS.instance();
      return WOS.chatScroll.readyFor(i.state.who) && i.__threadLoaded(i.state.who);
    });
    await frame.evaluate(()=>visitProbe.settle());
  };
  await enter(1);
  const before=await frame.evaluate(async()=>{
    const i=WOS.instance();
    const count=()=>i.renderVals().msgs.filter(v=>v.xlCls==='xm-rise').length;
    const load=count();
    const rows=[...document.querySelectorAll('#msglist>.cr-row:not(.cr-typing)')];
    visitProbe.paint={
      mounted:rows.length,
      replay:rows.filter(row=>getComputedStyle(row).animationName.split(', ').includes('crRowIn')).length
    };
    const added=await i.__loadOlder(i.state.who);
    await visitProbe.settle();
    const old=i.renderVals().msgs.slice(0,added).filter(v=>v.xlCls==='xm-rise').length;
    i.setState({view:'inbox'});
    await visitProbe.settle();
    return {load,old,added};
  });
  await frame.waitForFunction(()=>WOS.instance().state.view==='inbox');
  await enter(1);
  const after=await frame.evaluate(async()=>{
    const i=WOS.instance();
    for(let n=0;n<10;n++)i.renderVals();
    await visitProbe.settle();
    return visitProbe.reads.map(r=>r.path.split('/')[3]);
  });
  console.log('history animation, re-entry reads',before,after);
  assert.equal(before.added,40);
  assert.deepEqual(after,['room_1','room_1'],'returning from the inbox refreshes the same room only once');
  const paint=await frame.evaluate(()=>visitProbe.paint);
  assert.ok(paint.mounted>5);
  assert.equal(paint.replay,0,'loaded rows should not replay the default appearance animation');
  assert.equal(before.load,0,'the initial page should never play arrival animations');
  assert.equal(before.old,0,'history is not an incoming message');
  await enter(2);
  await frame.waitForFunction(()=>!!visitProbe.reads[2]?.release);
  await enter(3);
  await frame.waitForFunction(()=>visitProbe.reads[4]?.done);
  const stop=await frame.evaluate(async()=>{
    const old=visitProbe.reads[2];
    old.release();
    await visitProbe.settle();
    return {stopped:old.signal?.aborted,rooms:visitProbe.reads.map(r=>r.path.split('/')[3])};
  });
  assert.deepEqual(stop,{stopped:true,rooms:['room_1','room_1','room_2','room_3','room_3']});
  console.log('PASS cancel superseded read, delayed response, one retry for service unavailable');
  console.log('PASS same-room resume, coalesced renders, no animations on older pages');
  await frame.waitForFunction(()=>window.YWQuick?.local(true)?.recent?.[0]==='reader_3');
  const changes=await frame.evaluate(()=>{
    const i=WOS.instance(), q=window.YWQuick, original=i.setState;
    const reasons=[];
    const stop=q.on((key,why)=>{if(key===q.KEYS.local)reasons.push(why);});
    let renders=0;
    i.setState=function(){renders++;return original.apply(this,arguments);};
    try{
      const latest=q.local(true).recent;
      const marker={sid:'read_3_120',ts:120};
      q.setLocal({lr:{room_3:marker}});
      q.setLocal({recent:latest.slice(0,2)});
      const navigation=renders;
      q.setLocal({box:['theme'],recent:latest});
      const saved=q.local(true);
      return {navigation,updated:renders>navigation,reasons,last:saved.lr?.room_3?.sid,
        current:saved.recent?.[0],box:saved.box};
    }finally{stop();i.setState=original;}
  });
  console.log('reading position, recent rooms and toolbar',changes);
  assert.deepEqual(changes,{navigation:0,updated:true,reasons:['chat-visit','chat-visit','local'],
    last:'read_3_120',current:'reader_3',box:['theme']});

  const arrival=await frame.evaluate(async()=>{
    const i=WOS.instance(), who=i.state.who, prior=i.state.threads[who], last=prior.at(-1);
    const test=[{...last,id:'arrival_them',sid:'test_them',text:'收到'},
      {...last,id:'arrival_me',sid:'test_me',from:'me',text:'回覆'}];
    const list=document.getElementById('msglist');
    const nodes=()=>test.map(message=>list.querySelector('[data-xmid="'+message.id+'"]')?.closest('.cr-row'));
    // A pair of animation frames alone need not include the scheduled React
    // commit on a busy device. Sample the actual first mount of both rows.
    try {
      return await new Promise((resolve,reject)=>{
        const done=()=>{mo.disconnect();clearTimeout(timeout);};
        const mo=new MutationObserver(()=>{
          const rows=nodes();
          if(rows.some(el=>!el))return;
          done();
          resolve(rows.map(el=>[el.classList.contains('xm-rise'),getComputedStyle(el).animationName]));
        });
        const timeout=setTimeout(()=>{done();reject(new Error('arrival rows did not mount'));},6000);
        mo.observe(list,{childList:true,subtree:true});
        i.setState({threads:{...i.state.threads,[who]:[...prior,...test]}});
      });
    }finally{
      i.setState({threads:{...i.state.threads,[who]:prior}});
    }
  });
  assert.deepEqual(arrival,[[true,'xl-rise'],[true,'xl-fly']]);

}
