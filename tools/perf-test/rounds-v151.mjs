// Produce a deterministic list of individual local benchmark commands.
// Run each from the indicated app tree. Both trees must use identical tools.
// LOGDIR is a fresh absolute directory. Record every run, including slow ones.
import {pathToFileURL} from 'node:url';

const controls='SOAK_LIBRARY=1 SOAK_OPENS=500 SOAK_SECONDS=0 SOAK_NESTED=1 SOAK_SETTLE=1 SOAK_DETAIL=1';
const trace='SOAK_CONTROLS=1';
const chat='ROOM_CASE=display DISPLAY_COUNT=50';
const notes='NOTE_PROBE=1 NOTE_COUNT=1000';
const stream='PERF_ONLY=stream-load FLOW_STORAGE=1 FLOW_TOUCH=1 FLOW_TRACE=1 PERF_CPU=4';
const groups=[
  // ABBA, BAAB and repeats. Timings have different start and stop events.
  ['desktop',1,'SOAK',controls+' '+trace,'soak.e2e'],
  ['mobile',1,'SOAK',controls+' '+trace+' SOAK_TOUCH=1','soak.e2e'],
  ['window',1,'SOAK',controls,'soak.e2e'],
  ['click1',2,'ROOM',chat+' DISPLAY_TOUCH=0 PERF_CPU=1','chat-recovery.e2e'],
  ['click4',2,'ROOM',chat+' DISPLAY_TOUCH=0 PERF_CPU=4','chat-recovery.e2e'],
  ['touch1',2,'ROOM',chat+' DISPLAY_TOUCH=1 PERF_CPU=1','chat-recovery.e2e'],
  ['touch4',2,'ROOM',chat+' DISPLAY_TOUCH=1 PERF_CPU=4','chat-recovery.e2e'],
  ['flow',2,'PERF',stream,'perf'],
  ['tab',1,'TAB','TAB_PROBE=50','tab-swap.e2e'],
  ['notes390',5,'NOTE',notes+' NOTE_WIDTH=390','notes-pages.e2e'],
  ['notes1280',5,'NOTE',notes+' NOTE_WIDTH=1280','notes-pages.e2e'],
  ['album',3,'ALBUM','ALBUM_PROBE=1 ALBUM_COUNT=10000','album-index.e2e'],
  ['soak',0,'SOAK','SOAK_SECONDS=7200 SOAK_OPENS=600 SOAK_NESTED=1 SOAK_SETTLE=1 SOAK_DETAIL=1','soak.e2e']
];
export function rounds(){
  const list=[];
  for(const [i,[group,repeat,prefix,settings,script]] of groups.entries()){
    const sequence=repeat?Array.from({length:repeat},(_,j)=>(i+j)%2?'baab':'abba').join(''):'ab';
    const seen={a:0,b:0};
    for(const side of sequence){
      const version=side==='a'?'before':'after';
      const name=[group,version,++seen[side]].join('-');
      const command=settings+' '+prefix+'_OUT="$LOGDIR/'+name+'.json" node tools/perf-test/'+script+'.mjs';
      list.push({name,group,version,command});
    }
  }
  return list;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const wanted=new Set(process.argv.slice(2));
  const list=rounds();
  for(const group of wanted)if(!list.some(job=>job.group===group))throw Error('Unknown group '+group);
  for(const {group,version,command,name} of list){
    if(!wanted.size||wanted.has(group))console.log([version,name,command].join('\t'));
  }
}
