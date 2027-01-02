// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser(
  process.env.QUICK_WIDE==='1'?{width:1150,height:800}:{width:375,height:812},[],{mobileTouch:true});
page.setDefaultTimeout(45000);
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);

  const rows=Number(process.env.QUICK_ROWS||250);
  assert(Number.isInteger(rows)&&rows>=64&&rows<=2000);
  await page.evaluate(async rows=>{
    const {db,now}=YWVecMemApp, t=now().getTime(), table={};
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const data=JSON.stringify({proactiveOff:true});
    db.tx(()=>{
      for(let n=0;n<rows;++n){
        const id='rest_'+n;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'本機訪客 '+n,data,t+n,t+n);
        table[id]={rk:'備註 '+n,grp:n%2?'收藏':'OC',color:'#426553',sig:{t:'個人 '+n,wl:{['room_'+n]:'對話簽名 '+n}}};
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'room_'+n,JSON.stringify([id]),t+n,t+n,t+n);
      }
    });
    db.run("UPDATE conversations SET pinned=1 WHERE id IN ('room_1','room_2','room_4')");
    localStorage.setItem(YWQuick.KEYS.chars,JSON.stringify(table));
    localStorage.setItem('warmth.wx.hidden',JSON.stringify({room_1:t+1000000}));
    localStorage.setItem(YWQuick.KEYS.cfg,JSON.stringify({tabs:['rest_1','rest_4'],pinOrd:['room_4','room_2']}));
    localStorage.setItem(YWQuick.KEYS.local,JSON.stringify({recent:['rest_1','rest_2','rest_3']}));
    await __yuwenLocal.flush();
    WarmthOS.nav('Main.dc.html',{});
  },rows);
  await page.waitForFunction(rows=>{
    const w=document.querySelector('.wos-win.top[data-page="Main"] iframe')?.contentWindow;
    if(!w?.YWQuickChat || Object.keys(w.WOS.instance()?.__live?.convOf||{}).length<rows)return false;
    window.hostedChat=w;
    return true;
  },rows,{timeout:65000});
  const f=page.frames().find(f=>f.url().includes('Main.dc.html'));
  await f.waitForFunction(()=>window.WXM?.isHidden && window.WOS?.isCurrentProfile());
  const stats=await f.evaluate(()=>{
    const get=Storage.prototype.getItem, counts={book:0,archive:0};
    Storage.prototype.getItem=function(k){
      if(k===YWQuick.KEYS.chars)counts.book++;
      if(k===WXM.KEY)counts.archive++;
      return get.apply(this,arguments);
    };
    const label='[aria-label="切換角色"]';
    YWQuickChat.switcher();
    const first=document.querySelector(label);
    const result={...counts,buttons:first.querySelectorAll('[data-q="go"]').length};
    YWQuickChat.switcher();
    result.dialogs=document.querySelectorAll(label).length;
    Storage.prototype.getItem=get;
    return result;
  });
  console.log('switcher',rows,JSON.stringify(stats));
  assert.equal(stats.dialogs,1);
  assert.ok(stats.buttons>0 && stats.buttons<=36);
  assert.ok(stats.book<=2 && stats.archive<=2);
  const panel=f.locator('.yq-switch.in .yq-card');
  await panel.waitFor();
  const select=choice=>panel.locator('[data-q="t"][data-v="'+choice+'"]').click();
  const tags=()=>panel.locator('[data-q="tab"]').evaluateAll(list=>list.map(button=>button.dataset.v));
  const buttons=panel.locator('[data-q="go"]');
  const current=()=>f.evaluate(()=>document.activeElement.closest('[data-row]')?.getAttribute('aria-posinset'));
  assert.equal((await tags()).includes('rest_1'),false);
  await select('pin');
  assert.deepEqual((await tags()).filter(k=>k.startsWith('rest_')),['rest_4','rest_2']);
  await select('arch');
  assert.deepEqual(await tags(),['rest_1']);
  assert.match(await buttons.first().innerText(),/備註 1/);
  assert.match(await buttons.first().innerText(),/對話簽名 1/);
  await select('tabs');
  assert.deepEqual(await tags(),['rest_4']);
  await select('g:OC');
  assert.equal(await panel.locator('[data-row]').first().getAttribute('aria-setsize'),String(Math.ceil(rows/2)));
  assert.ok((await tags()).every(k=>k.startsWith('rest_') && Number(k.slice(5))%2===0));
  await select('g:收藏');
  assert.equal(await panel.locator('[data-row]').first().getAttribute('aria-setsize'),String(Math.floor(rows/2)-1));
  const all=await tags();
  assert.ok(all.every(k=>k!=='rest_1' && Number(k.slice(5))%2===1));
  const picked=all[1];
  await panel.locator('[data-q="tab"]').nth(1).click();
  await panel.locator('[data-q="tab"][data-v="'+picked+'"][aria-pressed=true]').waitFor();
  await select('tabs');
  assert.deepEqual(await tags(),['rest_4',picked]);
  await select('talk');
  const total=Number(await panel.locator('[data-row]').first().getAttribute('aria-setsize'));
  assert(total>=rows-1);
  await buttons.first().focus();
  await page.keyboard.press('End');
  await f.waitForFunction(total=>document.activeElement.closest('[data-row]')?.getAttribute('aria-posinset')===total,String(total));
  assert.equal(await current(),String(total));
  await page.keyboard.press('ArrowUp');
  assert.equal(await current(),String(total-1));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await current(),String(total));
  await page.keyboard.press('Home');
  assert.equal(await current(),'1');
  await panel.locator('.yq-body').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await f.waitForFunction(n=>document.querySelector('.yq-switch [data-row="'+(n-1)+'"]'),total);
  const bounded=await panel.evaluate(root=>{
    const rows=Array.from(root.querySelectorAll('[data-row]'));
    const body=root.querySelector('.yq-body');
    const indexes=rows.map(r=>Number(r.dataset.row));
    return {n:rows.length,ordered:indexes.every((val,i)=>!i||val>indexes[i-1]),first:document.activeElement.closest('[data-row]')?.dataset.row,
      overflow:body.scrollWidth-body.clientWidth};
  });
  assert(bounded.n<=36 && bounded.ordered);
  assert.equal(bounded.first,'0','lost focus during native scroll');
  assert(bounded.overflow<=2);
  await panel.locator('.yq-body').evaluate(el=>{el.scrollTop=0;});
  await select('pin');
  assert.deepEqual((await tags()).filter(k=>k.startsWith('rest_')),['rest_4','rest_2']);
  // Archive can change from another window before a visible row is tapped.
  await f.evaluate(()=>{
    WXM.hide('room_4');
    document.querySelector('.yq-switch [data-q=tab][data-v="rest_4"]').parentElement.querySelector('[data-q=go]').click();
  });
  assert.deepEqual((await tags()).filter(k=>k.startsWith('rest_')),['rest_2']);
  await f.evaluate(()=>YWQuick.setChar('rest_2',{rk:'新備註'}));
  await panel.getByText('新備註',{exact:true}).waitFor();
  await panel.getByText('新備註',{exact:true}).click();
  await f.waitForFunction(()=>YWQuickChat.who()?.id==='rest_2');
  await panel.waitFor({state:'detached'});
  await f.evaluate(()=>YWQuickChat.switcher());
  await panel.waitFor();
  await f.evaluate(()=>top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other'}})));
  await panel.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('✓ Direct role switch, compact list, tabs, archive, signatures, owner, keyboard and native scrolling');
}finally{
  await browser.close();
  srv.close();
}
