import {h} from '../shared/markup.mjs';
import {optIn,hint} from '../stage/cues.mjs';
import {proof} from '../stage/showcase.mjs';
import {parts,display,fields} from './document.mjs';
import {t,lang} from './strings.mjs';

export const btn=(action,label,key='',cls='')=>h`<button type="button" data-act="${action}" data-id="${key}" class="${cls}">${t(label)}</button>`;
export const submit=(label,cls='ink')=>h`<button class="${cls}" type="submit">${t(label)}</button>`;
export const primary=(action,label,key)=>btn(action,label,key,'ink');
const chip=k=>h`<span class="chip">${t(k)}</span>`;
const time=v=>h`<time datetime="${v}">${new Intl.DateTimeFormat(lang(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(v))}</time>`;
const kind=k=>k==='stage'?'共同編劇':'共同寫作';
const file=k=>k==='stage'?'劇本':'文字稿';
const phase=d=>d.phase==='offer'?(d.host?'已邀請':'邀請你加入'):({open:'合作中',declined:'已拒絕',expired:'已逾時',closed:'已結束'})[d.phase];
const peer=p=>p.remark?p.remark+' · '+(p.name??p.peer):p.name??p.peer;
const sign=name=>h`<bdi>${name}</bdi>`;
const badge=(d)=>h`<span class="by">${sign(peer(d))}</span>`;
const errors={
  TAKE_DEVICE:'裝置無法錄製或播放，請檢查權限，也可以選擇檔案。',
  TAKE_SHORT:'請至少錄製半秒鐘。',TAKE_FILE:'無法讀取，請選擇此瀏覽器可播放的短檔案。',
  TAKE_REVIEW:'請先播放試錄再送出。',TAKE_RIGHTS:'請先核對內容和分享權。',
  LINK_STUDIO_OPTIN:'試錄授權已變更，請重新核對。',LINK_STUDIO_TAKEN:'請先撤回自己的上一段試錄。',
  LINK_STUDIO_AUTHOR:'只能撤回自己的試錄。',LINK_STUDIO_MARKS:'每段最多八個標記。',
  NET:'連線中斷，請檢查網路後再試。',HTTP:'伺服器暫時無法回應。',LOGIN:'請先登入 WARMTH 雲端帳號。',
  AUTH:'帳號已切換，請重新開啟。',MISSING:'雲端服務尚未開通。',LINK_TOO_BIG:'內容過大，請分成較小的稿件。',
  LINK_STUDIO_ACCESS:'請核對好友關係與邀請。雙方須開啟私聊和邀請，且原邀請仍然有效。',
  LINK_STUDIO_CHANGED:'共同稿已更新，請再次核對。',LINK_STUDIO_CONFIRM:'請確認這次操作。',FRIEND:'好友資料已變動，請重新選擇。',
  LINK_STUDIO_INPUT:'請檢查必填欄位。',LINK_STUDIO_DOCUMENT:'請檢查稿件格式與大小。',
  LINK_STUDIO_LIMIT:'每人最多保留 12 筆待核對提案。',LINK_STUDIO_PENDING:'這一段已經有你的提案。',
  LINK_STUDIO_EXISTS:'同一份稿件已邀請這位好友，請查看合作清單。',
  LINK_STUDIO_FIELD:'請修改內容，並檢查空白、長度與換行。',LINK_STUDIO_CONFLICT:'這個位置已經修改過，請重新比對後再提案。',
  LINK_STUDIO_REQUEST:'重試內容不一致，請先查看合作清單。',LINK_RATE:'操作過於頻繁，請稍後再試。',
  LINK_SAFETY:'請移除連結、長數字、聯絡資料或不適合分享的內容。',
  LINK_FESTIVAL_SCRIPT:'請檢查字數、重複的角色名及分支。所有場景都須可到達且能通往結局。',
  NO_RECEIPT:'暫時找不到收據，請先核對合作清單。',PENDING:'請先核對上一筆操作。',TEXT:'文字稿限 120 行，每行 800 字，合計 8,000 字。請移除定位字元及只有空格的行。',
  missing_file:'找不到檔案，可能已移至回收站。',file_changed:'原稿已變動，請重新選稿。',name_conflict:'檔名重複，請換個名稱。',
  bad_filename:'請檢查檔名長度和特殊字元。',too_large:'內容過大，請分成較小的稿件。',out_of_space:'虛擬檔案空間不足。'
};
export const message=e=>{
  const reason=e?.data?.error||e?.message;
  const script=['empty_scene','role_name','loop','bad_choice','unreachable','bad_script','role_missing'].includes(reason);
  return t(errors[e?.code]||errors[reason]||(script?errors.LINK_FESTIVAL_SCRIPT:'操作未完成，請重新整理後再試。'));
};
export const header=(active,target)=>h`<div class="row">
  <button class="tool" data-act="back" aria-label="${t('返回')}"><svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5L8 12L15 19"/></svg></button>
  <button type="button" data-act="home" class="brand">ANGEL <i>Studio</i></button>
  ${active&&h`<button class="tool" data-act="refresh" aria-label="${t('重新整理')}">↻</button>`}
  ${target?btn('local','選稿'):btn('desk','合作清單')}
</div>`;
const artwork=()=>h`<svg viewBox="0 0 306 260" class="stationery" aria-hidden="true">
  <defs>
    <pattern id="rule" patternUnits="userSpaceOnUse" width="124" height="12"><path d="M0 4h124" stroke="#b6c7d8" stroke-width=".8"/></pattern>
    <linearGradient id="blue" x2="0" y2="1"><stop stop-color="#668bb9"/><stop offset="1" stop-color="#14315c"/></linearGradient>
    <linearGradient id="red" x2=".35" y2="1"><stop stop-color="#ffc09d"/><stop offset="1" stop-color="#bb5343"/></linearGradient>
  </defs>
  <path d="M-45 188Q100 99 89 212T306 125" fill="none" stroke="#95b1d6" stroke-dasharray="2 6" stroke-linecap="round" stroke-width="1.4"/>
  <g transform="translate(88 30) rotate(12 75 99)">
    <rect width="153" height="199" x="8" y="7" rx="5" fill="#11274b" opacity=".42"/>
    <rect width="153" height="199" x="4" y="4" rx="4" fill="#dde6f0"/>
    <rect width="153" height="199" rx="4" fill="#fffcf3"/>
    <path d="M24 0v199" stroke="#f2c7c4"/>
    <rect x="9" y="30" width="134" height="148" fill="url(#rule)"/>
    <path d="M32 21h36m5 0h18M35 62q20-10 7-14t-5 16q7 7 26-14l-7 14q10-7 19 0t23-5m-64 28h81m-81 12h60" stroke="#264571" fill="none" stroke-linecap="round" stroke-width="2"/>
    <g fill="none" stroke="#cc6453" transform="translate(113 140) rotate(-33)">
      <circle r="24"/><circle r="20" stroke-dasharray="1 2"/><path d="M0-15Q0 0 14 0Q0 0 0 15Q0 0-14 0Q0 0 0-15Z" fill="#cc6453"/>
    </g>
  </g>
  <g transform="translate(47 152) rotate(-14)">
    <path fill="url(#red)" d="M0 0Q-13-61 62-104Q62-70 37-54L55-60Q31-21 0 0"/>
    <path d="M-13 26Q8-24 47-80" stroke="#f8c69f" stroke-width="2" fill="none"/>
  </g>
  <g transform="translate(149 129) rotate(10)">
    <path fill="url(#blue)" d="M0 0Q35-116 133-125Q123-96 95-83L118-88Q106-69 81-60L99-61Q60-14 0 0"/>
    <path d="M-23 36Q39-61 117-113" fill="none" stroke="#f3ddb3" stroke-width="2.5"/>
  </g>
  <path d="M48 16v25m-12-12h24m201 155v27m-13-14h26M83 224v16m-8-8h16" stroke="#ffe9be" stroke-linecap="round" stroke-width="2"/>
</svg>`;
export function home(signed){
  return h`<section class="hero">
    ${artwork()}<div><b class="eyebrow">ANGEL.NET　/　02</b><h1>${t('雙人創作室')}</h1>
    <p>${t('一起寫完下一段。文字和台詞，每次修改都由彼此核對。')}</p>
    <div class="row">${btn('local','從原稿開始','','paper')}${signed?btn('desk','繼續合作','','glass'):btn('account','登入雲端帳號','','glass')}</div></div>
  </section>
  <div class="grid">
    <section class="card"><b class="eyebrow">01　/　DRAFT</b><h2>${t('選一份原稿')}</h2>
      <p>${t('先到虛擬檔案寫文字稿，或在劇場準備一份能演出的劇本。預覽只在這台裝置進行。')}</p>
      <div class="row">${btn('files','虛擬檔案')}${btn('stage','分鏡劇場')}</div></section>
    <section class="card"><b class="eyebrow">02　/　DUET</b><h2>${t('來自好友')}</h2>
      <p>${t('每次只邀請一人。好友接受後可以閱讀、提案、核准和另存共同稿。')}</p>
      <div class="row">${btn('desk','收到的邀請','inbox')}${btn('friends','真人好友')}</div></section>
    <section class="card"><b class="eyebrow">03　/　CUT</b><h2>${t('個人剪接台')}</h2>
      <p>${t('剪接你自己的影片、照片與聲音。加入字幕和配樂，在本機匯出。')}</p>
      <div class="row">${primary('reel','開啟剪接台')}</div></section>
  </div>
  <p class="hint">${t('合作需要雲端帳號。稿件不會自動公開或交給 AI，原稿與個人備註保留在本機。')}</p>`;
}
export function pending(p){
  return h`<aside><p>${t('上一筆操作尚未取得回覆。先查收據，避免重複送出。')}</p>
    <div class="row">${primary('lookup','查收據')}${p.args&&btn('retry','核對並重送原操作')}${btn('forget','停止追蹤')}</div>
  </aside>`;
}
const pager=(next,prev)=>h`<div class="row">${prev&&btn('prev','上一頁')}${next&&btn('next','下一頁')}</div>`;
export function local(data){
  const {query,items,total}=data;
  return h`<section class="card">
    <small>WARMTH OS　/　${total}</small><h1>${t('選一份原稿')}</h1>
    <p>${t('選取最新儲存的版本。文字稿以換行分段，劇本須可完整演出。')}</p>
    <form class="row search" data-form="search"><input name="q" type="search" maxlength="120" placeholder="${t('搜尋檔名')}" aria-label="${t('搜尋檔名')}" value="${query}">${submit('搜尋')}</form>
    <div class="row">${btn('files','虛擬檔案')}${btn('stage','分鏡劇場')}</div></section>
    ${items.length?h`<div class="grid">${items.map(x=>h`<button type="button" class="card slip" data-act="preview" data-id="${x.id}">
      <div class="spread">${chip(file(x.kind))}<small>v${x.rev}</small></div><strong>${sign(x.title)}</strong>
      <span>${t('預覽')}　↗</span></button>`)}</div>`:h`<p class="hint">${t('沒有符合的原稿。')}</p>`}
    ${pager(data.next,data.stack.length>1)}`;
}
export const explain=()=>h`<p class="hint">${t('邀請有效 24 小時。合作後連續 30 天沒有提案或回應，雙方將無法再存取共同稿。')}</p>`;
export function list(tgt,data){
  return h`<section class="card"><div class="spread"><h1>${t('合作清單')}</h1>${primary('local','發起合作')}</div>
    <div class="row">${[['desk','進行中'],['inbox','收到的邀請'],['archive','已結束']].map(([k,l])=>btn('desk',l,k,tgt.filter===k?'selected':''))}</div>
  </section>
  ${!data.items.length?h`<section class="card"><p>${t('這裡還沒有合作。')}</p></section>`:h`<div class="grid">${data.items.map(x=>h`<button type="button" class="slip card" data-act="room" data-id="${x.id}">
    <div class="spread">${chip(phase(x))}<small>${t(kind(x.kind))} · v${x.revision}</small></div>
    <strong>${x.title?sign(x.title):badge(x)}</strong>
    ${x.title&&badge(x)}${x.waiting>0&&h`<b class="accent">${t('待核對')}　${x.waiting}</b>`}
    ${time(x.at)}</button>`)}</div>`}
  ${pager(data.next,tgt.stack.length>1)}${explain()}`;
}

const describe=(f,v=f.value)=>h`<div class="words" dir="auto">${display(f,v)}</div>`;
function book(doc,write=false,index=0){
  const sections=parts(doc),set=sections[index]||sections[0];
  const mark=path=>doc.changes?.some(e=>e.path===path);
  const render=b=>h`<div class="lines">
    ${b.proof!=null&&proof(b.proof)}${b.items.map(f=>write?h`<button type="button" class="field" data-act="edit" data-id="${f.path}">
    <span class="spread"><small>${f.label} ${mark(f.path)&&chip('待核對')}</small><span aria-hidden="true">✎</span></span>
    ${describe(f)}</button>`:h`<div class="field"><small>${f.label}</small>${describe(f)}</div>`)}
    ${b.exit&&h`<p class="hint">●　${b.exit}</p>`}</div>`;
  return h`<section class="book">
    ${write?h`<div class="row chapter"><select id="section" aria-label="${t('跳至段落或場景')}">
      ${sections.map((b,i)=>h`<option value="${i}" ${set===b?'selected':''}>${b.name}</option>`)}</select>
      <small>${index+1} / ${sections.length}</small></div>
      <small>${t('點選欄位即可提案。雙方同意後才會改動共同稿。')}</small>${render(set)}
      <div class="spread">${index>0&&btn('part','上一節',index-1)}
      ${index<sections.length-1&&btn('part','下一節',index+1)}</div>`:
      sections.slice(1).map((b,i)=>h`<details ${!i?'open':''}><summary>${b.name}</summary>${render(b)}</details>`)}
  </section>`;
}
export const preview=(d,signed)=>h`<div class="row">${chip(file(d.kind))}<small>v${d.rev}</small></div>
  <h3>${sign(d.title)}</h3>
  ${d.kind==='stage'&&optIn(!!d.body.cues)}
  ${!d.body.cues&&h`<p>${t(d.kind==='text'?'只會分享文字，換行統一為一個分段。':'只會分享舞台名、台詞、情緒、場景與選項。')}</p>`}${book(d)}
  <div class="row">${signed?primary('peers','選擇好友'):primary('account','登入雲端帳號')}</div>`;
export const selectFriend=(people,selected)=>h`<p>${t('每次只邀請一人。好友接受後可以閱讀、提案、核准和另存共同稿。')}</p>
  ${!people.length&&h`<p>${t('找不到可邀請的好友。請核對私聊和邀請設定。')}</p>${btn('friends','真人好友')}`}
  ${people.map(p=>h`<button class="spread choose ${p.id===selected?'selected':''}" type="button" data-act="friend" data-id="${p.id}">
  ${badge(p)}<small>${p.id.slice(0,8)}　›</small></button>`)}`;
export function invitation(doc,p){
  return h`<div class="spread">${badge(p)}<small>${p.id.slice(0,8)}</small></div>
    <p>${t('確認後，作品會存入私人雲端工作室，好友私聊只收到邀請卡。接受後對方可以另存副本。')}</p>
    <p class="accent">${t('不要分享個資、聯絡資料、外部連結或未取得授權的作品。')}</p>
    <form data-form="offer">
      <label>${t('共同稿名稱')}<input name="title" maxlength="60" required value="${Array.from(doc.title).slice(0,60).join('')}"></label>
      ${doc.body.cues&&h`<small>${hint()}</small>`}${book(doc)}${explain()}
      <div class="spread">${badge(p)}<small>${p.id.slice(0,8)}</small></div>
      <label class="check"><input type="checkbox" name="ok" required><span>${t('我有分享權，已核對稿件與收件人。')}</span></label>
      <div class="row">${btn('peers','選擇好友')}${submit('送出好友邀請')}</div>
    </form>`;
}
const state=x=>({pending:'待核對',accepted:'已合併',rejected:'未採用',withdrawn:'已撤回'})[x];
const context=f=>f.section===f.label?f.label:f.section+' · '+f.label;
const diff=(f,before,after)=>h`<div class="diff">
  <div><small>−　${t('原文')}</small>${describe(f,before)}</div><div><small>＋　${t('提案')}</small>${describe(f,after)}</div>
</div>`;
function review(doc,entries){
  const fs=fields(doc);
  if(!entries.length)return h`<p class="hint">${t('目前沒有提案。')}</p>`;
  return entries.map(c=>{
    const f=fs.get(c.path);
    if(!f)return null;
    return h`<article class="card" data-change="${c.id}" data-state="${c.state}">
      <div class="spread">${chip(state(c.state))}<small>v${c.base} ${c.applied&&' → v'+c.applied}</small></div>
      <h3>${context(f)}</h3>
      <div class="spread">${c.mine?t('我'):badge(doc)}${time(c.decision||c.at)}</div>
      ${diff(f,c.before,c.after)}
      ${c.conflict&&h`<p class="accent">${t(errors.LINK_STUDIO_CONFLICT)}</p><small>${t('目前版本')}</small>${describe(f)}`}
      <div class="row">${c.state==='pending'?c.mine?btn('withdraw','撤回提案',c.id):
        [btn('reject','不採用',c.id),!c.conflict&&primary('accept','核對並合併',c.id)]:
        c.mine&&c.after!==f.value&&btn('again','以此重提',c.id)}
      ${btn('locate','回到原文',c.path)}</div>
    </article>`;
  });
}
export function room(d,tab,index,log,tgt){
  const active=d.phase==='open';
  return h`<section class="card cover" data-phase="${d.phase}" data-rev="${d.revision}" data-tick="${d.tick}">
    <div class="spread">${chip(phase(d))}<small>${t(kind(d.kind))} · v${d.revision}</small></div>
    <h1>${d.title?sign(d.title):badge(d)}</h1>
    ${d.title&&badge(d)}
    <div class="spread"><small>${t(d.until?'有效至':'最後更新')}　${time(d.until||d.at)}</small>
      ${active&&btn('save','另存副本')}</div>
    ${d.phase==='offer'&&h`<p>${t(d.host?'對方接受邀請後才能讀取共同稿。':'接受後，雙方都能查看、提案與另存。請只接受熟悉的好友邀請。')}</p>
      <div class="row">${d.host?btn('end','取消邀請'):[btn('decline','拒絕'),primary('join','接受邀請')]}</div>`}
    ${!active&&d.phase!=='offer'&&h`<p>${t('這份合作已無法存取，另存的個人副本仍然保留。')}</p>`}
    ${active&&(d.samples?h`<div class="spread takes-entry">
      <div class="row">${btn('takes','雙人試錄','','glass')}${btn('joint','共同剪接','','glass')}</div>
      <small>${d.samples.mode==='off'?(d.samples.peer==='off'?t('需雙方同意'):t('對方已選擇分享範圍')):t('片段')+' · '+d.samples.items.length+' / 2'}</small>
    </div>`:h`<small>${t('雙人試錄開發中')}</small>`)}
    ${active&&h`<div class="row tabs">${[['draft','共同稿'],['changes','待核對'],['history','修改紀錄']].map(([key,k])=>
      btn('tab',t(k)+(key==='changes'?' · '+d.changes.length:''),key,tab===key?'selected':''))}</div>`}
  </section>
  ${active&&(tab==='draft'?book(d,true,index):tab==='changes'?review(d,d.changes):
    [review(d,log.items),pager(log.next,tgt.stack.length>1)])}
  <div class="spread">${btn('desk','合作清單')}${active&&btn('end','結束合作','','danger')}</div>
  ${explain()}`;
}
const opLabels={join:'接受邀請',decline:'拒絕邀請',close:'結束合作',accept:'核對並合併',reject:'不採用',withdraw:'撤回提案'};
export const operation=(op,doc)=>op==='close'&&doc.phase==='offer'?'取消邀請':opLabels[op];
export function confirm(op,d,c){
  const field=c&&fields(d).get(c.path);
  return h`<div class="spread">${badge(d)}<small>${t(kind(d.kind))} · v${d.revision}</small></div>
    ${d.title&&h`<h3>${sign(d.title)}</h3>`}
    ${field&&[h`<h3>${context(field)}</h3>`,diff(field,c.before,c.after)]}
    <p>${t(({
      join:'接受後，雙方都能查看、提案與另存。請只接受熟悉的好友邀請。',
      decline:'拒絕後會清除這份邀請的雲端稿件。',
      close:'這會清除雙方的共同稿、待核對提案與修改紀錄，無法復原。已另存的副本不受影響。',
      accept:'同意後會產生共同稿的新版本，這次核對會寫入修改紀錄。',
      reject:'此提案會移至修改紀錄，保留目前的共同稿。',withdraw:'此提案會移至修改紀錄，保留目前的共同稿。'
    })[op])}</p>
    <div class="row">${btn('close','返回')}${btn('confirm',operation(op,d),'',op==='close'||op==='decline'?'remove':'ink')}</div>`;
}
export function editor(f,draft,changed,current){
  const multi=f.path.startsWith('line.')||f.path.startsWith('text.');
  const old=f.value;
  return h`<small>${context(f)} · v${draft.rev}</small>
    <section class="excerpt"><small>${t('原文')}</small>${describe(f,old)}</section>
    ${changed&&h`<p class="accent">${t('共同稿有更新。請比對目前版本，再保留你的草稿。')}</p>
      <section class="excerpt"><small>${t('目前版本')}</small>${describe(current)}</section>`}
    <form data-form="proposal"><label>${t('我的修改')}
      ${f.options?h`<select name="after">${f.options.map(o=>h`<option value="${o.value}" ${draft.value===o.value?'selected':''}>${o.name}</option>`)}</select>`:
        multi?h`<textarea name="after" rows="6" maxlength="${f.path.startsWith('text.')?1600:f.limit}">${draft.value}</textarea>`:
        h`<input name="after" maxlength="${f.limit}" required value="${draft.value}">`}
      </label>
      ${multi&&h`<small>${t(f.path.startsWith('text.')?'一次修改一行，可留空。':'台詞最多 600 字。')}</small>`}
      <div class="row">${btn('discard','放棄修改')}${changed?primary('rebase','比對後繼續'):submit('核對提案')}</div></form>`;
}
export function check(d,f,value){
  return h`<div class="spread">${badge(d)}<small>v${d.revision}</small></div><h3>${context(f)}</h3>
    ${diff(f,f.value,value)}<p>${t('送出後對方就能看到這項修改。每人最多保留 12 筆待核對提案。')}</p>
    <div class="row">${btn('revise','繼續修改')}${primary('propose','送出提案')}</div>`;
}
export const save=d=>h`<p>${t('另存目前的共同稿，不含待核對提案。原稿和已有檔案不會被改寫。')}</p>
  <form data-form="save"><label>${t('檔名')}<input name="title" maxlength="100" required value="${d.title.replace(/[\\/]/g,'－')+' · v'+d.revision}"></label>
    <div class="row">${btn('close','返回')}${submit('另存到虛擬檔案')}</div></form>`;
