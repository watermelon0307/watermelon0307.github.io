// Stress the actual directory renderer and stylesheet without authentication
// or network access. Real members and messages are covered in directory.e2e.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main id="lkroot"><div class="lk-main"><div class="lk-body" id="lk-home"><header style="height:180px"></header><section class="lk-list"></section></div></div></main>');
  const os=f=>fileURLToPath(new URL('../../os/'+f,import.meta.url));
  await page.addStyleTag({path:os('link.css')});
  await page.addScriptTag({path:os('link-directory.js')});
  const stats=await page.evaluate(async()=>{
    const box=document.querySelector('#lk-home'),root=box.querySelector('.lk-list');
    const view=WarmthLinkDirectory(box);
    const flush=(n=3)=>new Promise(ok=>{
      const frame=()=>n--?requestAnimationFrame(frame):ok();
      frame();
    });
    const ensure=(value,what)=>{if(!value)throw Error(what);};
    let made=0;
    const build=data=>{
      made++;
      const row=document.createElement('button');
      row.type='button';
      row.className='lk-row room';
      row.dataset.id=data.id;
      row.textContent=data.name;
      return row;
    };
    let items=Array.from({length:20000},(_,i)=>({id:'i'+(i+1),name:'第 '+(i+1)+' 間'}));
    root.append(view.rows('rooms',items,build,d=>[d.name]));
    view.refresh();
    await flush();
    const count=()=>root.querySelectorAll('button').length;
    const first=count();
    const node=id=>root.querySelector('[data-id="'+id+'"]');
    const at=key=>node(key).getBoundingClientRect().top-box.getBoundingClientRect().top;
    const keys=()=>Array.from(root.querySelectorAll('button'),n=>n.dataset.id);
    const jump=async n=>{
      box.scrollTop=180+n*72;
      await flush();
      ensure(node('i'+(n+1)), 'missing target '+n);
    };
    await jump(9200);
    const prev=made;
    for(let tick=0;tick<80;tick++){
      box.scrollTop+=72;
      box.dispatchEvent(new Event('scroll'));
    }
    await flush();
    const burst=made-prev;
    ensure(node('i9281')&&burst>0&&burst<=24,'one bounded draw per frame '+burst);
    const row=node('i9281'),top=at('i9281');
    row.focus({preventScroll:true});
    const next=[items.at(-1),...items.slice(0,-1)].map(o=>({...o}));
    view.refresh({rooms:next});
    await flush();
    ensure(node('i9281')===row&&row===document.activeElement,'unrelated update replaced the selected contact');
    ensure(Math.abs(at('i9281')-top)<=1,'lost anchor on reorder');
    const madeBefore=made;
    for(let n=0;n<10;n++)view.refresh({rooms:next.map(o=>({...o}))});
    ensure(made===madeBefore,'unchanged server pages rebuilt buttons');
    const changed=next.map(o=>o.id==='i9282'?{...o,name:'新名稱'}:o);
    view.refresh({rooms:changed});
    ensure(made-madeBefore===1&&node('i9282').textContent==='新名稱','one modified row');
    ensure(document.activeElement===row,'focus stolen');
    box.scrollTop=box.scrollHeight;
    await flush();
    ensure(node('i19999')&&document.activeElement===row&&count()<26,'keep one focused contact');
    node('i19999').focus({preventScroll:true});
    const key=k=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
    key('Home');
    ensure(document.activeElement.dataset.id==='i20000','Home');
    for(let i=0;i<90;i++)key('ArrowDown');
    ensure(document.activeElement.dataset.id==='i90','arrow beyond overscan');
    key('End');
    ensure(document.activeElement.dataset.id==='i19999','End');
    key('PageUp');
    ensure(document.activeElement.dataset.id!=='i19999','PageUp');
    // Place a complete row just below the clipped tail of the previous one.
    await jump(7000);
    node('i7000').focus({preventScroll:true});
    const focused=document.activeElement.dataset.id,before=at(focused);
    const custom=document.createElement('style');
    custom.textContent='#lk-home .lk-rows .lk-row.room {min-height:96px;}';
    document.head.append(custom);
    await flush(7);
    ensure(Math.abs(at(focused)-before)<=1&&at(focused)<box.clientHeight,'large text moved the first row '+before+' to '+at(focused));
    const slots=[...root.querySelectorAll('.lk-slot')].map(s=>s.getBoundingClientRect());
    for(let i=1;i<slots.length;i++)ensure(slots[i].top>=slots[i-1].bottom-1,'overlapping large text');
    ensure(new Set(keys()).size===count(),'duplicate identities');
    const small=changed.slice(-5);
    view.refresh({rooms:small});
    await flush();
    ensure(count()===5 && root.offsetHeight===480,'truncate to short list');
    view.refresh({rooms:changed});
    await flush();
    ensure(count()<26&&root.offsetHeight===96*items.length,'long list restored');
    const finalNodes=count(),repaints=made;
    box.scrollTop=16000;
    box.dispatchEvent(new Event('scroll'));
    view.destroy();
    box.scrollTop=800;
    await flush(4);
    ensure(made===repaints,'pending frame or observation leaked');
    return {first,burst,finalNodes,made};
  });
  assert.ok(stats.first<=24);
  assert.deepEqual(errors,[]);
  console.log('✓ 20000 rows, keyboard, resize, local update, disposal',stats);
}finally{
  await browser.close();
  srv.close();
  srv.closeAllConnections();
}
