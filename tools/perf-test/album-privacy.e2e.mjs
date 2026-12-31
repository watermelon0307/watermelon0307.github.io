// Real Album frame with plain colour test swatches and a test-only local PIN.
// Only loopback resources, no system credentials or real user pictures.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';

const observe=process.env.ALBUM_OBSERVE==='1';
const {browser,page,base,srv}=await localBrowser({width:Number(process.env.ALBUM_WIDTH||390),height:844});
const errors=[];
try{
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(()=>{
    if (top!==window || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_album',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.locator('.wos-win.warm[data-page=Album]').waitFor({state:'attached'});
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving'));
  };
  const launch=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Album.html'));
    const f=await (await page.locator('.wos-win.top.ready[data-page=Album] iframe').elementHandle()).contentFrame();
    await f.waitForFunction(()=>window.AL?.S.ready);
    return f;
  };
  const frame=await launch(), pin='683107';
  await frame.evaluate(async pin=>{
    const db=WarmthAlbum, album=await db.mkAlbum('色票');
    const make=async(id,priv,color)=>{
      const c=document.createElement('canvas');
      c.width=120; c.height=90;
      const g=c.getContext('2d');
      g.fillStyle=color; g.fillRect(0,0,c.width,c.height);
      const b=await new Promise(resolve=>c.toBlob(resolve));
      await db.add(b,{id,priv,name:id+'.png',note:priv?'上鎖的色票':'公開的色票',albums:[album.id],chars:priv?[{id:'private_char',name:'私密角色'}]:[]});
    };
    await db.setLock(pin);
    db.lock();
    await make('locked',true,'#223755');
    await make('public1',false,'#26afa8');
    await make('deleted',true,'#9f937a');
    await make('public2',false,'#f2f4e3');
    let blocked=false;
    try{await db.trash(['public2','deleted']);}catch(e){blocked=e.code==='ALBUM_CHANGED';}
    if(!blocked||(await db.all()).some(p=>p.del))throw Error('a locked batch must not remove any photo');
    if(!await db.unlock(pin))throw Error('test PIN');
    await db.trash(['deleted','public2']);
    db.lock();
    album.cover='locked';
    await db.saveAlbums([album]);
  },pin);
  const tab=frame.locator('.al-nav button[data-t=albums]');
  const priv=frame.locator('.al-tab.on [data-go="sys:private"]');
  const pop=()=>frame.locator('.pg.on:not(.under) button[data-a="back"]').click();
  const modal=frame.locator('.sheet.on:visible').filter({has:frame.locator('.keys')});
  const checkRefusal=async()=>{
    const status=modal.getByRole('status').filter({hasText:'密碼不正確，請再試一次。'});
    await status.waitFor();
    await modal.locator('.pin.err').waitFor({state:'hidden'});
    // A user with animations disabled must still receive the result.
    assert.ok(await status.isVisible());
    assert.equal(await modal.locator('.pin i.on').count(),0);
    assert.equal(await unlocked(),false);
  };
  const pad=async digits=>{
    await modal.waitFor();
    for(const d of digits)await modal.locator('[data-k="'+d+'"]').click();
  };
  const unlocked=()=>frame.evaluate(()=>WarmthAlbum.isUnlocked());
  const shot=async name=>{
    if(process.env.ALBUM_SHOTS)await page.screenshot({path:process.env.ALBUM_SHOTS+'/'+name+'.png',animations:'disabled'});
  };
  await frame.locator('.th[data-id="public1"]').first().waitFor();
  if (process.env.ALBUM_PRESS==='1') {
    await frame.locator('.al-tab.on [data-a="selmode"]').click();
    const photo=frame.locator('.al-tab.on .th[data-id="public1"]');
    const count=frame.locator('#al-selbar [data-n]');
    for (const cancel of [true,false]) {
      await photo.scrollIntoViewIfNeeded();
      await photo.click({trial:true});
      const box=await photo.boundingBox(), original=await photo.elementHandle();
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await page.mouse.down();
      const title=cancel?'取消選取':'完成選取';
      await frame.evaluate(async title=>{
        const db=WarmthAlbum, albums=await db.albums();
        albums.find(a=>a.cover==='locked').n=title;
        await db.saveAlbums(albums);
      }, title);
      // Selection has no context menu. A held release must still toggle
      // once, including when the album changes while the pointer is down.
      await frame.waitForTimeout(!cancel && process.env.ALBUM_HOLD==='1' ? 660 : 150);
      const stayed=await original.evaluate(b=>b.isConnected);
      if(cancel)await page.mouse.move(2,2);
      await page.mouse.up();
      await frame.waitForFunction(s=>AL.S.A.some(a=>a.n===s),title);
      const status=await count.textContent();
      console.log('photo press',{cancel,stayed,status});
      assert.equal(stayed,true);
      assert.equal(status,cancel?'選取照片':'已選 1 張');
      assert.equal(await photo.evaluate(b=>b.classList.contains('sel')),!cancel);
      assert.equal(await unlocked(),false);
    }
    await frame.locator('#al-selbar [data-a="endSel"]').click();
  }
  await tab.click();
  await frame.locator('.alist button').first().waitFor();
  if (process.env.ALBUM_NAV==='1') {
    const desk=frame.locator('.pg[data-key="sys:private"]');
    const gone=async()=>{
      await desk.waitFor({state:'detached'});
      assert.equal(await unlocked(),false);
      assert.equal(await modal.count(),0,'a late PIN read cannot open a sheet on the previous page');
    };
    // Delay the result of the real IndexedDB read. Back must also win
    // before a sheet has been attached, not only after a PIN was typed.
    await frame.evaluate(()=>{
      const read=WarmthAlbum.hasLock;
      let release;
      const pending=new Promise(resolve=>{release=resolve});
      window.readGate={release,calls:0,read};
      WarmthAlbum.hasLock=async()=>{
        const value=await read();
        readGate.calls++;
        await pending;
        return value;
      };
    });
    await priv.click();
    await frame.waitForFunction(()=>readGate.calls===1);
    await page.keyboard.press('Escape');
    await frame.evaluate(()=>{
      WarmthAlbum.hasLock=readGate.read;
      readGate.release();
    });
    await gone();
    console.log('✓ Back retired the pending lock read without showing a PIN on Albums');
    // Retire an entry before its two animation frames have fired.
    const retired=await priv.evaluate(async button=>{
      button.click();
      button.click();
      if (!button.closest('[inert]') ||
          document.querySelectorAll('.pg[data-key="sys:private"]').length!==1) return false;
      const prior=document.querySelector('.pg[data-key="sys:private"]');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      return !button.closest('[inert]') && (!prior.isConnected || (!prior.matches('.on') && prior.inert));
    });
    assert.ok(retired,'an interrupted transition must not reactivate the outgoing page');
    await gone();
    // A normal metadata refresh must not reopen a PIN we just cancelled.
    await priv.click();
    await modal.locator('[data-k=x]').click();
    await frame.locator('.sheet .keys').waitFor({state:'detached'});
    await frame.evaluate(async()=>{
      const albums=await WarmthAlbum.albums();
      albums.find(a=>a.cover==='locked').n='取消後更新';
      await WarmthAlbum.saveAlbums(albums);
    });
    await frame.waitForFunction(()=>AL.S.A.some(a=>a.n==='取消後更新'));
    await frame.waitForTimeout(190);
    assert.equal(await modal.count(),0,'refresh must not reopen a dismissed PIN');
    assert.equal(await unlocked(),false);
    await pop();
    await gone();
    console.log('✓ Cancelled transition and refresh respect the original cancellation');
  }
  const cover=await frame.locator('.alist [data-bg="locked"]').count();
  await frame.locator('.al-tab.on [data-go="sys:trash"]').click();
  await frame.locator('.pg.on .th[data-id="public2"]').waitFor();
  const trash=await frame.locator('.pg.on .th[data-id="deleted"]').count();
  console.log('when locked',{cover,trash});
  if(!observe){
    assert.equal(cover,0);
    assert.equal(trash,0);
    assert.doesNotMatch(await frame.locator('.al-tab.on').innerText(),/私密角色/);
    await frame.locator('.pg.on [data-a="restoreAll"]').click();
    await frame.waitForFunction(()=>!WarmthAlbum.byId('public2').del);
    assert.ok(await frame.evaluate(()=>WarmthAlbum.byId('deleted').del>0));
  }
  await pop();
  if(process.env.ALBUM_PRESS==='1'){
    // A local refresh replaces the navigation controls between down
    // and up on older builds. Exercise both cancellation and activation
    // with real input. Never call the private page action directly.
    await frame.locator('.pg[data-key="sys:trash"]').waitFor({state:'detached'});
    const press=async(cancel,title)=>{
      await priv.scrollIntoViewIfNeeded();
      const box=await priv.boundingBox();
      const original=await priv.elementHandle();
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await page.mouse.down();
      await frame.evaluate(async title=>{
        const db=WarmthAlbum, albums=await db.albums();
        albums.find(a=>a.cover==='locked').n=title;
        await db.saveAlbums(albums);
      },title);
      // Span at least two of the coalesced 40 ms refresh windows.
      await frame.waitForTimeout(150);
      const stayed=await original.evaluate(button=>button.isConnected);
      if(cancel)await page.mouse.move(2,2);
      await page.mouse.up();
      assert.ok(stayed,'the original button must survive a press');
      await frame.waitForFunction(s=>AL.S.A.some(a=>a.n===s),title);
      assert.equal(await unlocked(),false);
      if(cancel){
        assert.equal(await frame.locator('.pg[data-key="sys:private"]').count(),0);
        assert.equal(await modal.count(),0);
      }
    };
    await press(true,'色票甲');
    await press(false,'色票');
    console.log('A cancelled press stays put, the next press opens the locked album');
  }else await priv.click();
  await pad(pin);
  const tile=frame.locator('.pg.on .th[data-id="locked"]');
  await tile.waitFor();
  assert.equal(await unlocked(),true);
  await tile.click();
  const viewer=frame.locator('.vw.on img[data-vi="locked"]');
  await viewer.waitFor();
  await home();
  const after=await unlocked();
  assert.equal(await launch(),frame);
  console.log('after Home',{unlocked:after,viewer:await viewer.isVisible()});
  if(!observe){
    assert.equal(after,false);
    assert.equal(await viewer.isVisible(),false);
    assert.equal(await tile.isVisible(),false);
    await shot('gate');
    const gate=frame.getByRole('button',{name:'重新解鎖'});
    await gate.click();
    await pad('915703');
    await checkRefusal();
    await pad(pin);
    await viewer.waitFor();
    assert.equal(await unlocked(),true);
    await frame.locator('.vw.on button[data-v=close]').click();
    await frame.locator('.pg.on [data-a=relock]').click();
    await priv.waitFor();
    assert.equal(await unlocked(),false);
    await priv.click();
    await pad(pin.slice(0,-1));
    // Cancel before the delayed final key can produce an unlock.
    await modal.evaluate((s,last)=>{
      s.querySelector('[data-k="'+last+'"]').click();
      s.querySelector('[data-k="x"]').click();
    },pin.at(-1));
    await frame.locator('.sheet .keys').waitFor({state:'detached'});
    assert.equal(await unlocked(),false);
    assert.equal(await tile.isVisible(),false);
    await frame.locator('.pg.on [data-a=unlock]').click();
    await pad(pin);
    await tile.waitFor();
    await home();
    assert.equal(await unlocked(),false);
    assert.equal(await launch(),frame);
    await frame.getByRole('button',{name:'回到一般相簿'}).click();
    await tab.waitFor();
    assert.equal(await unlocked(),false);
    assert.equal(await viewer.isVisible(),false);
    console.log('Private cover, trash, restore, real PIN UI, cancellation, viewer and Home relock passed.');
    if(process.env.ALBUM_LINK==='1'){
      const other=await page.context().newPage();
      other.on('pageerror',e=>errors.push(e.message));
      await other.goto(base+'/offline.html');
      await other.addScriptTag({url:base+'/yw-idn.js'});
      await other.addScriptTag({url:base+'/os/album-store.js'});
      await other.waitForFunction(()=>window.WarmthAlbum);
      const count=await other.evaluate(async()=>(await WarmthAlbum.all()).length);
      assert.equal(count,4);
      await page.bringToFront();
      await frame.locator('.al-nav button[data-t="photos"]').click();
      await frame.locator('.th[data-id="public1"]').first().click();
      const active=frame.locator('.vw.on img[data-vi="public1"]');
      await active.first().waitFor();
      await other.evaluate(()=>WarmthAlbum.patch('public1',p=>{p.priv=true;}));
      await frame.waitForFunction(()=>WarmthAlbum.byId('public1')?.priv && !document.querySelector('.al-checking'));
      await active.first().waitFor({state:'detached',timeout:4200});
      await frame.locator('.th[data-id="public1"]').first().waitFor({state:'hidden'});
      assert.equal(await unlocked(),false);
      await home();
      await other.evaluate(async()=>{
        const c=document.createElement('canvas');
        c.width=60; c.height=36;
        const blob=await new Promise(resolve=>c.toBlob(resolve));
        await WarmthAlbum.add(blob,{id:'another',name:'另一個應用.png'});
      });
      assert.equal(await launch(),frame);
      await frame.locator('.th[data-id="another"]').first().waitFor();
      await other.evaluate(async()=>{
        await WarmthAlbum.trash('another');
        await WarmthAlbum.destroy('another');
      });
      // Soft deletion hides the thumbnail. The second committed change
      // removes the row. Verify both notifications without assuming that
      // a different tab has already consumed the latter when the first lands.
      await frame.locator('.th[data-id="another"]').first().waitFor({state:'detached'});
      await frame.waitForFunction(()=>WarmthAlbum.byId('another')===null);
      assert.equal(await frame.evaluate(()=>WarmthAlbum.byId('another')),null);
      await tab.click();
      await priv.click();
      await pad(pin);
      await tile.waitFor();
      await other.evaluate(async pin=>{
        const db=WarmthAlbum;
        if(!await db.unlock(pin))throw Error('fixture lock not found');
        await db.setLock('357019');
      },pin);
      await frame.getByRole('button',{name:'重新解鎖'}).click({timeout:4600});
      await pad(pin);
      await checkRefusal();
      await pad('357019');
      await tile.waitFor();
      await other.close();
      console.log('Private change in active viewer, cross-app addition while parked, removal and changed PIN passed.');
    }
  }
  assert.deepEqual(errors,[]);
} catch(error) {
  if(process.env.ALBUM_SHOTS)await page.screenshot({path:process.env.ALBUM_SHOTS+'/error.png',timeout:3000}).catch(()=>{});
  throw error;
} finally {await browser.close();srv.close();}
