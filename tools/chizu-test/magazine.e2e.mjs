import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {readFile} from 'node:fs/promises';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone',init:()=>{
    if(window!==window.top)return;
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin+'/magazine-test'};
    const access_token='test.'+btoa(JSON.stringify({exp:4102444800}))+'.local';
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token,user:{id:'magazine-test'}}));
    const fetchPage=window.fetch.bind(window);
    window.sent=[];
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href);
      if(!url.pathname.startsWith('/magazine-test/'))return fetchPage(input,init);
      if(url.pathname.endsWith('/quota'))return Response.json({used:{other:5},limits:{other:40}});
      const path=url.pathname.split('llm/').at(-1);
      if(!init?.body||!String(init.body).includes('年度統計'))return Response.json({});
      sent.push({path,body:init.body});
      const month=window.issueMonth;
      const content=JSON.stringify({title:'生活的足跡',intro:'把生活留在紙上。',pages:sent.length===1?[]:[{month,copy:'這個月以書籍為主。'}]});
      const body='data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}],usage:{prompt_tokens:180,completion_tokens:25}})+'\n\n: warmth-rc 7 902\n\ndata: [DONE]\n\n';
      return new Response(body,{headers:{'content-type':'text/event-stream','x-warmth-coins':'907','x-warmth-rc':'11'}});
    };
  }});
  p.setDefaultTimeout(60000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const [L,{store:S},{today},P,K]=await Promise.all(['modules/ledger/data','core/store','core/time','core/privacy','modules/ledger/lock'].map(m=>import('/chizu/'+m+'.mjs')));
    window.issueMonth=today().slice(0,7);
    L.save({title:'未公開的書單',shop:'私人商家',amount:1654,category:'study',note:'書城專案內部資料'});
    L.save({type:'in',title:'客戶代號',amount:8200,category:'pay'});
    L.save({type:'move',title:'換帳戶',amount:1300});
    const b=S.create('lbook',{title:'測試帳簿名稱',me:'me',members:[{id:'me',name:'我'}],currency:'TWD',solo:true});
    L.save({title:'隱藏物品',amount:2137,bookId:b.id});
    await K.setBookPin(b.id,'2948');
    await K.tryBookPin(b.id,'2948');
    location.hash='#/ledger/stats?v=year';
  });
  await btn('年度消費雜誌').click();
  const modal=p.locator('.le-edition');
  const preview=p.frameLocator('.le-edition iframe');
  await preview.locator('h1').getByText('日子的小小總和').waitFor();
  const doc=await preview.locator('body').innerText();
  assert.match(doc,/1,654/);assert.match(doc,/6,546/);
  assert.doesNotMatch(doc,/未公開的書單|私人商家|2,137|客戶代號|換帳戶/);
  await modal.getByText('AI 撰寫月記',{exact:true}).click();
  assert.equal(await btn('確認送出統計').count(),0);
  await p.evaluate(async()=>{
    const P=await import('/chizu/core/privacy.mjs');
    P.setRead(P.areaOf('money'),'ask');
  });
  const go=btn('確認送出統計');
  await go.waitFor();
  assert.deepEqual(await p.evaluate(()=>window.sent),[]);
  await go.click();
  await modal.getByText(/月份不齊/).waitFor();
  assert.equal(await preview.locator('h1').innerText(),'日子的小小總和');
  await go.click();
  await btn('用這份文字取代原稿').waitFor();
  const sent=await p.evaluate(()=>window.sent);
  assert.equal(sent.length,2);
  for(const x of sent){
    assert.match(x.body,/1654/);
    assert.doesNotMatch(x.body,/未公開|私人商家|書城專案|客戶代號|隱藏物品|2137|換帳戶|帳簿名稱/);
  }
  assert.equal(await preview.locator('h1').innerText(),'日子的小小總和');
  await btn('用這份文字取代原稿').click();
  await preview.getByText('生活的足跡',{exact:true}).first().waitFor();
  assert.deepEqual(await overflow(p),[]);
  const request=p.waitForEvent('download');
  await btn('下載離線雜誌').click();await btn('下載').click();
  const out=await request,body=await readFile(await out.path(),'utf8');
  assert.match(body,/生活的足跡/);
  assert.match(body,/TWD 1,654/);
  assert.doesNotMatch(body,/<script|私人商家/);
  const paper=await p.context().newPage();
  await paper.setContent(body);
  const pdf=await paper.pdf({format:'A4'});
  assert.equal(pdf.slice(0,4).toString(),'%PDF');
  assert.ok(pdf.length>10000);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 只傳本機月統計、模型失敗保留原文、確認採用、離線雜誌及 PDF 排版');
});
