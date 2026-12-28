import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/widgets',size:'phone'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.mc-preview');
  const count=await p.evaluate(async()=>{
    const [L,{store},T,{widgets},{settings},{render,h},{lock,ready}]=await Promise.all(
      ['modules/ledger/data','core/store','core/time','core/registry','core/settings','core/lib','modules/ledger/lock'].map(s=>import('/chizu/'+s+'.mjs')));
    await ready;
    const list=[...widgets.values()].filter(w=>w.module==='ledger');
    const loaded=await Promise.all(list.map(w=>w.load()));
    const failed=[],node=document.createElement('div');
    function check(hidden=false){
      for(const [i,C] of loaded.entries()){
        const name=list[i].id;
        try{
          const line=C.line();
          if(!line.text||!line.to)failed.push(name+' 無法開啟');
          for(const size of ['s','l']){
            render(h(C,{size,cfg:{}}),node);
            const s=line.text+node.textContent;
            if(!node.textContent||/undefined|NaN|Infinity/.test(s))failed.push(name+' '+s);
            if(hidden&&(!/上鎖|已隱藏/.test(s)||/蜜桃茶|午後書店|手帳基金|158|920|國語課/.test(s)))failed.push(name+' 遮蔽失效');
            render(null,node);
          }
        }catch(e){failed.push(name+' '+e.message);}
      }
    }
    check();
    const cash=L.saveAcc(null,{title:'現金',type:'cash',now:200});
    const card=L.saveAcc(null,{title:'卡片',type:'card',now:-50});
    L.save({amount:158,type:'out',account:cash.id,category:'food',title:'蜜桃茶',shop:'午後書店'});
    L.save({amount:10,type:'move',account:cash.id,to:card.id,title:'提領'});
    L.save({amount:900,type:'in',account:cash.id,title:'薪水',category:'pay'});
    L.save({amount:3,type:'out',currency:'USD',title:'未換算'});
    L.setBudget('all',920);
    store.create('fund',{title:'手帳基金',goal:3000,logs:[{at:T.today(),n:500}]});
    store.create('sub',{title:'國語課',type:'out',amount:50,account:cash.id,start:T.today(),next:T.addDays(T.today(),1),every:{unit:'month',n:1},auto:true,as:'sub'});
    check();
    const summary=Object.fromEntries(loaded.map((C,i)=>[list[i].id,C.line().text]));
    settings.set('ledger.veil',true);check(true);settings.set('ledger.veil',false);
    const old=lock.value;lock.value={...old,on:true,open:false};check(true);lock.value=old;
    return {count:list.length,failed,summary};
  });
  assert.equal(count.count,86);assert.deepEqual(count.failed,[]);
  assert.match(count.summary['ledger.net'],/742/);
  assert.match(count.summary['ledger.daySpend'],/158/);
  const btn=name=>p.getByRole('button',{name,exact:true});
  await btn('消費月曆').click();
  await p.waitForSelector('.mc-calendar');assert.ok(await p.locator('.mc-calendar a').count()>=28);
  await btn('卡片樣式').click();await p.getByText('像素',{exact:true}).last().click();
  await btn('加入今日').click();await btn('儲存變更').waitFor();await btn('支出分類占比').click();
  await btn('加入今日').click();await btn('儲存變更').waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(()=>location.hash='#/today');
  await p.waitForSelector('.td-w .mc-lines');await p.waitForSelector('.td-w .mc-pixel .mc-calendar');
  // 重開時刻意讓今日先畫出來，錢包和健康分兩批註冊。佈局本身沒有變。
  const delay=async name=>{
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await p.route('**/chizu/modules/'+name+'/module.mjs',async route=>{
      await gate;
      await route.continue();
    });
    return release;
  };
  const wallet=await delay('ledger'),health=await delay('health');
  try{
    await p.reload({waitUntil:'domcontentloaded'});
    const focus=await p.waitForSelector('.td-w[data-id="today.focus"]');
    wallet();
    await p.waitForSelector('.td-w .mc-pixel .mc-calendar');
    await p.waitForSelector('.td-w .mc-lines');
    health();
    await p.locator('.td-w[data-id="health.day"]').waitFor();
    assert.equal(await focus.evaluate(el=>el.isConnected),true);
  }finally{
    wallet();health();
    await p.unrouteAll({behavior:'wait'});
  }
  await p.waitForSelector('.td-board[aria-busy=false] .mc-pixel .mc-calendar');
  const dot=p.locator('.td-w .mc-pixel [aria-current=date]');
  assert.match(await dot.getAttribute('aria-label'),/158/);
  await dot.click();await p.waitForURL(/ledger\/journal\?day=/);
  await p.evaluate(()=>location.hash='#/ledger/widgets?tile=cal');
  await btn('移除小組件').click();await btn('加入今日').waitFor();
  // 只保留分類卡。註冊前不能誤報空佈局，註冊後仍遵守金額遮蔽。
  await p.evaluate(async()=>{
    const [{currentLayout,saveLayout},{settings}]=await Promise.all([
      import('/chizu/modules/today/layout.mjs'),import('/chizu/core/settings.mjs')]);
    const layout=currentLayout();
    saveLayout(layout.id,{items:layout.items.filter(x=>x.id.startsWith('ledger.'))});
    settings.set('ledger.veil',true);
    location.hash='#/today';
  });
  await p.waitForSelector('.td-w .mc-hidden');
  const resume=await delay('ledger');
  try{
    await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForSelector('.td-board[aria-busy=true] [role=status]');
    assert.doesNotMatch(await p.locator('.td-board').innerText(),/還沒有小工具|158/);
  }finally{
    resume();
    await p.unrouteAll({behavior:'wait'});
  }
  await p.locator('.td-board[aria-busy=false] .mc-hidden',{hasText:'內容已隱藏'}).waitFor();
  assert.equal(await p.locator('.td-w').count(),1);
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',false));
  await p.waitForSelector('.td-w .mc-lines');
  assert.match(await p.locator('.td-w .mc-lines').innerText(),/158/);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 86 種錢包小組件空白、資料、幣別與隱私，加入今日、分批載入、重開保留、日曆導覽和移除');
});
