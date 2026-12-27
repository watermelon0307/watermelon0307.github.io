// 在臨時資料庫核對所有模板、授權邊界、金額、匯出與回到原交易。
import assert from 'node:assert/strict';
import { withBrowser,overflow } from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const db=fn=>p.evaluate(`Promise.all(['modules/ledger/data','core/store','core/time','modules/ledger/analytics','modules/ledger/report-catalog','core/registry','core/settings','modules/ledger/checks'].map(k=>import('/chizu/'+k+'.mjs'))).then(([L,{store:S},T,A,C,R,{settings:G},K])=>(${fn})({L,S,T,A,C,R,G,K}))`);
  const check=await db(async({L,S,T,A,C,R,G,K})=>{
    const validate=async()=>{
      const faults=[];
      for(const t of C.templates){
        try{
          const report=A.analyze(t.id);
          if(report.lines.some(l=>l.values.length!==report.cols.length||l.values.some(v=>typeof v==='number'&&!Number.isFinite(v))))faults.push(t.id+' 欄位');
          const csv=A.reportCSV(t.id);
          if(!csv.startsWith('\uFEFF')||csv.includes('NaN')||csv.includes('[object Object]'))faults.push(t.id+' 匯出');
          const a=await R.runTool('finance_'+t.id,{}, {source:'user'});
          if(!a.message.includes(t.title)||!a.open.includes(t.id))faults.push(t.id+' 工具');
        }catch(e){faults.push(t.id+' '+e.message);}
      }
      return faults;
    };
    const empty=await validate();
    const T0=T.today(),a=L.saveAcc(null,{title:'現金',type:'cash',currency:'TWD',now:10000}),
      b=L.saveAcc(null,{title:'銀行帳戶',type:'bank',currency:'TWD',now:0});
    const e=L.save({type:'out',amount:320,account:a.id,title:'=分類測試',shop:'文具行',category:'shop',tags:['文具','新學期']});
    L.save({type:'out',amount:320,account:a.id,title:'=分類測試',shop:'文具行',category:'shop',tags:['文具']});
    L.refund(e,{amount:40});L.save({type:'in',amount:2500,category:'pay',account:b.id});
    L.save({type:'move',amount:250,account:b.id,to:a.id,title:'提領'});
    L.save({amount:300,category:'food',title:'聚餐',split:{mode:'even',parts:{me:1,o:1}},payer:'me',account:a.id});
    L.save({amount:220,currency:'USD',title:'沒有匯率'});
    L.save({amount:60,currency:'USD',rate:30,rateTo:'TWD',title:'雲端服務',category:'digital',cost:{model:'模型 A',input:1200,output:200,cache:300,coins:220,costKind:'api'}});
    L.setBudget('all',4000);L.setBudget('shop',700);
    S.create('fund',{title:'旅行基金',goal:20000,due:T.addDays(T0,30),logs:[{at:T0,n:8800},{at:T0,n:-300}]});
    S.create('possession',{title:'日文書',price:380,state:'owned',date:T0,qty:1,unit:'本',uses:[{at:T0}],warranty:T.addDays(T0,12)});
    S.create('moneyday',{title:T0,date:T0,stories:[{id:e.id,mood:'開心',place:'文具行',text:'不能傳給模型'}]});
    const sub=v=>L.saveSub(null,{as:'sub',type:'out',currency:'TWD',every:{unit:'month',n:1},start:T0,...v});
    sub({title:'試用服務',trial:true,start:T.addDays(T0,1),amount:149});
    sub({title:'AI 服務',amount:650});sub({title:'雲端儲存',amount:90});sub({title:'影音平台',amount:138});
    const populated=await validate(), values=id=>A.analyze(id).lines[0].values;
    const output={empty,populated,count:C.templates.length,daily:values('daily'),sub:values('sub_year'),goals:values('goals'),
      api:values('tokens'),cost:values('costs'),split:values('split'),balances:values('limits'),prices:values('repeat_buy'),
      transfers:values('transfers'),warning:A.analyze('daily').warning,refund:values('refunds'),
      safe:A.reportCSV('duplicates').includes("'=分類測試"),month:K.monthlyStart(31,'2028-02-17'),
      next:L.nth({start:'2028-02-29',monthDay:31,every:{unit:'month',n:1}},1)};
    const blocked=async fn=>{try{await fn();return false;}catch{return true;}};
    output.invalid=[
      await blocked(()=>A.analyze('daily',{from:'2027-02-29',to:'2027-03-01'})),
      await blocked(()=>A.analyze('daily',{from:'2027-06-01',to:'2027-03-01'})),
      await blocked(()=>R.runTool('create_expense',{amount:10,date:'2027-02-29'})),
      await blocked(()=>R.runTool('delete_expenses',{ids:[a.id,e.id]})),
      await blocked(()=>R.runTool('finance_daily',{}, {source:'ai',consent:async()=>true}))
    ];
    G.set('ledger.veil',true);
    output.invalid.push(await blocked(()=>A.reportCSV('daily')),await blocked(()=>R.runTool('list_expenses',{})));
    G.set('ledger.veil',false);
    S.create('expense',{title:'不能傳給模型',secret:true,date:T0,type:'out',amount:100000,currency:'TWD'});
    output.private=A.forAssistant('large',{}).message.includes('不能傳給模型');
    return output;
  });
  assert.deepEqual(check.empty,[]);assert.deepEqual(check.populated,[]);assert.ok(check.count>=50);
  assert.deepEqual(check.daily,[2500,2550,-50]);assert.deepEqual(check.sub,['已換算',1027,12324]);
  assert.deepEqual(check.goals,[8500,20000,42.5]);assert.deepEqual(check.api,[1200,200,300]);
  assert.deepEqual(check.cost,[1,1800]);assert.deepEqual(check.split.slice(1),[300,150,150]);
  assert.deepEqual(check.balances,[4000,2550,1450,63.75]);assert.deepEqual(check.prices,[2,320,320,0]);
  assert.equal(check.transfers[2],250);assert.equal(check.refund[2],40);assert.equal(check.safe,true);
  assert.match(check.warning,/1 筆缺少匯率/);assert.equal(check.month,'2028-02-29');assert.equal(check.next,'2028-03-31');
  assert.deepEqual(check.invalid,Array(7).fill(true));assert.equal(check.private,false);
  console.log('✓',check.count,'份報表空白及有資料，匯出防公式、分帳、轉帳、匯率、退款、訂閱、存錢與權限');
  const btn=(r,name)=>r.getByRole('button',{name,exact:true});
  await btn(p.locator('.le-bottom'),'分析').click();
  await btn(p.locator('.le-links'),'報表庫').click();
  const library=p.locator('.le-library');
  await library.waitFor();
  assert.equal(await library.locator('.le-library-option').count(),check.count);
  await library.getByLabel('搜尋報表').fill('支出分類占比');
  assert.equal(await library.locator('.le-library-option').count(),1);
  await btn(library,'收藏支出分類占比').click();
  await btn(library,'收藏').click();
  await btn(library,'支出分類占比').click();
  const report=p.locator('.le-report-page');
  await report.waitFor();
  const layout=await report.evaluate(el=>[el.offsetHeight>=innerHeight*.5,el.scrollWidth<=el.clientWidth+1,el.scrollHeight<=el.clientHeight+1]);
  assert.deepEqual(layout,[true,true,true],'報表跟頁面一起捲動，不能截斷');

  await report.locator('button.le-report-line').first().click();
  await report.locator('.le-report-entries .le-row').first().waitFor();
  assert.equal(await report.locator('.le-warn').count(),1);
  assert.equal(await report.locator('.le-report-data').evaluate(el=>Array.from(el.children).every(x=>x.getBoundingClientRect().right<el.getBoundingClientRect().right-5)),true,'明細展開後保留卡片留白');
  const pending=p.waitForEvent('download');
  await btn(report,'匯出 CSV').click();
  assert.match((await pending).suggestedFilename(),/支出分類占比.*csv/);
  await p.reload();
  await btn(report,'取消收藏支出分類占比').waitFor();
  await btn(report,'全部報表').click();
  await btn(library,'收藏').click();
  assert.equal(await library.locator('.le-library-option').count(),1);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 報表搜尋、收藏、查看原交易、下載與重開');

});
