import {areas,pins,near,free,trace,service,valid,point,zone} from './grid.mjs';
import {jobs,correct,hhmm} from './jobs.mjs';
export * as tides from './tide-engine.mjs';

const shape=(o,names)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));
const vector=(a,size)=>Array.isArray(a)&&a.length<=size&&Array.from(a).every(v=>valid(v,size-1))&&new Set(a).size===a.length;
const number=n=>Number.isSafeInteger(n)&&n>=0;
function check(ok,code='invalid_coast',status=400){
  if(!ok)throw Object.assign(new Error(code),{status});
}
export const tones=['#fbe1c2','#ecc092','#c28d64','#966545','#6c4435','#482f27'];
export const shades=['#302435','#754233','#d1a16b','#ede1ca','#446c83','#d16a7a','#8670b6','#378378'];
export const cloth=['#17657b','#bb544f','#694794','#288268','#da842e','#4168c8','#d586a6','#374353'];
export const decorations=['無配件','圓眼鏡','雀斑','星形髮夾'];
// Colour, hair style/colour, eye type, spacing, eye height, face width,
// expression, accessory, coat palette, headwear, bag colour and eye colour.
export const traits=[tones.length,5,shades.length,4,5,5,5,4,decorations.length,cloth.length,4,cloth.length,shades.length];
export const appearance=face=>Array.isArray(face)&&face.length===traits.length&&traits.every((n,i)=>valid(face[i],n-1));
export const hours=[7,12,17,21];
export const skies=['晴空','飄雨','薄霧','晴空','晴空','薄霧','飄雨','晴空'];
export function light(city){
  const total=city.clock+8*360,mins=Math.floor(total/6)%1440,day=Math.floor(total/8640)+1;
  const h=Math.floor(mins/60),period=h<6||h>=20?3:h<11?0:h<16?1:2;
  const sky=(day*3+period+5)%skies.length;
  return {day,period,h,mins,shown:hhmm(mins),sky:skies[sky]};
}
export const initial=()=>({
  v:1,at:pins[0].at,steps:0,clock:0,rings:0,seen:[0],done:[],task:null,
  face:[1,1,0,0,2,2,2,1,0,0,0,4,0]
});
export function good(c){
  return !!(shape(c,['v','at','steps','clock','rings','seen','done','task','face'])&&c.v===1&&
    free(c.at)&&number(c.steps)&&number(c.rings)&&number(c.clock)&&c.clock<=Number.MAX_SAFE_INTEGER-86400&&
    c.steps<=c.clock&&c.rings<=c.clock&&appearance(c.face)&&
    vector(c.seen,pins.length)&&c.seen[0]===0&&(!near(c.at)||c.seen.includes(near(c.at).id))&&
    vector(c.done,jobs.length)&&c.done.every(id=>c.seen.includes(jobs[id].source.id)&&c.seen.includes(jobs[id].target.id))&&
    (c.task===null||shape(c.task,['id','picked'])&&typeof c.task.picked==='boolean'&&valid(c.task.id,jobs.length-1)&&
      !c.done.includes(c.task.id)&&(!c.task.picked||c.seen.includes(jobs[c.task.id].source.id))));
}
export const discovered=(c,i)=>c.seen.filter(id=>pins[id].area===i&&pins[id].kind!==0).length;
export function location(at){
  const {x,z}=point(at);
  return zone(x,z);
}
// A command is applied only inside the optimistic journal transaction.
// Compute every change from the prior snapshot. No patch or position setter.
export function advance(c,op,p){
  check(good(c),'newer_coast',409);
  const here=near(c.at),same=t=>t&&here===t;
  const see=at=>{
    const site=near(at);
    if(site&&!c.seen.includes(site.id))c.seen.push(site.id);
    c.at=at;
  };
  const result={};
  switch(op){
    case 'walk': {
      check(shape(p,['moves']));
      const path=trace(c.at,p.moves);
      check(path,'city_route');
      for(const at of path)see(at);
      c.steps+=p.moves.length;c.clock+=p.moves.length;
      break;
    }
    case 'ride': {
      check(shape(p,['area'])&&valid(p.area,areas.length-1));
      check(here?.kind===0&&here.area!==p.area,'city_platform',409);
      const stops=service(here.area,p.area);
      check(stops.length>1);
      c.clock+=(stops.length-1)*54;c.rings++;
      see(pins[p.area*8].at);
      break;
    }
    case 'rest': {
      check(shape(p,['hour'])&&hours.includes(p.hour));
      const current=(c.clock+8*360)%8640;
      c.clock+=((p.hour*360-current+8640)%8640)||8640;
      break;
    }
    case 'style': {
      check(shape(p,['face'])&&appearance(p.face));c.face=p.face.slice();
      break;
    }
    case 'accept': {
      check(shape(p,['id'])&&valid(p.id,jobs.length-1));
      check(c.task===null&&!c.done.includes(p.id),'city_task',409);
      c.task={id:p.id,picked:false};
      break;
    }
    case 'cancel':
    case 'pickup': {
      check(shape(p,['id'])&&valid(p.id,jobs.length-1));
      check(c.task?.id===p.id,'city_task',409);
      if(op==='cancel')c.task=null;
      else{
        check(same(jobs[p.id].source)&&!c.task.picked,'city_task',409);
        c.task.picked=true;c.clock+=24;
      }
      break;
    }
    case 'deliver': {
      check(shape(p,['id','answer'])&&valid(p.id,jobs.length-1));
      const job=jobs[p.id];
      check(c.task?.id===p.id&&c.task.picked&&same(job.target),'city_task',409);
      check(correct(job,p.answer),'city_answer');
      c.task=null;c.done.push(p.id);c.clock+=120;
      break;
    }
    case 'district': {
      check(shape(p,['area','confirm'])&&valid(p.area,areas.length-1)&&p.confirm===true);
      check(here?.kind===0&&here.area===p.area&&discovered(c,p.area)>=3,'city_platform',409);
      result.code='city-'+areas[p.area].key;
      break;
    }
    default:check(false);
  }
  check(good(c));
  return result;
}
