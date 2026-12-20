import {pins,near} from './tide-grid.mjs';
import {valid} from './grid.mjs';

// Three restoration trades on each island. No paid items, real time gate,
// model or tool access. Each public board has one locally checkable goal.
export const roles=['棲地調查員','航線繪圖員','拼磚師'];
export const projects=[
  '潮池圖鑑','白瓷灣航標','織風牆拼畫',
  '紅樹林圖鑑','風織丘航標','音階長廊拼畫',
  '蘆葦圖鑑','潮音埠航標','瓷磚廣場拼畫'
];
export const jobs=projects.map((name,id)=>{
  const area=Math.floor(id/3),k=id%3;
  const source=pins[area*8+1+k*2],target=pins[((area+k)%3)*8+2+k*2];
  return {id,name,k,area,role:roles[k],source,target,phase:(area+2*k)%4};
});
export const active=state=>state.task===null?null:jobs[state.task.id];
export const nextPlace=state=>active(state)?.[state.task?.started?'target':'source'];
export const installed=(state,pin)=>state.done.some(x=>jobs[x.id].target.id===pin.id);
export const progress=(state,area)=>state.done.filter(x=>jobs[x.id].target.area===area).length;
export const atGoal=(state,job)=>job&&near(state.at)===job.target;

// Field specimens and their observable traits. These are illustrated fiction.
export const species=[
  ['潮花蟹','星點螺','雨傘葵'],['紅帆鷺','鏡葉樹','跳石魚'],['葦笛鳥','燈心蜻蜓','橙尾蝶']
];
export const traits=[
  ['兩隻鉗子，橫著走','帶著螺旋的殼','花瓣似的觸手隨水擺動'],
  ['細長雙腳，嘴像長矛','葉背銀亮，氣根伸出泥面','眼睛長在頭頂，用鰭爬行'],
  ['翅膀有羽毛，嘴短而尖','四片透明翅膀，飛行時能懸停','寬闊的花翅，吸蜜時伸出捲管']
];
const order=[[2,0,1],[1,2,0],[2,1,0]];
export const observations=job=>order[job.area].map(i=>traits[job.area][i]);

// Sixteen chart cells. Trace from the lower-left dock through both buoys
// before reaching the upper-right pier. Diagonal jumps are not possible.
const charts=[
  {reefs:[1,4,8,10,15],marks:[6,9]},
  {reefs:[6,7,10,13,14],marks:[0,9]},
  {reefs:[0,6,7,11,15],marks:[14,4]}
];
export const chart=job=>charts[job.area];
export const adjacent=(a,b)=>Math.abs((a%4)-(b%4))+Math.abs(Math.floor(a/4)-Math.floor(b/4))===1;
export function allowed(course,path,n){
  return valid(n,15)&&path.length>0&&path.length<16&&path.at(-1)!==3&&adjacent(path.at(-1),n)&&
    !course.reefs.includes(n)&&!path.includes(n);
}

// A tile and the next one in its row turn in opposite directions. The two
// sides remain balanced. Use two independent rows to match the wind rose.
export const motifs=[[1,3,2,2],[3,1,1,3],[2,2,3,1]];
export function rotate(answer,i){
  const a=answer.slice();
  a[i]=(a[i]+1)%4;
  a[i^1]=(a[i^1]+3)%4;
  return a;
}
export function begin(job){
  return [[-1,-1,-1],[12],[0,0,0,0]][job.k];
}
export function correct(job,a){
  if(!Array.isArray(a)||a.length>16)return false;
  if(job.k===0)return a.length===3&&order[job.area].every((v,i)=>a[i]===v);
  if(job.k===2)return a.length===4&&motifs[job.area].every((v,i)=>a[i]===v);
  const course=chart(job);
  if(a[0]!==12||a.at(-1)!==3||!course.marks.every(n=>a.includes(n)))return false;
  for(let i=1;i<a.length;i++)if(!allowed(course,a.slice(0,i),a[i]))return false;
  return true;
}
