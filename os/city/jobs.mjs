import {areas,pins,valid} from './grid.mjs';

// Three commissions from each neighbourhood. Deliveries go to a different
// district. The city never awards money, purchases or account privileges.
export const roles=['郵務員','植栽師','燈光師'];
const cargo=[
  ['鉛字樣張','雲朵信紙','流星年曆','船班海報','種子目錄','航海素描'],
  ['香草盆','繡球花','星葉草','鹽生花','小橘樹','海濱雛菊'],
  ['稜鏡','紙燈骨架','透鏡','聚光燈','琥珀燈罩','礁石燈芯']
];
export const jobs=areas.flatMap((a,origin)=>roles.map((role,k)=>{
  const destination=(origin+[1,4,3][k])%6;
  return {id:origin*3+k,origin,destination,role,k,cargo:cargo[k][origin],
    source:pins[origin*8+1+k*2],target:pins[destination*8+2+k*2]};
}));
const post=[[525,489,843,804],[796,685,698,645],[836,859,801,842],
  [1032,977,1036,948],[551,648,643,549],[922,918,931,929]];
export const pad=n=>String(n).padStart(2,'0');
export const hhmm=n=>pad(Math.floor(n/60)%24)+':'+pad(n%60);
const water=[[2,5],[6,3],[5,4],[4,1],[1,6],[3,2]];
const signs=[25,18,37,34,9,50];
export function bulbs(bits){
  return (bits^(bits<<1)^(bits>>1))&63;
}
export function levels(a,b){
  return [a*2,a+b,b*2];
}
export function challenge(job){
  const i=job.origin;
  if(!job.k)return post[i].map(hhmm);
  if(job.k===1)return levels(...water[i]);
  return bulbs(signs[i]);
}
export function correct(job,answer){
  const target=challenge(job);
  if(!job.k)return Array.isArray(answer)&&answer.length===4&&answer.every((v,i)=>valid(v,3)&&(i===0||target[answer[i-1]]<target[v]));
  if(job.k===1)return Array.isArray(answer)&&answer.length===2&&answer.every(n=>valid(n,6))&&levels(...answer).every((v,i)=>v===target[i]);
  return valid(answer,63)&&bulbs(answer)===target;
}
export function nextPlace(city){
  const task=city.task;
  return task?jobs[task.id][task.picked?'target':'source']:null;
}
export const lights=(city,i)=>city.done.some(id=>jobs[id].destination===i&&jobs[id].k===2);
export const blooms=(city,i)=>city.done.some(id=>jobs[id].destination===i&&jobs[id].k===1);
export const letters=(city,i)=>city.done.some(id=>jobs[id].destination===i&&jobs[id].k===0);
export const restored=(city,i)=>lights(city,i)&&blooms(city,i)&&letters(city,i);
