// Isolated rendering checks. No signed-in account, upload, camera, microphone
// or model. The live two-account round trip runs separately in takes.e2e.
import {withAngel} from '../check/angel-fixture.mjs';
import {script} from '../festival-test/story.mjs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

const sizes=[[320,612],[390,844],[768,1024],[1280,720],[320,568,1.25]];
const locales=['zh-Hant','zh-Hans','ja','ko','en'];
await withAngel(async page=>{
  const requests=[],errors=[],report=[];
  let count=0;
  page.on('request',r=>{if(r.url().includes('warmth_link_'))requests.push(r.method());});
  page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
  await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  const frame=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>frame.locator(s);
  await q('.hero').waitFor();
  const root=q('#quill');
  const doc={id:randomUUID(),phase:'open',peer:'<i>test</i>'+'X'.repeat(45),remark:'桃'.repeat(40),title:'M'.repeat(92),
    body:script(),host:true,revision:117,kind:'stage',tick:170,
    samples:{v:1,own:'off',peer:'off',mode:'off',items:[],now:new Date().toISOString(),until:null}};
  doc.body.scenes[0].lines[0].text='Q'.repeat(590)+'海岸的燈';
  const active=structuredClone(doc);
  const at=new Date().toISOString();
  Object.assign(active.samples,{own:'video',peer:'video',mode:'video',until:new Date(Date.now()+3600000).toISOString()});
  const review=structuredClone(active);
  review.samples.items=['tall','audio'].map((shape,n)=>({shape,id:randomUUID(),mine:!n,at,revision:117-n,
    path:'line.0.0',frames:8,sound:!!n,marks:Array.from({length:16},(_,i)=>({frame:Math.floor(i/2),mine:i%2===0,note:'clearer'}))}));
  await root.evaluate(async(el,input)=>{
    const {createDesk}=await import('./quill/take-desk.mjs');
    const {sizeOf,encode}=await import('./quill/tape.mjs');
    const {t}=await import('./quill/strings.mjs');
    const dialog=el.querySelector('#sheet');
    let desk;
    window.paintTestDesk=(i,lang,zoom)=>{
      desk?.stop();
      window.WarmthI18n.setLang(lang);
      dialog.close();
      dialog.replaceChildren();
      const header=document.createElement('h2'),root=document.createElement('section');
      el.style.fontSize=(15*zoom)+'px';
      header.textContent=t('雙人試錄');
      root.id='booth';dialog.append(header,root);
      dialog.showModal();
      desk=createDesk(root,input[i],{active:()=>true,check(){},clear(){},
        publish:()=>{throw Error('unexpected upload');},
        fail:e=>{window.renderFailure=e.message;},
        listen:(d,id)=>{
          const row=d.samples.items.find(o=>o.id===id);
          return {tick:d.tick,until:d.samples.until,id,bytes:encode({...row,data:new Uint8Array(sizeOf(row))})};
        }
      });
    };
    window.clearTestDesk=()=>{desk.stop();dialog.close();};
  },[doc,active,review]);
  for(const [width,height,scale=1] of sizes){
    await page.setViewportSize({width,height});
    for(const lang of locales){
      const paint=i=>root.evaluate((_,args)=>window.paintTestDesk(...args),[i,lang,scale]);
      const tap=key=>q('[data-take="'+key+'"]').first().click({timeout:6000});
      const inspect=async name=>{
        const problems=await root.evaluate(async el=>{
          await new Promise(resolve=>requestAnimationFrame(resolve));
          const failures=[];
          if(window.renderFailure)failures.push(window.renderFailure);
          const elements=[el,...el.querySelectorAll('dialog,#booth,.take-info,.spread,.row,label,.take-marks,button')];
          for(const item of elements){
            if(item.clientWidth&&item.scrollWidth>item.clientWidth+2)failures.push([item.id||item.className||item.localName,item.clientWidth,item.scrollWidth]);
          }
          const dialog=el.querySelector('dialog[open]').getBoundingClientRect();
          if(dialog.left<-1||dialog.top<-1||dialog.right>innerWidth+1||dialog.bottom>innerHeight+1)failures.push('dialog');
          if(el.querySelector('#booth i'))failures.push('interpreted line as markup');
          if(!el.querySelector('#booth button'))failures.push('missing button');
          return failures;
        });
        if(problems.length)report.push({width,lang,scale,name,problems});
        count++;
      };
      await paint(0);await inspect('setup');
      await tap('offer');await inspect('confirm');
      await paint(1);await tap('new');await inspect('line');
      await paint(2);await inspect('shelf');
      await tap('load');await q('[data-mark]').waitFor();await inspect('private markers');
      await tap('home');await tap('revoke');await inspect('close');
    }
  }
  await root.evaluate(()=>window.clearTestDesk());
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(report.slice(0,4),[]);
  assert.equal(count,150);
  console.log(count,'layout checks including long labels and 125% text. No private RPCs or devices.');
},{width:320,height:612});
