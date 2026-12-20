// The individual room, album and Files use the normal local HTTP bridge.
// Cast data, file names and any text-only cues stay out of the playlist.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {join} from 'node:path';
const width=+(process.env.AIR_WIDTH||390);

await withAngel(async page=>{
  const {id,file}=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd('青露',{age:26,persona:'咖啡店裡的畫家。'});
    angelAdd('一弦',{age:23,persona:'旅行社員。'});
    await api('an/tick',{syncOnly:true,sync:true});
    const station=await api('an/rooms',{kind:'radio',host:'青露',title:'下雨的島'});
    const data={type:'warmth.fm.program',version:1,title:'底稿',parts:[
      {score:'signal',text:'不可傳出'}, {score:'',text:'字幕留在這裡'}, {score:'rain',text:'首圖'}, {score:'signal',text:''}]};
    const file=await api('core/files',{id:crypto.randomUUID(),op:'create',title:'收音筆記.fm.json',kind:'text',text:JSON.stringify(data)});
    return {id:station.id,file};
  });
  const album=()=>page.evaluate(()=>api('an/fm/album'));
  const set=likes=>page.evaluate(async keys=>{
    const p=await api('an/fm/album');
    return api('an/fm/album',{...p,likes:keys,point:{track:'paper',ms:11023}});
  },likes);
  const read=f=>page.evaluate(k=>api('core/files/'+k),f.id);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=selector=>f.locator(selector), button=op=>q('[data-ensemble="'+op+'"]');
  const tap=op=>button(op).tap();
  const song=k=>q('[data-ensemble=track][data-key="'+k+'"]');
  const verify=async step=>{
    const oversize=await q('[data-ensemble-root]').evaluate(root=>[root,...root.querySelectorAll('button,select,input,.fm-e-files')].filter(el=>el.clientWidth&&
      (el.scrollWidth>el.clientWidth+2||el.getBoundingClientRect().right>innerWidth+1||el.matches('button')&&el.clientHeight<40)).map(el=>[el.tagName,el.className,el.dataset.ensemble]));
    assert.deepEqual(oversize,[],step);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'collection-'+width+'-'+step+'.png'),scale:'css'});
  };
  const panel=q('#ansheet .fm-editor');
  const problem=text=>panel.locator('[data-issue]').filter({hasText:text}).waitFor({timeout:4200});
  const select=q('[data-choice]');
  const order=()=>select.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
  await q('#annav [data-tab=live]').tap();await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+id+'"]').tap();
  await q('.an-fm [data-a=band-open]').tap();
  await q('[data-cast=一弦]').tap();
  await q('[data-a=band-original]').tap();
  try{
    await button('files').waitFor({timeout:7500});
    await panel.evaluate(()=>{
      const request=AN.api;
      window.ensembleRequests=[];
      AN.api=(path,body,...args)=>{
        if(path.endsWith('/band/original'))ensembleRequests.push(structuredClone(body));
        return request(path,body,...args);
      };
    });
    await tap('likes');
    await problem('還沒有收藏');
    await song('pool').tap();
    await set(['garden','pool','sunrise']);
    await tap('likes');
    await button('append').waitFor();
    assert.match(await q('[data-incoming]').innerText(),/第一班晨車.*潮池倒影.*植物睡前/);
    await verify('likes');
    const latest=await set(['garden','pool','paper']);
    await tap('append');await problem('收藏已經變動');
    await tap('return');
    assert.deepEqual(await order(),['pool']);
    await tap('likes');await tap('append');
    await button('save').waitFor();
    assert.deepEqual(await order(),['pool','garden','paper']);
    await tap('files');
    await button('read').first().tap();
    await q('[data-incoming]').waitFor();
    assert.match(await panel.innerText(),/略過 1 個純文字段落和 1 首重複曲目/);
    assert.doesNotMatch(await panel.innerText(),/不可傳出|字幕留在這裡|首圖/);
    await verify('file');
    const renamed=await page.evaluate(f=>api('core/files',{id:f.id,op:'rename',title:'角色配樂.fm.json',rev:f.rev}),file);
    const body=await read(renamed);
    await tap('replace');await problem('檔案已有變動');
    await tap('return');
    assert.deepEqual(await order(),['pool','garden','paper']);
    await tap('files');await button('read').first().tap();await tap('append');
    await button('save').waitFor();
    assert.deepEqual(await order(),['pool','garden','paper','signal','rain']);
    await select.selectOption('signal');await tap('up');await tap('up');
    await select.selectOption('garden');await tap('remove');
    await select.selectOption('pool');await tap('down');
    assert.deepEqual(await order(),['signal','pool','paper','rain']);
    await verify('order');
    await tap('save');
    await verify('save');
    const name=q('[data-list-name]');
    await name.fill('角色配樂');await tap('write');await problem('同名');
    assert.deepEqual(await read(renamed),body);
    await name.fill('潮聲與紙飛機');await tap('write');
    await panel.locator('[data-status]').filter({hasText:'已另存'}).waitFor({timeout:5000});
    const result=await page.evaluate(()=>api('core/files?q=.fm.json'));
    assert.equal(result.total,2);
    const shared=result.items.find(r=>r.id!==file.id),saved=JSON.parse((await read(shared)).body);
    assert.deepEqual(saved,{type:'warmth.fm.program',version:1,title:'潮聲與紙飛機',
      parts:['signal','pool','paper','rain'].map(score=>({score,text:''}))});
    await tap('clear');await tap('files');
    await button('read').filter({hasText:'潮聲與紙飛機'}).tap();await tap('replace');
    await button('save').waitFor();
    assert.deepEqual(await order(),['signal','pool','paper','rain']);
    await tap('review');await button('start').waitFor({timeout:5200});
    const payload=await panel.evaluate(()=>ensembleRequests);
    assert.equal(payload.length,1);
    assert.deepEqual(Object.keys(payload[0]).sort(),['cast','limit','op','remember','tracks','v']);
    assert.deepEqual(payload[0].tracks,['signal','pool','paper','rain']);
    assert.equal(payload[0].limit,0);assert.equal(payload[0].remember,false);
    assert.equal((await page.evaluate(id=>api('an/rooms/'+id+'/band'),id)).session.on,false);
    assert.deepEqual(await album(),latest);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('Originals',width,'album revision, detached imports, reordering, conflict-safe private file, repeated import, no model');
  }catch(e){
    console.log('last screen',(await q('#ansheet').innerText({timeout:1000}).catch(()=>'-')).slice(-380));throw e;
  }
},{width,height:844},null,{mobileTouch:true});
