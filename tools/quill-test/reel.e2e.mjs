// Drive the actual OS window and local backend. The original, its name and
// the rendered movie must stay out of SQLite, network traffic and AI requests.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {withAngel} from '../check/angel-fixture.mjs';
import {inputs,measure} from './reel-fixture.mjs';
const wk=process.env.CHECK_WEBKIT==='1',data=inputs();
const types={audio:['wav','audio/wav'],photo:['png','image/png'],video:['webm','video/webm']};
const file=(kind,alter=false)=>{
  const buffer=Buffer.from(data[kind],'base64');
  if(alter)buffer[buffer.length-11]^=1;
  return {name:'PRIVATE_SOURCE.'+types[kind][0],mimeType:types[kind][1],buffer};
};
const dir=await mkdtemp(join(tmpdir(),'warmth-cut-'));
try{
  await withAngel(async page=>{
    page.setDefaultTimeout(30000);
    const calls=[],dialogs=[];
    page.on('request',r=>{if(/warmth_link_|\/rest\/v1|\/api\/(?:llm|ai\/)|PRIVATE_SOURCE/.test(r.url()))calls.push(r.method());});
    const f=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>f.locator(s);
    const ready=()=>q('#reel-controls[aria-busy=false]').waitFor();
    const btn=(op,v)=>q('[data-reel="'+op+'"]'+(v==null?'':'[data-value="'+v+'"]'));
    const press=async el=>{if(wk)await el.tap();else await el.click();};
    const ok=async()=>{
      await ready();
      const warning=q('#reel-error');
      if(await warning.isVisible())throw Error(await warning.textContent());
    };
    const go=async(op,v,allowed=false)=>{
      await press(btn(op,v));if(!allowed)await ok();else await ready();
    };
    const form=k=>q('form[data-cut="'+k+'"]');
    const submit=async(k,fields={})=>{
      for(const [name,value] of Object.entries(fields)){
        const el=form(k).locator('[name='+name+']');
        if(await el.evaluate(x=>x.tagName)==='SELECT')await el.selectOption(value);
        else await el.fill(value);
      }
      await press(form(k).locator('[type=submit]'));
      await ok();
    };
    const upload=async(b,payload,err)=>{
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),press(b)]);
      await chooser.setFiles(payload);
      await ready();
      if(err){
        await q('#reel-error').waitFor();
        assert.match(await q('#reel-error').textContent(),err);
      }else await ok();
    };
    const confirm=(approve=true)=>page.once('dialog',async d=>{
      dialogs.push(d.message());
      if(approve)await d.accept();else await d.dismiss();
    });
    const output=async(k,ext)=>{
      await go('export',k);
      const a=q('.reel-result [download$=".'+ext+'"]');
      const [download]=await Promise.all([page.waitForEvent('download'),press(a)]);
      assert.equal(download.suggestedFilename(),'晚班車.'+ext);
      const path=join(dir,'result.'+ext);
      await download.saveAs(path);
      return path;
    };
    const nav=async()=>{
      await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
      await press(q('[data-act=reel]'));
      await ok();await form('create').waitFor();
    };
    try{
      await nav();
      await submit('create',{title:'晚班車',palette:'sea'});
      console.log('Local project created.');
      await upload(btn('pick','video'),file('video'));
      const clip=form('clip');
      assert.equal(await clip.locator('[name=volume]').inputValue(),'0');
      await submit('clip',{from:'1.1',to:'1.9',caption:'月台 <一>'});
      await upload(btn('pick','photo'),file('photo'));
      await submit('clip',{to:'1',fit:'cover'});
      await go('title');
      await submit('title',{caption:'明日再見',to:'1'});
      await go('tab','music');
      await upload(btn('pick','music'),file('audio'));
      await submit('music',{start:'0.5',offset:'0.4',volume:'90'});
      assert.equal(await btn('choose').count(),3);
      await go('choose','0');
      await clip.locator('[name=caption]').fill('未完成');
      await go('copy',null,true);
      assert.match(await q('#reel-error').textContent(),/套用變更/);
      confirm(false);
      await go('back',null,true);
      assert.equal(await clip.locator('[name=caption]').inputValue(),'未完成');
      await go('reset');
      assert.equal(await clip.locator('[name=caption]').inputValue(),'月台 <一>');
      await go('tab','output');
      console.log('Two trimmed assets, title card, music and unsaved edit guard verified.');
      const mov=await output('movie','mov');
      const {summary,loudness}=measure(mov,[960,540]);
      assert.equal(summary.colors,'BBBBBBBBYYYYYYYYYY..........');
      assert.equal(summary.audioSeconds,2.8);
      assert(loudness(.05,.25)<.001&&loudness(.8,.5)>.025);
      const compact=await f.locator('[data-reel=export][data-value=compact]').count();
      if(!wk)assert.equal(compact,1);
      if(compact){
        const small=measure(await output('compact','webm'),[1280,720]);
        assert.equal(small.summary.colors,summary.colors);
        assert.equal(small.summary.audioSeconds,2.8);
        assert(small.loudness(.05,.25)<.001&&small.loudness(.8,.5)>.025);
      }
      const wav=await readFile(await output('wave','wav'));
      assert.equal(wav.length,44+2*24000*2.8);
      const srt=await readFile(await output('srt','srt'),'utf8');
      assert.match(srt,/00:00:00,000 --> 00:00:00,800\r\n月台 &lt;一&gt;/);
      assert.match(srt,/00:00:01,800 --> 00:00:02,800\r\n明日再見/);
      const list=await readFile(await output('list','cut.json'),'utf8');
      const {clips,music}=JSON.parse(list);
      assert.equal(music.volume,90);assert.equal(clips[0].from,11);
      assert.doesNotMatch(list,/PRIVATE|blob:|data:|u_angel/);
      confirm(false);
      await submit('files');
      const copies=()=>page.evaluate(async()=>(await api('core/files?q=.cut.json')).items);
      assert.equal((await copies()).length,0);
      confirm();
      await submit('files');
      assert.match(dialogs.at(-1),/指紋/);
      const items=await copies();
      assert.equal(items.length,1);
      const original=await page.evaluate(id=>api('core/files/'+id),items[0].id);
      assert.equal(original.body,list.trim());assert.equal(original.rev,1);
      await go('back');
      await go('browse','0');
      confirm();
      await go('restore',items[0].id);
      assert.equal(await btn('match').count(),3);
      await go('tab','output');
      assert.equal(await btn('export','movie').count(),0);
      await upload(btn('match',clips[0].media.hash),file('video',true),/指紋不符/);
      assert.equal(await btn('match').count(),3);
      await upload(btn('match',clips[0].media.hash),file('video'));
      await upload(btn('match',clips[1].media.hash),file('photo'));
      await upload(btn('match',music.media.hash),file('audio'));
      assert.equal(await btn('match').count(),0);
      assert.equal(await readFile(await output('list','cut.json'),'utf8'),list);
      console.log('Virtual file was a separate list. No export until three matching originals.');
      await go('choose','1');
      await q('[data-scrub]').evaluate(x=>{
        x.value=13;x.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await go('split');assert.equal(await btn('choose').count(),4);
      await go('move','1');await go('copy');assert.equal(await btn('choose').count(),5);
      confirm();
      await go('remove');assert.equal(await btn('choose').count(),4);
      await go('tab','settings');
      await submit('settings',{title:'副本',canvas:'tall'});
      await go('back');
      assert.equal(await btn('open').count(),2);
      confirm();
      await press(q('article').filter({hasText:'副本'}).locator('[data-reel=delete]'));
      await ok();
      assert.equal(await btn('open').count(),1);
      await press(btn('open'));await ok();
      assert.equal(await btn('choose').count(),3);
      console.log('Testing cover during playback.');
      await press(btn('play'));await btn('stop').waitFor();
      await page.evaluate(()=>WarmthOS.nav('Files.html',{}));
      await q('#reel[hidden]').waitFor({state:'attached'});
      assert.equal(await q('video[src]').count(),0);
      await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
      console.log('Playback stopped while another app is covering the editor.');
      await page.evaluate(()=>WarmthOS.back());
      await q('#reel:not([hidden])').waitFor();await ok();
      assert.equal(await btn('stop').count(),0);
      console.log('Back in the editor.');
      await go('tab','output');
      // Pause delivery of the real first JPEG. Otherwise a short movie
      // can finish before WebKit completes the tap on the stop control.
      await q('canvas').evaluate(()=>{
        const original=HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob=function(done,type,...args){
          if(type!=='image/jpeg')return original.call(this,done,type,...args);
          HTMLCanvasElement.prototype.toBlob=original;
          original.call(this,blob=>{
            window.deliverLateFrame=()=>{done(blob);return blob.size;};
          },type,...args);
        };
      });
      await press(btn('export','movie'));
      await q('canvas').evaluate(()=>new Promise((yes,no)=>{
        const start=performance.now();
        function ready(){
          if(window.deliverLateFrame)return yes();
          if(performance.now()-start>7000)return no(Error('First JPEG never arrived'));
          requestAnimationFrame(ready);
        }
        ready();
      }));
      await press(btn('stop'));await ok();
      assert(await q('canvas').evaluate(()=>window.deliverLateFrame())>100);
      await q('canvas').evaluate(()=>new Promise(yes=>requestAnimationFrame(()=>yes())));
      assert.equal(await q('.reel-result [download]').count(),0);
      console.log('Stopped at first encoded JPEG. Its late callback produced no download.');
      await go('export','list');
      const addr=await q('.reel-result a').getAttribute('href');
      await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
      await q('#reel').waitFor({state:'detached'});
      assert.doesNotMatch(await q('body').textContent(),/晚班車|明日再見|月台/);
      assert.equal(await q('main').evaluate(async(_,url)=>fetch(url).then(()=>true,()=>false),addr),false);
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.deepEqual(calls,[]);
      console.log('Split, move, copy, remove, cancel and logout verified. SQLite and network stayed private.');
    }catch(e){
      console.log((await q('#main').innerText({timeout:1500}).catch(()=>'-')).slice(-630));
      throw e;
    }
  },{width:390,height:844});
}finally{await rm(dir,{force:true,recursive:true});}
