import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const sample='長'.repeat(59)+'𠮷'+'字不能遺失';
  const p=await open({path:'/chizu/#/memo',size:'phone',init:()=>{
    localStorage.setItem('warmth.notes','另一個身分的備忘');
  }});
  p.setDefaultTimeout(50000);
  const quick=p.getByRole('textbox',{name:'記一則備忘',exact:true});
  await quick.waitFor();
  assert.equal(new URL(p.url()).hash,'#/notes?view=memo');
  await quick.fill(sample);
  await quick.press('Enter');
  await p.locator('.nt-row').first().waitFor();
  const first=await p.evaluate(async()=>{
    const [{store,flush},data,memos]=await Promise.all(['core/store','modules/notes/data','modules/notes/memo'].map(n=>import('/chizu/'+n+'.mjs')));
    const n=store.all('note')[0];
    data.makeNote({title:'獨立的普通筆記'});
    memos.addMemo('交通卡\n雨傘\n課本');
    await flush();
    return {title:n.title,body:data.textOf(n),flag:n.quickMemo,id:n.id};
  });
  assert.equal(first.flag,true);
  assert.equal(first.title,'長'.repeat(59)+'𠮷');
  assert.equal(first.body,sample);
  await p.reload();
  await p.locator('.nt-row').filter({hasText:'交通卡'}).waitFor();
  assert.equal(await p.locator('.nt-row').count(),2);
  assert.doesNotMatch(await p.locator('.nt-list').first().innerText(),/獨立的普通筆記|另一個身分/);
  assert.equal(await p.evaluate(()=>localStorage.getItem('warmth.notes')),'另一個身分的備忘');
  assert.deepEqual(await overflow(p),[]);
  await p.locator('.nt-row').filter({hasText:'長長'}).first().click();
  await p.waitForFunction(id=>location.hash==='#/notes/'+id+'?view=memo',first.id);
  await p.goBack();
  await quick.waitFor();
  assert.deepEqual(p.errors,[]);
});
console.log('✓ 芝芝備忘錄與普通筆記共用編輯器，長文字保留、列表分流、重開和身分隔離');
