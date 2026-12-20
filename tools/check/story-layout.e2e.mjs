import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

const kit=process.env.CHECK_WEBKIT==='1';
const sizes=[[320,620],[390,844],[768,1024],[1365,768],[844,390]];
const langs=['zh-Hant','zh-Hans','ja','ko','en'];
await withAngel(async page=>{
  page.setDefaultTimeout(9500);
  page.on('dialog',d=>d.accept());
  const errors=[];
  let count=0,lang;
  await page.evaluate(()=>WarmthOS.nav('Stage.html',{}));
  const f=await (await page.locator('.wos-win.top.ready[data-page=Stage] iframe').elementHandle()).contentFrame();
  const ready=()=>f.locator('#desk[aria-busy=false]').waitFor({state:'attached'});
  const op=async name=>{
    await f.locator('[data-op="'+name+'"]').first().evaluate(el=>el.click());await ready();
  };
  const check=async tag=>{
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      const issues=await f.evaluate(async()=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const errors=[];
        for(const n of document.querySelectorAll('#studio,#desk,.screen,.story-proof,.row,.plot,.controls,.tabs,.image,dialog[open],.spread,.stack,.pair,.speech,.proof-line,.read-tools,.slot-list,button')){
          if(!n.clientWidth)continue;
          if(n.scrollWidth>n.clientWidth+2)
            errors.push([n.id||n.className,n.scrollWidth,n.clientWidth,n.textContent.trim().slice(0,26)]);
          if(n.matches('button')&&(n.offsetHeight<42||n.offsetWidth<40))
            errors.push(['small',n.dataset.op,n.offsetHeight,n.offsetWidth]);
          if(n.matches('#desk,dialog[open]')&&n.clientHeight<136)errors.push(['height',n.id,n.clientHeight]);
        }
        return errors;
      });
      if(process.env.STORY_SHOTS&&(width===320&&lang==='en'||width===844&&lang==='zh-Hant'||issues.length&&errors.length<2)){
        await page.screenshot({path:process.env.STORY_SHOTS+'/'+(kit?'wk-':'c-')+width+'-'+lang+'-'+tag+'.png',scale:'css'});
      }
      count++;
      if(issues.length)errors.push({width,lang,tag,issues:issues.slice(0,4)});
    }
  };
  await ready();await f.locator('[data-op=sample]').waitFor();
  for(lang of langs){
    await page.emulateMedia({colorScheme:lang==='ko'?'dark':'light',reducedMotion:'reduce'});
    await f.evaluate(l=>WarmthI18n.setLang(l),lang);
    await f.locator('html[lang="'+lang+'"]').waitFor();
    await check('shelf');await op('sample');
    await f.locator('select[data-key=proof]').selectOption('2');await ready();
    await f.locator('#person .actor-art').waitFor();
    await check('novel');await op('art');await check('art');await op('cancel');
    await op('write');await check('write');await op('save');await op('run');
    await op('begin');await check('reading');await op('advance');await op('advance');
    await check('decision');await op('marks');await check('marks');await op('cancel');
    await op('finish');await op('back');await ready();
  }
  console.log('Story layouts',kit?'WebKit':'Chromium',count,errors.length,'issues',JSON.stringify(errors.slice(0,7)));
  assert.equal(count,175);assert.equal(errors.length,0);
},{width:390,height:844});
