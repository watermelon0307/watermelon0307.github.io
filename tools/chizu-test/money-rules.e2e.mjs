import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/rules',size:'small'});
  p.setDefaultTimeout(42000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-rules');
  const checks=await p.evaluate(async()=>{
    const [R,L,D,S,T,A]=await Promise.all(['modules/ledger/rule-data','modules/ledger/data','modules/ledger/review-data','core/store','core/time','modules/ledger/audit-data'].map(n=>import('/chizu/'+n+'.mjs')));
    const {store}=S;
    const x=L.save({amount:1234,title:'測試電子收據',shop:'測試商家',tags:['私密標記'],category:'food'});
    const rule=R.saveRule({title:'商家核對',shop:'商家',event:'entries',action:'flag',min:1000,max:2000,category:'food',tag:'私密標記'});
    const preview=R.previewRule(rule.id);
    let caught=false;
    store.update(x.id,{amount:1345});
    try{R.applyRule(preview,new Set([x.id]));}catch{caught=true;}
    const count=R.applyRule(R.previewRule(rule.id),new Set([x.id]));
    const flag=store.peek(x.id).reviewFlag;
    store.undo();
    const reverted=!store.peek(x.id).reviewFlag;
    const monthly=R.saveRule({title:'月末',event:'monthly',action:'draft',day:31,amount:1280,subject:'月底租金',assign:'food'});
    const run=R.previewRule(monthly.id,'2024-02-14');
    R.applyRule(run,new Set());
    const result=R.previewRule(monthly.id,'2024-02-15');
    D.post([D.pending()[0].id]);
    const after=R.previewRule(monthly.id,'2024-02-15');
    store.remove([rule.id,monthly.id]);
    D.enqueue([{title:'測試電子收據',shop:'測試商家',amount:1345,category:'food'},{title:'鉛筆',amount:23,category:'food'}],'mail');
    await A.pendingHistory();
    const log=JSON.stringify(A.history.value);
    return [preview.rows.length,caught,count,flag,reverted,run.rows[0].date,result.rows.length,after.rows.length,
      A.history.value.some(x=>x.by==='rule'),/測試電子收據|測試商家|私密標記|1345元|租金/.test(log)];
  });
  assert.deepEqual(checks,[1,true,1,true,true,'2024-02-29',0,0,true,false]);
  await btn('整理電子收據').click();
  await p.waitForSelector('.le-rule-editor');
  await btn('儲存規則').click();
  await btn('試跑').click();
  await p.waitForSelector('.le-rule-preview');
  assert.match(await p.locator('.le-rule-preview').innerText(),/1 筆可能重複/);
  await btn('套用 1 筆').click();
  await btn('確認套用').click();
  await p.locator('.le-rule-preview').waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(async()=>{
    const D=await import('/chizu/modules/ledger/review-data.mjs');
    return D.pending().filter(x=>x.tags.includes('電子收據')).map(x=>x.title);
  }),['鉛筆']);
  assert.deepEqual(await overflow(p),[]);
  await btn('操作歷史').click();
  await p.waitForSelector('.le-audit');
  await p.locator('.le-audit').getByText(/手動執行規則/).first().waitFor();
  assert.doesNotMatch(await p.locator('.le-audit').innerText(),/測試電子收據|測試商家|私密標記|租金/);
  assert.deepEqual(await overflow(p),[]);
  await p.reload();
  await p.locator('.le-audit').getByText(/手動執行規則/).first().waitFor();
  await btn('清除操作紀錄').click();await btn('清除紀錄').click();
  await p.getByText('還沒有符合的操作').waitFor();
  assert.deepEqual(p.errors,[]);
});
