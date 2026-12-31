import assert from "node:assert/strict";

export async function verifySettings(page, chat, baseline) {
  const nav=async url=>{
    await page.evaluate(url=>WarmthOS.nav(url),url);
    const selector='.wos-win.top.ready:not(.wos-entering) iframe[src*="'+url.split('#')[0]+'"]';
    const el=await page.waitForSelector(selector,{state:'visible',timeout:30000});
    return el.contentFrame();
  };
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.current==='Home' &&
      !document.querySelector('.wos-win.top.wos-entering'));
  };
  const read=()=>chat.evaluate(()=>{
    const list=document.querySelector('#msglist');
    return {lang:WarmthI18n.lang(),stored:localStorage.getItem('warmth.lang'),on:!!window.YWHans?.on,
      initial:list.innerText.includes('第 1 间'),newest:list.innerText.includes('刚刚发来的这条记录')};
  });
  await chat.locator('#msglist').click({trial:true,timeout:25000});
  await chat.waitForFunction(()=>{
    const el=document.getElementById('msglist');
    return el.clientHeight>0 && el.scrollHeight>el.clientHeight &&
      !frameElement.closest('.wos-win')?.classList.contains('wos-entering') &&
      Math.abs(WOS.chatScroll?.state().gap)<=1;
  });
  await page.evaluate(()=>{
    window.testReply={id:'lang_reply',sender:'reader_1',conversationId:'room_1',
      kind:'text',role:'assistant',content:'剛剛發來的這條記錄',turnId:'lang_turn',createdAt:Date.now(),meta:{}};
    YWVecMemApp.bus.publish({type:'message',message:testReply,generation:'lang_gen'});
  });
  await chat.waitForFunction(()=>/剛剛|刚刚/.test(document.querySelector('#msglist').innerText));
  const lang=await read();
  console.log('Chat display',lang);
  if(!baseline) {
    assert.equal(lang.lang,'zh-Hans');
    assert.ok(lang.initial && lang.newest);
    await page.evaluate(()=>YWVecMemApp.bus.publish({type:'message_preview',generation:'lang_gen',
      id:testReply.id,sender:testReply.sender,turnId:testReply.turnId,conversationId:testReply.conversationId,
      seq:1,text:'剛剛發來的這條記錄，還在繼續。',at:Date.now()}));
    await chat.waitForFunction(()=>document.querySelector('#msglist').innerText.includes('还在继续'));
    await chat.evaluate(()=>{
      WOS.chatScroll.release();
      document.getElementById('msglist').scrollTop=0;
    });
    // Prepending a page restores the reading anchor. A second scrollTop=0
    // can race that adjustment. Use the same jump as a quote/search result
    // and check the newly loaded row itself, not an off-screen placeholder.
    const earlier='read_1_80';
    await chat.waitForFunction(sid=>{
      const i=WOS.instance(), rows=i.state.threads[i.state.who];
      return rows.length>=95 && rows.some(m=>m.sid===sid) && !!i.__xops?.jump;
    },earlier);
    await chat.evaluate(sid=>WOS.instance().__xops.jump(sid),earlier);
    await chat.waitForFunction(async sid=>{
      const visible=()=>{
        const i=WOS.instance(),list=document.getElementById('msglist');
        const m=i.state.threads[i.state.who].find(row=>row.sid===sid);
        const el=m && list.querySelector('[data-xmid="'+m.id+'"]');
        if(!el) return false;
        const row=el.closest('.cr-row')||el, r=row.getBoundingClientRect(), box=list.getBoundingClientRect();
        return r.height>0 && r.top<box.bottom && r.bottom>box.top && row.innerText.includes('第 1 间 · 80 号');
      };
      // A pending pagination adjustment can undo a successful jump on the next paint.
      if(!visible()) return false;
      for(let n=0;n<2;n++) {
        await new Promise(requestAnimationFrame);
        if(!visible()) return false;
      }
      return true;
    },earlier);
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT content FROM messages WHERE id='read_1_80'").content),'第 1 間 · 80 號訊息');
    console.log('Simplified active stream and earlier page');
    await chat.locator('#draft').fill('尚未送出的這條草稿');
    assert.equal(await chat.locator('#draft').inputValue(),'尚未送出的這條草稿');
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT content FROM messages WHERE id='read_1_150'").content),'第 1 間 · 150 號訊息');
  }
  await home();
  // 寬螢幕左右並排、沒有「回到首頁」這一層；這裡量的是手機的單欄
  await page.setViewportSize({width:390,height:844});
  const s=await nav('Settings.dc.html');
  await s.locator('#sthub .sh-cat[data-cat="account"]').click();
  await s.locator('[data-wos="lang"]').click();
  const dialog=s.getByRole('dialog').filter({has:s.locator('select')});
  assert.equal(await dialog.locator('select').first().inputValue(),'zh-Hans');
  await dialog.getByRole('button').last().click();
  await dialog.waitFor({state:'detached'});
  const stored=await s.evaluate(()=>localStorage.getItem('warmth.lang'));
  const input=s.locator('#sthub input');
  await input.fill('語');
  const old=await s.evaluate(()=>{
    window.__returnMarker=true;
    const p=document.querySelector('#sthub');
    p.scrollTop=140;
    return p.scrollTop;
  });
  await home();
  await s.waitForFunction(()=>document.documentElement.classList.contains('wos-parked'));
  await s.evaluate(()=>{
    localStorage.setItem('warmth.theme','mint-diary');
    localStorage.setItem('warmth.voice.autoplay','1');
    YWPreferences.save({notify:false});
    YWPreferences.setLow(true);
  });
  const again=await nav('Settings.dc.html');
  const returned=await again.evaluate(()=>{
    const el=document.querySelector('#sthub');
    return {same:!!window.__returnMarker,home:document.querySelector('#stmain').classList.contains('sh-mode-hub'),
      top:el.scrollTop,query:document.querySelector('#sthub input').value,
      theme:WOS.instance().state.themeId, notify:WOS.instance().state.notify,
      autoplay:document.querySelector('[data-wos="vautoplay"] .rs')?.textContent?.slice(0,4)};
  });
  console.log('Reopen settings', {stored,old,returned});
  if(!baseline){
    assert.equal(stored,'zh-Hans');
    assert.ok(returned.same && returned.home && returned.top===0 && !returned.query);
    assert.equal(returned.theme,'mint-diary');
    assert.equal(returned.notify,false);
    assert.match(returned.autoplay,/开|開/);
    // A quota failure must not claim that a preference changed. Use the
    // real Settings button, then change the value in a different document.
    const failed=await again.evaluate(()=>{
      const b=document.querySelector('[data-wos="vautoplay"]');
      const key='warmth.voice.autoplay', original=Storage.prototype.removeItem;
      const before=b.querySelector('.rs').textContent;
      let attempted=0;
      try {
        Storage.prototype.removeItem=function(name){
          if (name===key) { attempted++;throw new DOMException('full','QuotaExceededError'); }
          return original.apply(this,arguments);
        };
        b.click();
        const label=b.querySelector('.rs').textContent;
        const error=WarmthI18n.t('looks.lookStorage','本機儲存失敗，請檢查可用空間及權限。');
        return {attempted,kept:before===label && localStorage.getItem(key)==='1',
          reported:[...document.querySelectorAll('.wos-toast')].some(el=>el.textContent.includes(error))};
      } finally { Storage.prototype.removeItem=original; }
    });
    console.log('Failed autoplay preference change',failed);
    assert.deepEqual(failed,{attempted:1,kept:true,reported:true});
    await page.evaluate(()=>localStorage.removeItem('warmth.voice.autoplay'));
    await again.waitForFunction(()=>/关|關/.test(document.querySelector('[data-wos="vautoplay"] .rs').textContent.slice(0,4)));
    await page.evaluate(()=>localStorage.setItem('warmth.voice.autoplay','1'));
    await again.waitForFunction(()=>/开|開/.test(document.querySelector('[data-wos="vautoplay"] .rs').textContent.slice(0,4)));
    const gap=await again.evaluate(()=>{
      const sc=document.querySelector('#sthub');
      sc.scrollTop=135;
      return sc.scrollTop;
    });
    assert.ok(gap>0,'The viewport must have enough content to test a real scroll');
    await home();
    await again.waitForFunction(()=>document.documentElement.classList.contains('wos-parked'));
    const homeSettings=await nav('Settings.dc.html');
    assert.equal(await homeSettings.locator('#sthub').evaluate(el=>el.scrollTop),0);
    assert.equal(await homeSettings.evaluate(()=>WOS.instance().state.low),true);
    await homeSettings.locator('.sh-cat[data-cat="account"]').click();
    // Wait for the category to be visible before simulating a return from a child page.
    const language=homeSettings.locator('#stmain.sh-mode-f [data-wos="lang"]');
    await language.waitFor({state:'visible'});
    await homeSettings.evaluate(()=>document.dispatchEvent(new CustomEvent('wos:uncovered')));
    assert.ok(await language.isVisible(),'Returning from a child page must keep the account category open');
    await home();
    const linked=await nav('Settings.dc.html#notify');
    await linked.locator('#stmain.sh-mode-f .sh-back').waitFor({state:'visible'});
    assert.match(await linked.locator('.sh-bar').innerText(),/通知/);
    console.log('Scroll offset restored to top from',gap,'and explicit category preserved');

    // Exercise the actual language picker in both directions, including
    // an explicit Traditional selection on a Simplified-Chinese browser.
    await page.evaluate(()=>{ window.keepOS=window.WarmthOS; });
    await linked.locator('.sh-back').click();
    for (const code of ['zh-Hant','zh-Hans']) {
      await linked.locator('.sh-cat[data-cat="account"]').click();
      await linked.locator('[data-wos="lang"]').click();
      const chooser=linked.getByRole('dialog').filter({has:linked.locator('select')});
      await chooser.locator('select').first().selectOption(code);
      const reload=page.waitForEvent('framenavigated',{predicate:f=>f===linked,timeout:20000});
      await chooser.getByRole('button').last().click();
      await reload;
      await linked.waitForFunction(lang=>window.WarmthI18n?.lang()===lang && !!document.querySelector('#sthub .sh-cat'),code);
      await page.waitForFunction(hans=>window.YWHans.on===hans,code==='zh-Hans');
      assert.ok(await page.evaluate(()=>window.keepOS && window.keepOS===window.WarmthOS));
      const needle=code==='zh-Hans'?'第 1 间':'第 1 間';
      await chat.waitForFunction(text=>document.querySelector('#msglist')?.textContent.includes(text),needle,{timeout:12000});
      assert.equal(await chat.evaluate(()=>WarmthI18n.lang()),code);
      assert.equal(await chat.locator('#draft').inputValue(),'尚未送出的這條草稿');
      console.log('Updated the existing room without restarting the shell',code);
      if (code==='zh-Hant') await linked.locator('.sh-back').click();
    }
  }
  return {lang,stored,returned};
}
