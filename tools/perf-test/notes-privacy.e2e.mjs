// Exercise the existing local PIN UI with synthetic notes. This is a screen
// lock test. It makes no claim about the contents or encryption of storage.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

await withNotes({count:6,privacy:true},async({frame,page,home,launch})=>{
  const privateFolder=frame.locator('button[aria-label="私密筆記"].nrow');
  const deleted=frame.locator('button[aria-label^="最近刪除"].nrow');
  const list=frame.locator('#nt-list');
  const dialog=frame.locator('[role=dialog][aria-label="私密筆記"]');
  const button=name=>frame.getByRole('button',{name,exact:true});
  const input=frame.locator('input[aria-label="搜尋筆記"]');
  const ready=async scr=>frame.waitForFunction(scr=>WOS.instance().state.scr===scr,scr);
  const locked=async()=>{
    await frame.waitForFunction(()=>!WOS.instance().state.unlocked && !WOS.instance().state.lock);
    const clean=await frame.evaluate(()=>{
      const root=WOS.root();
      const text=[root.textContent,...[...root.querySelectorAll('[aria-label]')].map(el=>el.ariaLabel),
        ...[...root.querySelectorAll('textarea,input')].map(el=>el.value)].join('\n');
      return !/僅限本人 [12]|不出現在預覽|私密更正/.test(text);
    });
    assert.ok(clean,'a private preview remained after relocking');
  };
  const prompt=async phase=>{
    await dialog.waitFor();
    await frame.waitForFunction(ph=>WOS.instance().state.lock?.ph===ph,phase);
    assert.doesNotMatch(await dialog.innerText(),/生物辨識/);
  };
  async function enter(digits){
    for(const digit of digits)await dialog.getByRole('button',{name:digit,exact:true}).click();
  }
  const pass='5768';
  await privateFolder.waitFor();
  await locked();
  await frame.evaluate(()=>{
    const i=WOS.instance();
    i.note('probe_1').remind=Date.now()-1000;
    i.minute();
  });
  await frame.waitForFunction(()=>WOS.instance().state.toast==='私密筆記有提醒');
  await locked();
  await button('搜尋筆記').click();
  await input.fill('僅限本人');
  await frame.getByText('找不到相符的筆記',{exact:true}).waitFor();
  await locked();
  await button('搜尋筆記').click();
  await deleted.click();
  await ready('list');
  const reveal=list.getByRole('button',{name:/解鎖私密筆記後/});
  await reveal.waitFor();
  assert.doesNotMatch(await list.innerText(),/最近刪除是空的/);
  await locked();
  await button('返回').click();
  await privateFolder.click();
  await prompt('set');
  await enter(pass);
  await prompt('confirm');
  await enter(pass);
  await ready('list');
  const own=list.getByRole('button',{name:/僅限本人 1/});
  await own.waitFor();
  await button('立即上鎖').click();
  await ready('lib');
  await locked();
  await privateFolder.click();
  await prompt('enter');
  await enter('1346');
  await dialog.getByText('密碼不對',{exact:true}).waitFor();
  assert.equal(await frame.evaluate(()=>WOS.instance().state.unlocked),false);

  // Closing while verification is pending must cancel this attempt.
  await enter(pass.slice(0,-1));
  await frame.evaluate(last=>{
    const root=WOS.root(),modal=root.querySelector('[role=dialog][aria-label="私密筆記"]');
    modal.querySelector('button[aria-label="'+last+'"]').click();
    modal.querySelector('button[aria-label="關閉"]').click();
  },pass.at(-1));
  await dialog.waitFor({state:'hidden'});
  await frame.waitForFunction(()=>!WOS.instance().state.lock);
  await locked();
  await ready('lib');

  // A link from a public note must not disclose the title of its private target.
  await frame.locator('button[aria-label^="全部備忘錄"]').click();
  await list.getByRole('button',{name:'筆記樣本 0001'}).click();
  await ready('edit');
  await frame.getByText('輸入密碼以開啟',{exact:true}).first().waitFor();
  await locked();
  await button('返回列表').click();
  await ready('list');
  await button('返回').click();
  await ready('lib');

  await deleted.click();
  await reveal.click();
  await prompt('enter');
  await enter(pass);
  await list.getByText('僅限本人 2',{exact:true}).first().waitFor();
  await home();
  await locked();
  assert.equal((await launch()).frame,frame);
  await locked();
  await button('返回').click();
  await privateFolder.click();
  await prompt('enter');
  await enter(pass);
  await own.click();
  await ready('edit');
  await frame.locator('#ntitle').fill('私密更正');
  await home();
  await locked();
  assert.equal((await launch()).frame,frame);
  await ready('lib');
  await locked();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes[1].title),'私密更正');
  await privateFolder.click();
  await prompt('enter');
  await enter(pass);
  await list.getByRole('button',{name:/私密更正/}).waitFor();
  console.log('Notes screen lock, canceled attempt, private search, trash, reference, edit and resume passed.');
});
