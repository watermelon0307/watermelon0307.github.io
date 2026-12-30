// 芝芝 AI（os/Chizu.html）：上面是芝芝，下面是專案、程式碼、連接、技能四區。
// data-cz＝打開芝芝的某一頁（疊在這一頁上，關掉還留著）；data-go＝到餘溫的另一頁
import {h,set} from '../shared/markup.mjs';
const W=window.WOS,root=document.getElementById('chizu'),main=document.getElementById('ch-main'),layer=document.getElementById('ch-app');
const read=(k,d)=>{try {return JSON.parse(localStorage.getItem(k))??d;} catch {return d;}};
const P={
  bluu:'M5 8c1-4 13-4 14 0l.7 5c.4 8-15.8 8-15.4 0zM5 8C2 8 .8 16 4.1 15M19 8c3 0 4.2 8 .9 7M9 11.5v.3M15 11.5v.3M10 15q2 2.2 4 0M12 15v-1',
  today:'M12 4.2v1.6M12 18.2v1.6M4.2 12h1.6M18.2 12h1.6M6.5 6.5l1.1 1.1M16.4 16.4l1.1 1.1M6.5 17.5l1.1-1.1M16.4 7.6l1.1-1.1M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z',
  check:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8.8 12.2l2.2 2.2 4.4-4.6',
  day:'M5 6.5h14v13H5zM5 10.5h14M8.5 4.5v4M15.5 4.5v4',
  note:'M6 4.5h12v10l-4.5 5H6zM18 14.5h-4.5v5M9 9h6M9 12.5h3',
  memo:'M6 5.5h12v14H6zM9 3.8v3.4M15 3.8v3.4M9 11h6M9 14.5h4',
  flow:'M4.5 5h6v5h-6zM13.5 14h6v5h-6zM7.5 10v4a2.5 2.5 0 0 0 2.5 2.5h3.5',
  all:'M5 5h5.5v5.5H5zM13.5 5H19v5.5h-5.5zM5 13.5h5.5V19H5zM13.5 13.5H19V19h-5.5z',
  wallet:'M4 8V6a2 2 0 0 1 2-2h10v4M4 8h16v12H6a2 2 0 0 1-2-2ZM20 12h-4a2 2 0 0 0 0 4h4',
  board:'M5 5h4v14H5zM10.5 5h4v9h-4zM16 5h3v11.5h-3z',
  desk:'M4 4.5h7v7H4zM13 4.5h7v4h-7zM13 10.5h7v9h-7zM4 13.5h7v6H4z',
  files:'M4 7.5a2 2 0 0 1 2-2h3.6l2 2.3H18a2 2 0 0 1 2 2v6.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z',
  git:'M7 6.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM7 15.9a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM17 6.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM7 10v5.9M17 10c0 3.4-4.6 3.2-8.2 6.2',
  code:'M9 7.5L4.5 12 9 16.5M15 7.5l4.5 4.5-4.5 4.5M13.4 5.5l-2.8 13',
  app:'M12 4l7 4v8l-7 4-7-4V8zM5 8l7 4 7-4M12 12v8',
  bug:'M5 5.5h14v13H5zM8.3 9.5l2.7 2.5-2.7 2.5M12.6 15h3.4',
  chip:'M7.5 7.5h9v9h-9zM10.2 10.2h3.6v3.6h-3.6zM9.5 4.5v3M14.5 4.5v3M9.5 16.5v3M14.5 16.5v3M4.5 9.5h3M4.5 14.5h3M16.5 9.5h3M16.5 14.5h3',
  plug:'M9 4.5v4M15 4.5v4M7 8.5h10v2.8a5 5 0 0 1-10 0zM12 16.3v3.2',
  globe:'M12 3.8a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4zM3.8 12h16.4M12 3.8c5 5.2 5 11.2 0 16.4M12 3.8c-5 5.2-5 11.2 0 16.4',
  star:'M12 4c.7 4.7 3.3 7.3 8 8-4.7.7-7.3 3.3-8 8-.7-4.7-3.3-7.3-8-8 4.7-.7 7.3-3.3 8-8z',
  lock:'M12 3.8l7 2.6v5.2c0 4.2-2.8 7-7 8.6-4.2-1.6-7-4.4-7-8.6V6.4zM9 12l2.2 2.2L15.2 10',
};
const svg=d=>h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[d]}"/></svg>`;
const QUICK=[['#/today','今日','today'],['#/tasks','待辦','check'],['#/calendar','日程','day'],['#/notes','筆記','note'],['#/flow','自動化','flow'],['#/apps','全部','all']];
// 圖示、名稱、說明、目的地；說明後面的 id 是讀到真實狀態時要換掉的那一行
const AREAS=[
  ['bluu','布嚕與芝芝',[['bluu','Bluu.','健康、日常照護與布嚕小屋','Bluu.html'],['day','芝芝連動','挑選待辦、日程與支出','Bluu.html#chizu']]],
  ['projects','專案',[['board','專案看板','進度、任務與里程碑','#/projects'],['desk','工作空間','今天、釘選與桌面布局','Workspace.html','todo'],['files','檔案','文件、資料夾與回收站','Files.html'],['wallet','起司錢包','記帳、預算、訂閱與資產','#/ledger'],['memo','備忘錄','隨手記錄、搜尋與整理','#/notes?view=memo','memo']]],
  ['code','程式碼',[['git','GitHub','帶倉庫進來改，看過差異再推','GitHub.html','git'],['code','開發者控制台','編輯、預覽與發行 SDK 應用','Developer.html'],['app','我的應用','描述一句，做出小程式','Market.html#mine','apps'],['bug','開發者中心','API、Webhook 與執行紀錄','#/dev']]],
  ['connect','連接',[['chip','芝芝的模型','API Key、用途與上限','#/ai/models'],['globe','角色的模型','聊天角色使用的 AI','AI.html','ai'],['plug','MCP 服務','接上外部工具','#/ai/connect','mcp'],['all','萬物互聯','工具市集、外賣與 QQ','Connect.html']]],
  ['skills','技能',[['star','Skills','教芝芝做事的方法','#/ai/skills'],['flow','Flow Studio','工作流與背景執行','Flow.html'],['lock','權限','哪些事要先問你','#/ai/perms']]],
];
const row=([icon,name,text,to,id])=>h`<li><button class="ch-row" ${to[0]==='#'?'data-cz':'data-go'}="${to}">${svg(icon)}<span><b>${name}</b><em ${id?'data-live':'data-x'}="${id||''}">${text}</em></span></button></li>`;
// 從桌面直接進備忘時，先把畫面交給芝芝。返回入口或側滑預覽時才建立下層。
let mounted=false, visible=false, showing=false, revision=0;
const defaults=new Map();
function mount(){
  if (mounted) return;
  set(main,h`<section class="ch-hero">
    <p>想做什麼，直接說</p>
    <img src="chizu/peek.webp" alt="" width="316" height="400" decoding="async">
    <form><input id="ch-ask" name="ask" type="text" maxlength="2000" autocomplete="off" enterkeyhint="go" placeholder="幫我排這週的事…" aria-label="跟芝芝說"><button aria-label="交給芝芝"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5.5M6 11.2l6-6 6 6"/></svg></button></form>
    <nav aria-label="芝芝">${QUICK.map(([to,name,icon])=>h`<button data-cz="${to}">${svg(icon)}<span>${name}</span></button>`)}</nav>
  </section>
  <div class="ch-areas">${AREAS.map(([id,name,list])=>h`<section id="ch-${id}"><h2>${name}</h2><ul>${list.map(row)}</ul></section>`)}</div>`);
  for (const el of main.querySelectorAll('[data-live]')) defaults.set(el,el.textContent);
  mounted=true;
}

/* 讀得到真實狀態才寫，讀不到就留原本的說明 */
const say=(id,t)=>{const el=main.querySelector(`[data-live="${id}"]`);if (el&&t)el.textContent=t;};
function update(){
  const on=visible && layer.hidden && current();
  if (showing===on) return;
  showing=on;
  revision++;
  if (!on) return;
  mount();
  for (const [el,text] of defaults) if (el.textContent!==text) el.textContent=text;
  live(revision);
}
async function live(ticket) {
  const keys=window.WMCPVault?.keyFor||(k=>k),list=read(keys('warmth.connect.servers'),[]),on=Array.isArray(list)?list.filter(s=>s?.id&&s.on!==false):[],bad=on.filter(s=>s.err).length;
  if (on.length)say('mcp',`已接上 ${on.length-bad} 個${bad?`，${bad} 個要重連`:''}`);
  const apps=read('warmth.myapps',{})?.list?.length;if (apps)say('apps',`做了 ${apps} 個`);
  const memos=read('warmth.notes',{})?.notes,n=Array.isArray(memos)?memos.filter(x=>x&&!x.del&&!x.arch&&typeof x.sample!=='string').length:0;if (n)say('memo',`${n} 則`);
  const links=Object.keys(read('warmth.github.links',{})||{}).length;if (links)say('git',`帶進 ${links} 個檔案`);
  try {const r=await W.api('/api/providers'),l=Array.isArray(r)?r:r?.providers||r?.items||[],a=l.find(x=>x.active||x.isDefault||x.default)||l[0];
    if (a?.name && showing && revision===ticket && current()) say('ai',`目前用 ${a.name}`);} catch {/* 留原本的說明 */}
}


/* 芝芝：第一次要用才載入；關掉只是收起來，回來還在原處 */
let app=null, pending='';
// 僅在本分頁保留未送出的備忘。共用外層的草稿服務，避免每次切換筆記都加一次監聽器。
const owner=W.draftOwner?.(), scope=window.YWIdn?.scope || '';
let retired=false, drafts;
const current=()=>!retired && W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner;
W.onOwnerChange?.(()=>{retired=true;pending='';close();});
function memoStore(){
  if (!owner || !current()) return;
  return drafts ||= W.tabDraftStore?.('quick-memo',2000);
}
const memoDraft={
  current,
  read(pane){return memoStore()?.get(JSON.stringify([scope,pane]))||'';},
  edit(pane,text){memoStore()?.set(JSON.stringify([scope,pane]),text);}
};
function deliver(){
  if (!pending || !app?.contentWindow?.WOS?.open) return;
  const hash=pending;pending='';app.contentWindow.WOS.open(hash);
}
function open(hash) {
  if (!current()) return W.toast('帳號或身分已切換，請重新開啟芝芝');
  layer.hidden=false;root.classList.add('is-app');main.inert=true;
  update();
  if (app) {pending=hash;deliver();app.focus();return;}
  app=document.createElement('iframe');app.title='芝芝';app.allow='microphone; camera; clipboard-read; clipboard-write; fullscreen; screen-wake-lock';app.src='../chizu/index.html'+hash;
  // 啟動中連點不同捷徑時，只套用最後一個目的地。等芝芝自己的導覽也準備好。
  app.addEventListener('load',()=>{layer.classList.add('is-on');deliver();},{once:true});
  app.addEventListener('chizu-ready',deliver);
  layer.append(app);
}
function close() {
  layer.hidden=true;root.classList.remove('is-app');main.inert=false;
  if (!current()) { main.hidden=true; return; }
  mount();
  update();
}
const under=W.handleBack;
W.handleBack=()=>{
  if (under?.()) return true;
  if (layer.hidden) return false;
  try {if (app.contentWindow.WOS?.handleBack?.()) return true;} catch {/* 還沒載好 */}
  close();return true;
};
W.chizu={open,close,memoDraft,localNavigation:true};   // 芝芝自己的返回鍵會叫 close
// 從左邊緣往右滑：芝芝在進來的那一頁時整層跟著手指；在更裡面就只退一頁
const underDrag=W.nestDrag;
W.nestDrag=()=>{
  const n=underDrag?.();if (n||layer.hidden) return n||null;
  let edge=true;try {edge=app.contentWindow.WOS.atEntry();} catch {/* 還沒載好 */}
  const set=p=>{
    if (edge && p && current()) mount();
    layer.style.transform=edge&&p?`translateX(${p*100}%)`:'';
  };
  return {move:p=>set(Math.max(0,p)),end(p,v) {
    if (!(p>.35||v>.0006)) return set(0);
    if (!edge) return void W.handleBack();
    set(0);close();
  }};
};
root.addEventListener('click',e=>{
  const b=e.target.closest('button');if (!b) return;
  if (b.dataset.a==='back') return W.back();
  if (b.dataset.cz) return open(b.dataset.cz);
  if (b.dataset.go) W.go(b.dataset.go);
});
main.addEventListener('submit',e=>{e.preventDefault();const i=document.getElementById('ch-ask'),t=i.value.trim();i.blur();open('#/chat'+(t?'?ask='+encodeURIComponent(t):''));i.value='';});
// Chizu.html#/tasks 直接打開芝芝那一頁；#connect 捲到那一區
function fromHash(){
  const t=location.hash;
  if (t.length>1) history.replaceState(history.state,'',location.pathname+location.search);
  if (t.startsWith('#/')) return open(t);
  mount();
  if (t.length>1) document.getElementById('ch-'+t.slice(1))?.scrollIntoView();
}
addEventListener('hashchange',fromHash);
fromHash();
// onVisibility 訂閱時已會回報一次，避免連續讀兩次本機資料和服務商。
if (W.onVisibility) W.onVisibility(on=>{visible=on;update();});
else {visible=true;update();}
