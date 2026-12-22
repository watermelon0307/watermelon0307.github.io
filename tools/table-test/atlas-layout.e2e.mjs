// Render-only stress test. Real sign-in, membership and commands are in
// campaign.e2e.mjs, using a disposable Supabase installation.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,base,browser,srv}=await localBrowser({width:320,height:710},[],{mobileTouch:true});
const errors=[],api=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET')api.push(new URL(r.url()).pathname);});
let count=0;
try{
  await page.goto(base+'/os/Table.html');
  await page.locator('[data-act=connect]').waitFor();
  await page.evaluate(async()=>{
    const {set,t,h}=await import('./table/ui.mjs');
    const {editorBody,ChartDraft}=await import('./table/atlas-editor.mjs');
    const {frozen}=await import('./table/atlas.mjs');
    const sheet=document.querySelector('#sheet');
    const length=40;
    const party=Array.from({length:8},(_,i)=>({seat:i+1,x:i+1,y:0,name:'星'.repeat(20)+i}));
    const scene={id:'s1',name:'<a href="unsafe">X</a>'+'W'.repeat(length),
      npcs:['n','m'],spots:[{label:'y'.repeat(length),at:[1000,600]},{label:'✧'.repeat(length)}]};
    const story={scenes:[scene],npcs:scene.npcs.map(id=>({id,name:'x'.repeat(30)+id}))};
    const game={game:'a',rev:29,phase:'active',host:true,cards:party};
    const d={...game,scene:'s1',story,charts:{}};
    window.testChart=(stage,large)=>{
      const draft=new ChartDraft(d);
      document.querySelector('#table').classList.toggle('map-large',large);
      if(stage!=='list'){
        draft.select(0);draft.step('mapCover','',game);
        draft.brush='a1';draft.paint(2);
        if(stage==='review')draft.step('mapReview','',game);
        if(stage==='warning'){draft.brush='x';draft.paint(1);}
      }
      const card=frozen({...game,scene:{...scene,npcs:story.npcs},board:{atlas:{tiles:'brpxw?'.repeat(16),actors:[{i:0,cell:0}]}}});
      const body=stage==='snapshot'?card:editorBody(draft,game);
      set(sheet,h`<div class="sheetTop line"><h2>${t('編輯地圖')}</h2></div><div id="sheetBody">${body}</div>`);
      if(!sheet.open)sheet.showModal();
      sheet.querySelectorAll('details').forEach(el=>el.open=true);
      const nodes=sheet.querySelectorAll('#sheetBody,.sheetTop,.row,.line,.gridmap,.cell,.field,.atlas-key,button,.postcard');
      const errors=[sheet,...nodes].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)
        .map(el=>[el.id||el.className||el.tagName,el.textContent.slice(0,8),el.scrollWidth,el.clientWidth]).slice(0,6);
      if(errors.length&&sheet.querySelector('[name="brush"]')){
        const s=sheet.querySelector('[name="brush"]'),style=getComputedStyle(s);
        errors.push(['brush',s.offsetWidth,s.clientWidth,s.scrollWidth,style.display,style.width,style.minWidth,style.maxWidth,style.appearance,style.overflowX,style.textOverflow,getComputedStyle(s.parentElement).gridTemplateColumns]);
      }
      const map=sheet.querySelector('.map-scroll');
      if(map&&!large&&map.scrollWidth>map.clientWidth+1)errors.push(['grid too wide',map.scrollWidth,map.clientWidth]);
      if(sheet.querySelector('a[href="unsafe"]'))errors.push('markup');
      if(stage==='draw'&&large&&sheet.querySelector('.cell').offsetWidth<44)errors.push('target');
      return errors;
    };
  });
  for(const lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    await page.evaluate(lang=>WarmthI18n.setLang(lang),lang);
    for(const width of [320,390,820,1280]){
      await page.setViewportSize({width,height:width<800?720:900});
      for(const stage of ['list','draw','warning','review','snapshot','zoom']){
        const issues=await page.evaluate(s=>window.testChart(s==='zoom'?'draw':s,s==='zoom'),stage);
        assert.deepEqual(issues,[],lang+' '+width+' '+stage+' '+JSON.stringify(issues));
        count++;
      }
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(api,[]);
  console.log(count,'responsive map states, 5 languages, 8 seats, long labels, touch zoom, no pre-login API use');
}finally{await browser.close();srv.close();}
