import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exportTargets,deliverFile} from '../../os/agenda-sheet.mjs';
import {calendarExport,legacyTaskFile} from '../../os/agenda-export.mjs';
import {calendarFile,eventFile} from '../../os/flow/calendar-file.mjs';

const now=Date.parse('2027-03-14T09:00Z');
const at=Date.parse('2027-03-14T10:00Z');
const sha=text=>createHash('sha256').update(text).digest('hex');
const task={title:'一包草稿紙',id:'td_private_id',revision:'1'.repeat(64),note:'個人備註',dueAt:at};
const week={from:'2027-03-14',to:'2027-03-20'};
const one={task:task.id,revision:task.revision};
const ymd=d=>d.toISOString().slice(0,10);
const env=rows=>({owner:'sample-private-owner',hash:sha,epoch:[0,0],task:id=>id===task.id?task:null,
  now:()=>new Date(now),ymd,date:s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&ymd(new Date(s))===s?new Date(s):null,
  calendar:()=>({items:rows,tz:'UTC'})});
const preview=(app,scope=week)=>calendarExport(app,{...scope,action:'preview'});
const file=(app,items,scope=week,options={})=>calendarExport(app,{...scope,action:'file',keys:items.map(t=>t.key),...options}).text;
const status=n=>err=>err.status===n;
const unfold=text=>text.replace(/\r\n /g,'');
const id=text=>unfold(text).match(/^UID:(.*)$/m)?.[1];
const base={id:'todo:'+task.id,src:'todo',title:task.title,at,note:task.note};
const eve={id:'event:trip',src:'event',title:'沿河散步',at:Date.parse('2027-03-14T23:30Z'),end:Date.parse('2027-03-15T01:30Z'),
 event:{origin:'club',answer:'yes',ver:3}};
const carry={...eve,id:eve.id+':continued',at:Date.parse('2027-03-15T00:00Z'),event:{...eve.event,continued:true,startsAt:eve.at}};

test('single saved version, private by default, explicit note/alarm and stable opaque identifier',()=>{
  const app=env([base]);
  const {items}=preview(app,one);
  assert.equal(items.length,1);
  const out=file(app,items,one);
  assert.equal(legacyTaskFile(app,task.id).text,out);
  assert.equal(id(out),id(file(app,preview(app).items)));
  assert.match(out,/CLASS:PRIVATE/);
  assert.match(out,/DTSTART:20270314T100000Z\r\nDTEND:20270314T103000Z/);
  assert.doesNotMatch(JSON.stringify(items)+out,/sample-private|td_private|個人備註|DESCRIPTION|VALARM|ATTENDEE|URL:|METHOD|ORGANIZER|(?:\/api\/)/);
  const notes=file(app,items,one,{note:true});
  assert.match(notes,/DESCRIPTION:個人備註/);
  assert.doesNotMatch(notes,/VALARM/);
  assert.match(file(app,items,one,{alarm:true}),/TRIGGER:-PT30M/);
  assert.doesNotMatch(file(app,items,one,{alarm:true}),/個人備註/);
  const other={...app,owner:'different'};
  assert.notEqual(id(out),id(file(other,preview(other,one).items,one)));
  assert.throws(()=>file(other,items,one),status(409));
  assert.throws(()=>file({...app,epoch:[0,1]},items,one),status(409));
  for(const patch of [{dueAt:null},{doneAt:now}]){
    assert.throws(()=>legacyTaskFile({...app,task:()=>({...task,...patch})},task.id),status(422));
  }
  assert.throws(()=>preview({...app,task:()=>null},one),status(404));
  assert.throws(()=>preview(app,{...one,revision:'3'.repeat(64)}),status(409));
});

test('midnight carry is one real time span, private schedules and unconfirmed events cannot be exported',()=>{
  const inactive=['maybe','no','stale',''].map(answer=>({...eve,event:{...eve.event,answer},id:'event:q'+answer}));
  const events=[eve,carry,...inactive,{...base,src:'schedule'},{...base,src:'date'},{...base,done:true},
    {...base,src:'reminder',state:'failed'}];
  const app=env(events),{items}=preview(app);
  assert.equal(items.length,1);
  const out=file(app,items);
  assert.equal(out,file(env([carry]),items));
  assert.equal(out.split('BEGIN:VEVENT').length,2);
  assert.match(out,/DTSTART:20270314T233000Z\r\nDTEND:20270315T013000Z/);
  for(const changed of [[],[{...eve,event:{...eve.event,ver:4}}],[{...eve,title:'更名'}],[{...eve,at:at+30000}],inactive])
    assert.throws(()=>file(env(changed),items),status(409));
  assert.throws(()=>file(app,items,{...week,to:week.from}),status(409));
  assert.throws(()=>file(app,items,week,{alarm:true}),status(400));
});

test('date-only and offset times are represented without device timezone leakage',()=>{
  const app=env([{...base,id:'birthday:me',src:'birthday',allDay:true,at:Date.parse('2027-03-14Z'),end:Date.parse('2027-03-15Z')}]);
  const output=file(app,preview(app).items);
  assert.match(output,/DTSTART;VALUE=DATE:20270314\r\nDTEND;VALUE=DATE:20270315/);
  assert.doesNotMatch(output,/VALARM/);
  const workflow=eventFile({title:'日文會話',offset:0,minutes:45,start:'2027-04-01T12:10+05:45',note:'private',alarm:true},{timestamp:now});
  assert.match(workflow.text,/DTSTART:20270401T062500Z/);
  assert.doesNotMatch(workflow.text,/private|VALARM|DESCRIPTION/);
});

test('strict scope and explicit unique selection, no client supplied text or invalid dates',()=>{
  const app=env([base]);
  const batch=preview(app).items;
  for(const patch of [null,[],false,{action:'preview',from:'2027-02-29',to:'2027-03-02'},
      {action:'preview',from:'2027-03-13',to:week.to},{action:'preview',...one,to:week.to},
      {action:'file',...week,keys:[]},{action:'preview',...week,src:'schedule'},
      {action:'preview',...week,alarm:false},{action:'file',...one,keys:[batch[0].key],note:'yes'}])
    assert.throws(()=>calendarExport(app,patch),status(400));
  assert.throws(()=>file(app,batch,week,{title:'注入'}),status(400));
  assert.throws(()=>file(app,[...batch,...batch]),status(400));
  assert.throws(()=>file(app,batch,one),status(409));
  const large=env(Array.from({length:51},(_,i)=>({...base,id:'u'+i})));
  assert.throws(()=>file(large,preview(large).items),status(400));
  assert.equal(calendarExport(large,{action:'file',...week,keys:preview(large).items.slice(0,50).map(t=>t.key)}).count,50);
  assert.throws(()=>preview({...app,calendar:()=>({next:'more',items:[base]})}),status(422));
});

test('literal notes, safe property boundaries, unique UIDs, CRLF, UTF-8 line folding',()=>{
  const event={title:'☺️ 🌙 '.repeat(30)+'\\,文;字',start:at,end:at+1800000,uid:'u',
    note:'一\\二,三;四\rATTENDEE:private\r\nBEGIN:VALARM\nURL:http://example.invalid\u0000\u2028END:VEVENT'};
  const text=calendarFile([event],now,true);
  assert(!/(?:^|\n)(?:ATTENDEE|BEGIN:VALARM|URL:)/m.test(text));
  assert.equal(text.match(/^END:VEVENT$/gm).length,1);
  assert(unfold(text).includes('一\\\\二\\,三\\;四\\nATTENDEE:private'));
  assert.doesNotMatch(text.replaceAll('\r\n',''),/[\r\n\u0000]/);
  for(const line of text.split('\r\n'))assert(Buffer.byteLength(line)<=75);
  assert.equal(Buffer.from(text).toString(),text);
  assert.throws(()=>calendarFile([event,event],now,true));
  assert.throws(()=>calendarFile([{...event,uid:'bad\ruser'}],now,true));
  assert.throws(()=>calendarFile([{...event,end:at}],now,true));
});

// Only adapter contracts run here. No device permissions or real sharing.
test('Capacitor share uses only its own cache path, cancels cleanly and checks the owner after a write',async()=>{
  const writes=[],shared=[],deleted=[],timers=[];
  let live=true,scenario='';
  const fs={
    async writeFile(opts){
      writes.push(opts);
      if(scenario==='switched')live=false;
      if(scenario==='disk')throw Error('no space left');
      return {uri:'file:///cache/'+opts.path};
    },
    async deleteFile(input){deleted.push(input);},
  };
  const share={async share(opts){shared.push(opts);if(scenario==='cancel')throw Error('user cancelled');}};
  const native={isNativePlatform:()=>true,Plugins:{Filesystem:fs}};
  const win={crypto,top:{Capacitor:native,setTimeout:(fn,ms)=>timers.push({fn,ms})}};
  assert.deepEqual(exportTargets(win),[]);
  native.Plugins.Share=share;
  const [target]=exportTargets(win);
  const current=()=>live;
  const run=()=>deliverFile(win,target,'餘溫','warmth-task.ics',current);
  assert.match(await run(),/系統選單/);
  assert.equal(writes.length,1);
  assert.equal(writes[0].encoding,'utf8');
  assert.equal(writes[0].directory,'CACHE');
  assert.equal(writes[0].data,'餘溫');
  assert.match(writes[0].path,/^warmth-\d+-\d+-\d+\.ics$/);
  assert.deepEqual(shared[0].files,['file:///cache/'+writes[0].path]);
  assert.equal(timers.length,1);
  assert.equal(timers[0].ms,300000);
  assert.equal(deleted.length,0);
  for(scenario of ['cancel','disk','switched']){
    if(scenario==='switched')await run();
    else await assert.rejects(run(),scenario==='disk'?/space/:/cancel/);
    assert.deepEqual(deleted.at(-1),{path:writes.at(-1).path,directory:'CACHE'});
  }
  await run();
  assert.equal(timers.length,1);
  assert.equal(shared.length,2);
  assert.equal(writes.length,4);
  assert.equal(deleted.length,3);
  await timers[0].fn();
  assert.equal(deleted.length,4);
  assert.equal(new Set(deleted.map(d=>d.path)).size,4);
  assert.deepEqual(deleted.at(-1),{path:writes[0].path,directory:'CACHE'});
});

test('Web Share requires file support, cancellation never falls through to download, blob URLs are released',async()=>{
  const downloads=[],timers=[],revoked=[],files=[];
  const win={top:{},Blob,File,navigator:{},
    setTimeout:fn=>timers.push(fn),
    URL:{createObjectURL:b=>{files.push(b);return 'blob:tmp';},revokeObjectURL:v=>revoked.push(v)},
    document:{body:{append:a=>assert(a.hidden)},createElement:()=>({
      click(){downloads.push([this.download,this.href]);},remove(){this.removed=true;},download:'',
    })}};
  assert.deepEqual(exportTargets(win).map(t=>t.kind),['browser']);
  win.navigator.share=async ({files})=>{
    assert.equal(files.length,1);
    assert.equal(files[0].name,'trip.ics');
    assert.equal(files[0].type,'text/calendar');
    assert.equal(await files[0].text(),'行程');
    throw new DOMException('cancel','AbortError');
  };
  win.navigator.canShare=()=>true;
  const [download,share]=exportTargets(win);
  const give=(target,current=true)=>deliverFile(win,target,'行程','trip.ics',()=>current);
  await assert.rejects(give(share),{name:'AbortError'});
  win.navigator.canShare=()=>false;
  await assert.rejects(give(share),/support/);
  await give(download,false);
  assert.equal(downloads.length+timers.length+files.length,0);
  assert.match(await give(download),/下載/);
  assert.deepEqual(downloads,[['trip.ics','blob:tmp']]);
  assert.match(files[0].type,/text\/calendar/);
  assert.equal(await files[0].text(),'行程');
  assert.equal(revoked.length,0);
  timers[0]();
  assert.deepEqual(revoked,['blob:tmp']);
});
