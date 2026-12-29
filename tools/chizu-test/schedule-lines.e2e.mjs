// 模擬在手機輸入列當中貼上文字，不讀取系統剪貼簿。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const paste = (field,text,from,to) => field.evaluate((el,{text,from,to})=>{
  if(from!=null) el.setSelectionRange(from,to);
  const e=new Event('paste',{bubbles:true,cancelable:true});
  Object.defineProperty(e,'clipboardData',{value:{getData:type=>type==='text/plain'?text:''}});
  return !el.dispatchEvent(e);
},{text,from,to});

await withBrowser(async ({open}) => {
  const p=await open({size:'small',path:'/chizu/#/tasks?view=all',reduced:true,fixedTime:'2026-12-31T00:45:00+08:00'});
  p.setDefaultTimeout(32000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const state=()=>p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return [store.all('task').map(t=>[t.title,t.due,t.tags||[]]),store.all('event').map(e=>[e.title,e.startAt.slice(0,16),e.endAt.slice(0,16)]),
      store.count('chat'),store.count('expense')];
  });
  const empty=[[],[],0,0];
  const tasks=p.locator('.ts-top .ts-add'), input=tasks.locator('input'), area=tasks.locator('textarea');
  const preview=p.locator('.sh-schedule'), rows=preview.locator('.sh-plan');
  const undo=async()=>{
    await p.locator('.cz-toasts').getByRole('button',{name:'復原'}).last().click();
    assert.deepEqual(await state(),empty);
  };
  try {
    await input.focus();
    assert.equal(await paste(input,'整理房間\n回覆訊息'),true);
    await area.fill('');
    await input.waitFor();
    assert.equal(await input.evaluate(el=>el===document.activeElement),true,'清空後能直接繼續打字');
    await p.keyboard.type('next');
    assert.equal(await input.inputValue(),'next');
    const start='- [ ] 明天早上九點', end=' #宿舍';
    await input.fill(start+'舊內容'+end);
    const pasted='開會，下午兩點整理資料 #社團\r\n2. 待辦 早上八點開窗 #陽台\u2029拿包裹';
    assert.equal(await paste(input,pasted,start.length,start.length+3),true);
    await area.waitFor();
    const expected=start+pasted.replace(/\r\n|\u2029/g,'\n')+end;
    assert.equal(await area.inputValue(),expected);
    assert.equal(await area.evaluate(el=>el.selectionStart),expected.length-end.length);
    const show=tasks.getByRole('button',{name:'預覽 4 項'});
    await show.waitFor();
    assert.deepEqual(await overflow(p),[]);
    assert.equal(await tasks.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await show.click();
    await rows.nth(3).waitFor();
    assert.deepEqual(await state(),empty);
    await preview.getByRole('button',{name:'返回修改'}).click();
    await preview.waitFor({state:'detached'});
    assert.equal(await area.inputValue(),expected);
    await show.click();
    await rows.first().getByRole('button').filter({hasText:'12/31'}).click();
    await preview.getByRole('button',{name:'建立 4 項'}).click();
    await input.waitFor();
    const result=(await state())[0];
    assert.deepEqual(result.slice(0,2),[['開會','2026-12-31',['社團']],['整理資料','2026-12-31',['社團']]]);
    assert.deepEqual(result.slice(2).map(t=>[t[0],t[2]]),[['開窗',['陽台']],['拿包裹',['宿舍']]]);
    await undo();
    console.log('✓ 待辦貼上替換選取文字，保留游標和標籤，一行多事仍能整批核對與復原');
    assert.ok(await paste(input,'- [x] 已完成\n- [ ] 新的事'));
    await tasks.getByRole('status').filter({hasText:'已完成'}).waitFor();
    await area.fill(new Array(33).fill('交報告').join('\n'));
    await tasks.getByRole('status').filter({hasText:'32'}).waitFor();
    assert.equal(await tasks.getByRole('button',{name:'加入'}).isDisabled(),true);
    assert.deepEqual(await state(),empty);
    await area.fill('明天讀書\n寫報告');
    await tasks.getByRole('button',{name:'照原文就好'}).click();
    await tasks.getByRole('button',{name:'預覽 2 項'}).click();
    await preview.getByRole('button',{name:'建立 2 項'}).click();
    await input.waitFor();
    assert.deepEqual((await state())[0].map(t=>t[0]),['明天讀書','寫報告']);
    await undo();
    console.log('✓ 已完成或超過上限的清單不會意外建立，逐行照原文仍能建立');
    await p.evaluate(()=>{location.hash='#/calendar';});
    await p.locator('.ca-add').first().waitFor();
    await p.evaluate(async()=>{
      const {openQuick}=await import('./modules/calendar/quick.mjs');
      openQuick(document.querySelector('.ca-add'),{date:'2027-01-22',a:555,b:600});
    });
    const form=p.locator('.ca-quick');
    assert.equal(await paste(form.locator('input'),'開會\r日程 後天下午兩點看牙醫\u2028晚上十點到凌晨一點讀書，隔天早上七點跑步'),true);
    await form.getByRole('button',{name:'預覽 4 項'}).click();
    await rows.nth(3).waitFor();
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(await state(),empty);
    await preview.getByRole('button',{name:'建立 4 項'}).click();
    await form.waitFor({state:'detached'});
    assert.deepEqual((await state())[1],[
      ['開會','2027-01-22T09:15','2027-01-22T10:00'],
      ['看牙醫','2027-01-02T14:00','2027-01-02T15:00'],
      ['讀書','2027-01-22T22:00','2027-01-23T01:00'],
      ['跑步','2027-01-23T07:00','2027-01-23T08:00']
    ]);
    await undo();
    assert.deepEqual(p.errors,[]);
    console.log('✓ 日曆多行各自採用原時段、明確日期或隔天，跨日排程不跑掉');
  } catch(e) {
    console.log((await p.locator('body').innerText()).slice(-500),p.errors.slice(-3));
    throw e;
  }
});
