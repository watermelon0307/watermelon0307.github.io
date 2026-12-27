import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  for(const platform of ['ios-native','android-native']){
  const shell=await open({path:'/__chizu_host.html',size:'phone'});
  shell.setDefaultTimeout(60000);
  await shell.evaluate(platform=>{
    window.WarmthOS={current:'Chizu',nav(){},subscribe(){return ()=>{};}};
    window.shared=[];
    window.YWDevice={platform,async call(method,args){
      if(method!=='widget.wallet')return {ok:false};
      shared.push({...args});return {ok:true,active:false};
    }};
    document.body.replaceChildren();
    const f=document.createElement('iframe');
    f.src='/chizu/#/ledger';f.width='390';f.height='844';
    document.body.appendChild(f);
  },platform);
  const anchor=await shell.waitForSelector('iframe'),p=await anchor.contentFrame();
  // 在別的頁面隱藏金額，也要清除上一次獲准顯示的摘要。
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true);});
  await shell.waitForFunction(()=>shared.some(x=>x.action==='clear'));
  await shell.evaluate(()=>{shared=[];});
  await p.evaluate(async()=>{
    (await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',undefined);
    location.hash='#/ledger/widgets';
  });
  await p.waitForSelector('.mc-hub');
  const btn=name=>p.getByRole('button',{name,exact:true});
  const sent=()=>shell.evaluate(()=>shared.filter(x=>x.action==='save'));
  await p.evaluate(async()=>{
    const [L,T,{store}]=await Promise.all(['modules/ledger/data','core/time','core/store'].map(path=>import('/chizu/'+path+'.mjs')));
    L.save({amount:820,title:'生活用品',type:'out',shop:'家附近的商店',category:'shop'});
    L.setBudget('all',2740);
    store.create('sub',{title:'私人服務',type:'out',amount:149,start:T.today(),next:T.addDays(T.today(),1),every:{unit:'month',n:1},auto:false,as:'sub'});
    store.create('fund',{title:'旅行基金',goal:20000,logs:[{at:T.today(),n:8500}]});
  });
  assert.equal((await sent()).length,0);
  if(platform==='android-native'){
    await btn('加入桌面').click();
    await shell.waitForFunction(()=>shared.some(x=>x.action==='pin'));
    assert.deepEqual(await shell.evaluate(()=>shared.find(x=>x.action==='pin')),{action:'pin',approved:true});
  }
  await btn('摘要目標').click();await p.getByText('旅行基金',{exact:true}).last().click();
  await btn('預覽分享內容').click();await btn('取消').last().click();
  assert.equal((await sent()).length,0);
  await btn('預覽分享內容').click();await btn('分享本次摘要').click();
  await btn('更新今日摘要').waitFor();
  assert.deepEqual(await sent(),[{action:'save',approved:true,currency:'TWD',spending:820,available:1920,progress:.425,renewal:149}]);
  await p.evaluate(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true);});
  await shell.waitForFunction(()=>shared.some(x=>x.action==='clear'));
  assert.equal(await btn('預覽分享內容').isDisabled(),true);
  assert.equal(await shell.evaluate(()=>/家附近|生活用品|私人服務|旅行基金/.test(JSON.stringify(shared))),false);
  assert.deepEqual(shell.errors,[]);
  await shell.close();
  console.log('✓ '+platform+' 單次摘要預覽、取消、確認數字、隱藏時撤回與交易資訊隔離');
  }
});
