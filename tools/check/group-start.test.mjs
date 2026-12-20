import assert from 'node:assert/strict';
import {groupStart,firstSettings,dialogueKey,recastSettings,casting,sharedHistory,roomTies,speakerTies} from '../../os/group-turns.mjs';

const members=['one','two','three'];
const input={operationId:'start_user_1234',owner:'profile',title:'月台',members,opening:'two',
  setup:{type:'story',theme:'night',speakMode:'story',rules:'  先問站名 ',world:'午夜起霧',
    tags:['試車','試車',''],sharedMemory:false,activity:{enabled:true,time:'07:30'}},
  relations:[{a:'one',b:'two',text:'月台同事'}]};
const start=groupStart(input);
assert.equal(start.opening,'two');
assert.equal(start.settings.rules,'先問站名');
assert.deepEqual(start.settings.tags,['試車']);
assert.equal(start.settings.world,'午夜起霧');
const people=members.map(name=>({name}));
const at=new Date(2026,11,21,7,30);
const settings=time=>firstSettings(start,'group',people,'車站',Date.now(),time);
assert.equal(settings(at).activity.lastDay,at.toDateString());
assert.equal(settings(new Date(at-1)).activity.lastDay,'');
assert.equal(settings(new Date(+at+1)).activity.lastDay,at.toDateString());
assert.deepEqual(settings(at).groupMemory,[]);
assert.equal(start.settings.activity.lastDay,undefined);
const quiet=groupStart({members});
assert.equal(quiet.opening,'');
const s=firstSettings(quiet,'another',people,'車站',+at,at);
assert.equal(s.activity.enabled,false);
assert.equal(s.groupMemory.length,1);
assert.match(s.number,/^\d{8}$/);
assert.equal(s.groupMemory[0].src,'system');
assert.equal(s.groupMemory[0].at,+at);
const key=opts=>dialogueKey(quiet.title,members,{...s,...opts});
for(const change of [{world:'new'},{rules:'new'},{muted:members},{nicknames:{two:'r'}},{speakMode:'mention'},
  {sharedMemory:false},{roles:{one:'admin'}},{groupMemory:[]},{myNick:'group leader'}])
  assert.notEqual(key(),key(change));
for(const change of [{turnIdx:2},{background:'cloud'},{pinned:true},{dnd:true}])assert.equal(key(),key(change));
assert.equal(key({sharedMemory:false}),key({groupMemory:[],sharedMemory:false}));
for(const change of [
  {members:[]},{members:['one','one']},{members:[null,'three']},{members:Array.from({length:13},(_,i)=>String(i))},
  {expected:[]},{expected:[null,null,null]},{members:['x y','two']},{members:['abc\n','two']},{title:123},{opening:'ghost'},{operationId:'short'},
  {opening:'one',operationId:undefined},{settings:{}},{force:true},{owner:[] ,members:null},
  {relations:[{a:'one',b:'other',text:'friend'}]},{relations:[{a:'one',b:'one',text:'friend'}]},
  {relations:[...input.relations,{a:'two',b:'one',text:'x'}]},{relations:[{a:'one',b:'two',text:''}]}
])assert.throws(()=>groupStart({...input,...change}),{status:400});
for(const setup of [
  {speakMode:'turns'},{speakMode:'mention'},{speakMode:'new'},{activity:{enabled:true,time:'24:12'}},
  {activity:{enabled:true,time:'23:60'}},{activity:{lastDay:'new'}},{intro:'x'.repeat(161)},{rules:'x'.repeat(301)},
  {tags:[{}]},{theme:'none'},{avatar:{image:'https://example.invalid/photo'}},{avatar:{image:'/uploads/..'}},
  {avatar:{emoji:'x',image:'/uploads/ok'}},{groupMemory:[]},{sharedMemory:'false'},{roles:{two:'admin'}},
  {type:'secret',privacy:'all'},{world:'\u202E',type:'story'}
])assert.throws(()=>groupStart({...input,setup}),{status:400});
assert.equal(groupStart({...input,setup:{speakMode:'turns'},opening:'one'}).opening,'one');
assert.equal(groupStart({...input,setup:{type:'private',world:'PRIVATE'}}).settings.world,'');
assert.equal(groupStart({...input,setup:{avatar:{image:'/uploads/P1-2.png'}}}).settings.avatar.image,'/uploads/P1-2.png');
console.log('Creation, validation, role selection, dialogue consistency and scheduling passed.');

const room={members,settings:{...s,nicknames:{one:'一',two:'貳'},muted:['one'],titles:{two:'甲'},roles:{two:'admin'},turnIdx:1,
  groupMemory:[{at:90,text:'old'},{at:92,mid:'m',src:'message'}, {text:'undated'}]}};
const moved=['one','three','four'];
const cast=casting(members,{ifMembers:members,members:moved});
assert.deepEqual(cast,{same:false,added:['four'],left:['two']});
assert.equal(casting(moved,{ifMembers:members,members:moved}).same,true);
assert.throws(()=>casting(members,{ifMembers:moved,members:['one','two']}),{status:409});
for(const set of [['one'],['one','one'],['one',false],3,['one',null]])
  assert.throws(()=>casting(members,{members:set}),{status:400});
const updated=recastSettings(room,moved,cast.added,30,100,'異動');
assert.deepEqual(updated.roles,{});
assert.deepEqual(updated.nicknames,{one:'一'});
assert.deepEqual(updated.titles,{});
assert.equal(updated.turnIdx,0);
assert.equal(updated.groupMemory.length,4);
assert.equal(room.settings.groupMemory.length,3);
const current={members:moved,settings:updated};
assert.equal(sharedHistory(current,['three','one']),current);
const views=sharedHistory(current,['three','four']);
assert.equal(views.settings.sealAt,30);
assert.deepEqual(views.settings.groupMemory,[{at:92,mid:'m',src:'message'}]);
const again=recastSettings(current,[...moved,'five'],['five'],50,150,'加入');
again.groupMemory.push({at:160,text:'after'});
const bag={settings:{...again,sealAt:48}};
assert.equal(sharedHistory(bag,['four']).settings.sealAt,48);
assert.equal(sharedHistory(bag,['four','five']).settings.sealAt,50);
assert.equal(sharedHistory(bag,['five','one']).settings.groupMemory.at(-1).text,'after');
assert(again.groupMemory.some(x=>x.text==='old'));
assert.deepEqual(recastSettings({settings:{sharedMemory:false},members},moved,cast.added,30,100,'新增').groupMemory,undefined);
console.log('Past content floors per audience and stale roster guards passed.');

const brief={from:'one',to:'two',relation:'  同組的攝影師 ',address:' 阿晴 '};
const notes=roomTies([brief,{from:'one',to:'user',address:'領隊'},
  {from:'two',to:'one',relation:'隊友'}],members);
const prior=[{id:'two',name:'舊名稱',description:'舊交情'}];
const cards=speakerTies(notes,'one',prior,new Set(members),id=>'角色'+id);
assert.deepEqual(cards.owner,{from:'one',to:'user',relation:'',address:'領隊'});
assert.equal(cards.relations[0].description,'同組的攝影師，只對角色two稱呼「阿晴」');
assert.equal(speakerTies(notes,'two',[],new Set(members),id=>id).relations[0].description,'隊友');
assert.deepEqual(speakerTies(notes,'three',[],new Set(members),id=>id),{owner:null,relations:[]});
assert.deepEqual(speakerTies(notes,'one',prior,new Set(moved),id=>id).relations,[]);
assert.equal(prior[0].description,'舊交情');
for(const raw of [null,{},[{},{}],[brief,brief],[{...brief,from:'user'}],[{...brief,to:'other'}],
  [{...brief,to:'one'}],[{...brief,relation:'',address:''}],[{...brief,address:'錯誤【標頭】'}],
  [{...brief,relation:'文字\n冒名'}],[{...brief,meta:1}],[{...brief,address:'a'.repeat(25)}]])
  assert.throws(()=>roomTies(raw,members),{status:400});
const updatedTies=recastSettings({members,settings:{roomTies:notes}},moved,cast.added,101,102,'換人');
assert.deepEqual(updatedTies.roomTies,[cards.owner]);
assert.notEqual(key(),key({roomTies:notes}));
console.log('Group-local addresses are directional. Room changes do not mutate existing relationships.');
