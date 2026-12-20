import {withAngel} from '../check/angel-fixture.mjs';
import {screen,wk} from './screen.mjs';
import assert from 'node:assert/strict';
const sizes=[[320,620],[390,844],[768,1024],[1365,768],[844,390]];
const langs=['zh-Hant','zh-Hans','ja','ko','en'];
await withAngel(async page=>{
  const {q,nav,act,create,write,search,shot,cancel,report}=screen(page);
  try{
    await nav();
    const id=await create('海風與四季 · '+'A'.repeat(72));
    await write('霜降 · 想要拍的風景','日光流進船艙裡，水面灑滿一整片金色。','日誌,創作,霜降,四季');
    await write('四季 · 寄往夏天','日光的影子，映在船帆上。','日誌,信');
    await write('非常長的標題'+'B'.repeat(58),'長文字'.repeat(45),'a'.repeat(18));
    await act('back');
    let count=0,width,height,lang;
    const errors=[];
    const check=async stage=>{
      const issues=await q('#kb').evaluate(async el=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const extra=[];
        for(const n of [el,...el.querySelectorAll('main,.wrap,.hero,.row,.desk,.bar,nav,.commands,.sheet,.inside,.stack,.desk,.scroller,.btn,.tool,.summary,.deck,.box,.paper,.cap,.hit,.fields,.preview,dialog[open],button,footer')]){
          if(!n.clientWidth)continue;
          if(n.scrollWidth>n.clientWidth+1)extra.push([n.id||n.className,n.scrollWidth,n.clientWidth,n.textContent.slice(0,18)]);
          if(n.tagName==='BUTTON'&&(n.offsetHeight<42||n.offsetWidth<41))extra.push(['small',n.dataset.act,n.offsetHeight,n.offsetWidth]);
          if(n.matches('.paper,.scroller')&&n.clientHeight<118)extra.push(['no room',n.clientHeight]);
        }
        const light=rgb=>Array.from(rgb.matchAll(/\d+/g)).slice(0,3).reduce((sum,[n],i)=>{
          const v=Number(n)/255;
          return sum+[.2126,.7152,.0722][i]*(v<.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));
        },.05);
        for(const n of el.querySelectorAll('.book,.find,.entry,.preview,dialog[open],.bar .commands .btn')){
          const cs=getComputedStyle(n);
          const x=light(cs.color),y=light(cs.backgroundColor);
          if(Math.max(x,y)/Math.min(x,y)<4.5)extra.push(['contrast',n.className,cs.color,cs.backgroundColor]);
        }
        return extra;
      });
      if(width===320&&lang==='en'||width===1365&&lang==='zh-Hant'||issues.length&&errors.length<3)
        await shot(width+'-'+lang+'-'+stage);
      if(issues.length)errors.push({width,height,lang,stage,issues});
      count++;
    };
    for([width,height] of sizes){
      await page.setViewportSize({width,height});
      await page.emulateMedia({colorScheme:width===1365?'dark':'light',reducedMotion:'reduce'});
      for(lang of langs){
        await q('#kb').evaluate((el,k)=>window.WarmthI18n.setLang(k),lang);
        await q('html[lang="'+lang+'"]').waitFor();
        await check('home');
        await act('open',id);await check('graph');
        await act('write');await check('compose');await cancel();
        await act('attach');await check('sources');await cancel();
        await act('tab','cards');await check('cards');
        await act('read');await check('read');await cancel();
        await search('日光');await check('results');
        await act('back');
      }
    }
    assert.equal(count,175);
    console.log('Layouts checked',count,wk?'WebKit':'Chromium',errors.length,'issues',JSON.stringify(errors.slice(0,6)));
    assert.equal(errors.length,0);
  }catch(e){await report(e);}
},{width:390,height:844});
