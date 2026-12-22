// Real SQLite profile, native OfflineAudioContext, full downloads and a local
// Web Audio preview decoded from the same WAV on the device. Nothing is sent to a speaker, speech or remote media service.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
const width=Number(process.env.AIR_WIDTH||390);

function checkWav(pcm,rate,channels){
  assert.equal(pcm.toString('ascii',0,4),'RIFF');
  assert.equal(pcm.toString('ascii',8,16),'WAVEfmt ');
  assert.equal(pcm.readUInt32LE(4),pcm.length-8);
  assert.equal(pcm.readUInt16LE(20),1);
  assert.equal(pcm.readUInt16LE(22),channels);
  assert.equal(pcm.readUInt32LE(24),rate);
  assert.equal(pcm.readUInt16LE(34),16);
  assert.equal(pcm.readUInt32LE(40),pcm.length-44);
  const stride=channels*2;
  assert.equal(pcm.length,44+103*rate*stride);
  const at=t=>44+Math.round(t*rate)*stride;
  assert(!pcm.subarray(44,at(3.5)).some(Boolean));
  assert(!pcm.subarray(at(99.5)).some(Boolean));
  assert(pcm.subarray(at(3.5),at(51.5)).equals(pcm.subarray(at(51.5),at(99.5))));
  let diff=false,min=Infinity,peak=0;
  for(let sec=0;sec<48;sec++){
    const base=at(3.5+sec);
    for(let ch=0;ch<channels;ch++){
      let energy=0;
      for(let i=0;i<rate;i++){
        const n=base+i*stride,v=pcm.readInt16LE(n+ch*2);
        if(ch===1&&v!==pcm.readInt16LE(n))diff=true;
        energy+=v*v;peak=Math.max(peak,Math.abs(v));
      }
      min=Math.min(min,Math.sqrt(energy/rate));
    }
  }
  assert(peak>1000&&peak<32767&&min>40,{peak,min});
  if(channels===2)assert(diff);
  console.log('Verified PCM',pcm.length,'bytes',rate,'Hz',channels,'channels, peak',peak,'minimum RMS',Math.round(min));
}

await withAngel(async page=>{
  const stationData=await station(page);
  const refs=await page.evaluate(async({path,id})=>{
    const db=YWVecMemApp.db,studio=path+'/studio';
    const make=async(title,parts)=>{
      const {rev,stationAt}=await api(studio);
      const {rev:next}=await api(studio,{v:1,stationAt,op:'save',rev,draft:{title,parts}});
      return (await api(studio,{op:'finish',v:1,stationAt,rev:next})).episode;
    };
    const speech=await make('一頁書',[{text:'只有字幕',score:''}]);
    const episode=await make('水邊 / 組曲',[{text:'清晨開場',score:''},{text:'窗下小雨',score:'rain'},
      {text:'',score:'rain'},{text:'下次見',score:''}]);
    const special=[{caption:'潮間帶的月光 <i>{x}</i>',score:'pool'},{caption:'晚安',score:''}]
      .map(row=>({...row,gen:'ai',who:'piano'}));
    db.run('INSERT INTO an_shows(id,room,host,title,segs,basis,gen,created_at) VALUES(?,?,?,?,?,?,?,?)',
      'tide',id,'piano','退潮',JSON.stringify(special),JSON.stringify({kind:'special',v:1,format:'walk',facts:['hidden-fact']}),'ai',sim.now-8);
    return {episode,speech};
  },stationData);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const q=k=>page.frameLocator('iframe[src*="Angel.html"]').last().locator(k);
  const panel=q('.fm-recording'),action=k=>panel.locator('[data-record="'+k+'"]');
  const open=async id=>{
    await q('.an-fm [data-a=fm-recording][data-sid="'+id+'"]').tap();
    await panel.waitFor();
  };
  const close=async()=>{
    await q('#ansheet .an-sh-h [data-a=close]').tap();
    await panel.waitFor({state:'detached'});
  };
  const download=async key=>{
    const p=page.waitForEvent('download',{timeout:16500});
    await action(key).tap();
    const event=await p;
    assert(!(await event.failure()));
    const name=event.suggestedFilename(),bytes=await readFile(await event.path());
    await event.delete();
    return {name,bytes};
  };
  const inspect=async stage=>{
    const bad=await panel.evaluate(root=>[root,...root.querySelectorAll('button,select,summary,ol,input')]
      .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1||
      n.getBoundingClientRect().left< -1||n.matches('button,select')&&n.offsetHeight<44))
      .map(n=>[n.className,n.dataset.record,n.clientWidth,n.scrollWidth,n.offsetHeight]));
    assert.deepEqual(bad,[],stage);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'record-'+width+'-'+stage+'.png'),scale:'css'});
  };
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('#anmain [data-a=fm-open][data-id="'+stationData.id+'"]').tap();
  await open(refs.speech);
  assert(await action('render').isHidden(),'text-only episode has no audio until an explicit take is added');
  assert.match((await download('srt')).bytes.toString('utf8'),/00:00:03,500\r\n只有字幕/);
  await close();
  await open('tide');
  assert.equal(await panel.locator('i').count(),0);
  const ai=await download('srt');
  assert.match(ai.name,/AI 字幕/);
  const text=ai.bytes.toString('utf8');
  assert.equal(text.match(/\[AI 生成\]/g).length,2);
  assert.match(text,/00:00:48,000 --> 00:00:51,500/);
  assert.match(text,/&lt;i&gt;｛x｝/);
  assert(!/hidden-fact|piano/.test(text));
  await close();
  await open(refs.episode);
  await inspect('start');
  await panel.evaluate(el=>{
    el.querySelector('[data-record="render"]').click();
    el.querySelector('[data-record="cancel"]').click();
  });
  await panel.locator('[data-status]').filter({hasText:'已取消'}).waitFor();
  assert(await panel.locator('[data-output]').isHidden());
  const caption=await download('srt');
  assert.match(caption.bytes.toString('utf8'),/00:01:39,500 --> 00:01:43,000\r\n下次見/);
  assert(!/[\\/]/.test(caption.name));
  for(const [name,rate,channels] of [['mobile',24000,1],['stereo',44100,2]]){
    await panel.locator('[data-format]').selectOption(name);
    await action('render').tap();
    await action('wav').waitFor({timeout:31000});
    const seek=panel.locator('[data-seek]');
    assert.equal(await action('preview').innerText(),'試聽音檔');
    await inspect('ready');
    const file=await download('wav');
    assert.equal(file.name,caption.name.replace(/\.srt$/,'.wav'));
    checkWav(file.bytes,rate,channels);
    const point=async ms=>seek.evaluate((el,t)=>{
      el.value=String(t);
      el.dispatchEvent(new Event('input'));
      el.dispatchEvent(new Event('change'));
    },ms);
    await panel.evaluate(()=>{
      if(window.testPCM)return;
      window.testPCM=[];
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.context instanceof AudioContext&&this.buffer){
          const b=this.buffer;
          testPCM.push({context:this.context,when:args[0],len:b.length,rate:b.sampleRate,channels:b.numberOfChannels,
            samples:[11,347,1501,9007,11892].map(i=>b.length<=i?null:Math.round(b.getChannelData(0)[i]*32768))});
        }
        return start.apply(this,args);
      };
    });
    const before=await panel.evaluate(()=>testPCM.length);
    const advanced=ms=>page.waitForFunction(t=>+document.querySelector('iframe[src*="Angel.html"]')?.contentDocument
      ?.querySelector('.fm-recording [data-seek]')?.value>t,ms,{timeout:9500});
    await point(4000);
    assert.equal(await panel.locator('[data-subtitle]').innerText(),'窗下小雨');
    await action('preview').tap();await advanced(6310);
    await action('preview').tap();
    await action('preview').filter({hasText:'繼續試聽'}).waitFor();
    const head=await panel.evaluate((el,i)=>testPCM.slice(i,i+2).map(({context,...rest})=>rest),before);
    assert.equal(head.length,2);
    assert(Math.abs(head[1].when-head[0].when-2)<0.005);
    for(const [index,{when,...block}] of head.entries()){
      assert.deepEqual(block,{len:2*rate,rate,channels,
        samples:[11,347,1501,9007,11892].map(i=>file.bytes.readInt16LE(44+((4+index*2)*rate+i)*channels*2))});
    }
    const pausePoint=Number(await seek.inputValue());
    await action('preview').tap();await advanced(pausePoint+350);
    await point(102650);
    await action('preview').filter({hasText:'再聽一次'}).waitFor();
    assert.equal(await seek.inputValue(),'103000');
    await page.waitForFunction(()=>document.querySelector('iframe[src*="Angel.html"]')?.contentWindow
      ?.testPCM.every(r=>r.context.state==='closed'&&r.len<=2*r.rate),null,{timeout:5500});
    console.log('Decoded file samples matched, seek to final 350 ms and release passed',name);
    if(name==='mobile'){
      await action('preview').tap();await advanced(100);
      await panel.evaluate(el=>el.ownerDocument.dispatchEvent(new Event('wos:covered')));
      await page.waitForFunction(()=>document.querySelector('iframe[src*="Angel.html"]')?.contentWindow
        ?.testPCM.every(r=>r.context.state==='closed'),null,{timeout:5500});
      await action('render').waitFor();
      assert(await panel.locator('[data-output]').isHidden());
    }
  }
  let extra=0;
  page.on('download',()=>{extra++;});
  await page.evaluate(sid=>YWVecMemApp.db.run('UPDATE an_shows SET deleted_at=? WHERE id=?',sim.now,sid),refs.episode);
  await action('wav').tap();
  await panel.locator('[data-issue]').filter({hasText:'變更'}).waitFor();
  assert(await panel.locator('[data-output]').isHidden());
  assert(await action('srt').isDisabled());assert.equal(extra,0);
  assert.equal(await panel.locator('textarea').count(),0);
  assert(!/清晨開場|水邊/.test(await panel.textContent()));
  await close();await open('tide');
  // This is a real change in the profile DB between the two reads.
  await panel.evaluate(el=>{
    const notice=el.querySelector('[data-status]');
    const watch=new MutationObserver(()=>{
      if(!notice.textContent.includes('準備第'))return;
      watch.disconnect();
      window.top.YWVecMemApp.db.run("UPDATE an_shows SET title='更新後的節目' WHERE id='tide'");
    });
    watch.observe(notice,{childList:true});
  });
  await action('render').tap();
  await panel.locator('[data-issue]').filter({hasText:'變更'}).waitFor();
  assert(await panel.locator('[data-output]').isHidden());
  assert.equal(await panel.locator('textarea').count(),0);assert.equal(extra,0);
  await close();await open('tide');
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  assert.equal(await action('srt').count(),0);
  assert.deepEqual(await page.evaluate(()=>[sim.calls,...outside]),[0]);
  console.log('Exports',width,'captions, AI marking, controls, cancellation, two WAVs, deletion, sign out and no external providers.');
},{width,height:844},page=>page.addInitScript(()=>{
  if(window!==top)return;
  window.outside=[];
  const request=window.fetch;
  window.fetch=function(input,...rest){
    const url=typeof input==='string'?input:input.url;
    if(/\/api\/(tts|ncm)|\/functions\/v1\/llm/.test(url))outside.push('remote');
    return request.call(this,input,...rest);
  };
}),{mobileTouch:true});
