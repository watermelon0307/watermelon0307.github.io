import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import '../../yw-files.js';
import '../../yw-stage.js';

const line=(role='',text='星光')=>({role,text,feeling:'think'});
function story() {
  return {format:YWStage.format,roles:[{id:'A',name:'微光',part:'守燈人'},{id:'B',name:'遠航',part:'舊友'}],
    scenes:[
      {id:'a',title:'燈塔',set:'coast',lines:[line('A'),line('B')],exit:'choose',
        choices:[{caption:'留下',to:'b'},{caption:'繼續',to:'c'}]},
      {id:'b',title:'早安',set:'station',lines:[line()],exit:'end',choices:[]},
      {id:'c',title:'遠方',set:'sky',lines:[line()],exit:'next',choices:[]}]};
}
const casting={role:'A',cid:'secret-role',name:'private-name',created:1,look:'a'.repeat(32)};
function fixture(t) {
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  const db={
    get:(q,...args)=>raw.prepare(q).get(...args),all:(q,...args)=>raw.prepare(q).all(...args),
    run:(q,...args)=>raw.prepare(q).run(...args),
    tx(fn){raw.exec('BEGIN');try{const result=fn();raw.exec('COMMIT');return result;}catch(e){raw.exec('ROLLBACK');throw e;}}
  };
  const state={time:1,live:true,save:0,endings:[],guest:{name:casting.name,createdAt:1}};
  const host={db,current:()=>state.live,now:()=>state.time++,changed:()=>state.save++};
  const files=YWFiles.open(host);
  const open=()=>YWStage.open({...host,files,guest:id=>id===casting.cid?state.guest:null,
    finished:(...args)=>state.endings.push(args)});
  const play=open();
  const request={id:randomUUID(),title:'白夜',rev:0,version:0,script:story(),cast:[{...casting}]};
  const step=(row,action,choice)=>({action,choice,rev:row.rev,version:row.position.version,key:randomUUID()});
  return {db,state,files,play,request,open,step};
}
test('strict, portable and finite graph, no role data tolerated',()=>{
  assert.deepEqual(YWStage.script(JSON.stringify(story()),true),story());
  for(const [f,message] of [
    [s=>s.roles[0].cid='untrusted','bad_script'],[s=>s.scenes[0].set='https://example.invalid','bad_script'],
    [s=>s.scenes[0].lines[0].feeling='other','bad_script'],[s=>s.scenes[0].lines[0].role='void','role_missing'],
    [s=>s.roles[0].id='B','bad_script'],[s=>s.scenes[1].choices.push({caption:'改',to:'a'}),'bad_script'],
    [s=>s.scenes[1].lines[0].text='x'.repeat(601),'bad_script'],[s=>s.scenes[1].title='A\u202eB','bad_script'],
    [s=>s.scenes[2].id='a','bad_script'],[s=>s.roles[0].name=' 遠航 ','role_name'],
    [s=>s.scenes[0].choices[0].to='z','bad_choice'],[s=>s.scenes[0].choices[0].to='a','loop'],
    [s=>s.scenes[0].choices[0].to='c','unreachable'],[s=>s.scenes[0].choices.pop(),'bad_choice'],
    [s=>s.scenes[0].lines[0].text='\n','empty_scene'],[s=>s.scenes[0].choices[1].caption='留下','bad_choice']
  ]){
    const d=story();f(d);assert.equal(YWStage.ready(d),message);
  }
  assert.throws(()=>YWStage.script(' '.repeat(131073)),/too_large/);
  const maxed=story();
  maxed.scenes=Array.from({length:6},(_,i)=>({...maxed.scenes[2],id:'s'+i,lines:Array.from({length:48},()=>line())}));
  assert.equal(YWStage.ready(maxed),'max_lines');
  maxed.scenes.pop();
  assert.equal(YWStage.ready(maxed),null);
});
test('unpublished draft, version conflicts, portable revisions and actor revocation',t=>{
  const {play,files,state,request,open,step}=fixture(t);
  const {id}=request;
  request.script.scenes[0].lines[0].text='';
  assert.throws(()=>files.write({...request,kind:'stage',op:'create',text:'hack'}),/invalid_file/);
  const row=play.save(request);
  assert.equal(row.issue,'empty_scene');
  assert.throws(()=>play.step(id,step(row,'start')),/empty_scene/);
  assert.equal(play.save(request).rev,1);
  assert.equal(state.save,1);
  assert.doesNotMatch(files.read(id).body,/secret-role|private-name|aaaaaa/);
  const valid={...request,rev:1,script:story()};
  assert.equal(play.save(valid).rev,2);
  assert.throws(()=>play.save({...valid,title:'同時編輯'}),/file_changed/);
  assert.equal(play.save(valid).rev,2);
  assert.equal(files.read(id).history.length,1);
  assert.equal(JSON.parse(files.read(id,1).body).scenes[0].lines[0].text,'');
  assert.throws(()=>files.write({op:'edit',id,rev:2,text:'raw'}),/read_only/);
  assert.throws(()=>files.write({op:'revert',id,rev:2,at:1}),/read_only/);
  state.guest={...state.guest,createdAt:2};
  assert.deepEqual(open().read(id).cast,[]);
  assert.equal(open().read(id).missing,1);
  assert.throws(()=>play.save({...valid,rev:2,version:1}),/role_permission/);
  state.live=false;
  assert.throws(()=>play.read(id),/profile_changed/);
  assert.throws(()=>play.step(id,step(row,'start')),/profile_changed/);
});
test('server ordered progress, duplicate ACKs, two outcomes, explicit resets',t=>{
  const {play,state,request,open,step}=fixture(t);
  let row=play.save(request);
  const {id}=row;
  function advance(action,choice) {
    const before=step(row,action,choice);
    const res=play.step(id,before);
    const duplicate=open().step(id,before);
    assert.equal(duplicate.duplicate,true);
    assert.deepEqual(duplicate.position,res.position);
    assert.throws(()=>play.step(id,{...before,key:randomUUID()}),/position_changed/);
    row=open().read(id);
  }
  assert.throws(()=>play.step(id,step(row,'next')),/position_changed/);
  advance('start');
  assert.throws(()=>play.step(id,step(row,'start')),/confirm_required/);
  assert.throws(()=>play.step(id,step(row,'choose',0)),/bad_choice/);
  advance('next');
  assert.throws(()=>play.step(id,step(row,'next')),/bad_choice/);
  assert.throws(()=>play.step(id,step(row,'choose',-1)),/bad_choice/);
  advance('choose',0);
  assert.deepEqual(row.position.path,[0,1]);
  advance('next');
  assert.equal(state.endings.length,1);
  assert.throws(()=>play.step(id,step(row,'next')),/position_changed/);
  advance('start');advance('next');advance('choose',1);advance('next');
  assert.deepEqual(state.endings,[[id,1,4],[id,1,8]]);
  assert.deepEqual(row.position.endings,[1,2]);
  const edit={...request,rev:1,version:8,script:story()};
  edit.script.scenes[1].title='晴日';
  assert.throws(()=>play.save({...edit,version:1}),/position_changed/);
  assert.throws(()=>play.save(edit),/confirm_required/);
  const re=play.save({...edit,reset:true});
  assert.equal(re.position.version,9);
  assert.equal(re.position.started,false);
  assert.throws(()=>play.step(id,step(row,'start')),/file_changed/);
});
test('sidecar transaction rolls back on conflicts, shares file lifecycle and purge',t=>{
  const {files,play,request,db,step}=fixture(t);
  const row=play.save(request);
  const {id}=row;
  const dir=files.write({op:'create',id:randomUUID(),title:'舞台',kind:'folder'});
  assert.throws(()=>play.save({...request,rev:1,title:'舞台',cast:[]}),/name_conflict/);
  assert.equal(play.read(id).cast.length,1);
  assert.equal(play.read(id).position.version,0);
  assert.ok(!files.visible(dir.id,'stage.saved'));
  const moved=files.write({op:'move',id,rev:row.rev,parent:dir.id});
  assert.equal(files.listing({stage:true}).items[0].id,id);
  files.write({op:'trash',id:dir.id,rev:dir.rev});
  assert.throws(()=>play.read(id),/missing_file/);
  assert.throws(()=>play.step(id,step(row,'start')),/missing_file/);
  assert.equal(files.listing({stage:true}).items.length,0);
  files.write({op:'restore',id:dir.id,rev:dir.rev+1});
  assert.equal(play.read(id).cast.length,1);
  files.write({op:'trash',id,rev:moved.rev});
  files.write({op:'purge',id,rev:moved.rev+1,confirm:request.title});
  assert.equal(db.get('SELECT count(*) n FROM os_stage').n,0);
});

const art={id:'local-illustration',mt:310,hash:'b'.repeat(64)};
const look=[{...YWStage.visual('a'),art,light:'cyan',air:'leaves',sound:'breeze'}];
test('portable visual editions retain decisions and direction but leave private album links, slots and casting behind',()=>{
  const valid=story(),json=JSON.stringify(YWStage.portable(valid,look));
  assert(!/local-illustration|private-name|secret-role|slots|[b]{64}/.test(json));
  assert.deepEqual(YWStage.unpack(json),{script:valid,visual:[{...look[0],art:null}]});
  assert.deepEqual(YWStage.unpack(JSON.stringify(valid)),{script:valid,visual:[]});
  for(const x of [{...look[0],air:'url(...)'},{...look[0],id:'unknown'},{...look[0],href:'remote'},
    {...look[0],art:{...art,id:'https://host'}},{...look[0],art:{...art,hash:'short'}}]){
    assert.throws(()=>YWStage.directions(valid,[x]));
  }
  assert.throws(()=>YWStage.directions(valid,[...look,...look]));
  assert.throws(()=>YWStage.unpack({...JSON.parse(json),visual:look}),/private_art/);
  assert.throws(()=>YWStage.unpack({...JSON.parse(json),cast:[casting]}),/bad_script/);
  assert.throws(()=>YWStage.unpack(' '.repeat(YWStage.maxEdition+1)),/too_large/);
});
test('reading slots checkpoint only reached scenes, require review and carry endings across branches',t=>{
  const {play,files,state,request,open,step}=fixture(t),{id}=request;
  let row=play.save({...request,visual:look});
  const act=(action,rest={})=>{
    const body={...step(row,action),...rest};
    Object.assign(row,play.step(id,body));
    assert(play.step(id,body).duplicate);
    assert.throws(()=>play.step(id,{...body,key:randomUUID()}),/position_changed/);
    const latest=open().read(id);
    assert.deepEqual(latest.position,row.position);
    assert.deepEqual(latest.slots,row.slots);
    return latest;
  };
  assert.deepEqual(row.visual,look);
  assert(!JSON.stringify(play.festival(id)).includes(art.id));
  assert(!files.read(id).body.includes(art.id));
  const mark={slot:2,name:'最後一班車'};
  assert.throws(()=>play.step(id,{...step(row,'mark'),...mark}),/position_changed/);
  act('start');act('next');act('mark',{...mark,path:[2],line:1648});
  assert.deepEqual(row.slots[0].path,[0]);assert.equal(row.slots[0].line,1);
  assert.throws(()=>play.step(id,{...step(row,'mark'),...mark}),/confirm_required/);
  act('mark',{...mark,confirm:true});
  for(const [a,rest] of [['mark',{...mark,slot:-1}],['erase',{slot:6}],['recall',{slot:3}]])
    assert.throws(()=>play.step(id,{...step(row,a),...rest}),/bad_slot/);
  assert.throws(()=>play.step(id,{...step(row,'mark'),...mark,name:'x'.repeat(33)}),/bad_script/);
  act('choose',{choice:0});act('next');
  assert(row.position.finished);
  assert.throws(()=>play.step(id,{...step(row,'recall'),slot:2}),/confirm_required/);
  act('recall',{slot:2,confirm:true});
  assert.equal(row.position.finished,false);assert.deepEqual(row.position.endings,[1]);
  act('choose',{choice:1});act('next');
  assert.deepEqual(row.position.endings,[1,2]);
  assert.throws(()=>play.step(id,{...step(row,'erase'),slot:2}),/confirm_required/);
  act('erase',{slot:2,confirm:true});assert.deepEqual(row.slots,[]);
  assert.equal(state.endings.length,2);
  state.live=false;
  assert.throws(()=>play.step(id,{...step(row,'recall'),slot:2,confirm:true}),/profile_changed/);
});
test('direction edits preserve progress. Revision, capacity, deletion and older clients fail closed',t=>{
  const {play,files,request,db,step}=fixture(t),{id}=request;
  let row=play.save(request);
  assert.equal(db.get('SELECT count(*) n FROM os_stage_story').n,0);
  Object.assign(row,play.step(id,step(row,'start')));
  Object.assign(row,play.step(id,{...step(row,'mark'),slot:0,name:'開頭'}));
  const arg={...request,visual:look,rev:1,version:row.position.version};
  const saved=play.save(arg);
  assert.equal(saved.rev,2);
  assert.equal(play.save(arg).rev,2);
  assert(saved.position.started);assert.deepEqual(saved.slots,row.slots);
  assert.equal(files.listing().bytes,db.get('SELECT size FROM os_stage_story').size+files.read(id).size);
  assert.throws(()=>play.save({...arg,visual:[]}),/position_changed|file_changed/);
  const next={...arg,rev:2,version:saved.position.version,script:story()};
  next.script.scenes[1].title='別的故事';
  assert.throws(()=>play.save(next),/confirm_required/);
  assert.throws(()=>play.save({...next,visual:undefined,reset:true}),/book_changed/);
  db.run('UPDATE os_documents SET size=? WHERE id=?',16*1024*1024,id);
  assert.throws(()=>play.save({...next,reset:true}),/out_of_space/);
  assert.deepEqual(play.read(id),saved);
  db.run('UPDATE os_documents SET size=? WHERE id=?',JSON.stringify(row.script).length,id);
  const edit=play.save({...next,reset:true});
  assert.deepEqual(edit.slots,[]);assert(!edit.position.started);
  files.write({op:'rename',id,rev:3,title:'新名字'});
  assert.deepEqual(play.read(id).visual,look);
  files.write({op:'trash',id,rev:4});
  assert.throws(()=>play.read(id),/missing_file/);
  files.write({op:'restore',id,rev:5});
  assert.deepEqual(play.read(id).visual,look);
  files.commitScript({id,title:'舊客戶端',rev:6,text:JSON.stringify(story())},()=>true);
  const stale=play.read(id);
  assert(stale.detached);assert.deepEqual(stale.visual,[]);
  assert.throws(()=>play.festival(request.id,true),/book_changed/);
  assert.throws(()=>play.save({...request,rev:7,version:stale.position.version}),/book_changed/);
  const ok=play.save({...request,rev:7,version:stale.position.version,resetBook:true});
  assert.equal(ok.rev,8);assert(!ok.detached);
  const latest=play.save({...request,rev:8,version:ok.position.version,visual:look});
  files.write({op:'trash',id,rev:latest.rev});
  files.write({op:'purge',id,rev:latest.rev+1,confirm:latest.title});
  assert.equal(db.get('SELECT count(*) n FROM os_stage_story').n,0);
});

test('converging routes keep the actual transcript, even two slots on the same line',async t=>{
  const {structure,connector}=await import('../../os/stage/routes.mjs');
  const {play,request,step}=fixture(t);
  const {scenes}=request.script;
  scenes[1].exit='choose';
  scenes[1].choices=[{caption:'回信',to:'shared'},{caption:'告別',to:'c'}];
  scenes.push({id:'shared',title:'匯合',set:'coast',lines:[line('B')],exit:'end',choices:[]});
  const g=structure(scenes);
  assert.deepEqual(g.nodes.map(v=>v.level),[0,1,2,3]);
  assert.equal(g.ends,1);
  for(const node of g.nodes)for(const to of node.edges)assert(!/NaN/.test(connector(node,g.nodes[to])));
  const row=play.save(request);
  const run=(action,extra={})=>Object.assign(row,play.step(row.id,{...step(row,action),...extra}));
  for(const slot of [0,1]){
    run('start',{reset:true});run('next');run('choose',{choice:slot});
    if(!slot)run('choose',{choice:0});else run('next');
    run('mark',{slot,name:'終站'});
  }
  for(const slot of [0,1,0]){
    run('recall',{slot,confirm:true});
    assert.deepEqual(row.position.path,slot?[0,2,3]:[0,1,3]);
    assert.equal(row.position.scene,3);
  }
  scenes[1].choices[0].to='a';scenes[1].choices[1].to='';
  const loop=structure(scenes);
  assert.equal(loop.nodes[0].sort,false);
  assert.equal(loop.nodes[3].reachable,true);
  assert(loop.nodes.every(x=>Number.isFinite(x.y)));
});

test('the illustrated cast is a closed enum, validated against script roles on both sides',t=>{
  const {play,request}=fixture(t),actor={role:'A',figure:'cat'};
  const style={...YWStage.visual('a'),figures:[actor]};
  const row=play.save({...request,visual:[style]});
  assert.deepEqual(row.cast,[casting]);assert.deepEqual(row.visual,[style]);
  const portable=YWStage.portable(row.script,row.visual);
  assert.deepEqual(YWStage.unpack(JSON.stringify(portable)).visual,[style]);
  for(const figures of [[{...actor,role:'missing'}],[actor,actor],[{...actor,figure:'constructor'}],
    [{...actor,src:'other'}],[null],[{...actor,figure:{}}],null]){
    const visual=[{...style,figures}];
    assert.throws(()=>YWStage.unpack({...portable,visual}));
    assert.throws(()=>play.save({...request,rev:1,visual}));
    assert.deepEqual(play.read(row.id).visual,[style]);
  }
  const legacy={...style,frame:'left'};delete legacy.figures;
  assert.deepEqual(YWStage.directions(row.script,[legacy])[0].figures,[]);
});
test('every sample translation is a new, self-contained three-ending script',async t=>{
  const {sample}=await import('../../os/stage/sample.mjs');
  const titles=new Set(),cues=new Set();
  t.after(()=>delete globalThis.WarmthI18n);
  for(const lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    globalThis.WarmthI18n={lang:()=>lang};
    const {script,visual,title}=sample();
    assert.equal(script.scenes.filter(x=>x.exit==='end').length,3);
    const book=YWStage.unpack(YWStage.portable(script,visual));
    assert.equal(book.visual.length,5);assert.equal(book.script.roles.length,2);
    assert.equal(book.script.scenes[0].choices.length,2);
    assert(!book.visual.some(x=>x.art));
    titles.add(title);cues.add(script.scenes[0].lines[0].text);
  }
  assert.equal(titles.size,5);assert.equal(cues.size,5);
});
test('ambient audio stays quiet, bounded, cancelable even while sound output is suspended',async t=>{
  const {track,sound}=await import('../../os/stage/ambience.mjs');
  for(const kind of ['shower','surf','breeze','chimes']){
    const data=track(kind,22050);
    assert.equal(data.length,12*22050);
    assert(data.every(n=>Math.abs(n)<.121));
    assert(data.some(n=>Math.abs(n)>.02));
    assert(Math.abs(data[0])<.0005&&Math.abs(data.at(-1))<.0005);
  }
  let closed=0;
  globalThis.AudioContext=class{
    state='suspended';
    resume(){return new Promise(()=>{});}
    close(){closed++;this.state='closed';}
  };
  t.after(()=>delete globalThis.AudioContext);
  const ambient=sound(()=>true);
  const pending=ambient.toggle('breeze');
  ambient.stop();assert.equal(await pending,false);
  assert(!ambient.playing);assert.equal(closed,1);
  await assert.rejects(ambient.toggle('surf'),/no_sound/);
  assert(!ambient.playing);assert.equal(closed,2);
});

test('a full-length book can be reimported with eight illustrated actors on all forty scenes',()=>{
  const roles=Array.from({length:8},(_,i)=>({id:'x'.repeat(62)+i,name:'Role'+i,part:''}));
  const scenes=Array.from({length:40},(_,i)=>({id:'s'.repeat(62)+String(i).padStart(2,'0'),title:'Scene'+i,set:'sky',
    lines:Array.from({length:6},()=>line('', 'A')),exit:'next',choices:[]}));
  const script={format:YWStage.format,roles,scenes};
  const length=x=>new TextEncoder().encode(JSON.stringify(x)).length;
  let remaining=YWStage.max.bytes-length(script);
  for(const sc of scenes)for(const cue of sc.lines){
    const add=Math.min(599,remaining);
    cue.text+='a'.repeat(add);
    remaining-=add;
  }
  assert.equal(remaining,0);
  const visual=scenes.map(s=>({...YWStage.visual(s.id),
    figures:roles.map(r=>({role:r.id,figure:'station'}))}));
  const edition=YWStage.portable(script,visual);
  assert(length(edition)>160*1024);
  assert.deepEqual(YWStage.unpack(JSON.stringify(edition)),{script,visual});
});

test('an explicit production shares only built-ins and keeps private reference IDs, photos, roles and bookmarks on this device',t=>{
  const {play,request,state}=fixture(t);
  const art={id:'hidden_backdrop',hash:'d'.repeat(64),mt:100};
  const original={...YWStage.visual('a'),art,air:'rain',light:'warm',sound:'chimes',frame:'left',
    figures:[{role:'B',figure:'post'}]};
  play.save({...request,visual:[original]});
  const plain=play.festival(request.id);
  assert.deepEqual(plain.script,YWStage.projection(request.script));
  const film=play.festival(request.id,true),c=film.script.cues;
  assert.deepEqual(c.s1,{air:'rain',light:'warm',frame:'left',sound:'chimes',tone:'glass',figures:{r1:'none',r2:'post'}});
  assert.deepEqual(c.s3.figures,{r1:'none',r2:'none'});
  assert.doesNotMatch(JSON.stringify(film),/private-name|secret-role|守燈人|舊友|hidden_backdrop|ddddd|cast|slots|position|art":\{/);
  const data=YWStage.splitProduction(JSON.parse(JSON.stringify(film.script)));
  assert.deepEqual(data.script,plain.script);
  assert.deepEqual(data.visual,[{...original,id:'s1',art:null,figures:[{role:'r2',figure:'post'}]}]);
  const copy=play.save({...request,...data,id:randomUUID(),cast:[],title:'另存的作品'});
  assert.deepEqual(play.festival(copy.id,true).script,film.script);
  assert.deepEqual(play.read(request.id).visual,[original]);
  assert.equal(play.read(request.id).cast[0].cid,casting.cid);
  state.live=false;
  assert.throws(()=>play.festival(request.id,true),/profile_changed/);
});
test('sharing, receiving or replaying directions cannot introduce another role, scene, private file, URL or extra key',()=>{
  const film=YWStage.production(story(),[]);
  for(const change of [
    d=>delete d.cues.s1,d=>d.cues.s1.air=null,d=>d.cues.s2.light='https://example.invalid',
    d=>d.cues.s2.figures.r3='cat',d=>delete d.cues.s1.figures.r1,d=>d.cues.s3.figures.r1='guest_id',
    d=>d.cues.s2.art=null,d=>d.cues.s1.sound='clip.mp3',d=>d.cues.s1.tone='glow',
    d=>d.cues.s1.frame=[],d=>d.cues.s1.figures.r1=null,d=>d.cues.s1.foo='private',
    d=>d.cues.s4=d.cues.s2,d=>d.roles[0].part='notes',d=>d.roles[0].cid='character',
    d=>d.cues.s1.figures=JSON.parse('{"r1":"none","r2":"none","__proto__":"none"}')
  ]){
    const bad=structuredClone(film);change(bad);
    assert.throws(()=>YWStage.splitProduction(bad));
  }
  assert.deepEqual(YWStage.splitProduction(film).visual,[]);
  const solo=story();solo.roles=[];solo.scenes[0].lines=[line()];
  const silent=YWStage.production(solo,[{...YWStage.visual('b'),sound:'chimes'}]);
  assert.deepEqual(silent.cues.s2.figures,{});
  assert.equal(YWStage.splitProduction(silent).visual[0].sound,'chimes');
});
