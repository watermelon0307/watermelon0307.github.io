import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  for (const size of ['small','desktop']) {
    const p=await open({size,path:'/chizu/#/calendar/2026-12-31?view=days',reduced:true,fixedTime:'2026-12-31T17:00:00+08:00'});
    p.setDefaultTimeout(30000);
    try {
      await p.locator('html[data-ready]').waitFor({state:'attached'});
      const [id,zero]=await p.evaluate(async()=>{
        const {store}=await import('./core/store.mjs');
        const {settings}=await import('./core/settings.mjs');
        settings.set('cal.tz','Asia/Taipei');
        return [['跨年整理相冊','22:00',180],['整理書桌','23:00',60]].map(([title,at,estimate])=>
          store.create('task',{title,plannedAt:'2026-12-31T'+at+':00+08:00',estimate}).id);
      });
      const go=(date,view)=>p.evaluate(([date,view])=>{location.hash='#/calendar/'+date+'?view='+view;},[date,view]);
      const layers=enabled=>p.evaluate(async value=>{
        const {settings}=await import('./core/settings.mjs');
        settings.set('cal.show.tasks',value);
      },enabled);
      const slot=(task,date)=>p.locator('.ca-ev.is-task[data-ev="'+task+'#'+date+'"]');
      const first=slot(id,'2026-12-31'), second=slot(id,'2027-01-01');
      await second.waitFor();
      assert.equal(await first.locator('small').innerText(),'22:00 起');
      assert.equal(await second.locator('small').innerText(),'到 01:00');
      assert.equal(await slot(zero,'2026-12-31').count(),1);
      assert.equal(await slot(zero,'2027-01-01').count(),0);
      assert.equal(await first.locator('[data-edge=end]').count(),0);
      assert.equal(await second.locator('[data-edge=end]').count(),1);
      const card=p.locator('.ca-card.is-task');
      for(const row of [first,second]){
        await row.focus();
        await row.press('Enter');
        await card.getByRole('heading',{name:'跨年整理相冊'}).waitFor();
        await card.locator('p').filter({hasText:'22:00 – 明天 01:00'}).waitFor();
        assert.match(await card.textContent(),/跨年整理相冊[\s\S]*22:00 – 明天 01:00/);
        await p.keyboard.press('Escape');
        await card.waitFor({state:'detached'});
      }
      await go('2027-01-01','day');
      await p.waitForFunction(()=>document.querySelectorAll('.ca-day').length===1);
      await second.waitFor();
      if(size==='small'){
        const dots=p.locator('.ca-ws i.has');
        assert.equal(await dots.count(),2);
        await layers(false);
        await dots.first().waitFor({state:'detached'});
        await second.waitFor({state:'detached'});
        await layers(true);
        await second.waitFor();
        assert.equal(await dots.count(),2);
      }
      await go('2027-01-01','list');
      const row=p.locator('.ca-r.is-task').filter({hasText:'跨年整理相冊'}).filter({hasText:'接續前一天'});
      await row.first().waitFor();
      assert.equal(await row.count(),1);
      assert.match(await row.innerText(),/00:00[\s\S]*01:00/);
      await go('2027-01-01','month');
      if(size==='small'){
        const month=p.locator('.ca-ms-g'), active=month.locator('button[aria-pressed=true]');
        await active.waitFor();
        assert.match(await active.getAttribute('aria-label'),/1 個待辦/);
        assert.equal(await active.locator('span i').count(),1);
        await p.locator('.ca-pm .ca-r.is-task').filter({hasText:'接續前一天'}).waitFor();
        const prev=month.getByRole('button',{name:/12月31日.*2 個待辦/});
        await prev.click();
        await p.locator('.ca-pm .ca-r.is-task').filter({hasText:'隔天結束'}).waitFor();
        assert.match(p.url(),/calendar\?view=month$/);
        await p.locator('.ca-pm h2 button').click();
        await p.locator('.ca-ws').waitFor();
        assert.doesNotMatch(p.url(),/view=month/);
      }else{
        const block=p.locator('.ca-mi.is-task[data-ev="'+id+'"]');
        await block.waitFor();
        await p.locator('.ca-cols').getByRole('button',{name:'展開側欄'}).click();
        const mini=p.locator('.ca-side .cz-mc [data-d="2027-01-01"] i');
        await mini.waitFor();
        await layers(false);
        await mini.waitFor({state:'detached'});
        await block.waitFor({state:'detached'});
        await layers(true);
        await mini.waitFor();
        await block.waitFor();
        assert.equal(await block.evaluate(el=>el.style.getPropertyValue('--w')),'2');
        assert.equal(await p.locator('.ca-mi.is-task[data-ev="'+zero+'"]').evaluate(el=>el.style.getPropertyValue('--w')),'1');
        await p.locator('.ca-cols').getByRole('button',{name:'收合側欄'}).click();
        await p.locator('.ca-nav').getByRole('button',{name:'往前'}).click();
        await p.waitForURL(/calendar\/2026-12-01\?view=month$/);
        await block.waitFor();
        await p.locator('.ca-seg').getByText('週',{exact:true}).click();
        await p.waitForFunction(()=>document.querySelectorAll('.ca-day').length===7);
        assert.doesNotMatch(p.url(),/view=month/);
        await go('2027-01-01','year');
        await p.locator('.ca-y button[title="1 個安排"]').waitFor();
        await layers(false);
        await p.locator('.ca-y button[title="1 個安排"]').waitFor({state:'detached'});
        await layers(true);
        await p.evaluate(async id=>{
          const {store}=await import('./core/store.mjs');
          const {settings}=await import('./core/settings.mjs');
          settings.set('week.first',1);
          store.update(id,{ plannedAt:'2026-12-29T10:00:00+08:00', estimate:3000, due:'2027-01-02', dueTime:'17:00' });
        },id);
        await go('2027-01-01','month');
        const deadline=p.locator('.ca-mi.is-task[data-deadline]');
        await deadline.waitFor();
        assert.match(await deadline.innerText(),/截止/);
        assert.equal(await p.locator('.ca-mi.is-task[data-ev="'+id+'"]').count(),2);
        await go('2026-12-31','week');
        const bar=p.locator('.ca-strip .is-task').filter({hasText:'跨年整理相冊'});
        await bar.waitFor();
        const stamp=()=>p.evaluate(async id=>{
          const {store}=await import('./core/store.mjs'), t=store.peek(id);
          return [t.plannedAt.slice(0,16), t.estimate,t.due];
        },id);
        await bar.focus();
        await bar.press('Alt+ArrowRight');
        assert.deepEqual(await stamp(),['2026-12-29T10:00',3000,'2027-01-03']);
        const stop=first.locator('[data-edge=end]');
        await stop.scrollIntoViewIfNeeded();
        const box=await stop.boundingBox(), middle=box.x+box.width/2;
        const info=await p.locator('.ca-day').first().evaluate(el=>{
          const r=el.getBoundingClientRect();
          return { y:r.y, h:r.height/24 };
        });
        await p.mouse.move(middle,box.y+box.height/2);
        await p.mouse.down();
        try {
          await p.mouse.move(middle,info.y+13*info.h,{steps:8});
          const ghost=p.locator('.ca-body>.ca-ev.is-ghost');
          await ghost.filter({hasText:'到 13:00'}).waitFor();
          assert.equal(await ghost.count(),3);
          assert.deepEqual(await stamp(),['2026-12-29T10:00',3000,'2027-01-03']);
        } finally {await p.mouse.up();}
        await p.locator('.ca-ev.is-ghost').first().waitFor({state:'detached'});
        assert.deepEqual(await stamp(),['2026-12-29T10:00',3060,'2027-01-03']);
        await go('2026-12-31','day');
        await p.locator('.ca-ds').getByText('跨年整理相冊').first().waitFor();
        await layers(false);
        await p.locator('.ca-ds').waitFor({state:'detached'});
        assert.doesNotMatch(await p.locator('.ca-cols').innerText(),/跨年整理相冊/);
        console.log('✓ 期限與預定日期分開。第三天拖長一小時，預覽顯示三段，放開才改時長');
      }
      assert.deepEqual(await overflow(p),[]);
      assert.deepEqual(await p.evaluate(async()=>{
        const {store}=await import('./core/store.mjs');
        return [store.all('task').length,store.all('event').length];
      }),[2,0]);
      assert.deepEqual(p.errors,[]);
      console.log('✓ '+size+' 跨年待辦在兩天能打開同一張卡，月曆與清單都有接續，午夜結束不多一天');
    } finally { await p.close(); }
  }
});
