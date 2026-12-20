import {h} from '../shared/markup.mjs';
import {dossier,clock} from './casefiles.mjs';
import {plate,icon} from './art.mjs';
import {t,lang} from './strings.mjs';

const phases={lobby:'集合中',search:'現場調查',radio:'電台訪談',solved:'已結案'};
const actions={create:'發送邀請',join:'加入調查',leave:'退出',start:'開始調查',inspect:'檢視',publish:'分享證物',
  code:'解鎖',ask:'提問',vote:'秘密投票',unvote:'撤回選票',close:'結束調查',decline:'婉拒',agree:'同意本場使用',withdraw:'撤回同意'};
const results={split:'意見不同，請比對證詞後再投。',place:'再找找地點。',reason:'再想想原因。',both:'地點和推論都要再核對。',
  solved:'已結案',locked:'順序不符，再核對一下時間。',opened:'解鎖成功，已接通電台。'};
const denied='無法讀取，請核對邀請、成員與期限。',changed='授權、模型或進度已變更，請重新核對。';
const modelFail='模型未能回覆。請確認連線與額度後再試。',disconnected='暫時無法連線，已隱藏調查內容。';
const account='帳號有變動，請重新開啟。',files='請檢查檔名和剩餘空間。',limit='已達操作上限，請稍後再試。';
const errors={NET:disconnected,MISSING:'連線功能尚未部署。',LINK_CASE_ACCESS:denied,LINK_CASE_HOST:denied,
  LINK_CASE_TARGET:'找不到可邀請的對象，請重新選擇。',LINK_CASE_SEAT:changed,LINK_CASE_CHANGED:changed,
  LINK_CASE_PHASE:changed,LINK_CASE_OPEN:'這個聊天室已有調查。',LINK_CASE_LIMIT:limit,LINK_RATE:limit,
  LOGIN:'先登入雲端帳號並啟用真人好友，才能查看邀請和進度。',AUTH:account,profile_changed:account,
  LINK_AUTH:account,LINK_NO_PROFILE:denied,LINK_FORBIDDEN:denied,case_consent:changed,model_changed:changed,
  approval_ended:changed,model_failed:modelFail,model_empty:modelFail,model_timeout:modelFail,model_limit:'每十分鐘最多生成 12 次。',
  model_off:'先設定可用的模型。',not_connected:disconnected,PENDING:'等待上一次操作的收據',
  DUPLICATE:'有相同名稱的對象，請先修改備註或群組名稱。',
  name_conflict:files,out_of_space:files,bad_filename:files};
export const issue=e=>e?.data?.error||e?.code||e?.message;
export const error=e=>t(errors[issue(e)]||'操作未完成，請核對進度後再試。');
export const action=op=>t(actions[op]);
export const result=k=>t(results[k]||'');
export const info=story=>dossier(story,lang());
export const clockAt=x=>new Date(x).toLocaleString(lang(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
export const number=i=>String(i+1).padStart(2,'0');
export const btn=(op,label,kind='',value='',i='')=>h`<button type="button" data-act="${op}" class="${kind}" data-value="${value}">${i&&icon(i)}${t(label)}</button>`;
export const tool=(op,label,i)=>h`<button type="button" class="tool" aria-label="${t(label)}" data-act="${op}">${icon(i)}</button>`;
export function header(active){
  return h`<div class="row">
    ${tool('back','返回','back')}
    <button class="brand" data-act="home"><span aria-hidden="true">M</span> ${t('霧港調查社')}</button>
    ${active&&tool('reload','重新整理','reload')}
    ${active?btn('home','新調查','accent'):btn('list','調查室','accent')}
  </div>`;
}
export function pending(){
  return h`<strong>${t('等待上一次操作的收據')}</strong>
    <div class="row">${btn('lookup','核對收據','accent')}${btn('forget','停止追蹤','quiet')}</div>`;
}
export const loading=()=>h`<p class="dim" role="status">${t('請稍候…')}</p>`;
export function unavailable(e,linked=false){
  const login=issue(e)==='LOGIN';
  return h`<section class="box stack">
    <p role="alert">${error(e)}</p>
    <div class="row">${login?btn('account','登入雲端帳號','accent'):btn('reload','重試','accent')}
    ${linked&&btn('list','調查室')}${btn('friends','真人好友')}${btn('solo','單人劇場')}</div>
  </section>`;
}
export function rules(){
  return h`<ol class="rules">
    <li>${t('密封證物由各自負責的調查員打開。時間和印記只在本人分享後才會出現在大家的板上。')}</li>
    <li>${t('調查完六處，把印記按案件的規則排成六位數。只在遊戲裡解謎，不用造訪外部網站。')}</li>
    <li>${t('向證人提問，根據是非回答比對地點和推論。問滿四題可匿名投票。所有人同意且答案正確才會結案。')}</li>
  </ol>`;
}
export function home(){
  return h`<div class="stack landing">
    <section class="intro">
      <div class="eyebrow">WARMTH PLAY <i></i> MIST HARBOUR</div>
      <h1>${t('霧港調查社')}</h1>
      <p>${t('約上好友，交換密封證物，拼出藏在霧裡的故事。')}</p>
      <div class="row"><span class="tag">${icon('group')}${t('真人合作 · 2–6 人')}</span>
      ${btn('rules','玩法','quiet')}${btn('solo','單人劇場','quiet')}</div>
    </section>
    <div class="row apart"><h2>${t('選擇案件')}</h2>${btn('list','調查室','outline','','folder')}</div>
    <div class="stories">${['入門','進階','挑戰'].map((label,i)=>{
      const d=info(i);
      return h`<button type="button" class="poster tone${i}" data-act="story" data-value="${i}">
        <span class="picture">${plate(i)}<span class="stamp">FILE ${number(i)}</span></span>
        <span class="caption">
          <span class="row apart"><strong>${d.title}</strong>${icon('next')}</span>
          <span class="desc">${d.brief}</span><span class="level">${t(label)} · ${d.device}</span>
        </span></button>`;
    })}</div>
  </div>`;
}
const pageLinks=(d,target)=>h`<div class="row page">
  ${target.before!=null&&btn('prev','上一頁')}${d.more&&btn('next','下一頁','accent')}
</div>`;
export function list(d,target){
  return h`<div class="stack">
    <h1>${t('調查室')}</h1>
    <nav>${btn('list','進行中',!target.solved?'on':'')}${btn('solved','結案卷宗',target.solved?'on':'')}</nav>
    ${!d.items.length&&h`<p class="box">${t(target.solved?'這裡會保留已解開的案件，最長至開局後 30 天。':'還沒有調查或邀請。')}</p>`}
    ${d.items.map(g=>h`<button class="record" data-act="open" data-value="${g.id}"><span class="tile tone${g.story}">${number(g.story)}</span>
      <span class="flex"><small>${t(g.joined?phases[g.phase]:'調查邀請')} · ${g.players}/${g.group?6:2}</small>
      <strong>${info(g.story).title}</strong>
      <bdi>${g.name}</bdi><small>${t('有效至')} ${clockAt(g.until)}</small></span>${icon('next')}</button>`)}
    ${pageLinks(d,target)}
  </div>`;
}

const terms=()=>h`<p class="dim">${t('以聊天室中的暱稱加入。開局後參與者固定，進度保留 30 天。離開群組、清除邀請或封鎖可能讓整組無法繼續。')}</p>`;
const endOp=g=>g.host?'close':'leave';
function roster(d){
  const v=d.view;
  return h`<div class="row mates">${v.roster.map(p=>h`<span class="tag ${p.seat===v.me?'me':''}">
    <b class="seat">${p.seat}</b><bdi>${p.name}</bdi>
    ${p.seat===1&&t('召集人')} ${p.seat===v.me&&t('我')} ${p.voted&&h`<strong>${t('已投票')}</strong>`}
  </span>`)}</div>`;
}
function lobby(d,f){
  const g=d.game;
  return h`<section class="box stack">
    ${plate(g.story,'lobby')}
    <h2>${t(g.joined?'案件簡報':'調查邀請')}</h2>
    <p>${f.brief} ${f.scene}</p>
    ${g.joined&&roster(d)}
    ${terms()}
    <div class="row">${g.joined?
      h`${g.host?g.players>1?btn('review','開始調查','accent','start'):h`<strong>${t('再等一位調查員')}</strong>`:
        h`<strong>${t('等待召集人開始')}</strong>`}
        ${btn('review',actions[endOp(g)],'danger',endOp(g))}`:
      h`${g.players<6?btn('review','加入調查','accent','join'):h`<strong>${t('座位已滿')}</strong>`}
        ${btn('review','婉拒','quiet','decline')}`}
    ${btn('rules','玩法','quiet')}</div>
  </section>`;
}
export function clue(f,story,e){
  return h`<div class="row clue"><span>${f.objects[e.id]}</span><time>${clock(story,e.stamp)}</time><b>${e.mark}</b></div>`;
}
function evidence(d,f,byTime){
  const {game:g,view:v}=d,b=v.board;
  const found=f.objects.map((name,i)=>{
    const seat=1+i%g.players,mine=seat===v.me,seen=!!(v.found&(1<<i)),shared=b.evidence.find(e=>e.id===i);
    const data=shared||v.private.find(e=>e.id===i);
    return {name,i,seat,mine,seen,data,shared};
  });
  const count=found.filter(c=>c.seen).length;
  if(byTime)found.sort((a,b)=>(a.data?.stamp??7)-(b.data?.stamp??7)||a.i-b.i);
  return h`<section class="stack">
    <div class="row apart"><h2>${t('證物')} · ${count} / 6</h2>
    ${btn('sort',byTime?'依編號看':'按時間看','quiet')}</div>
    <div class="cards">${found.map(({i,seat,mine,seen,data,shared,name})=>h`<article class="case-card ${shared?'public':mine?'mine':''}">
      <div class="row apart"><small>№ ${number(i)}</small><small class="row"><b class="seat">${seat}</b> ${mine?t('我'):h`<bdi>${v.roster[seat-1].name}</bdi>`}</small></div>
      ${data?clue(f,g.story,data):h`<strong>${name}</strong>`}
      ${shared?h`<small class="row">${icon('check')}${t('已分享')}</small>`:!mine?
        h`<small class="row">${icon('lock')}${t(seen?'已密封':'現場調查')}</small>`:seen?
        h`<small>${t('僅自己可見')}</small>${g.phase!=='solved'&&btn('publish','分享證物','outline',i,'mail')}`:
        btn('inspect','檢視','accent',i,'find')}
    </article>`)}</div>
    <article class="terminal stack">
      <div class="row apart"><h2>${f.device}</h2><small>${t('解碼嘗試')} ${v.tries}</small></div>
      <p>${f.hint}</p>
      ${g.phase==='search'&& (count===6?h`<form data-form="code" autocomplete="off">
        <label>${t('六位數密碼')}<input type="text" name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6"
          placeholder="······" spellcheck="false" autocomplete="off" required></label>
        <button type="submit" class="accent">${icon('lock')}${t('解鎖')}</button>
      </form>`:h`<strong>${t('先完成六處調查')} · ${count}/6</strong>`)}
    </article>
    ${g.phase==='radio'&&btn('tab','電台訪談','accent','radio','radio')}
  </section>`;
}
function radio(d,f){
  const heard=d.view.board.interviews;
  return h`<section class="stack">
    <div class="terminal stack"><div class="row">${icon('radio')} <h2>${f.source}</h2> <b>${heard.length} / 12</b></div>
      <p>${t('選擇一個問題，全隊都會聽見回答。')}</p></div>
    <div class="questions">${f.questions.map((q,i)=>{
      const reply=heard.find(r=>r.id===i)?.reply;
      const body=h`<small>${number(i)}</small><span class="flex">${q}</span>`;
      return reply==null?h`<button type="button" data-act="ask" data-value="${i}">${body}${icon('next')}</button>`:
        h`<div class="heard">${body}<b class="r${reply}">${f.answers[reply]}</b></div>`;
    })}</div>
    ${btn('tab','地圖與投票','accent','map')}
  </section>`;
}
// A pencil aid only. It uses statements that have already been made in
// this session. Only the server can check a ballot or reveal an ending.
export function matches(i,heard){
  const east=!!(i&1),hill=!!(i&2),bell=!!(i&4);
  const clues=[east,hill,bell,east===hill,east!==bell,hill||bell];
  return heard.every(({id,reply})=>id>5||clues[id]===!!reply);
}
function vote(d,f,choice){
  const v=d.view,heard=v.board.interviews,locked=v.ownVote!=null;
  const active=locked?{place:Math.floor(v.ownVote/3),reason:v.ownVote%3}:choice;
  return h`<section class="stack">
    ${v.result&&h`<p class="flag" role="status">${t('投票輪次')} ${v.rounds} · ${result(v.result)}</p>`}
    <div class="row apart"><h2>${t('地點')}</h2>${btn('tab','電台訪談','quiet','radio')}</div>
    <small>${t('每次訪談都會在地圖標出仍有可能的地點。')}</small>
    <div class="map">${f.sites.map((s,i)=>{
      const ok=matches(i,heard);
      return h`<button class="location ${ok?'':'unlikely'}" type="button" aria-pressed="${String(i===active.place)}"
        data-act="choose-place" data-value="${i}" aria-disabled="${String(locked)}">
        <strong>${String.fromCharCode(65+i)} · ${s.name}</strong><small>${s.traits.join(' · ')}</small>
        ${!ok&&h`<span>${t('與證詞不符')}</span>`}</button>`;
    })}</div>
    <h2>${t('推論')}</h2>
    <div class="reasons">${f.reasons.map((s,i)=>h`<button type="button" data-act="choose-reason" data-value="${i}"
      aria-pressed="${String(i===active.reason)}" aria-disabled="${String(locked)}">${s}</button>`)}</div>
    <article class="box stack">
      <div class="row apart"><h3>${t('秘密投票')}</h3><b>${v.roster.filter(p=>p.voted).length} / ${d.game.players}</b></div>
      <p>${t('全員投票後會自動核對。隊友只能看到你是否投票。')}</p>
      ${roster(d)}
      ${heard.length<4?h`<p>${t('還需要訪談')} · ${4-heard.length}</p>`:
        locked?btn('unvote','撤回選票','outline'):btn('vote','秘密投票','accent','','mail')}
    </article>
  </section>`;
}

function team(d,f){
  const {game:g,view:v}=d;
  const agreed=v.roster.filter(p=>p.approved);
  const mine=agreed.some(p=>p.seat===v.me);
  return h`<div class="stack">
    <article class="box stack"><h2>${t('隊伍')}</h2>${roster(d)}
      <p>${f.brief} ${f.scene}</p>
      <div class="row">${btn('rules','玩法','outline')}${btn('friends','真人好友','quiet')}</div>
    </article>
    <article class="box stack">
      <div class="row apart"><h2>${t('AI 主持')}</h2><b>${t('已同意人數')} ${agreed.length} / ${g.players}</b></div>
      <p>${t('本場預設關閉。全員同意後，每個人可以用自己的模型，傳送案情、已分享的證物與已問答的證詞。每次另行預覽確認。')}</p>
      <small>${t('可隨時撤回，已送往模型的資料無法收回。')}</small>
      ${mine?btn('withdraw','撤回同意','danger'):btn('review','同意本場使用','accent','agree')}
      ${v.ai&&h`<div class="row guides">${btn('guide','案情整理','outline','recap')}${btn('guide','推理提示','outline','hint')}${btn('guide','電台開場','outline','scene')}</div>`}
    </article>
    <div class="row">${btn('review',actions[endOp(g)],'danger',endOp(g))}</div>
  </div>`;
}
export function report(d){
  const {game:g,view:v}=d;
  if(g.phase!=='solved'||!v.solution)throw Error('unsolved');
  const f=info(g.story),{site,reason}=v.solution;
  return [t('霧港調查社')+' · '+f.title,'',f.brief,f.scene,'',t('已分享')+' · '+t('證物'),
    ...v.board.evidence.map(e=>[f.objects[e.id],clock(g.story,e.stamp),e.mark].join('  /  ')),
    '',t('電台訪談')+' · '+f.source,...v.board.interviews.map(q=>f.questions[q.id]+'  '+f.answers[q.reply]),
    '',t('事件還原'),f.sites[site].name+' · '+f.reasons[reason],f.endings[reason],'',
    t('解碼嘗試')+' '+v.tries+' · '+t('投票輪次')+' '+v.rounds].join('\n');
}
function solved(d,f){
  const v=d.view,{site,reason}=v.solution;
  return h`<section class="box stack">
    ${plate(d.game.story,'solved')}
    <div class="eyebrow">CASE CLOSED · ${number(d.game.story)}</div>
    <h2>${f.sites[site].name} · ${f.reasons[reason]}</h2>
    <p class="ending">${f.endings[reason]}</p>
    ${roster(d)}
    <span class="dim">${t('解碼嘗試')} ${v.tries} · ${t('投票輪次')} ${v.rounds}</span>
    <div class="row">${btn('save','另存結案紀錄','accent','','folder')}${btn('history','調查歷程')}${btn('files','虛擬檔案')}</div>
  </section>`;
}
function timeline(log,target,f){
  return h`<div class="stack">
    <div class="row apart"><h2>${t('調查歷程')}</h2>${btn('read','開啟卷宗')}</div>
    <ol class="log">${log.items.map(x=>h`<li><b class="seat">${x.seat}</b><span class="flex">
      <strong>${action(x.op)}</strong>
      ${x.item!=null&&(x.op==='ask'?f.questions[x.item]:f.objects[x.item])}
      ${x.result&&result(x.result)}</span>
      <small>${clockAt(x.at)}</small></li>`)}</ol>
    ${pageLinks(log,target)}
  </div>`;
}
export function room(d,tab,time,choice,log,target){
  const g=d.game,f=info(g.story);
  const tabs=[['evidence','調查板'],...g.phase==='radio'?[['radio','電台訪談'],['map','地圖與投票']]:[],['team','隊伍']];
  return h`<div class="stack" data-phase="${g.phase}" data-rev="${g.rev}">
    <div class="title">
      <div class="eyebrow">FILE ${number(g.story)} <i></i> ${t(phases[g.phase])}</div>
      <h1>${f.title}</h1>
      <small><bdi>${g.name}</bdi> · ${g.players}/${g.group?6:2} · ${t('有效至')} ${clockAt(g.until)}</small>
    </div>
    ${g.phase==='lobby'?lobby(d,f):target.history?timeline(log,target,f):g.phase==='solved'?solved(d,f):h`
      <nav class="tabs">${tabs.map(([op,label])=>btn('tab',label,tab===op?'on':'',op))}</nav>
      ${tab==='team'?team(d,f):tab==='map'?vote(d,f,choice):tab==='radio'?radio(d,f):evidence(d,f,time)}
    `}
  </div>`;
}
