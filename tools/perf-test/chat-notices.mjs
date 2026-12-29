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
  await shown(1);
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
  await shown(3);
  await shape();
  const r=await banner.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
  await page.mouse.down();
  await shown(4);
  await page.mouse.up();
  await checkUnread(4);
  await banner.locator('.isl-snippet').click();
  await frame.waitForFunction(()=>WOS.instance().__viewingConv()==='room_2');
  console.log('PASS header clicks, 320px compact banner, dismiss and swipe preserve unread, replacement during press, open intended chat');
}
