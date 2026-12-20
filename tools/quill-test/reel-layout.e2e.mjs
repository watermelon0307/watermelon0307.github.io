import assert from 'node:assert/strict';
import {inputs} from './reel-fixture.mjs';
import {withAngel} from '../check/angel-fixture.mjs';
const shots=process.env.QUILL_SHOTS;
const wk=process.env.CHECK_WEBKIT==='1';
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>f.locator(s);
  const ready=()=>q('#reel-controls[aria-busy=false]').waitFor();
  const btn=(op,k)=>q('[data-reel="'+op+'"]'+(k==null?'':'[data-value="'+k+'"]'));
  const press=el=>wk?el.tap():el.click();
  const go=async(op,k)=>{
    await press(btn(op,k));await ready();
    assert.equal(await q('#reel-error').isVisible(),false);
  };
  const set=async l=>{
    await q('main').evaluate((el,l)=>el.ownerDocument.defaultView.WarmthI18n.setLang(l),l);
    await q('html[lang="'+l+'"]').waitFor();
    await ready();
  };
  const problems=[];
  let count=0;
  const width=[320,390,768,1280],height=[660,844,1024,720],languages=['zh-Hant','zh-Hans','en','ja','ko'];
  const check=async(stage,w,l)=>{
    const list=await q('#quill').evaluate(async el=>{
      const win=el.ownerDocument.defaultView;
      await new Promise(ok=>win.requestAnimationFrame(()=>win.requestAnimationFrame(ok)));
      const issues=[];
      for(const n of [el,...el.querySelectorAll('#top,#main,#scroll,.row,.card,.spread,.reel-grid,.reel-stack,.reel-transport,.reel-pair,.monitor,form,button,select,label')]){
        if(n.clientWidth&&n.scrollWidth>n.clientWidth+2)issues.push([n.id||n.className||n.tagName,n.clientWidth,n.scrollWidth,n.innerText?.slice(0,24)]);
      }
      if(el.ownerDocument.documentElement.lang==='en'&&/[\u4e00-\u9fff]/.test(el.innerText))issues.push('untranslated');
      return issues;
    });
    if(list.length)problems.push([stage,w,l,list]);
    if(shots&&((stage==='editor'&&(l==='zh-Hant'&&w===390||w===1280&&l==='en'))||
        (stage==='export'&&l==='ko'&&w===320)||(list.length&&problems.length<=2))){
      await page.screenshot({path:shots+'/'+[wk?'wk':'chromium',stage,w,l].join('-')+'.png',scale:'css'});
    }
    count++;
  };
  async function sizes(stage){
    for(let i=0;i<width.length;i++){
      await page.setViewportSize({width:width[i],height:height[i]});
      for(const l of languages){await set(l);await check(stage,width[i],l);}
    }
  }
  await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  await press(q('[data-act=reel]'));
  await ready();
  await sizes('library');
  await set('zh-Hant');
  await q('[name=title]').fill('Deep sea');
  await press(q('[data-cut=create] [type=submit]'));await ready();
  await go('title');
  await q('[name=caption]').fill('Film 01 · dawn');
  await q('[name=to]').fill('9');
  await press(q('[data-cut=title] [type=submit]'));await ready();
  for(let i=0;i<6;i++)await go('copy');
  await go('choose','6');
  await sizes('editor');
  await go('tab','layers');
  page.once('dialog',async d=>d.accept());
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),press(btn('pick','layer'))]);
  await chooser.setFiles({name:'tone.wav',mimeType:'audio/wav',buffer:Buffer.from(inputs().audio,'base64')});
  await q('form[data-cut=layer]').waitFor();await ready();
  for(let i=0;i<4;i++)await go('layer-copy');
  await press(q('.sound-bank summary'));
  await sizes('layers');
  await go('layer-split');
  await sizes('split-sound');
  await go('layer-back');
  await go('tab','settings');
  await q('[name=title]').fill('XXXXXXXX'.repeat(6));
  await q('[name=canvas]').selectOption('tall');
  await press(q('[data-cut=settings] [type=submit]'));await ready();
  await sizes('settings');
  await go('tab','output');
  await sizes('export');
  await set('zh-Hant');
  await page.setViewportSize({width:320,height:660});
  await btn('choose','6').focus();
  await page.keyboard.press('Enter');
  await formClip();
  async function formClip(){
    await q('form[data-cut=clip]').waitFor();
    assert.equal(await btn('choose','6').getAttribute('aria-pressed'),'true');
  }
  await go('choose','0');
  await press(btn('play'));
  await btn('stop').waitFor();
  await q('#scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
  const onScreen=await btn('stop').evaluate(el=>{
    const rect=el.getBoundingClientRect(),d=el.ownerDocument;
    return d.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===el;
  });
  assert(onScreen,'Stop control must stay reachable while scrolling');
  await go('stop');
  assert.deepEqual(problems.slice(0,4),[]);
  console.log(count+' views fit. Verified the sticky stop control. No untranslated English controls.');
},{width:320,height:660});
