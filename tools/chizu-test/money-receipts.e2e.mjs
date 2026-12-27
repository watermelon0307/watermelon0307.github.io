// 圖片、帳號與模型回應均為本機產生的測試資料。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',init:()=>{
    if(window!==window.top)return;
    window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin+'/capture-test'};
    const access_token='test.'+btoa(JSON.stringify({exp:4102444800}))+'.local';
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token,user:{id:'capture-test'}}));
    const fetchPage=window.fetch.bind(window);
    window.sent=[];
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href);
      if(!url.pathname.startsWith('/capture-test/'))return fetchPage(input,init);
      if(url.pathname.endsWith('/quota'))return Response.json({used:{other:5},limits:{other:40}});
      if(!init?.body||!String(init.body).includes('圖片順序'))return Response.json({});
      sent.push(init.body);
      const content=JSON.stringify({rows:[{page:2,title:'文具',amount:72},{page:1,title:'午餐',amount:120},{page:2,title:'書籍',amount:405}]});
      const body='data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}],usage:{prompt_tokens:180,completion_tokens:25}})+'\n\n: warmth-rc 7 902\n\ndata: [DONE]\n\n';
      return new Response(body,{headers:{'content-type':'text/event-stream','x-warmth-coins':'907','x-warmth-rc':'11'}});
    };
  }});
  p.setDefaultTimeout(50000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.waitForSelector('.le-wallet');
  const photos=()=>p.evaluate(async()=>{
    const {blobs}=await import('/chizu/core/blobs.mjs');
    return (await blobs.all()).map(b=>[b.name,b.private,b.mime]);
  });
  const initial=await photos();
  const scan=async(n=2)=>{
    await p.evaluate(async n=>{
      const {openScan}=await import('/chizu/modules/ledger/capture.mjs');
      const c=document.createElement('canvas'),g=c.getContext('2d');c.width=260;c.height=408;
      const files=[];
      for(let i=0;i<n;i++){
        g.fillStyle=i?'#ffeaaa':'#defee0';g.fillRect(0,0,260,408);
        g.fillStyle='#26362f';g.fillText('SAMPLE '+i,18,37);
        const photo=await new Promise(ok=>c.toBlob(ok));
        files.push(new File([photo],'private_filename.png',{type:'image/png'}));
      }
      openScan('shot',files);
    },n);
    await btn('自己填').waitFor();
  };
  const close=async selector=>{
    await p.keyboard.press('Escape');
    await p.locator(selector).waitFor({state:'hidden'});
  };
  await scan(1);
  assert.equal(await btn('用 AI 讀').count(),0);
  await btn('自己填').click();
  await p.locator('.le-add .le-rcp img').waitFor();
  await close('.le-add');
  assert.deepEqual(await photos(),initial);
  await scan();
  await btn('自己填').click();
  await p.locator('.le-bat').waitFor();
  assert.equal(await p.locator('.le-bat .le-scan-pages img').count(),2);
  await p.getByLabel('第 1 筆金額').fill('30');
  assert.ok(await btn('記下 1 筆').isDisabled());
  await p.getByLabel('第 2 筆金額').fill('50');
  assert.equal(await btn('記下 2 筆').isEnabled(),true);
  await p.getByLabel('第 2 筆金額').fill('30');
  assert.match(await p.locator('.le-bat li').nth(1).getAttribute('class'),/is-off/);
  await p.getByLabel('第 2 筆名稱').fill('另一次消費');
  assert.equal(await btn('記下 2 筆').isEnabled(),true);
  await close('.le-bat');
  assert.deepEqual(await photos(),initial);
  assert.deepEqual(await p.evaluate(()=>sent),[]);
  await p.evaluate(async()=>{
    const P=await import('/chizu/core/privacy.mjs');
    P.setRead(P.areaOf('money'),'ask');
  });
  await scan();
  await p.locator('.le-scan-pages button').first().click();
  const target=p.locator('.le-mask-image img');
  await target.waitFor();
  await target.evaluate(i=>i.decode());await p.waitForTimeout(370);
  const b=await target.boundingBox();
  await p.mouse.move(b.x+b.width*.25,b.y+b.height*.26);
  await p.mouse.down();
  await p.mouse.move(b.x+b.width*.75,b.y+b.height*.76,{steps:10});
  await p.mouse.up();
  await btn('套用遮罩').click();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(await p.evaluate(()=>sent),[]);
  await btn('用 AI 讀').click();
  await p.locator('.le-bat').waitFor({timeout:15000}).catch(async e=>{throw Error(e.message+' '+await p.locator('body').innerText());});
  assert.deepEqual(await photos(),initial);
  assert.equal(await p.locator('.le-bat li').count(),3);
  const calls=await p.evaluate(()=>sent);
  assert.equal(calls.length,1);
  assert.doesNotMatch(calls[0],/private_filename/);
  assert.equal(calls[0].match(/data:image\/jpeg/g)?.length,2);
  await btn('存到待確認').click();
  await p.locator('.le-bat').waitFor({state:'hidden'});
  const files=await photos();
  assert.equal(files.length,initial.length+2);
  assert.equal(files.filter(([name,priv,mime])=>priv&&name==='收據.jpg'&&mime==='image/jpeg').length,2);
  const state=await p.evaluate(async()=>{
    const {pending}=await import('/chizu/modules/ledger/review-data.mjs');
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const {store}=await import('/chizu/core/store.mjs');
    const ids=Object.fromEntries(pending().map(r=>[r.title,r.receipt]));
    const img=await createImageBitmap(await blobs.blob(ids['午餐']));
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const g=c.getContext('2d');g.drawImage(img,0,0);img.close();
    const center=Array.from(g.getImageData(130,204,1,1).data);
    return {ids,center,entries:store.all('expense').length};
  });
  assert.equal(state.entries,0);
  assert.equal(state.ids['書籍'],state.ids['文具']);
  assert.notEqual(state.ids['書籍'],state.ids['午餐']);
  assert.ok(state.center.slice(0,3).every(n=>n<40));
  assert.deepEqual(errors,[]);
  console.log('✓ 收據離線手填取消不落地、逐張遮罩、模型圖號配對、同張共用、只存待確認');
});
