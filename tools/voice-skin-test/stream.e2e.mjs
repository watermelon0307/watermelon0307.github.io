// 本機端到端。用現有 MP3 的前幾秒模擬服務商，扣住後半段，等播放器真的前進才送完。
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tools/voice-skin-test/stream.e2e.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({serviceWorkers:'block'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v2','1');
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    const original = window.fetch;
    window.calls = [];
    window.retryProbe = {rate:0,fail:0,stt:0};
    window.fetch = async (url, init) => {
      if (!String(url).startsWith('https://api.elevenlabs.io/')) return original(url,init);
      if (String(url).includes('/speech-to-text')) {
        retryProbe.stt++;
        return new Promise((ok,fail) => {
          init.signal?.addEventListener('abort',()=>{ retryProbe.cancelled=true; fail(new DOMException('Aborted','AbortError')); });
        });
      }
      const req = {url, text:JSON.parse(init.body).text, aborted:false};
      if (req.text.includes('限流測試')) {
        retryProbe.rate++;
        return new Response('{}',{status:429,headers:{'retry-after':'60'}});
      }
      if (req.text.includes('中途斷網測試')) {
        retryProbe.fail++; throw new TypeError('offline');
      }
      calls.push(req);
      init.signal?.addEventListener('abort',()=>{req.aborted=true});
      return new Response(new ReadableStream({
        start(c) {
          req.controller = c;
          c.enqueue(bytes.slice(0,13));
          c.enqueue(bytes.slice(13,18000));
        },
        cancel(){req.aborted=true;}
      }),{headers:{'content-type':'audio/mpeg'}});
    };
  });
  await page.goto(base + '/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS);
  await page.addScriptTag({url:base + '/os/voice-stream.js'});
  const ready = await page.evaluate(async () => {
    window.bytes = new Uint8Array(await (await fetch('/os/ost/afternoon-tea.mp3')).arrayBuffer()).slice(0,36000);
    const r = await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({elevenlabsKey:'test-only'})});
    window.tts = (text, signal) => fetch('/api/tts',{method:'POST',signal,headers:{'content-type':'application/json'},
      body:JSON.stringify({voice:{provider:'elevenlabs',voiceId:'testVoiceId'},text,stream:true})});
    window.play = async text => {
      const ctl = new AbortController(), audio = new Audio();
      const state = window.state = {audio,ctl};
      const result = await tts(text,ctl.signal);
      if (!YWVoiceStream.streamed(result)) throw new Error('沒有串流回應 ' + result.status);
      YWVoiceStream.play(audio, result, {signal:ctl.signal,rate:1.25,
        started(){state.started=true;}, ended(){state.ended=true;},
        failed(partial){state.failed=partial;}, complete(b){state.size=b.size;},
        fallback(b){state.fallback=b.size;}});
    };
    return [r.status,YWVoiceStream.supported()];
  });
  assert.deepEqual(ready,[200,true]);
  const start = async text => {
    await page.evaluate(s=>play(s),text);
    await page.waitForFunction(()=>state.started && state.audio.currentTime>0.05,null,{timeout:8000});
    assert.equal(await page.evaluate(()=>state.size || state.ended || state.fallback || false),false);
  };
  await start('今天有陽光。');
  assert.match(await page.evaluate(()=>calls[0].url),/\/stream\?/);
  assert.equal(await page.evaluate(()=>state.audio.playbackRate),1.25);
  await page.evaluate(()=>{state.audio.pause(); calls[0].controller.enqueue(bytes.slice(18000)); calls[0].controller.close();});
  await page.waitForFunction(()=>state.size===36000);
  assert.equal(await page.evaluate(()=>state.audio.paused),true);
  await page.evaluate(()=>state.audio.play());
  await page.waitForFunction(()=>state.ended,null,{timeout:8000});
  assert.deepEqual(await page.evaluate(async ()=>{
    const r=await tts('今天有陽光。');
    return [r.headers.get('x-yw-tts-stream'),(await r.blob()).size,calls.length];
  }),[null,36000,1]);
  console.log('首段播放、暫停、倍速、續播、完整快取通過');
  await start('中途停止。');
  await page.evaluate(()=>state.ctl.abort());
  await page.waitForFunction(()=>calls[1].aborted);
  assert.equal(await page.evaluate(()=>state.audio.getAttribute('src')),null);
  await start('中途停止。');
  await page.evaluate(()=>calls[2].controller.error(new Error('斷線')));
  await page.waitForFunction(()=>state.failed===true);
  assert.equal(await page.evaluate(()=>calls.length),3);
  console.log('取消不留半段快取，斷線不重播通過');
  await page.evaluate(async ()=>{
    await play('改用完整檔案。');
    state.audio.dispatchEvent(new Event('error'));
    calls[3].controller.enqueue(bytes.slice(18000)); calls[3].controller.close();
  });
  await page.waitForFunction(()=>state.fallback===36000);
  assert.equal(await page.evaluate(()=>calls.length),4);
  assert.deepEqual(errors,[]);
  console.log('解碼失敗沿用同一次請求通過');
  await page.evaluate(async () => {
    const data = {age:26, relation:'朋友', voice:{provider:'elevenlabs', voiceId:'testVoiceId'}};
    const res = await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'晨雨',data})});
    if (!res.ok) throw Error('角色建立失敗');
    WarmthOS.nav('Main.dc.html',{});
  });
  const mf = page.frameLocator('iframe[src*="Main.dc.html"]');
  // Enter an actual conversation before waiting for its optional voice module.
  // The inbox no longer installs thread tools on its own.
  const frame = await (await page.locator('.wos-win.top.ready[data-page="Main"] iframe').elementHandle()).contentFrame();
  await frame.waitForFunction(()=>Object.values(window.WOS?.instance?.()?.__live?.charOf||{}).some(ch=>ch.name==='晨雨'));
  await frame.evaluate(()=>{
    const inst=WOS.instance();
    const who=Object.keys(inst.__live.charOf).find(k=>inst.__live.charOf[k].name==='晨雨');
    inst.openChat(who);
  });
  await frame.waitForFunction(()=>WOS.instance().__ywcv && WOS.instance().state.view==='chat');
  await frame.evaluate(()=>{
    const inst=WOS.instance(),who=inst.state.who;
    inst.push(who,[{from:'npc',voice:{tx:'窗外下雨了。',dur:3},text:''},{from:'npc',text:'帶一把傘吧。'}]);
  });
  const voice = mf.locator('.xp-voice[data-xmid]').last();
  await voice.click({timeout:8000});
  await frame.waitForFunction(()=>WOS.instance().__xpVoice.state().st==='play',null,{timeout:7000});
  await page.waitForTimeout(550); // 跨過聊天室切換檢查，仍應播放
  await voice.click();
  assert.equal(await frame.evaluate(()=>WOS.instance().__xpVoice.state().st),'pause');
  await voice.click();
  await frame.waitForFunction(()=>WOS.instance().__xpVoice.state().st==='play');
  const read = mf.locator('button[data-yvp]').last();
  await read.click({timeout:8000});
  await frame.waitForFunction(()=>document.querySelector('button.yvp-on'),null,{timeout:7000});
  assert.equal(await page.evaluate(()=>calls[4].aborted),true);
  await read.click();
  await page.waitForFunction(()=>calls[5].aborted);
  assert.equal(await page.evaluate(()=>calls.length),6);
  assert.deepEqual(errors,[]);
  console.log('私聊語音條與文字朗讀都能提前播放、互相切換及停止');
  await frame.evaluate(()=>{
    localStorage.setItem('warmth.voice.autoplay','1');
    const i=WOS.instance();
    i.push(i.state.who,[{from:'npc',srv:true,text:'第一段。'},{from:'npc',srv:true,text:'第二段。'}]);
  });
  await frame.waitForFunction(()=>document.querySelector('button.yvp-on'),null,{timeout:7000});
  assert.equal(await page.evaluate(()=>calls[6].text),'第一段。');
  await frame.evaluate(()=>{
    const box=document.createElement('textarea');
    WOS.root().appendChild(box);
    box.dispatchEvent(new Event('input',{bubbles:true}));
    box.remove();
  });
  await page.waitForFunction(()=>calls[6].aborted);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>calls.length),7);
  console.log('打字立即打斷自動朗讀並清除排隊');
  await frame.evaluate(()=>{
    localStorage.setItem('warmth.voice.autoplay','0');
    window.savedSource = window.MediaSource;
    window.MediaSource = window.ManagedMediaSource = undefined;
  });
  await read.click();
  await page.waitForFunction(()=>calls.length===8);
  assert.doesNotMatch(await page.evaluate(()=>calls[7].url),/\/stream\?/);
  await page.evaluate(()=>{calls[7].controller.enqueue(bytes.slice(18000)); calls[7].controller.close();});
  await frame.waitForFunction(()=>document.querySelector('button.yvp-on'),null,{timeout:7000});
  await read.click();
  assert.deepEqual(errors,[]);
  console.log('無 MediaSource 時仍可播放完整音檔');
  await frame.evaluate(()=>{window.MediaSource=window.savedSource;});
  await voice.click();
  await frame.waitForFunction(()=>WOS.instance().__xpVoice.state().st==='play',null,{timeout:7000});
  await frame.evaluate(()=>WOS.instance().setState({view:'list'}));
  await page.waitForFunction(()=>calls[8].aborted,null,{timeout:4000});
  assert.equal(await frame.evaluate(()=>WOS.instance().__xpVoice.state().id),null);
  assert.deepEqual(errors,[]);
  console.log('離開聊天室會中止未完的串流');
  const changes = await page.evaluate(() => {
    const m=WarmthOS.music;
    m.carry({remote:{toggle(){},stop(){}},song:{name:'測試曲',artist:'甲'},playing:true});
    const pill=document.querySelector('#wos-mpill');
    const observer=new MutationObserver(()=>{});
    observer.observe(pill,{childList:true,subtree:true,attributes:true});
    for(let i=1;i<=100;i++) m.carryUpdate({at:i,playing:true});
    const writes=observer.takeRecords().length;
    observer.disconnect();
    m.carryUpdate({song:{name:'第二首',artist:'乙'},playing:false});
    const updated=pill.textContent.includes('第二首') && !pill.classList.contains('pl');
    m.stopCarry();
    return [writes,updated,pill.hidden];
  });
  assert.deepEqual(changes,[0,true,true]);
  console.log('音樂膠囊 100 次進度更新零重寫，換歌、暫停與停止正常');
  const rate = await page.evaluate(async () => {
    const post = text => fetch('/api/tts',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({text,fast:true,voice:{provider:'elevenlabs',voiceId:'testVoiceId'}})});
    const one = await post('限流測試');
    const two = await post('中途斷網測試');
    return [one.status, one.headers.get('x-yw-retry'), one.headers.get('retry-after'), two.status, retryProbe.rate, retryProbe.fail];
  });
  assert.deepEqual(rate,[429,'handled','60',502,1,1]);
  await page.evaluate(() => {
    const data = new FormData(); data.append('file',new File([new Uint8Array(2200)],'test.wav',{type:'audio/wav'}));
    const ctl = window.asrController = new AbortController();
    window.asrResult = fetch('/api/stt',{method:'POST',body:data,signal:ctl.signal}).then(r=>r.status,e=>e.name);
  });
  await page.waitForFunction(()=>retryProbe.stt===1,null,{timeout:4000});
  await page.evaluate(()=>asrController.abort());
  await page.waitForFunction(()=>retryProbe.cancelled,null,{timeout:4000});
  assert.ok([499,'AbortError'].includes(await page.evaluate(()=>asrResult)));
  assert.equal(await page.evaluate(()=>retryProbe.stt),1);
  assert.deepEqual(errors,[]);
  console.log('限流只處理一次、斷網不重送、關閉麥克風後中止上游聽寫通過');
} finally { await browser.close(); srv.close(); }
