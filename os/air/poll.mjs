// Original tracks only. The live session supplies a viewer-specific ballot.
// No browser storage, autoplay, names, comments or local prediction of totals.
import {h} from '../shared/markup.mjs';
import {trackNames} from './music.mjs';
import {button,song,submit,sample,sampleHint,intro} from './views.mjs';
import {t} from './strings.mjs';

const ids=Object.keys(trackNames);
const active=show=>show?.phase==='live'&&show.mix?.v===1&&show.poll?.v===1;
const open=p=>p.stage==='open';
const closed=p=>p.stage==='closed';
const limited=p=>p.change>=20;
export const title=()=>t('聽眾選歌');
export const picked=f=>ids.filter(k=>f['song.'+k]==='on');
export const matches=(s,prev)=>active(s)&&active(prev)&&s.id===prev.id&&s.me===prev.me&&
  s.host===prev.host&&s.muted===prev.muted&&s.scope===prev.scope&&s.poll.round===prev.poll.round&&
  s.poll.stage===prev.poll.stage&&s.poll.queued===prev.poll.queued&&
  (s.host?s.edition===prev.edition:s.poll.change===prev.poll.change);

const rules=()=>h`<small>${t('每位聽眾一票，可改選或撤回。收票時只計入仍有權參加、未被禁言的聽眾。')}</small>
  <small>${t('收票後只顯示各曲票數。人數少時，其他人仍可能猜出你的選擇。')}</small>`;

const selected=p=>h`<strong>${t('我的選擇')} · ${song(p.choice)}</strong>`;
export function summary(show){
  if(!active(show))return h``;
  const p=show.poll;
  if(!show.host&&p.stage==='idle')return h``;
  const detail=open(p)?p.choice?selected(p):t('投票中'):closed(p)?
    p.queued?h`${t('本輪已採用')} · ${song(p.queued)}`:t('已收票'):
    p.stage==='cancelled'?t('已取消'):'';
  const fresh=!open(p)&&!closed(p);
  return h`<div class="panel row poll">
    <div class="grow"><strong>${title()}</strong>${detail&&h`<small aria-live="polite">${detail}</small>`}</div>
    ${fresh?show.host&&!show.muted&&button('pollNew',t('發起選歌')):
      button('pollView',open(p)?show.host?t('管理選歌'):t('查看選歌'):t('查看結果'),open(p)&&!p.choice?'primary':'')}
  </div>`;
}

export function start(show){
  if(!active(show)||!show.host||show.muted||open(show.poll))return;
  return h`<form data-form="pollStart">${sampleHint()}
    ${closed(show.poll)&&h`<small>${t('開始新一輪會取代上輪結果，保留待播清單。')}</small>`}
    <fieldset class="choices"><legend>${t('從九首原創曲選二至四首。')}</legend>
      ${ids.map(k=>h`<div class="withSample"><label><input type="checkbox" name="song.${k}"/>${song(k)}</label>${sample(k)}</div>`)}
    </fieldset>
    <output class="pickCount" aria-live="polite">${count(0)}</output>
    ${rules()}
    ${submit(t('開始投票'))}
  </form>`;
}
export const count=n=>t('已選')+' '+n+' / 4';

function ballot(show){
  const p=show.poll;
  const available=!show.muted&&!limited(p)&&!show.host;
  return h`${rules()}${sampleHint()}
    ${available?h`<form data-form="pollBallot">
      <fieldset class="choices"><legend>${t('選一首，確認後送出。')}</legend>
        ${p.tracks.map(k=>h`<div class="withSample"><label><input type="radio" name="track" value="${k}" required ${p.choice===k&&'checked'}/>${song(k)}</label>${sample(k)}</div>`)}
      </fieldset>
      ${submit(p.choice?t('確認改票'):t('確認投票'))}
    </form>`:h`<ol>${p.tracks.map(k=>h`<li class="member score">${song(k)}${sample(k)}</li>`)}</ol>`}
    ${show.host?h`<p>${t('主持人不能投票。收票後可將一首最高票曲目加入待播。')}</p>
      <div class="row">${button('pollClose',t('收票並公布'),'primary')}${button('pollCancel',t('取消本輪'))}</div>`:
      h`${show.muted?h`<small>${t('目前被禁言。')}</small>`:limited(p)&&h`<small>${t('本輪已達改票上限。')}</small>`}
        ${p.choice&&h`<div class="row">${selected(p)}${button('pollWithdraw',t('撤回我的票'))}</div>`}`}`;
}

export function winners(p){
  if(!closed(p))return [];
  const top=Math.max(...p.counts);
  return top>0?p.tracks.filter((_,i)=>p.counts[i]===top):[];
}

function results(show,deck){
  const p=show.poll,leads=winners(p),choose=show.host&&!show.muted&&!p.queued&&leads.length>0;
  const full=deck.queue.length>=8;
  return h`<p>${title()} · ${t('已收票')}</p>
    ${!leads.length?h`<small>${t('本輪沒有有效票。')}</small>`:
      leads.length>1&&h`<p>${t('最高票並列，由主持人擇一加入待播。')}</p>`}
    ${sampleHint()}
    <ol class="results">${p.tracks.map((k,i)=>h`<li class="member score">
      <strong>${song(k)}</strong>${sample(k)}<span>${t('票數')} ${p.counts[i]}</span>
      ${leads.includes(k)&&h`<small>${t('最高票')}</small>`}
      ${choose&&!full&&leads.includes(k)&&button('pollAppend',t('加入待播'),'primary',k)}
    </li>`)}</ol>
    ${p.queued?h`<p>${t('本輪已採用')} · ${song(p.queued)}</p>`:
      choose&&h`<small>${full?t('待播已滿，請先移除或播放一首。'):
        t('只加到隊尾，不會中斷正在播放的曲目。每輪可採用一次。')}</small>`}
    ${p.queued&&intro(show,p.queued)}
    <div class="row">${button('queue',t('待播清單'))}${show.host&&!show.muted&&button('pollNew',t('再開一輪'))}</div>`;
}
export function view(show,deck){
  if(!active(show))return;
  if(open(show.poll))return ballot(show);
  if(closed(show.poll))return results(show,deck);
}
export function confirmCancel(){
  return h`<p>${t('取消後將清除本輪投票，群友看不到票數。')}</p>`;
}
export function confirmClose(){
  return h`<p>${t('現在收票並公布各曲票數？收票後不能再改票或撤回。')}</p>`;
}
