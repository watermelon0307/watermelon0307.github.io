import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  await f.locator('#annav [data-tab=live]').tap();
  await f.locator('#anmain [data-sub=fm]').tap();
  await f.locator('#anmain [data-a=fm-album]').waitFor();
  const report=await f.locator('#anmain').evaluate(async ()=>{
    const afterFocus=()=>new Promise(resolve=>setTimeout(resolve,130));
    const panel=()=>AN.panel({title:'試寫節目稿',body:'<textarea></textarea><input data-focus>'});
    const box=panel(),first=box.querySelector('textarea');
    first.focus();first.value='正在寫第二段';
    first.setSelectionRange(2,4);
    await afterFocus();
    const result={first:document.activeElement===first,selection:[first.selectionStart,first.selectionEnd]};
    const second=panel();
    second.querySelector('textarea').focus();
    AN.closeSheet(true);
    first.focus();
    await afterFocus();
    result.returned=document.activeElement===first;
    AN.closeSheet(true,true);
    const fresh=panel();
    await afterFocus();
    result.normal=document.activeElement===fresh.querySelector('[data-focus]');
    AN.closeSheet(true,true);
    return result;
  });
  assert.deepEqual(report,{first:true,selection:[2,4],returned:true,normal:true});
  console.log(report);
},{width:390,height:844},null,{mobileTouch:true});
