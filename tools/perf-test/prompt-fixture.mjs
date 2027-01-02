// A loopback SQLite profile. No provider, external requests or real billing.
// Inject test hooks in Playwright only. No access to a previously signed-in browser.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

export async function withPromptFixture(run,{speech=false,initiative=false}={}){
  const {browser,page,base,srv}=await localBrowser();
  const baseline=process.env.STATE_BASELINE==='1';
  const errors=[];
  try{
    const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
    await page.route('**/index.app.js*',route=>route.fulfill({contentType:'text/javascript',
      body:(speech?src.replace("const A = zUA(e);","window.testSpeech=e.tts; const A = zUA(e);"):src)+'\nwindow.promptTest={'+(initiative?'_wA,pc,ywRecallRows,ywLifeMemories,ywCorrectionCandidates,ywMemStale,openings:ywProjectOpenings,':'')+'Et,Ul,mY,RvA,ywAutoStk,FvA,OJ,oi,OhA,ywPMStyle,Xn,zA,lfA,SMA,ywCplUserMsgs,UhA,replyCount:()=>typeof ywOpenReplies==="undefined"?0:ywOpenReplies.size,ywQuoteFind,ywGroupTurn,ywSessionOwner,ywGroupBooks,yS};'}));
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      if(window!==top)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [key,value] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
        yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
      }))localStorage.setItem(key,value);
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    await page.evaluate(()=>{
      const e=YWVecMemApp,{db}=e;
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
      e.data.tuning.chat.voiceMessageChance=0;
      e.data.tuning.alive.typoChance=0;
      const id='reader_test',at=e.now().getTime()-120000;
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,'曉嵐',JSON.stringify({proactiveOff:true}),at,at);
      Object.assign(window.promptTest,{id,at});
    });
    await run(page,baseline);
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
    await new Promise(done=>{srv.close(done);srv.closeAllConnections?.()});
  }
}
