// Mobile, tablet and desktop. Exercise real translated strings with dense input.
// A browser without WebGL must still be able to edit, water and save a room.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.VOYAGE_SHOTS;
const sizes=[[320,672],[390,844],[768,1024],[1280,720]],langs=['zh-Hant','zh-Hans','ja','ko','en'];
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Voyage.html"]').last(),q=s=>f.locator(s);
  const ready=()=>q('#voyage[aria-busy=false]:not([hidden])').waitFor();
  const go=async(k,id)=>{
    await ready();
    const b=q('[data-act="'+k+'"]'+(id?'[data-id="'+id+'"]':'')).first();
    if(wk)await b.tap();else await b.click();
    await ready();
  };
  const line=await page.evaluate(async()=>{
    const cid='traveler_'+('a'.repeat(49));
    angelAdd(cid);
    const {born}=(await api('core/voyage')).actors.find(o=>o.cid===cid);
    const {created,line}=await api('core/voyage/create',{cid,born,title:'E'.repeat(24),confirm:true,key:crypto.randomUUID()});
    const target={created,line,cid,born};
    const first=await api('core/voyage/change',{...target,key:crypto.randomUUID(),op:'step',revision:0,payload:{path:'tide',stop:0,choice:0}});
    await api('core/voyage/change',{...target,key:crypto.randomUUID(),op:'write',revision:1,payload:{code:first.code,note:'旅'.repeat(70)+'A'.repeat(210)}});
    WarmthOS.nav('Voyage.html',{});
    return line;
  });
  const results=[];
  let size,l;
  const check=async(stage,shot=false)=>{
    await ready();
    const data=await q('#voyage').evaluate(async el=>{
      const w=el.ownerDocument.defaultView;
      await new Promise(resolve=>w.requestAnimationFrame(()=>w.requestAnimationFrame(()=>resolve())));
      const issues=[el,...el.querySelectorAll('main,dialog[open],.actions,.paper,.hd,.choice,.stack,.pieces,.tiles,.garden,.row,#paper,#tabs,#sky,.settings,.grid,.btn,.grow')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.clientWidth,n.scrollWidth,n.textContent.trim().slice(0,20)]);
      return {issues,width:w.innerWidth};
    });
    if(dir&&(shot||data.issues.length&&results.length<4))await page.screenshot({path:dir+'/'+(wk?'w-':'c-')+'layout-'+size+'-'+l+'-'+stage+'.png',scale:'css'});
    if(data.issues.length)results.push({stage,l,size,...data});
  };
  await ready();
  await check('shelf');
  await go('open',line);
  for(const [width,height] of sizes){
    size=width;
    await page.setViewportSize({width,height});
    for(l of langs){
      await q('main').evaluate((el,locale)=>el.ownerDocument.defaultView.WarmthI18n.setLang(locale),l);
      await q('html[lang="'+l+'"]').waitFor();
      await check('map',l==='en'&&width===320);
      await go('path','tide');
      await check('story');
      await go('tab','album');
      await check('album');
      await go('card','tide00');
      await check('caption');
      await go('cancel');
      await go('tab','house');
      await check('house',l==='en'&&width===390);
      await go('tab','map');
    }
    console.log(width,'· five languages, map, story, album, caption, floor plan');
  }
  await go('tab','house');
  await q('#voyage').evaluate(el=>{
    const w=el.ownerDocument.defaultView,proto=w.HTMLCanvasElement.prototype,prev=proto.getContext;
    w.probed=false;
    proto.getContext=function(k,...xs){
      if(/webgl/i.test(k)){w.probed=true;return null;}
      return prev.call(this,k,...xs);
    };
  });
  await go('render');
  const result=await q('#voyage').evaluate(el=>({probed:el.ownerDocument.defaultView.probed,
    hasCanvas:!!el.querySelector('#canvas canvas'),message:el.querySelector('#toast').textContent}));
  console.log('WebGL unavailable',result);
  assert.equal(result.probed,true);
  assert.equal(result.hasCanvas,false);
  await q('#toast.bad:not([hidden])').waitFor();
  assert.match(await q('#toast').innerText(),/WebGL/);
  assert.equal(await q('#room-preview:not([hidden])').count(),0);
  await go('light');
  await go('save-home');
  await q('main[data-rev="3"]').waitFor();
  await go('water');
  await q('main[data-rev="4"]').waitFor();
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert.deepEqual(results.slice(0,6),[]);
  console.log('100 views fit. WebGL unavailable, layout saved, daily watering recorded. No model calls.');
},{width:320,height:672});
