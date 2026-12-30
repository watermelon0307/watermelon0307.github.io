import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/media',size:'small',reduced:true,init:()=>{
    const Base=window.Worker;
    window.workTrace={opened:0,sent:0,finished:0,closed:0,hold:false,off:false};
    window.Worker=class extends Base {
      constructor(url,opts){
        if(workTrace.off&&opts?.name==='chizu-documents')throw Error('Unavailable');
        super(url,opts);
        if(opts?.name==='chizu-documents'){
          this.tracked=true;workTrace.opened++;
          this.addEventListener('message',()=>workTrace.finished++);
        }
      }
      postMessage(...args){
        if(this.tracked){workTrace.sent++;if(workTrace.hold)return;}
        return super.postMessage(...args);
      }
      terminate(){if(this.tracked)workTrace.closed++;return super.terminate();}
    };
  }});
  p.setDefaultTimeout(40000);
  const app=p.locator('.studio-page'),button=(name,scope=app)=>scope.getByRole('button',{name,exact:true}).last();
  const box=name=>app.getByRole('textbox',{name,exact:true});
  const draft=box('補充文字'),result=box('整理結果');
  const refs=app.locator('.vr-source');
  const posts=[];
  p.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
  const reading=Array.from({length:34},(_,i)=>
    (i+1)+'\n00:'+String(i).padStart(2,'0')+':02,050 --> 00:'+String(i).padStart(2,'0')+':05,000\n'+
    (i===29?'兩組同學 🌷 抵達資料室。':i===26?'待辦 整理讀書會的筆記。':'第 '+(i+1)+' 次讀書會')
  ).join('\n\n');
  await draft.fill(reading);
  await button('整理時間軸').click();
  await button('本機分章間隔').click();await p.getByText('每分鐘',{exact:true}).last().click();
  await button('建立本機時間軸').click();
  const download=button('匯出完整時間軸');
  await download.waitFor();
  assert.equal(await refs.count(),6);
  assert.match(await result.inputValue(),/34 個章節/);
  assert.doesNotMatch(await result.inputValue(),/抵達資料室/);
  await app.locator('.studio-todo').filter({hasText:'整理讀書會的筆記'}).waitFor();
  const origin=app.locator('.studio-check .vr-link');
  assert.match(await origin.innerText(),/00:26:02\.050/);
  await origin.click();
  await button('返回整理結果').waitFor();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('.studio-page textarea')).some(t=>
    t.value.slice(t.selectionStart,t.selectionEnd)==='整理讀書會的筆記'));
  await button('返回整理結果').click();
  const input=app.getByRole('searchbox',{name:'搜尋原文片段'});
  await input.fill('29:02.050');
  assert.equal(await refs.count(),1);
  await refs.first().click();
  await button('返回整理結果').waitFor();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('.studio-page textarea')).some(t=>
    t.value.slice(t.selectionStart,t.selectionEnd)==='兩組同學 🌷 抵達資料室。'));
  await button('返回整理結果').click();
  const get=p.waitForEvent('download');
  await download.click();
  const file=await readFile(await (await get).path(),'utf8');
  assert.match(file,/00:29:02.050–00:29:05\n兩組同學/);
  assert.match(file,/00:33:02.050–00:33:05\n第 34 次/);
  assert.deepEqual(await overflow(p),[]);
  await button('本機分章間隔').click();await p.getByText('每 5 分鐘',{exact:true}).last().click();
  assert.equal(await refs.count(),0);
  await button('建立本機時間軸').click();
  await download.waitFor();
  assert.match(await result.inputValue(),/7 個章節/);
  console.log('✓ 分章、時間搜尋、跳回原句與不受預覽限制的 Markdown');

  await button('AI 整理').click();await p.getByText('會議紀錄',{exact:true}).last().click();
  const long='下午討論下一次展覽地點。'.repeat(750)+'\n決議：週六移到圖書館集合。\n需要誰負責？';
  await draft.fill(long);
  await result.fill('我正在校對，不覆蓋這份文字。');
  await p.evaluate(()=>{workTrace.hold=true;});
  await button('整理會議紀錄').click();
  await p.waitForFunction(()=>workTrace.sent===1);
  await button('停止').click();
  await button('停止').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>workTrace.closed),1);
  assert.match(await result.inputValue(),/不覆蓋/);
  await p.evaluate(()=>{workTrace.hold=false;});
  await button('整理會議紀錄').click();
  await p.waitForFunction(()=>workTrace.finished===1);
  await button('停止').waitFor({state:'detached'});
  const md=await result.inputValue();
  assert.match(md,/決議原文/);assert.match(md,/待釐清/);
  assert.equal(await p.evaluate(()=>workTrace.closed),2);
  await p.evaluate(()=>{workTrace.off=true;});
  await button('整理會議紀錄').click();
  await button('停止').waitFor({state:'detached'});
  assert.equal(await result.inputValue(),md);
  const action='待辦 明天 10:30 交報告';
  await draft.fill('[01:20] '+action+'\n[01:58] 待辦 明天 17:30 交報告\n[02:15] '+action);
  await button('整理會議紀錄').click();
  const tasks=app.locator('.studio-check'),later=tasks.nth(1);
  await later.waitFor();
  assert.equal(await tasks.count(),2);
  const due=await later.locator('.studio-todo small').first().innerText();
  assert.match(due,/^\d{4}-\d\d-\d\d · 17:30$/);
  const records=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return store.all('task').map(t=>[t.title,t.due,t.dueTime,store.peek(t.links[0]?.to)?.kind]);
  });
  assert.deepEqual(await records(),[]);
  await later.getByRole('checkbox').check();
  await button('存成筆記').click();
  await later.waitFor({state:'detached'});
  assert.deepEqual(await records(),[['交報告',due.slice(0,10),'17:30','note']]);
  assert.match(await tasks.first().innerText(),/10:30/);
  assert.deepEqual(await overflow(p),[]);
  console.log('✓ 口述待辦能回到正確字幕，只存入有勾選的期限與來源連結');
  assert.deepEqual(posts,[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 本機背景整理可停止，保留上一稿。無 Worker 時結果一致且全程無上傳');
});
