// The actual lobby is opened signed out. Inject only inert projections
// into the renderer for layout stress. coop.e2e uses real peers and turns.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page:p,base,browser,srv}=await localBrowser({width:320,height:700},[],{mobileTouch:true});
const calls=[],errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
p.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET')calls.push(new URL(r.url()).pathname);});
const tap=async(key,id='')=>{
  const b=p.locator('[data-act="'+key+'"]'+(id?'[data-id="'+id+'"]':'')).first();
  await b.tap();await p.locator('#play[aria-busy="false"]').waitFor();
};
let n=0;
async function layout(key){
  const result=await p.evaluate(()=>[...document.querySelectorAll('#play,#top,#scroll,#main,dialog[open],#body,.hero,.headrow,.stack,.trio,.roomhead,.sheethead,.box,.crop,.match,.pipe,.order,.scrub,.row,.btn,.actions,.galley,.pan,.pantry,.lunch-row,.dish,button')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2)
    .map(el=>[el.id||el.className,el.scrollWidth,el.clientWidth]));
  assert.deepEqual(result,[],key+' overflow '+JSON.stringify(result));
  assert.equal(await p.locator('a[href="/unexpected"]').count(),0);
  if(process.env.PLAY_SHOTS&&/^(390-zh-Hant|1024-zh-Hant|320-en)-/.test(key)){
    await p.screenshot({path:join(process.env.PLAY_SHOTS,(process.env.CHECK_WEBKIT?'wk-':'')+key+'.png'),scale:'css',animations:'disabled'});
  }
  n++;
}
try{
  await p.goto(base+'/os/Play.html');
  await p.locator('.trio').waitFor({timeout:6500});
  assert.equal(await p.locator('.cover').count(),4);
  await tap('choose','farm');await tap('layout','1');
  await tap('connect');
  await p.locator('#notice.error').waitFor();
  assert.match(await p.locator('#notice').textContent(),/登入|伺服器/);
  await tap('dismiss');
  for(const width of [390,320,1024,768]){
    await p.setViewportSize({width,height:width===320?660:844});
    for(const code of ['zh-Hant','zh-Hans','en','ko','ja']){
      const key=width+'-'+code;
      await p.evaluate(lang=>WarmthI18n.setLang(lang),code);
      await p.locator('html[lang="'+code+'"] .hero').waitFor();
      await layout(key+'-home');
      await tap('choose','canal');
      await layout(key+'-invite');
      await tap('dismiss');
      await tap('choose','kitchen');
      assert.equal(await p.locator('.level').count(),3);
      await layout(key+'-menu');
      await tap('dismiss');
      await p.evaluate(async()=>{
        const ui=await import('./play/views.mjs');
        const {set}=await import('./shared/markup.mjs');
        const board={
          kitchen:{orders:[[1,3],[1,4],[2,3]].map((want,i)=>({want,sides:i===1?[0,4]:[0,0]})),
            pans:[{food:0,due:0,portions:0},{food:4,due:0,portions:1}],frozen:0,batches:1},
          farm:{goal:[3,1,4],cells:[1,5,6,0,3,1],basket:[1,0,0]},
          bake:{tickets:[{stage:1,recipe:[1,2],prep:1},{stage:3,recipe:[4,2],prep:2,due:9000},{stage:0,recipe:[3,4],prep:1}]},
          canal:{pipes:[6,10,10,9,3,10,12,3,4,9,13,7,3,6,8,9],flowers:[4,10,12],wet:[0,1,2,3,4]}
        };
        const state={me:1,peer:'<a href="/unexpected">q</a>'+'w'.repeat(30),phase:'active',game:'xyz',moves:42,turn:1,layout:0,rev:3,log:[{rev:3,who:2,op:'resume'}],updated:new Date().toISOString()};
        set(document.getElementById('top'),ui.header('rooms',true));
        window.preview=k=>{
          const main=document.getElementById('main');
          const mode=k==='lobby'?'farm':k==='service'?'kitchen':k;
          const g={...state,mode,board:board[mode],turn:['kitchen','bake'].includes(mode)?0:1};
          if(k==='service')g.board.pans[0]={food:1,due:3000,portions:2};
          if(k==='lobby')set(main,ui.rooms({scope:'open',cursors:[null,'2'],next:'1',list:[g,{...g,phase:'offer'}]}));
          else set(main,ui.room(g,{seed:3,dir:-1,now:4000}));
          document.getElementById('scroll').scrollTop=0;
        };
      });
      for(const name of ['lobby','farm','bake','canal','kitchen','service']){
        await p.evaluate(k=>window.preview(k),name);
        await layout(key+'-'+name);
      }
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(calls,[]);
  console.log(n+' layout checks, five languages, no game or profile calls before login, escaped names.');
}finally{await browser.close();srv.close();}
