// 真實 Worker 與離線快取。用固定的合成筆跡驅動輸入法，不用系統辨識或外部服務。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {waitForRead} from './wait-for-read.mjs';
import {localBrowser, goOffline, disconnectOrigin} from './browser-fixture.mjs';
import L from '../device-test/ime-lib.js';

const ime=await readFile(new URL('../../os/ime/ime.js',import.meta.url),'utf8');
const marker='  return IME;';
assert.equal(ime.split(marker).length,2);
const hooked=ime.replace(marker,
  '  IME.test={ensure,hwRecognize,hwKey,hwPick,hwUndo,hwClear,hwAuto,resetAll,hwBind}; return IME;');
const requests=[],errors=[];
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  // Run both an ephemeral tab and a fresh temporary browser profile.
  serviceWorkers:'allow', persistentWebKit:process.env.IME_PROFILE==='1',
  serve(req,res,path){
    requests.push(path);
    if(path==='hand-fixture.html'){
      res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(
        '<!DOCTYPE html><meta charset="utf-8"><title>Handwriting</title><script src="/os/ime/ime.js"></script>');
      return true;
    }
    if(path==='os/ime/ime.js'){
      res.writeHead(200,{'content-type':'text/javascript'}).end(hooked);return true;
    }
    return false;
  }
});
try{
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'createHandwritingRecognizer',{value:undefined});
    window.diag={opened:0,closed:0,strokes:0,results:0};
    const W=window.Worker;
    window.Worker=class extends W {
      constructor(url,opts){
        super(url,opts);diag.opened++;
        this.addEventListener('message',e=>{if(e.data.type==='result')diag.results++;});
      }
      postMessage(msg,...args){ if(msg.type==='recognize')diag.strokes++; super.postMessage(msg,...args); }
      terminate(){diag.closed++;super.terminate();}
    };
    window.initHand=()=>{
      const ime=window.WarmthIME;
      // 隔離聯想詞下載，筆跡辨識使用正式資料。
      const fetch=ime.fetchData;
      ime.fetchData=name=>name==='hw'?fetch(name):Promise.reject(new Error('offline fixture'));
      window.words=[];
      const hw={strokes:[],cands:[],last:null,pred:[]};
      const state={kbc:{ime:{on:['hand','en'],cur:'hand',pause:1500,script:'hant'}}};
      const st={hw,engines:{},load:{},ready:{},err:{},o:{kbIns:t=>words.push(t)}};
      window.comp={state,__ime:st,setState(){}};
      window.test=ime.test;
      window.hand=hw;
      window.startWork=strokes=>{
        hw.strokes=strokes.slice();
        test.hwRecognize(comp);
        return hw.pending.result;
      };
      test.ensure(comp,'hand');
    };
  });
  await page.goto(base+'/hand-fixture.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.reload();
  const d=L.data('hw');
  const strokes=[...'你好明天讀書館'].map((ch,i)=>L.hwWrite(L.hwStrokes(d,d.s.code.indexOf(ch.charCodeAt(0))),1000+i,false));
  const reference=L.mod('hw').open(d);
  const expected=strokes.map(x=>reference.recognize(x,{limit:12,script:'hant'}).map(c=>c.c));
  async function open() {
    await page.waitForFunction(()=>window.WarmthIME?.test);
    await page.evaluate(()=>initHand());
    await page.waitForFunction(()=>comp.__ime.ready.hand||!!comp.__ime.err.hand);
    assert.equal(await page.evaluate(()=>comp.__ime.err.hand),'');
  }
  async function recognize() {
    const actual=await page.evaluate(async inputs=>{
      const out=[];
      for(const input of inputs){
        const p=startWork(input);
        await p;
        out.push(hand.cands.slice());
      }
      return out;
    },strokes);
    assert.deepEqual(actual,expected);
    const diag=await page.evaluate(()=>window.diag);
    assert.deepEqual(diag,{opened:1,closed:0,strokes:expected.length,results:expected.length});
  }
  await open();
  await recognize();
  const trial=await page.evaluate(async inputs=>{
    const old=startWork(inputs[0]);
    const middle=startWork(inputs[1]);
    const latest=startWork(inputs[2]);
    const cancelled=(await Promise.all([old,middle])).every(x=>x===null);
    await latest;
    const current=hand.cands.slice();
    const erased=startWork(inputs[4]);
    test.hwClear(comp,true);
    const cleared=(await erased)===null && hand.cands.length===0;
    const long=startWork([...inputs[5], [[1,1],[7,8]]]);
    test.hwUndo(comp);
    const short=hand.pending.result;
    const reversed=(await long)===null;
    await short;
    const afterUndo=hand.cands.slice();
    const auto=startWork(inputs[0]);
    test.hwAuto(comp);test.hwAuto(comp);
    await auto;
    const immediate=startWork(inputs[1]);
    test.hwKey(comp,'SPACE');
    const stale=(await immediate)===null;
    const enter=startWork(inputs[2]);
    test.hwKey(comp,'ENTER');
    await enter;
    const back=startWork(inputs[3]);
    test.hwKey(comp,'BS');
    await back;
    const pick=startWork(inputs[4]);
    test.hwPick(comp,1);
    await pick;
    const pending=startWork(inputs[6]);
    test.hwAuto(comp);
    test.resetAll(comp);
    const reset=(await pending)===null && !hand.strokes.length && !hand.cands.length;
    await startWork(inputs[5]);
    return {cancelled,current,cleared,reversed,afterUndo,stale,words,reset,last:hand.cands};
  },strokes);
  assert.deepEqual(trial,{cancelled:true,current:expected[2],cleared:true,reversed:true,afterUndo:expected[5],
    stale:true,words:[expected[0][0],expected[1][0],expected[2][0],expected[4][1]],reset:true,last:expected[5]});
  console.log('✓ 連續改寫、復原、清除、停筆、空白、換行與選字只採用最新筆跡');
  const must=['/hand-fixture.html','/os/ime/ime.js','/os/ime/hw.js','/os/ime/hw-worker.js','/os/ime/data/hw.bin?v=1'];
  await waitForRead(page,async urls=>(await Promise.all(urls.map(u=>caches.match(u)))).every(Boolean),must,{timeout:12000});
  // Chromium uses its offline flag. On WebKit shut the HTTP origin
  // down and prove a network-only request fails under the real worker.
  await goOffline({page,context,srv});
  const start=requests.length;
  await page.reload({waitUntil:'domcontentloaded'});
  await open();
  await recognize();
  assert.deepEqual(requests.slice(start).filter(p=>p.startsWith('os/ime/')),[]);
  if (disconnectOrigin) assert.equal(srv.listening,false);
  else assert.equal(await page.evaluate(()=>navigator.onLine),false);
  console.log('✓ 完全斷網後重開，用快取重新啟動背景辨識，不經網路');
  const exit=await page.evaluate(async input=>{
    const task=startWork(input);
    test.hwAuto(comp);
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    return {cancel:await task,closed:diag.closed,words,active:!!hand.pending};
  },strokes[3]);
  assert.deepEqual(exit,{cancel:null,closed:1,words:[],active:false});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{window.Worker=class {constructor(){throw new Error('CSP');}};});
  await open();
  assert.deepEqual(await page.evaluate(async input=>{await startWork(input);return hand.cands;},strokes[6]),expected[6]);
  assert.deepEqual(errors,[]);
  console.log('✓ 切換帳號釋放 worker。離線無法建立 worker 時改用同一份本機字庫');
} finally {await browser.close();srv.close();}
