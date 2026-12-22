// Personal FM only. No voice, external audio, model or real account.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';

const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async (page,base)=>{
  const {id,path}=await station(page);
  let frame;
  const q=sel=>frame.locator(sel);
  const op=(name,scope='',extra='')=>q((scope?scope+' ':'')+'[data-fm-op="'+name+'"]'+extra);
  const item=n=>'.an-fm-show[data-sid="show_'+n+'"]';
  const list='[data-hits]';
  const click=async(name,scope='',extra='')=>op(name,scope,extra).tap();
  const tab=name=>click('tab','','[data-tab="'+name+'"]');
  const has=(sel,text)=>q(sel).filter({hasText:text}).first().waitFor();
  const button=act=>q('.an-fm [data-a="'+act+'"]');
  const saved=async ()=>page.evaluate(async path=>(await fetch('/api/'+path+'/library')).json(),path);
  async function inspect(stage){
    const sizes=await q('.an-fm').evaluate(root=>{
      const bad=[];
      for(const node of [root,...root.querySelectorAll('.fm-library,.fm-categories,.fm-actions,.fm-bookmark,[data-fm-op],[data-find]')]){
        const rect=node.getBoundingClientRect();
        if(!rect.width)continue;
        if(node.clientWidth+2<node.scrollWidth||node.matches('button')&&(rect.height<43.5||rect.width<43.5))
          bad.push([node.className,node.dataset.fmOp,rect.width,rect.height,node.scrollWidth]);
      }
      // The selected tab and primary search action share theme tokens.
      // A dark accent label over an accent fill was nearly unreadable.
      const light=color=>{
        const ch=(color.match(/[0-9.]+/g)||[]).slice(0,3).map(c=>Number(c)/255);
        return ch.reduce((sum,v,i)=>sum+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0);
      };
      for(const b of root.querySelectorAll('.fm-categories [aria-pressed=true],[data-find] button,.an-fm-pp')){
        const s=getComputedStyle(b);
        const [a,z]=[light(s.color),light(s.backgroundColor)].sort((x,y)=>x-y);
        if((z+.05)/(a+.05)<4.5)bad.push(['contrast',s.color,s.backgroundColor]);
      }
      return bad;
    });
    if(process.env.FM_SHOTS)
      await page.screenshot({path:join(process.env.FM_SHOTS,'shelf-'+width+'-'+stage+'.png'),scale:'css'});
    assert.deepEqual(sizes,[],stage);
  }
  async function enter(){
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    frame=page.frameLocator('iframe[src*="Angel.html"]').last();
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('#anmain [data-a=fm-open][data-id="'+id+'"]').tap();
    await op('tab','','[data-tab=search]').waitFor();
    await q('.an-fm [data-voice=text]').tap();
    assert.equal(await q('.an-fm [data-voice=text]').getAttribute('aria-pressed'),'true');
  }
  try{
    await enter();
    assert.equal(await q('.an-fm-show').count(),20);
    await click('later',item(0));await op('remove',item(0)).waitFor();
    await click('later',item(1));await op('remove',item(1)).waitFor();
    await tab('later');
    await click('down',list);
    await has('[data-hits] article:first-child strong','靠窗的風 1');
    await inspect('order');
    await tab('search');
    const query=async text=>{
      await q('[data-find] input').fill(text);
      await q('[data-find] [type=submit]').tap();
      await has('[data-hits] .an-hint','「'+text+'」');
    };
    await query('是一個標題');
    assert.equal(await q('[data-hits] em').count(),0);
    await has('[data-hits] strong','<em>');
    await query('燈塔');
    await has('[data-hits] .fm-bookmark small','深夜故事');
    await inspect('search');
    await click('listen',list);
    await has('[data-player] .an-fm-now','燈塔');
    await button('fm-toggle').tap();
    await click('mark','[data-player]');
    await op('unmark','[data-player]').waitFor();
    await inspect('player');
    await button('fm-stop').tap();
    await q(item(2)+' [data-a=fm-play]').tap();
    await button('fm-next').tap();
    await has('[data-player] .an-fm-now','書店');
    await button('fm-toggle').tap();
    await op('listen',item(2)).waitFor();
    const snapshot=await saved();
    assert.equal(snapshot.history[0].i,1);
    assert.equal(snapshot.history[0].id,'show_2');
    assert.equal(snapshot.marks[0].id,'show_29');
    assert.deepEqual(snapshot.later.map(i=>i.id),['show_1','show_0']);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await page.evaluate(()=>__yuwenLocal.flush());
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.YWAngel&&window.WarmthOS?.homeReady,null,{timeout:45000});
    await enter();
    assert.deepEqual(await saved(),snapshot);
    await click('listen',item(2));
    await has('[data-player] .an-fm-now','書店');
    await button('fm-toggle').tap();
    await click('listen','[data-player]');
    await has('[data-player] .an-fm-now','第 2 集');
    await button('fm-stop').tap();
    await tab('marks');
    await has(list+' article','燈塔');
    await inspect('marks');
    await click('listen',list);
    await has('[data-player] .an-fm-now','燈塔');
    await button('fm-next').tap();
    await has('[data-player]','播完了');
    await tab('history');
    await has(list+' article:first-child','已播完');
    assert.equal((await saved()).history[0].done,true);
    await click('privacy');
    await click('remember');
    await has('[data-privacy] button','恢復記錄');
    await click('confirm');
    await inspect('privacy');
    await click('clear');
    await has('[data-listmsg]','已清除');
    await q(item(1)+' [data-a=fm-play]').tap();
    await button('fm-next').tap();
    await button('fm-stop').tap();
    const final=await saved();
    assert.equal(final.remember,false);
    assert.equal(final.history.length,0);
    assert.deepEqual(final.marks,snapshot.marks);
    assert.deepEqual(final.later,snapshot.later);
    console.log('Passed',width,'chapter, text search, bookmark, ordered later, same-profile reload, prior segment, completed, privacy.');
  }catch(e){
    console.log(await q('.an-fm').innerText({timeout:1000}).then(x=>x.slice(0,485)).catch(()=>'-'));
    throw e;
  }
},{width,height:844},null,{mobileTouch:true});
