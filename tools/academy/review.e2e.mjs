import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {render,draft} from './review.mjs';
import {execFileSync} from 'node:child_process';

const wk=process.env.CHECK_WEBKIT==='1';
const body=await render('yue');
const data=draft('yue');
assert.equal(data.entries.length,501);
assert.equal(data.entries.filter(x=>x.problem).length,345);
assert.equal(data.entries.filter(x=>x.type==='填空題').length,100);
for(const x of data.entries.filter(x=>x.type==='填空題'))assert.match(x.lines[0],/按粵拼「[a-z1-6 ]+」填空/);
assert.throws(()=>execFileSync('python3',['-I','tools/academy/build.py','yue'],{stdio:'pipe'}),/failed/i);
const {browser,context,page,base,srv}=await localBrowser({width:320,height:680},[],{
  mobileTouch:true,serve(_req,res,path) {
    if(path!=='review.html')return;
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(body);return true;
  }
});
const errors=[],external=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(!r.url().startsWith(base+'/'))external.push(r.url());});
const q=s=>page.locator(s);
const press=s=>q(s).tap();
const upload=value=>q('#file').setInputFiles({buffer:Buffer.from(JSON.stringify(value)),name:'check.json',mimeType:'application/json'});
const memory=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('warmth.academy.review.')));
const raw=async d=>{
  const stream=await d.createReadStream();
  let s='';for await(const chunk of stream)s+=chunk.toString('utf8');return JSON.parse(s);
};
try{
  page.setDefaultTimeout(6000);
  await page.goto(base+'/review.html');
  await context.setOffline(true);
  await q('#name').waitFor();
  assert.equal(await q('#name').textContent(),'詩');
  assert.ok((await q('#position').textContent()).includes('501'));
  await q('#note').fill('離線筆記 <b>原文</b>');
  await press('[data-value=ask]');await press('#next');
  assert.deepEqual(await memory(),[]);
  await q('#remember').check();
  await q('#kind').selectOption('填空題');
  await q('#query').fill('ting1 jat6');
  assert.match(await q('#lines').textContent(),/ting1 jat6/);
  assert.equal(await q('#options li').count(),4);
  await press('#answer summary');
  assert.match(await q('#why').textContent(),/聽日/);
  await press('[data-value=edit]');
  await q('#note').fill('核對語境');
  await q('#filter').selectOption('edit');
  assert.match(await q('#position').textContent(),/1 \/ 1/);
  await q('#filter').selectOption('');
  await press('#todo');
  const [file]=await Promise.all([page.waitForEvent('download'),press('#export')]);
  const doc=await raw(file);
  assert.equal(doc.digest,data.digest);
  assert.equal(doc.items.length,2);
  await context.setOffline(false);await page.reload();await context.setOffline(true);
  assert.equal((await memory()).length,1);
  await q('#query').fill('<b>原文');
  assert.equal(await q('#note').inputValue(),'離線筆記 <b>原文</b>');
  await q('#note').fill('本機先改');
  const candidate={id:data.entries.at(-1).id,value:'ok',note:'外部校對'};
  await press('#transfer summary');await press('#show');
  assert.equal(JSON.parse(await q('#text').inputValue()).items.find(x=>x.value==='ask').note,'本機先改');
  const textIn=async x=>{await q('#text').fill(JSON.stringify(x));await press('#paste');};
  await textIn({...doc,digest:'x',items:[candidate]});
  await q('#result').getByText(/版本/).waitFor();
  await textIn({...doc,items:[candidate,candidate]});
  await q('#result').getByText(/不完整/).waitFor();
  await textIn({...doc,items:[candidate,...doc.items]});
  await q('#result').getByText(/新增 1 筆，保留本頁 1 筆/).waitFor();
  await q('#query').fill('本機先改');
  assert.equal(await q('#note').inputValue(),'本機先改');
  await q('#remember').uncheck();
  assert.deepEqual(await memory(),[]);
  await q('#query').fill('外部校對');
  assert.equal(await q('#note').inputValue(),'外部校對');
  const disk={...doc,items:[{...candidate,id:data.entries.at(-2).id,note:'匯入檔案'}]};
  await upload(disk);
  await q('#result').getByText(/新增 1 筆，保留本頁 0 筆|改用文字匯入/).waitFor();
  if(wk&&(await q('#result').textContent()).includes('改用文字匯入')){
    console.log('WebKit file access unavailable offline. Verified offline text exchange, verifying upload with loopback only.');
    await context.setOffline(false);
    await upload(disk);
  }
  await q('#result').getByText(/新增 1 筆，保留本頁 0 筆/).waitFor();
  await q('#query').fill('匯入檔案');
  assert.equal(await q('#note').inputValue(),'匯入檔案');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS',wk?'WebKit':'Chromium','501 review entries at 320px, offline, filtered notes, opt in, JSON version and import conflict');
}catch(e){
  console.error(errors,await q('#result').textContent(),await q('#message').textContent(),(await q('body').innerText().catch(()=>'' )).slice(-330));throw e;
}finally{await browser.close();srv.close();}
