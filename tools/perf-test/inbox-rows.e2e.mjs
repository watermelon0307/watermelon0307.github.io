// Fresh account, local SQLite, production chat frame. No AI requests.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const entry=await readFile(new URL('../../intro/index.html',import.meta.url));
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(new URL(req.url,'http://localhost').pathname==='/intro/'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(entry);return true;
    }
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp,at=Date.now();
    db.tx(()=>{
      for(let i=0;i<24;i++){
        db.run('insert into characters(id,name,kind,data,created_at,updated_at) values(?,?,?,?,?,?)',
          'p'+i,i===1?'雲 " 🌼 & <海>':'角色'+i,'custom','{}',at-i,at);
        db.run("insert into conversations(id,type,members,last_message_at,created_at) values(?,'direct',?,?,?)",
          'dm'+i,JSON.stringify(['p'+i]),at+i+1,at-i);
      }
      db.run("insert into messages(id,conversation_id,sender,kind,content,meta,created_at) values('receipt','dm2','user','text',?,?,?)",
        '（請幫我讀這段畫面文字）',JSON.stringify({screen:true,noMem:at,ocr:'本機識別樣本ZK1147'}),at+3);
    });
  });
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const el=page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]');
  await el.waitFor();
  const f=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await f.waitForFunction(()=>!!window.WXM?.kit && !!window.WCS?.set);
  await f.evaluate(()=>{WCS.set('warmth');});
  const ready=()=>f.waitForFunction(()=>document.querySelectorAll('.cs-list > .wxm-sw').length===24);
  await ready();
  const privateRow=await f.evaluate(()=>{
    const inst=WOS.instance(), k=inst.__live.keyOfConv.dm2;
    const preview=[...document.querySelectorAll('.cs-list > [data-wx="open"]')].find(r=>r.dataset.k===k);
    const row=inst.state.threads[k]?.find(m=>m.sid==='receipt');
    return {
      label:preview?.querySelector('.cs-prev')?.textContent,
      inList:WXM.kit.inbox.textContent.includes('本機識別樣本ZK1147'),
      inChat:row?.text.includes('本機識別樣本ZK1147')
    };
  });
  console.log(JSON.stringify(privateRow));
  assert.equal(privateRow.inChat,true);
  assert.equal(privateRow.inList,false,'OCR text escaped the conversation');
  assert.match(privateRow.label,/畫面/);
  const stats=await f.evaluate(async()=>{
    const inst=WOS.instance(), sc=WXM.kit.inbox.querySelector('.wx-scroll') || WXM.kit.inbox.firstChild;
    const rows=()=>[...document.querySelectorAll('.cs-list > [data-wx="open"]')];
    const tick=()=>new Promise(r=>requestAnimationFrame(()=>r()));
    const update=async patch=>{
      await new Promise(r=>inst.setState(patch,r));
      await tick();
      await tick();
    };
    await tick();
    const before=rows(), reading=before[5], k=inst.__live.keyOfConv.dm1;
    const retained=()=>rows().filter(r=>before.includes(r)).length;
    sc.scrollTop=212;
    const pos=sc.scrollTop;
    reading.focus({preventScroll:true});
    const focused=()=>document.activeElement===reading;
    await update({typing:k});
    const typing=rows().find(el=>el.dataset.k===k);
    const result={total:before.length,typing:typing?.classList.contains('ty'),
      retained:retained(),focused:focused(),scroll:pos>0 && sc.scrollTop===pos};
    const text='新的風景 <b>第一場</b> & "序章"';
    await update({typing:'',unread:{[k]:2},threads:{...inst.state.threads,
      [k]:[{text,from:k,ts:Date.now()+5000}]}});
    const first=rows()[0];
    Object.assign(result,{moved:first.dataset.k===k,name:first.querySelector('.cs-name')?.textContent,
      preview:first.querySelector('.cs-prev')?.textContent,unread:first.querySelector('.cs-badge')?.textContent,
      kept:retained(),keys:new Set(rows().map(r=>r.dataset.k)).size,focusedAfter:focused(),
      scrollAfter:sc.scrollTop===pos});
    first.focus({preventScroll:true});
    await update({unread:{[k]:3}});
    result.updatedFocus=document.activeElement===rows()[0] &&
      rows()[0].querySelector('.cs-badge')?.textContent==='3';
    return result;
  });
  console.log(JSON.stringify({browser:browser.version(),stats}));
  assert.deepEqual(stats,{total:24,typing:true,retained:23,focused:true,scroll:true,
    moved:true,name:'雲 " 🌼 & <海>',preview:'新的風景 <b>第一場</b> & "序章"',unread:'2',
    kept:23,keys:24,focusedAfter:true,scrollAfter:true,updatedFocus:true});
  // Keep exercising the normal tab actions, style changes and the handoff
  // to the virtual list. Include a key that cannot form a CSS selector.
  await f.locator('.wf-tabs [data-f="unread"]').click();
  await f.waitForFunction(()=>document.querySelectorAll('.cs-list > .wxm-sw').length===1);
  await f.locator('.wf-tabs [data-f="all"]').click();
  await ready();
  const addGroups=n=>f.evaluate(n=>{
    const inst=WOS.instance();
    inst.__inboxGroups=Array.from({length:n},(_,i)=>({
      key:'grp-"🌼'+i,name:'共讀小組 '+i,ts:Date.now()+20000+i,
      sig:'收到',isGroup:true,unread:0
    }));
    inst.setState({});
  },n);
  await addGroups(8);
  await f.waitForFunction(()=>document.querySelectorAll('.cs-list > .wxm-sw').length===32);
  assert.equal(await f.locator('.cs-list > .wxm-sw').first().getAttribute('data-k'),'grp-"🌼7');
  await addGroups(9);
  await f.locator('.cs-list .wf-slot .wxm-sw').first().waitFor();
  assert.ok(await f.locator('.cs-list .wf-slot').count()<33);
  await addGroups(0);
  await ready();
  assert.equal(await f.locator('.wf-window').count(),0);
  await f.evaluate(()=>WCS.set('pocket'));
  await f.waitForFunction(()=>WCS.get()==='pocket' && document.querySelector('.cs-list .wxm-sw'));
  await f.evaluate(()=>WCS.set('warmth'));
  await ready();
  assert.equal(await f.locator('.cs-list .cs-name').first().textContent(),'雲 " 🌼 & <海>');
  // Opening the actual room must still show the original sent content.
  const card=f.locator('.cs-list > .wxm-sw').filter({hasText:'畫面文字'});
  await card.click();
  await f.locator('.cr-room').getByText(/本機識別樣本ZK1147/).first().waitFor();
  // Changing the preference from the shell reloads the chat frame
  // automatically. Keep the parent database and login open.
  await page.evaluate(()=>localStorage.setItem('warmth.fx',JSON.stringify({wxui:false})));
  await f.waitForFunction(()=>window.WOS?.instance?.()?.__live?.keyOfConv?.dm2 && !window.WXM?.kit);
  await f.waitForFunction(()=>document.querySelectorAll('.mn-prev').length>0);
  const classic=el.contentFrame();
  await classic.locator('.mn-prev').filter({hasText:'畫面文字'}).first().waitFor();
  assert.equal(await classic.locator('.mn-prev').filter({hasText:'本機識別樣本ZK1147'}).count(),0);
  console.log('✓ classic preview');
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.reload({waitUntil:'commit'}).catch(e=>{if(!/aborted|interrupted/i.test(e.message))throw e;});
  await page.waitForURL(base+'/intro/**',{waitUntil:'domcontentloaded'});
  await page.locator('#loginCard').waitFor({state:'attached'});
  console.log('✓ login gate after reload');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await el.waitFor();
  await classic.locator('.mn-prev').filter({hasText:'畫面文字'}).first().waitFor();
  assert.equal(await classic.locator('.mn-prev').filter({hasText:'本機識別樣本ZK1147'}).count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(YWVecMemApp.db.get("SELECT meta FROM messages WHERE id='receipt'").meta).ocr),'本機識別樣本ZK1147');
  console.log('✓ login return and original preserved');
  assert.deepEqual(errors,[]);
  console.log('✓ 輸入中、未讀和新預覽只換一列，移到頂端後保留焦點、閱讀位置及另外 23 個對話');
}finally{await browser.close();srv.close();}
