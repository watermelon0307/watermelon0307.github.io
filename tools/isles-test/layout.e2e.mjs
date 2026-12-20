import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';

const sizes=[[320,620],[390,844],[768,1024],[1280,720],[844,390]];
const langs=['zh-Hant','zh-Hans','ja','ko','en'];
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.ISLES_SHOTS;
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Isles.html"]').last(),q=s=>f.locator(s);
  await page.evaluate(()=>WarmthOS.nav('Isles.html',{}));
  const ready=()=>q('#isles[aria-busy=false]').waitFor({timeout:12000});
  const go=async(act,id)=>{
    await ready();
    const btn=q('[data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
    if(wk)await btn.tap();else await btn.click();
    await ready();
  };
  await q('[data-act=solo]').waitFor();
  let count=0,width,height,lang;
  const errors=[];
  const check=async(stage)=>{
    const issues=await q('#isles').evaluate(async el=>{
      const w=el.ownerDocument.defaultView;
      await new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r)));
      const issues=[];
      for(const n of [el,...el.querySelectorAll('main,.row,.channel,#scroll,.options,.choice,.btn,.tool,.progress,.summary,.confirm,.section,.cover,.paper,.builder,.intro,.dockrow,.locator,.locations,.cards,dialog[open],.file,.stops,button')]){
        if(!n.clientWidth)continue;
        if(n.scrollWidth>n.clientWidth+1)issues.push([n.id||n.className,n.scrollWidth,n.clientWidth,n.textContent.slice(0,24)]);
        if(n.tagName==='BUTTON'&&(n.offsetHeight<41||n.offsetWidth<39))issues.push(['size',n.dataset.act,n.offsetHeight,n.offsetWidth]);
      }
      const dock=el.querySelector('#dock')?.getBoundingClientRect(),map=el.querySelector('#world')?.getBoundingClientRect();
      if(dock&&map&&(dock.x<map.x-1||dock.right>map.right+1||dock.bottom>map.bottom+1))issues.push(['controls outside map']);
      return issues;
    });
    if(dir&&(width===320&&lang==='en'||width===1280&&lang==='zh-Hant'||issues.length&&errors.length<3))
      await page.screenshot({path:dir+'/'+(wk?'w':'c')+'-'+width+'-'+lang+'-'+stage+'.png',scale:'css'});
    if(issues.length)errors.push({width,height,lang,stage,issues});
    count++;
  };
  for([width,height] of sizes){
    await page.setViewportSize({width,height});
    for(lang of langs){
      await q('main').evaluate((el,k)=>el.ownerDocument.defaultView.WarmthI18n.setLang(k),lang);
      await q('html[lang="'+lang+'"]').waitFor();
      await check('home');
      await go('dress');await check('avatar');await go('dismiss');
      await go('design');await check('workshop');await go('back');
      await go('authorize');await check('allow');await go('dismiss');
      await go('solo');await q('#world canvas').waitFor();await check('map');
      await go('dest');await check('places');
      await go('dismiss');await go('back');
    }
  }
  assert.equal(count,150);
  console.log('Checked',count,'views. Overflow or small controls',errors.length);
  assert.deepEqual(errors.slice(0,6),[]);
},{width:320,height:620},async page=>{
  await page.addInitScript(()=>{
    // Keep this layout pass independent of GPU availability.
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(k,...args){return /^webgl/.test(k)?null:orig.call(this,k,...args);};
  });
});
