// Real device-local script preview and five locale tables. No cloud traffic.
import {withAngel} from '../check/angel-fixture.mjs';
import {script} from './story.mjs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.FESTIVAL_SHOTS;
const sizes=[[320,672],[390,844],[768,1024],[1280,720]],langs=['zh-Hant','zh-Hans','ja','ko','en'];
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Festival.html"]').last(),q=s=>f.locator(s);
  const ready=()=>q('#festival[aria-busy=false]').waitFor();
  const go=async k=>{
    await ready();
    const b=q('[data-act="'+k+'"]').first();
    if(wk)await b.tap();else await b.click();
    await ready();
  };
  const doc=script();
  const visual=[{id:'s1',tone:'ink',frame:'close',light:'cyan',air:'glow',sound:'chimes',
    art:{id:'PRIVATE_PHOTO',hash:'c'.repeat(64),mt:15},figures:[{role:'r1',figure:'bell'}]}];
  doc.roles[0].part='PRIVATE_STORY';
  doc.scenes[0].lines[0].text='B'.repeat(600);
  const id=randomUUID();
  const calls=[];
  page.on('request',r=>{if(r.url().includes('warmth_link_'))calls.push(r.method());});
  await page.evaluate(async body=>{
    await api('core/stage',body);
    WarmthOS.nav('Stage.html',{});
  },{id,script:doc,cast:[],visual,title:'X'.repeat(92),rev:0,version:0});
  const project=page.frameLocator('iframe[src*="Stage.html"]').last();
  await project.locator('[data-op=festival]').click();
  await ready();
  const problems=[];
  let count=0;
  async function check(stage,width,l){
    await ready();
    const info=await q('#festival').evaluate(async el=>{
      const w=el.ownerDocument.defaultView;
      await new Promise(resolve=>w.requestAnimationFrame(()=>w.requestAnimationFrame(resolve)));
      const problems=[];
      for(const n of [el,...el.querySelectorAll('#top,#main,#scroll,dialog[open],.row,.poster,.slip,.book,.card,.title,.spread,button,form,.cue-choice,.cue-card,.cue-speech,.cue-proof,.cue-sample,.cue-list,.tide-desk,.tide-tv,.tide-lines,fieldset')]){
        if(n.clientWidth&&n.scrollWidth>n.clientWidth+2)problems.push([n.id||n.className||n.tagName,n.clientWidth,n.scrollWidth]);
      }
      const menu=el.querySelector('.tide-desk select');
      if(menu){
        const bounds=menu.getBoundingClientRect(),area=menu.closest('.tide-desk').getBoundingClientRect();
        if(bounds.width<150||bounds.right>area.right+2)problems.push(['menu',bounds.width,area.width]);
      }
      const poster=el.querySelector('.poster');
      if(poster&&poster.querySelector('button').getBoundingClientRect().bottom>poster.getBoundingClientRect().bottom-5)problems.push('cropped button');
      return {width:w.innerWidth,problems};
    });
    if(dir&&(info.problems.length&&problems.length<3||stage==='entry'&&l==='en'||stage==='preview'&&width===320&&l==='ja')){
      await page.screenshot({path:dir+'/'+(wk?'w-':'c-')+stage+'-'+width+'-'+l+'.png',scale:'css'});
    }
    if(info.problems.length)problems.push({stage,l,width,info});
    count++;
  }
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    for(const l of langs){
      await q('main').evaluate((el,l)=>el.ownerDocument.defaultView.WarmthI18n.setLang(l),l);
      await q('html[lang="'+l+'"]').waitFor();
      await check('entry',width,l);
      await go('rill-sample');
      await q('#sheet [data-credit]').filter({hasText:/./}).waitFor();
      await check('rill',width,l);
      await q('#sheet [data-act=rill-motion][aria-pressed]').waitFor();
      if(width===320&&l==='zh-Hant'){
        await q('#festival').evaluate(el=>{
          const w=el.ownerDocument.defaultView;
          w.dispatchEvent(new w.PageTransitionEvent('pagehide',{persisted:true}));
          w.dispatchEvent(new w.PageTransitionEvent('pageshow',{persisted:true}));
        });
        assert.equal(await q('#sheet[open],.tide-tv').count(),0);
        await go('rill-sample');
        await q('#sheet .tide-tv[data-mode=playing]').waitFor();
      }
      await go('close');
      await go('local');
      await check('archive',width,l);
      await go('preview');
      await q('dialog[open] .book').waitFor();
      assert.doesNotMatch(await q('.book').textContent(),/PRIVATE_STORY/);
      await check('preview',width,l);
      await go('directions');
      const proof=q('[data-act=proof][data-id="0"]');
      await proof.evaluate(el=>{const d=el.closest('details');if(d)d.open=true;});
      await go('proof');
      await q('.cue-speech').filter({hasText:'B'.repeat(600)}).waitFor();
      await check('directions',width,l);
      await go('proofLine');
      await q('.cue-shot .shot-close.light-cyan .actor-art').waitFor();
      assert.doesNotMatch(await q('.book').textContent(),/PRIVATE_/);
      await check('illustration',width,l);
      await go('close');await go('back');
    }
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert.deepEqual(calls,[]);
  assert.deepEqual(problems.slice(0,4),[]);
  console.log(count,'views fit. No private notes in the public copy, no model or cloud connections.');
},{width:320,height:672});
