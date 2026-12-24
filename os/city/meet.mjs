import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {areas,pins,loop} from './grid.mjs';
import {mark,chip,name} from './controls.mjs';
import {self,timer} from './relay.mjs';
import {waiting,hasStamp,activeSign,platform,invitations,peer,action,districtCard} from './meet-model.mjs';

const station=area=>pins[area*8];
const direction=(at,to)=>at===to?'':at===null?
  chip('walk','步行前往',to*8,'','walk'):chip('ride','搭車',to,'','rail');
const card=(d,allow)=>h`<div class="ct-list">${loop.map(area=>h`<div class="ct-item" data-stamp="${area}">
    <span class="grow">${name(station(area))}
      <small>${hasStamp(d,area)?t('已集到'):t('尚未集到')}</small></span>
    ${allow&&hasStamp(d,area)?chip('district-preview','帶回手帳',area,'','log'):''}
  </div>`)}</div>`;
function sign(d,p,now,review=false){
  const q=p.meet,mine=p.id===d.me,at=platform(self(d)),here=at===q.area;
  const can=!!action(d,now,'meet',q.turn);
  const button=mine?chip('withdraw','收回邀請',q.turn):
    !here?direction(at,q.area):can?
      (review?chip('meet','確認會合',q.turn,'strong','seal'):chip('check-sign','查看邀請',q.turn,'','seal')):'';
  return h`<div class="ct-item" data-sign-until="${q.until}">
    <canvas class="ct-peer" data-portrait="${d.players.indexOf(p)}" aria-hidden="true"></canvas>
    <span class="grow"><b><bdi>${p.name}</bdi>${mine?' · '+t('自己'):''}</b>
      <small>${t(station(q.area).name)} · ${timer(q.until)}</small>
    </span>${button}</div>`;
}
export function stationPanel(d,now,f,allow=false){
  if(!d.meet)return {title:'六站會合',body:t('同行服務尚未提供，請稍後再試。')};
  if(f.action==='district-preview'){
    if(!allow||!districtCard(d,f.area,f.mask))return {title:'帶回手帳',body:t('站章已更新，請返回並重新預覽。')};
    const i=Number(f.area);
    return {title:'帶回手帳',body:h`<div class="ct-note">
        <b>${t(station(i).name)} · ${t(areas[i].name)}</b>
        <p>${t('離場後，兩分鐘內選一條世界線，再確認收藏地區章。')}</p>
      </div><p>${t('只帶回這個地區，不含群名、成員或會合紀錄。原有印章和短記不會被覆蓋。')}</p>
      <small>${t('離場會收回邀請和訊號。回到本場需重新入場。')}</small>`,
      actions:[chip('back','返回'),chip('district-leave','離場並選世界線',f.area,'strong','seal')]};
  }
  if(f.action==='file-stamps')return {title:'另存到檔案',
    body:h`<p>${t('只另存下方站章文字，不含群組或旅人資料。副本在本場結束後仍會保留。')}</p>
      <div class="ct-note"><bdi>${f.doc.title}</bdi></div><pre class="ti-log">${f.doc.text}</pre>`,
    actions:[chip('back','返回'),chip('save-stamps','另存新檔','','strong','done')]};
  const me=self(d),at=platform(me),own=activeSign(me,now);
  if(f.action==='check-sign'){
    const p=peer(d,now,f.turn);
    if(!p||!action(d,now,'meet',f.turn))return {title:'六站會合',body:t('邀請已失效，請重新查看車站。')};
    return {title:'查看邀請',body:h`<p>${t('確認後，雙方各得一枚本站的站章。每站只算一次。')}</p>
      <div class="ct-list">${sign(d,p,now,true)}</div>
      <small>${t('只有你能查看自己的站章。站章只在本場有效。')}</small>`};
  }
  const people=invitations(d,now).sort((a,b)=>Number(b.id===d.me)-Number(a.id===d.me));
  const next=loop.find(area=>area!==at&&!hasStamp(d,area));
  const count=loop.filter(area=>hasStamp(d,area)).length;
  return {title:'六站會合',body:h`<div class="ct-row">
      <b>${t('我的站章')} · ${count}/6</b><small>${at===null?t('請先到月臺'):t(station(at).name)}</small>
    </div>
    ${people.length?h`<div class="ct-list">${people.map(p=>sign(d,p,now))}</div>`:''}
    <p>${t(own?'正在等人會合。要接受另一張邀請，請先收回自己的邀請。':
      '到同一個月臺，一人發出邀請，另一人確認。搭車和步行都不會自動接受。')}</p>
    ${count===6?h`<p>${t('六站都到了！還能陪其他旅人集章。')}</p>`:''}
    ${!people.length&&next!==undefined?h`<div class="ct-item">${mark('rail')}<span class="grow">${name(station(next))}</span>
      ${direction(at,next)}</div>`:''}
    <small>${t('同一張地圖的旅人都能看到邀請。最長九十秒，移動或離場即收回。')}</small>
    ${count?h`<div class="ct-actions">${chip('file-stamps','另存到檔案','','','log')}</div>`:''}
    ${card(d,allow)}
    <small>${t('只有你能查看自己的站章。站章只在本場有效。')}</small>`,
    actions:!own&&at!==null&&waiting(d,now)?
      h`<small data-sign-until="${d.meet.readyAt}">${t('下次可邀請')} · ${timer(d.meet.readyAt)}</small>`:
      action(d,now,'offer',String(at))?[chip('offer','發出邀請',at,'strong','seal')]:
      at===null?[chip('rail','最近車站','','','rail')]:undefined};
}
// Build a plain text keepsake from the six private bits alone. It can
// never restore progress, identify another traveler or invite anybody.
export function stampFile(mask,id){
  const visits=loop.filter(area=>(mask&(1<<area))!==0);
  const title=t('六站會合')+' · '+t('我的站章');
  const lines=visits.map(area=>station(area).code+'　'+t(station(area).name));
  return {id,op:'create',kind:'text',title:title+' · '+id.slice(0,8),
    text:[title+'　'+visits.length+'/6',...lines].join('\n')};
}
export function route(d,now){
  const p=invitations(d,now)[0];
  if(!p)return;
  const sign=p.meet;
  return h`<button type="button" class="ct-route" data-city="stations">
    ${mark('seal')}<span>${t('六站會合')} · ${t(station(sign.area).name)}</span>
    ${timer(sign.until)}${mark('next')}</button>`;
}
