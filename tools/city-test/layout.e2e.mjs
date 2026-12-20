import {withCoast} from './fixture.mjs';
import assert from 'node:assert/strict';
const locales=['zh-Hant','zh-Hans','ja','ko','en'];
const sizes=[[320,612],[390,844],[667,375],[768,1024],[1280,720],[320,568,1.25]];
await withCoast(async({page,q,use,shot})=>{
  if(await q('#coast').getAttribute('data-mode')==='3d')await use('mode');
  const root=q('#coast');
  let count=0;
  const results=[];
  for(const [width,height,scale=1] of sizes){
    await page.setViewportSize({width,height});
    for(const lang of locales){
      const data=await root.evaluate(async(el,{lang,scale})=>{
        window.WarmthI18n.setLang(lang);
        const ready=()=>new Promise(r=>requestAnimationFrame(r));
        await ready();await ready();
        const s=el.querySelector('dialog');
        const out=[],steps=[];
        const hud='.ct-dock,.ct-side,.ct-top,.ct-status,#city-pad';
        const close=()=>{if(s.open)s.querySelector('[data-city="close"]').click();};
        const press=(key,selector='',k=null)=>{
          const b=el.querySelector(selector+'[data-city="'+key+'"]'+(k!=null?'[data-key="'+k+'"]':''));
          if(!b)throw Error(key);
          b.click();
        };
        // Enlarge the computed value, including pixel-based component labels.
        const sample=Array.from(el.querySelectorAll(hud)).filter(n=>n.id!=='city-pad');
        const check=async name=>{
          const box=s.open?s:el;
          const fields=Array.from(box.querySelectorAll('small,legend,b,h2,h3,label,span,strong,p,kbd,button,output,input'));
          const fonts=fields.map(n=>[n,n.style.fontSize,parseFloat(getComputedStyle(n).fontSize)]);
          if(scale!==1)for(const [n,,size] of fonts)n.style.fontSize=size*scale+'px';
          await ready();
          const nodes=[box,...box.querySelectorAll('button,label,fieldset,.ct-row,.ct-body,.ct-footer,.ct-actions,.ct-name,.ct-note,.ct-tally,.ct-item,.ct-grid,.ct-heading,.ct-lights,.ct-options,.ct-slider,.ct-order,.ct-dock,.ct-top,.ct-status')];
          for(const n of nodes){
            if(!n.clientWidth||n.classList.contains('ct-pin'))continue;
            if(n.scrollWidth>n.clientWidth+2)out.push([name,n.id||n.className,n.clientWidth,n.scrollWidth]);
          }
          if(s.open){
            const r=box.getBoundingClientRect();
            if(r.top<-1||r.left<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)out.push([name,'modal clipping']);
            const heading=s.querySelector('.ct-heading'),footer=s.querySelector('.ct-footer');
            if(getComputedStyle(footer).position==='sticky'&&s.clientHeight-footer.offsetHeight-heading.offsetHeight<90)out.push([name,'small work area']);
            if(!s.querySelector('#city-title').innerText.trim())out.push([name,'no title']);
            if(['ja','ko','en'].includes(lang)&&/[\u3400-\u9fff]/.test(s.innerText)&&lang!=='ja'&&!['log','stamp'].includes(name))out.push([name,'untranslated',s.innerText.match(/[\u3400-\u9fff]{1,8}/)[0]]);
          }else{
            const panels=sample.map(n=>n.getBoundingClientRect());
            panels.forEach((r,i)=>{
              if(r.top<-1||r.left<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)out.push([name,'offscreen',i]);
              for(const b of panels.slice(0,i)){
                if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>3&&Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>3)out.push([name,'overlap',i]);
              }
            });
          }
          if(scale!==1)for(const [n,old] of fonts)n.style.fontSize=old;
          steps.push(name);
        };
        await check('hud');
        for(const m of ['index','rail','face','log','jobs','help','time']){
          press(m,['help','time'].includes(m)?'.ct-top ':'.ct-dock ');
          await check(m);
          if(m==='index'){press('spot','dialog ',46);await check('lighthouse');}
          if(m==='rail'){press('line','dialog ',5);await check('route');}
          if(m==='jobs'){press('job','dialog ',0);await check('offer');}
          if(m==='face'){
            press('trait-group','dialog ',1);await check('hair');
            press('trait-group','dialog ',2);await check('coat');
          }
          close();
        }
        return {steps,out,viewport:[innerWidth,innerHeight]};
      },{lang,scale});
      count+=data.steps.length;
      if(data.out.length){
        if(results.length<2)await shot('layout'+results.length);
        results.push({width,height,lang,scale,...data});
      }
      if(width===320&&lang==='en'||height===375&&lang==='ja')await shot('hud'+height+lang);
    }
    console.log(width,height,scale,'five locales',results.length,'issues');
  }
  if(results.length)console.log(JSON.stringify(results.slice(0,8)));
  assert.deepEqual(results.slice(0,2),[]);
  assert.equal(count,390);
  console.log(count,'real translated views at phone, landscape, tablet and desktop sizes, including 125% fonts.');
});
