import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async ({open})=>{
  const p=await open({size:'desktop',path:'/chizu/#/today',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const start=()=>p.locator('.td-ask [aria-label="分行整理"]').click();
  const cap=p.locator('.sh-cap'), box=cap.locator('textarea'), save=cap.locator('footer button').last();
  const tasks=()=>p.evaluate(async ()=>(await import('./core/store.mjs')).store.all('task').map(o=>o.title).sort());
  await start();
  await box.fill('待辦 取課本\n待辦 校對稿件\n待辦 回電');
  await cap.getByText('已選 3 項').waitFor();

  // 第二筆故障。快按兩次也只應寫入已成功的第一筆，餘下兩行由使用者決定是否重試。
  await p.evaluate(async()=>{
    const tool=(await import('./core/registry.mjs')).tools.get('create_task');
    const run=tool.run;
    tool.run=(args,...rest)=>{
      if(args.title==='校對稿件'){tool.run=run;throw Error('測試暫時無法儲存');}
      return run(args,...rest);
    };
  });
  await save.evaluate(b=>{b.click();b.click()});
  await cap.getByText('已選 2 項').waitFor();
  assert.equal(await box.inputValue(),'待辦 校對稿件\n待辦 回電');
  assert.deepEqual(await tasks(),['取課本']);
  await save.click();
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await tasks(),['取課本','校對稿件','回電'].sort());

  // 打開「＋」之前的辨識結果慢回來時，不能再接管新的文字、答案或快捷鍵。
  await start();
  await p.evaluate(async ()=>{
    const tool=(await import('./core/registry.mjs')).tools.get('create_task');
    const match=tool.match;
    let release;
    const gate=new Promise(done=>{release=done;});
    window.allowOld=release;
    tool.match=async function (text,ctx) {
      if(text==='買蘋果'){
        window.oldStarted=true;
        await gate;
      }
      return match.call(this,text,ctx);
    };
  });
  await box.fill('買蘋果');
  await p.waitForFunction(()=>window.oldStarted);
  await box.fill('待辦 整理書桌');
  await cap.locator('.sh-plan b').filter({hasText:'整理書桌'}).waitFor();
  await p.evaluate(()=>window.allowOld());
  await p.waitForTimeout(240);
  await box.press('Control+Enter');
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await tasks(),['取課本','校對稿件','回電','整理書桌'].sort());

  await start();
  const note='這是要完整保留的一段話'.repeat(10)+'第一行結束';
  const many=Array.from({length:33},(_,i)=>'待辦 核對第'+(i+1)+'筆').join('\n');
  await box.fill(many);
  await cap.locator('[role=status]').filter({hasText:'分批輸入'}).waitFor();
  await box.press('Control+Enter');
  assert.equal(await box.inputValue(),many);
  assert.equal((await tasks()).length,4);
  await box.fill(note+'\n第二行也要保留');
  await cap.getByRole('button',{name:'其他工具'}).click();
  await cap.getByRole('radio',{name:'筆記'}).click();
  await save.click();
  await cap.waitFor({state:'detached'});
  const stored = await p.evaluate(async ()=>JSON.stringify((await import('./core/store.mjs')).store.all('note')[0]));
  assert.ok(stored.includes(note));
  assert.ok(stored.includes('第二行也要保留'));
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 連按、中途失敗與重試、過期辨識、超限清單及長首行均沒有重複建立或遺漏原文');
});
