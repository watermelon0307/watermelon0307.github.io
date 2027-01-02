// Release checks must not change the checkout. Run the real generator on a
// temporary copy of the small public files and verify both check/write modes.
import assert from 'node:assert/strict';
import {entryFiles,templateApps} from './offline-entry-set.mjs';
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const temp=await mkdtemp(join(tmpdir(),'warmth-carry-'));
const script='tools/check/offline-carry.mjs';
const worker=join(temp,'sw.js');
const doc=join(temp,'index.html');
const run=(args=[],failure=null)=>{
  const p=spawnSync(process.execPath,[join(temp,script),...args],{encoding:'utf8',timeout:30000});
  assert.ifError(p.error);
  assert.equal(p.signal,null);
  if(failure){
    assert.notEqual(p.status,0,'expected failure '+failure);
    assert.match(p.stderr,failure);
  }else assert.equal(p.status,0,p.stderr);
};
const read=()=>readFile(worker,'utf8');
const rows=(src,label,marker)=>JSON.parse(src.split('const '+label+' = ')[1].split('; // '+marker)[0]);
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
try{
  const source=await readFile(new URL('sw.js',root),'utf8');
  const header=await readFile(new URL('index.html',root),'utf8');
  const desktop=JSON.parse(header.match(/const desktopPins=(\{[^\n]*\}); \/\/ offline desktop scripts/)[1]);
  assert.ok(Object.hasOwn(desktop,'./os/motion-engine.js'));
  const desktopPaths=[];
  for(const [src,digest] of Object.entries(desktop)){
    assert.match(src,/^\.\/(?:os\/)?[a-z0-9-]+\.js$/);
    assert.equal(sha(await readFile(new URL(src,root))),digest,src);
    assert.ok(header.includes('<script src="'+src),src);
    desktopPaths.push(src.slice(2));
  }
  const main=await readFile(new URL('os/Main.dc.html',root),'utf8');
  const chatPins=JSON.parse(main.match(/<script type="application\/json" data-chat-repair>(\{[^\n]*\})<\/script>/)[1]);
  assert.ok(chatPins['chat-live.js'] && chatPins['chat-live.css'] && chatPins['chat-voice.js']);
  assert.ok(chatPins['chat-scroll.js'] && chatPins['chat-reveal.js']);
  for(const [name,sum] of Object.entries(chatPins)){
    assert.match(name,/^[a-z0-9-]+\.(?:js|css)$/);
    assert.equal(sha(await readFile(new URL('os/'+name,root))),sum,name);
    desktopPaths.push('os/'+name);
  }
  const build=source.match(/^const VERSION = "([^"]+)"/m)[1];
  const files=[...rows(source,'PUBLIC_COPIES','public copies'),...rows(source,'STARTUP_COPIES','startup copies'),
    ...rows(source,'CALL_COPIES','call copies'),...rows(source,'SDK_PLAYER_COPIES','sdk player copies'),...rows(source,'CHAT_STYLE_COPIES','chat style copies')];
  const keyboards=JSON.parse(source.match(/const IME_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(keyboards.map(r=>r[0]),['zh','ja','ko','hw','hw-worker'].map(n=>'os/ime/'+n+'.js'));
  const patches=rows(source,'PATCH_FILES','release patches');
  assert.ok(patches.some(([path])=>path==='index.app.js'));
  assert.ok(patches.some(([path])=>path==='yw-sqlite.wasm'));
  assert.equal(new Set(patches.map(row=>row[0])).size,patches.length);
  const offline=JSON.parse(source.match(/const OFFLINE_DOCUMENT = (\[[^\n]*\]);/)[1]);
  assert.equal(offline[0],'offline.html');
  for(const [path,size,digest] of patches.concat(keyboards,[offline])){
    const bytes=await readFile(new URL(path,root));
    assert.equal(size,bytes.length,path);
    assert.equal(digest,sha(bytes),path);
  }
  const lessons=rows(source,'ACADEMY_COPIES','academy copies');
  const chunks=JSON.parse(source.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1]);
  const scene=JSON.parse(source.match(/const VN_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(scene.map(row=>row[0]),['os/vn-entry.js','os/vn-art.js','os/vn.js','os/vn.css','os/vn-pack.js','os/vn-skin.js']);
  for(const [path,size,hash] of scene){
    const bytes=await readFile(new URL(path,root));
    assert.equal(size,bytes.length);
    assert.equal(hash,sha(bytes));
  }
  const hall=JSON.parse(source.match(/const MEMORY_VIEW_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(hall.map(row=>row[0]),['os/memory.js','os/memory-vec.js','os/memory-tidy.js','os/memory-shore.js','os/memory-3d.js','os/memory-3d-lite.js','os/memory.css']);
  const lesson=JSON.parse(source.match(/const FIRST_CHAT_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(lesson.map(r=>r[0]),['os/FirstChat.dc.html','os/first-chat.js','os/first-chat.css']);
  for (const [path,size,digest] of lesson) {
    const bytes=await readFile(new URL(path,root));
    assert.equal(bytes.length,size);
    assert.equal(sha(bytes),digest);
  }
  const opening=JSON.parse(source.match(/const OPENING_FILES = (\[[^\n]+\]);/)[1]);
  const geometry='os/abyss-scene.js';
  assert.deepEqual(opening.map(row=>row[0]).sort(),[geometry,...['christmas','gothic','season','valentine','vapor'].map(k=>'os/opening/'+k+'.mjs')]);
  assert.deepEqual(chunks.map(([path])=>path),entryFiles);
  const threads=JSON.parse(source.match(/^const ANGEL_THREAD_FILES = (\[.*\]);$/m)[1]);
  const wallet=JSON.parse(source.match(/^const WALLET_FILES = (\[.*\]);$/m)[1]);
  assert.deepEqual(wallet.map(row=>row[0]),['os/Pay.html','os/pay.css','os/pay-ask.js','os/pay.js']);
  const walletHtml=await readFile(new URL('os/Pay.html',root),'utf8');
  for(const [name,size,hash] of wallet){
    const bytes=await readFile(new URL(name,root));
    assert.equal(bytes.length,size,name);
    assert.equal(sha(bytes),hash,name);
    if(name!=='os/Pay.html') assert.ok(walletHtml.includes('"'+name.slice(3)+'?v='+hash.slice(0,20)+'"'),name);
  }
  const threadPaths=threads.map(([path])=>path.split('?')[0]);
  assert.deepEqual(threadPaths,['os/Angel.html','os/angel/an-core.js','os/angel/an-feed.js','os/angel/an-people.js','os/angel/an-space.js']);
  for (const [url,size,digest] of threads) {
    const bytes=await readFile(new URL(url,root));
    assert.equal(bytes.length,size,url);
    assert.equal(sha(bytes),digest,url);
  }
  const templates=templateApps.map(app=>'os/'+app+'.dc.html');
  assert.ok(templates.length>=17 && new Set(templates).size===templates.length);
  for(const path of [...wallet.map(row=>row[0]),...threadPaths,script,'tools/check/offline-entry-set.mjs','os/Abyss.html','intro/index.html',...templates,'sw.js','offline.html','index.html','index.app.js','os/Group.html','os/preferences.js','os/academy-index.js','os/Memory.html',...[...files,...patches,...keyboards,...lessons,...chunks,...opening,...hall,...lesson.slice(1),...scene].map(row=>row[0]),...desktopPaths.filter(name=>!patches.some(row=>row[0]===name))]){
    assert.match(path,/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/);
    assert.ok(!path.includes('..'));
    const dest=join(temp,path);
    await mkdir(dirname(dest),{recursive:true});
    await copyFile(new URL(path,root),dest);
  }
  run();
  assert.equal(await read(),source);
  {
    // The launcher must work even before a lazy import can finish.
    const path=join(temp,'os/Home.dc.html'), original=await readFile(path,'utf8');
    const tag='<script type="module" data-source="desk/folders.mjs">';
    const stale=original.replace(tag,tag+'\n/* stale */');
    assert.notEqual(stale,original);
    await writeFile(path,stale);
    run([],/refresh folder gestures/);
    assert.equal(await readFile(path,'utf8'),stale);
    run(['--write']);
    assert.equal(await readFile(path,'utf8'),original);
    assert.equal(await read(),source);
    console.log('✓ first folder press shares the offline module and stale copies fail the release check');
  }
  {
    // The low-cost motion shim is served from the warm set. Its digest
    // must still move with the launch document after a same-size edit.
    const name='os/motion-engine.js', path=join(temp,name);
    const before=await readFile(path), after=Buffer.from(before);
    after[0]^=1;
    await writeFile(path,after);
    run([],/refresh the entry URLs/);
    assert.equal(await readFile(doc,'utf8'),header);
    assert.equal(await read(),source);
    run(['--write']);
    assert.equal(await readFile(doc,'utf8'),header.replace(sha(before),sha(after)));
    run();
    await writeFile(path,before);
    run(['--write']);
    assert.equal(await readFile(doc,'utf8'),header);
    assert.equal(await read(),source);
    console.log('✓ desktop retry pins match the entry and follow same-size edits');
  }
  await writeFile(doc,header.replace('<script data-source="os/preferences.js">','<script data-source="os/preferences.js">/* stale */'));
  run([],/refresh preferences/);
  run(['--write']);
  assert.equal(await readFile(doc,'utf8'),header);
  assert.equal(await read(),source);
  {
    const file=join(temp,'os/chat-docs.js'), path=join(temp,'os/Main.dc.html');
    const bytes=await readFile(file), after=Buffer.from(bytes);
    after[0]^=1;
    await writeFile(file,after);
    run([],/Refresh os\/Main.dc.html/);
    assert.equal(await readFile(path,'utf8'),main);
    run(['--write']);
    assert.equal(await readFile(path,'utf8'),main.replace(sha(bytes),sha(after)));
    run();
    await writeFile(file,bytes);
    run(['--write']);
    assert.equal(await readFile(path,'utf8'),main);
    assert.equal(await read(),source);
    console.log('✓ Same-sized extension change updates its single repair digest');
  }
  for(const frame of ['os/Main.dc.html','os/Group.html']){
    const path=join(temp,frame), html=await readFile(path,'utf8');
    const tag='<script data-chat-locale="os/i18n.js">';
    assert.ok(html.includes(tag));
    await writeFile(path,html.replace(tag,tag+'/* stale */'));
    run([],/Refresh os\/(Main.dc.html|Group.html)/);
    run(['--write']);
    assert.equal(await readFile(path,'utf8'),html);
    assert.equal(await read(),source);
  }
  const idnTag='<script data-account-root data-source="yw-idn.js">';
  await writeFile(doc,header.replace(idnTag,idnTag+'/* stale */'));
  run([],/refresh account isolation/);
  run(['--write']);
  assert.equal(await readFile(doc,'utf8'),header);
  await writeFile(doc,header.replace(idnTag,'<script></script>'+idnTag));
  run(['--write'],/Account isolation must run first/);
  await writeFile(doc,header);
  run();
  console.log('✓ active file lists reproduce the worker, even from another working directory');

  // Raw DC documents and the early script hint must move together,
  // including when only the parser's bytes (not its length) change.
  {
    const name='os/lib/dc-runtime.js', asset=join(temp,name);
    const before=await readFile(asset), edited=Buffer.from(before);
    edited[7]^=1;
    const old='lib/dc-runtime.js?v='+sha(before).slice(0,20);
    const updated='lib/dc-runtime.js?v='+sha(edited).slice(0,20);
    const pages=await Promise.all([...templates,'warmth-os.js'].map(async file=>{
      const path=join(temp,file), doc=await readFile(path,'utf8');
      assert.equal(doc.split(old).length,2,file);
      return {path,doc};
    }));
    await writeFile(asset,edited);
    run([],new RegExp('Refresh os/'+templateApps[0]+'\\.dc\\.html'));
    run(['--write']);
    for(const {path,doc} of pages)assert.equal(await readFile(path,'utf8'),doc.replace(old,updated));
    const row=rows(await read(),'PATCH_FILES','release patches').find(r=>r[0]===name);
    assert.deepEqual(row,[name,edited.length,sha(edited)]);
    run();
    await writeFile(asset,before);
    run(['--write']);
    assert.equal(await read(),source);
    for(const {path,doc} of pages)assert.equal(await readFile(path,'utf8'),doc);
    console.log('✓',templates.length,'templates, prefetch and the offline worker agree on the renderer');
  }

  for(const name of ['index.app.js','yw-device.js','yw-mind.js','yw-memfile.js','yw-chapters.js','yw-share.js',
    'yw-agency.js','yw-human-sense.js','yw-nl.js','os/vecmem.js','yw-tutorial.css','os/badge.js','index.app.css','index.classic.css','warmth-os.css','yowen-id.css','os/quick-chat.js','os/chat-search-index.mjs']){
    const path=join(temp,name), bytes=await readFile(path);
    const edited=Buffer.from(bytes);edited[0]^=1;
    await writeFile(path,edited);
    const link='./'+name+'?v=';
    const count=header.split(link).length-1;
    if(name==='index.app.js')assert.equal(count,2);
    const pinnedSheet=['index.app.css','index.classic.css','warmth-os.css','yowen-id.css'].includes(name);
    const pinnedRecall=['yw-mind.js','yw-chapters.js','yw-memfile.js'].includes(name);
    run([],count||pinnedSheet||pinnedRecall?/refresh the entry URLs/:/Optional offline assets changed/);
    run(['--write']);
    const table=name==='yowen-id.css'?['STARTUP_COPIES','startup copies']:['PATCH_FILES','release patches'];
    const before=rows(source,...table);
    assert.ok(before.some(row=>row[0]===name),name);
    assert.deepEqual(rows(await read(),...table),before.map(row=>row[0]===name?[row[0],row[1],sha(edited)]:row));
    let expected=header.replaceAll(link+sha(bytes).slice(0,20),link+sha(edited).slice(0,20));
    if(pinnedRecall){
      const sri=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
      assert.equal(expected.split(sri(bytes)).length,2,'one pinned memory script in the launcher');
      expected=expected.replace(sri(bytes),sri(edited));
    }
    if(pinnedSheet){
      assert.equal(expected.split(sha(bytes)).length,2,'one full stylesheet digest in the launcher');
      expected=expected.replace(sha(bytes),sha(edited));
    }
    assert.equal(await readFile(doc,'utf8'),expected,name);
    await writeFile(path,bytes);
    run(['--write']);
    assert.equal(await read(),source);
    assert.equal(await readFile(doc,'utf8'),header);
    console.log('✓ same-length edits refresh only the matching digest and entry tags for '+name);
  }
  {
    const path=join(temp,'os/chat-search-worker.js'), bytes=await readFile(path);
    await writeFile(path,Buffer.alloc(128*1024+1));
    run(['--write'],/exceeds small shell limit/);
    assert.equal(await read(),source);
    await writeFile(path,bytes);
    run();
  }

  {
    const [name,,old]=opening[0], asset=join(temp,name), before=await readFile(asset,'utf8');
    const after=before.replace(/\n/, ' ');
    assert.notEqual(before,after);
    await writeFile(asset,after);
    run([],/Optional offline assets changed/);
    run(['--write']);
    assert.equal(await read(),source.replace(old,sha(after)));
    await writeFile(asset,before);
    run(['--write']);
    assert.equal(await read(),source);
    console.log('✓ opening modules participate in the release check, including same-size edits');
  }

  {
    const asset=join(temp,geometry), before=await readFile(asset);
    const changed=Buffer.from(before);
    changed[5]^=1;
    await writeFile(asset,changed);
    run([],/Refresh intro/);
    run(['--write']);
    const pin=buf=>'data-lake="sha256-'+createHash('sha256').update(buf).digest('base64')+'"';
    for(const page of ['intro/index.html','os/Abyss.html']){
      const original=await readFile(new URL(page,root),'utf8');
      assert.ok(original.includes(pin(before)));
      assert.equal(await readFile(join(temp,page),'utf8'),original.replace(pin(before),pin(changed)));
    }
    assert.ok((await read()).includes(sha(changed)));
    await writeFile(asset,before);
    run(['--write']);
    assert.equal(await read(),source);
    console.log('✓ both opening pages and the worker require the same scene bytes');
  }
  // A same-size update must refresh both the requested lesson URL and
  // the worker's copy of the compiled page, without touching the cursor.
  for (const [path,size,digest] of lesson.slice(1)) {
    const asset=join(temp,path),file=join(temp,lesson[0][0]);
    const orig=await readFile(asset),page=await readFile(file,'utf8');
    const after=Buffer.from(orig);
    after[5]^=1;
    await writeFile(asset,after);
    run([],/Refresh os\/FirstChat\.dc\.html/);
    assert.equal(await readFile(file,'utf8'),page);
    run(['--write']);
    const changed=await readFile(file,'utf8');
    assert.notEqual(page,changed);
    assert.equal(changed,page.replace(digest.slice(0,20),sha(after).slice(0,20)));
    assert.ok((await read()).includes(sha(after)));
    assert.ok((await read()).includes(sha(Buffer.from(changed))));
    await writeFile(asset,orig);
    run(['--write']);
    assert.equal(await read(),source);
    assert.equal(await readFile(file,'utf8'),page);
  }
  console.log('✓ same-size lesson updates refresh script, style and compiled document');

  // The Memory viewer stamps its scripts and stylesheet. A stale URL
  // should fail verification without first editing any deployed file.
  const viewer=join(temp,'os/Memory.html'), originalPage=await readFile(viewer,'utf8');
  for(const [name,size,old] of hall){
    const file=join(temp,name), before=await readFile(file);
    assert.equal(size,before.length);
    assert.equal(old,sha(before));
    const after=Buffer.from(before);
    after[0]^=1;
    await writeFile(file,after);
    run([],/Refresh os\/Memory.html/);
    assert.equal(await readFile(viewer,'utf8'),originalPage);
    assert.equal(await read(),source);
    run(['--write']);
    assert.equal(await read(),source.replace(old,sha(after)));
    assert.ok(originalPage.includes(old.slice(0,20)));
    assert.equal(await readFile(viewer,'utf8'),originalPage.replace(old.slice(0,20),sha(after).slice(0,20)));
    await writeFile(file,before);
    run(['--write']);
    assert.equal(await read(),source);
    assert.equal(await readFile(viewer,'utf8'),originalPage);
  }
  console.log('✓ memory viewer and offline hashes move together, including same-size edits');

  const [route,,digest]=chunks[0];
  const file=join(temp,route), original=await readFile(file,'utf8');
  const edited=original.replace('Loaded only','Loaded when');
  assert.notEqual(edited,original);
  await writeFile(file,edited);
  run([],/Optional offline assets changed/);
  run(['--write']);
  assert.equal(await read(),source.replace(digest,sha(edited)));
  await writeFile(file,edited.replace('export const inputs = "','export const inputs = "missing '));
  run(['--write'],/AssertionError/);
  assert.equal(await read(),source.replace(digest,sha(edited)));
  await writeFile(file,original);
  run(['--write']);
  assert.equal(await read(),source);
  console.log('✓ route bytes, exposed dependencies and startup bindings must agree');

  const layouts=rows(source,'CHAT_STYLE_COPIES','chat style copies');
  const persona=layouts.filter(([name])=>name.startsWith('os/character-themes/')),styles=layouts.filter(row=>!persona.includes(row));
  assert.equal(styles.filter(([name])=>name.endsWith('.css')).length,9);
  assert.equal(styles.filter(([name])=>name.endsWith('.webp')).length,39);
  // 七款角色固定主題：共用骨架＋每款一檔，每款六張（日夜 × 直、橫、小卡）
  assert.equal(persona.filter(([name])=>name.endsWith('.css')).length,8);
  assert.equal(persona.filter(([name])=>name.endsWith('.webp')).length,42);
  assert(layouts.every(([name])=>/^os\/(?:chat-styles|character-themes)\/(?:[a-z\d]+\.css|img\/[\da-z-]+\.webp)$/.test(name)));
  assert.equal(new Set(layouts.map(([name])=>name)).size,layouts.length);
  const [picture,,originalDigest]=layouts.find(([name])=>name.endsWith('.webp'));
  const art=await readFile(join(temp,picture)),other=Buffer.from(art);
  other[other.length-1]^=1;
  await writeFile(join(temp,picture),other);
  run([],/Optional offline assets changed/);
  assert.equal(await read(),source);
  run(['--write']);
  assert.equal(await read(),source.replace(originalDigest,sha(other)));
  await writeFile(join(temp,picture),art);
  run(['--write']);
  assert.equal(await read(),source);
  console.log('✓ all layout images and styles are versioned, including same-length edits');

  const lang=join(temp,lessons[0][0]);
  const textbook=await readFile(lang);
  const corrupt=Buffer.from(textbook);corrupt[0]^=1;
  await writeFile(lang,corrupt);
  run(['--write'],/Rebuild os\/academy-index/);
  assert.equal(await read(),source);
  await writeFile(lang,textbook);
  run();
  console.log('✓ a course with the wrong digest cannot be staged with an older catalog');

  run(['--refresh'],/usage:/);
  await writeFile(doc,header.replace('content="'+build+'"','content="other"'));
  run(['--write'],/Check the build/);
  assert.equal(await read(),source);
  await writeFile(doc,header);
  console.log('✓ invalid invocation and inconsistent release do not modify files');

  const next='fixture-next';
  const previous=source.replace('const VERSION = "'+build+'"','const VERSION = "'+next+'"');
  const nextHeader=header.replace('content="'+build+'"','content="'+next+'"');
  const documentPin=text=>'const ENTRY_DOCUMENT = '+JSON.stringify(['index.html',Buffer.byteLength(text),sha(text)])+';';
  assert.ok(previous.includes(documentPin(header)));
  await writeFile(doc,nextHeader);
  await writeFile(worker,previous);
  run([],/Optional offline assets changed/);
  assert.equal(await read(),previous);
  run(['--write']);
  const updated=await read();
  assert.equal(await readFile(doc,'utf8'),nextHeader);
  assert.equal(updated,previous
    .replace('const STARTUP_VERSION = "'+build+'"','const STARTUP_VERSION = "'+next+'"')
    .replace(documentPin(header),documentPin(nextHeader)));
  run();
  console.log('✓ a new release requires an explicit snapshot update');

  const name='yw-voice-out.js';
  const path=join(temp,name);
  const changed=await readFile(path);
  changed[0]^=1;
  await writeFile(path,changed);
  run([],/Optional offline assets changed/);
  assert.equal(await read(),updated);
  run(['--write']);
  const replaced=await read();
  const old=files.find(row=>row[0]===name)[2];
  assert.notEqual(old,sha(changed));
  assert.equal(replaced,updated.replace(old,sha(changed)));
  run();
  console.log('✓ same-length change invalidates only that digest');

  await writeFile(path,Buffer.alloc(256*1024+1));
  run(['--write'],/yw-voice-out\.js/);
  assert.equal(await read(),replaced);
  await rm(path);
  run(['--write'],/ENOENT/);
  assert.equal(await read(),replaced);
  console.log('✓ oversized and missing files do not leave partial output');
}finally{
  await rm(temp,{recursive:true,force:true});
}
