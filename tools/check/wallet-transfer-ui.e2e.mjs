// Disposable local wallet, real SQLite, no external provider, keys or real funds.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async (page,base)=>{
  await page.evaluate(()=>{
    const app=YWVecMemApp, db=app.db;
    angelAdd('river',{proactiveOff:true});
    angelAdd('pines',{proactiveOff:true});
    db.setSetting('wallet_user',1000);
    db.setSetting('yw:voiceMessages',false);
    app.llm.get=()=>({name:'recording',stream:async(input,emit)=>{
      if(input.purpose&&!['chat','reply'].includes(input.purpose))return '{}';
      sim.calls++; emit('測試已收到。'); return '測試已收到。';
    }});
  });
  async function audit(){
    await page.evaluate(()=>{
      const app=YWVecMemApp,db=app.db;
      app.llm.get=()=>({name:'recording',stream:async(_,emit)=>{emit('本機測試。');return '本機測試。';}});
      // Let the real database commit, then hold and lose only the response.
      window.seenTx=[];
      window.holdTx=true;
      const local=window.fetch;
      window.fetch=async function(input,init){
        const url=new URL(input.url||input,location.href);
        if(url.pathname!=='/api/life/wallet/transfer')return local.call(this,input,init);
        const body=JSON.parse(init.body);
        if(url.searchParams.get('view')!=='receipt'||!body.opId)throw Error('missing receipt request');
        const entry={actor:body.characterId,amount:body.amount,id:body.opId};
        seenTx.push(entry);
        const response=await local.call(this,input,init);
        entry.status=response.status;
        if(window.holdTx) {
          window.holdTx=false;
          await new Promise(resolve=>{window.releaseTx=resolve;});
          delete window.releaseTx;
          throw new TypeError('Response lost after commit');
        }
        return response;
      };
      window.transfers=()=>({
        user:db.getSetting('wallet_user'),
        river:db.get("SELECT wallet FROM characters WHERE id='river'").wallet,
        pines:db.get("SELECT wallet FROM characters WHERE id='pines'").wallet,
        booked:db.get("SELECT count(*) n FROM pay_tx WHERE kind='b9_transfer'").n,
        wallet:db.get("SELECT count(*) n FROM wallet_tx WHERE kind='transfer' AND direction='to_char'").n,
        bubbles:db.all("SELECT meta FROM messages WHERE sender='user' AND kind='action'")
          .filter(m=>JSON.parse(m.meta).action?.type==='transfer').length
      });
    });
  }
  await audit();
  page.setDefaultTimeout(30000);
  // Pay sets up starting funds for new virtual characters on its first read.
  const initial=await page.evaluate(async()=>{
    const response=await fetch('/api/pay');
    if (!response.ok) throw new Error('initial wallet');
    return transfers();
  });
  assert.ok(initial.river>0 && initial.pines>0);
  const state=()=>page.evaluate(()=>transfers());
  const after=n=>({user:1000-12*n,river:initial.river+12*n,pines:initial.pines,booked:n,wallet:n,bubbles:n});
  assert.deepEqual(await state(),after(0));

  async function frame(name) {
    await page.waitForFunction(name=>Array.from(document.querySelectorAll('iframe')).some(f=>
      f.contentWindow?.location.pathname.endsWith('/os/'+name) && f.contentWindow?.WOS),name);
    return page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1);
  }
  const double=button=>button.evaluate(b=>{b.click();b.click();});
  const committed=async(n,requests)=>{
    await page.waitForFunction(()=>window.releaseTx);
    assert.deepEqual(await state(),after(n));
    const sent=await page.evaluate(()=>seenTx);
    assert.equal(sent.length,requests);
    assert.equal(sent.at(-1).status,200);
    assert.equal(sent.at(-1).actor,'river');
    assert.equal(sent.at(-1).amount,12);
  };
  const retry=async(n,count)=>{
    await page.waitForFunction(count=>seenTx.length===count&&seenTx.at(-1).status===200,count);
    const sent=await page.evaluate(()=>seenTx);
    assert.equal(sent.at(-1).id,sent.at(-2).id);
    assert.deepEqual(await state(),after(n));
  };
  await page.evaluate(()=>WarmthOS.nav('Pay.html'));
  const f=await frame('Pay.html');
  const open=async()=>{
    await f.locator('.py-act[data-v="tf"]').click();
    await f.locator('[data-s="who"][data-v="river"]').click();
    await f.locator('[data-in=amt]').fill('12');
    await f.locator('[data-in=note]').fill('同款備註');
  };
  await open();
  const ok=f.locator('.py-sheet [data-s=ok]');
  await double(ok);
  await committed(1,1);
  assert.ok(await ok.isDisabled());
  assert.ok(await f.locator('[data-in=amt]').isDisabled());
  await page.evaluate(()=>releaseTx());
  await f.getByText('重試轉帳',{exact:true}).waitFor();
  await ok.click();
  await retry(1,2);
  await ok.waitFor({state:'detached'});
  await open();
  await ok.click();
  await ok.waitFor({state:'detached'});
  assert.deepEqual(await state(),after(2));
  assert.ok(await page.evaluate(()=>seenTx[2].id!==seenTx[1].id));
  console.log('✓ 錢包重試共用收據，另開一筆同額轉帳會獨立入帳');
  await page.evaluate(()=>{window.holdTx=true;});
  const room=await page.evaluate(async()=>{
    const data=await (await fetch('/api/conversations')).json();
    return (Array.isArray(data)?data:data.conversations).find(c=>c.type==='direct'&&c.members.includes('river')).id;
  });
  await f.evaluate(id=>{WOS.conversationIntent.send(id);WOS.go('Main.dc.html');},room);
  const chat=await frame('Main.dc.html');
  await chat.waitForFunction(()=>{
    const i=WOS.instance();
    return i?.__xp && i.__live?.charOf[i.state.who]?.id==='river' && i.state.view==='chat';
  },null,{timeout:16000}).catch(async error=>{
    console.error('Chat frame',await chat.evaluate(()=>{const i=WOS.instance();return [i?.__xp,i?.state.view,i?.state.who,!!i?.__live,typeof i?.__transferLook,Object.values(i?.__live?.charOf||{}).filter(c=>c?.id==='river').length,document.querySelectorAll('script[src*="chat-plus"]').length]}));
    throw error;
  });
  // A small display-unit transfer must never be rounded UP to a whole yuan.
  const previous=await page.evaluate(()=>{
    const db=YWVecMemApp.db,value=db.getSetting('user',{});
    db.setSetting('user',{...value,world:'neon'});
    return value;
  });
  await chat.evaluate(()=>WOS.instance().payOpen('tf'));
  await chat.waitForFunction(()=>WOS.instance().state.pay?.per===500 && !WOS.instance().state.pay.checking);
  await chat.evaluate(()=>WOS.instance().payPick(12));
  await chat.waitForFunction(()=>+WOS.instance().state.pay.amt===12);
  await chat.evaluate(()=>WOS.instance().payNext());
  assert.deepEqual(await chat.evaluate(()=>{
    const i=WOS.instance(),ui=i.payVals();
    return [i.state.pay.ph,ui.dis,ui.unit,ui.quick[0].n];
  }),['form',true,'虹幣','500']);
  await chat.getByText(/請輸入 500 虹幣/).waitFor();
  await chat.evaluate(()=>WOS.instance().payPick(1000));
  await chat.waitForFunction(()=>WOS.instance().state.pay.amt==='1000');
  await chat.evaluate(()=>WOS.instance().payNext());
  await chat.waitForFunction(()=>WOS.instance().state.pay.ph==='confirm');
  assert.deepEqual(await chat.evaluate(()=>{
    const i=WOS.instance(),ui=i.payVals();
    const info=[ui.amtT,ui.after,ui.bal];
    i.payClose();
    return info;
  }),['1,000','487,000','488,000']);
  await chat.waitForFunction(()=>!WOS.instance().state.pay);
  await page.evaluate(prev=>YWVecMemApp.db.setSetting('user',prev),previous);
  await chat.evaluate(()=>WOS.instance().payOpen('tf'));
  await chat.waitForFunction(()=>WOS.instance().state.coins===976 && WOS.instance().state.pay.unit==='元' && !WOS.instance().state.pay.checking);
  await chat.evaluate(()=>WOS.instance().payPick(12));
  await chat.waitForFunction(()=>+WOS.instance().state.pay.amt===12);
  await chat.evaluate(()=>WOS.instance().payNext());
  const confirm=chat.getByText('確認轉帳',{exact:true});
  await confirm.waitFor();
  await double(confirm);
  await committed(3,4);
  await chat.getByText('轉帳中…',{exact:true}).waitFor();
  assert.deepEqual(await chat.evaluate(()=>{
    const i=WOS.instance();i.payOk();i.payBack();i.payClose();
    return [i.state.pay?.ph,i.state.coins,!!i.state.pay?.sending];
  }),['confirm',976,true]);
  await page.evaluate(()=>releaseTx());
  await chat.getByText('重試轉帳',{exact:true}).click();
  await retry(3,5);
  await chat.waitForFunction(()=>WOS.instance().state.coins===964);
  await chat.waitForFunction(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].filter(m=>m.from==='me'&&m.type==='tf'&&m.sid).length===3;
  });
  const visible=await chat.evaluate(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].filter(m=>m.from==='me'&&m.type==='tf').map(m=>[m.sid,m.st,m.skin]);
  });
  assert.equal(visible.length,3);
  assert.equal(new Set(visible.map(x=>x[0])).size,3);
  assert.deepEqual(visible.at(-1).slice(1),['got','orange']);
  console.log('✓ 對話頁只顯示已入帳的訊息和餘額，封面保留');
  const cid=await page.evaluate(async()=>{
    const list=await (await fetch('/api/conversations')).json();
    const id=(Array.isArray(list)?list:list.conversations).find(c=>c.type==='direct'&&c.members.includes('river')).id;
    await window.__yuwenLocal.flush();
    return id;
  });
  // Exercise the standalone Classic renderer, like classic-views.e2e.mjs.
  // The OS normally redirects this route into the current chat view.
  await page.route('**/warmth-os.js*',route=>route.fulfill({contentType:'text/javascript',
    body:'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")'}));
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({refresh_token:'fixture',user:{id:'u_angel'}})));
  await page.goto(base+'/index.html?from=intro&skipOnboarding#/chat/'+encodeURIComponent(cid),{waitUntil:'domcontentloaded'});
  await page.locator('#root .chat-scroll').waitFor();
  await audit();
  await page.locator('#root .cbtn.plus').evaluate(b=>b.click());
  await page.locator('#root .tool',{hasText:'轉帳'}).evaluate(b=>b.click());
  const classic=page.locator('button.btn.primary.block',{hasText:/^轉帳(中…)?$/});
  await classic.waitFor({state:'attached'});
  await page.locator('input.input[inputmode=numeric]').last().fill('12',{force:true});
  await double(classic);
  await committed(4,1);
  assert.ok(await classic.isDisabled());
  await page.evaluate(()=>releaseTx());
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('button.btn.primary.block')).some(b=>b.textContent==='轉帳'&&!b.disabled));
  await double(classic);
  await retry(4,2);
  await classic.waitFor({state:'detached'});
  console.log('✓ 經典版連按及斷線重試只入帳一次');
});
