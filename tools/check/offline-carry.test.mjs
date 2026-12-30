// Release checks must not change the checkout. Run the real generator on a
// temporary copy of the small public files and verify both check/write modes.
import assert from 'node:assert/strict';
import {entryFiles} from './offline-entry-set.mjs';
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
  const build=source.match(/^const VERSION = "([^"]+)"/m)[1];
  const files=[...rows(source,'PUBLIC_COPIES','public copies'),...rows(source,'STARTUP_COPIES','startup copies'),
    ...rows(source,'SDK_PLAYER_COPIES','sdk player copies'),...rows(source,'CHAT_STYLE_COPIES','chat style copies')];
  const patches=rows(source,'PATCH_FILES','release patches');
  assert.ok(patches.some(([path])=>path==='index.app.js'));
  assert.ok(patches.some(([path])=>path==='yw-sqlite.wasm'));
  assert.equal(new Set(patches.map(row=>row[0])).size,patches.length);
  for(const [path,size,digest] of patches){
    const bytes=await readFile(new URL(path,root));
    assert.equal(size,bytes.length,path);
    assert.equal(digest,sha(bytes),path);
  }
  const lessons=rows(source,'ACADEMY_COPIES','academy copies');
  const chunks=JSON.parse(source.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1]);
  const opening=JSON.parse(source.match(/const OPENING_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(opening.map(row=>row[0]).sort(),['christmas','gothic','season','valentine','vapor'].map(k=>'os/opening/'+k+'.mjs'));
  assert.deepEqual(chunks.map(([path])=>path),entryFiles);
  for(const path of [script,'sw.js','index.html','index.app.js','os/preferences.js','os/academy-index.js',...[...files,...patches,...lessons,...chunks,...opening].map(row=>row[0])]){
    assert.match(path,/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/);
    assert.ok(!path.includes('..'));
    const dest=join(temp,path);
    await mkdir(dirname(dest),{recursive:true});
    await copyFile(new URL(path,root),dest);
  }
  run();
  assert.equal(await read(),source);
  await writeFile(doc,header.replace('<script data-source="os/preferences.js">','<script data-source="os/preferences.js">/* stale */'));
  run([],/refresh preferences/);
  run(['--write']);
  assert.equal(await readFile(doc,'utf8'),header);
  assert.equal(await read(),source);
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

  for(const name of ['index.app.js','yw-device.js','yw-mind.js','yw-share.js','yw-tutorial.css','os/badge.js','index.app.css','warmth-os.css','yowen-id.css','os/quick-chat.js','os/chat-search-index.mjs']){
    const path=join(temp,name), bytes=await readFile(path);
    const edited=Buffer.from(bytes);edited[0]^=1;
    await writeFile(path,edited);
    const link='./'+name+'?v=';
    const count=header.split(link).length-1;
    if(name==='index.app.js')assert.equal(count,2);
    const pinnedSheet=['index.app.css','warmth-os.css','yowen-id.css'].includes(name);
    run([],count||pinnedSheet?/refresh the entry URLs/:/Optional offline assets changed/);
    run(['--write']);
    const table=name==='yowen-id.css'?['STARTUP_COPIES','startup copies']:['PATCH_FILES','release patches'];
    const before=rows(source,...table);
    assert.ok(before.some(row=>row[0]===name),name);
    assert.deepEqual(rows(await read(),...table),before.map(row=>row[0]===name?[row[0],row[1],sha(edited)]:row));
    let expected=header.replaceAll(link+sha(bytes).slice(0,20),link+sha(edited).slice(0,20));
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
