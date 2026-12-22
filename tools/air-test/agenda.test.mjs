import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AirSession,readAgenda} from '../../os/air/session.mjs';
import {agenda,lobby} from '../../os/air/views.mjs';
const now=new Date().toISOString();
const record={id:'future',name:'<img>',number:'9007199254740993',title:'<&>',role:'asked',overlap:true,
  due:'2034-07-15T20:15:00.000Z',presenter:'人名'};
const one={v:1,filter:'asked',me:'peer',more:false,items:[record],now};
const start={rooms:[],shows:[],now};
const first={v:1,me:'peer',now,filter:'all',more:true,items:Array.from({length:12},(_,i)=>({...record,
  id:'p'+i,number:String(9007199254740993n+BigInt(i))}))};
function setup(request){
  const s=new AirSession({
    session:()=>({id:'account'}),listen:()=>()=>{},ready:async()=>({state:'ok',me:{id:'peer'}}),rpc:request
  },()=>true,()=>{});
  s.resume();return s;
}
test('Keep only approved agenda fields. No host, ticket, invitation key or roster can be used from the calendar',()=>{
  const data=readAgenda({...one,items:[{...record,key:'never',secret:'private',host:true}]},'peer','asked');
  assert.deepEqual(data,{more:false,items:[record]});
  const html=agenda({appointments:data,agenda:{filter:'asked',stack:[]},time:()=>Date.parse(now)}).html;
  assert.match(html,/&lt;img&gt;/);assert.match(html,/同一分鐘另有已排定的節目/);
  assert.doesNotMatch(html,/<img>|never|data-act="(shift-yes|calendar|desk|agendaMove)"/);
  for(const patch of [{v:2},{me:'other'},{filter:'ready'},{items:[record,record]},{more:true},{items:null},
    ...[{due:'bad'},{number:3},{number:'1,000'},{id:''},{role:'ready'},{overlap:1},{title:null}].map(p=>({items:[{...record,...p}]}))]
    )assert.throws(()=>readAgenda({...one,...patch},'peer','asked'),/NET/);
  assert.doesNotMatch(lobby({lobby:start}).html,/data-act="agenda"/);
  assert.match(lobby({lobby:{...start,agenda:1}}).html,/data-act="agenda"/);
});
test('Use the last timestamp plus exact sequence number for the next page. Clear metadata on retirement',async()=>{
  const seen=[];
  const s=setup((name,arg)=>{
    seen.push([name,arg]);
    if(name==='air_list')return {...start,agenda:1};
    if(name==='air_agenda')return arg.p_filter==='asked'?one:arg.p_number?{...first,items:[record],more:false}:first;
    if(name==='air_state')return {id:'future',me:'peer',now,cursor:'a',feed:[]};
    assert.fail(name);
  });
  try{
    await s.open(null,'original-room',129);
    assert.throws(()=>s.schedule('unknown'),/LINK_AIR_STALE/);
    await s.schedule('all');
    assert.equal(s.appointments.items.length,12);
    await s.schedule('all','next');
    assert.deepEqual(seen.at(-1),['air_agenda',{p_me:'peer',p_filter:'all',p_due:record.due,p_number:'9007199254741004'}]);
    assert.equal(s.agenda.stack.length,1);
    await s.open('future',s.room,s.before,s.agenda);
    assert.equal(s.appointments,null);
    assert.equal(s.show.id,'future');
    await s.open(null,s.room,s.before,s.agenda);
    assert.equal(s.agenda.stack.length,1);assert.equal(s.appointments.items[0].id,'future');
    await s.schedule('all','prev');assert.equal(s.agenda.stack.length,0);
    await s.schedule('asked');assert.equal(s.appointments.items.length,1);
    assert.throws(()=>s.schedule('asked','next'),/LINK_AIR_STALE/);
    assert.equal(s.room,'original-room');assert.equal(s.before,129);
  }finally{s.close();}
  assert.equal(s.agenda,null);assert.equal(s.appointments,null);
});
test('A delayed schedule cannot overwrite a room. A failed refresh drops all previous rows',async()=>{
  let held,mode='late';
  const s=setup(name=>{
    if(name==='air_list')return {...start,agenda:1};
    if(mode==='late')return new Promise(r=>held=r);
    if(mode==='offline')throw Object.assign(Error('NET'),{code:'NET'});
    return one;
  });
  try{
    await s.open();
    const waiting=s.schedule('asked');
    await new Promise(r=>setImmediate(r));
    await s.open(null,'room');held(one);
    await assert.rejects(waiting,/RETIRED/);
    assert.equal(s.appointments,null);assert.equal(s.room,'room');
    mode='fresh';await s.schedule('asked');
    assert.equal(s.appointments.items[0].id,'future');
    mode='offline';await assert.rejects(s.refresh(),/NET/);
    assert.equal(s.appointments,null);
  }finally{s.close();}
});
