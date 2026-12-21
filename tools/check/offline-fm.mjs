// Exercise an actual ANGEL.NET offline upgrade with a pre-existing show.
// No account, providers or device permissions. Never write the fixture into a cache.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {letters} from '../../os/air/letters.mjs';

const files=['os/Angel.html','os/angel/an-core.js?v=20261221slots','os/angel/an-fm.js?v=20261221dial',
  'os/angel/an-library.js?v=20261220lineup','os/angel/studio.mjs','os/angel/special.mjs', 'os/angel/ensemble.mjs','os/angel/partners.mjs', 'os/angel/relay.mjs', 'os/angel/relay-engine.mjs', 'os/angel/playlist.mjs','os/angel/lineup.mjs', 'os/angel/shelf.mjs', 'os/angel/recording.mjs', 'os/air/voiceover.mjs', 'os/air/compressed.mjs', 'os/air/wav.mjs','os/air/program-file.mjs','os/shared/uuid.mjs','os/angel/angel.css?v=20261221return',
  'os/angel/an-club.js?v=20261221return','os/air/dial.css','os/air/dial.mjs','os/air/dial-plan.mjs','os/air/dial-engine.mjs','os/air/dial-point.mjs','os/air/dial-carry.mjs','os/air/album.mjs','os/air/album-list.mjs','os/air/mixdown.mjs','os/air/album.css','os/air/carry.mjs','os/air/story.css','os/air/letters.mjs','os/air/cue-index.mjs','os/air/repeat.mjs', 'os/air/story.mjs','os/air/offline-story.mjs','os/air/original.mjs',
  'os/air/music.mjs','yw-angel-room.js'];

async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Angel"] iframe');
  await f.locator('#annav [data-tab=live]').click({timeout:21000});
  await f.locator('#anmain [data-sub=fm]').click();
  await f.locator('#anmain [data-a=fm-new]').first().waitFor();
  return f;
}
export async function prepare(page,old){
  const f=await visit(page);
  // Reproduce an already verified, opted-in PUBLIC recording surviving an
  // update. Only the audio is seeded. The download action is exercised in
  // tools/air-test/offline-story.e2e.mjs and platform-account.e2e.mjs
  // against the three original MP3 files.
  const recording=await readFile('os/air/'+letters.src);
  assert.equal(createHash('sha256').update(recording).digest('hex'),letters.sha);
  await page.evaluate(({bytes,src})=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('warmth-fm-public-1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('episodes');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('episodes','readwrite');
      tx.objectStore('episodes').put(Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)),src);
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onabort=()=>reject(tx.error);
    };
  }),{bytes:recording.toString('base64'),src:letters.src});
  await f.locator('body').evaluate(async()=>{
    // Legacy played_at is present before there is a private library.
    const db=parent.YWVecMemApp.db;
    const stamp=Date.now()-45000;
    db.tx(()=>{
      db.run("INSERT INTO an_rooms (id,kind,host,title,created_at) VALUES (?,?,?,?,?)",
        'offline_fm','radio','offline_char','保留下來的電台',stamp);
      db.run("INSERT INTO an_rooms (id,kind,host,title,created_at) VALUES (?,?,?,?,?)",
        'offline_own','radio','me','離線自編工作室',stamp);
      db.run("INSERT INTO an_shows (id,room,host,title,segs,basis,created_at,played_at) VALUES(?,?,?,?,?,?,?,?)",
        'offline_fm_1','offline_fm','offline_char','備份前的一集',
        JSON.stringify([{text:'日出前的海灘',who:'offline_char',basis:{},gen:'ai'}]),'{}',stamp,stamp+3000);
    });
    await parent.__yuwenLocal.flush();
  });
  await page.waitForFunction(async old=>!!await caches.match('/os/Angel.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Angel.html',{cacheName:'yw-shell-'+old}),old);
}
async function oldEpisode(page){
  const f=await visit(page);
  await f.locator('[data-a=fm-open][data-id=offline_fm]').waitFor();
  const show=await f.locator('body').evaluate(()=>AN.api('/api/an/rooms/offline_fm/fm'));
  assert.equal(show.shows[0].title,'備份前的一集');
  assert.equal(show.shows[0].segs[0].text,'日出前的海灘');
  const delta=await page.evaluate(()=>{
    const r=YWVecMemApp.db.get('SELECT created_at,played_at FROM an_shows WHERE id=?','offline_fm_1');
    return r.played_at-r.created_at;
  });
  assert.equal(delta,3000);
  return f;
}
export async function rollback(page){
  await oldEpisode(page);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('an:fm.album',null)),null);
}
// Save with the new API after a real upgrade. A second offline boot must
// re-open that profile and re-evaluate the group without a model or network.
async function offlinePartners(frame,key){
  const info=await frame.locator('body').evaluate(async (body,key)=>{
    const app=parent.YWVecMemApp,db=app.db;
    const cast=['fm_morning','fm_evening'],path='/api/an/rooms/offline_fm/band';
    const time=new Date();time.setHours(14,0,0,0);
    const before=app.now;
    try{
      app.now=()=>new Date(+time);
      if(!key){
        db.tx(()=>{
          db.setSetting('an:cfg',{freq:'off',ai:false});
          for(const id of cast){
            db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
              id,id,JSON.stringify({age:23,growth:{enabled:false},likes:['音樂']}),+time,+time);
          }
        });
        await AN.api('/api/an/tick',{sync:true,syncOnly:true});
        // Exercise a real cold import of the relay engine without enabling
        // the model. Downloading a module is not enough to prove it works.
        const radio=await AN.api('/api/an/rooms',{kind:'radio',title:'午後收音機',host:cast[0]});
        const ready=await AN.api('/api/an/rooms/'+radio.id+'/fm/relay');
        if(!ready?.why||ready?.host!==cast[0]||ready?.day?.used!==0||!ready?.members?.some(m=>m.id===cast[1]))
          throw Error('Unexpected offline relay permission or roster');
      }
      const status=await AN.api(path);
      const base={v:1,op:'save',rev:0,cast};
      const list=await AN.api(path+'/partners',key?{v:1,op:'use',rev:1,key}:base);
      return {on:status.session.on,rev:list.rev,rows:list.rows,cast:list.cast||null};
    }finally{app.now=before;}
  },key||null);
  const entry=key||info.rows[0].key;
  assert.match(entry,/^bp_[A-Za-z0-9_-]{8,85}$/);
  const names=['fm_morning','fm_evening'];
  assert.deepEqual(info,{on:false,rev:1,rows:[{key:entry,ok:true,names}],cast:key?names:null});
  return entry;
}

export async function verify(page,build,boot){
  const sums=await page.evaluate(async({files,build})=>{
    const cache=await caches.open('yw-shell-'+build), hashes={};
    for(const k of await caches.keys()){
      const c=await caches.open(k);
      for(const r of await c.keys()){
        if(/\/api\/an\/|offline_fm|\/rest\/|\/functions\//.test(r.url))throw Error('Private data in cache');
      }
    }
    for(const path of files){
      const r=await cache.match('/'+path);
      if(!r)throw Error('Missing ANGEL FM asset '+path);
      const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      hashes[path]=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
    }
    return hashes;
  },{files,build});
  for(const [path,sum] of Object.entries(sums)){
    const src=await readFile(new URL('../../'+path.split('?')[0],import.meta.url));
    assert.equal(createHash('sha256').update(src).digest('hex'),sum,path);
  }
  const f=await oldEpisode(page);
  const feed=f.locator('#anmain [data-podcast]');
  await feed.locator('summary').click();
  assert.equal(await feed.locator('textarea[readonly]').inputValue(),
    'https://watermelon0307.github.io/docs/angel-fm-tide.xml');
  await feed.locator('summary').click();
  const valid=await f.locator('body').evaluate(async()=>{
    const path='/api/an/rooms/offline_fm/fm/';
    const ep=await AN.api(path+'episode/offline_fm_1');
    const s=await AN.api(path+'library');
    if(!s.marks.length)await AN.api(path+'library',{op:'mark',id:ep.id,at:ep.at,i:0,rev:s.rev});
    return ep.id;
  });
  assert.equal(valid,'offline_fm_1');
  const shelf=f.locator('#anmain [data-fm-shelf]');
  await f.locator('#anmain [data-a=fm-shelf]').click();
  await shelf.locator('[data-tab=marks]').click();
  await shelf.locator('article').filter({hasText:'日出前的海灘'}).waitFor();
  await shelf.locator('[data-tab=search]').click();
  await shelf.locator('input').fill('日出前');
  await shelf.locator('form button').click();
  await shelf.locator('[data-fm-result]').filter({hasText:'已顯示 1 筆'}).waitFor();
  await shelf.locator('article button').click();
  const cue=f.locator('[data-player] [data-a=fm-shelf-play]');
  await cue.waitFor();
  assert.equal(await cue.textContent(),'從第 1 段播放');
  assert.equal(await page.evaluate(()=>{
    const data=YWVecMemApp.db.get("SELECT played_at-created_at AS delta FROM an_shows WHERE id='offline_fm_1'");
    return data.delta;
  }),3000);
  await f.locator('.an-sh-h [data-a=close]').filter({visible:true}).last().click();
  await cue.waitFor({state:'detached'});
  await f.locator('#anmain [data-a=fm-shelf]').click();
  await f.locator('#anmain [data-a=fm-narrated]').click();
  const star=f.locator('[data-mark="2"]:enabled');
  await star.waitFor();
  assert.equal(await f.locator('[data-cue]').count(),12);
  assert.equal(await f.locator('.af-story audio').getAttribute('src'),null);
  await f.locator('[data-offline=remove]').waitFor();
  await f.locator('[data-cue="2"]').click();
  await page.waitForFunction(start=>{
    const a=document.querySelector('iframe[src*="Angel.html"]')?.contentDocument?.querySelector('.af-story audio');
    return a?.currentSrc.startsWith('data:audio/mpeg;base64,')&&!a.paused&&!a.muted&&a.currentTime>start+.08;
  },letters.cues[2].from/1000);
  await f.locator('[data-story=mini]').click();
  if((await star.getAttribute('aria-pressed'))!=='true')await star.click();
  await f.locator('[data-mark="2"][aria-pressed=true]').waitFor();
  // The other episodes were never downloaded. Text and markers should
  // still be available, with no implicit download or phantom playback.
  await f.locator('[data-edition]').click();
  const closing=f.locator('[data-episode="tide2"] [data-mark="29"]:enabled');
  await closing.waitFor();
  await f.locator('[data-offline=save]').waitFor();
  assert.equal(await f.locator('[data-cue]').count(),30);
  assert.equal(await f.locator('.af-story audio').getAttribute('src'),null);
  if((await closing.getAttribute('aria-pressed'))!=='true')await closing.click();
  await f.locator('[data-mark="29"][aria-pressed=true]').waitFor();
  await f.locator('[data-edition=tide3]').click();
  const last=f.locator('[data-episode="tide3"] [data-mark="41"]:enabled');
  await last.waitFor();
  await f.locator('[data-offline=save]').waitFor();
  assert.equal(await f.locator('[data-cue]').count(),42);
  assert.equal(await f.locator('.af-story audio').getAttribute('src'),null);
  if((await last.getAttribute('aria-pressed'))!=='true')await last.click();
  await f.locator('[data-mark="41"][aria-pressed=true]').waitFor();
  // Search only local public captions even when this audio is absent.
  await f.locator('.af-find summary').click();
  await f.locator('.af-find [type=search]').fill('郵差 剪成');
  await f.locator('[data-locate="tide3-36"]').click();
  await f.locator('[data-cue="36"][aria-current=true]').waitFor();
  assert.equal(await f.locator('.af-story audio').getAttribute('src'),null);
  await f.locator('.af-find summary').click();
  await f.locator('.af-find [type=search]').fill('臺呼');
  await f.locator('[data-locate="tide2-13"]').click();
  await f.locator('[data-episode="tide2"] [data-cue="13"][aria-current=true]').waitFor();
  assert.equal(await f.locator('.af-story audio').getAttribute('src'),null);
  await f.locator('#ansheet .an-sh-h [data-a=close]').click();
  await star.waitFor({state:'detached'});
  await f.locator('#anmain [data-a=fm-dial]').click();
  await f.locator('.af-dial[data-state=idle] [data-dial-toggle]').click();
  await f.locator('.af-dial[data-station=sun][data-state=playing]').waitFor();
  await f.locator('.af-dial [data-dial-ride]').click();
  const shared=page.locator('#wos-fm .af-dial');
  await shared.locator('[data-dial-toggle]').click();
  await page.locator('#wos-fm .af-dial[data-state=playing]').waitFor();
  await page.locator('#wos-fm [data-stop]').click();
  await shared.waitFor({state:'detached'});
  await f.locator('.af-dial [data-dial-end]').click();
  await f.locator('#ansheet .an-sh-h [data-a=close]').click();
  await f.locator('.af-dial').waitFor({state:'detached'});
  await f.locator('#anmain [data-a=fm-album]').click();
  const btn=f.locator('[data-record=like]:enabled');
  await btn.waitFor();
  await f.locator('[data-track=rain] button').click();
  await f.locator('[data-record=toggle][aria-label=暫停]').waitFor();
  await page.waitForFunction(()=>Number(document.querySelector('iframe[src*="Angel.html"]')?.contentDocument?.querySelector('[data-seek]')?.value)>310);
  await f.locator('[data-record=toggle]').click();
  if((await btn.getAttribute('aria-pressed'))!=='true')await btn.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:fm.album',null)?.likes.includes('rain'));
  const partners=await offlinePartners(f);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const reopened=await oldEpisode(page);
  await offlinePartners(reopened,partners);
  assert.deepEqual(await reopened.locator('body').evaluate(()=>AN.api('/api/an/fm/story/tide1')),
    {v:1,rev:1,point:null,marks:[2]});
  assert.deepEqual(await reopened.locator('body').evaluate(()=>AN.api('/api/an/fm/story/tide2')),
    {v:1,rev:1,point:null,marks:[29]});
  assert.deepEqual(await reopened.locator('body').evaluate(()=>AN.api('/api/an/fm/story/tide3')),
    {v:1,rev:1,point:null,marks:[41]});
  await reopened.locator('#anmain [data-a=fm-album]').click();
  await reopened.locator('[data-record=like][aria-pressed=true]').waitFor();
  assert.equal(await reopened.locator('[data-remember]').isChecked(),false);
  assert.equal(await reopened.locator('[data-record=toggle]').getAttribute('aria-label'),'播放');
  const saved=await reopened.locator('body').evaluate(async()=>{
    const state=await AN.api('/api/an/rooms/offline_fm/fm/library');
    const album=await AN.api('/api/an/fm/album');
    return [album.likes,album.point,state.marks.map(x=>x.id),state.history];
  });
  assert.deepEqual(saved,[['rain'],null,['offline_fm_1'],[]]);
  await reopened.locator('#ansheet .an-sh-h [data-a=close]').click();
  const own=async frame=>{
    await frame.locator('[data-a=fm-open][data-id=offline_own]').click();
    await frame.locator('.an-fm [data-bar] [data-a=fm-studio]').click();
    await frame.locator('.fm-editor [data-title]').waitFor();
  };
  await own(reopened);
  await reopened.locator('.fm-editor [data-title]').fill('離線聲景');
  await reopened.locator('.fm-editor textarea').fill('沒有網路時寫下的段落。');
  await reopened.locator('.fm-editor select').selectOption('garden');
  await reopened.locator('.fm-editor [data-edit=save]').click();
  await reopened.locator('.fm-editor [data-status]').filter({hasText:'已儲存'}).waitFor();
  await reopened.locator('.fm-editor [data-edit=file]').click();
  await reopened.locator('.fm-editor [data-filename]').fill('離線備用稿');
  await reopened.locator('.fm-editor [data-edit=write-file]').click();
  await reopened.locator('.fm-editor [data-status]').filter({hasText:'已另存'}).waitFor();
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const restored=await oldEpisode(page);
  await own(restored);
  assert.equal(await restored.locator('.fm-editor [data-title]').inputValue(),'離線聲景');
  assert.equal(await restored.locator('.fm-editor textarea').inputValue(),'沒有網路時寫下的段落。');
  assert.equal(await restored.locator('.fm-editor select').inputValue(),'garden');
  await restored.locator('.fm-editor [data-edit=files]').click();
  await restored.locator('.fm-editor [data-edit=read-file]').filter({hasText:'離線備用稿'}).click();
  await restored.locator('.fm-editor [data-edit=replace]').waitFor();
  await restored.locator('.fm-editor [data-edit=edit]').click();
  await restored.locator('.fm-editor [data-edit=review]').click();
  await restored.locator('.fm-editor [data-edit=finish]').click();
  await restored.locator('.an-fm [data-a=fm-play]').first().click();
  await restored.locator('.fm-score[data-songst=playing]').filter({hasText:'植物睡前'}).waitFor();
  await restored.locator('[data-score-time]').filter({hasText:'0:01'}).waitFor();
  await restored.locator('.an-fm [data-a=fm-stop]').click();
  await restored.locator('.an-fm-show [data-fm-op=later]').first().click();
  await restored.locator('.an-fm-show [data-fm-op=remove]').first().waitFor();
  await restored.locator('.an-fm [data-fm-op=tab][data-tab=later]').click();
  await restored.locator('.an-fm [data-a=fm-lineup]').click();
  await restored.locator('[data-lineup-panel]').filter({hasText:'離線聲景'}).waitFor();
  await restored.locator('[data-lineup=start]').click();
  await restored.locator('.fm-score[data-songst=playing]').filter({hasText:'植物睡前'}).waitFor();
  await restored.locator('[data-lineup=stop]').click();
  await restored.locator('[data-run-status]').waitFor({state:'detached'});
  const storage=await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    return [db.getSetting('an:fm.studio.offline_own',null).draft,
      db.get("SELECT COUNT(*) n FROM an_shows WHERE room='offline_own' AND gen='user' AND host='me'").n];
  });
  assert.deepEqual(storage,[null,1]);
  return {checked:files.length,marks:saved[2].length,likes:saved[0].length,authored:storage[1]};
}
