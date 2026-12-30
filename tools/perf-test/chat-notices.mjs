import assert from 'node:assert/strict';

// Test real hit targets on a foreground conversation with another room
// delivering messages. No forced clicks, network or user data.
export async function verifyChatNotices(page,frame) {
  await page.evaluate(()=>{
    YWPreferences.save({notify:true,preview:'full',dnd:false});
    const {db,bus}=YWVecMemApp;
    window.testChatNotice=i=>{
      const id='notice_'+i, content='新的活動地點已確認，請打開行事曆查看當天的詳細安排。'+i;
      const at=Date.now();
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'room_2','reader_2','text',?,?)",id,content,at);
      db.run("UPDATE conversations SET last_message_at=? WHERE id='room_2'",at);
      bus.publish({type:'message',message:{id,conversationId:'room_2',sender:'reader_2',kind:'text',meta:{sub:content},content,createdAt:at}});
    };
    window.otherNotice=()=>JSON.parse(localStorage.getItem('warmth.local.notify.v1')||'{}').list?.find(e=>e.key==='msg:room_2');
  });
  const banner=page.locator('#wos-island .isl:not(.gone) .isl-thread:not(.out)');
  const shown=async i=>{
    await page.evaluate(i=>testChatNotice(i),i);
    await page.waitForFunction(i=>{
      const el=document.querySelector('#wos-island .isl-thread:not(.out)');
      return otherNotice()?.mid==='notice_'+i && el?.textContent.includes('安排。'+i);
    },i);
  };
  const checkUnread=async n=>{
    const read=await page.evaluate(()=>({room:WarmthIsland.viewing(),unread:!otherNotice().seen,count:otherNotice().n}));
    assert.deepEqual(read,{room:'room_1',unread:true,count:n});
  };
  const shape=async()=>{
    await page.waitForFunction(()=>{
      const rect=document.querySelector('#wos-island .isl')?.getBoundingClientRect();
      return rect?.height>=45 && rect.height<=47 && rect.width>270;
    });
    const header=await frame.locator('.cr-top').boundingBox();
    const a=await banner.boundingBox();
    assert.ok(a.y>=header.y+header.height-1,JSON.stringify({a,header}));
    const chip=await frame.locator('.cr-aff').boundingBox();
    assert.equal(await page.evaluate(c=>document.elementFromPoint(c.x+c.width/2,c.y+c.height/2)?.tagName,chip),'IFRAME');
  };
  // Measure the button itself and its hit area during the entry animation,
  // not just the final bounding box. The test-only probe never drives input.
  const measure=await page.evaluate(async()=>{
    let frames=0,missed=0,clipped=0,maxWidth=0,minWidth=Infinity,first;
    testChatNotice(1);
    return await new Promise((resolve,reject)=>{
      const limit=performance.now()+4000;
      function sample(at){
        const button=document.querySelector('#wos-island .isl:not(.gone) .isl-thread:not(.out) .isl-fold');
        if(button){
          const r=button.getBoundingClientRect();
          const hit=x=>button.contains(document.elementFromPoint(x,r.top+r.height/2));
          first??=at;
          ++frames;
          if(!hit(r.left+r.width/2))missed++;
          if(!hit(r.right-8)||!hit(r.left+8))clipped++;
          maxWidth=Math.max(maxWidth,r.width);
          minWidth=Math.min(minWidth,r.width);
          if(at-first>=600)return resolve({frames,missed,clipped,drift:maxWidth-minWidth});
        }
        if(at>limit)return reject(Error('missing chat banner'));
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
  });
  console.log('notification fold during presentation',JSON.stringify(measure));
  if(process.env.ROOM_BASELINE!=='1'){
    assert.equal(measure.missed,0);
    assert.equal(measure.clipped,0);
    assert.ok(measure.drift<1);
  }
  await shape();
  await frame.locator('.cr-aff').click();
  await frame.waitForFunction(()=>WOS.instance().state.side);
  await banner.locator('.isl-fold').click();
  await banner.waitFor({state:'hidden'});
  await checkUnread(1);
  await frame.locator('#sidep .mn-bk').click();
  await frame.waitForFunction(()=>!WOS.instance().state.side);
  await page.setViewportSize({width:320,height:640});
  await shown(2);
  await shape();
  const b=await banner.boundingBox(), x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y-33,{steps:5});
  await page.mouse.up();
  await banner.waitFor({state:'hidden'});
  await checkUnread(2);
  const spoken=await page.evaluate(()=>[...document.querySelectorAll('#wos-island [aria-label],.isl-live')]
    .some(el=>((el.getAttribute('aria-label')||'')+(el.classList.contains('isl-live')?el.textContent:'')).includes('安排。2')));
  assert.equal(spoken,false,'closed preview leaves no accessible label or announcement');
  await shown(3);
  const fold=banner.locator('.isl-fold');
  await fold.focus();
  await page.waitForTimeout(5100); // the ordinary banner lifetime is 4800ms
  assert.ok(await fold.evaluate(button=>button===document.activeElement));
  await page.keyboard.press('Escape');
  await banner.waitFor({state:'hidden'});
  await checkUnread(3);

  await shown(4);
  await fold.focus();
  await page.waitForTimeout(5100);
  assert.ok(await fold.evaluate(button=>button===document.activeElement));
  await fold.evaluate(button=>button.blur());
  await banner.waitFor({state:'hidden',timeout:4000});
  await checkUnread(4);

  await shown(5);
  await fold.focus();
  await page.evaluate(()=>{
    YWPreferences.save({preview:'name'});
    dispatchEvent(new Event('yw:notify-privacy'));
  });
  await banner.waitFor({state:'hidden'});
  assert.ok(await page.evaluate(()=>![...document.querySelectorAll('#wos-island, #wos-island [aria-label],.isl-live')]
    .some(el=>(el.textContent+el.getAttribute('aria-label')).includes('安排。5'))));
  await checkUnread(5);
  await page.evaluate(()=>YWPreferences.save({preview:'full'}));
  await shown(6);
  await shape();
  const target=await banner.boundingBox();
  await page.mouse.move(target.x+target.width/2,target.y+target.height/2);
  await page.mouse.down();
  const privateWhenHidden=await page.evaluate(()=>{
    const prop=Object.getOwnPropertyDescriptor(document,'hidden');
    try {
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      return !document.querySelector('#wos-island .isl-message, #wos-island .press') &&
        ![...document.querySelectorAll('#wos-island [aria-label],.isl-live')]
          .some(el=>(el.textContent+el.getAttribute('aria-label')).includes('安排。6'));
    } finally {
      if(prop)Object.defineProperty(document,'hidden',prop);
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  await page.mouse.up();
  assert.ok(privateWhenHidden,'background purges both content and pending gestures');
  await checkUnread(6);
  await shown(7);
  await shape();
  console.log('Focused message retained past expiry, Escape, blur and privacy revocation preserved unread state');
  await shape();
  const r=await banner.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
  await page.mouse.down();
  await shown(8);
  await page.mouse.up();
  await checkUnread(8);
  await banner.locator('.isl-snippet').click();
  await frame.waitForFunction(()=>WOS.instance().__viewingConv()==='room_2');
  console.log('PASS header clicks, 320px compact banner, dismiss and swipe preserve unread, replacement during press, open intended chat');
}
