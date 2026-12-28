// Real Notes routes in an isolated browser. Respect the native form controls
// and verify the warm iframe stops polling even with an outstanding reminder.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

const outside=[], sheets=[], problems=[];
await withNotes({count:2,beforeLaunch:async page=>{
  page.on('request',request=>{
    const url=new URL(request.url());
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) outside.push(url.hostname);
    if (url.pathname.endsWith('/iansui.css')) sheets.push(url.pathname);
  });
  page.on('console',msg=>{
    if (/\{\{(sh\.rm|b\.dueV)|does not conform to the required format/.test(msg.text()))
      problems.push(msg.text().slice(0,120));
  });
}},async ({frame,home,launch})=>{
  const state=()=>frame.evaluate(()=>{
    const i=WOS.instance();
    return [i._visible,i.tick!=null];
  });
  assert.deepEqual(await state(),[true,true]);
  assert.deepEqual(sheets,[]);
  await home();
  assert.deepEqual(await state(),[false,false]);
  assert.equal((await launch()).frame,frame);
  assert.deepEqual(sheets,[]);

  const open=async id=>{
    await frame.evaluate(id=>WOS.instance().openNote(id),id);
    await frame.waitForFunction(id=>WOS.instance().state.nid===id,id);
    await frame.locator('#ntitle').waitFor();
  };
  await open('probe_0');
  await frame.waitForFunction(()=>document.querySelector('link[href$="/iansui.css"]')?.sheet);
  const loaded=await frame.evaluate(async()=>{
    const fonts=await document.fonts.load('16px Iansui','筆記');
    return fonts.length>0 && fonts.every(face=>face.status==='loaded');
  });
  assert.equal(loaded,true);
  await frame.evaluate(()=>WOS.instance().updBlock('probe_0','p_0',{
    t:'todo',d:false,due:new Date(2035,0,12,20).getTime()
  }));
  const due=frame.getByLabel('待辦期限',{exact:true});
  assert.equal(await due.inputValue(),'2035-01-12');
  await due.fill('2035-02-14');
  await frame.waitForFunction(()=>WOS.instance().note().blocks[0].due===new Date(2035,1,14,20).getTime());
  await frame.evaluate(()=>WOS.instance().remindSheet());
  const date=frame.getByLabel('提醒日期',{exact:true}),time=frame.getByLabel('提醒時間',{exact:true});
  await date.fill('2035-02-13');
  await time.fill('16:45');
  await frame.getByRole('button',{name:'設定提醒',exact:true}).last().click();
  await frame.waitForFunction(()=>WOS.instance().state.sheet==='' && WOS.instance().note().remind===new Date(2035,1,13,16,45).getTime());
  await frame.evaluate(()=>WOS.instance().flushNotes());
  await home();
  assert.deepEqual(await state(),[false,false]);
  assert.equal((await launch()).frame,frame);
  await frame.evaluate(()=>WOS.instance().remindSheet());
  assert.equal(await date.inputValue(),'2035-02-13');
  assert.equal(await time.inputValue(),'16:45');
  assert.equal(await due.inputValue(),'2035-02-14');
  const saved=await frame.evaluate(()=>{
    const row=JSON.parse(localStorage.getItem('warmth.notes')).notes.find(n=>n.id==='probe_0');
    return row.remind===new Date(2035,1,13,16,45).getTime() && row.blocks[0].due===new Date(2035,1,14,20).getTime();
  });
  assert.equal(saved,true);
  await frame.evaluate(()=>WOS.instance().setState({sheet:''}));
  await open('probe_1');
  await frame.evaluate(()=>WOS.instance().setRemind(Date.now()+60000));
  await frame.waitForFunction(()=>WOS.instance().note().remind>Date.now());
  await home();
  assert.deepEqual(await state(),[false,false]);
  await frame.evaluate(()=>{
    const realNow=Date.now, i=WOS.instance(), original=i.toastMsg;
    window.reminders=[];
    i.toastMsg=function(text,...rest){
      if (text.startsWith('提醒：')) window.reminders.push(text);
      return original.call(this,text,...rest);
    };
    Date.now=()=>realNow()+120000;
    i.minute();
  });
  assert.deepEqual(await frame.evaluate(()=>window.reminders),[]);
  assert.equal((await launch()).frame,frame);
  await frame.waitForFunction(()=>window.reminders.length>0);
  assert.deepEqual(await state(),[true,true]);
  assert.deepEqual(await frame.evaluate(()=>{
    const i=WOS.instance();
    i.minute();
    return window.reminders;
  }),['提醒：筆記樣本 0002']);
  assert.deepEqual(problems,[]);
  assert.deepEqual(outside,[]);
  assert.deepEqual(sheets,['/chizu/fonts/iansui.css']);
  console.log('✓ 筆記只在編輯時載入站內手寫字型，日期和時間可編輯及保存，背景停表並只補一次到期提醒');
});
