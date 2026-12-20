// Render-only stress test. The real two-account test is joint.e2e.mjs.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
const sizes=[[320,568],[390,844],[760,390],[768,1024],[1280,720],[320,568,1.25]];
const languages=['zh-Hant','zh-Hans','en','ja','ko'];
await withAngel(async page=>{
  const issues=[],network=[],exceptions=[];
  page.on('request',r=>{if(r.url().includes('warmth_link_'))network.push(r.method());});
  page.on('pageerror',e=>exceptions.push(e.message.slice(0,120)));
  await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  const f=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>f.locator(s);
  await q('.hero').waitFor();
  let count=0;
  for(const [width,height,scale=1] of sizes){
    await page.setViewportSize({width,height});
    await q('#quill').evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    for(const lang of languages){
      const r=await q('#quill').evaluate(async(el,{lang,scale})=>{
        const {h,set}=await import('./shared/markup.mjs');
        const v=await import('./quill/joint-views.mjs');
        const {frame,create}=await import('./quill/reel-model.mjs');
        const {t}=await import('./quill/strings.mjs');
        const dialog=el.querySelector('#sheet');
        window.WarmthI18n.setLang(lang);
        el.style.fontSize=(15*scale)+'px';
        const title='T'.repeat(48),caption='C'.repeat(70)+'<i>!</i>';
        const photo={kind:'photo',hash:'a'.repeat(64),ticks:3000,bytes:180000};
        const music={kind:'audio',hash:'b'.repeat(64),ticks:2222,bytes:900000};
        const video={kind:'video',hash:'c'.repeat(64),ticks:1800,bytes:63000000};
        const doc={...create(title),clips:[frame(video,caption),frame(photo),frame(null,caption)],
          music:{media:music,volume:100,start:0,offset:87}};
        const draft={doc,tab:'clip',index:0,base:1,past:[{}],future:[{}]};
        const shared={peer:'<i>F</i>'+'P'.repeat(40),remark:'Q'.repeat(40)};
        const entry={version:99,peer:true,own:true,until:new Date().toISOString(),plan:doc,
          proposal:{...doc,clips:doc.clips.toReversed(),palette:'sea',music:null}};
        const mixed={...doc,format:'warmth.cut/2',layers:Array.from({length:24},(_,i)=>({
          start:480*Math.floor(i/4),track:i%4,media:music,from:100,to:580,volume:60,fadeIn:41,fadeOut:100
        }))};
        const enabled={...entry,tracks:true,mineTracks:true,peerTracks:true,proposal:null};
        const half={...enabled,mineTracks:false};
        const layered={...draft,doc:mixed,sound:23,tab:'layers'};
        const live={id:'test',mine:true,start:24,last:'layer/23',byMe:false,stamps:{'layer/23':99099},
          work:{...mixed,palette:'rose'}};
        const active={...enabled,plan:mixed,coediting:true,live};
        const section=slot=>({slot,clip:2,sound:23,id:'test',base:24});
        const sync=stale=>v.sync(active,{...section('settings'),review:{doc:mixed,stale}});
        const screens={
          invite:v.lobby({...active,live:null}),
          invited:v.lobby({...active,live:{mine:false}}),
          paired:v.lobby(active),agree:v.confirm(active,'pair'),finish:v.confirm(active,'finish'),
          close:v.confirm(active,'dissolve'),cut:v.studio(active,section('clip/0')),
          volume:v.studio(active,section('music')),color:v.studio(active,section('settings')),
          sound:v.studio(active,section('layer/23')),ready:sync(false),conflict:sync(true),
          final:v.liveProof(active),
          tracks:v.lobby(half),allow:v.confirm(half,'tracks'),
          blocked:v.sources([{doc:mixed,updated:Date.now(),rev:999}],half),
          layers:v.editor(enabled,layered),layerSplit:v.editor(enabled,{...layered,tab:'layer-split'}),
          comparison:v.proof({...enabled,proposal:mixed}),
          grant:v.lobby({...entry,own:false,token:'yes'}),list:v.lobby(entry,draft),
          proposal:v.proof(entry),edit:v.editor({...entry,proposal:null},draft),
          settings:v.editor(entry,{...draft,tab:'settings'}),
          split:v.editor(entry,{...draft,tab:'split'}),
          audio:v.editor(entry,{...draft,tab:'music'}),
          sources:v.sources([{doc,updated:Date.now(),rev:999}]),plan:v.list(doc),
          consent:v.confirm(entry,'grant'),rights:v.confirm(entry,'submit',draft),leave:v.confirm(entry,'revoke')
        };
        dialog.close();dialog.showModal();
        const issues=[];
        for(const [name,view] of Object.entries(screens)){
          set(dialog,h`<div class="spread"><h2>${t('共同剪接')}</h2><button>${t('關閉')}</button></div>
            <section id="joint" class="reel-stack"><div data-head class="reel-stack">${v.head(entry,shared)}</div>
            <div data-body class="reel-stack">${view}</div></section>`);
          for(const item of dialog.querySelectorAll('details'))item.open=true;
          const b=dialog.getBoundingClientRect();
          if(b.left<-1||b.top<-1||b.right>innerWidth+1||b.bottom>innerHeight+1)issues.push([name,'dialog']);
          if(dialog.querySelector('i'))issues.push([name,'markup']);
          if(lang==='en'&&/[\u4e00-\u9fff]/.test(dialog.innerText))issues.push([name,'translation',dialog.innerText.match(/.{0,5}[\u4e00-\u9fff].{0,17}/)?.[0]]);
          const nodes=[dialog,...dialog.querySelectorAll('#joint,.reel-stack,.row,.spread,.card,.diff,.diff>div,details,form,label,button,select,summary')];
          for(const node of nodes){
            if(node.clientWidth&&node.scrollWidth>node.clientWidth+2){
              issues.push([name,node.tagName,node.id||node.className,node.clientWidth,node.scrollWidth,node.innerText.slice(0,27)]);
            }
          }
        }
        dialog.close();dialog.replaceChildren();
        return {count:Object.keys(screens).length,issues};
      },{lang,scale});
      if(r.issues.length)issues.push({width,scale,lang,sample:r.issues.slice(0,4)});
      count+=r.count;
    }
  }
  if(issues.length)console.log('Issues',issues.length,JSON.stringify(issues.slice(0,4)));
  assert.deepEqual(exceptions,[]);assert.deepEqual(network,[]);assert.equal(issues.length,0);
  assert.equal(count,31*sizes.length*languages.length);
  console.log(count,'shared editing layouts, long labels, 5 locales and up to 125% text without private requests');
},{width:320,height:568});
