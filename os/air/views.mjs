import {h} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {scores,baseTracks,trackNames} from './music.mjs';
import {filters,pageSize,stampMs} from './replay.mjs';
import {guestWriter,canInvite,seats,mayWrite,crewPairs,regulars,shiftPairs,booked,agendaFilters} from './session.mjs';

const paths={
 back:'M14 5 7 12l7 7',reload:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',close:'M6 6l12 12M6 18 18 6',
 mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11v1a7 7 0 1 0 14 0v-1m-7 8v3',
 headphones:'M3 16v-4a9 9 0 1 1 18 0v4M3 14h4v7H5a2 2 0 0 1-2-2ZM21 14h-4v7h2a2 2 0 0 0 2-2Z',
 pin:'M6 3h12l-2 4v4l3 4H5l3-4V7ZM12 15v6',
 music:'M8 17V6l12-3v11M8 6v4l12-3M8 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 dial:'M12 12v9M9 21h6M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M10 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
 plus:'M12 4v16M4 12h16',next:'M10 5l7 7-7 7',send:'M3 4l18 8-18 8 2-8zM5 12h16',more:'M5 12h.5m6 0h.5m6 0h.5'
};
const icon=key=>h`<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
export const button=(key,label,style='',id='',glyph='')=>h`<button type="button" class="${style}" data-act="${key}" data-id="${id}">${glyph&&icon(glyph)}${label}</button>`;
export const submit=label=>h`<button type="submit" class="primary">${label}</button>`;
export const tool=(key,label,glyph,id='')=>h`<button type="button" class="flat tool" aria-label="${label}" title="${label}" data-act="${key}" data-id="${id}">${icon(glyph)}</button>`;
export const option=(id,label,selected=false)=>h`<option value="${id}" ${selected&&'selected'}>${label}</option>`;
export const select=(name,options,label)=>h`<label>${label}<select name="${name}" required>${options}</select></label>`;
export const area=(name,title,max,value='',required=true)=>h`<label>${title}<textarea rows="4" maxlength="${max}" name="${name}" ${required&&'required'}>${value}</textarea></label>`;
export const song=track=>Object.hasOwn(trackNames,track)?t(trackNames[track]):'';
export const sampleHint=()=>h`<small>${t('只有你聽得到試聽片段。結束後，已開啟的配樂會接回現場進度。')}</small>`;
export const sample=(track='')=>h`<button type="button" class="sample" data-act="sample" data-id="${track}"
    aria-label="${t('試聽 8 秒')} ${song(track)}">${icon('headphones')}<span>${t('試聽 8 秒')}</span></button>`;
const phase=s=>({planned:t('預告'),live:t('直播中'),ended:t('回看'),cancelled:t('已取消')})[s.phase];
const format=s=>s.mode==='studio'?t('談話節目'):t('音樂電台');
export const stamp=(iso,full=true)=>new Date(iso).toLocaleString(lang(),{
  ...(full?{month:'short',day:'numeric'}:{}),hour:'2-digit',minute:'2-digit',hour12:false
});
const when=s=>stamp(s.started||s.due);
const badge=s=>h`<span class="badge ${s.phase}">${phase(s)}</span>`;
export const message=e=>({
  LOGIN:t('請先登入餘溫雲端帳號。'),AUTH:t('帳號已切換或登入失效，請重新開啟。'),
  NET:t('連線中斷，請檢查網路並重試。'),
  MISSING:t('群組電台服務尚未開放。'),PENDING:t('上一次操作尚未確認，請先重試。'),
  LINK_CALL_PROTECTED:t('帳號保護已限制即時通話。'),LINK_AIR_PERMISSION:t('現在沒有發言或語音連線權限。'),
  LINK_AIR_SESSION:t('語音已中斷，請重新加入。'),LINK_AIR_PEER:t('對方已離開語音。'),
  LINK_TABLE_VOICE:t('語音已中斷，請重新加入。'),LINK_TABLE_PEER:t('對方已離開語音。'),
  LINK_AIR_DESK:t('請核對共同主持邀請、好友關係及雙方的訊息與邀請設定。'),
  LINK_SAFETY:t('請移除敏感資訊或不適合分享的內容。'),
  LINK_AIR_ACCESS:t('你已無法查看這個節目，請確認群組或封鎖設定。'),
  LINK_AIR_BUSY:t('群裡已經有節目在直播。'),LINK_AIR_EMPTY:t('需要至少一位其他群友。'),
  POLL_SIZE:t('從九首原創曲選二至四首。'),POLL_SAME:t('已選這首。想改票請選別首。'),
  LINK_AIR_FULL:t('待播已滿，請先移除或播放一首。'),
  LINK_AIR_SHIFT:t('排班已變更或已到預告時間，請重新核對。'),
  LINK_AIR_SHIFT_FULL:t('排班最多三人，包含待回覆的詢問。'),
  LINK_AIR_CREW:t('班底或主持席有更新，請重新核對。'),
  LINK_AIR_CREW_FULL:t('這個群組已有十二位固定搭檔，請先整理名單。'),
  LINK_AIR_HOST:t('僅限主持人'),LINK_AIR_LIMIT:t('已達使用上限，請稍後再試。'),
  LINK_AIR_PHASE:t('節目狀態有變動，請重新確認。'),LINK_AIR_HAND:t('舉手已取消或逾時，請重新申請。'),
  LINK_AIR_INPUT:t('請核對操作內容、格式與長度。'),LINK_AIR_ENTRY:t('找不到可操作的內容。'),
  LINK_AIR_MUTED:t('目前被禁言。'),LINK_AIR_STALE:t('主持台有更新，請核對後再操作。'),
  LINK_AIR_REUSE:t('操作編號已使用，請檢查紀錄。'),LINK_RATE:t('操作太頻繁，請稍後再試。'),
  MIC:t('無法取得麥克風，請檢查裝置與權限。'),
  LINK_ROUTE:t('中繼目前無法使用，請稍後再試。'),
  LINK_ROUTE_DENIED:t('通話授權已失效，請重新加入。'),
  VOICE_UNAVAILABLE:t('此環境無法使用語音，請使用支援 WebRTC 的安全連線。'),
  TOO_LONG:t('節目超過單一檔案容量，請保留在節目單。'),EVENT_EDITED:t('行事曆已經有修改過的版本，沒有覆蓋。'),
  name_conflict:t('已有同名檔案，請換個名稱。'),out_of_space:t('虛擬檔案空間不足。'),
  AUDIO:t('無法播放，請確認瀏覽器是否允許聲音。'),REQUIRED:t('請檢查必填欄位。'),
  LOCAL:t('請從餘溫主畫面開啟此應用。'),POSITION:t('節目有更新，請重新開啟回看。'),
  PLAYLIST_SIZE:t('請選擇至少一首，總數不能超過剩餘位置。'),
  PLAYLIST_NAME:t('請改用其他名稱，最多 48 字，不含斜線。'),
  PLAYLIST_FILE:t('無法另存。請檢查儲存空間與檔名，或改名另存。'),
  SCRIPT_FILES:t('讀不到虛擬檔案，請重新開啟。'),
  SCRIPT_FORMAT:t('請先用自編節目核對格式，填好標題與所有段落。'),
  CHANGED:t('來源已變動，請重新選取。'),AI:t('生成失敗，未發送。請確認模型設定與額度。'),
  no_model:t('請先在餘溫設定可使用的 AI 模型。'),role_permission:t('角色資料已變動，請重新選角。'),
  ai_empty:t('沒有取得完整的演出，未發送。'),position_changed:t('來源已變動，請重新選取。')
})[e?.code||e?.message]||t('沒有完成操作，請重新整理後再試。');
export const bar=s=>h`<div class="wrap row">
  ${tool('back',s.agenda&&s.target?t('返回我的排班'):s.target||s.agenda?t('返回節目單'):t('返回'),'back')}
  <div class="wordmark">${icon('dial')}<b>ANGEL <i>FM</i></b><span>${t('群組電台')}</span></div>
  ${s.alive&&s.enabled&&s.me&&tool('refresh',t('重新整理'),'reload')}
  </div>`;
export const receipt=()=>h`<div class="wrap row"><strong>${t('尚未取得回執')}</strong>
  <small>${t('重試會使用同一個編號，不會再發一則。')}</small>
  ${button('retry',t('重試'),'primary')}${button('forget',t('停止重試'))}</div>`;
export function gate(error) {
  return h`<div class="wrap"><div class="panel empty"><p>${message(error)}</p>
    <div class="row">${error?.code==='LOGIN'&&button('account',t('登入帳號'),'primary')}
      ${!['AUTH','LOGIN'].includes(error?.code)&&button('refresh',t('重新整理'),'primary')}
      ${button('back',t('返回'))}</div></div></div>`;
}
const shiftHint=(show,s)=>{
  if(show.phase!=='planned'||show.host||!show.shifts)return '';
  const [p]=shiftPairs({...show,me:s.me?.id},s.time());
  return p?h`<small class="shiftHint">${p.stage==='ready'?t('已答應排班'):t('排班待回覆')}</small>`:'';
};
const slot=(s,session)=>h`<button type="button" class="slot" data-act="show" data-id="${s.id}">
 <span class="label">${badge(s)}<small>${when(s)}</small></span>
 <span class="grow"><strong>${s.title}</strong><small>${s.name} · ${s.presenter}${s.host?' / '+t('我主持'):''}</small>${shiftHint(s,session)}</span>
 ${icon('next')}</button>`;
export function lobby(s) {
  const {rooms,shows}=s.lobby,host=rooms.some(r=>r.host);
  return h`<div class="wrap">
    <section class="hero"><div class="heroInk">
      <span class="dial">ANGEL.NET　／　FM</span>
      <h1>${t('群組電台')}</h1>
      <p>${t('和群友一起聽首歌，聊聊今天。')}</p>
      ${host?button('create',t('預告新節目'),'gold','','plus'):button('link',t('聯機好友'),'gold','','next')}
    </div></section>
    <div class="line"><h2>${t('我的節目單')}</h2>
    ${!!rooms.length&&h`<select id="room" aria-label="${t('篩選群組')}">${option('',t('所有群組'))}
      ${rooms.map(r=>option(r.id,r.name,r.id===s.room))}</select>`}</div>
    ${(s.lobby.agenda===1||!!regulars(s).length)&&h`<div class="row crewLink">
      ${s.lobby.agenda===1&&button('agenda',t('我的排班'))}
      ${!!regulars(s).length&&button('crewList',t('我的固定班底')+' · '+regulars(s).length,'','','pin')}
    </div>`}
    ${shows.length?['live','planned','ended','cancelled'].map(phase=>{
      const items=shows.filter(r=>r.phase===phase);
      if (phase==='planned')items.sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));
      return !!items.length&&h`<div class="panel slate">${items.map(show=>slot(show,s))}</div>`;
    }):h`<div class="panel empty"><b>${t('目前沒有節目')}</b><p>${host?t('選擇你主持的群組，先建立節目預告。'):t('節目由聯機群主建立。已加入的群有節目時，會在這裡列出。')}</p></div>`}
    <div class="line">${s.before&&button('first',t('回到最新'))}${shows.length===30&&button('next',t('更早的節目'),'','', 'next')}</div>
    <div class="explain"><p>${t('只有建立節目時就在群裡、仍保有原成員資格的群友能查看。文字和點歌會保留供回看，電台不錄音。')}</p>
      <p>${t('離開畫面會停止收聽和語音。節目由主持人手動開播，每場最多三小時。')}</p>
      <div class="row">${host&&button('link',t('聯機好友'),'flat')}${button('angel','ANGEL.NET','flat')}${button('festival',t('公開展演'),'flat')}</div></div>
  </div>`;
}
export function agenda(s){
  const {items,more}=s.appointments,{filter,stack}=s.agenda;
  const roles={all:t('所有排班'),ready:t('已答應排班'),asked:t('排班待回覆'),host:t('我主持')};
  const days=new Map();
  const now=s.time();
  for(const p of items){
    const day=new Date(p.due).toLocaleDateString(lang(),{month:'short',day:'numeric',weekday:'short'});
    if(!days.has(day))days.set(day,[]);
    days.get(day).push(p);
  }
  return h`<div class="wrap agenda">
    <div class="line"><h2>${t('我的排班')}</h2>
      <select id="agendaFilter" aria-label="${t('篩選排班')}">
        ${agendaFilters.map(k=>option(k,roles[k],k===filter))}
      </select>
    </div>
    <small>${t('這裡列出各群尚未開播的排班，按裝置時間排列。打開節目可回覆或自行加入行事曆。')}</small>
    ${[...days].map(([day,rows])=>h`<section>
      <h3>${day}</h3>
      <div class="panel slate">${rows.map(p=>h`<button type="button" class="slot" data-act="agendaShow" data-id="${p.id}">
        <span class="label"><time datetime="${p.due}">${stamp(p.due,false)}</time>
          ${now>=Date.parse(p.due)&&h`<small>${t('待開播')}</small>`}</span>
        <span class="grow">
          <strong>${p.title}</strong><small>${p.name} · ${p.presenter}</small>
          <small class="shiftHint">${roles[p.role]}</small>
          ${p.overlap&&h`<small class="clash">${t('同一分鐘另有已排定的節目')}</small>`}
        </span>${icon('next')}</button>`)}</div>
    </section>`)}
    ${!items.length&&h`<p class="panel empty" role="status">${t('目前沒有符合的排班。')}</p>`}
    <div class="line">
      ${!!stack.length&&button('agendaMove',t('上一頁'),'','prev')}
      ${button('back',t('返回節目單'),'flat')}
      ${more&&button('agendaMove',t('下一頁'),'','next')}
    </div>
  </div>`;
}
export function createForm(s) {
  return h`<form data-form="create">
    ${select('room',s.lobby.rooms.filter(r=>r.host).map(r=>option(r.id,r.name,r.id===s.room)),t('聯機群組'))}
    <label>${t('節目名稱')}<input name="title" required maxlength="50" autocomplete="off"></label>
    ${select('mode',[option('radio',t('音樂電台')),option('studio',t('談話節目'))],t('節目類型'))}
    <label>${t('預定時間（選填，三十天內）')}<input name="due" type="datetime-local"></label>
    <small>${t('空白代表現在。請在預定時間後一天內手動開播，逾期取消。')}</small>
    <p>${t('預告會出現在所選群友的節目單，請勿填入聯絡資料或私人訊息。')}</p>
    ${submit(t('確認發布預告'))}</form>`;
}

export const layout=()=>h`<div class="wrap program"><section class="booth">
  <div id="story"></div><div id="mixer"></div><div id="poll"></div><div id="onmic"></div><div id="pin"></div></section>
  <section class="conversation"><div id="heading"></div>
    <ol id="feed" aria-live="off"></ol><div id="bottom"></div>
  </section></div>`;
const scope=()=>h`<p>${t('搭檔可用自己的名義發布文字與 AI 角色稿，群友可以回看。控場及語音權限不變。')}</p>
  <small>${t('邀請有效 10 分鐘。接受後最長 45 分鐘，雙方都能停止。已送出的內容可個別撤回。')}</small>`;
const panelInfo=()=>h`<p>${t('多人主持最多三位搭檔，接受後才會顯示姓名。其他搭檔可能稍後加入，每個人只能編寫自己的稿件。')}</p>`;
const cancelText=(s,p)=>p.active?'結束共同主持':s.host?'收回邀請':'婉拒邀請';
export const deskDecision=(s,op,name)=>h`<p><strong>${s.title}</strong> · ${s.name}</p>
  <p>${s.presenter}　×　${name}</p>
  ${op==='close'?h`<p>${t('停止後無法繼續發主持稿。這場不會再邀請同一人，已送出的內容仍會保留。')}</p>`:
    h`${(op==='panel'||s.duet.v===2)&&panelInfo()}${scope()}`}`;
export const crewLabel=plan=>plan.request.p_op==='ask'?t('我願意再搭檔'):
  plan.request.p_op==='keep'?t('加入固定班底'):
  plan.agreed?(plan.host?t('移出班底'):t('退出班底')):(plan.host?t('婉拒加入'):t('收回意願'));
const crewNote=()=>h`<small>${t('每場仍要重新邀請和接受。名單只供雙方查看，不會自動發訊息，也不會增加權限。')}</small>`;
export const crewDecision=plan=>h`<p><strong>${plan.group}</strong>　·　${plan.name}
  <small>${t('成員識別碼')} · ${(plan.host?plan.request.p_peer:plan.owner).slice(-6)}</small></p>
  ${plan.programme&&h`<p>${plan.programme}</p>`}
  <p>${plan.request.p_op==='ask'?t('把再次搭檔的意願交給群主。對方在這次主持席結束前確認，下次邀請就會優先列出你。'):
    plan.request.p_op==='keep'?t('雙方都能在節目單管理這筆紀錄。之後開台，這位搭檔會排在邀請名單前面。'):
    plan.agreed?t('雙方的固定名單都會移除這筆紀錄。本場已接受的主持席不變。若要停止發稿，請另外結束共同主持。'):
    t('這場不再提出同一份意願。當前文字主持席不變。')}</p>
  ${crewNote()}`;
export const crewList=s=>h`${crewNote()}${regulars(s).map(p=>h`<div class="member">
  <strong>${p.name}</strong><small>${p.group} · ${(p.host?p.id:p.owner).slice(-6)}</small>
  ${button('crewDrop',p.host?t('移出班底'):t('退出班底'),'danger',p.key)}
  </div>`)}`;
function crewDesk(s,seat){
  if(!seat.active||!seat.ticket||!s.crew||s.crew.v!==1)return '';
  const p=crewPairs(s).find(c=>c.id===seat.id);
  if(!p)return seat.mine&&s.crew.eligible?h`<div class="row">${button('crewAsk',t('我願意再搭檔'),'',seat.ticket)}</div>`:'';
  return h`<div class="crewPrompts"><small>${p.agreed?t('固定班底'):s.host?t('這位搭檔願意下次再合作。'):t('等待群主確認意願')}</small>
    <div class="row">
      ${!p.agreed&&s.host&&button('crewKeep',t('加入固定班底'),'primary',p.key)}
      ${button('crewDrop',p.agreed?(s.host?t('移出班底'):t('退出班底')):(s.host?t('婉拒加入'):t('收回意願')),'flat',p.key)}
    </div></div>`;
}
const shiftNote=()=>h`<small>${t('排班只供雙方查看，不發群聊訊息，也不會加入行事曆。開播後仍要重新邀請和接受才能共同主持。')}</small>`;
const shiftClose=()=>t('結束這筆排班後，本場不再詢問。');
const shiftAction=(op,stage)=>({
  ask:t('詢問時間'),yes:t('答應排班'),no:t('婉拒排班'),withdraw:t('撤回排班'),
  cancel:stage==='asked'?t('收回詢問'):t('取消排班')
})[op];
const shiftStage=stage=>({free:t('尚未詢問'),asked:t('排班待回覆'),ready:t('已答應排班'),closed:t('排班已結束')})[stage];
export const shiftLabel=plan=>shiftAction(plan.request.p_op,plan.stage);
const shiftDate=(title,group,due)=>h`<p><strong>${title}</strong> · ${group}<br><time>${stamp(due)}</time></p>`;
const shiftWho=(name,id)=>h`<b>${name}</b><small>${t('成員識別碼')} · ${id.slice(-6)}</small>`;
export const shiftDecision=plan=>h`${shiftDate(plan.title,plan.group,plan.request.p_due)}
  ${shiftWho(plan.name,plan.host?plan.request.p_peer:plan.owner)}
  <p>${plan.request.p_op==='ask'?t('詢問這位搭檔能否一起主持。未回覆的詢問在預告時間或提早開播時失效。'):
    plan.request.p_op==='yes'?t('告訴群主你有空。開播前可以撤回。'):shiftClose()}</p>
  ${shiftNote()}`;
export function shifts(s,pairs){
  const full=booked(pairs)>=3;
  return h`${shiftDate(s.title,s.name,s.due)}
    ${s.host&&h`<p>${t('排班最多三人，包含待回覆的詢問。')} · ${booked(pairs)} / 3</p>`}
    ${shiftNote()}
    ${pairs.map(p=>{
      const act=op=>button('shift-'+op,shiftAction(op,p.stage),['ask','yes'].includes(op)?'primary':'',p.key);
      return h`<div class="member">
        <small class="crewBadge">${shiftStage(p.stage)}</small>${shiftWho(p.name,s.host?p.id:s.owner)}
        <div class="row">${s.host?
          (p.stage==='free'?!full&&act('ask'):!!p.key&&act('cancel')):
          p.stage==='asked'?h`${act('yes')}${act('no')}`:act('withdraw')}</div>
      </div>`;
    })}`;
}
function candidates(s){
  const ready=new Set(shiftPairs(s).map(p=>p.id));
  const first=new Set(crewPairs(s).filter(p=>p.agreed).map(p=>p.id));
  return (s.roster||[]).filter(p=>!p.host&&!p.muted&&!s.duet.tried?.includes(p.id))
    .map(p=>({...p,regular:first.has(p.id),scheduled:ready.has(p.id)&&first.has(p.id)}))
    .sort((a,b)=>Number(b.scheduled)-Number(a.scheduled)||Number(b.regular)-Number(a.regular));
}
export const deskChoice=(s,multi=false)=>h`${scope()}
  ${multi&&panelInfo()}
  <p>${multi?t('請選雙方都開放訊息與邀請的同群好友。每場最多邀請八人，每人一次。等待回覆時也會保留一席。'):
    t('請選雙方都開放訊息與邀請的同群好友。每場最多邀請八人，每人一次，同時一位。')}</p>
  ${candidates(s).map(p=>h`<div class="member">
    ${p.regular&&h`<small class="crewBadge">${p.scheduled?t('已答應排班'):t('固定班底')}</small>`}<b>${p.name}</b><small>${t('成員識別碼')} · ${p.id.slice(-6)}</small>
    <div class="row">${button('desk-offer',multi?t('邀請多人主持'):t('邀請共同主持'),'',p.id)}</div>
  </div>`)}`;
function desk(s){
  if(s.phase!=='live'||s.muted)return '';
  if(![1,2].includes(s.duet?.v))return s.host?h`<small>${t('共同主持開發中，等待伺服器更新。')}</small>`:'';
  const desks=seats(s);
  const possible=s.host&&!s.duet.full&&candidates(s).length>0;
  if(s.host&&!desks.length&&!possible)return h`<small>${t('本場已沒有可邀請的搭檔。')}</small>`;
  return h`${s.duet.v===2&&h`<p><strong>${t('多人文字主持')}</strong>
    ${s.host&&h`<small>${desks.length} / ${s.duet.panelMax}</small>`}
  </p>`}
  ${desks.map(seat=>h`<div class="panel duet">
    <strong>${seat.active?t('文字共同主持'):s.host?t('等待對方接受'):t('邀請你共同主持')}</strong>
    <p>${s.presenter}　×　${seat.name} <small>· ${seat.id.slice(-6)}</small></p>
    <small>${t('有效至')} ${stamp(seat.until)}</small>
    ${seat.mine&&!seat.active&&h`${s.duet.v===2&&panelInfo()}${scope()}`}
    ${(seat.mine||s.host)&&h`<div class="row">
      ${seat.mine&&!seat.active&&button('desk-accept',t('接受邀請'),'primary',seat.id)}
      ${button('desk-close',t(cancelText(s,seat)),'danger',seat.id)}
    </div>`}
    ${crewDesk(s,seat)}
  </div>`)}
  ${possible&&(canInvite(s)||canInvite(s,true))&&h`<div class="row">
    ${canInvite(s)&&button('desk',t('邀請共同主持'))}
    ${canInvite(s,true)&&button('panel',t('邀請多人主持'))}
  </div>`}`;
}
export const story=(s,now)=>h`<div class="hero compact"><div class="heroInk">
  <span class="dial">${format(s)}　/　№ ${s.number}</span>
  <h1>${s.title}</h1><div class="row">${badge(s)}<time>${when(s)}</time></div>
</div></div>
<div class="people"><strong>${s.name}</strong><span>${s.host?t('我主持'):t('主持人')} · ${s.presenter}</span></div>
<div class="row tools">
${s.phase==='planned'&&h`
  ${s.host&&button('open',t('開始直播'),'primary','','dial')}
  ${!!shiftPairs(s,now).length&&button('shifts',s.host?t('班底排班'):t('查看排班'))}
  ${button('calendar',t('加入行事曆'))}
  ${s.host&&button('cancel',t('取消節目'),'flat danger')}`}
${s.phase==='live'&&!s.muted&&h`
  ${button('tracks',s.host?t('播放曲目'):t('點歌'),'primary','','music')}
  ${(s.host||guestWriter(s))&&button('cast',t('角色主持'))}
  ${s.host&&s.mix?.script===1&&button('scripts',t('自編節目'))}
  ${s.host&&button('roster',t('主持台'))}
  ${s.host&&button('end',t('結束直播'),'flat danger')}`}
${s.phase==='ended'&&h`${button('replay',t('節目回看'),'primary')}${button('save',t('存入虛擬檔案'))}`}
</div>
${desk(s)}
${s.phase==='planned'&&h`<small>${t('預告不會自動開麥。開播後可以聽歌和留言。')}</small>`}
${s.phase==='ended'&&h`<small>${t('回看僅含目前可見的文字及配樂，沒有語音錄音。')}</small>`}
${s.muted&&h`<small>${t('目前被禁言。')}</small>`}`;
export function mixer(s,music,playing,deck={cue:s.music,queue:[]}){
  return h`<div class="panel mix">
    <div class="row"><div class="record ${playing&&music.on&&'spinning'}"></div>
      <div class="grow"><small>ANGEL FM　／　STEREO</small>
        <strong>${playing?song(deck.cue.track):t('等待下一首')}</strong>
      </div>
      ${button('tune',music.on?t('關閉配樂'):t('開啟配樂'),music.on?'':'primary')}
    </div>
    ${playing&&h`<div class="row clock"><progress id="elapsed" max="48" value="0"></progress><small id="position"></small>
       ${s.host&&button('stop',t('停止播歌'),'flat')}</div>`}
    ${s.mix?.v===1&&h`<div class="row next">
      <small class="grow">${deck.queue.length?h`${t('下一首')}　${song(deck.queue[0])}`:t('待播清單是空的')}</small>
      ${button('queue',t('待播清單')+' · '+deck.queue.length)}
    </div>`}
    ${music.on&&h`<label class="row level">${t('配樂音量')}<input id="level" type="range" min="0" max="100" value="${Math.round(music.level*100)}"></label>`}
    ${!music.on&&h`<small>${t('只播放站內短曲，語音需另外加入。')}</small>`}
  </div>`;
}
export function speech(s,voice,protectedMode){
  if(s.phase!=='live') return '';
  if(!s.voice||protectedMode)return h`<small>${s.muted?t('現在沒有發言或語音連線權限。'):t('帳號保護已限制即時通話。')}</small>`;
  const call=voice?.call,peers=[...voice?.peers.values()||[]];
  return h`<div class="panel talk">
    <div class="line"><strong>${call?(call.pending?t('正在加入…'):call.speaks?(voice.muted?t('已靜音'):t('麥克風開啟中')):t('只聽，未開麥')):t('現場語音')}</strong>
      ${call&&button('leave',t('離開語音'),'flat danger')}</div>
    ${call?.only&&h`<small>${t('僅使用中繼')}</small>`}
    ${call&&!call.pending&&h`
      ${!peers.length&&h`<small>${call.speaks?t('尚未連上其他人。'):t('尚無人開麥。')}</small>`}
      ${peers.map(p=>h`<div class="row connection">
      ${icon(p.receives?'mic':'headphones')}<b>${p.name}</b>
      <small>${p.noPath?t('找不到語音路徑，請切換網路後重新加入。'):p.failed?t('無法連線，請重新加入'):p.blocked?t('等待播放'):
        p.pc.connectionState==='connected'||['completed','connected'].includes(p.pc.iceConnectionState)?(p.path==='relay'?t('已連線 · 中繼'):p.path==='direct'?t('已連線 · 直連'):t('已連線')):t('連線中…')}</small></div>`)}
      <div class="row">${peers.some(p=>p.blocked)&&button('audio',t('播放語音'))}
      ${call.speaks&&button('silence',voice.muted?t('取消靜音'):t('靜音'),'primary')}</div>`}
    <div class="row">
      ${!call&&button('listen',t('只聽語音'),'','','headphones')}
      ${!call&&(s.host||s.guest)&&button('speak',t('加入發言'),'','','mic')}
      ${!s.host&&(s.guest||s.hand?button('lower',s.guest?t('交回發言席'):t('取消舉手')):button('hand',t('舉手')))}
    </div>
    ${s.guest&&!call?.speaks&&h`<small>${call?t('已獲發言席。先離開只聽，再選擇是否開麥。'):t('已獲發言席。只有你可以開啟麥克風。')}</small>`}
    ${s.hand&&h`<small>${t('請在十分鐘內由主持人確認。逾時可取消再舉手。')}</small>`}
  </div>`;
}
export const heading=(s,more)=>h`<div class="line"><h2>${s.phase==='live'?t('現場留言'):t('節目紀錄')}</h2>
   ${s.inbox===1&&['live','ended'].includes(s.phase)&&button('questions',t('提問箱'),'lookup')}
   ${more&&button('older',t('載入更早的紀錄'),'flat')}</div>
   ${s.phase==='live'&&h`<small>${t('原群友能回看留言，請勿留下個資。')}</small>`}
   ${!s.feed.length&&h`<div class="quiet">${t('目前沒有紀錄。')}</div>`}`;
const type=e=>e.cohost?t(e.kind==='cast'?'共同主持 · AI 角色':'文字共同主持'):({open:t('開始直播'),end:t('結束直播'),chat:t('留言'),note:t('主持人'),cast:t('AI 角色'),question:t('提問')+(Number.isSafeInteger(e.seq)?' #'+e.seq:''),song:t('點歌'),play:t('播放曲目'),stop:t('停止播歌')})[e.kind];
const words=e=>h`${e.track&&h`<b>♫　${e.played&&!e.played.ms?t('倒數時已取消'):song(e.track)}</b>${e.played?.tracks?.length>1&&h`<small>${e.played.tracks.slice(1).map(song).join(' · ')}</small>`}`}${e.text&&h`<p>${e.text}</p>`}`;
export const by=e=>e.artist?e.artist+' · '+e.name:e.name;
export const messageCard=e=>h`<small>${type(e)}　/　${by(e)}</small>${words(e)}`;
export const pinned=s=>s.pin?h`<div class="pin">${icon('pin')}<div>${messageCard(s.pin)}
  ${s.host&&s.phase==='live'&&button('unpin',t('取消置頂'),'flat')}</div></div>`:'';
export const line=e=>h`<li data-seq="${e.seq}" class="entry ${e.kind}">
  <div class="row"><span class="kind">${type(e)}</span><b class="grow">${by(e)}</b><time>${stamp(e.at,false)}</time>
    ${tool('inspect',t('查看紀錄')+' '+e.seq,'more',e.seq)}</div>${words(e)}</li>`;
export function inspect(s,e) {
  const retract=['question','cast','note','chat','song'].includes(e.kind),live=s.phase==='live';
  return h`<div class="passage">${messageCard(e)}</div><div class="row">
    ${s.inbox===1&&e.kind==='question'&&button('questions',t('查看提問'),'',e.seq)}
    ${s.host&&live&&retract&&button('pin',t('置頂留言'),'primary',e.seq)}
    ${s.host&&live&&e.kind==='song'&&h`
      ${button('play',t('播放曲目'),'',e.track)}
      ${s.mix?.v===1&&h`${button('front',t('排在下一首'))}${button('append',t('加入待播'))}`}`}
    ${!e.mine&&button('report',t('檢舉'),'',e.seq)}
    ${retract&&(s.host||e.mine)&&button('erase',e.mine?t('撤回內容'):t('移除內容'),'danger',e.seq)}
  </div>`;
}
export const composer=s=>s.phase==='live'&&!s.muted?h`<form class="wrap" data-form="comment" id="comment">
  <select name="kind" aria-label="${t('發言方式')}">${option('chat',t('留言'))}${option('question',t('提問'))}${s.host?option('note',t('主持人')):guestWriter(s)&&option('note',t('文字共同主持'))}</select>
  <textarea name="text" rows="1" maxlength="${s.host||guestWriter(s)?640:240}" placeholder="${t('留言給群友')}" aria-label="${t('留言給群友')}" required></textarea>
  <button type="submit" class="primary tool" aria-label="${t('發送')}">${icon('send')}</button></form>`:'';
export function members(s) {
  return h`<small>${t('同時可以有一位來賓。發言權需先舉手，換人時會收回上一位的權限。')}</small>
    ${s.roster.filter(a=>!a.host).map(a=>h`<div class="member"><b>${a.name}</b><small>
      ${a.guest?t('發言席'):a.hand?t('舉手')+' · '+stamp(a.hand,false):a.muted?t('已禁言'):t('群友')}</small>
      <div class="row">${a.hand&&button('grant',t('同意發言'),'primary',a.id)}
        ${(a.hand||a.guest)&&button('remove',a.hand?t('婉拒'):t('收回發言席'),'',a.id)}
        ${a.muted?button('allow',t('解除禁言'),'',a.id):button('mute',t('禁言'),'danger',a.id)}</div>
    </div>`)}`;
}
export function library(host,show,deck){
  const ready=show?.mix?.v===1;
  const tracks=ready?Object.keys(scores):baseTracks;
  return h`<p>${ready?t('九首原創曲，每首 48 秒。開啟配樂就能跟大家一起聽。'):
    t('三首原創短曲，每首 48 秒。開啟配樂後會從節目目前的位置播放。')}</p>
  ${sampleHint()}
  ${ready&&host&&h`<div class="row">${button('queue',t('待播清單')+' · '+deck.queue.length+' / 8')}</div>`}
  ${host?tracks.map((key,i)=>h`<div class="member score">
    <strong><small>${String(i+1).padStart(2,'0')}　</small>${song(key)}</strong>
    <div class="row">${sample(key)}${button('play',t('播放曲目'),'primary',key,'music')}
      ${ready&&deck.queue.length<8&&button('append',t('加入待播'),'',key)}</div>
  </div>`):h`<form data-form="request">
    ${select('track',tracks.map(key=>option(key,song(key))),t('曲目'))}${sample()}
    ${ready&&h`<small>${t('群友會看到點歌和附言。主持人採用後，待播只留曲名，撤回留言不會取消已排入的歌。')}</small>`}
    ${area('text',t('附言（選填）'),60,'',false)}${submit(t('送出點歌'))}</form>`}`;
}
export const intro=(show,k)=>mayWrite(show)&&!!song(k)&&
  button('intro',t('用這首寫串場'),'flat',k);
export function setlist(s,deck){
  const {cue,queue}=deck;
  return h`<div class="row">
    <strong class="grow">${cue?h`♫　${song(cue.track)}`:t('等待下一首')}</strong>
    <small>${queue.length} / 8</small></div>
    ${cue&&intro(s,cue.track)}
    ${s.host&&h`<p>${t('每次調整都會同步到本場。停止或跳過會結束目前這首，保留其他待播曲目。')}</p>`}
    <div class="row">
      ${s.host&&queue.length>0&&button('advanceSong',cue?t('跳到下一首'):t('開始連播'),'primary')}
      ${s.host&&cue&&button('stop',t('停止播歌'),'flat')}
      ${!s.muted&&button('tracks',s.host?t('選曲'):t('點歌'))}
      ${!!(cue||queue.length)&&button('keepPlaylist',t('另存私人歌單'))}
    </div>
    ${!queue.length&&h`<p class="quiet">${t('待播清單是空的')}</p>`}
    ${!!queue.length&&sampleHint()}
    ${queue.map((key,i)=>h`<div class="member score">
      <strong><small>${i+1}　</small>${song(key)}</strong>${sample(key)}${intro(s,key)}
      ${s.host&&h`<div class="row">
        ${i>0&&button('songUp',t('往前移'),'',i)}
        ${i<queue.length-1&&button('songDown',t('往後移'),'',i)}
        ${button('songDrop',t('移出待播'),'danger flat',i)}
      </div>`}
    </div>`)}`;
}
function cueLabel(cue){
  return h`<div class="row"><strong class="grow">♫ ${cue.title}</strong>${sample(cue.track)}</div>
    <small>${cue.sound}</small><small>${t('只帶入這首歌的曲名和曲風。名單、投票與現場留言都不會帶入。')}</small>`;
}
export function actorSelect(actors,cue) {
  return actors.length?h`<form data-form="actor">
    ${cue&&cueLabel(cue)}
    <p>${cue?t('選一位角色替這首歌寫一段介紹。稍後可以檢查內容和模型，再決定要不要生成。'):t('選一位可以參加群聊的角色。角色資料留在本機，最後由你確認要公開的片段。')}</p>
    ${select('actor',actors.map((a,i)=>option(i,'#'+(i+1)+' · '+a.name)),t('角色'))}
    ${!cue&&select('method',[option('draft',t('請角色撰寫主持稿')),option('station',t('選取本機電台的一段稿件'))],t('來源'))}
    ${submit(t('下一步'))}</form>`:h`<p>${t('目前沒有能參與的角色。請確認角色的群聊與暫停設定。')}</p>`;
}
export function preview(actor,info,cue,letter=false){
  const r=info.route;
  return h`<form data-form="brief"><strong>${actor.name}</strong>
    <small>${r.mode==='official'?t('餘溫官方'):t('自訂模型')} · ${r.provider} · ${r.model}</small>
    ${cue&&cueLabel(cue)}
    ${letter?h`<p>${t('請用自己的話寫回信重點。原題和聽眾姓名不會自動送進模型。請勿貼入原文或私人資料。')}</p>
      ${area('theme',t('回信重點'),240)}`:cue?area('theme',t('補充主題（選填）'),240,'',false):area('theme',t('這一段的主題'),240)}
    ${area('style',t('說話習慣（選填）'),360,'',false)}
    ${info.excerpt&&button('excerpt',t('帶入角色設定摘要'))}
    <p>${t('生成前可核對電台提供的文字。請勿輸入聽眾或其他人的私人資料。')}</p>
    ${submit(t('預覽模型輸入'))}</form>`;
}
function checkIntro(content){
  // Derive this summary from the exact payload. Keep the raw input available.
  const {track,presenter,theme,style}=JSON.parse(content.prompt);
  return h`<section class="passage introReview">
    <strong>${presenter} · ${track.title}</strong>
    <p>${track.sound}</p>
    ${theme&&h`<p><small>${t('補充主題（選填）')}</small>${theme}</p>`}
    ${style&&h`<p><small>${t('說話習慣（選填）')}</small>${style}</p>`}
  </section>`;
}
function checkReply(content){
  const {presenter,style,notes}=JSON.parse(content.prompt);
  return h`<section class="passage introReview" data-brief>
    <strong>${presenter}</strong>
    <p><small>${t('回信重點')}</small>${notes}</p>
    ${style&&h`<p><small>${t('說話習慣（選填）')}</small>${style}</p>`}
  </section>`;
}
export function draftPrompt(data) {
  return h`<p>${t('這次只生成一段，不會自動發布。模型服務可能計費，輸出上限 300 tokens。')}</p>
    <b>${data.preview.route.provider} · ${data.preview.route.model}</b>
    ${data.preview.route.mode==='official'&&h`<small>${t('官方服務還會附上模型名稱、共用規則與調配台的語氣偏好。模型完成後即使用額度，取消發布也一樣。')}</small>`}
    ${data.cue&&checkIntro(data.content)}
    ${data.letter&&checkReply(data.content)}
    <details ${!data.cue&&!data.letter&&'open'}><summary>${t('電台提供的內容')}</summary>
      <pre>${data.content.system}

${data.content.prompt}</pre></details>
    ${button('generate',t('確認生成一次'),'primary')}`;
}
export function proofread(cue,actor,line){
  const value=line.trim();
  const tips=[line.length+' / 640'];
  if(value.split(cue.title).length!==2)tips.push(t('請核對曲名，建議在稿中提到一次。'));
  if(value.length>(lang()==='en'?220:90))tips.push(t('串場稍長，建議精簡為一兩句。'));
  if(value.startsWith(actor.name)&&/^\s*[：:]/.test(value.slice(actor.name.length)))
    tips.push(t('署名會自動加上，可以刪除稿首的角色名。'));
  return tips.join('　');
}
export function finalDraft(data,cue){
  return h`<form data-form="publish"><strong>AI　/　${data.actor.name}</strong>
    ${cue&&h`<b>♫ ${cue.title}</b>`}
    ${area('line',t('主持片段'),640,data.text)}
    ${cue&&h`<small id="introCheck" aria-live="polite">${proofread(cue,data.actor,data.text)}</small>`}
    <p>${t('請確認已獲授權且不含私人資料。將以你的名片發布，標示為 AI 角色，群友可回看。')}</p>
    ${submit(t('發布到本場節目'))}</form>`;
}
export function snippets(items){
  return items.length?h`<small>${t('只列出可用的近期片段。選取後仍可編輯或取消。')}</small>
    ${items.map((it,i)=>h`<button type="button" class="pick" data-act="excerptChoice" data-id="${i}"><small>${it.title} · ${it.part+1}</small>${it.text}</button>`)}`:
    h`<p>${t('這裡沒有可用的片段。')}</p>`;
}
export function stations(items) {
  return items.length?items.map((r,i)=>button('station',r.title,'pick',i)):
    h`<p>${t('這位角色還沒有可供選取的本機電台。')}</p>`;
}
export const reasonOptions=()=>[['騷擾',t('騷擾')],['詐騙',t('詐騙')],['不當內容',t('不當內容')],['兒少安全',t('兒少安全')],['其他',t('其他')]];
export function reporting(e){
  return h`<form data-form="report">${messageCard(e)}
    ${select('reason',reasonOptions().map(([id,label],i)=>option(i,label)),t('檢舉原因'))}
    <small>${t('送出後會交給管理員，附上這則內容作為查核依據。')}</small>
    ${submit(t('送出檢舉'))}</form>`;
}
const replayLabels=()=>({
  all:t('全部紀錄'),stage:t('主持與配樂'),music:t('只聽配樂'),hosts:t('主持稿'),roles:t('角色串場'),
  questions:t('提問'),requests:t('點歌'),chat:t('留言'),mine:t('我的發言')
});
export function replay(r,level){
  const d=r.deck,labels=replayLabels();
  return h`<div class="review">
    <div id="remix" class="row">${d.modes.map(mode=>h`<button type="button" data-act="replayMode"
      data-id="${mode}" aria-pressed="${String(mode===d.mode)}">${labels[mode]}</button>`)}</div>
    <section id="currentLine" class="passage" aria-live="polite" aria-atomic="true" tabindex="-1"></section>
    <label class="replayBar"><span>${t('回看進度')}<span id="replayTime"></span></span>
      <input id="replaySeek" type="range" min="0" max="${d.duration}" step="1" value="0">
    </label>
    <div id="replayButtons" class="row"></div>
    <div id="replayOptions" class="row">
      <label id="readRate">${t('讀稿速度')}<select id="replayRate">${[1,1.5,2].map(x=>option(x,x+'×',x===d.speed))}</select></label>
      <button type="button" data-act="replaySound" aria-pressed="false" ${!d.modes.includes('music')&&'hidden'}>${t('開啟配樂')}</button>
      <label class="row level" hidden>${t('配樂音量')}<input id="replayLevel" type="range" min="0" max="100" value="${Math.round(level*100)}"></label>
    </div>
    <small id="replayHint"></small>
    <div class="row reviewLinks">
      <button type="button" class="lookup" data-act="replayLookup" aria-controls="replayIndex" aria-expanded="false">${t('找段落')}</button>
      ${r.show?.bookmarks===1&&button('replayMarks',t('私人書籤'),'lookup','','pin')}
      ${r.origin&&button('replayQuestions',t('回到提問箱'),'lookup')}
    </div>
  </div>
  <section id="replayMarks" hidden></section>
  <section id="replayIndex" hidden>
    <label>${t('搜尋稿件、暱稱或曲名')}<input type="search" id="replayQuery" maxlength="100"
      spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></label>
    <div class="row"><select id="replayFilter" aria-label="${t('依內容篩選')}">
      ${filters.filter(k=>k!=='stage'&&(k!=='music'||d.modes.includes(k))).map(k=>option(k,k==='music'?t('已播曲目'):labels[k]))}
    </select><small id="replayFound" role="status"></small></div>
    <div id="replayResults"></div>
  </section>`;
}
export function replayLine(d){
  const e=d.entry;
  return h`${messageCard(e)}<small>${stamp(e.at)} · ${d.current+1} / ${d.list.length}</small>`;
}
export function replayButtons(d,sound){
  return h`${d.current>0&&button('previous',t('上一段'))}
    ${button('rolling',d.rolling?t('暫停'):d.mode==='music'&&!sound?t('開啟配樂並播放'):d.done?t('從頭播放'):t('播放'),'primary')}
    ${d.current<d.list.length-1&&button('advance',t('下一段'))}`;
}
export function replayResults(d,hits,page){
  const start=page*pageSize;
  return h`${hits.slice(start,start+pageSize).map(i=>{
    const e=d.entries[i],title=e.track?song(e.track):'';
    const summary=[title,e.text].filter(Boolean).join(' · ');
    const snippet=summary.length>96?Array.from(summary).slice(0,96).join('')+'…':summary;
    return h`<button type="button" class="replayHit" data-act="replayJump" data-id="${i}">
      <small>${stamp(e.at,false)}　·　${type(e)}　·　${by(e)}</small>
      ${snippet&&h`<span>${snippet}</span>`}</button>`;
  })}
  ${!hits.length&&h`<p>${t('找不到符合的段落。')}</p>`}
  ${hits.length>pageSize&&h`<div class="row">
    ${page>0&&button('replayPage',t('上一頁'),'',page-1)}
    <span>${page+1} / ${Math.ceil(hits.length/pageSize)}</span>
    ${start+pageSize<hits.length&&button('replayPage',t('下一頁'),'',page+1)}
  </div>`}`;
}

// File names and unselected parts stay entirely in this host's dialog.
export const scripts=(page,batch=false)=>h`<p>${batch?t('選擇 .fm.json，可播一段字幕與配樂，或只排入多首配樂。'):t('選擇虛擬檔案裡的 .fm.json。核對後一次只播一段。')}</p>
  <div class="sheetRows">${page.items.map((f,i)=>h`
    <button type="button" class="slot" data-act="scriptRead" data-id="${i}">
      <span class="grow"><strong dir="auto">${f.title}</strong><small>v${f.rev}</small></span>${icon('next')}
    </button>`)}</div>
  ${!page.items.length&&h`<p>${t('這一頁沒有節目稿。在 ANGEL.NET 的自編節目裡另存到虛擬檔案，再回來選取。')}</p>`}
  <div class="row">${page.cursor>0&&button('scripts',t('回到最新'))}
    ${page.next!==null&&button('scriptMore',t('更早的節目'))}</div>`;
export const scriptParts=(file,done,canQueue=false)=>h`
  <strong dir="auto">${file.title}</strong>
  ${canQueue&&file.chapters.some(c=>c.score)&&button('pickPlaylist',t('從這份節目選配樂'))}
  <small>${t('選擇要核對的段落。標記只代表這次已收到播出確認。')}</small>
  <div class="sheetRows">${file.chapters.map(c=>h`
    <button type="button" class="slot" data-act="scriptPart" data-id="${c.i}">
      <span>${c.i+1}</span><span class="grow">
        <strong>${song(c.score)||t('純字幕')}${done.has(c.i)&&h` · ${t('已播出')}`}</strong>
        <small dir="auto">${c.text?Array.from(c.text).slice(0,48).join(''):t('純音樂')}</small>
      </span>${icon('next')}
    </button>`)}</div>
  <div class="row">${button('scripts',t('返回'))}</div>`;
export const scriptPreview=(show,part,repeat)=>h`
  <div class="panel mix">
    <small>${t('群組與節目')}</small>
    <strong dir="auto">${show.name}</strong><span dir="auto">${show.title}</span>
  </div>
  ${repeat&&h`<strong>${t('這一段已播過，再確認會重播。')}</strong>`}
  <div class="panel mix" data-script-preview>
    ${part.text&&h`<strong>${t('主持人')}</strong><p dir="auto" class="scriptCopy">${part.text}</p>`}
    ${part.track&&h`<strong>♫ ${song(part.track)} · 0:48</strong>
      <small>${t('兩秒後開始配樂，會取代目前這首。待播清單保留。')}</small>`}
  </div>
  <small>${t('只發布這一段，群組可收聽與回看。請確認沒有私人內容。')}</small>
  <div class="row">${button('scriptBack',t('返回'))}${button('scriptSend',t('確認播出這段'),'primary')}</div>`;

const playlistRows=(tracks,offset=0)=>h`<ol class="results">${tracks.map((k,i)=>h`<li class="member score">
  <strong>${i+offset+1}　${song(k)}</strong>${sample(k)}</li>`)}</ol>`;
export const playlistCount=(n,space)=>t('已選')+' '+n+' / '+space;
export const pickPlaylist=(file,space,selected=[])=>h`<form data-form="playlist">
  <strong dir="auto">${file.title}</strong>
  <small>${t('只列出有配樂的段落。按原順序加入待播，可保留重複曲目。')}</small>
  ${sampleHint()}
  <fieldset class="choices"><legend>${t('批次排歌')}</legend>
    ${file.chapters.filter(c=>c.score).map(c=>h`<div class="withSample">
      <label><input type="checkbox" name="part.${c.i}" ${selected.includes(c.i)&&'checked'}/>${c.i+1}　${song(c.score)}</label>
      ${sample(c.score)}</div>`)}
  </fieldset>
  <output class="pickCount" aria-live="polite">${playlistCount(selected.length,space)}</output>
  <div class="row">${button('scriptBack',t('返回'))}${submit(t('核對曲單'))}</div>
</form>`;
export const checkPlaylist=(show,tracks,offset)=>h`<div class="panel mix">
  <small>${t('群組與節目')}</small>
  <strong dir="auto">${show.name}</strong><span dir="auto">${show.title}</span></div>
  <p>${t('按下確認後，群友會看到以下曲目。檔名、標題和字幕不會傳到群組。')}</p>
  ${playlistRows(tracks,offset)}
  <small>${t('只加到隊尾，不會插播或開始播放。')}</small>
  <div class="row">${button('pickPlaylist',t('返回'))}${button('queuePlaylist',t('確認加入待播'),'primary')}</div>`;
export const keepPlaylist=tracks=>h`<form data-form="keepPlaylist">
  <small>${t('只存這幾首配樂和你取的名字，不會附上節目或群友資料。')}</small>
  ${playlistRows(tracks)}
  <label>${t('歌單名稱')}<input type="text" name="title" maxlength="48" required autocomplete="off"/></label>
  <small>${t('存入虛擬檔案後，可在自編節目匯入 .fm.json。')}</small>
  ${submit(t('存入虛擬檔案'))}</form>`;
