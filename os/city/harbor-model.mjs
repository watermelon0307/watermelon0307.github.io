// Cooperation uses the group outing's clock and permissions only. No path
// from the local trip, travel stamps or island journal enters these views.
import {id} from '../shared/link-room.mjs';
import {valid} from './grid.mjs';
import {free,near} from './tide-grid.mjs';
import {jobs} from './tide-work.mjs';

// Updated by tools/city-test/harbor-plan.mjs.
export const harborPlan='555be5be8a337a1ba30bc465';
export const survey=j=>jobs[j.area*3+(j.k+1)%3];
export const repaired=(d,j)=>!!(d.harbor.done&(1<<j.id));
export const openSignals=(d,now,j)=>d.players.filter(p=>p.aid&&Date.parse(p.aid.until)>now&&
  (j===undefined||p.aid.job===j));
export const bayValid=h=>h===undefined||h?.plan===harborPlan&&typeof h.inside==='boolean'&&valid(h.done,511);
export function atSea(p,h,now){
  if(!free(p.cell)||p.relay!==undefined)return false;
  const a=p.aid;
  if(a===undefined)return true;
  return a&&id(a.turn)&&valid(a.job,8)&&jobs[a.job].source===near(p.cell)&&
    typeof a.until==='string'&&Date.parse(a.until)>now&&Date.parse(a.until)-now<=180001&&!(h.done&(1<<a.job));
}
