import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
await withBrowser(async({open})=>{
  const page=await open({path:'/__chizu_host.html',size:'phone'});
  page.setDefaultTimeout(65000);
  await page.evaluate(()=>{
    window.WarmthOS={current:'Chizu',nav(){},subscribe(){return ()=>{};}};
    window.seen=[];window.allowed=false;
    const events=new Set();
    window.gate=on=>{allowed=on;events.forEach(f=>f());};
    window.YWDevice={
      platform:'android-native',
      privacy:{enabled:k=>allowed&&k==='notifications.read'},
      on:(k,fn)=>{events.add(fn);return ()=>events.delete(fn);},
      apps:{find:k=>({name:k==='line'?'LINE':'微信'})},
      notifications:{
        status:async()=>({ok:true,enabled:true,access:'granted',apps:['line','wechat'],by:'android'}),
        async recent(args){
          seen.push(args);
          const item={app:'line',title:'付款成功',at:Date.now()};
          return {ok:true,by:'android',items:[
            {...item,key:'1',text:'實付金額 NT$ 55\n商家：山城\n此處不可保存'},
            {...item,key:'2',text:'實付金額 NT$ 22\n驗證碼 7654'},
            {...item,key:'3',app:'wechat',text:'實付金額 NT$ 110'},
            {...item,key:'4',text:'實付金額 NT$ 85\n商家：小店'}
          ]};
        }
      }
    };
    document.body.replaceChildren();
    const f=document.createElement('iframe');
    f.src='/chizu/#/ledger';f.width='340';f.height='732';
    document.body.appendChild(f);
  });
  const p=await (await page.waitForSelector('iframe')).contentFrame();
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{const m=await import('/chizu/modules/ledger/incoming.mjs');m.incoming('','notice');});
  const btn=name=>p.getByRole('button',{name,exact:true});
  const ledger=()=>p.evaluate(async()=>(await import('/chizu/modules/ledger/data.mjs')).pick());
  const openSource=()=>btn('查看已授權來源').click();
  await openSource();await p.getByText(/先在餘溫/).waitFor();
  assert.deepEqual(await page.evaluate(()=>seen),[]);
  const read=async()=>{
    await page.evaluate(()=>gate(true));await openSource();
    await btn('付款來源').click();
    await p.getByText('LINE',{exact:true}).last().click();await btn('讀取通知').click();
    await p.waitForSelector('.le-notices input');
    const inputs=p.locator('.le-notices input');
    assert.equal(await inputs.count(),2);
    assert.doesNotMatch(await p.locator('.le-notices').innerText(),/不可保存|7654|110/);
    assert.deepEqual(await overflow(p),[]);
    await inputs.first().check();
    await btn('核對 1 筆').click();await p.waitForSelector('.le-bat');
    assert.deepEqual(await ledger(),[]);
  };
  await read();await page.evaluate(()=>gate(false));
  await p.locator('.le-bat').waitFor({state:'hidden'});assert.deepEqual(await ledger(),[]);
  await read();
  const requests=await page.evaluate(()=>seen);
  assert.ok(requests.length===2&&requests.every(x=>x.by==='chizu.ledger'&&x.app==='line'&&x.limit===20));
  await btn('確認記帳').click();
  await p.locator('.le-incoming').waitFor({state:'hidden'});
  const out=await ledger();
  assert.equal(out.length,1);assert.equal(out[0].amount,55);assert.equal(out[0].shop,'山城');
  assert.doesNotMatch(JSON.stringify(out),/不可保存|7654/);
  assert.deepEqual(page.errors,[]);
  console.log('✓ Android 模擬來源、撤回權限關閉預覽、指定一筆且經確認才入帳');
});
