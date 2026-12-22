import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {pins,loop} from './grid.mjs';
import {chip,name} from './controls.mjs';
import {platform} from './meet-model.mjs';
import {bed,preparePlant,species} from './garden-model.mjs';

const station=i=>name(pins[i*8]);
const shapes=[
  'M6 14Q6 2 12 2T18 14L15 12L12 15L9 12Z',
  'M12 1L14 6L20 4L17 9L22 12L16 13L16 18L12 14L8 18L8 13L2 12L7 9L4 4L10 6Z',
  'M12 16C-1 15 1 1 10 8Q8 4 12 1Q16 4 14 8C23 1 25 15 12 16Z'
];
const flower=i=>h`<svg class="ct-bloom" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M12 23V11M12 22Q6 22 5 18Q10 17 12 22Q15 17 20 17Q19 21 12 22" fill="#6eac84" stroke="#36765e" stroke-width="1.3"/>
  <path d="${shapes[i]}" fill="${['#f8a1b4','#ffcc59','#b4a7fd'][i]}" stroke="#493951" stroke-linejoin="round"/>
  <circle cx="12" cy="10" r="2.5" fill="#fff2ba" stroke="#895b34"/></svg>`;
const flowers=row=>h`<div class="ct-flowers">${species.map((s,i)=>row[i+1]?
  h`<span>${flower(i)} ${t(s)} × ${row[i+1]}</span>`:'')}
  ${row[4]<0?'':h`<small>${t('我種的花')} · ${t(species[row[4]])}</small>`}
</div>`;
const directions=(at,to)=>at===to?'':at==null?
  chip('walk','步行前往',to*8,'','walk'):chip('ride','搭車',to,'','rail');
const removeHelp='離場後，在群組同行大廳打開「我種的花」就能收回。退群時會一併移除。';

export function stationBed(d,id){
  if(!d.garden||id%8!==0)return '';
  const row=bed(d,id/8);
  return h`<div class="ct-note">${flowers(row)}${chip('garden','月臺花園','','','tree')}</div>`;
}
export function gardenPanel(d,f,room){
  const at=platform(d.players.find(p=>p.id===d.me));
  if(f.action==='check-plant'){
    if(!preparePlant(d,f.id,f.seed))return {title:'月臺花園',body:h`<p role="alert">${t('花圃已更新，請重新選擇。')}</p>`};
    return {title:'確認種下',body:h`<bdi>${room}</bdi>
      <div class="ct-note">${station(at)}
        <span class="ct-flowers">${flower(f.seed)} ${t(species[f.seed])}</span></div>
      <p>${t('這盆花會留到下次同行。只有本場開場時的群友才能在同行中看到花種與數量。')}</p>
      <p>${t('不列種植者姓名。人少時，群友仍可能猜到是誰種的。')}</p>
      <small>${t(removeHelp)}</small>`,
      actions:chip('plant','確認種下',f.seed,'strong','tree')};
  }
  return {title:'月臺花園',body:h`<bdi>${room}</bdi>
    ${at===null?h`<p>${t('走到月臺就可以種花。每人每站一盆。')}</p>`:h`<div class="ct-note">${station(at)}
      ${flowers(bed(d,at))}
      ${bed(d,at)[4]>=0?h`<small>${t(removeHelp)}</small>`:h`<p>${t('選一種花，下一步確認分享範圍。每人每站一盆。')}</p>
        <div class="ct-actions ct-seeds">${species.map((s,i)=>h`<button class="ct-chip" type="button"
          data-city="pick-flower" data-key="${i}">${flower(i)}${t(s)}</button>`)}</div>`}
    </div>`}
    <div class="ct-list">${loop.filter(i=>i!==at).map(i=>h`<div class="ct-item" data-bed="${i}">
      <div class="grow">${station(i)}${flowers(bed(d,i))}</div>${directions(at,i)}</div>`)}</div>
    <small>${t('只顯示你能看到的花。其他人看到的花圃可能不同。')}</small>`};
}

export function myPlants({mode,r,plant}){
  if(mode==='check-remove')return {title:'收回這盆花',body:h`<bdi>${r.name}</bdi>
    <div class="ct-note">${station(plant[0])}
      <span class="ct-flowers">${flower(plant[1])} ${t(species[plant[1]])}</span></div>
    <p>${t('收回後，群友重新整理就看不到這盆花。下次到本站可以重新種植。')}</p>`,
    actions:chip('uproot','確認收回',plant[0],'strong','done')};
  return {title:'我種的花',body:h`<bdi>${r.name}</bdi><div class="ct-list">
    ${r.myPlants.map(([area,seed])=>h`<div class="ct-item"><div class="grow">${station(area)}
      <div class="ct-flowers">${flower(seed)} ${t(species[seed])}</div></div>
      ${chip('check-remove','收回這盆花',area)}</div>`)}
  </div><small>${t('只有你能查看這份清單。不必等群主開場就能收回。')}</small>`};
}
