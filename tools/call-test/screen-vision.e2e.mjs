// Synthetic display and on-device OCR fixtures. No real capture or external requests.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({viewport:{width:900,height:700}});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto('http://localhost/');
  await page.evaluate(()=>{
    window.YWCall={state:{id:'call-a',charId:'actor'}};
    window.YWDevice={privacy:{paused:false}};
    window.ctx={callId:'call-a',characterId:'actor',name:'測試'};
    localStorage.setItem('yw.screen.v1',JSON.stringify({consent:2,glance:{on:true,minutes:10,characterId:'prior',conversationId:'old-room',name:'舊角色'}}));
    const c=window.displayCanvas=document.createElement('canvas');
    c.width=640; c.height=480;
    const gc=c.getContext('2d');
    let fill='navy';
    window.draw=(color=fill)=>{
      fill=color;
      gc.fillStyle=color; gc.fillRect(0,0,640,480);
      gc.fillStyle='white'; gc.fillRect(20,40,180,80);
    };
    draw();
    window.captures=0;
    navigator.mediaDevices.getDisplayMedia=async options=>{
      if (options.audio!==false) throw Error('Unexpected display audio');
      window.captures++;
      const stream=c.captureStream(5);
      window.track=stream.getVideoTracks()[0];
      if (window.pending) await new Promise(r=>window.resume=r);
      setTimeout(()=>draw(),10);
      return stream;
    };
    window.ocr='測試頁面';
    window.reads=0;
    window.Tesseract={createWorker:()=>({recognize:async()=>{
      ++window.reads;
      if (window.hold) await new Promise(r=>window.finish=r);
      return {data:{text:window.ocr,lines:window.rows || [{text:window.ocr,bbox:{x0:20,y0:40,x1:200,y1:120}}]}};
    }})};
    window.sent=[];
    window.fetch=async (url,init)=>{
      window.sent.push([url,init?.body instanceof FormData?'image':init?.body]);
      return Response.json({url:'/image',enabled:true,...window.postId?{id:window.postId}:{}});
    };
  });
  for (const ext of ['js','css']) {
    const path=fileURLToPath(new URL('../../yw-screen.'+ext,import.meta.url));
    if (ext==='js') await page.addScriptTag({path});
    else await page.addStyleTag({path});
  }
  const run=fn=>page.evaluate(fn);
  assert.deepEqual(await run(()=>JSON.parse(localStorage.getItem('yw.screen.v1')).glance),{minutes:10});
  assert.equal(await run(()=>YWScreen.glance.get().on),false,'do not restore an old scheduling grant');
  assert.equal(await run(()=>{
    try { YWScreen.glance.set({on:true,conversationId:'room',characterId:'actor'}); }
    catch (error) { return error.code; }
  }),'capture','a schedule requires an active, consented capture');
  assert.equal(await run(()=>captures),0);
  await run(()=>{window.dialog=YWScreen.openShare(ctx);});
  await page.click('[data-c=no]');
  assert.equal(await run(async()=>await window.dialog),null,'older consent must be renewed');
  assert.equal(await run(()=>captures),0);
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  await run(()=>{window.dialog=YWScreen.openShare(ctx);});
  await page.click('[data-c=yes]');
  await run(()=>window.dialog.then(()=>true));
  assert.equal(await run(()=>captures),0);
  await page.click('[data-s=start]');
  await page.waitForSelector('[data-s=watch]',{timeout:5000});
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'');
  await page.click('[data-s=watch]');
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'live');
  assert.equal(await run(()=>{
    try { YWScreen.glance.set({on:true,conversationId:'room',characterId:'actor'}); }
    catch (error) { return error.code; }
  }),'grant','a schedule cannot replace a different grant');
  const frame=()=>run(async()=>!!await YWScreen.callFrame(ctx.callId,ctx.characterId,new AbortController().signal));
  assert.equal(await run(async()=>!!await YWScreen.callFrame('other','actor')),false);
  assert.equal(await run(async()=>!!await YWScreen.callFrame('call-a','other')),false);
  assert.equal(await frame(),true);
  assert.equal(await frame(),false);
  assert.equal(await run(()=>reads),1,'unchanged frames skip OCR');
  await page.click('[data-a=panel]');
  assert.match(await page.textContent('[data-session]'),/檢查 2 次，交給通話處理 1 次。畫面沒有明顯變動/);
  await run(()=>{YWScreen.handleBack();});
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  await page.click('[data-a=pause]');
  assert.equal(await run(()=>track.readyState),'live','pause keeps capture available');
  assert.equal(await page.textContent('[data-a=pause]'),'繼續');
  await run(()=>{draw('green'); window.ocr='Password: abc';});
  await page.waitForTimeout(300);
  assert.equal(await frame(),false);
  assert.equal(await run(()=>reads),1,'paused grants do not read another frame');
  await page.click('[data-a=pause]');
  assert.equal(await frame(),false);
  const masked=await run(async()=>{
    const shot=await YWScreen.snapshot();
    const result=[shot.masked,shot.risk,shot.text];
    YWScreen.release(shot);
    return result;
  });
  assert.deepEqual(masked,[1,'unmasked','（畫面含敏感欄位，辨識文字已隱藏）']);
  for (const text of ['密 碼 ABC','通 知 中 心','驗 證 碼 １２ ３４ ５６','４１１１ １１１１ １１１１ １１１１']) {
    const hidden=await page.evaluate(async text=>{
      window.ocr=text;
      const shot=await YWScreen.snapshot();
      const result=[!!shot.masked,shot.text];
      YWScreen.release(shot);
      return result;
    },text);
    assert.ok(hidden[0] && !/ABC|[0-9０-９]/.test(hidden[1]),'sensitive OCR: '+text);
    assert.equal(await frame(),false);
  }
  await run(()=>{window.ocr='驗證碼 123456';});
  assert.equal(await frame(),false);
  await run(()=>{window.ocr='';});
  assert.equal(await frame(),false);
  await run(()=>{window.ocr='正常頁面'; YWDevice.privacy.paused=true;});
  assert.equal(await frame(),false);
  await run(()=>{YWDevice.privacy.paused=false;window.hold=true;});
  const held=frame();
  await page.waitForFunction(()=>!!window.finish,null,{timeout:2500});
  await page.click('[data-a=pause]');
  await page.click('[data-a=pause]');
  await run(()=>{window.finish();window.finish=null;});
  assert.equal(await held,false,'resume must not release an older OCR result');
  const pending=frame();
  await page.waitForFunction(()=>!!window.finish,null,{timeout:2500});
  await run(async()=>{await YWScreen.stop('user'); window.finish();});
  assert.equal(await pending,false,'revoked while OCR in progress');
  assert.equal(await run(()=>track.readyState),'ended');
  assert.equal(await run(()=>sent.length),0);
  await run(()=>{window.pending=true;window.hold=false;window.starting=YWScreen.start();});
  await page.waitForFunction(()=>!!window.resume,null,{timeout:2500});
  await run(async()=>{await YWScreen.stop('user');window.resume();await window.starting;});
  assert.equal(await run(()=>track.readyState),'ended');
  assert.equal(await run(()=>YWScreen.status.mode),'idle');
  await run(async()=>{
    window.pending=false;
    await YWScreen.start();
    YWScreen.glance.set({on:true,minutes:2,characterId:'actor',conversationId:'room',name:'測試'});
  });
  assert.equal(await run(()=>YWScreen.glance.get().on),true);
  assert.deepEqual(await run(()=>JSON.parse(localStorage.getItem('yw.screen.v1')).glance),{minutes:2});
  await run(()=>YWScreen.stop('user'));
  assert.deepEqual(await run(()=>YWScreen.glance.get()),{minutes:2,on:false,conversationId:'',characterId:'',name:''});
  await run(()=>{window.pending=false; return YWScreen.openShare({conversationId:'room',characterId:'actor'}).then(()=>true)});
  await page.click('[data-s=start]');
  await page.click('[data-s=watch]');
  await page.waitForFunction(()=>sent.some(([url])=>url.endsWith('/messages')),null,{timeout:5000});
  const posts=await run(()=>sent.filter(([url])=>url.endsWith('/messages')));
  assert.equal(posts.length,1);
  assert.equal(posts[0][0],'/api/conversations/room/messages');
  assert.equal(JSON.parse(posts[0][1]).ocr,'正常頁面');
  await run(()=>YWScreen.stop('user'));
  await run(()=>{
    window.ocr='裁切前';
    return YWScreen.openShare({conversationId:'room',shot:{image:document.createElement('canvas').toDataURL()}}).then(()=>true);
  });
  await page.click('[data-s=region]');
  await run(()=>{window.ocr='裁切後';});
  await page.click('[data-s=crop]');
  await page.waitForSelector('[data-s=region]');
  await page.waitForFunction(()=>document.querySelector('.yw-scr-pv img')?.naturalWidth>0);
  assert.equal(await run(()=>document.querySelector('.yw-scr-pv img').naturalWidth),210);
  assert.equal(await page.inputValue('[data-t=text]'),'裁切後');
  await page.click('[data-s=region]');
  await page.click('[data-s=mask]');
  await page.waitForSelector('[data-s=region]');
  assert.equal(await run(()=>sent.filter(([url])=>url.endsWith('/messages')).length),1,'local edits must not send');
  assert.equal(await page.locator('[data-s=watch-area]').count(),0,'file edits cannot authorize live sharing');
  await run(()=>{YWScreen.handleBack();});
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});

  // Live crop and mask are a separate, explicit grant. Verify actual pixels,
  // including a change of source size which must never revert to full-frame.
  await run(()=>YWScreen.openShare(ctx).then(()=>true));
  await page.click('[data-s=start]');
  await page.click('[data-s=grab]');
  await page.click('[data-s=region]');
  if (process.env.SCREEN_SHOTS) await page.screenshot({path:process.env.SCREEN_SHOTS+'/region.png'});
  await page.click('[data-s=crop]');
  await page.click('[data-s=region]');
  await page.click('[data-s=mask]');
  await page.click('details:has([data-s=watch-area]) summary');
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'');
  await page.click('[data-s=watch-area]');
  const area=await run(async()=>{
    const frame=await YWScreen.callFrame(ctx.callId,ctx.characterId);
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(frame.data),c=>c.charCodeAt(0))],{type:frame.mime}));
    const canvas=new OffscreenCanvas(img.width,img.height);
    const gc=canvas.getContext('2d');
    gc.drawImage(img,0,0);
    return [img.width,img.height,...gc.getImageData(224,144,1,1).data];
  });
  assert.deepEqual(area,[448,288,0,0,0,255]);
  await run(()=>{displayCanvas.width=480;draw('olive');});
  await page.waitForTimeout(500);
  assert.equal(await frame(),false,'source resized');
  assert.equal(await run(()=>YWScreen.status.mode),'idle');
  assert.equal(await run(()=>track.readyState),'ended');
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'');

  // One-shot grants must not survive cancellation, a call ending or logout.
  const once=async()=>{
    await run(()=>YWScreen.openShare({...ctx,shot:{image:displayCanvas.toDataURL()}}).then(()=>true));
    await page.click('[data-s=send]');
    await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
    assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'once');
  };
  await once();
  await run(()=>{window.beforeCancel=YWScreen.callPermit(ctx.callId);});
  assert.equal(await run(()=>typeof beforeCancel?.take),'function');
  await run(()=>YWScreen.cancelCallShare(ctx.callId));
  assert.equal(await frame(),false);
  await once();
  assert.equal(await run(async()=>!!await beforeCancel.take(ctx.characterId)),false,
    'a late request cannot take an image from a newer grant');
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'once');
  for(const prop of ['sharing','realtime']) {
    await page.evaluate(p=>{YWCall.state[p]=true;},prop);
    assert.equal(await run(()=>!!YWScreen.callPermit(ctx.callId)),false);
    assert.equal(await frame(),false);
    await page.evaluate(p=>{YWCall.state[p]=false;},prop);
  }
  await run(()=>{YWCall.viewHidden=true;});
  assert.equal(await frame(),false);
  await run(()=>{YWCall.viewHidden=false;});
  await run(()=>{document.dispatchEvent(new Event('yw:call-end'));});
  assert.equal(await frame(),false);
  await once();
  await run(()=>{localStorage.setItem('yowen_session',JSON.stringify({id:'another'}));});
  assert.equal(await frame(),false);
  await run(()=>{window.dispatchEvent(new Event('yowen:logout'));});
  assert.equal(await run(()=>YWScreen.callShare(ctx.callId)),'');
  await once();
  assert.equal(await frame(),true);
  assert.equal(await frame(),false,'one-shot is consumed once');
  await run(()=>{
    window.ocr='要刪掉的內容';
    return YWScreen.openShare({conversationId:'room',characterId:'actor',shot:{image:displayCanvas.toDataURL()}}).then(()=>true);
  });
  const point=await run(()=>sent.length);
  await page.check('[data-t=textOnly]');
  await page.click('[data-m=翻譯]');
  await page.click('[data-l=英文]');
  await page.click('.yw-scr-txt summary');
  await page.fill('[data-t=text]','審閱過的文字');
  await page.click('[data-s=send]');
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  const dispatch=await run(()=>sent);
  assert.equal(dispatch.length,point+1,'text sharing must skip image upload');
  const payload=JSON.parse(dispatch.at(-1)[1]);
  assert.equal(payload.ocr,'審閱過的文字');
  assert.equal(payload.ocrOnly,true);
  assert.equal(payload.image,undefined);
  assert.match(payload.text,/翻成英文/);
  assert.doesNotMatch(dispatch.at(-1)[1],/要刪掉的內容/);
  // A pending OCR job must not flash original pixels or raw field values.
  await run(async()=>{
    window.hold=true;window.finish=null;window.ocr='密碼 123456';
    await YWScreen.openShare({conversationId:'room',characterId:'actor',mode:'下一步',shot:{image:displayCanvas.toDataURL()}});
  });
  await page.waitForFunction(()=>!!window.finish);
  assert.equal(await page.locator('[data-checking]').count(),1);
  assert.equal(await page.locator('.yw-scr-body img,[data-t=text],[data-s=send]').count(),0);
  await run(()=>{window.hold=false;window.finish();});
  await page.waitForSelector('.yw-scr-ok');
  assert.equal(await page.locator('[data-t=guide]').count(),0);
  assert.equal(await page.isDisabled('[data-s=send]'),true);
  await run(()=>YWScreen.handleBack());
  await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  // Bind a foreground guide to a specific screenshot message. Local labels
  // are never an instruction to click. Ambiguous or risky targets stay unmarked.
  const guide=async labels=>{
    await page.evaluate(async labels=>{
      window.postId='local-test';
      window.ocr=labels.join('\n');
      window.rows=labels.map((text,i)=>({text,bbox:{x0:20,y0:40+90*i,x1:200,y1:120+90*i}}));
      await YWScreen.openShare({conversationId:'room',characterId:'actor',mode:'下一步',shot:{image:displayCanvas.toDataURL()}});
    },labels);
    await page.check('[data-t=guide]');
    await page.check('[data-t=textOnly]');
    await page.uncheck('[data-t=rm]');
    await page.click('[data-s=send]');
    await page.waitForSelector('.yw-scr-guide img');
  };
  const done=async()=>{
    await run(()=>YWScreen.handleBack());
    await page.waitForSelector('.yw-scr-sheet',{state:'detached'});
  };
  await guide(['通知','通知']);
  await run(()=>{
    YWScreen.guideReply('other','actor','local-test','不應顯示「通知」');
    YWScreen.guideReply('room','other','local-test','不應顯示「通知」');
    YWScreen.guideReply('room','actor','old','不應顯示「通知」');
  });
  assert.doesNotMatch(await page.innerText('.yw-scr-instruction'),/不應顯示/);
  await run(()=>YWScreen.guideReply('room','actor','local-test','請點「通知」'));
  assert.match(await page.innerText('.yw-scr-instruction'),/無法確認唯一位置/);
  assert.equal(await page.locator('.yw-scr-guide i').count(),0);
  await done();
  await guide(['刪除']);
  await run(()=>YWScreen.guideReply('room','actor','local-test','請點「刪除」'));
  assert.equal(await page.locator('.yw-scr-guide i').count(),0);
  await done();
  await guide(['通 知']);
  await run(()=>YWScreen.guideReply('room','actor','local-test','請點「通知」'));
  for (const [width,height] of [[390,844],[740,360]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>{
      const parent=document.querySelector('.yw-scr-guide').getBoundingClientRect();
      const box=document.querySelector('.yw-scr-guide i').getBoundingClientRect();
      const side=Math.min(parent.width,parent.height);
      const left=parent.x+(parent.width-side)/2+side*(20/480-.014);
      const top=parent.y+(parent.height-side)/2+side*(40/480-.012);
      return Math.abs(left-box.x)<1 && Math.abs(top-box.y)<1;
    });
  }
  await run(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal(await page.locator('.yw-scr-guide').count(),0,'leaving the page clears the reviewed guide');
  assert.deepEqual(errors,[]);
  console.log('✓ Only the interval persists across sessions, with fresh capture and separate grants required');
  console.log('✓ Guide ownership, duplicate and sensitive targets, mobile portrait and landscape coordinates, dismissal');
  console.log('✓ Consent, call binding, pause, OCR races, risk filtering, live region pixels, resize, chat delivery, one-shot and account changes');
} finally {await browser.close();}
