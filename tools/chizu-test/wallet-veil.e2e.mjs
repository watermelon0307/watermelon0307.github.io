// 遮蔽狀態下，編輯、複製、退款等入口不能透過輸入框、提示或讀屏帶出原金額。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',reduced:true,fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    const {store}=await import('/chizu/core/store.mjs');
    const [L,fix,sched,M,share,B,F,D]=await Promise.all(['data','fixed','scheduled-form','form','share','budget','funds','dues'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{type:'cash',title:'日常',now:6000});
    const e={type:'out',date:'2026-12-25',title:'車票',amount:875,account:a.id,currency:'CNY',category:'trip'};
    const t=L.save(e);
    const s=L.saveSub(null,{...e,as:'sub',title:'音樂',start:'2026-12-27',every:{unit:'month',n:1},auto:false});
    L.setBudget('all',875);
    const f=store.create('fund',{title:'旅行',goal:875,logs:[]});
    window.launchVeil={
      edit:()=>M.openEntry({id:t.id}),copy:()=>M.openEntry({...e}),empty:()=>M.openEntry(),
      refund:()=>share.openRefund(t),settle:()=>share.openSettle({from:'me',to:'friend',amount:875}),
      plan:()=>sched.editPlan('out',s),pay:()=>sched.payPlan(s),sub:()=>fix.openSub(s.id),
      newSub:()=>fix.openSub(null,{amount:875}),fund:()=>F.editFund(f.id),
      budget:()=>B.openBudget('all'),claim:()=>D.openClaim(t),
      hide:()=>settings.set('ledger.veil',true),check:()=>[L.veiled(),store.get(t.id).amount,L.balance(store.get(a.id))]
    };
    window.launchVeil.hide();
  });
  const openSheet=name=>p.evaluate(key=>{window.launchVeil[key]();},name);
  const masked=p.locator('.le-hidden-form'),amount=p.locator('.le-amt input');
  const dismiss=async()=>{
    await masked.getByRole('button',{name:'關閉',exact:true}).click();
    await masked.waitFor({state:'detached'});
  };
  const verify=async key=>{
    await masked.waitFor();
    assert.equal(await p.locator('input,textarea,[title],[aria-label]').evaluateAll(els=>els.some(el=>[el.value,el.title,el.getAttribute('aria-label')].some(s=>s?.includes('875')))),false,key);
    assert.doesNotMatch(await p.locator('body').innerText(),/875/,key);
  };
  for(const key of ['edit','copy','refund','settle','plan','pay','sub','newSub','fund','budget','claim']){
    if(key==='copy')await p.evaluate(()=>{document.documentElement.style.fontSize='135%';});
    await openSheet(key);
    await verify(key);
    if(key==='copy'||key==='edit'){
      const safe=await masked.evaluate(el=>Array.from(el.querySelectorAll('button')).every(b=>{
        const box=b.getBoundingClientRect();
        return box.x>=14&&box.right<=innerWidth-14&&box.height>=40&&b.scrollWidth<=b.clientWidth+1;
      }));
      assert.equal(safe,true,'保持左右留白與足夠的點擊範圍');
    }
    await dismiss();
    if(key==='copy')await p.evaluate(()=>{document.documentElement.style.fontSize='';});
  }
  await openSheet('edit');
  await masked.getByRole('button',{name:'顯示金額並編輯'}).click();
  await amount.waitFor();
  assert.equal(await amount.inputValue(),'875');
  await openSheet('hide');
  await verify('編輯中切換遮蔽');
  assert.equal(await amount.count(),0);
  await dismiss();

  await openSheet('empty');
  await amount.waitFor();
  assert.equal(await amount.inputValue(),'');
  assert.deepEqual(await p.evaluate(()=>window.launchVeil.check()),[true,875,5125]);
  assert.deepEqual(await overflow(p),[]);
  await p.getByRole('button',{name:'3',exact:true}).last().click();
  assert.equal(await amount.inputValue(),'3');
  await p.getByRole('button',{name:'記下來',exact:true}).last().click();
  await amount.waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(()=>window.launchVeil.check()),[true,875,5122]);
  assert.doesNotMatch(await p.locator('body').innerText(),/875|5,122/);
  console.log('舊金額與收據不預填、編輯中遮蔽、空白新增可用');
});
