// Create a personal radio station, save and export a caption/score episode,
// measure the live Web Audio signal, then reopen the real profile from disk.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async(page,base)=>{
  let frame,id;
  const q=sel=>frame.locator(sel);
  const panel=op=>q('.fm-editor [data-edit="'+op+'"]').first();
  const tap=op=>panel(op).tap();
  const row=i=>q('.fm-editor fieldset[data-row="'+i+'"]');
  const text=i=>row(i).locator('textarea');
  const score=i=>row(i).locator('select');
  const data=()=>page.evaluate(async key=>(await fetch('/api/an/rooms/'+key+'/fm/studio')).json(),id);
  const saved=()=>q('.fm-editor [data-status]').filter({hasText:'草稿已儲存'}).waitFor();
  const inspect=async label=>{
    const oversize=await q('#anroot').evaluate(el=>[...el.querySelectorAll('.fm-editor,.fm-editor fieldset,.fm-editor button,.fm-editor select,.fm-editor textarea,.fm-editor input,.fm-editor li,.fm-score,.fm-score label,.an-fm .fm-actions button,[data-a=fm-studio]')]
      .filter(n=>n.clientWidth&&((!n.matches('input,textarea')&&n.scrollWidth>n.clientWidth+2)||
        n.getBoundingClientRect().right>innerWidth+1||n.getBoundingClientRect().left< -1||
        n.matches('button,select')&&(n.getBoundingClientRect().height<43.5||n.getBoundingClientRect().width<43.5)))
      .map(n=>[n.className,n.dataset.edit,n.scrollWidth,n.clientWidth,n.clientHeight]));
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'studio-'+width+'-'+label+'.png'),scale:'css'});
    assert.deepEqual(oversize,[],label);
  };
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    frame=page.frameLocator('iframe[src*="Angel.html"]').last();
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('#anmain [data-a=fm-new]').first().waitFor();
    await q('#anroot').evaluate(()=>{
      // Connect an analyser to the same gain node as the real device output.
      // Do not stub audio APIs or supply samples in the test.
      window.observed=[];
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(...args){
        const result=connect.apply(this,args);
        if(args[0]===this.context.destination&&this instanceof GainNode){
          const probe=this.context.createAnalyser();
          connect.call(this,probe);
          observed.push(probe);
        }
        return result;
      };
    });
  };
  const audible=()=>page.waitForFunction(()=>{
    const w=document.querySelector('iframe[src*="Angel.html"]')?.contentWindow;
    const a=w?.observed?.at(-1);
    if(!a||a.context.state!=='running')return false;
    const values=new w.Float32Array(a.fftSize);
    a.getFloatTimeDomainData(values);
    return values.some(v=>Math.abs(v)>.002);
  });
  const quiet=()=>page.waitForFunction(()=>{
    const w=document.querySelector('iframe[src*="Angel.html"]')?.contentWindow;
    return !!w?.observed?.length&&w.observed.every(a=>a.context.state==='closed');
  });
  const close=async()=>{
    await q('#ansheet .an-sh-h [data-a=close]').tap();
    await q('.fm-editor').waitFor({state:'detached'});
  };
  const enter=async()=>{
    await q('.an-fm [data-bar] [data-a=fm-studio]').tap();
    await q('.fm-editor [data-title]').waitFor();
  };
  const reach=async()=>{
    await q('.an-fm [data-bar] [data-a=fm-studio]').waitFor();
    assert.equal(await q('.an-fm :is([data-a=fm-air],[data-a=fm-picks],[data-a=fm-story],[data-voice]):visible').count(),0);
  };
  const song=()=>q('.an-fm [data-songst=playing]').waitFor();
  const action=k=>q('.an-fm [data-a="'+k+'"]').first().tap();
  const charge=()=>page.evaluate(()=>({calls:sim.calls,day:YWVecMemApp.db.getSetting('an:fm.st',null),sent:window.deskCalls}));
  const upload=file=>q('.fm-editor [data-source]').setInputFiles({
    name:'純文字.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  try{
    await open();
    await q('#anmain [data-a=fm-new]').first().tap();
    await q('[data-acc=me]').tap();
    await q('[data-manual-note]').waitFor();
    assert.equal(await q('[data-model-note]').isVisible(),false);
    await q('#an-fm-t').fill('小島夜信');
    await q('#ansheet [data-go]').tap();
    await reach();
    id=await q('.an-fm').getAttribute('data-room');
    await enter();
    await tap('review');
    await q('.fm-editor [data-issue]').filter({hasText:'節目名稱'}).waitFor();
    await q('.fm-editor [data-title]').fill('離島 · 晴');
    await text(0).fill('船進港時，傘尖還在滴水。');
    await score(0).selectOption('rain');
    await tap('add');
    await score(1).selectOption('kite');
    await tap('add');
    await text(2).fill('這是尾聲。');
    await row(1).locator('[data-edit=up]').tap();
    assert.equal(await score(0).inputValue(),'kite');
    await row(0).locator('[data-edit=down]').tap();
    await row(1).locator('[data-edit=remove]').tap();
    await row(1).locator('[data-edit=keep]').tap();
    await saved();
    const original=(await data()).draft;
    assert.deepEqual(original.parts.map(p=>p.score),['rain','kite','']);
    await inspect('edit');
    await row(0).locator('[data-edit=test]').tap();
    await audible();
    await close();await quiet();
    await enter();
    assert.equal(await text(0).inputValue(),original.parts[0].text);
    assert.equal(await text(2).inputValue(),'這是尾聲。');
    const download=page.waitForEvent('download');
    await tap('export');
    const packet=JSON.parse(await readFile(await (await download).path(),'utf-8'));
    assert.deepEqual(packet,{type:'warmth.fm.program',version:1,...original});
    const copies=()=>page.evaluate(()=>api('core/files?q=.fm.json'));
    await tap('file');
    await q('.fm-editor [data-filename]').fill('傘尖水聲');
    assert.equal((await copies()).total,0);
    await tap('write-file');
    await q('.fm-editor [data-status]').filter({hasText:'已另存'}).waitFor();
    const file=(await copies()).items[0];
    assert.equal(file.title,'傘尖水聲.fm.json');
    const readCopy=key=>page.evaluate(key=>api('core/files/'+key),key);
    const savedCopy=await readCopy(file.id);
    assert.deepEqual(JSON.parse(savedCopy.body),packet);
    await tap('file');
    await q('.fm-editor [data-filename]').fill(file.title);
    await tap('write-file');
    await q('.fm-editor [data-issue]').filter({hasText:'同名'}).waitFor();
    assert.deepEqual(await readCopy(file.id),savedCopy);
    assert.equal((await copies()).total,1);
    await tap('edit');
    await tap('files');
    await tap('read-file');
    await panel('replace').waitFor();
    const fileNow=await page.evaluate(f=>api('core/files',{id:f.id,op:'rename',title:'雨中來信.fm.json',rev:f.rev}),file);
    await tap('replace');
    await q('.fm-editor [data-issue]').filter({hasText:'變動'}).waitFor();
    assert.deepEqual((await data()).draft,original);
    await tap('edit');
    await text(2).fill('調整稿件。');await saved();
    await tap('files');await tap('read-file');await tap('replace');await saved();
    assert.equal(await text(2).inputValue(),'這是尾聲。');
    const trashed=await page.evaluate(f=>api('core/files',{id:f.id,op:'trash',rev:f.rev}),fileNow);
    await tap('files');
    await q('.fm-editor [data-body]').filter({hasText:'沒有可匯入'}).waitFor();
    assert.equal(await q('[data-edit=read-file]').count(),0);
    await tap('edit');
    await page.evaluate(f=>api('core/files',{id:f.id,op:'restore',rev:f.rev}),trashed);
    assert.equal((await copies()).total,1);
    await upload({...packet,host:'piano'});
    await q('.fm-editor [data-issue]').filter({hasText:'保留原稿'}).waitFor();
    const example=JSON.parse(await readFile(new URL('../../docs/angel-fm-example.fm.json',import.meta.url),'utf8'));
    assert(await q('[data-source]').isHidden());
    await tap('text');await tap('select');
    assert.deepEqual(JSON.parse(await q('.fm-editor [data-copy]').inputValue()),packet);
    await q('.fm-editor [data-pasted]').fill('{"x"');
    await tap('paste');
    await q('.fm-editor [data-issue]').filter({hasText:'保留原稿'}).waitFor();
    await q('.fm-editor [data-pasted]').fill(JSON.stringify(example));
    await inspect('paste');
    await tap('paste');
    await panel('replace').waitFor();
    await tap('edit');
    assert.deepEqual((await data()).draft,original);
    await upload(example);
    await panel('replace').waitFor();
    await q('.fm-editor [data-body]').filter({hasText:example.title}).waitFor();
    await tap('edit');
    assert.deepEqual((await data()).draft,original);
    const edit={...packet,title:'演奏會改編 <i>前奏</i>'};
    await upload(edit);
    await panel('replace').waitFor();
    assert.equal(await q('.fm-editor h3 i').count(),0);
    await tap('edit');
    assert.deepEqual((await data()).draft,original);
    await upload(edit);await tap('replace');await saved();
    assert.equal((await data()).draft.title,edit.title);
    await tap('review');
    await panel('finish').waitFor();
    await tap('all');await audible();await tap('all');await quiet();
    await inspect('review');
    const downloadSrt=page.waitForEvent('download');
    await tap('srt');
    const srt=await readFile(await (await downloadSrt).path(),'utf-8');
    assert(srt.includes('00:01:36,000 --> 00:01:39,500'));
    assert(srt.includes('這是尾聲。'));
    assert(!srt.includes('00:00:48,000 -->'));
    await tap('finish');
    await q('.an-fm-show').first().waitFor();
    assert.equal(await q('.an-fm-show').count(),1);
    assert.equal(await q('.an-fm-show .an-gen').first().innerText(),'我自編');
    assert.equal((await data()).draft,null);
    await action('fm-play');
    await song();await audible();
    await inspect('song');
    const seek=q('[data-score-seek]');
    await seek.evaluate(el=>{el.value='22';el.dispatchEvent(new Event('change'));});
    await song();await audible();
    await action('fm-toggle');await quiet();
    assert(+await seek.inputValue()>=22,'the inactive catalogue player must not overwrite a local score position');
    await q('[data-score-seek]').press('ArrowRight');
    assert(+await seek.inputValue()>=23);
    await action('fm-toggle');await song();await audible();
    assert(+await seek.inputValue()>=23,'resume should continue from the paused local position');
    await q('[data-score-level]').press('ArrowRight');
    assert.equal(await q('.fm-score output').textContent(),'49%');
    await q('[data-score-seek]').press('End');
    await q('[data-songst=playing]').filter({hasText:'風箏越過山'}).waitFor();
    await seek.evaluate(el=>{el.value='14';el.dispatchEvent(new Event('change'));});
    await song();await audible();
    await q('[data-player] [data-fm-op=mark]').tap();
    await q('[data-player] [data-fm-op=unmark]').waitFor();
    await q('#anroot').evaluate(()=>{document.documentElement.classList.add('wos-covered');document.dispatchEvent(new Event('wos:covered'));});
    await quiet();
    await q('#anroot').evaluate(()=>{document.documentElement.classList.remove('wos-covered');document.dispatchEvent(new Event('wos:uncovered'));});
    await q('[data-a=fm-toggle][aria-label=播放]').waitFor();
    assert(+await seek.inputValue()>=14);
    await seek.press('ArrowRight');
    await action('fm-toggle');await song();await audible();
    assert(+await seek.inputValue()>=15);
    await action('fm-next');
    await q('[data-player] .an-txt').first().filter({hasText:'尾聲'}).waitFor();
    await q('.an-fm-state').filter({hasText:'播完了'}).waitFor();
    await quiet();
    assert.deepEqual(await charge(),{calls:0,day:null,sent:[]});
    await q('.an-fm-show [data-a=fm-studio]').tap();
    await tap('replace');await saved();
    await tap('discard');await tap('edit');
    assert.equal((await data()).draft.title,edit.title);
    await tap('discard');await tap('confirm');
    await q('.fm-editor [data-status]').filter({hasText:'已清除'}).waitFor();
    assert.equal((await data()).draft,null);
    await text(0).fill('關閉前輸入，應該留下');
    await close();
    await page.waitForFunction(key=>YWVecMemApp.db.getSetting('an:fm.studio.'+key,{}).draft?.parts[0].text==='關閉前輸入，應該留下',id);
    await enter();
    // Make sure the reopened editor has the first revision before the other
    // writer commits. Check both values so an input event lost during a sheet
    // transition can never pass for a successful conflict test.
    await q('.fm-editor [data-status]').filter({hasText:'已載入草稿'}).waitFor();
    const older=await data();
    assert.equal(await text(0).inputValue(),older.draft.parts[0].text);
    // Simulate another view saving to the same SQLite profile.
    const newer=await page.evaluate(async key=>{
      const path='an/rooms/'+key+'/fm/studio',s=await api(path);
      return api(path,{op:'save',v:1,rev:s.rev,stationAt:s.stationAt,draft:{...s.draft,title:'最新的草稿'}});
    },id);
    assert.equal(newer.rev,older.rev+1);
    assert.equal((await data()).draft.title,'最新的草稿');
    await text(0).focus();
    await text(0).fill('只能保留在畫面的修改');
    assert.equal(await text(0).inputValue(),'只能保留在畫面的修改');
    await tap('save');
    await panel('reload').waitFor();
    assert.deepEqual((await data()).draft,newer.draft);
    assert.equal(await text(0).inputValue(),'只能保留在畫面的修改');
    await tap('reload');await tap('replaceRemote');
    await q('.fm-editor [data-status]').filter({hasText:'已儲存'}).waitFor();
    assert.equal(await q('.fm-editor [data-title]').inputValue(),'最新的草稿');
    await page.evaluate(()=>__yuwenLocal.flush());
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
    await open();
    await q('[data-a=fm-open][data-id="'+id+'"]').tap();
    await reach();
    assert.equal(await q('.an-fm-show').count(),1);
    await q('.fm-library [data-tab=marks]').tap();
    await q('.fm-bookmark').filter({hasText:'風箏越過山'}).waitFor();
    await enter();
    assert.equal(await q('.fm-editor [data-title]').inputValue(),'最新的草稿');
    assert.equal(await text(0).inputValue(),'關閉前輸入，應該留下');
    assert.deepEqual(await page.evaluate(()=>window.deskCalls),[]);
    console.log('Studio',width,'creation, discard, file private copies, conflicts, trash, transfer, re-edit, real playback, bookmark, full reload, no providers.');
  }catch(e){
    console.log(await q('#anroot').innerText({timeout:1500}).then(x=>x.slice(-415)).catch(()=>'-'));
    throw e;
  }
},{width,height:844},async page=>{
  await page.addInitScript(()=>{
    if(window!==top)return;
    window.deskCalls=[];
    const request=window.fetch;
    window.fetch=function(input,...rest){
      const name=typeof input==='string'?input:input.url;
      if(/\/api\/(tts|ncm|chat\/completions)|\/functions\/v1\/llm/.test(name))deskCalls.push('remote');
      return request.call(this,input,...rest);
    };
  });
},{mobileTouch:true});
