import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/bank',size:'small'});
  p.setDefaultTimeout(40000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const tab=name=>p.getByRole('tab',{name,exact:true}).last();
  const inp=name=>p.getByLabel(name,{exact:true}).last();
  const addCard=btn('新增銀行卡');
  await addCard.waitFor();
  assert.equal(await addCard.innerText(),'新增');
  assert.ok(await p.locator('.le .cz-ph-t h1').evaluate(async h=>{
    await document.fonts.ready;
    return h.getBoundingClientRect().height<=parseFloat(getComputedStyle(h).lineHeight)+1;
  }),'360px 寬時銀行卡頁標題應維持單行');
  await addCard.click();
  await inp('銀行名稱').fill('測試銀行');
  await inp('卡片尾號').fill('0000000000001234');
  assert.equal(await inp('卡片尾號').inputValue(),'1234');
  await inp('現在有多少').fill('10000');
  await btn('加進來').click();
  await p.waitForSelector('.le-carousel');
  assert.match(await p.locator('.le-card-track').innerText(),/1234/);
  assert.deepEqual(await overflow(p),[]);
  await btn('遮住金額').click();
  assert.doesNotMatch(await p.locator('.le-card-track').textContent(),/1234|10,000/);
  await btn('顯示金額').click();
  const originalSize=p.viewportSize();
  await p.setViewportSize({width:320,height:740});
  const layout=await p.locator('.le-card-track .is-kitten').first().evaluate(async card=>{
    const root=document.documentElement.style,scale=root.getPropertyValue('--scale');
    try{
      root.setProperty('--scale','1.35');
      await document.fonts.ready;
      const box=s=>card.querySelector(s).getBoundingClientRect();
      const bounds=card.getBoundingClientRect(),label=box('.le-card-label'),stamp=box('.le-stamp');
      const line=card.querySelector('.le-card-label > span:last-child');
      return {
        fits:line.scrollWidth<=line.clientWidth+1 && line.innerText.includes('1234'),
        clear:label.right<bounds.left+bounds.width*.59 && label.bottom<stamp.top && stamp.bottom<box('.le-cov-n').top
      };
    }finally{root.setProperty('--scale',scale);}
  });
  assert.deepEqual(layout,{fits:true,clear:true});
  await p.setViewportSize(originalSize);
  const data=await p.evaluate(async()=>{
    const [L,T,S]=await Promise.all(['modules/ledger/data','core/time','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const store=S.store;
    const a=L.accounts()[0],b=L.saveAcc(null,{type:'bank',title:'外幣',currency:'USD',now:10,cardGroup:a.id});
    const t=T.today(),y=T.addDays(t,-1);
    const check=()=>[L.balance(a),L.balance(b),L.total(L.pick({})).out,L.total(L.pick({})).in];
    const one=L.moveWithFee({currency:'TWD',account:a.id,to:b.id,amount:3000,date:y},{received:100,fee:15});
    const first=check();
    L.moveWithFee({...one,amount:3060},{received:102,fee:20});
    const next=check();
    const count=L.pick({}).length;
    L.drop(one);
    const removed=check();store.undo();
    const undo=check();
    const edit=L.saveAcc(a.id,{title:a.title,now:7000});
    const old=L.balance(edit,y),now=L.balance(edit);
    let duplicate,shift;
    try{L.saveAcc(null,{title:'重複',type:'bank',currency:'USD',cardGroup:a.id});}catch{duplicate=true;}
    try{L.saveAcc(a.id,{title:'修改',currency:'USD'});}catch{shift=true;}
    const c=L.saveAcc(null,{title:'旅行信用卡',type:'card',now:0,bank:{last4:'9026',remind:5},close:12,due:8});
    const prev=L.billOf(c).last;
    const x=L.save({title:'項目',type:'out',amount:1500,date:prev,account:c.id,category:'daily'});
    L.save({title:'新項目',type:'out',amount:320,date:t,account:c.id,category:'daily'});
    L.refund(x,{amount:100});
    L.moveWithFee({currency:'TWD',account:a.id,to:c.id,amount:400,date:t});
    const bill=L.billOf(c);
    return {first,next,count,removed,undo,old,now,duplicate,shift,tail:a.bank.last4,linked:b.bank.last4,full:JSON.stringify(a).includes('0000000000001234'),
      bill:[bill.owed,bill.left,bill.paid,bill.credits,bill.fresh],net:L.total(L.pick({})).out};
  });
  assert.deepEqual(data,{first:[6985,110,15,0],next:[6920,112,20,0],count:2,removed:[10000,10,0,0],undo:[6920,112,20,0],
    old:6920,now:7000,duplicate:true,shift:true,tail:'1234',linked:'1234',full:false,bill:[1500,1000,400,100,320],net:1740});
  await btn('下一張卡').click();
  await btn('信用卡帳單').waitFor();
  await tab('列表').click();
  assert.equal(await p.locator('.le-bank-list .le-accline').count(),3);
  await btn('遮住金額').click();
  assert.doesNotMatch(await p.locator('.le-bank-page').innerText(),/1234|9026|1,320|1,000/);
  await btn('顯示金額').click();
  await btn('信用卡帳單').click();
  await p.waitForSelector('.le-credit-sum');
  const summary=await p.locator('.le-credit-sum').innerText();
  for(const num of ['1,500','1,000','320','400','100','5 天'])assert.ok(summary.includes(num),summary);
  await p.locator('.le-difference summary').click();
  await inp('實際帳單金額').fill('1520');
  await p.getByText(/銀行帳單多了.*20/).waitFor();
  await tab('還款與抵扣').click();
  assert.deepEqual(await overflow(p),[]);
  const [file]=await Promise.all([p.waitForEvent('download'),btn('匯出帳單').click()]);
  assert.ok(file.suggestedFilename().endsWith('.csv'));
  assert.deepEqual(p.errors,[]);
  console.log('✓ 手動建卡、手續費跟隨轉帳復原、外幣到帳、歷史餘額、隱藏與匯出信用卡帳單');
});
