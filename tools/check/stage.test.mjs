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
