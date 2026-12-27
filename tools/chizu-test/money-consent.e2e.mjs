// 個人帳本、額外帳本和共同帳本的授權互不繼承，收回後立即套用。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/me',size:'phone'});
  p.setDefaultTimeout(45000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-profile');
  const r=await p.evaluate(async()=>{
    const [L,P,A,S,R,V,D,B]=await Promise.all(['modules/ledger/data','modules/ledger/ai-access','modules/ledger/analytics',
      'core/store','core/registry','core/privacy','modules/ledger/reports','modules/ledger/project-book'].map(n=>import('/chizu/'+n+'.mjs')));
    const {store}=S,user={source:'ai',consent:async()=>true,confirm:async()=>true};
    const area=V.areaOf('money');V.setRead(area,'ask');V.setWrite(area,'ask');
    const me='a',m={me,currency:L.base(),members:[{id:me,name:'我'}]};
    const b=store.create('lbook',{...m,solo:true,count:true,title:'旅行開支'});
    const shared=store.create('lbook',{...m,solo:false,count:true,title:'家人資料',members:[...m.members,{id:'b',name:'乙'}]});
    const wallet=L.saveAcc(null,{title:'日常',type:'cash',now:5000});
    const account=wallet.id,e=L.save({title:'我的午餐',category:'food',amount:100,account});
    const privateRow=L.save({bookId:b.id,amount:777,category:'food',title:'住宿',account});
    const group=L.save({bookId:shared.id,amount:696,category:'food',title:'家人晚餐',split:{mode:'even',parts:{a:1,b:1}},payer:'a'});
    const p=store.create('project',{title:'專題資料'}),book=B.startBook(p.id);
    L.save({title:'專案素材',bookId:book.id,amount:231,category:'dev'});
    L.setBudget('all',2000);
    const list=()=>R.runTool('list_expenses',{range:'month'},user);
    const denied=async f=>{try{const x=await f();return !!x?.error;}catch{return true;}};
    const before=await list();
    const access=[e,privateRow,group].map(x=>R.canShareWithAI(x,new Set(['money'])));
    const protectedRow=await denied(()=>R.runTool('update_expense',{id:privateRow.id,title:'改名'},user));
    const protection=[protectedRow,!JSON.stringify(before).includes('777'),!JSON.stringify(before).includes('家人晚餐'),
      !before.message.includes('預算還剩'),A.analyze('balances',{},true).lines.length===0,
      D.report('這個月花了多少錢？',{ai:true}).rows.length,A.analyze('projects',{},true).lines.length];
    P.shareWithTools(b,true);P.shareWithTools(shared,true);P.shareWithTools(book,true);
    const after=await list();
    const reactions=[after.data.map(x=>x.名稱).sort(),P.toolAllows(group),P.toolAllows(privateRow),A.analyze('projects',{},true).lines.length,
      D.report('這個專案目前花了多少？',{ai:true,project:p.id}).rows.length];
    P.shareWithTools(null,false);P.shareWithTools(book,false);
    const partial=await list();
    const limits=[partial.data.map(x=>x.名稱),A.analyze('projects',{},true).lines.length,await denied(()=>R.runTool('create_expense',{amount:100},user))];
    P.shareWithTools(b,false);
    return {access,protection,reactions,limits,local:L.total(L.pick()).out,empty:(await list()).data.length};
  });
  assert.deepEqual(r.access,[true,false,false]);
  assert.deepEqual(r.protection,[true,true,true,true,true,1,0]);
  assert.deepEqual(r.reactions,[['住宿','我的午餐'].sort(),false,true,1,1]);
  assert.deepEqual(r.limits,[['住宿'],0,true]);
  assert.equal(r.local,1225);assert.equal(r.empty,0);
  await p.locator('.le-profile button').filter({hasText:'隱私與備份'}).first().click();
  await p.getByText('AI 可讀取的帳本',{exact:true}).waitFor();
  assert.doesNotMatch(await p.locator('.le-pr').innerText(),/家人資料/);
  await p.getByLabel('允許 AI 讀取旅行開支',{exact:true}).first().click();
  assert.equal(await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return (await import('/chizu/modules/ledger/ai-access.mjs')).acceptsBook(store.all('lbook')[0]);
  }),true);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
