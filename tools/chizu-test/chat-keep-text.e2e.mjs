// 點建議不應寫入範例。從原文或回覆轉存筆記前可以修改，不影響既有草稿。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({path:'/chizu/#/today',size:'small',reduced:true});
  p.setDefaultTimeout(36000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const snap = () => p.evaluate(async () => {
    const { store } = await import('./core/store.mjs');
    const { settings } = await import('./core/settings.mjs');
    return {
      draft:settings.peek('cap.draft'),
      counts:['task','event','expense','inbox'].map(k=>store.count(k)),
      notes:store.all('note').map(o=>o.title)
    };
  });
  const draft = '快速建立的草稿';
  await p.evaluate(async text => (await import('./core/settings.mjs')).settings.set('cap.draft',text),draft);
  const before = await snap();
  const today = p.locator('.sh-ask:visible input').first();
  const phrase = '昨天吃了蘋果';
  const original = p.locator('.ch-u').filter({hasText:phrase});
  const input = p.locator('.ch-in textarea');
  const say = async text => {
    await input.fill(text);
    await p.locator('.ch-in [aria-label=送出]').click();
    await p.locator('.ch-u').filter({hasText:text}).last().locator('.ch-user-tools').waitFor();
  };
  const cap = p.locator('.sh-cap'), text = cap.locator('textarea');
  const button = (scope,name) => scope.getByRole('button',{name,exact:true});
  const close = async () => {
    await button(cap,'關閉').click();
    await cap.waitFor({state:'detached'});
  };
  await today.fill(phrase);
  await today.press('Enter');
  await original.waitFor();
  await p.locator('.ch-a.is-done').first().waitFor();
  assert.deepEqual(await snap(),before);
  await say('芝芝你會做什麼？');
  const hint = p.locator('.ch-a.is-done').filter({hasText:'我是芝芝'});
  const examples = hint.locator('.ch-help .cz-chips button');
  await examples.first().waitFor();
  assert.deepEqual(await examples.allTextContents(),['今天有哪些待辦？','明天下午有空嗎？','最近有哪些筆記？']);
  // 保留尚未送出的對話草稿，範例逐一查詢，連按期間不會建立任何待辦、日程或筆記。
  await input.fill('還在寫的句子');
  for (const [i,label] of (await examples.allTextContents()).entries()) {
    await examples.nth(i).click();
    await p.locator('.ch-u').filter({hasText:label}).last().locator('.ch-user-tools').waitFor();
    assert.equal(await input.inputValue(),'還在寫的句子');
    assert.deepEqual(await snap(),before);
  }
  console.log('✓ 今日與對話不會把過去的事或查詢範例記成待辦');
  await button(original,'將這則訊息寫成筆記').click();
  await cap.waitFor();
  assert.equal(await text.inputValue(),phrase);
  const copy = '週末散步\n買了一本手繪書';
  await text.fill(copy);
  await close();
  assert.deepEqual(await snap(),before);
  await button(hint,'存成筆記').click();
  await cap.waitFor();
  assert.match(await text.inputValue(),/我是芝芝/);
  await text.fill('另一段草稿');
  await close();
  await button(original,'繼續寫筆記').click();
  assert.equal(await text.inputValue(),copy);
  await button(cap,'存成筆記').click();
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await snap(),{...before,notes:[...before.notes,'週末散步']});
  assert.equal(await original.locator('p').innerText(),phrase);
  await button(hint,'繼續寫筆記').click();
  assert.equal(await text.inputValue(),'另一段草稿');
  await close();
  assert.equal(await input.inputValue(),'還在寫的句子');
  await say('謝謝，芝芝！');
  await p.locator('.ch-a.is-done').filter({hasText:'不客氣！'}).last().waitFor();
  assert.equal(await original.getByRole('button',{name:'將這則訊息寫成筆記'}).count(),1);
  await p.evaluate(async () => (await import('./core/registry.mjs')).setOn('notes',false));
  await button(original,'將這則訊息寫成筆記').waitFor({state:'detached'});
  assert.equal(await button(hint,'繼續寫筆記').count(),0);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 原文、回覆、對話和快速建立各自保留草稿，只有主動確認的原文轉成一篇筆記');
});
