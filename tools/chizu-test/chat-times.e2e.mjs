import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p = await open({size:'phone',path:'/chizu/#/chat',reduced:true,fixedTime:'2026-12-31T00:45:00+08:00'});
  p.setDefaultTimeout(40000);
  const input=p.locator('.ch-in textarea'), send=p.locator('.ch-in [aria-label="送出"]');
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  // 以「建立前先問」核對每次寫入前的資料和實際內容。
  await p.evaluate(async () => {
    const {settings}=await import('./core/settings.mjs');
    settings.set('perm.tool',{create_event:'ask',create_task:'ask'});
  });
  const counts=()=>p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return [store.count('task'),store.count('event')];
  });
  const question=p.locator('.ch-ask:not(.is-done)');
  const step=p.locator('.ch-step.is-ask');
  const answer = async (query, text)=>{
    await question.filter({hasText:query}).waitFor();
    const field=question.locator('input');
    await field.fill(text);
    await field.press('Enter');
  };
  const submit=async text=>{await input.fill(text);await send.click();};
  const accept=async()=>{
    await step.getByRole('button',{name:'建立',exact:true}).click();
    await send.waitFor();
    assert.equal(await step.count(),0);
  };
  await submit('明天晚上十點到凌晨一點讀書');
  await answer('明天','2/30');
  await question.filter({hasText:'請選一天'}).waitFor();
  assert.deepEqual(await counts(),[0,0]);
  await answer('請選一天','今天');
  await step.waitFor();
  const timeCard=await step.innerText();
  assert.match(timeCard,/2026-12-31 22:00/);
  assert.match(timeCard,/2027-01-01 01:00/);
  assert.match(timeCard,/學習/);
  assert.match(timeCard,/確認日程/);
  const details=step.locator('.ch-step-h button').first();
  await details.click();
  assert.match(await step.innerText(),/study/);
  await details.click();
  assert.deepEqual(await counts(),[0,0]);
  await accept();
  assert.deepEqual(await counts(),[0,1]);
  await submit('提醒我明天交作業');
  await answer('明天','1/1');
  await answer('幾點','25:00');
  await question.filter({hasText:'請選時間'}).waitFor();
  assert.deepEqual(await counts(),[0,1]);
  await answer('請選時間','下午三點');
  await step.waitFor();
  const reminder=await step.innerText();
  assert.match(reminder,/2027-01-01 15:00/);
  assert.match(reminder,/準時提醒/);
  assert.doesNotMatch(reminder,/study/);
  assert.match(reminder,/確認待辦/);
  assert.deepEqual(await counts(),[0,1]);
  await accept();
  assert.deepEqual(await counts(),[1,1]);
  const placed=await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    const [event]=store.all('event'),[task]=store.all('task');
    return [event.startAt.slice(0,16),event.endAt.slice(0,16),task.due,task.dueTime];
  });
  assert.deepEqual(placed,['2026-12-31T22:00','2027-01-01T01:00','2027-01-01','15:00']);
  await submit('提醒我明天繳費');
  await answer('明天','2027-02-30');
  await question.filter({hasText:'請選一天'}).waitFor();
  await p.locator('.ch-in [aria-label="停止"]').click();
  await send.waitFor();
  assert.deepEqual(await counts(),[1,1]);
  await submit('待辦 明天晚上八點整理相冊，早上七點跑步，九點開會');
  await answer('明天','今天');
  const confirm = async (title, due) => {
    const preview=step.filter({hasText:title});
    await preview.waitFor();
    assert.ok((await preview.innerText()).includes(due));
    await preview.getByRole('button',{name:'建立',exact:true}).click();
  };
  await confirm('整理相冊','2026-12-31 20:00');
  await question.filter({hasText:'同一天還是隔天'}).waitFor();
  const tomorrow=question.getByRole('button',{name:/隔天.*1\/1/});
  await tomorrow.click();
  await confirm('跑步','2027-01-01 07:00');
  await confirm('開會','2027-01-01 09:00');
  await send.waitFor();
  assert.deepEqual(await counts(),[4,1]);
  const follow = await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return store.all('task').slice(-3).map(t=>[t.title,t.due,t.dueTime]);
  });
  assert.deepEqual(follow,[['整理相冊','2026-12-31','20:00'],['跑步','2027-01-01','07:00'],['開會','2027-01-01','09:00']]);
  console.log('✓ 同一句先回答今天再選隔天，芝芝逐項詢問的日期和待辦一致');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 凌晨手動回答日期、時刻和重試，確認前可停止，跨年預覽和儲存一致');
});
