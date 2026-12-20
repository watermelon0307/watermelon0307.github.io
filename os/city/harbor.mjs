// Shared restoration reads only the authorized outing view. There is no
// connection to either player's personal journal or saved island projects.
import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {mark,chip,name,steps} from './controls.mjs';
import {self,format,timer} from './relay.mjs';
import {near,areas} from './tide-grid.mjs';
import {phases,tide} from './tide-engine.mjs';
import {jobs} from './tide-work.mjs';
import {openSignals,repaired,survey} from './harbor-model.mjs';
import * as ui from './tide-panels.mjs';

const symbols=['tree','compass','field'];
const rules=()=>h`<p>${t('兩人各解一道題。第一人在起點完成調查並留在原地，第二人在修復地點接手。')}</p>
  <small>${t('訊號最多保留三分鐘。移動、離開或換圖會收回訊號。')}</small>`;
const status=d=>t('共同完成')+' · '+jobs.filter(j=>repaired(d,j)).length+'/9';
const own=(d,now)=>openSignals(d,now).find(p=>p.id===d.me);
const from=(d,now,f)=>openSignals(d,now,f.job).find(p=>p.id!==d.me&&p.aid.turn===f.turn);

export function where(d,now){
  const s=own(d,now)||openSignals(d,now)[0];
  if(!s)return h`<button type="button" class="ct-route" data-city="jobs">
    ${mark('work')}<span>${status(d)}</span>${mark('next')}</button>`;
  const j=jobs[s.aid.job];
  return h`<button type="button" class="ct-route" data-city="job" data-key="${j.id}">
    ${mark(symbols[j.k])}<span>${s.id===d.me?t('等待接力'):t(j.target.name)}</span>
    ${timer(s.aid.until)}${mark('next')}</button>`;
}

export function departure(d){
  return {title:'潮汐列島',body:h`<div class="ct-note"><b>${status(d)}</b>
    <p>${t('各站可轉乘渡船。只有同一張地圖上的人看得見彼此。')}</p>
    <p>${t('從潮音碼頭出發。回程可在任何碼頭返回原車站。')}</p></div>
    ${rules()}<p>${t('修復成果只保留到本場同行結束，不會更動私人手帳。')}</p>`,
    actions:[chip('back','返回'),chip('embark','搭船出發','','strong','rail')]};
}
function info(d,c,group){
  const phase=tide(c.clock);
  return {title:'雙岸修復',body:h`<div class="ct-note"><b>${group}</b>
    <p>${t('結束時間')} · ${format(d.until)}　${status(d)}</p>
    <b>${t(phases[phase.phase])} → ${phase.next} ${t(phases[(phase.phase+1)%4])}</b>
    <p>${t('渡船即時出發，所有人使用同一個時鐘。')}</p></div>
    <p>${t('從潮音碼頭出發。回程可在任何碼頭返回原車站。')}</p>${rules()}
    <p>${t('修復成果只保留到本場同行結束，不會更動私人手帳。')}</p>
    <small>${t('離開後不再分享位置。關閉或切到背景會離場。斷線最遲四十秒後失效。')}</small>`,
    actions:[chip('jobs','修復','','strong','work'),chip('crew','同行旅人','','','person')]};
}
function offers(d,f,now){
  const rows=jobs.filter(j=>f.area<0||j.area===f.area),on=openSignals(d,now);
  return {title:'雙岸修復',body:h`<div class="ct-row"><b>${status(d)}</b>${chip('help','操作說明','','plain','help')}</div>
    ${on.length?h`<div class="ct-note"><b>${t('等待接力')}</b><div class="ct-list">${on.map(p=>{
      const j=jobs[p.aid.job];
      return h`<button class="ct-item" type="button" data-city="job" data-key="${j.id}">
        ${mark(symbols[j.k])}<span class="grow"><b>${p.name}</b><small>${t(j.target.name)}</small></span>
        ${timer(p.aid.until)}${mark('next')}</button>`;
    })}</div></div>`:''}
    <small>${t('按起點篩選')}</small>
    <div class="ct-zones">${[-1,0,1,2].map(i=>h`<button type="button" data-city="zone"
      aria-pressed="${String(i===f.area)}" data-key="${i}">${i<0?t('全部'):t(areas[i].name)}</button>`)}</div>
    <div class="ct-list">${rows.map(j=>h`<button type="button" class="ct-item" data-city="job" data-key="${j.id}">
      ${mark(symbols[j.k])}<span class="grow"><b>${t(j.name)}</b>
      <small>${t(j.source.name)} → ${t(j.target.name)}</small></span>${mark(repaired(d,j)?'done':'next')}</button>`)}</div>`};
}
function job(d,now,j,dist){
  const me=self(d),at=near(me.cell),done=repaired(d,j),mine=own(d,now);
  const waiting=mine?.aid.job===j.id,others=openSignals(d,now,j.id).filter(p=>p!==me);
  const item=(label,p)=>h`<div class="ct-row"><span class="grow"><small>${t(label)} · ${t(areas[p.area].name)}</small>
    <b>${name(p)}</b></span>${at===p?h`<small>${t('所在位置')}</small>`:
      chip('walk',steps(dist[p.at]),p.id,'','walk')}</div>`;
  return {title:j.name,body:h`<div class="ct-note">
    ${item('起點',j.source)}${item('修復地點',j.target)}</div>
    ${done?h`<p>${t('這份修復已完成。')}</p>`:h`${rules()}
      ${waiting?h`<div class="ct-note"><b>${t('等待接力')} · ${timer(mine.aid.until)}</b></div>`:''}
      ${at===j.target&&!others.length?h`<p>${t('等待另一位旅人在起點發出訊號。')}</p>`:''}
      ${others.map(p=>h`<div class="ct-row"><span class="grow"><b>${p.name}</b>
        <small>${timer(p.aid.until)}</small></span>
        ${at===j.target?chip('receive','開始修復',p.aid.turn,'strong','work'):''}</div>`)}`}`,
    actions:done?chip('jobs','修復','','strong','work'):
      waiting?chip('unlight','收回訊號',mine.aid.turn):
      at===j.source?chip('survey','開始調查',j.id,'strong',symbols[survey(j).k]):''};
}
export function validGame(d,now,f){
  const j=jobs[f.job];
  if(!j||repaired(d,j))return false;
  const at=near(self(d).cell);
  return f.turn?at===j.target&&f.id===j.id&&!!from(d,now,f):
    at===j.source&&f.id===survey(j).id&&!own(d,now);
}
function game(d,now,f){
  const j=jobs[f.job],p=from(d,now,f);
  if(!validGame(d,now,f))return {title:j.name,body:h`<div class="ct-note"><small>${status(d)}</small>
    <p>${t(repaired(d,j)?'這份修復已完成。':'此訊號已結束，請選新的接力。')}</p></div>
    <div class="ct-row">${name(j.source)}${mark('walk')}${name(j.target)}</div>`,
    actions:chip('jobs','修復','','strong','work')};
  const puzzle=ui.game(f);
  return {title:j.name,body:h`<div class="ct-row">${p?h`<b>${p.name}</b>${timer(p.aid.until)}`:
    h`<b>${t('起點調查')}</b><small>${t(survey(j).role)}</small>`}</div>${puzzle.body}`,
    actions:[chip('clear','重新開始'),chip('submit-repair',p?'檢查成果':'檢查並發出訊號','','strong','done')]};
}

export function panel(d,now,c,f,dist,group){
  switch(f.action){
    case 'index':return ui.index(c,f);
    case 'spot':return ui.spot(c,f.id,dist);
    case 'rail':return ui.rail(c,dist);
    case 'line':return ui.line(c,f.id);
    case 'return':return {title:'返回海岸線',body:h`<div class="ct-note"><small>${t('所在位置')}</small>
      <h3>${name(near(c.at))}</h3><p>${t('接駁船會送你回到出發的車站。')}</p></div>
      <p>${status(d)} · ${t('結束時間')} ${format(d.until)}</p>`,
      actions:[chip('back','返回'),chip('land','確認返程','','strong','rail')]};
    case 'help':case 'time':return info(d,c,group);
    case 'jobs':return offers(d,f,now);
    case 'job':return job(d,now,jobs[f.id],dist);
    case 'game':return game(d,now,f);
    default:throw Error('unsupported');
  }
}
