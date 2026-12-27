// 查帳以同一份本機帳目核對多語言、名稱保護與預算的缺數提示，不呼叫模型。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
const date='2026-12-27',fixedTime=date+'T12:00:00+08:00';
await withBrowser(async({open})=>{
  for(const [language,question,first] of [
    ['en','Food spending over 100 in the last 30 days by merchant','How much did I spend this month?'],
    ['ja','直近30日間の100以上の食費を店舗別に','今月はいくら使った？'],
    ['ko','최근 30일 100원 이상 식비 지출을 매장별로','이번 달에 얼마를 썼어?']
  ]){
    const p=await open({path:'/chizu/money.html#/ledger/desk',size:'small',fixedTime,language,dark:language==='ko',reduced:true});
    p.setDefaultTimeout(35000);
    await p.waitForSelector('.le-desk');
    const check=await p.evaluate(async date=>{
      const [{settings},{store},L,{report},access]=await Promise.all(['core/settings','core/store','modules/ledger/data',
        'modules/ledger/reports','modules/ledger/ai-access'].map(f=>import('/chizu/'+f+'.mjs')));
      settings.set('ledger.currency','CNY');
      const a=L.saveAcc(null,{type:'cash',title:'我的帳本',currency:'CNY',now:500});
      const q={title:'點心',category:'food',account:a.id,type:'out',date,amount:152,shop:'花園',tags:['星期五']};
      L.save(q);
      L.save({...q,amount:89,shop:'12月訂閱'});
      L.save({...q,amount:310,shop:'商家',title:'毛衣',category:'shop',date:'2026-11-02'});
      const b=store.create('lbook',{title:'朋友旅行帳本',solo:true,count:false,me:'me',currency:'CNY',members:[{id:'me',name:'我'}]});
      L.save({...q,bookId:b.id,amount:320});
      const asks=['最近 30 天 餐饮支出 100元以上 按商家统计','商家“12月订阅”的支出','Spending at “12月訂閱”',
        'account “我的账本” food spending this month','口座「我的帳本」の食費','계좌 “我的帳本” 식비 지출',
        '上个月买了哪些衣服？','Book “朋友旅行账本” this month','上个月收入','this month tag “星期五”'];
      const results=asks.map(s=>report(s).t?.out);
      const denied=report(asks[7],{ai:true});
      access.shareWithTools(b,true);
      const allowed=report(asks[7],{ai:true});
      const invalid=report('spending for account “missing account”');
      const noProject=report('project “unavailable”');
      let budget;
      if(document.documentElement.lang==='en'){
        L.setBudget('all',500);
        const foreign=L.save({...q,account:null,currency:'GBP',amount:20});
        const missing=report('我的预算').links[0];
        store.remove(foreign.id);
        const duplicate=store.create('budget',{cat:'all',amount:400,currency:'CNY'});
        const conflict=report('budget');
        store.remove(duplicate.id);
        budget={value:missing.value,heading:conflict.heading,links:conflict.links.length};
      }
      return {results,denied:!!denied.invalid,allowed:allowed.t?.out,missing:!!invalid.invalid,project:!!noProject.invalid,budget};
    },date);
    assert.deepEqual(check.results,[152,89,89,241,241,241,310,320,0,241]);
    assert.ok(check.denied&&check.missing&&check.project);
    assert.equal(check.allowed,320);
    if(language==='en')assert.deepEqual(check.budget,{value:'待核對匯率',heading:'有多份相同分類的預算，請先核對。',links:0});
    const field=p.getByRole('searchbox'),status=p.locator('.le-desk h2[role=status]');
    await p.getByRole('button',{name:first,exact:true}).click();
    await status.filter({hasText:'241'}).waitFor();
    assert.equal(await field.inputValue(),first);
    await field.fill(question);
    await field.press('Enter');
    await status.filter({hasText:'152'}).waitFor();
    const head=p.locator('.le-desk tbody th');
    assert.deepEqual(await head.allTextContents(),['花園']);
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(p.errors,[]);
    await p.context().close();
  }
});
console.log('✓ 簡繁、英日韓查帳，商家原名、指定帳本與權限、重複預算及缺匯率');
