import {tour,wk} from './company-fixture.mjs';
import assert from 'node:assert/strict';
import {jobs} from '../../os/city/jobs.mjs';
const locales=['zh-Hant','zh-Hans','en','ja','ko'];
const sizes=[[320,568],[390,844],[667,375],[768,1024],[1280,720],[320,612,1.25]];
const issues=[];
let n=0;
await tour(async(a,b,room)=>{
  const inspect=async kind=>{
    const {root,p}=b;
    for(const [width,height,scale=1] of sizes){
      await p.setViewportSize({width,height});
      const fails=await root.evaluate(async(el,{scale,locales,kind})=>{
        const frame=()=>new Promise(r=>requestAnimationFrame(r)),bad=[];
        for(const lang of locales){
          window.WarmthI18n.setLang(lang);
          await frame();await frame();
          const sheet=el.querySelector('#city-sheet');
          const target=sheet?.open?sheet:el;
          const nodes=[target,...target.querySelectorAll('div,button,h2,h3,b,i,small,time,span,label,fieldset,.ct-body,.ct-actions,.ct-note,.ct-options,.ct-item,.ct-room,.ct-status,.ct-dock,.ct-top,.ct-row,.ct-keys,.ct-heading,.ct-itinerary')];
          const fonts=scale===1?[]:nodes.filter(e=>e.matches('small,legend,h2,h3,b,button,span,time,.ct-body,output')).map(e=>[e,e.style.fontSize,parseFloat(getComputedStyle(e).fontSize)]);
          for(const [e,,size] of fonts)e.style.fontSize=size*scale+'px';
          await frame();
          const box=target.getBoundingClientRect();
          if(box.left<-1||box.top<-1||box.right>innerWidth+1||box.bottom>innerHeight+1)bad.push([lang,'clipping']);
          if(kind!=='hud'&&!sheet?.open)bad.push([lang,'missing panel']);
          if(sheet?.open){
            const h=sheet.querySelector('.ct-heading'),f=sheet.querySelector('.ct-footer');
            if(getComputedStyle(f).position==='sticky'&&sheet.clientHeight-f.offsetHeight-h.offsetHeight<84)bad.push([lang,'too short']);
          }
          for(const node of nodes){
            if(!node.clientWidth||node.classList.contains('ct-pin'))continue;
            if(node.scrollWidth>node.clientWidth+2)bad.push([lang,node.id||node.className||node.nodeName,node.scrollWidth,node.clientWidth]);
          }
          if(['ko','en'].includes(lang)&&/[\u3400-\u9fff]/.test(target.innerText.replace(/黃昏小隊|輕舟|岸邊/g,'')))bad.push([lang,target.innerText.replace(/黃昏小隊|輕舟|岸邊/g,'').match(/[\u3400-\u9fff]+/)[0]]);
          for(const [e,size] of fonts)e.style.fontSize=size;
        }
        return bad.slice(0,12);
      },{scale,locales,kind});
      n+=locales.length;
      if(fails.length)issues.push({kind,width,height,scale,fails});
    }
    await b.p.setViewportSize({width:390,height:844});
    await root.evaluate(()=>window.WarmthI18n.setLang('zh-Hant'));
    console.log('layout',kind,n,issues.length);
  };
  if(await b.root.getAttribute('data-mode')==='3d')await b.tap('mode');
  await b.get('#coast[data-mode=flat]').waitFor();
  await inspect('hud');
  for(const panel of ['help','crew','wave','jobs']){
    if(panel==='help')await b.tap('help');
    else await b.dock(panel);
    await inspect(panel);
    await b.panel('close');
  }
  await b.tap('exit');await a.count(1);
  await b.get('[data-act=meet]').tap();await b.cmd('style',room).waitFor();
  await inspect('lobby');
  await b.panel('style',room);await inspect('look');
  await b.panel('review');await inspect('confirm');
  await b.panel('go');await b.count(2);
  const j=jobs[2];
  await a.dock('jobs');await a.panel('job',2);await a.panel('walk',j.source.id);await a.at(j.source.at);
  await a.dock('jobs');await a.panel('job',2);await a.panel('signal');
  await b.get('#city-status [data-city=job][data-key="2"]').waitFor();
  await b.tap('job',2);await inspect('relay');
  await b.panel('walk',j.target.id);await b.at(j.target.at);
  await b.tap('job',2);await b.panel('sort');await inspect('board');
  assert.equal(await b.get('#ct-board [data-city=symbol]').count(),4);
  assert(a.logs.some(r=>r.op==='renew'),'standing user retained via lease renewal');
  assert.equal(n,300);
  console.log(wk?'WebKit':'Chromium',n,'live panel states');
  for(const issue of issues.slice(0,12))console.log(JSON.stringify(issue));
  assert.equal(issues.length,0);
},{link:false});
