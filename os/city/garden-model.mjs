// No roster, coordinates or planting receipts in the shared garden.
import {id} from '../shared/link-room.mjs';
import {valid} from './grid.mjs';
import {platform} from './meet-model.mjs';

export const species=['曙光鈴','金星菊','薄暮鳶尾'];
const ordered=(row,i,rows)=>Array.isArray(row)&&valid(row[0],5)&&(i===0||rows[i-1][0]<row[0]);

export function validGarden(d){
  const g=d.garden;
  if(g===undefined)return true; // older server, or the island
  return !d.harbor?.inside&&g?.version===1&&Object.keys(g).length===2&&
    Array.isArray(g.beds)&&g.beds.length<=6&&g.beds.every((row,i,rows)=>{
      if(!ordered(row,i,rows)||row.length!==5)return false;
      const [,a,b,c,own]=row;
      return [a,b,c].every(x=>valid(x,50))&&a+b+c>0&&a+b+c<=50&&
        (own===-1||valid(own,2)&&row[own+1]>0);
    });
}
export function validPlants(plants){
  return plants===undefined||Array.isArray(plants)&&plants.length>0&&plants.length<=6&&
    plants.every((row,i,rows)=>ordered(row,i,rows)&&row.length===3&&valid(row[1],2)&&id(row[2]))&&
    new Set(plants.map(r=>r[2])).size===plants.length;
}
export const bed=(d,area)=>d.garden?.beds.find(r=>r[0]===area)||[area,0,0,0,-1];
export function preparePlant(d,area,seed){
  if(!d.garden||d.harbor?.inside||!valid(area,5)||!valid(seed,2))return;
  const me=d.players.find(p=>p.id===d.me);
  if(!me||platform(me)!==area||bed(d,area)[4]!==-1)return;
  return {area,species:seed,confirm:true};
}
// Only the visible colours and their fullness influence world geometry.
export function planters(d){
  const out=Array(6).fill(null);
  for(const [i,a,b,c] of d.garden.beds)out[i]=[a,b,c].map(n=>Math.min(3,n));
  return out;
}
