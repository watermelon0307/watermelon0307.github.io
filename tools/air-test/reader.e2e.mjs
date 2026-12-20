// Give the disconnected browser only the document bytes. No server or asset requests.
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1',width=+process.env.AIR_WIDTH||390;
const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
try{
  const ctx=await browser.newContext({viewport:{width,height:844},locale:'zh-TW',isMobile:true,hasTouch:true,
    colorScheme:process.env.AIR_DARK?'dark':'light',offline:!wk,acceptDownloads:true});
  const page=await ctx.newPage(),errors=[],network=[];
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,112));});
  const url='http://127.0.0.1:19021/docs/angel-fm-player.html';
  const file=await readFile(new URL('../../docs/angel-fm-player.html',import.meta.url));
  await ctx.route('**/*',route=>{
    if(route.request().url()===url&&route.request().isNavigationRequest())
      return route.fulfill({contentType:'text/html; charset=utf-8',body:file});
    network.push(route.request().url());return route.abort();
  });
  const q=id=>page.locator('#'+id);
  const tap=id=>q(id).tap();
  const at=async()=>+await q('seek').inputValue();
  const example=JSON.parse(await readFile(new URL('../../docs/angel-fm-example.fm.json',import.meta.url),'utf8'));
  await page.addInitScript(()=>{
    window.gains=[];
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(...args){
      const result=connect.apply(this,args);
      if(this instanceof GainNode&&args[0]===this.context.destination){
        const probe=this.context.createAnalyser();
        connect.call(this,probe);
        gains.push(probe);
      }
      return result;
    };
  });
  const audible=()=>page.waitForFunction(()=>{
    const a=gains.at(-1);
    if(!a||a.context.state!=='running')return false;
    const amp=new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(amp);
    return amp.some(v=>Math.abs(v)>.002);
  });
  const quiet=()=>page.waitForFunction(()=>gains.length&&gains.every(a=>a.context.state==='closed'));
  const inspect=async stage=>{
    const bad=await page.evaluate(()=>{
      const all=[...document.querySelectorAll('section,button,h1,article,.story,#text,.detail')];
      return all.filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1||
        n.tagName==='BUTTON'&&(n.getBoundingClientRect().height<44||n.clientWidth<44))).map(n=>[n.id,n.className,n.scrollWidth,n.clientWidth]);
    });
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'letter-'+width+'-'+stage+'.png'),fullPage:true,scale:'css'});
    assert.deepEqual(bad,[]);
  };
  const upload=async file=>{
    const opened=page.waitForEvent('filechooser');
    await tap('open');
    await (await opened).setFiles({name:'demo.fm.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  };
  const read=async k=>{
    const opened=page.waitForEvent('download');
    await tap(k);
    const d=await opened;
    return {name:d.suggestedFilename(),body:await readFile(await d.path(),'utf8')};
  };
  const goto=ms=>q('seek').evaluate((el,t)=>{
    el.value=t;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('change'));
  },ms);
  const part=i=>q('index').filter({hasText:'第 '+i+' 段'}).waitFor();
  const state=t=>q('notice').filter({hasText:t}).waitFor();
  await page.goto(url);
  if(wk)await ctx.setOffline(true);
  await part(1);
  await inspect('open');
  assert(await q('file').isHidden());
  assert(await q('example').isHidden());
  assert.equal(await at(),0);
  assert.equal(await page.evaluate(()=>gains.length),0);
  assert.equal(await q('times').innerText(),'00:00 / 03:12');
  await tap('play');await audible();
  await goto(47300);await part(2);await audible();
  assert.equal(await q('text').textContent(),example.parts[1].text);
  await tap('next');await part(3);await audible();
  await q('level').press('ArrowRight');
  assert.equal(await q('loud').innerText(),'49%');
  await tap('play');await quiet();
  const stopped=await at();
  assert(stopped>=96000&&stopped<99900);
  await tap('previous');await part(2);
  assert.equal(await at(),48000);
  await q('chapters').locator('button').last().tap();await part(4);
  assert.equal(await at(),144000);
  await tap('play');await audible();await goto(191200);
  await q('status').filter({hasText:'本期播畢'}).waitFor();await quiet();
  await tap('play');await part(1);await audible();
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await quiet();
  await tap('reset');
  assert.equal(await at(),0);
  const srt=await read('captions'),packet=await read('save');
  assert(srt.name.endsWith('.srt'));assert(packet.name.endsWith('.fm.json'));
  assert.deepEqual(JSON.parse(packet.body),example);
  const captions=await readFile(new URL('../../docs/angel-fm-example.srt',import.meta.url),'utf8');
  assert.equal(srt.body.trim().replaceAll('\r',''),captions.trim());
  const prepare=async()=>{
    await tap('prepare');
    await q('download').waitFor({timeout:32000});
    assert(await q('abort').isHidden());
  };
  const wav=async(name,rate,channels,ms)=>{
    const requested=page.waitForEvent('download');
    await tap('download');
    const d=await requested;
    assert.equal(d.suggestedFilename(),name+'.wav');
    const bytes=await readFile(await d.path());await d.delete();
    assert.equal(bytes.toString('ascii',0,4),'RIFF');
    assert.equal(bytes.readUInt32LE(24),rate);
    assert.equal(bytes.readUInt16LE(22),channels);
    assert.equal(bytes.length,44+ms/1000*rate*channels*2);
    assert.equal(bytes.readUInt32LE(40),bytes.length-44);
    return bytes;
  };
  await page.locator('#recording > summary').tap();
  await q('wavInfo').filter({hasText:'9.2 MB'}).waitFor();
  await q('recording').evaluate(el=>{
    el.querySelector('#prepare').click();
    el.querySelector('#abort').click();
  });
  assert(await q('prepare').isVisible());
  assert(await q('download').isHidden());
  await prepare();assert.equal(await q('notice').innerText(),'');await inspect('wav');
  const full=await wav(example.title,24000,1,192000);
  assert.match(await q('wavStatus').innerText(),/已送出 WAV 下載請求/);
  for(let i=0;i<4;i++)assert(full.subarray(44+48000*48*i,44+48000*48*(i+1)).some(Boolean));
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert(await q('download').isHidden());
  const pasted={...example,title:'離線隨身聽'};
  await page.locator('#editor summary').tap();await tap('show');
  assert.deepEqual(JSON.parse(await q('copy').inputValue()),example);
  await q('pasted').fill(JSON.stringify(pasted));await tap('read');
  await q('title').filter({hasText:pasted.title}).waitFor();
  assert(await q('copy').isHidden());
  await tap('example');
  if(wk){
    // WebKit's Playwright offline mode blocks File.arrayBuffer() itself.
    // Exercise the fallback with the block in force, then permit device
    // file reads. The context route still rejects all external requests.
    await upload(pasted);
    await page.waitForFunction(t=>document.querySelector('#title').textContent===t||
      document.querySelector('#notice').textContent.includes('請改用文字匯入'),pasted.title);
    if((await q('title').innerText())===pasted.title)await tap('example');
    else assert(await q('pasted').isVisible());
    await ctx.setOffline(false);
  }
  for(const [file,msg] of [[{...example,agent:'x'},'無法開啟'],[{...example,title:' '},'填好標題'],['9'.repeat(65536),'64 KiB']]){
    await upload(file);await state(msg);
    assert.equal(await q('title').innerText(),example.title);
  }
  const edit={...example,title:'自編節目'.repeat(12),parts:[
    {text:'前奏',score:''},{text:'',score:'kite'},
    {text:'<b>開場</b> & {\\b1}\n\n00:00 --> 99:99'+'A'.repeat(255),score:'paper'}]};
  await upload(edit);await state('已開啟節目');
  assert.equal(await q('title').innerText(),edit.title);
  assert.equal(await at(),0);
  await tap('play');await goto(3050);await part(2);await audible();
  await tap('next');await part(3);await audible();
  await tap('play');await quiet();
  assert.equal(await q('text').locator('b').count(),0);
  assert.equal(await q('text').textContent(),edit.parts[2].text);
  await inspect('edit');
  const fileSrt=(await read('captions')).body;
  assert.match(fileSrt,/00:00:51,500 --> 00:01:39,500/);
  assert.match(fileSrt,/&lt;b&gt;開場/);
  assert(!fileSrt.includes('{'));
  assert.equal(fileSrt.split(' --> ').length,3);
  await upload({...edit,title:'音樂',parts:[edit.parts[1]]});await q('title').filter({hasText:'音樂'}).waitFor();
  assert(await q('captions').isDisabled());
  await page.locator('#recording > summary').tap();
  await q('quality').selectOption('stereo');await prepare();
  await wav('音樂',44100,2,48000);
  await upload({...edit,title:'短文',parts:[edit.parts[0]]});await q('title').filter({hasText:'短文'}).waitFor();
  assert(await q('level').isDisabled());
  assert(await q('recording').isVisible());
  await page.locator('#recording > summary').tap();
  assert(await q('prepare').isHidden());
  assert(await q('voiceDesk').isVisible());
  assert(await q('download').isHidden());
  await tap('play');await goto(3020);await q('status').filter({hasText:'本期播畢'}).waitFor();
  await tap('example');await part(1);
  assert.equal(await q('title').innerText(),example.title);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('Private reader. Stereo and mobile WAV, SRT and JSON, native abort, import validation, decoded signal, mixed cues, seeking, pause and cleanup.',browser.version(),width);
}finally{await browser.close();}
