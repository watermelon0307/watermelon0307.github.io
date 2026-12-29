// A disposable real gallery, local database and download. Ensure an older
// saved work can be viewed with its owner hidden without editing the work.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    localStorage.setItem('warmth.gallery.intro','1');
    for(const [i,name] of ['拾月'].entries()){
      const id='room_'+i;
      const data=JSON.stringify({personality:{humor:20+i*30},persona:'這是測試專用的私有設定'});
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,name,data);
    }
    sessionStorage.setItem('warmth.gallery.char','room_0');
    localStorage.setItem('warmth.gallery',JSON.stringify({hall:'sculpture'}));
    localStorage.setItem('warmth.gallery.perf','static');
    WarmthOS.nav('Gallery.html',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>
    f.src.includes('Gallery.html')&&f.contentWindow?.IGX?.S?.snap?.characterId==='room_0'),null,{timeout:60000});
  const frame=page.frames().find(f=>f.url().includes('Gallery.html'));
  await frame.evaluate(async()=>{
    const {S:s,archive:a}=IGX;
    const cid=s.cid, snapshotId=cid+'|1720000000000';
    await a.put('snaps',{snapshotId,characterId:cid,timestamp:1720000000000,
      schemaVersion:2,values:[18,23],eventReferences:['local-event-123'],generationSeed:73129});
    await a.put('presets',{presetId:'preset-a',galleryType:'sculpture',geometrySettings:{angle:71}});
    await a.put('coll',{id:'fresh',artworkId:'fresh',no:81,cid,at:1720000000000,createdAt:1720000000000,
      snapshotId,presetId:'preset-a',hall:'sculpture',charName:s.ch.name,
      artworkName:s.ch.name+' · 夜曲 '+s.ch.name,folder:'草稿',series:'透明',tags:['藍']});
    await a.put('coll',{id:'old',name:s.ch.name,hall:'sculpture',cid,at:1700000000000,v:[12,21]});
    await a.put('coll',{id:'private',artworkId:'private',charName:s.ch.name,hall:'sculpture',cid,
      at:1730000000000,no:88,locked:true,artworkName:'只在本機',tags:['私人'],folder:'秘密目錄',series:'秘密展覽'});
    localStorage.setItem('warmth.gallery.widget',JSON.stringify({name:s.ch.name,at:12}));
    window.blobsRead=0;
    const read=IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll=function(){
      if(this.name==='coll')blobsRead++;
      return read.apply(this,arguments);
    };
    IGX.settings.open();
  });
  await frame.waitForFunction(()=>document.getElementById('igs-ex')?.textContent.includes('拾月'),null,{timeout:35000});
  await frame.locator('[data-g=hidename]').click({timeout:35000});
  await frame.waitForFunction(()=>IGX.S.hideName&&document.getElementById('igs-dm')?.textContent.includes('3 件')
    &&document.getElementById('igs-ex')?.textContent.includes('數值怎麼來'),null,{timeout:30000});
  assert.deepEqual(await frame.evaluate(()=>JSON.parse(localStorage.getItem('warmth.gallery.widget')).name),'');
  const screen=await frame.evaluate(()=>{
    const hasName=x=>String(x||'').includes('拾月');
    const status=document.querySelector('.ig-sr[role=status]');
    return {heading:hasName(document.getElementById('igcap').textContent),
      assistive:hasName(status?.textContent)||hasName(document.getElementById('igstage').getAttribute('aria-label')),
      explanation:hasName(document.getElementById('igs-ex').textContent),blobsRead};
  });
  await frame.evaluate(()=>IGX.over.coll());
  const tile=id=>frame.locator('[data-g=ar-open][data-v="'+id+'"]');
  await tile('fresh').waitFor({timeout:30000});
  const titles=await frame.evaluate(()=>{
    const sheet=document.getElementById('igsheet');
    return {screen:/拾月/.test(sheet.innerText),
      voice:[...sheet.querySelectorAll('[aria-label],[alt]')].some(el=>/拾月/.test(el.getAttribute('aria-label')||el.alt)),
      locked:/秘密目錄|秘密展覽|只在本機/.test(sheet.innerText)};
  });
  await frame.locator('[data-g=ar-multi]').click({timeout:30000});
  const bulk=frame.locator('[data-g=ar-bexport]');
  await bulk.waitFor();
  for(const key of ['fresh','old']){
    await tile(key).click({timeout:30000});
    await frame.waitForFunction(k=>document.querySelector('[data-g=ar-open][data-v="'+k+'"]')?.classList.contains('sel'),key);
  }
  const attempts=[];
  page.on('download',file=>attempts.push(file.suggestedFilename()));
  // Two fast activations must share one read and one file.
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:35000}),bulk.evaluate(button=>{
    button.click();button.click();
  })]);
  const raw=await readFile(await download.path(),'utf8');
  const json=JSON.parse(raw), obj=json.items.find(x=>x.artwork.no===81);
  const file={count:json.items.length,owner:/拾月|room_0/.test(raw),refs:raw.includes('local-event-123'),stableSeed:raw.includes('73129')};
  console.log({screen,titles,file});
  assert.deepEqual(obj.snapshot.values,[18,23]);
  assert.deepEqual(json.items.find(x=>x!==obj).snapshot.values,[12,21]);
  assert.equal(obj.preset.geometrySettings.angle,71);
  assert.equal(obj.artwork.folder,'草稿');
  assert.deepEqual(obj.artwork.tags,['藍']);
  assert.deepEqual(screen,{heading:false,assistive:false,explanation:false,blobsRead:0});
  assert.deepEqual(titles,{screen:false,voice:false,locked:false});
  assert.deepEqual(file,{count:2,owner:false,refs:false,stableSeed:false});
  assert.equal(await frame.evaluate(async()=>{
    const art=await IGX.archive.get('coll','fresh');
    const snap=await IGX.archive.get('snaps',art.snapshotId);
    return art.artworkName==='拾月 · 夜曲 拾月'&&art.cid==='room_0'&&snap.characterId===art.cid&&snap.generationSeed===73129;
  }),true);
  // A lock acquired after selection must prevent the entire export.
  await frame.evaluate(async()=>{
    const {archive:a,hook:h}=IGX;
    const item=await a.get('coll','old');
    await a.put('coll',{...item,locked:true});
    const button=document.querySelector('[data-g=ar-bexport]');
    await h['ar-bexport'](button);
    if(button.disabled)throw Error('export button not released');
    await a.put('coll',item);
    const snap=await a.get('snaps',(await a.get('coll','fresh')).snapshotId);
    await a.put('snaps',{...snap,characterId:'room_other'});
    await h['ar-bexport'](button);
    await a.put('snaps',snap);
    // A direct link cannot open a locked work.
    if(await a.reopen(await a.get('coll','private')))throw Error('private');
  });
  await frame.locator('[data-g=ar-multi]').click({timeout:30000});
  await bulk.waitFor({state:'detached'});
  await tile('fresh').click({timeout:30000});
  const field=frame.locator('[data-f=a-name]');
  await field.waitFor({timeout:30000});
  assert.equal((await field.inputValue()).includes('拾月'),false);
  await frame.evaluate(()=>IGX.settings.open());
  await frame.locator('[data-g=hidename]').click({timeout:30000});
  await frame.waitForFunction(()=>!IGX.S.hideName&&document.getElementById('igs-ex')?.textContent.includes('拾月'));
  await frame.evaluate(()=>IGX.over.coll());
  await tile('fresh').click({timeout:30000});
  assert.equal(await field.inputValue(),'拾月 · 夜曲 拾月');
  assert.equal(attempts.length,1);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
