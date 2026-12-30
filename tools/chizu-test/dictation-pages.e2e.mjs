// 同一組麥克風結果在切頁、改字、授權改變後都不應蓋掉草稿。全程使用測試辨識器。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

function init(){
  const log=window.ears={queries:0,starts:0,aborts:0,result:'available'};
  log.delay=()=>{log.result=new Promise(ok=>log.resume=()=>ok('available'));};
  window.SpeechRecognition=class {
    static available(){log.queries++;return log.result;}
    processLocally=false;
    start(){log.mic=this;log.starts++;}
    hear(t,final=true){this.onresult({results:[{0:{transcript:t},isFinal:final}],resultIndex:0});}
    stop(){this.onend();}
    abort(){log.aborts++;this.onend();}
  };
}
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/inbox',size:'small',init,reduced:true});
  p.setDefaultTimeout(30000);
  const go=async page=>p.evaluate(name=>{location.hash='#/'+name;},page);
  const field=name=>p.getByRole('textbox',{name,exact:true});
  const btn=name=>p.getByRole('button',{name,exact:true});
  const started=n=>p.waitForFunction(n=>ears.starts===n,n);
  const read=()=>p.evaluate(()=>[ears.starts,ears.aborts]);
  const hear=(text,last=true)=>p.evaluate(([t,final])=>ears.mic.hear(t,final),[text,last]);
  await p.locator('html[data-ready]').waitFor({state:'attached'});

  const ib=field('放進收件箱的內容');
  await ib.fill('先寫了第一行');
  await p.locator('.ib-in').getByRole('button',{name:'用說的',exact:true}).click();
  await started(1);
  await hear('暫時的片段',false);
  await p.waitForFunction(()=>document.querySelector('.ib-in textarea').value.endsWith('暫時的片段'));
  await ib.fill('改成這行');
  await hear('遲到的片段');
  assert.equal(await ib.inputValue(),'改成這行');
  assert.deepEqual(await read(),[1,1]);
  await p.locator('.ib-in').getByRole('button',{name:'用說的',exact:true}).click();
  await started(2);
  await hear('補充',false);
  await hear('補充第二行');
  await btn('停止聽寫').click();
  assert.equal(await ib.inputValue(),'改成這行\n補充第二行');
  await btn('放進來').click();
  await hear('不能寫回收件箱');
  assert.equal(await ib.inputValue(),'');
  console.log('✓ 收件箱改字後取消舊聽寫，重說追加一行，存完不復活舊草稿');

  await go('flow/new');
  const idea=p.locator('#fs-new-t');
  await idea.waitFor();
  await p.locator('.fs-say').getByRole('button',{name:'用說的',exact:true}).click();
  await started(3);
  await hear('只是草稿');
  await p.locator('.fs-say').getByRole('button',{name:'說完了',exact:true}).click();
  assert.equal(await idea.inputValue(),'只是草稿');
  await p.locator('.fs-say').getByRole('button',{name:'用說的',exact:true}).click();
  await started(4);
  await idea.fill('保留手動編輯');
  await hear('不能復原成舊草稿');
  assert.equal(await idea.inputValue(),'保留手動編輯');
  assert.deepEqual(await read(),[4,2]);
  console.log('✓ 描述欄位可開始和停止聽寫，沒有提交、生成或啟用工作流');

  await go('translate');
  const raw=field('翻譯原文');
  await raw.fill('原文');
  await btn('語音輸入').click();
  await started(5);
  await hear('附加內容');
  await btn('說完了').click();
  await p.waitForFunction(()=>document.querySelector('[aria-label="翻譯原文"]').value.endsWith('附加內容'));
  assert.equal(await raw.inputValue(),'原文\n附加內容');
  await btn('語音輸入').click();
  await started(6);
  await hear('不附加',false);
  await btn('停止').click();
  await hear('遲到的結果');
  assert.equal(await raw.inputValue(),'原文\n附加內容');
  await p.evaluate(()=>ears.delay());
  await btn('語音輸入').click();
  await btn('取消聽寫').waitFor();
  await go('inbox');
  await ib.waitFor();
  await raw.waitFor({state:'detached'});
  await p.evaluate(async()=>{ears.resume();await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
  assert.deepEqual(await read(),[6,3]);
  // 僅測試辨識事件，不建立或啟用任何流程。
  const probe=await p.evaluate(async()=>{
    const {voice}=await import('/chizu/flow/nodes/watch.mjs');
    const {speaking}=await import('/chizu/core/speech.mjs');
    const fired=[],reports=[],ctl=new AbortController();
    const updated=new Promise(resolve=>{
      voice({trigger:{phrase:'記下來'},signal:ctl.signal,fire:x=>fired.push(x.text),report:r=>{reports.push(r.ok);resolve();}});
    });
    await updated;
    const mic=ears.mic;
    mic.hear('記下來',false);
    mic.hear('不需要');
    speaking.value={id:'test'};
    mic.hear('不需要 記下來');
    speaking.value=null;
    mic.hear('不需要 記下來 這是其他文字');
    mic.hear('不需要 記下來 這是其他文字 記下來');
    ctl.abort();
    mic.hear('記下來 記下來');
    return {fired,reports};
  });
  assert.deepEqual(probe,{fired:['不需要 記下來 這是其他文字 記下來'],reports:[true]});
  console.log('✓ 辨識測試忽略未定稿、自己朗讀和停止後的片段');
  assert.deepEqual(await overflow(p),[]);
  console.log('✓ 翻譯頁的說完了才會附加原文，停止或離開時不會重新啟用麥克風');
  assert.deepEqual(p.errors,[]);
  await p.context().close();
});
