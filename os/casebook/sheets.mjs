import {h} from '../shared/markup.mjs';
import {plate} from './art.mjs';
import {t} from './strings.mjs';
import {btn,tool,info,rules,clue,report,action} from './views.mjs';

export function sheet(title,body){
  return h`<div class="stack">
    <div class="row apart"><h2 tabindex="-1" id="heading">${t(title)}</h2>${tool('dismiss','關閉','close')}</div>
    ${body}
    <p role="alert" hidden id="warning"></p>
  </div>`;
}
export const authorize=()=>sheet('連接真人好友',h`<p>${t('會讀取你的好友名片和調查室。首次使用真人好友時，會以目前暱稱與頭像建立雲端名片。')}</p>
  <div class="row">${btn('connect','連接真人好友','accent')}${btn('dismiss','取消','quiet')}</div>`);
export const how=()=>sheet('玩法',rules());
export const stop=()=>sheet('停止追蹤',h`<p>${t('停止追蹤不會取消已送達的操作，請先核對進度。')}</p>
  ${btn('drop','停止追蹤','danger')}`);
export function story(index,logged){
  const f=info(index);
  return sheet(f.title,h`${plate(index,'detail')}
    <p>${f.brief}</p><p>${f.scene}</p>
    <small>${t('好友雙人或由群主發起 2–6 人調查。每個聊天室同時只能有一場。')}</small>
    ${logged?btn('peers','選擇夥伴','accent'):h`<p>${t('先登入雲端帳號並啟用真人好友，才能查看邀請和進度。')}</p>
      ${btn('account','登入雲端帳號','accent')}`}`);
}
export const peerName=p=>p.original&&p.name!==p.original?p.name+' / '+p.original:p.name;
export const category=kind=>t(kind==='group'?'我的群組':'真人好友');
export function peers(people,title){
  return sheet('選擇夥伴',h`<h3>${title}</h3>
    ${['direct','group'].map(kind=>people.some(p=>p.kind===kind)&&h`<div class="stack">
      <b>${category(kind)}</b>
      ${people.map((p,n)=>p.kind===kind&&h`<button type="button" data-act="choose" data-value="${n}"><bdi>${peerName(p)}</bdi></button>`)}
    </div>`)}
    ${!people.length&&h`<p>${t('請先新增開放邀請的好友或建立群組。')}</p>`}
    ${btn('friends','真人好友','outline')}`);
}
export function offer(p,title){
  return sheet('確認邀請',h`<div class="box stack"><strong>${title}</strong>
    <small>${category(p.kind)}</small><h3><bdi>${peerName(p)}</bdi></h3></div>
    <p>${t('會在這個聊天室貼出案件名稱和邀請卡。有效 24 小時。')}</p>
    <div class="row">${btn('send','發送邀請','accent')}${btn('peers','選擇夥伴','quiet')}</div>`);
}
export function review(d,op,value){
  const {game:g,view:v}=d,f=info(g.story);
  let body;
  if(op==='vote'){
    const site=f.sites[Math.floor(value/3)],reason=f.reasons[value%3];
    body=h`<h3>${site.name} · ${reason}</h3><p>${t('全員投票後會自動核對。隊友只能看到你是否投票。')}</p>`;
  }else if(op==='publish'){
    body=h`${clue(f,g.story,v.private.find(c=>c.id===value))}
      <p>${t('本場所有調查員都能看到時間與印記，分享後無法收回。')}</p>`;
  }else if(op==='agree'){
    body=h`<p>${t('本場預設關閉。全員同意後，每個人可以用自己的模型，傳送案情、已分享的證物與已問答的證詞。每次另行預覽確認。')}</p>
      <p>${t('可隨時撤回，已送往模型的資料無法收回。')}</p>`;
  }else if(op==='join'||op==='start'){
    body=h`<h3>${f.title} · <bdi>${g.name}</bdi></h3>
      ${op==='start'&&h`<div class="row">${v.roster.map(p=>h`<span class="tag"><bdi>${p.name}</bdi></span>`)}</div>`}
      <p>${t('以聊天室中的暱稱加入。開局後參與者固定，進度保留 30 天。離開群組、清除邀請或封鎖可能讓整組無法繼續。')}</p>`;
  }else if(['leave','close','decline'].includes(op)){
    body=h`<p>${t(op==='decline'||op==='leave'&&g.group&&g.phase==='lobby'?'這張邀請將無法再次使用。':'退出後，本場所有人都無法繼續。')}</p>`;
  }else throw Error('action');
  return sheet(action(op),h`${body}
    <div class="row">${btn('confirm',op==='publish'?'分享給隊伍':'確認',['leave','close','decline'].includes(op)?'danger':'accent')}
      ${btn('dismiss','取消','quiet')}</div>`);
}
export function copy(d){
  return sheet('另存結案紀錄',h`<p>${t('只新增下方這份文字檔，不含暱稱、密封證物、選票或模型內容。')}</p>
    <pre>${report(d)}</pre>
    <form data-form="copy" autocomplete="off"><label>${t('檔名')}<input name="title" maxlength="72"
      required value="${info(d.game.story).title} · ${d.game.seq}"></label>
    <button type="submit" class="accent">${t('新增檔案')}</button></form>`);
}
export function model(d){
  return sheet('預覽這一次的內容',h`<div class="box stack">
    <small>${t('將送往')} · ${t(d.mode==='own'?'自訂模型':'平台模型')}</small>
    <strong><bdi>${d.provider}</bdi> / <bdi>${d.model}</bdi></strong>
    <p>${t('可能消耗額度，最多產生 500 tokens。限本次使用，兩分鐘後失效。')}</p></div>
    <h3>${t('本機送出的提示詞與資料')}</h3><pre tabindex="0">${d.system}${'\n\n'}${d.prompt}</pre>
    <div class="row">${btn('generate','同意並生成一次','accent')}${btn('dismiss','取消','quiet')}</div>`);
}
export const waiting=()=>sheet('AI 主持',h`<p role="status">${t('正在等候模型…')}</p>${btn('dismiss','停止生成','danger')}`);
export const answer=text=>sheet('AI 主持',h`<p class="answer">${text}</p>
  <small>${t('這段 AI 內容只顯示在你的畫面，可能有誤。遊戲進度依伺服器判定。')}</small>`);
export const setup=()=>sheet('AI 主持',h`<p>${t('先設定可用的模型。')}</p>${btn('settings','設定','accent')}`);
