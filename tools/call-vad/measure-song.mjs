// Local only. Supply a previously trusted version of os/call-score.js to
// compare. Both Workers receive the same score. No audio device or API is used.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const rounds=Number(process.env.ROUNDS || 11);
assert.ok(Number.isSafeInteger(rounds)&&rounds>0&&rounds<=100);
const builds=new Map();
if(process.argv[2])builds.set('previous',await readFile(process.argv[2]));
builds.set('current',await readFile(new URL('../../os/call-score.js',import.meta.url)));

const {base,browser,page,srv}=await localBrowser(undefined,[],{
  desktopWebKit:true,firefoxLoopback:process.env.CHECK_FIREFOX==='1',
  serve(req,res,path){
    if(path==='measure'){
      res.writeHead(200,{'content-type':'text/html'}).end('<title>Local synthesis</title>');
      return true;
    }
    if(!path.endsWith('.js'))return false;
    const source=builds.get(path.slice(0,-3));
    if(!source)return false;
    res.writeHead(200,{'content-type':'text/javascript'}).end(source);
    return true;
  }
});
try{
  console.log(browser.browserType().name(),browser.version());
  await page.goto(base+'/measure');
  await page.addScriptTag({url:base+'/os/call-singing.js'});
  const rows=await page.evaluate(async ({names,rounds})=>{
    async function render(name,params={}){
      const message={seed:10017,...params,prefs:{...self.WarmthSinging.defaults,...params.prefs}};
      const start=performance.now();
      const w=new Worker(name+'.js');
      try{
        const result=await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Worker timeout')),30000);
          w.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
          w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
          w.postMessage(message);
        });
        const ms=Math.round(performance.now()-start);
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',result.wav));
        const hash=Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
        return {ms,hash,score:result.score};
      }finally{w.terminate()}
    }
    const {score}=await render(names[0]);
    const sounds=['xing','gwong1','hoi2','kyo','wa','si','ng','n','m4','shat','zan','tsiat','jyut6','yun4'];
    score.notes.forEach((note,i)=>{note.readings=[sounds[i%sounds.length],'']});
    const rows=[];
    for(let i=0;i<rounds;i++){
      const order=i%2?[...names].reverse():names;
      for(const [task,params] of Object.entries({
        solo:{},trio:{score,prefs:{harmony:53,backing:61,lowDb:3,compress:26},compare:true}
      })){
        for(const name of order){
          const {ms,hash}=await render(name,params);
          rows.push({task,name,ms,hash});
        }
      }
    }
    return rows;
  },{names:[...builds.keys()],rounds});
  for(const task of ['solo','trio']){
    const matching=rows.filter(x=>x.task===task);
    const hashes=new Set(matching.map(x=>x.hash));
    assert.equal(hashes.size,1,task+' WAV differs');
    for(const name of builds.keys()){
      const elapsed=matching.filter(x=>x.name===name).map(x=>x.ms).sort((a,b)=>a-b);
      assert.equal(elapsed.length,rounds);
      const q=p=>elapsed[Math.ceil(p*rounds)-1];
      console.log({task,name,rounds,p50:q(.5),p95:q(.95),sha256:matching[0].hash});
    }
  }
}finally{await browser.close();srv.close()}
