import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {oauthFixtures} from './one-read.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/calendar',init:()=>{
    const fetch0=window.fetch.bind(window);window.calendarCalls=[];
    window.fetch=async(url,o)=>{
      const u=new URL(url.url||url,location.href);
      if(u.hostname!=='www.googleapis.com')return fetch0(url,o);
      calendarCalls.push(u.href);
      if(u.pathname.endsWith('calendarList'))return Response.json({items:[{id:'mine',summary:'我的課程'}]});
      const a=u.searchParams.get('timeMin').slice(0,10),b=u.searchParams.get('timeMax').slice(0,10);
      return Response.json({items:[
        {summary:'週末閱讀',start:{date:a},end:{date:b},attendees:['這不該被匯入']},
        {summary:'繪畫練習',start:{dateTime:a+'T12:30:00+00:00'},end:{dateTime:a+'T13:30:00+00:00'}}]});
    };
  }});
  const access=await oauthFixtures(p,{value:'ok'});
  const go=(ctx)=>ctx.evaluate(async()=>{(await import('/chizu/modules/calendar/remote.mjs')).remoteCalendar();});
  const btn=(name,ctx=p)=>ctx.getByRole('button',{name,exact:true}).last();
  const data=(k,ctx=p)=>ctx.evaluate(async k=>(await import('/chizu/core/store.mjs')).store.all(k),k);
  p.setDefaultTimeout(40000);
  await p.waitForSelector('.ca-t');
  const cloud=async()=>{
    await go(p);
    await btn('Google 或 Outlook').click();
    await p.getByLabel('公開的 Client ID',{exact:true}).last().fill('fixture-calendar');
    await btn('授權查看行事曆').click();
    await p.getByText('我的課程',{exact:true}).last().click();
    await p.getByRole('checkbox',{name:'帶入週末閱讀'}).waitFor();
  };
  await cloud();
  assert.equal(access.length,1);assert.equal((await p.evaluate(()=>calendarCalls)).length,2);
  assert.ok(access[0].searchParams.get('scope').split(' ').every(s=>s.endsWith('.readonly')));
  assert.ok(await btn('匯入選取的 2 筆').isDisabled());
  assert.deepEqual(await data('event'),[]);assert.deepEqual(await overflow(p),[]);
  await p.getByRole('checkbox',{name:'帶入繪畫練習'}).click();
  await btn('匯入選取的 1 筆').click();
  const [event]=await data('event');
  assert.equal(event.title,'週末閱讀');assert.equal(event.allDay,true);
  assert.doesNotMatch(JSON.stringify(event),/不該被匯入|one-read-only/);
  await cloud();
  assert.ok(await p.getByRole('checkbox',{name:'帶入週末閱讀'}).isDisabled());
  await p.getByRole('switch',{name:'仍要匯入重疊時段'}).click();
  await btn('匯入選取的 1 筆').click();
  assert.equal((await data('event')).length,2);
  assert.deepEqual(p.errors,[]);
  const shell=await open({path:'/__chizu_host.html',size:'phone'});
  shell.setDefaultTimeout(45000);
  await shell.evaluate(()=>{
    window.WarmthOS={current:'Chizu',nav(){},subscribe(){return ()=>{};}};
    window.YWDevice={platform:'ios-native',async call(method,args){
      if(method!=='agenda.pick'||args.kind!=='task')return {ok:false};
      return {ok:true,items:[{title:'去圖書館還書',task:true,due:args.to,time:'16:40',notes:'不要儲存'}]};
    }};
    document.body.replaceChildren();
    const f=document.createElement('iframe');
    f.src='/chizu/#/calendar';f.width='390';f.height='844';
    document.body.appendChild(f);
  });
  const inner=await (await shell.waitForSelector('iframe')).contentFrame();
  await inner.waitForSelector('.ca-t');
  await go(inner);
  await btn('Apple 提醒事項',inner).click();
  await btn('匯入選取的 1 筆',inner).click();
  const [task]=await data('task',inner);
  assert.equal(task.title,'去圖書館還書');assert.equal(task.dueTime,'16:40');
  assert.doesNotMatch(JSON.stringify(task),/不要儲存/);
  assert.deepEqual(shell.errors,[]);
  console.log('✓ 雲端日程單次授權、重疊確認、挑選與去重、原生提醒預覽及匯入');
});
