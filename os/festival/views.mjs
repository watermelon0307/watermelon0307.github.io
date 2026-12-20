import {sign,receiver,board as mailbox,author} from './rill-views.mjs';
import {h} from '../shared/markup.mjs';
import {optIn,summary,listen} from '../stage/cues.mjs';
import {proof,image} from '../stage/showcase.mjs';
import {artwork} from './scene.mjs';
import {t,lang} from './strings.mjs';

export const button=(act,text,id='',cls='')=>h`<button data-act="${act}" data-id="${id}" type="button" class="${cls}">${t(text)}</button>`;
export const submit=k=>h`<button type="submit" class="fill">${t(k)}</button>`;
export const date=d=>d?new Intl.DateTimeFormat(lang(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(d)):'';
const stamp=d=>h`<time datetime="${d}">${date(d)}</time>`;
const chip=k=>h`<span class="chip">${t(k)}</span>`;
const mode={planned:'預告',live:'現場',ended:'回看',cancelled:'已取消',mine:'我的場次'};
const edition={pending:'審核中',approved:'審核通過',hidden:'已下架',withdrawn:'已撤回',rejected:'未通過'};
const exits={next:'接下一幕',choose:'分支選項',end:'在此結局'};
const sets={twilight:'暮色天台',coast:'海岬燈塔',station:'日落車站',library:'深夜書屋',sky:'星河山谷',plain:'素色舞台'};
const mood={neutral:'平常',happy:'開心',angry:'生氣',sad:'難過',surprised:'驚訝',shy:'害羞',relaxed:'放鬆',think:'思考'};
const tracks={orbit:'近地軌道',paper:'紙飛機',signal:'海岸訊號'};
const marks=['star','flower','clap','light'];
const markNames=['星星','花朵','掌聲','燈光'];
const reasons={spam:'垃圾訊息',harass:'騷擾',privacy:'侵犯隱私',copyright:'侵犯著作權',minor:'不適合未成年人',other:'其他'};
export const rights=w=>t(w.rights==='original'?'原創作品':'已取得授權');
const errors={
  LINK_FESTIVAL_BUSY:'上一段還在演出，請稍候再播。',LINK_FESTIVAL_FULL:'已達播出上限。',
  LINK_FESTIVAL_REQUEST:'點播有變動，請重新核對。',rill_model:'請先設定可用的 AI 模型。',
  rill_empty:'AI 編排無效，沒有播出。',LOGIN:'請先登入 WARMTH 雲端帳號。',AUTH:'帳號已切換，請重新開啟。',MISSING:'公開展演服務尚未開放。',
  NET:'無法連上伺服器，請檢查網路後再試。',PENDING:'上一次操作尚未確認，請先處理。',
  STALE:'原稿或演出已變動，請重新核對。',FORM:'請檢查必填欄位。',LOCAL:'無法讀取完整劇本。請先在多角色劇場儲存並試演。',
  EVENT_EDITED:'這個待辦已有變動，請到行事曆確認。',FILE:'無法儲存，請確認檔名與剩餘空間。',
  LINK_SAFETY:'只可提交全年齡內容，請移除聯絡方式、外部連結與個人資料。',
  LINK_TOO_BIG:'內容太大，請縮短後再試。',LINK_FESTIVAL_ACCESS:'作品或場次已停止提供，或你沒有權限。',
  LINK_FESTIVAL_CHANGED:'演出已更新，請核對目前進度。',LINK_FESTIVAL_VOTE:'票數已變動，請選最高票的分支。',
  LINK_FESTIVAL_PHASE:'演出已更新，請核對目前進度。',LINK_FESTIVAL_SEAT:'請重新入場。',
  LINK_FESTIVAL_DATE:'請選擇三十天內的時間。',LINK_FESTIVAL_EXISTS:'已有同劇預告或其他演出進行中。',
  LINK_FESTIVAL_DUPLICATE:'已送出相同劇本，請查看我的投稿。',LINK_FESTIVAL_REPORTED:'已送出這個版本的檢舉。',
  LINK_FESTIVAL_SCRIPT:'請檢查字數、重複的角色名及分支。所有場景都須可到達且能通往結局。',
  LINK_FESTIVAL_INPUT:'請檢查必填欄位。',LINK_FESTIVAL_RATE:'每分鐘最多投稿一件，每天最多五件。',
  LINK_RATE:'操作過於頻繁，請稍後再試。',AUDIO:'這台裝置無法播放音樂。',no_voice:'目前沒有可用的本機語音，或朗讀正忙。'
};
export const message=e=>t(errors[e?.code]||errors[e?.message]||'操作未完成，請重新整理後再試。');
export const header=(connected,inside)=>h`<div>
  <button class="tool" data-act="back" aria-label="${t('返回')}"><svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5L8 12L15 19"/></svg></button>
  <button type="button" class="wordmark" data-act="home">ANGEL <i>Festival</i></button>
  ${connected&&h`<button class="tool" data-act="refresh" aria-label="${t('重新整理')}">↻</button>`}
  ${inside?button('program','場次表'):button('local','劇本送審')}
</div>`;
export function home(signed){
  return h`<section class="poster">
    ${artwork()}
    <div class="title">
      <b class="folio">ANGEL.NET　◆　LIVE THEATRE</b>
      <h1>${t('公開展演')}</h1>
      <p>${t('觀眾投票決定下一幕。平手時，由主持人選路。')}</p>
      ${signed?button('program','連接公開舞台','','gold'):button('account','登入雲端帳號','','gold')}
    </div>
  </section>
  <div class="grid">
    ${sign()}
    <article class="card">
      <h2>${t('入場須知')}</h2>
      <p>${t('連接時會使用真人好友名片，首次連接可能同步暱稱和頭像。舞台只顯示人數、票數、表情和點播總數。')}</p>
      <p>${t('演出供已登入的觀眾觀看和回看。沒有公開麥克風或自由留言，私人音樂房仍在群組電台。')}</p>
      <div class="row">${button('link','真人好友')}${button('air','群組電台')}</div>
    </article>
    <article class="card">
      <h2>${t('把劇本搬上舞台')}</h2>
      <p>${t('在多角色劇場寫好故事。先在本機核對公開版本，再決定是否送審。只有原作者或已取得授權的人才能投稿。')}</p>
      <div class="row">${button('local','預覽劇本','','fill')}${button('stage','多角色劇場')}</div>
    </article>
  </div>`;
}
export const search=q=>h`<form data-form="search" class="search">
  <input name="q" type="search" value="${q}" aria-label="${t('搜尋')}" maxlength="100" placeholder="${t('搜尋作品')}">
  ${submit('搜尋')}</form>`;
export const pager=(prev,next)=>h`<div class="row center">
    ${prev&&button('prev','上一頁')}${next!=null&&button('next','下一頁')}</div>`;
export function local(data,q,cursor){
  return h`<div class="spread"><h1>${t('我的劇本')}</h1>${button('stage','多角色劇場')}</div>
    <p>${t('選擇本機已儲存的版本。預覽不會上傳。')}</p>
    ${search(q)}
    ${!data.items.length?h`<p class="empty">${t('找不到符合的劇本。')}</p>`:h`<div class="grid">
    ${data.items.map(item=>h`<button class="slip" data-act="preview" data-id="${item.id}">
      <strong>${item.title}</strong><span>${stamp(item.updated)} · v${item.rev}</span>
    </button>`)}</div>`}
    ${pager(cursor>0,data.next)}`;
}
const attribution=w=>h`<span class="credit">${w.credit}　·　${rights(w)}</span>`;
function work(w){
  return h`<article class="card" data-work="${w.id}">
    <div class="spread"><span class="folio">N° ${w.id}　/　${w.scenes} ${t('幕')}</span>${w.mine&&chip(edition[w.status]||'審核中')}</div>
    <h2>${w.title}</h2>${attribution(w)}<p class="copy">${w.summary}</p>
    ${w.mine&&w.review&&h`<p class="msg">${w.review}</p>`}
    <div class="row">${w.status==='approved'&&button('shows','查看場次',w.id,'fill')}
    ${w.mine&&w.status==='approved'&&button('date','安排演出',w.id)}
    ${!w.mine?button('report','檢舉',w.id,'quiet'):w.status!=='withdrawn'&&button('withdraw','撤回作品',w.id,'warn')}</div>
  </article>`;
}
function ticket(show){
  const w=show.work;
  if(show.phase==='cancelled')return h`<article class="card">
    <div class="spread"><span class="folio">N° ${show.number}</span>${chip(mode.cancelled)}</div>
    <h2>${w.title}</h2>${stamp(show.due)}</article>`;
  return h`<button class="slip" data-phase="${show.phase}" data-act="show" data-id="${show.id}">
    <span class="spread"><span class="folio">N° ${show.number} ${w.mine?' · '+t('主持人'):''}</span>${chip(mode[show.phase])}</span>
    <strong>${w.title}</strong>${attribution(w)}
    <span class="copy">${w.summary}</span>${stamp(show.started||show.due)}
  </button>`;
}
const blank={live:'目前沒有進行中的演出。',planned:'目前沒有預告。',ended:'目前沒有可回看的場次。',mine:'你還沒有安排演出。'};
export function list(target,data){
  const {catalog,filter,query,stack,work:selected}=target;
  const tabs=catalog?{browse:'作品庫',mine:'我的投稿'}:{live:'現場',planned:'預告',ended:'回看',mine:'我的場次'};
  return h`<div class="spread"><h1>${selected?.title||t(catalog?'展演作品':'場次表')}</h1>
    <div class="row">${catalog?button('program','場次表'):button('catalog','作品庫')}
    ${button('local','劇本送審','','fill')}</div></div>
    <nav class="tabs">${Object.entries(tabs).map(([k,v])=>h`<button type="button" data-act="tab" data-id="${k}" aria-pressed="${String(filter===k)}">${t(v)}</button>`)}</nav>
    ${catalog&&search(query||'')}
    ${data.items.length?h`<div class="grid">${data.items.map(catalog?work:ticket)}</div>`:
      h`<div class="empty"><p>${t(catalog?filter==='mine'?'你還沒有符合條件的投稿。':'目前沒有符合條件的作品。':blank[filter])}</p>
      <div class="row center">${catalog?button('stage','多角色劇場'):filter==='live'&&button('tab','查看預告','planned')}
      ${!catalog&&filter!=='ended'&&button('tab','查看回放','ended')}</div></div>`}
    ${pager(stack.length,data.next)}`;
}

const showHeading=x=>h`<div class="spread summary">
  <div><div class="row">${chip(mode[x.phase])}<small>N° ${x.number}　${stamp(x.started||x.due)}</small></div>
    <h1>${x.work.title}</h1>${attribution(x.work)}
  </div>
  ${x.phase!=='ended'&&h`<small>${t('觀眾')}　<b id="audience">${x.audience}</b></small>`}
</div>`;
const moderation=w=>w.mine?button('withdraw','撤回作品',w.id,'quiet warn'):button('report','檢舉',w.id,'quiet');
const lack=()=>h`<p class="msg">${t('目前只可觀看。互動名額釋出後會自動入座。')}</p>`;
export function waiting(x,now){
  return h`${showHeading(x)}
    <article class="card"><p class="copy">${x.work.summary}</p>
    <p>${t('預計開演')}　${stamp(x.due)}</p>
    <p>${t('開演後最長三小時。開演時間過後一天內未開場，預告會自動取消。')}</p>
    ${!x.enrolled&&lack()}
    <div class="row">${x.work.mine&&x.enrolled&&h`${button('start','開演','','fill')}${button('cancel','取消場次','','warn')}`}
    ${Date.parse(x.due)>now&&button('calendar','加入行事曆')}${moderation(x.work)}</div></article>`;
}
const press=(a,key,label,num,pressed,disabled=false)=>h`<button type="button" data-act="${a}" data-id="${key}"
  ${pressed===null?'':h`aria-pressed="${String(pressed)}"`} ${disabled&&'disabled'}>
  <span>${label}</span><b>${num}</b></button>`;
const symbols=['✧','✿','👏','☼'];
export function votes(x,f,live){
  const host=x.work.mine,totals=live?x.totals:f.counts;
  if(!totals)return '';
  const {marks:amounts,votes:counts}=totals;
  return h`<section class="votes">
    ${f.choices.length>0&&h`<h2>${t('分支選項')}</h2>
      ${live&&h`<p>${t(host?'請推進到最高票的分支。若平手或沒人投票，由你決定。':'點選即可投票，再點一次撤票。每人一票，可改選。')}</p>`}
      <div class="poll">${f.choices.map((c,i)=>{
        if(!live||!x.enrolled)return h`<p class="tally"><span>${i===f.chosen?'✓ ':''}${c}</span><b>${counts[i]}</b></p>`;
        if(host)return press('fork',i,'→ '+c,counts[i],null,counts[i]<Math.max(...counts));
        return press('vote',i,c,counts[i],x.mine?.vote===i);
      })}</div>`}
    <div class="marks">${marks.map((k,i)=>{
      const label=symbols[i]+' '+t(markNames[i]);
      return live&&x.enrolled&&!host?press('mark',k,label,amounts[i],x.mine?.mark===k):
        h`<span>${label}　<b>${amounts[i]}</b></span>`;
    })}</div>
  </section>`;
}
const replayNav=(index,count)=>h`<div class="row center">
  ${index>0&&button('frame','上一句',index-1)}<b>${index+1} / ${count}</b>
  ${index<count-1&&button('frame','下一句',index+1,'fill')}
</div>`;
export function show(x,at,playing=false){
  const live=x.phase==='live',host=x.work.mine,f=x.frames[at],may=live&&host&&x.enrolled;
  return h`${showHeading(x)}
    <div class="stage">
      <div class="${f.direction?'play skin-'+f.direction.tone:'play'}">
        ${receiver(f,live)}
        <div class="screen">${f.direction?image(f):artwork(f)}<h2><span>${f.pos} · ${f.title}</span></h2></div>
        <div class="speech" aria-live="polite">
          <div class="spread"><strong>${f.speaker||t('旁白')}</strong>${chip(mood[f.feeling])}</div>
          <p id="words" class="copy" dir="auto">${f.text}</p>
        </div>
      </div>
      <aside>
        ${!live&&replayNav(at,x.frames.length)}
        ${live&&!x.enrolled&&lack()}
        ${may&&f.exit!=='choose'&&h`<div class="row">
          ${f.exit==='end'?button('end','結束演出','','fill'):button('cue',f.exit==='next'?'下一幕':'下一句','','fill')}
        </div>`}
        ${author(x)}
        <div id="votes">${votes(x,f,live)}</div>
        <div id="requests">${mailbox(x,f)}</div>
        <div class="row">
          ${button('history','台詞紀錄')}${button('voice','本機朗讀')}
          ${!live&&button('save','另存回放','','fill')}
        </div>
        ${f.direction&&h`<div id="ambience">${listen(f.direction.sound,playing)}</div>`}
        <div id="sound"></div>
        ${may&&h`<div class="mix"><b>${t('切換現場配樂')}</b>
          <div class="row">${Object.entries(tracks).map(([k,v])=>button('music',v,k))}
          ${x.track&&button('music','停止配樂')}</div>
        </div>`}
        <div class="spread">${may&&f.exit!=='end'&&button('end','提前結束','','warn')}
          ${moderation(x.work)}
        </div>
      </aside>
    </div>`;
}
export function sound(live,track,enabled,can,playing){
  const label=live?'聆聽配樂':'播放本句配樂';
  return h`<div class="row">
    <small>♫　${t(tracks[track]||'未播放配樂')}</small>
    ${can?(live||track)&&button('sound',enabled&&(live||playing)?'關閉配樂':label):
    h`<small>${t('這台裝置無法播放音樂。')}</small>`}
  </div>`;
}

export const dialog=(title,body)=>h`<div class="spread"><h2 id="heading">${t(title)}</h2>
  ${button('close','關閉','','quiet')}</div>
  ${body}<p id="warning" role="alert" hidden></p>`;
export const submitRow=(key='確認')=>h`<div class="row footer">${button('close','取消')}${submit(key)}</div>`;
export const confirm=(detail,submitKey='確認')=>h`<form data-form="confirm">${detail}${submitRow(submitKey)}</form>`;

function manuscript(doc){
  const roles=new Map(doc.roles.map(r=>[r.id,r.name]));
  return h`<div class="book" tabindex="0">
    ${!!roles.size&&h`<p>${t('舞台名')}　${[...roles.values()].join(' · ')}</p>`}
    ${doc.scenes.map((s,i)=>h`<section>
      <small>${t(sets[s.set])}</small>
      <h3>${i+1}　${s.title}</h3>
      ${doc.cues&&h`${summary(doc.cues[s.id],doc.roles)}${proof(i)}`}
      ${s.lines.map(l=>h`<p class="copy"><b>${roles.get(l.role)||t('旁白')}</b> · ${t(mood[l.feeling])}<br>${l.text}</p>`)}
      <strong>${t(exits[s.exit])}</strong>
      ${s.choices.map(o=>h`<p>${o.caption} → ${o.to.slice(1)}　${doc.scenes.find(x=>x.id===o.to)?.title}</p>`)}
    </section>`)}
  </div>`;
}
const field=(key,name,max,val='')=>h`<label>${t(key)}<input name="${name}" value="${val}" maxlength="${max}" autocomplete="off" required></label>`;
const note=(key,name,required)=>h`<label>${t(key)}<textarea rows="3" name="${name}" maxlength="300" ${required&&'required'}></textarea></label>`;
const check=key=>h`<label class="check"><input type="checkbox" name="confirm" required><span>${t(key)}</span></label>`;
export function preview(data,signed,connected){
  return h`<p>${t('以下為公開內容，不含私人角色設定、造型和排演進度。請逐句檢查所有分支及舞台名。')}</p>
    ${optIn(!!data.script.cues)}
    ${manuscript(data.script)}
    ${!signed?button('account','登入雲端帳號','','fill'):h`<form data-form="publish">
      ${field('公開劇名','title',30,Array.from(data.title).slice(0,30).join(''))}
      ${field('公開署名','credit',24)}
      ${note('公開簡介','summary',true)}
      <label>${t('授權')}<select name="rights" required>
        <option value="">${t('請選擇')}</option>
        <option value="original">${t('原創作品')}</option><option value="licensed">${t('已取得授權')}</option>
      </select></label>
      ${!connected&&h`<p>${t('連接時會使用真人好友名片，首次連接可能同步暱稱和頭像。舞台只顯示人數、票數、表情和點播總數。')}</p>`}
      ${check('已核對劇本與授權，同意提交人工審核。通過後將公開劇名、署名及簡介。演出內容可供已登入觀眾回看及另存。')}
      ${submitRow('提交審核')}
    </form>`}`;
}
export const schedule=w=>h`<form data-form="schedule">
  <h3>${w.title}</h3>${attribution(w)}
  <label>${t('預計開演')}<input name="due" type="datetime-local"></label>
  <p>${t('請使用本機時間，留空表示現在。三十天內可預告，每天最多四場。開演需由主持人手動確認。')}</p>
  ${check('同意公開這場演出的預告與回放。')}${submitRow('公開預告')}</form>`;
export const report=w=>h`<form data-form="report">
  <h3>${w.title}</h3>${attribution(w)}
  <label>${t('檢舉原因')}<select name="reason" required>
    <option value="">${t('請選擇')}</option>
    ${Object.entries(reasons).map(([k,v])=>h`<option value="${k}">${t(v)}</option>`)}
  </select></label>
  ${note('補充說明，請勿填入個人資料','words',false)}${submitRow('送出檢舉')}</form>`;
export const history=x=>h`<div class="history">${x.frames.map((f,i)=>{
  const body=h`<b>${f.pos}　${f.speaker||t('旁白')}</b><p class="copy">${f.text}</p>
    ${Number.isInteger(f.chosen)&&h`<span>→ ${f.choices[f.chosen]}</span>`}`;
  return x.phase==='ended'?h`<button type="button" data-act="frame" data-id="${i}">${body}</button>`:h`<article>${body}</article>`;
})}</div>`;
export const read=(line,voices,selected)=>h`<p class="copy">${line.text}</p>
  ${voices.length?h`<form data-form="voice"><label>${t('選擇本機語音')}
    <select name="voice" required>${voices.map(v=>h`<option value="${v.voiceURI}" ${v.voiceURI===selected&&'selected'}>${v.name} · ${v.lang}</option>`)}</select>
  </label><div class="row">${submit('朗讀')}${button('stop','停止朗讀')}</div></form>`:
  h`<p>${t('目前沒有可用的本機語音，或朗讀正忙。')}</p>`}`;
export const files=(docs,i)=>h`<form data-form="save">
  ${docs.length>1&&h`<nav class="row">${docs.map((_,n)=>button('section',String(n+1),n,n===i?'fill':''))}</nav>
    <p>${t('回放較長，請分卷另存。')}</p>`}
  <pre class="book" tabindex="0">${docs[i].text}</pre>
  ${field('檔名','title',100,docs[i].title)}${submitRow('另存到虛擬檔案')}</form>`;
