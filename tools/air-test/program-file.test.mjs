import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import '../../yw-files.js';
import {partForAir,presenting,submitPart,validatePart} from '../../os/air/script.mjs';
import {trackNames} from '../../os/air/music.mjs';
import {musicCopy} from '../../os/air/program-file.mjs';
import {collectMusic,combineMusic,acceptMusic} from '../../os/angel/playlist.mjs';
import {packet,validPacket,filename,readProgram,prepareCopy,saveCopy,listPrograms,serialize} from '../../os/air/program-file.mjs';

const doc={title:'早班車',parts:[{text:'今天從老街出發。',score:'sunrise'},{text:'',score:'orbit'}]};
test('public program format excludes identity, room, URLs, source paths, HTML fields and new versions',()=>{
  const value=packet({...doc,id:'private',host:'person',location:'file',owner:'secret',
    parts:doc.parts.map(p=>({...p,actor:'private',url:'example.invalid'}))});
  assert.deepEqual(validPacket(value),doc);
  assert.deepEqual(JSON.parse(serialize(doc)),value);
  for(const invalid of [undefined,null,false,[],{}, {...value,version:2},{...value,version:'1'},
    {...value,type:'other'},{...value,title:2},{...value,title:'a\nb'},{...value,title:'a'.repeat(49)},
    {...value,html:'x'},{...value,parts:[]},{...value,parts:Array(13).fill(doc.parts[0])},
    {...value,parts:[null]},...['constructor','__proto__','rain ','javascript:','https://example.invalid',null,2].map(score=>
      ({...value,parts:[{score,text:'X'}]})),...['\u0000','\udc00','🚃'.repeat(321),null,{}].map(text=>({...value,parts:[{score:'',text}]}))])
    assert.equal(validPacket(invalid),null);
  const ok={title:'🎹'.repeat(48),parts:Object.keys(trackNames).map(score=>({text:'語'.repeat(320),score}))};
  assert.deepEqual(validPacket(packet(ok)),ok);
  assert(!/[\\/\p{Cc}\u202e]/u.test(filename('a/b\\c\u202e')));
  assert(filename('🎹'.repeat(48)).length<=100);
});
function store(t){
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  let current=true;
  const writes=[];
  const docs=YWFiles.open({
    db:{raw,get:(q,...p)=>raw.prepare(q).get(...p),all:(q,...p)=>raw.prepare(q).all(...p),
      run:(q,...p)=>raw.prepare(q).run(...p),tx:fn=>{
        raw.exec('BEGIN');
        try{const r=fn();raw.exec('COMMIT');return r;}catch(e){raw.exec('ROLLBACK');throw e;}
      }},
    now:()=>100+writes.length,current:()=>current,changed:r=>writes.push(r.id)
  });
  const reads=[];
  const W={api:async(path,options)=>{
    const url=new URL(path,'https://local.invalid');
    if(options?.body)return docs.write(options.body);
    if(url.pathname==='/api/core/files')return docs.listing({q:url.searchParams.get('q')||'',cursor:+url.searchParams.get('cursor')});
    const id=url.pathname.split('/').at(-1);reads.push(id);return docs.read(id);
  }};
  return {docs,W,reads,writes,retire(){current=false;}};
}
test('new copies are idempotent, private and never overwrite an existing file',async t=>{
  const {W,writes,reads,docs,retire}=store(t), op=prepareCopy(doc);
  const file=await saveCopy(W,op,'首集');
  assert.equal(file.title,'首集.fm.json');
  assert.equal((await saveCopy(W,op,file.title)).duplicate,true);
  assert.equal(writes.length,1);
  await assert.rejects(saveCopy(W,prepareCopy(doc),'首集'),/name_conflict/);
  await assert.rejects(saveCopy(W,prepareCopy(doc),'/.fm.json'),/bad_filename/);
  assert.equal((await listPrograms(W)).items.length,1);
  assert.equal(reads.length,0);
  assert.deepEqual(await readProgram(W,file),doc);
  assert.deepEqual(reads,[file.id]);
  const edited=docs.write({id:file.id,op:'edit',rev:file.rev,text:'{}'});
  await assert.rejects(readProgram(W,file),/file_changed/);
  await assert.rejects(readProgram(W,edited),/invalid_program/);
  await assert.rejects(saveCopy(W,op,'首集'),/file_changed/);
  retire();
  await assert.rejects(readProgram(W,edited),/profile_changed/);
  await assert.rejects(listPrograms(W),/profile_changed/);
  await assert.rejects(saveCopy(W,op,'第二集'),/profile_changed/);
});
test('paged file picker filters unrelated file types, size, suffix and a trashed parent',async t=>{
  const {W,writes,reads,docs}=store(t);
  for(let i=0;i<53;i++)await saveCopy(W,prepareCopy(doc),'節目'+i);
  const add=(kind,title,parent='',text='')=>docs.write({id:randomUUID(),op:'create',kind,title,text,parent});
  const parent=add('folder','已收好');
  add('text','副本.fm.json',parent.id,serialize(doc));
  docs.write({op:'trash',id:parent.id,rev:parent.rev});
  add('folder','清單.fm.json');add('text','太大.fm.json','','x'.repeat(65537));
  add('text','草稿.fm.json.txt','','{}');
  add('table','桌面.fm.json','','{}');
  const first=await listPrograms(W),next=await listPrograms(W,first.next);
  assert.equal(first.next,50);assert.equal(next.next,null);
  assert.equal(first.items.length+next.items.length,53);
  assert(first.items.concat(next.items).every(r=>r.title.startsWith('節目')));
  assert.equal(reads.length,0);
  assert(writes.length>53);
});

test('only an approved local chapter can be transferred, even if focus changes during file read',async t=>{
  const {W}=store(t);
  const row=await saveCopy(W,prepareCopy(doc),'一張時刻表');
  const source={id:'show',scope:'room',host:true,owner:'a',me:'a',phase:'live',mix:{script:1}};
  const {text,track}=partForAir({text:' 今天從老街出發。\r\n',score:'sunrise'});
  const d={row,index:0,text,track,show:source,mixIndex:-1};
  const sent=[];
  const s={show:source,broadcast:(...items)=>sent.push(items)};
  const cancel={api:async path=>{
    const file=await W.api(path);
    s.show={...source,scope:'changed'};
    return file;
  }};
  const queue=w=>submitPart(w,s,d,()=>true,()=>sent.push('confirmed'));
  for(const update of [{host:false},{muted:true},{mix:{}},{phase:'ended'},{me:'b'},{owner:'b'}]){
    assert(!presenting({...source,...update},source));
  }
  assert.throws(()=>partForAir({text:'\u202e隱藏',score:'rain'}),{code:'SCRIPT_FORMAT'});
  assert.throws(()=>partForAir({text:' ',score:''}),{code:'SCRIPT_FORMAT'});
  await assert.rejects(validatePart(W,d,text,'kite'),{code:'CHANGED'});
  await assert.rejects(validatePart(W,{row,index:1},text,track),{code:'CHANGED'});
  await assert.rejects(queue(cancel),{code:'CHANGED'});
  await assert.rejects(queue(W),{code:'LINK_AIR_HOST'});
  assert.deepEqual(sent,[]);
  s.show=source;
  await queue(W);
  assert.deepEqual(sent,['confirmed',[doc.parts[0].text,'sunrise',source,-1]]);
});

test('ensemble takes only reviewed original IDs, drops script text and reports duplicates',async t=>{
  const {W,docs,retire}=store(t),AN={W};
  const yes=()=>true;
  const file=await saveCopy(W,prepareCopy({title:'PRIVATE_NAME',parts:[
    {text:'PRIVATE_INTRO',score:''},{text:'SECRET_THEME',score:'paper'},
    {text:'',score:'signal'},{text:'PRIVATE_CAPTION',score:'paper'}]}),'Private');
  const preview=await collectMusic(AN,yes,file);
  assert.deepEqual(preview,{keys:['paper','signal'],repeated:1,onlyText:1});
  assert.deepEqual(await acceptMusic(AN,yes,preview,file,['pool','paper']),['pool','paper','signal']);
  assert.deepEqual(await acceptMusic(AN,yes,preview,file,[]),['paper','signal']);
  assert.deepEqual(combineMusic([],Array(12).fill('rain')),['rain']);
  for(const invalid of [[],Array(13).fill('rain'),['foo'],['constructor'],[['pool']],null])
    assert.throws(()=>combineMusic([],invalid),/invalid_program/);
  let reads=0;
  await assert.rejects(acceptMusic(AN,()=>++reads===1,preview,file,[]),/changed_account/);
  docs.write({id:file.id,op:'rename',title:'Changed.fm.json',rev:file.rev});
  await assert.rejects(acceptMusic(AN,yes,preview,file,[]),/file_changed/);
  const textOnly=await saveCopy(W,prepareCopy({title:'No sound',parts:[{text:'OK',score:''}]}),'Silent');
  await assert.rejects(collectMusic(AN,yes,textOnly),/no_music/);
  const shared=musicCopy('霧中合聽',preview.keys);
  const snapshot=await saveCopy(W,shared.copy,shared.name);
  assert.deepEqual(await readProgram(W,snapshot),{title:'霧中合聽',parts:[
    {text:'',score:'paper'},{text:'',score:'signal'}]});
  retire();
  await assert.rejects(collectMusic(AN,yes,snapshot),/profile_changed/);
});
test('album uses the record order, ignores playback-only changes and rejects stale favourites',async()=>{
  const likes=['garden','sunrise','pool'];
  let rev=1,live=true;
  const AN={api:async(path,...extra)=>{
    assert.equal(path,'/api/an/fm/album');
    assert.equal(extra.length,0);
    return {v:1,rev,likes,point:{track:'rain',ms:16000}};
  }};
  const now=()=>live;
  const first=await collectMusic(AN,now);
  assert.deepEqual(first,{keys:['sunrise','pool','garden'],repeated:0,onlyText:0});
  rev++;
  assert.deepEqual(await acceptMusic(AN,now,first,null,['pool']),['pool','sunrise','garden']);
  likes.push('garden');
  await assert.rejects(collectMusic(AN,now),/invalid_album/);
  likes.splice(-2);
  await assert.rejects(acceptMusic(AN,now,first,null,[]),/album_changed/);
  likes.length=0;
  await assert.rejects(collectMusic(AN,now),/empty_album/);
  live=false;
  await assert.rejects(collectMusic(AN,now),/changed_account/);
});
