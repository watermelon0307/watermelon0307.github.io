import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
import {packet} from '../../os/air/program-file.mjs';

const service=storyServer();
await withAngel(async page=>{
  const q=s=>page.locator(s),frame=page.frameLocator('iframe[src*="Angel.html"]').last(),f=s=>frame.locator(s);
  const player=f('.af-records'),panel=f('.af-arrange'),get=k=>panel.locator('[data-'+k+']'),tap=k=>get(k).tap();
  const sheet=q('#wos-fm'),ctl=k=>sheet.locator('[data-'+k+']'),press=k=>ctl(k).tap();
  const music=()=>page.evaluate(()=>WarmthOS.music.state);
  const named=k=>f('[data-record="'+k+'"]'),record=k=>named(k).tap();
  const list=()=>page.evaluate(()=>api('core/files?q=.fm.json'));
  const read=file=>page.evaluate(f=>api('core/files/'+f.id),file);
  const album=()=>page.evaluate(()=>api('an/fm/album'));
  const order=()=>get('songs').locator('[data-edit=remove]').evaluateAll(rows=>rows.map(b=>b.dataset.key));
  const inSet=()=>f('[data-track]:visible').evaluateAll(xs=>xs.map(x=>x.dataset.track));
  const load=async()=>{
    await tap('open-files');await get('library').locator('button').first().tap();
    await get('review').waitFor();
  };
  const shot=async label=>{
    const bad=await player.evaluate(p=>[p,...p.querySelectorAll('button,select,summary,input,p,[data-songs]>div')].filter(b=>
      b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1||
      b.matches('button,select,summary')&&b.getBoundingClientRect().height<43.5)).map(b=>[b.tagName,b.textContent.slice(0,16),b.clientWidth,b.scrollWidth]));
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'album-private-'+width+'-'+label+'.png'),scale:'css'});
    assert.deepEqual(bad,[]);
  };
  const problem=hasText=>get('list-error').filter({hasText}).waitFor();
  const active=ms=>page.waitForFunction(t=>{
    const s=WarmthOS.music.state;
    return s.radio==='fair'&&s.playing&&s.at*1000>=t;
  },ms);
  const ride=async()=>{
    await f('[data-ride]').tap();
    await ctl('hide').waitFor();
    assert.equal(await ctl('total').textContent(),'1:36');
    assert.equal((await music()).duration,96);
    assert.equal((await music()).playing,false);
    return ctl('part').locator('option').allTextContents();
  };
  const seek=ms=>sheet.locator('input').evaluate((el,t)=>{el.value=String(t);el.dispatchEvent(new Event('change'));},ms);
  const stop=async()=>{await press('stop');await sheet.waitFor({state:'detached'});};
  const doc=packet({title:'Private notes',parts:[
    {score:'signal',text:'NOT FOR EXPORT'},{score:'',text:'<p>NOT FOR EXPORT</p>'},
    {score:'rain',text:'Original words'},{score:'signal',text:''}
  ]});
  try{
    const source=await page.evaluate(async text=>{
      const p=await api('an/fm/album');
      await api('an/fm/album',{...p,likes:['paper','rain'],point:{track:'paper',ms:11023}});
      return api('core/files',{id:crypto.randomUUID(),op:'create',title:'收音筆記.fm.json',kind:'text',text});
    },JSON.stringify(doc));
    const original=await album();
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await f('#annav [data-tab=live]').tap();await f('#anmain [data-sub=fm]').tap();
    await f('#anmain [data-a=fm-album]').tap();await f('[data-record=like]:enabled').waitFor();
    await record('filter');
    assert.deepEqual(await inSet(),['rain','paper']);
    assert.deepEqual(await ride(),['1　雨巷散步','2　紙飛機']);
    const s=await music();
    assert.equal(s.at,59.023);
    assert.equal(s.song.name,'紙飛機');
    await stop();
    await panel.locator('summary').tap();
    await load();await shot('preview');
    assert(!/NOT FOR EXPORT|Original words|Private notes/.test(await panel.innerText()));
    const renamed=await page.evaluate(file=>api('core/files',{id:file.id,op:'rename',title:'海岸.fm.json',rev:file.rev}),source);
    const originalFile=await read(renamed);
    await tap('accept');await problem('檔案已有變動');
    assert.deepEqual(await order(),[]);
    await tap('decline');await load();await tap('accept');
    await get('songs').locator('button[data-edit=remove]').first().waitFor();
    assert.deepEqual(await order(),['signal','rain']);
    await tap('new-file');await get('name').fill('海岸');await tap('save');await problem('同名');
    assert.deepEqual(await read(renamed),originalFile);
    // Drop the acknowledgement only after the real SQLite create. A
    // deliberate retry must use the original ID and leave a single copy.
    await panel.evaluate(()=>{
      const old=window.AN.W.api;
      window.created=[];
      window.AN.W.api=async function(path,value,...other){
        const result=await old.call(this,path,value,...other);
        if(path==='/api/core/files'&&value?.body?.op==='create'){
          window.created.push(value.body.id);
          if(window.created.length===1)throw Error('lost_ack');
        }
        return result;
      };
    });
    await get('name').fill('海風選曲');await shot('write');await tap('save');
    await problem('歌單已保留');
    assert.equal((await list()).total,2);
    await tap('save');
    await get('list-info').filter({hasText:'已另存'}).waitFor();
    const created=await panel.evaluate(()=>window.created);
    assert.equal(created.length,2);
    assert.equal(created[0],created[1]);
    const files=await list();
    assert.equal(files.total,2);
    const fresh=files.items.find(x=>x.id!==source.id);
    const body=JSON.parse((await read(fresh)).body);
    assert.deepEqual(body,packet({title:'海風選曲',parts:[{score:'signal',text:''},{score:'rain',text:''}]}));
    await tap('use');
    assert.deepEqual(await inSet(),['signal','rain']);
    assert.deepEqual(await ride(),['1　海岸訊號','2　雨巷散步']);
    assert.equal((await music()).at,0);
    assert.equal((await music()).song.name,'海岸訊號');
    await shot('carry');
    await seek(47200);await press('toggle');await active(48200);
    assert.equal((await music()).song.name,'雨巷散步');
    await seek(95150);
    await sheet.waitFor({state:'detached',timeout:9500});
    assert.equal((await music()).song,null);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    assert.deepEqual(await album(),original);
    assert.deepEqual(await read(renamed),originalFile);
    assert.deepEqual(service.requests,[]);
    await ride();
    await press('hide');
    const invalid=await page.evaluate(async()=>{
      const failures=[];
      for(const tracks of [[],['paper','paper'],['http://invalid'],['constructor'],[null]]){
        try{await WarmthOS.music.openRadio('fair',()=>({ms:0,tracks}));}catch(e){failures.push(e.message);}
      }
      return {errors:failures.length,count:document.querySelectorAll('#wos-fm').length,song:WarmthOS.music.state.song?.name};
    });
    assert.deepEqual(invalid,{errors:5,count:1,song:'海岸訊號'});
    assert.equal(await page.evaluate(()=>{
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_next'}));
      dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}));
      return !document.querySelector('#wos-fm')&&!WarmthOS.music.state.song;
    }),true);
    console.log('Two favourites at 59.023, real Files revisions, new instrumental copy, ordered carry, natural stop and account cleanup',width);
  }catch(e){
    console.log('List',await panel.innerText({timeout:750}).catch(()=>'-'),await music().catch(()=>null),await sheet.innerText({timeout:750}).catch(()=>'-'));
    throw e;
  }
},viewport,null,service);
