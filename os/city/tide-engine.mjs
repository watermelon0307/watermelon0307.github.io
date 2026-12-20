import {valid,near as mainland} from './grid.mjs';
import {near,free,trace,pier,pins,sailing} from './tide-grid.mjs';
import {jobs,correct,active,atGoal} from './tide-work.mjs';
import {hhmm} from './jobs.mjs';

const shape=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const count=n=>valid(n,Number.MAX_SAFE_INTEGER);
const check=(ok,code='invalid_coast',status=400)=>{
  if(!ok)throw Object.assign(new Error(code),{status});
};
export const phases=['低潮','漲潮','滿潮','退潮'];
const ticks=6,segment=180*ticks;
export function tide(clock){
  const at=clock+8*60*ticks;
  const phase=Math.floor(at/segment)%4;
  const remaining=segment-at%segment;
  return {phase,remaining,next:hhmm(Math.floor((at+remaining)/ticks))};
}
export function until(clock,phase){
  const now=tide(clock);
  const delta=(phase-now.phase+4)%4;
  return delta?now.remaining+(delta-1)*segment:0;
}
export const stamp=clock=>({day:1+Math.floor((clock+2880)/8640),time:hhmm(480+Math.floor(clock/6))});

// A scheduled launch every quarter hour. Boarding advances only the virtual
// world clock. Leaving the page does not spend time or abandon any project.
export function timetable(clock,from,to){
  const interval=15*ticks,start=clock+2880;
  const minute=from*5;
  const wait=(minute*ticks+interval-start%interval)%interval;
  const duration=(6+Math.abs(from-to)*8)*ticks;
  return {depart:hhmm(Math.floor((start+wait)/6)),arrive:hhmm(Math.floor((start+wait+duration)/6)),ticks:wait+duration};
}

export const initial=()=>({v:1,away:false,at:pier(0).at,steps:0,sails:0,seen:[0],done:[],task:null,notes:[]});
export function good(s,clock){
  if(!shape(s,['v','away','at','steps','sails','seen','done','task','notes'])||s.v!==1||!count(clock)||
    typeof s.away!=='boolean'||!free(s.at)||!count(s.steps)||s.steps>clock||!count(s.sails)||s.sails>clock)return false;
  if(!Array.isArray(s.seen)||s.seen.length>pins.length||!s.seen.every(n=>valid(n,pins.length-1))||s.seen[0]!==0||
    new Set(s.seen).size!==s.seen.length||near(s.at)&&!s.seen.includes(near(s.at).id)||!s.away&&near(s.at)?.kind!==0)return false;
  const log=(rows,n,validate)=>Array.isArray(rows)&&rows.length<=n&&rows.every((r,i)=>
    shape(r,['id','at'])&&valid(r.id,n-1)&&valid(r.at,clock)&&(i===0||rows[i-1].at<r.at)&&validate(r))&&
    new Set(rows.map(r=>r.id)).size===rows.length;
  if(!log(s.done,jobs.length,r=>{
    const job=jobs[r.id];
    return s.seen.includes(job.source.id)&&s.seen.includes(job.target.id)&&tide(r.at).phase===job.phase;
  }))return false;
  if(!log(s.notes,12,r=>s.seen.includes(watch[r.id].pin.id)&&tide(r.at).phase===watch[r.id].phase))return false;
  return s.task===null||!!(shape(s.task,['id','started'])&&valid(s.task.id,jobs.length-1)&&
    typeof s.task.started==='boolean'&&!s.done.some(x=>x.id===s.task.id)&&
    (!s.task.started||s.seen.includes(jobs[s.task.id].source.id)));
}

// Four recurring wildlife observations per island. These are authored field
// notes, deliberately separate from private chat history and journal prose.
const board=[
  [2,'潮池邊有一串米粒大的泡泡。潮花蟹側身鑽進石縫，留下兩行腳印。'],
  [1,'潮水順著木尺向上爬。白色浪線剛碰到第三顆銅釘。'],
  [7,'燕鷗把小魚叼回岩棚。高處傳來幼鳥短促的回應。'],
  [4,'霧笛響過兩聲，岩壁下的深色水痕露了出來。'],
  [2,'跳石魚用鰭撐住身體，在濕潤的泥灘上留下一道淺痕。'],
  [1,'一片鏡葉樹的葉子隨水旋轉，銀色的葉背翻了三次。'],
  [7,'青花亭下只剩幾顆石頭露出水面。紅帆鷺在最細的那顆上站穩。'],
  [5,'水退後，岸邊的陶土分出深淺兩層，底下的一層還閃著光。'],
  [2,'橙尾蝶落在沙地的小水窪邊，翅膀開合得很慢。'],
  [4,'風車轉了半圈，蘆葦也跟著朝東低頭。'],
  [7,'高處看得見一整片水光，葦笛鳥的歌從草叢裡一段段接上。'],
  [1,'燈心蜻蜓懸停在水溝上方，水面映出另外四片翅膀。']
];
export const watch=board.map(([kind,text],id)=>({id,pin:pins[Math.floor(id/4)*8+kind],phase:id%4,text}));

export function advance(c,s,op,p){
  check(good(s,c.clock),'newer_coast',409);
  const current=near(s.at),phase=tide(c.clock).phase,job=active(s);
  const land=at=>{
    s.at=at;
    const pin=near(at);
    if(pin&&!s.seen.includes(pin.id))s.seen.push(pin.id);
  };
  const isProject=()=>shape(p,['id'])&&valid(p.id,jobs.length-1);
  const requireJob=()=>check(job&&job.id===p.id,'city_task',409);
  const timeFor=n=>check(phase===n,'tide_time',409);
  check(s.away===(op!=='tide-embark'),'version_changed',409);
  switch(op){
    case 'tide-embark': {
      check(shape(p,['confirm'])&&p.confirm===true);
      check(mainland(c.at)?.kind===0,'city_platform',409);
      s.away=true;c.clock+=90;
      break;
    }
    case 'tide-return': {
      check(shape(p,['confirm'])&&p.confirm===true);
      check(current?.kind===0,'city_platform',409);
      s.away=false;c.clock+=90;
      break;
    }
    case 'tide-walk': {
      check(shape(p,['moves']));
      const path=trace(s.at,p.moves);
      check(path,'city_route');
      for(const at of path)land(at);
      s.steps+=p.moves.length;c.clock+=p.moves.length;
      break;
    }
    case 'tide-ride': {
      check(shape(p,['area'])&&valid(p.area,2));
      check(current?.kind===0&&sailing(current.area,p.area),'city_platform',409);
      c.clock+=timetable(c.clock,current.area,p.area).ticks;s.sails++;
      land(pier(p.area).at);break;
    }
    case 'tide-wait': {
      check(shape(p,['phase'])&&valid(p.phase,3)&&phase!==p.phase);
      c.clock+=until(c.clock,p.phase);
      break;
    }
    case 'tide-accept': {
      check(isProject());
      check(!s.task&&!s.done.some(x=>x.id===p.id),'city_task',409);
      s.task={id:p.id,started:false};break;
    }
    case 'tide-drop': {
      check(isProject());requireJob();
      s.task=null;break;
    }
    case 'tide-start': {
      check(isProject());requireJob();
      check(!s.task.started&&current===job.source,'city_task',409);
      s.task.started=true;c.clock+=36;break;
    }
    case 'tide-complete': {
      check(shape(p,['id','answer']));requireJob();
      check(s.task.started&&atGoal(s,job),'city_task',409);
      timeFor(job.phase);
      check(correct(job,p.answer),'city_answer');
      s.done.push({id:p.id,at:c.clock});s.task=null;c.clock+=150;break;
    }
    case 'tide-note': {
      check(shape(p,['id','confirm'])&&p.confirm===true&&valid(p.id,watch.length-1));
      const note=watch[p.id];
      check(current===note.pin&&!s.notes.some(r=>r.id===p.id),'tide_watch',409);
      timeFor(note.phase);
      s.notes.push({id:p.id,at:c.clock});c.clock+=24;break;
    }
    default:check(false);
  }
  check(good(s,c.clock));
  return {};
}
