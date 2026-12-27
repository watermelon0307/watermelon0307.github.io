import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import '../../yw-files.js';
import '../../yw-widgets.js';

const core=globalThis.YWDeskWidgets;
const key='core.widgets.v1';
const item=(kind,size='m')=>({kind,size});
const layout=(items,revision=0,desk='d1')=>({op:'layout',desk,revision,items});
const grant=(source,revision=0,enable=true,desk='d1')=>({op:'display',desk,revision,source,before:!enable,enable,confirm:enable});

function fixture(t){
  const raw=new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE todos(id,title,due_at,note,created_at,done_at);');
  t.after(()=>raw.close());
  const db={
    get:(q,...args)=>raw.prepare(q).get(...args),all:(q,...args)=>raw.prepare(q).all(...args),
    run:(q,...args)=>raw.prepare(q).run(...args),
    tx(fn){raw.exec('BEGIN');try{const r=fn();raw.exec('COMMIT');return r;}catch(e){raw.exec('ROLLBACK');throw e;}},
    getSetting(k,def){
      const row=db.get('SELECT value FROM settings WHERE key=?',k);
      return row?JSON.parse(row.value):def;
    },
    setSetting(k,v){db.run('INSERT OR REPLACE INTO settings VALUES(?,?)',k,JSON.stringify(v));}
  };
  const store=new Map(),state={active:'d1',owner:'local',time:40,activeProfile:true,alerts:0};
  const host={db,
    desks:()=>({owner:state.owner,active:state.active,desks:[{id:'d1',name:'Work'},{id:'d2',name:'Read'}]}),
    now:()=>++state.time,current:()=>state.activeProfile,changed:()=>state.alerts++,
    storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    calendar:()=>({items:[],total:0}),receipt:()=>null
  };
  const files=YWFiles.open(host);
  host.files=()=>files;
  return {...core.open(host),reopen:()=>core.open(host),store,state,db,host,files,
    add:(title,kind='text',parent='',text='')=>files.write({op:'create',id:randomUUID(),title,kind,parent,text})};
}

test('all 59,049 full layouts on 2, 3 and 4 columns stay ordered, bounded and non-overlapping',()=>{
  let count=0;
  for(let i=0;i<3**core.kinds.length;i++){
    const items=core.kinds.map((k,n)=>item(k,core.sizes[Math.floor(i/3**n)%3]));
    for(const columns of [2,3,4]){
      const packed=core.pack(items,columns);
      assert.deepEqual(packed.map(b=>b.kind),core.kinds);
      const taken=new Set();let last=-1;
      for(const {x,y,w,h} of packed){
        const pos=y*columns+x;
        assert.ok(x>=0&&x+w<=columns&&pos>last);
        for(let a=0;a<w;a++)for(let b=0;b<h;b++){
          const cell=pos+a+b*columns;
          assert.ok(!taken.has(cell));taken.add(cell);
        }
        last=pos;
      }
      count++;
    }
  }
  assert.equal(count,59049);
  assert.deepEqual(core.pack([],2),[]);
  assert.throws(()=>core.pack(core.defaults(),1),/invalid_widget/);
});

test('empty layouts persist, version mismatches and hostile fields leave both desks intact',t=>{
  const f=fixture(t);
  const first=f.read();
  assert.deepEqual(first.board.items,core.defaults());
  assert.equal(f.db.getSetting(key),undefined);
  for(const v of [
    [item('tasks'),item('tasks')],[item('__proto__')],{kind:'tasks',size:'s'},
    [...core.kinds.map(k=>item(k)),item('other')],[item('agenda',Infinity)],
    [{...item('files'),query:'select id from todos'}],[{...item('files'),title:'future'}]
  ])assert.throws(()=>f.write(layout(v)),/invalid_widget/);
  assert.throws(()=>f.write({...layout([]),permission:true}),/invalid_widget/);
  assert.throws(()=>f.write(layout([],0,'d3')),/desk_changed/);
  assert.equal(f.db.getSetting(key),undefined);
  f.write(layout([]));f.write(layout([],1));
  assert.deepEqual(f.read().board,{id:'d1',revision:1,items:[]});
  assert.throws(()=>f.write(layout([item('month')])),/board_changed/);
  const desk=f.write(layout([item('clock')],0,'d2')).board;
  assert.deepEqual(f.reopen().read('d2').board,desk);
  assert.equal(f.reopen().read().board.items.length,0);
  f.state.activeProfile=false;
  assert.throws(()=>f.read(),/profile_changed/);
  assert.throws(()=>f.write(layout([item('clock')],1)),/profile_changed/);
});

test('unrecognized, overfull, duplicate or malformed saved versions are not rewritten',t=>{
  const f=fixture(t);
  const one={id:'d1',revision:1,items:[]};
  for(const s of [null,{version:2,boards:[one]},{version:1,boards:[one,one]},
    {version:1,boards:[{...one,extra:'newer'}]},
    {version:1,boards:[{...one,items:[item('future')]}]}]){
    f.db.setSetting(key,s);
    assert.throws(()=>f.write(layout([])),/unsupported_board/);
    assert.deepEqual(f.db.getSetting(key),s);
  }
  const full={version:1,boards:Array.from({length:64},(_,i)=>({...one,id:'retired'+i}))};
  f.db.setSetting(key,full);
  assert.throws(()=>f.write(layout([])),/board_capacity/);
  assert.deepEqual(f.db.getSetting(key),full);
  f.db.run('UPDATE settings SET value=? WHERE key=?','{"partial":',key);
  assert.throws(()=>f.write(layout([])),/unsupported_board/);
  assert.equal(f.db.get('SELECT value FROM settings WHERE key=?',key).value,'{"partial":');
});


test('independent changes merge and only an explicitly accepted draft can be saved',t=>{
  const f=fixture(t)
  const clock=item('clock','s'),month=item('month','s'),tasks=item('tasks'),agenda=item('agenda')
  const file=item('files'),stage=item('stage')
  const base=f.read('d1').board
  assert.deepEqual(base.items,[clock,month,agenda,tasks])
  f.write(grant('tasks'))
  const mine=[month,clock,agenda,item('tasks','l'),file]
  const saved=[clock,item('month','m'),tasks,agenda,stage]
  const frozen=structuredClone([base.items,mine,saved])
  const latest=f.write(layout(saved)).board
  const alerts=f.state.alerts
  const plan=core.combine(base.items,mine,saved)
  assert.deepEqual(plan,{items:[item('month','m'),clock,item('tasks','l'),agenda,stage,file],conflicts:[],order:false})
  assert.deepEqual([base.items,mine,saved],frozen)
  assert.equal(f.state.alerts,alerts)
  assert.deepEqual(f.read('d1').board,latest)
  const accept={...layout(plan.items,latest.revision),before:latest.items}
  assert.throws(()=>f.write({...accept,before:mine}),/board_changed/)
  assert.throws(()=>f.write({...accept,before:undefined}),/invalid_widget/)
  assert.throws(()=>f.write({...accept,enable:true}),/invalid_widget/)
  assert.deepEqual(f.read().board,latest)
  const first=f.write(accept)
  assert.deepEqual(first.data,{})
  assert.equal(first.allowed.tasks,true)
  assert.equal(first.allowed.files,false)
  assert.equal(first.allowed.stage,false)
  assert.deepEqual(f.reopen().read().board,{id:'d1',revision:2,items:plan.items})
  assert.throws(()=>f.write(accept),/board_changed/)
  assert.equal(f.state.alerts,alerts+1)
  assert.equal(f.read('d2').board.revision,0)
  assert.equal(f.store.size,1)
})

test('size, removal, position and new-card conflicts stay undecided until resolved individually',()=>{
  const a=item('clock'),b=item('agenda'),c=item('tasks'),d=item('files')
  const left=[b,item('clock','s'),item('files','s')],right=[item('clock','l'),item('tasks','s'),d]
  const base=[a,b,c]
  const result=core.combine(base,left,right)
  assert.deepEqual(result.conflicts.map(x=>x.kind),['clock','tasks','agenda','files'])
  assert.deepEqual(result.conflicts.find(x=>x.kind==='agenda'),{kind:'agenda',draft:'m',saved:null})
  assert.equal(result.items,null)
  const picks={clock:'draft',tasks:'saved',agenda:'saved'}
  assert.equal(core.combine(base,left,right,picks).items,null)
  assert.deepEqual(core.combine(base,left,right,{...picks,files:'draft'}).items,
    [item('clock','s'),item('tasks','s'),item('files','s')])
  for(const name of ['draft','saved']){
    const choices=Object.fromEntries(result.conflicts.map(x=>[x.kind,name]))
    assert.deepEqual(core.combine(base,left,right,choices).items,name==='draft'?left:right)
  }
  assert.deepEqual(core.combine([a,b],[b],[a]).items,[])
  assert.deepEqual(core.combine([a,b],[a,b,c],[a,b,d]).items,[a,b,d,c])
  assert.deepEqual(core.combine([a,b,c],[a,c],[a,c]).items,[a,c])
  assert.deepEqual(core.combine([],[],[]).items,[])
  for(const bad of [[],null,{size:'draft'},{clock:'resize'},{order:'unknown'},JSON.parse('{"__proto__":"draft"}')])
    assert.throws(()=>core.combine([],[],[],bad),/invalid_widget/)
  assert.throws(()=>core.combine([a,a],[],[]),/invalid_widget/)
  assert.throws(()=>core.combine([],[{...a,body:'private'}],[]),/invalid_widget/)
})
test('crossed moves, incompatible insertions and stable orders',()=>{
  const a=item('clock'),b=item('month'),c=item('tasks'),d=item('files')
  const orig=[a,b,c],mine=[b,a,c,d],latest=[a,c,b]
  const conflict=core.combine(orig,mine,latest)
  assert.equal(conflict.items,null)
  assert.equal(conflict.order,true)
  assert.deepEqual(core.combine(orig,mine,latest,{order:'draft'}).items,mine)
  assert.deepEqual(core.combine(orig,mine,latest,{order:'saved'}).items,[...latest,d])
  assert.equal(core.combine([], [a,b],[b,a]).order,true)
  function all(items){
    return [[],...items.flatMap(x=>all(items.filter(y=>x!==y)).map(tail=>[x,...tail]))]
  }
  const variants=all([a,b,c,d])
  for(const original of variants)for(const changed of variants){
    assert.deepEqual(core.combine(original,changed,original).items,changed)
    assert.deepEqual(core.combine(original,original,changed).items,changed)
    assert.deepEqual(core.combine(original,changed,changed).items,changed)
  }
})

test('explicit grants are account, desk and device specific, with compare-on-write and fail-closed storage',t=>{
  const f=fixture(t);
  f.db.run('INSERT INTO todos VALUES(?,?,?,?,?,?)','A','Private',22,'body',20,null);
  f.db.run('INSERT INTO todos VALUES(?,?,?,?,?,?)','B','Already done',23,'body',20,21);
  assert.deepEqual(f.read('d1',true).data,{});
  assert.throws(()=>f.write({...grant('tasks'),confirm:false}),/confirm_required/);
  assert.throws(()=>f.write(grant('stage')),/invalid_widget/);
  assert.throws(()=>f.write(grant('tasks',0,true,'d2')),/desk_changed/);
  assert.throws(()=>f.write(grant('constructor')),/invalid_widget/);
  assert.throws(()=>f.write({...grant('agenda'),enable:'yes'}),/invalid_widget/);
  assert.throws(()=>f.write({...grant('agenda'),before:0}),/board_changed/);
  f.write(grant('tasks'));f.write(grant('shortcut'));
  assert.ok([...f.store.keys()].every(k=>k.startsWith('warmth.local.widget-view.v1.')));
  assert.deepEqual(f.read().data,{});
  assert.deepEqual(f.read('d1',true).data.tasks,{total:1,items:[{title:'Private',at:22}]});
  assert.equal(f.read().shortcut,true);
  f.state.active='d2';
  assert.deepEqual(f.read('d1',true).data,{});assert.equal(f.read().shortcut,false);
  f.state.active='d1';f.state.owner='other';
  assert.deepEqual(f.read('d1',true).data,{});assert.equal(f.read().shortcut,false);
  f.state.owner='local';
  assert.throws(()=>f.write(grant('tasks')),/board_changed/);
  const data=f.write(layout(core.defaults().reverse()));
  assert.equal(data.board.revision,1);
  assert.ok(!JSON.stringify(f.db.getSetting(key)).includes('Private'));
  assert.throws(()=>f.write(grant('agenda')),/board_changed/);
  f.write(grant('tasks',0,false));
  assert.deepEqual(f.read('d1',true).data,{});
  assert.throws(()=>f.write(grant('tasks',0,false)),/board_changed/);
  f.host.storage.setItem=()=>{};
  assert.throws(()=>f.write(grant('tasks',1)),/storage_failed/);
  f.host.storage.getItem=()=>{throw Error('denied');};
  assert.equal(f.read().shortcut,false);
  assert.deepEqual(f.read('d1',true).data,{});
});

test('file previews isolate scripts, campaigns, folders and text, with immediate parent trash filtering',t=>{
  const f=fixture(t);
  const root=f.add('contains','folder'),folder=f.add('more','folder',root.id);
  const secret='not-even-in-json';
  const a=f.add('personal','text',folder.id,secret);
  const b=f.add('public-campaign','table','',secret);
  const s=f.files.commitScript({id:randomUUID(),title:'Cast',text:secret,rev:0},()=>{});
  f.write(layout([item('files'),item('table'),item('stage')]));
  for(const k of ['files','table','stage'])f.write(grant(k,1));
  const snapshot=f.read('d1',true);
  assert.ok(!JSON.stringify(snapshot).includes(secret));
  assert.deepEqual(snapshot.data,{
    files:{items:[{title:a.title,at:a.updated}]},table:{items:[{title:b.title,at:b.updated}]},
    stage:{items:[{title:s.title,at:s.updated}]}
  });
  const gone=f.files.write({op:'trash',id:root.id,rev:root.rev});
  assert.deepEqual(f.read('d1',true).data.files.items,[]);
  assert.equal(f.read('d1',true).data.table.items.length,1);
  f.files.write({op:'restore',id:gone.id,rev:gone.rev});
  assert.equal(f.read('d1',true).data.files.items.length,1);
  assert.throws(()=>f.files.recentTitles('folder'),/invalid_file/);
  for(let i=0;i<6;i++)f.add('new '+i);
  assert.deepEqual(f.read('d1',true).data.files.items.map(x=>x.title),['new 5','new 4','new 3','new 2']);
});

test('only selected sources are read, receipts can disappear, failure never serves a stale preview',t=>{
  const f=fixture(t);
  let queries=0;
  const info={title:'Private',src:'todo',note:'secret',at:2};
  f.host.calendar=()=>{queries++;return {items:[info,{...info,src:'event',title:'Meet'}],total:1};};
  f.host.receipt=()=>({topic:'world.visit',at:41,trace:'secret'});
  f.write(layout([item('agenda'),item('receipts')]));
  f.read('d1',true);assert.equal(queries,0);
  f.write(grant('agenda',1));f.write(grant('receipts',1));f.read('d1',false);assert.equal(queries,0);
  const result=f.read('d1',true);
  assert.equal(queries,1);
  assert.deepEqual(result.data,{agenda:{items:[{title:'Meet',at:2,allDay:false}],total:1},receipts:{last:{topic:'world.visit',at:41}}});
  f.host.calendar=()=>{throw Error('secret');};
  f.host.receipt=()=>null;
  assert.deepEqual(f.read('d1',true).data,{agenda:{error:true},receipts:{last:null}});
  f.host.calendar=()=>{f.store.clear();return {items:[info],total:1};};
  assert.deepEqual(f.read('d1',true).data,{});
  f.write(grant('agenda',1));
  f.host.calendar=()=>{f.state.active='d2';return {items:[info],total:1};};
  assert.throws(()=>f.read('d1',true),/desk_changed/);
  f.state.active='d1';
  f.host.calendar=()=>{f.state.activeProfile=false;return {items:[info],total:1};};
  assert.throws(()=>f.read('d1',true),/profile_changed/);
});

test('wallet card holds shortcut actions only and cannot grant a finance data scope',t=>{
  const f=fixture(t);
  const entries=[item('money','l')];
  f.write(layout(entries));
  assert.deepEqual(f.read('d1',true).board.items,entries);
  assert.deepEqual(f.read('d1',true).data,{});
  assert.equal(core.scopes.includes('money'),false);
  assert.throws(()=>f.write(grant('money',1)),/invalid_widget/);
  assert.deepEqual(f.db.getSetting(key).boards[0].items,entries);
});
