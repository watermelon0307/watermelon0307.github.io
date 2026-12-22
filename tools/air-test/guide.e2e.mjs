// Local byte-range server, real MP3 decoder and tap gestures. The web app
// and all external origins stay disconnected during this public player test.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {trackNames,lengthMs} from '../../os/air/music.mjs';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1';
const width=Number(process.env.AIR_WIDTH||320);
const files={};
for(const p of ['angel-fm-guide.html','angel-fm-tide.html','angel-fm-tide.mp3','angel-fm-tide.png','angel-fm-tide.xml','angel-fm-tide.opml','angel-fm.mp3','angel-fm.html','angel-fm-player.html','angel-fm-example.fm.json','angel-fm-example.srt','angel-fm-story.srt','angel-fm-story.html','angel-fm-weather.srt','angel-fm-weather.html','angel-fm-platform.html','angel-fm-platform.srt'])
  files['/docs/'+p]=await readFile(new URL('../../docs/'+p,import.meta.url));
const takes=[1,2,3,4].map(n=>'angel-fm-takes/letter-'+n+'.wav');
for(const p of takes)files['/docs/'+p]=await readFile(new URL('../../docs/'+p,import.meta.url));
const audio=files['/docs/angel-fm.mp3'];
const narrated=files['/os/air/letters.mp3']=await readFile(new URL('../../os/air/letters.mp3',import.meta.url));
const dual=files['/os/air/weather.mp3']=await readFile(new URL('../../os/air/weather.mp3',import.meta.url));
const train=files['/os/air/platform.mp3']=await readFile(new URL('../../os/air/platform.mp3',import.meta.url));
const bad=[],requests=[];
let fail=false;
const server=createServer((req,res)=>{
  const data=files[req.url];
  if(!data){
    if(req.url!=='/favicon.ico')bad.push(req.url);
    return res.writeHead(404).end();
  }
  if(req.url.endsWith('.png'))return res.writeHead(200,{'Content-Type':'image/png','Content-Length':data.length}).end(data);
  if(/\.(?:opml|xml)$/.test(req.url))return res.writeHead(200,{'Content-Type':'application/xml','Content-Length':data.length}).end(data);
  if(req.url.endsWith('.wav')){
    requests.push('take');
    return res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':data.length}).end(data);
  }
  if(data===narrated||data===dual||data===train||data===files['/docs/angel-fm-tide.mp3']){
    requests.push('story');
    return res.writeHead(200,{'Content-Type':'audio/mpeg','Content-Length':data.length}).end(data);
  }
  if(data!==audio)return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(data);
  requests.push(req.headers.range||'all');
  if(fail)return res.writeHead(503).end();
  const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(!match)return res.writeHead(200,{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':data.length}).end(data);
  const begin=+match[1],end=Math.min(+match[2]||data.length-1,data.length-1);
  if(begin>end)return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
  return res.writeHead(206,{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes',
    'Content-Length':1+end-begin,'Content-Range':'bytes '+begin+'-'+end+'/'+data.length}).end(data.subarray(begin,end+1));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
try{
  const ctx=await browser.newContext({viewport:{width,height:824},locale:'zh-TW',hasTouch:true,isMobile:true,
    colorScheme:process.env.AIR_DARK==='1'?'dark':'light',acceptDownloads:true});
  await ctx.route('**/*',r=>{
    if(new URL(r.request().url()).origin===base)return r.continue();
    bad.push('external origin');return r.abort();
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>bad.push(e.message));
  page.setDefaultTimeout(12000);
  const q=s=>page.locator(s);
  const guide=base+'/docs/angel-fm-guide.html';
  await page.goto(guide);
  const subscription=q('#podcast');
  assert.equal(await q('#longplay a[href="angel-fm-tide.html"]').count(),1);
  assert.equal(await q('#longplay a[href="angel-fm-tide.mp3"][download]').count(),1);
  await subscription.locator('summary').tap();
  const finder=q('#find');
  await finder.locator('summary').tap();
  const layout=await page.evaluate(()=>{
    const a=document.querySelector('audio');
    return {autoplay:a.autoplay,paused:a.paused,playable:a.canPlayType('audio/mpeg'),preload:a.preload,
      size:document.documentElement.scrollWidth-innerWidth,
      small:[...document.links].filter(x=>x.getBoundingClientRect().height<43).length};
  });
  assert.equal(layout.preload,'none');assert.equal(layout.autoplay,false);
  assert.equal(layout.paused,true);assert.equal(layout.size,0);assert.equal(layout.small,0);
  assert.equal(requests.length,0);
  const feedURL='https://watermelon0307.github.io/docs/angel-fm-tide.xml';
  assert.equal(await q('link[rel=alternate]').getAttribute('href'),feedURL);
  const field=subscription.locator('textarea[readonly]');
  assert.equal(await field.inputValue(),feedURL);
  assert(await field.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1));
  assert.equal(await subscription.locator('a[href="angel-fm-tide.xml"]').count(),1);
  await subscription.locator('img').scrollIntoViewIfNeeded();
  await subscription.locator('img').evaluate(img=>img.decode());
  assert.equal(await subscription.locator('img').evaluate(img=>img.naturalWidth),1600);
  await page.evaluate(()=>{
    window.copies=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{
      if(window.refuseCopy)throw Error('denied');
      window.copies.push(text);
    }}});
  });
  await subscription.locator('button').tap();
  await subscription.locator('[role=status]').getByText(/已複製公開網址/).waitFor();
  assert.deepEqual(await page.evaluate(()=>copies),[feedURL]);
  await page.evaluate(()=>{window.refuseCopy=true;});
  await subscription.locator('button').tap();
  await subscription.locator('[role=status]').getByText(/長按網址/).waitFor();
  assert.deepEqual(await field.evaluate(e=>[e.selectionStart,e.selectionEnd]),[0,feedURL.length]);
  assert.deepEqual(await page.evaluate(()=>copies),[feedURL]);
  assert(await subscription.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await subscription.locator('summary').tap();
  assert.equal(await q('#voice').textContent(),'試做自己的有聲版');
  assert.match(await finder.innerText(),/郵差 海[\s\S]+複製連結[\s\S]+私人書籤/);
  const cueLinks=await finder.locator('a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
  assert.deepEqual(cueLinks,['angel-fm-story.html#cue=3','angel-fm-weather.html#cue=14','angel-fm-platform.html#cue=20']);
  await finder.locator('summary').tap();
  assert.match(await q('#platform').innerText(),/開往下一頁[\s\S]+郵差[\s\S]+三人廣播劇[\s\S]+1:36[\s\S]+42 段/);
  assert.match(await q('#weather').innerText(),/三點，山頂有海[\s\S]+郵差[\s\S]+雙人廣播劇[\s\S]+記住這裡/);
  assert.equal(await q('a[href$=".wav"][download]').count(),4);
  const portable=q('#portable');
  assert.match(await portable.innerText(),/免登入[\s\S]+製作本集離線版[\s\S]+下載單檔 HTML[\s\S]+MP3/);
  assert.match(await portable.innerText(),/製作三集離線版[\s\S]+15\.4 MB[\s\S]+跨集搜尋和連播[\s\S]+暫停[\s\S]+重新整理/);
  assert(await portable.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const section=q('#section');
  await section.locator('summary').tap();
  assert.match(await section.innerText(),/準備本段試聽[\s\S]+回到進場前[\s\S]+製作整集/);
  assert(await section.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await section.locator('summary').tap();
  const carry=q('#carry');
  await carry.locator('summary').tap();
  assert.match(await carry.innerText(),/隨行收聽[\s\S]+收合[\s\S]+靈動島[\s\S]+本段結束[\s\S]+「播到」[\s\S]+重新計時[\s\S]+重試[\s\S]+本機合成[\s\S]+換帳號/);
  assert(await carry.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await carry.locator('summary').tap();
  const exportMix=q('#mixdown');
  await exportMix.locator('summary').tap();
  assert.match(await exportMix.innerText(),/套用歌單[\s\S]+淡出淡入 4 秒[\s\S]+1:32[\s\S]+4\.4 MB[\s\S]+WAV[\s\S]+第 46 秒[\s\S]+SRT/);
  assert(await exportMix.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  assert.equal(await exportMix.locator('a').getAttribute('href'),'angel-fm.html#mix=FM1-91');
  await exportMix.locator('summary').tap();
  const mix=q('#mix');
  await mix.locator('summary').tap();
  assert.match(await mix.innerText(),/自排歌單[\s\S]+套用並播放[\s\S]+FM1-91[\s\S]+貼上歌單[\s\S]+餘溫檔案/);
  assert(await mix.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  assert.deepEqual(await mix.locator('a').evaluateAll(xs=>xs.map(a=>a.getAttribute('href'))),
    ['angel-fm.html#mix=FM1-91','angel-fm.html#mix=FM1-528']);
  await mix.locator('summary').tap();
  const practice=q('#repeat');
  await practice.locator('summary').tap();
  assert.match(await practice.innerText(),/選段重聽[\s\S]+按「播放選段」[\s\S]+不錄音[\s\S]+逐句重聽星號標記[\s\S]+自動連播/);
  assert(await practice.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  assert.equal(await practice.locator('a').getAttribute('href'),'angel-fm-platform.html#cue=37');
  await practice.locator('summary').tap();
  const relay=q('#relay');
  await relay.locator('summary').tap();
  assert.match(await relay.innerText(),/角色接力特輯[\s\S]+2 到 4[\s\S]+從常用搭檔選人[\s\S]+上一句[\s\S]+1 次[\s\S]+15 分鐘[\s\S]+修改第 1 棒字幕[\s\S]+不扣電台次數[\s\S]+確認儲存這一集[\s\S]+不朗讀/);
  assert(await relay.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await relay.locator('summary').tap();
  const partners=q('#partners');
  await partners.locator('summary').tap();
  assert.match(await partners.innerText(),/常用搭檔[\s\S]+2 到 4[\s\S]+記住這組[\s\S]+12 組[\s\S]+選用這組[\s\S]+短評額度[\s\S]+不會播放[\s\S]+移除/);
  assert(await partners.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await partners.locator('summary').tap();
  const offline=q('#offline');
  await offline.locator('summary').tap();
  assert.match(await offline.innerText(),/儲存這集[\s\S]+取消[\s\S]+離線連播[\s\S]+隨行收聽[\s\S]+每一集[\s\S]+確認移除[\s\S]+所有帳號/);
  assert(await offline.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await offline.locator('summary').tap();
  const crew=q('#crew');
  await crew.locator('summary').tap();
  assert.match(await crew.innerText(),/我願意再搭檔[\s\S]+加入固定班底[\s\S]+重新邀請[\s\S]+退出班底[\s\S]+結束共同主持/);
  assert(await crew.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await crew.locator('summary').tap();
  const shifts=q('#shifts');
  await shifts.locator('summary').tap();
  assert.match(await shifts.innerText(),/班底排班[\s\S]+詢問時間[\s\S]+三人[\s\S]+排班待回覆[\s\S]+答應排班[\s\S]+撤回排班[\s\S]+重新邀請/);
  assert(await shifts.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await shifts.locator('summary').tap();
  for(const id of ['sun','tide'])assert.equal(await q('a[href="angel-fm-dial.html#station='+id+'"]').count(),1);
  const dial=q('#dial');
  await dial.locator('summary').tap();
  assert.match(await dial.innerText(),/分享頻道[\s\S]+裝置時鐘[\s\S]+跟上現在[\s\S]+3\.8 MB/);
  assert.match(await dial.innerText(),/隨行收聽[\s\S]+音量[\s\S]+分鐘倒數[\s\S]+重聽仍計時/);
  assert(await dial.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await dial.locator('summary').tap();
  const letters=q('#letters');
  await letters.locator('summary').tap();
  assert.match(await letters.innerText(),/角色回信[\s\S]+本機電台[\s\S]+不會呼叫模型[\s\S]+回信重點[\s\S]+預覽模型輸入[\s\S]+可能計費[\s\S]+AI 署名[\s\S]+確認公開答覆[\s\S]+重試/);
  assert(await letters.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await letters.locator('summary').tap();
  const inbox=q('#questions');
  await inbox.locator('summary').tap();
  assert.match(await inbox.innerText(),/提問箱[\s\S]+我的提問[\s\S]+跳到答覆[\s\S]+回到提問箱[\s\S]+確認公開答覆[\s\S]+撤回提問[\s\S]+主持稿仍在/);
  assert(await inbox.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await inbox.locator('summary').tap();
  const agenda=q('#agenda');
  await agenda.locator('summary').tap();
  assert.match(await agenda.innerText(),/我的排班[\s\S]+已答應排班[\s\S]+同一分鐘[\s\S]+待開播[\s\S]+加入行事曆[\s\S]+副本/);
  assert(await agenda.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await agenda.locator('summary').tap();
  const cues=q('#bookmarks');
  await cues.locator('summary').tap();
  assert.match(await cues.innerText(),/私人書籤[\s\S]+記住這裡[\s\S]+12 個[\s\S]+另一台裝置[\s\S]+重新讀取[\s\S]+清空本場書籤/);
  assert(await cues.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await cues.locator('summary').tap();
  const recording=q('#review');
  await recording.locator('summary').tap();
  assert.match(await recording.innerText(),/節目回看[\s\S]+主持與配樂[\s\S]+只聽配樂[\s\S]+找段落[\s\S]+已播曲目[\s\S]+撤回/);
  assert(await recording.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await recording.locator('summary').tap();
  const shelf=q('#shelf');
  await shelf.locator('summary').tap();
  assert.match(await shelf.innerText(),/接著聽[\s\S]+書籤[\s\S]+稍後播放[\s\S]+開啟第 2 段[\s\S]+從第 2 段播放[\s\S]+重新整理[\s\S]+封鎖/);
  assert(await shelf.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await shelf.locator('summary').tap();
  const original=q('details').filter({hasText:'和兩到四位角色一起聽原創曲'});
  await original.locator('summary').tap();
  assert.match(await original.innerText(),/選原創曲一起聽[\s\S]+預設只聽音樂[\s\S]+核對一起聽[\s\S]+確認並播放[\s\S]+6 次[\s\S]+10 秒/);
  assert(await original.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await original.locator('summary').tap();
  const library=q('details').filter({hasText:'把收藏和私人歌單帶進合聽'});
  await library.locator('summary').tap();
  assert.match(await library.innerText(),/從收藏選歌[\s\S]+從私人歌單或節目選歌[\s\S]+確認接在後面[\s\S]+調整順序[\s\S]+另存私人歌單[\s\S]+備份/);
  assert(await library.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await library.locator('summary').tap();
  const special=q('details').filter({hasText:'讓角色主持一集原創配樂特輯'});
  await special.locator('summary').tap();
  assert.match(await special.innerText(),/核對特輯內容[\s\S]+確認生成 1 集[\s\S]+不會自動發到群組/);
  assert(await special.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await special.locator('summary').tap();
  const queue=q('details').filter({hasText:'讓自編節目和角色特輯接著播'});
  await queue.locator('summary').tap();
  assert.match(await queue.innerText(),/預覽原創連播[\s\S]+開始連播[\s\S]+12 集[\s\S]+停止連播/);
  assert(await queue.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await queue.locator('summary').tap();
  const group=q('details').filter({hasText:'把自編內容播給群友'});
  const wav=q('details').filter({hasText:'下載整集 WAV 和同步字幕'});
  await wav.locator('summary').tap();
  assert.match(await wav.innerText(),/匯出本集[\s\S]+準備 WAV 音檔[\s\S]+下載字幕 SRT[\s\S]+免登入[\s\S]+留白[\s\S]+加入自己的旁白[\s\S]+M4A[\s\S]+MP3[\s\S]+準備含旁白的 WAV[\s\S]+取消讀取[\s\S]+不會上傳/);
  assert(await wav.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await wav.locator('summary').tap();
  const poll=q('details').filter({hasText:'投票選下一首歌'});
  await poll.locator('summary').tap();
  assert.match(await poll.innerText(),/發起選歌[\s\S]+試聽 8 秒[\s\S]+確認投票[\s\S]+改票或撤回[\s\S]+小群組[\s\S]+收票並公布[\s\S]+加入待播[\s\S]+隊尾/);
  assert(await poll.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await poll.locator('summary').tap();
  const playlist=q('details').filter({hasText:'一次排入多首配樂，或另存私人歌單'});
  await playlist.locator('summary').tap();
  assert.match(await playlist.innerText(),/從這份節目選配樂[\s\S]+核對曲單[\s\S]+確認加入待播[\s\S]+另存私人歌單[\s\S]+從虛擬檔案匯入/);
  assert(await playlist.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await playlist.locator('summary').tap();
  const intro=q('details').filter({hasText:'讓角色介紹一首群組電台的歌'});
  await intro.locator('summary').tap();
  assert.match(await intro.innerText(),/用這首寫串場[\s\S]+預覽模型輸入[\s\S]+確認生成一次[\s\S]+可能計費[\s\S]+發布到本場節目/);
  assert(await intro.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await intro.locator('summary').tap();
  await group.locator('summary').tap();
  assert.match(await group.innerText(),/前往群組電台[\s\S]+確認播出這段[\s\S]+不會自動播出/);
  assert(await group.evaluate(el=>el.open&&el.scrollWidth<=el.clientWidth+1));
  await group.locator('summary').tap();
  assert.equal(requests.length,0);
  for(const name of ['relay','partners','shelf','carry','find','podcast','questions','repeat','mix','mixdown','letters','dial']){
    await page.goto(guide+'#'+name);
    await q('#'+name+'[open]').waitFor();
    assert(await q('#'+name+' summary').evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      return bounds.top>=-1&&bounds.bottom<innerHeight;
    }));
    await q('#'+name+' summary').tap();
  }
  await page.goto(guide);
  assert.equal(requests.length,0);
  assert.deepEqual(await q('.chapters b').allTextContents(),Object.values(trackNames));
  const rows=q('.chapters a');
  assert.equal(await rows.count(),9);
  for(let i=0;i<9;i++)assert.equal(await rows.nth(i).getAttribute('href'),'angel-fm.mp3#t='+i*lengthMs/1000);
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'guide-'+width+'.png'),fullPage:true,scale:'css'});
  assert(layout.playable,'test browser needs MP3 playback');
  const chapter=async i=>{
    const row=rows.nth(i);
    await row.tap();
    await page.waitForFunction(([i,offset])=>{
      const a=document.querySelector('audio');
      const active=document.querySelector('.chapters [aria-current=true]');
      return !a.paused&&a.currentTime>offset+.09&&a.currentTime<offset+5&&!a.seeking&&
        active===document.querySelectorAll('.chapters a')[i];
    },[i,i*lengthMs/1000]);
  };
  try{
    await chapter(4);
    await q('button.play[aria-pressed=true]').tap();
    await q('button.play[aria-pressed=false]').waitFor();
    assert.equal(await q('audio').evaluate(a=>a.paused),true);
    await q('button.play').tap();
    await q('button.play[aria-pressed=true]').waitFor();
    for(const i of [0,8,1,7,2,3,5,6])await chapter(i);
    const duration=await q('audio').evaluate(a=>{a.pause();return a.duration;});
    assert(Math.abs(duration-432)<.5);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    assert.equal(await page.evaluate(()=>sessionStorage.length),0);
    const download=page.waitForEvent('download');
    await q('a[download][href="angel-fm.mp3"]').tap();
    const file=await download;
    assert((await readFile(await file.path())).equals(audio));
    const save=page.waitForEvent('download');
    await q('a[href="angel-fm.html"][download]').tap();
    assert((await readFile(await (await save).path())).equals(files['/docs/angel-fm.html']));
    for(const p of ['angel-fm-player.html','angel-fm-example.fm.json','angel-fm-example.srt']){
      const waiting=page.waitForEvent('download');
      await q('a[download][href="'+p+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files['/docs/'+p]));
    }
    for(const path of ['/os/air/letters.mp3','/docs/angel-fm-story.srt']){
      const waiting=page.waitForEvent('download');
      await q('a[download][href$="'+path.split('/').at(-1)+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files[path]));
    }
    const count=requests.length;
    await q('a[href="angel-fm-story.html"]').tap();
    await q('.af-story [data-cue="0"]').waitFor();
    assert.equal(await q('.af-story [data-cue]').count(),12);
    assert.equal(requests.length,count);
    await page.goto(guide);
    await subscription.locator('summary').tap();
    for(const ext of ['opml','png']){
      const waiting=page.waitForEvent('download');
      await subscription.locator('a[download][href$=".'+ext+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files['/docs/angel-fm-tide.'+ext]));
    }
    const beforeCue=requests.length;
    await q('#longplay a[href="angel-fm-tide.html"]').tap();
    await q('a[data-slot="11"]').waitFor();
    assert(await q('audio').evaluate(a=>a.paused&&a.preload==='none'));
    assert.equal(requests.length,beforeCue);
    await page.goto(guide);
    await q('#find summary').tap();
    await q('#find a[href$="#cue=20"]').tap();
    await q('[data-episode=tide3] [data-cue="19"][aria-current=true]').waitFor();
    assert.equal(await q('[data-story=play]').textContent(),'從這句聽');
    assert.equal(requests.length,beforeCue);
    await page.goto(guide);
    for(const path of ['/os/air/platform.mp3','/docs/angel-fm-platform.srt']){
      const waiting=page.waitForEvent('download');
      await q('a[download][href$="'+path.split('/').at(-1)+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files[path]));
    }
    const beforeThird=requests.length;
    await q('a[href="angel-fm-platform.html"]').tap();
    await q('.af-story [data-cue="41"]').waitFor();
    assert.equal(await q('.af-story [data-role]').count(),42);
    assert.equal(requests.length,beforeThird);
    await page.goto(guide);
    for(const path of ['/os/air/weather.mp3','/docs/angel-fm-weather.srt']){
      const waiting=page.waitForEvent('download');
      await q('a[download][href$="'+path.split('/').at(-1)+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files[path]));
    }
    const beforeSecond=requests.length;
    await q('a[href="angel-fm-weather.html"]').tap();
    await q('.af-story [data-cue="29"]').waitFor();
    assert.equal(await q('.af-story [data-role]').count(),30);
    assert.equal(requests.length,beforeSecond);
    await page.goto(guide);
    // Start a new visit for the four optional audio files. Browsers may
    // limit rapid consecutive downloads in a single document.
    for(const p of takes){
      const waiting=page.waitForEvent('download');
      await q('a[download][href="'+p+'"]').tap();
      assert((await readFile(await (await waiting).path())).equals(files['/docs/'+p]));
    }
    await q('a[href="angel-fm-player.html"]:not([download])').tap();
    await q('#title').filter({hasText:'潮線郵局'}).waitFor();
    await q('#index').filter({hasText:'第 1 段'}).waitFor();
    assert.equal(await q('#chapters button').count(),4);
    await page.goto(guide);
    await q('#mixdown summary').tap();
    await q('#mixdown a').tap();
    await q('[data-review] [data-accept]').tap();
    await q('[data-use]').tap();
    await q('.af-mixdown summary').tap();
    await q('[data-mix-fade]').selectOption('4');
    assert.match(await q('[data-mix-size]').innerText(),/1:32/);
    assert.deepEqual(await q('[data-track]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.track)),['signal','rain']);
    await page.goto(guide);
    await q('a[href="angel-fm.html"]:not([download])').tap();
    await q('[data-record=toggle]').waitFor();
    assert.equal(await q('[data-track]').count(),9);
    await page.goto(guide);
    fail=true;
    await rows.nth(0).tap();
    await q('#now').filter({hasText:'下載 MP3'}).waitFor();
    fail=false;
    await chapter(3);
    assert.deepEqual(bad,[]);
    console.log('Native MP3 decoded. All nine chapters, three story downloads and four takes, no autoplay or storage, 503 and retry passed.',width,browser.version());
  }catch(e){
    console.log('Audio diagnostics',await page.evaluate(()=>{
      const a=document.querySelector('audio');
      return a?[a.error?.code,a.currentTime,a.paused,a.duration,a.networkState,a.readyState,document.getElementById('now').textContent]:[];
    }).catch(()=>[]),requests.slice(-8),bad.slice(-3));
    throw e;
  }
}finally{
  await browser.close();server.close();server.closeAllConnections();
}
