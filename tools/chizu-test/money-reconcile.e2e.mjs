import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/review',size:'small'});
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-review');
  const {initial,repeat,stale,flags}=await p.evaluate(async()=>{
    const [L,R,{store},{today}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/store','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const bank=L.saveAcc(null,{type:'bank',title:'日常帳戶',now:1000});
    const pay=L.saveAcc(null,{type:'epay',title:'電子支付',now:50});
    const account=bank.id,other=pay.id,date=today(),base={date,currency:'TWD',account};
    const a=L.save({...base,title:'早午餐',amount:80,type:'out'});
    const t=L.moveWithFee({...base,type:'move',title:'轉帳',to:other,amount:160},{fee:5});
    const row={...base,title:'早午餐',amount:80,type:'out'};
    R.enqueue([row,row,{...base,type:'out',title:'轉帳',amount:165,transferHint:true},
      {...base,account:other,type:'in',title:'轉入',amount:160,transferHint:true}],'bank');
    const plan=()=>R.pending().map(d=>R.reconcilable(d,R.review(R.pending()).get(d.id)));
    const all=plan(),flags=all.map(m=>m?.records?.length||0).sort();
    let repeat=false,stale=false;
    try{R.reconcile(all);}catch{repeat=true;}
    const x=all.find(r=>r?.d.title==='早午餐');
    store.update(a.id,{note:'內容變動'});
    try{R.reconcile([x]);}catch{stale=true;}
    R.ignore([x.d.id]);
    window.goals={account,other,a:a.id,t:t.id,f:L.feeOf(t.id).id};
    return {initial:[L.balance(bank),L.balance(pay),R.pending().length],repeat,stale,flags};
  });
  assert.deepEqual(flags,[1,1,1,2]);
  assert.equal(repeat,true);
  assert.equal(stale,true);
  assert.deepEqual(initial,[755,210,3]);
  await btn('比對 3 筆已有交易').click();
  await p.waitForSelector('.le-reconcile-existing');
  const sheet=p.locator('.le-reconcile-existing');
  assert.equal(await sheet.locator('.le-crosscheck').count(),3);
  assert.match(await sheet.innerText(),/轉帳手續費/);
  assert.deepEqual(await overflow(p),[]);
  await btn('確認核對 3 筆',sheet).click();
  await sheet.waitFor({state:'hidden'});
  const after=await p.evaluate(async()=>{
    const [L,R,{store}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const {account,other,a,t,f}=goals;
    const banks=[account,other].map(id=>L.balance(store.get(id)));
    const flags=()=>[a,t,f].map(id=>Object.keys(store.get(id)?.checked||{}).length);
    const now=flags(),pending=R.pending().length,count=store.all('expense').length;
    L.save({...store.get(a),category:'other'});
    const kept=flags();
    L.save({...store.get(a),amount:86});
    L.moveWithFee({...store.get(t)},{fee:8});
    return {banks,now,pending,count,kept,changed:flags()};
  });
  assert.deepEqual(after,{banks:[755,210],now:[1,2,1],pending:0,count:3,kept:[1,2,1],changed:[0,0,0]});
  const before=await p.evaluate(async()=>{
    const [L,R,{store},{today}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/store','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const row={date:today(),currency:'TWD',account:goals.account,type:'out',title:'文具店',amount:100,category:'shop'};
    const a=L.save({...row,time:'10:20',note:'鉛筆'}),b=L.save({...row,time:'15:45',note:'筆記本'});
    const [d]=R.enqueue([row],'file');
    goals.one=a.id;goals.two=b.id;
    const result=R.review(R.pending()).get(d.id);
    if(R.reconcilable(d,result)||R.reconcilable(d,result,'unrelated'))throw Error('不應自動選擇');
    return L.balance(store.get(goals.account));
  });
  await btn('選擇對應交易').click();
  await sheet.waitFor();
  assert.equal(await sheet.locator('.le-cross-options button').count(),2);
  assert.ok(await btn('確認核對 0 筆',sheet).isDisabled());
  assert.match(await sheet.innerText(),/10:20/);
  await sheet.locator('.le-cross-options button').filter({hasText:'筆記本'}).click();
  assert.deepEqual(await overflow(p),[]);
  await btn('確認核對 1 筆',sheet).click();
  await sheet.waitFor({state:'hidden'});
  const checked=await p.evaluate(async()=>{
    const [L,{store}]=await Promise.all(['modules/ledger/data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    return [L.balance(store.get(goals.account)),!!store.get(goals.one).checked,!!store.get(goals.two).checked?.[goals.account]];
  });
  assert.deepEqual(checked,[before,false,true]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 對帳只核銷選定的流水，禁止重疊與過期配對，手續費與兩端分開核對，金額修正後重新核對');
});
