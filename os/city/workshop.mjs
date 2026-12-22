import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {chip,mark,name} from './controls.mjs';
import {traitsUI} from './portrait.mjs';
import {jobs,challenge,levels,bulbs} from './jobs.mjs';

const groups=[[0,6,3,4,5,12,7],[1,2,10],[9,11,8]];
export function styling(form){
  return {title:'旅人造型',body:h`<div class="ct-mirror">
    <canvas id="city-mirror" role="img" aria-label="${t('造型預覽')}"></canvas>
    <div class="ct-actions">${['臉型','髮型','穿搭'].map((label,i)=>h`<button type="button"
      aria-pressed="${String(form.group===i)}" class="ct-chip" data-city="trait-group" data-key="${i}">${t(label)}</button>`)}</div></div>
    <div class="ct-fields">${groups[form.group].map(i=>control(form,i))}</div>
    <p>${t(form.shared?'這個造型只用於本次同行。':'造型只屬於這本手帳，不改動角色卡或帳號頭像。')}</p>`,
    actions:[chip('undo-face','還原'),chip('save-face','套用造型','','strong','done')]};
}
function control({face},i){
  const [label,values]=traitsUI[i];
  if(typeof values==='number')return h`<label class="ct-slider"><span>${t(label)} <output id="ct-o-${i}">${face[i]+1}</output></span>
    <input type="range" data-feature="${i}" value="${face[i]}" min="0" max="${values-1}" step="1"></label>`;
  const paint=values[0][0]==='#';
  return h`<fieldset><legend>${t(label)}</legend><div class="ct-options">${values.map((v,n)=>h`<button
    class="${paint?'ct-color':'ct-chip'}" type="button" data-city="trait" data-feature="${i}" data-key="${n}"
    aria-pressed="${String(face[i]===n)}" aria-label="${paint?t(label)+' '+(n+1):t(v)}">
    ${paint?h`<i style="background-color:${v}"></i>`:t(v)}</button>`)}</div></fieldset>`;
}
const instructions=[
  '按時間由早到晚，依序選取四封信。同一封再按一次可取回。',
  '左閥每格注入左側兩份和中間一份，右閥則注入右側兩份和中間一份。讓三支水柱都到達目標。',
  '按一盞燈會翻轉它和左右緊鄰的燈。讓工作台和上排目標一樣，左右兩端不相連。'
];
export function resultMessage(k){
  return t(['順序有誤。請比對每封信上的時刻。','水量還沒對齊。先看兩側的目標，再檢查中間。','燈號還有差異。再按一次可以復原剛才的開關。'][k]);
}
export const begin=(k)=>k===0?[]:k===1?[0,0]:0;
export function game(form){
  const job=jobs[form.id];
  return {title:['排列信件','灌溉花圃','修復燈組'][job.k],
    body:h`<div class="ct-row">${name(job.target)}<b>${t(job.cargo)}</b></div>
      <p>${t(instructions[job.k])}</p>
      <div id="city-puzzle" data-job="${job.k}">${puzzle(form)}</div>`,
    actions:[chip('restart','重來'),chip('deliver','交付',job.id,'strong','done')]};
}
export function puzzle({id,answer}){
  const job=jobs[id],goal=challenge(job);
  if(job.k===0)return h`<div class="ct-grid">${goal.map((value,n)=>h`<button
    class="ct-envelope" type="button" aria-pressed="${String(answer.includes(n))}" data-city="post" data-key="${n}">
    ${mark('mail')}<b>${value}</b><span>${answer.indexOf(n)+1||'·'}</span></button>`)}</div>
    <div class="ct-order" role="status">${Array.from({length:4},(_,i)=>goal[answer[i]]||'–').join(' → ')}</div>`;
  if(job.k===1)return h`<div id="city-water" role="status">${water(goal,answer)}</div>
    ${answer.map((v,i)=>h`<label class="ct-slider"><span>${t(i?'右閥':'左閥')}
      <output id="ct-v-${i}">${v}</output></span><input type="range" min="0" max="6" step="1" data-valve="${i}" value="${v}"></label>`)}`;
  return h`<div class="ct-lights"><b>${t('目標')}</b><div>${pattern(goal,false)}</div>
    <b>${t('工作台')}</b><div>${pattern(bulbs(answer),true)}</div></div>`;
}
const six=[0,1,2,3,4,5];
function pattern(bits,operate){
  return six.map(i=>{
    const on=!!(bits&(1<<i)),label=(i+1)+' · '+t(on?'亮':'暗');
    return operate?h`<button type="button" class="ct-bulb" data-city="bulb" data-key="${i}"
      aria-pressed="${String(on)}" aria-label="${label}">${mark('lamp')}<b>${i+1}</b></button>`:
      h`<span class="ct-bulb" role="img" aria-label="${label}" data-lit="${String(on)}">${mark('lamp')}</span>`;
  });
}
export function water(goal,answer){
  return levels(...answer).map((v,i)=>h`<div>
    <div class="ct-meter"><span style="height:${v/12*100}%"></span><i style="bottom:${goal[i]/12*100}%"></i></div>
    <strong>${v} / ${goal[i]}</strong>
    <small>${t(['左','中','右'][i])} ${v===goal[i]?'✓':v<goal[i]?'↑':'↓'}</small></div>`);
}
