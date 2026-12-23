/* GitHub 倉庫（os/GitHub.html）：看檔案 → 勾選帶進虛擬檔案 → 改完看差異 → 你按確認才推。
   連線在 github-api.js，和虛擬檔案的對照在 github-files.mjs；這裡只有畫面。
   Token 用 os/mcp-vault.js 加密存在這台；只有輸入框和這個模組的變數碰得到明文。 */
import {h,set} from './shared/markup.mjs';
import {uuid} from './shared/uuid.mjs';
import {connect,parseRepo,goodBranch,goodToken,tokenKind,leaks,toText,SITE} from './github-api.js';
import {createSync,blocked,MAX_FILES} from './github-files.mjs';

const W=window.WOS,V=window.WMCPVault;
const $=sel=>document.querySelector(sel);
const root=$('#gh'),view=$('#view'),bar=$('#bar'),dialog=$('dialog'),modal=$('#modal'),feedback=$('#feedback'),failure=$('#failure');
const SECRET='github',ROWS=200;
const sync=createSync({api:W.api,store:localStorage,owner:()=>W.draftOwner(),uuid});
const state={view:'home',closed:false,busy:false,writing:false,epoch:0,home:null,repo:null,push:null,done:null,counts:{}};
let secret=null,client=connect(),control=null;   // secret：{token,login,kind}
const pictures=[];

const WHY={
  token:'GitHub 不接受這把 Token：可能過期、被撤銷或貼漏了。請重新產生一把再換上。',
  bad_token:'這看起來不是 GitHub Token。請整段複製，前後不要有空白或換行。',
  forbidden:'這把 Token 沒有這個權限。看檔案要「Contents：Read-only」，推送要「Contents：Read and write」；改 .github/workflows 還要「Workflows」。',
  missing:'找不到。可能是名稱打錯、分支已經刪掉，或這把 Token 沒有開放這個倉庫。',
  empty:'這個倉庫還沒有任何檔案。先在 GitHub 上建立第一個檔案再來。',
  network:'連不到 GitHub。可能是網路到不了，也可能是這個倉庫改過名字。內容都沒有變動，稍後再試。',
  slow:'等太久沒有回應，已經停下來。內容都沒有變動，換個網路再試一次。',
  server:'GitHub 那邊暫時出錯，稍後再試。',blocked:'GitHub 不提供這個倉庫的內容。',
  refused:'GitHub 沒有接受這次請求。',invalid:'GitHub 沒有接受這次請求。',bad_reply:'GitHub 回傳的內容看不懂，先停下來了。',
  bad_repo:'倉庫要寫成「擁有者/倉庫名」，或貼上 GitHub 網址。',bad_branch:'分支名稱只能用英文、數字、- _ . /，開頭要是英文或數字。',
  moved:'GitHub 上的分支剛剛又有人推送過，所以什麼都沒有送出。已經重新比對，請再看一次差異。',
  taken:'這個分支名稱已經有人用了，換一個再推。',
  unsure:'送出之後沒有收到回覆，不確定有沒有成功。請到 GitHub 看一下這個分支，不要馬上重推。',
  leak:'內容裡有像金鑰的文字，沒有送出。',changed_local:'你看過差異之後，檔案又改過了，所以沒有送出。已經重新比對，請再看一次。',
  stopped:'已經停下來。',out_of_space:'虛擬檔案的空間滿了。',profile_changed:'帳號已切換，請重新打開這一頁。',
  locked:'這台裝置打不開之前存的 Token，請重新填一次。',vault:'這個瀏覽器沒辦法加密保存 Token，所以沒有存。請用 HTTPS 的正式網址，並關掉無痕模式。',
  binary:'這不是文字檔。',
};
const SKIP={binary:'不是文字檔',large:'超過 128 KB',link:'捷徑檔',submodule:'子模組',edited:'你改過，沒有覆蓋',name_conflict:'同一個資料夾已有同名檔案',
  bad_filename:'檔名不能用（太長或有特殊字元）',folder_depth:'資料夾太多層',too_large:'超過 128 KB',missing:'GitHub 上找不到內容',bad_reply:'內容讀不出來',file_changed:'檔案剛剛被改過'};
const kb=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(n<10240?1:0)+' KB':(n/1048576).toFixed(1)+' MB';
const day=at=>at?new Intl.DateTimeFormat('zh-Hant',{year:'numeric',month:'numeric',day:'numeric'}).format(at):'';
const extOf=name=>/\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase()||'';
const ICON={dir:'M2 6a2 2 0 012-2h5l3 3h8a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2zM2 11h20',file:'M5 2h9l5 5v15H5zM14 2v6h5',branch:'M7 4v16M7 12c0-4 10-1 10-7M7 4a1 1 0 1 0 .01 0M7 20a1 1 0 1 0 .01 0M17 5a1 1 0 1 0 .01 0',
  lock:'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',out:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',check:'m5 12 5 5 9-10',right:'m9 5 7 7-7 7'};
const svg=k=>h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const button=(op,label,cls='',id='')=>h`<button type="button" data-op="${op}" data-id="${id}" class="${cls}">${label}</button>`;
const out=(url,label,cls='')=>h`<a class="btn ${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${label}${svg('out')}</a>`;
const kit=()=>import('./work-files.js').then(()=>window.YWWork);

function say(text='',bad=false) {
  const target=dialog.open?failure:feedback;
  target.classList.toggle('error',bad);
  target.textContent=text;
}
function explain(e) {
  const code=e?.data?.error||e?.code||e?.message;
  if (code==='rate') {
    const when=e.reset>Date.now()?'，大約 '+new Intl.DateTimeFormat('zh-Hant',{hour:'2-digit',minute:'2-digit'}).format(e.reset)+' 之後再試':'，過一陣子再試';
    return (e.guest?'沒有 Token 時，GitHub 每小時只給 60 次查詢':'GitHub 的查詢次數暫時用完了')+when+'。';
  }
  return WHY[code]||'沒有完成，請再試一次。';
}
const next=()=>{control?.abort();control=new AbortController();client=connect({token:secret?.token||'',signal:control.signal});return ++state.epoch;};
// 離開這一頁就停掉還在讀的；帶進來和推送已經動手了，讓它做完。
function leave() {
  if (!state.busy||state.writing)return;
  control?.abort();
  if (dialog.open&&$('#look'))shut();
  control=new AbortController();client=connect({token:secret?.token||'',signal:control.signal});
}
const stale=epoch=>{
  if (state.closed||!W.isCurrentProfile()) { close();return true; }
  return epoch!==state.epoch;
};
function shut() {
  if (dialog.open)dialog.close();
  for (const url of pictures.splice(0))URL.revokeObjectURL(url);
  modal.replaceChildren();failure.textContent='';
}
function close() {
  if (state.closed)return;
  state.closed=true;state.epoch++;control?.abort();
  secret=null;client=connect();
  Object.assign(state,{home:null,repo:null,push:null,done:null});
  shut();view.replaceChildren();bar.hidden=true;say(WHY.profile_changed,true);
}
async function run(fn,waiting='讀取中…') {
  if (state.busy||state.closed||!W.isCurrentProfile())return;
  state.busy=true;root.setAttribute('aria-busy','true');$('#reload').disabled=true;
  say(waiting);
  const box=dialog.open?failure:feedback;
  try { await fn(); if (waiting&&box.textContent===waiting)box.textContent=''; }
  catch(e) {
    if ((e?.data?.error||e?.message)==='profile_changed')close();
    else if (e?.code==='stopped') { if (box.textContent===waiting)box.textContent=''; }
    else if (!state.closed)say(explain(e),true);
  } finally { state.busy=state.writing=false;root.setAttribute('aria-busy','false');$('#reload').disabled=false; }
}
function open(title,content) {
  shut();
  set(modal,h`<div class="line"><h2 id="task">${title}</h2>${button('close','關閉','plain')}</div>${content}`);
  dialog.showModal();dialog.scrollTop=0;
}
function head(title,over='WARMTH OS') { $('#title').textContent=title;$('#title').toggleAttribute('data-no-hans',state.view!=='home');$('#over').textContent=over;$('#over').toggleAttribute('data-no-hans',state.view!=='home'); }

// ---------- 首頁 ----------
function render() {
  if (state.closed)return;
  bar.hidden=true;
  if (state.view==='repo')return drawRepo();
  if (state.view==='push')return state.done?drawDone():drawPush();
  head('GitHub 倉庫');
  drawHome();
}
const askRepo=()=>h`<form id="pick" class="row one"><input name="repo" placeholder="擁有者/倉庫名，或貼上網址" aria-label="倉庫" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" data-no-hans><button type="submit">打開</button></form>`;
function linkCards() {
  const links=sync.links();
  if (!links.length)return '';
  return h`<section><h2>帶進來的倉庫</h2><div class="cards">${links.map(l=>{
    const n=state.counts[l.id],total=Object.keys(l.files).length;
    return h`<article class="card"><div class="line"><b data-no-hans>${l.title||'GH·'+l.repo.split('/')[1]}</b><span class="tag ${n?'on':''}" data-count="${l.id}">${n==null?total+' 個檔案':n?n+' 個有改動':'沒有改動'}</span></div>
      <small data-no-hans>${l.repo} · ${l.branch}</small>
      <div class="row">${button('changes','看改動','primary',l.id)}${button('folder','打開資料夾','',l.id)}${button('forget','移除紀錄','plain',l.id)}</div></article>`;
  })}</div></section>`;
}
function drawHome() {
  const home=state.home;
  if (!secret) return set(view,h`<section class="hero"><h2>把倉庫帶進來改</h2>
      <p>看檔案、勾幾個帶進虛擬檔案，自己改，或分享給 TA 一起改。改完先看差異，你按確認才會推回 GitHub；TA 不能推送。</p></section>
    ${linkCards()}
    <section class="card"><h2>連接你的 GitHub</h2>
      <ol><li>打開 GitHub 的「Fine-grained personal access token」頁面。</li>
        <li>Repository access 選「Only select repositories」，<b>只勾要用的那一個倉庫</b>。</li>
        <li>Repository permissions 的 Contents：只看選 Read-only，要推送選 Read and write。</li>
        <li>期限設短一點，產生後整段複製，貼到下面。</li></ol>
      <div class="row">${out(SITE+'/settings/personal-access-tokens/new','到 GitHub 產生 Token')}</div>
      <form id="login"><label>Token<input name="token" type="password" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="255" required data-no-hans></label>
        <button type="submit" class="primary">連接</button></form>
      <small>加密後只留在這台裝置。不會進雲端存檔、備份、匯出和聊天，TA 也看不到。換裝置要重新填。</small></section>
    <section class="card"><h2>只看公開倉庫</h2><p>不用 Token，可以看和帶入，不能推送。每小時約 60 次查詢。</p>${askRepo()}</section>`);
  const q=home?.q||'',term=q.toLowerCase(),rows=(home?.repos||[]).filter(r=>!term||r.repo.toLowerCase().includes(term));
  set(view,h`<section class="hero me"><span class="face" aria-hidden="true">${secret.login.slice(0,1).toUpperCase()}</span>
      <div><b data-no-hans>${secret.login}</b><small>${secret.kind==='fine'?'只限你選的倉庫':'舊式 Token'} · 只存在這台</small></div>${button('account','管理','light')}</section>
    ${secret.kind!=='fine'&&h`<p class="warnbox">你用的是舊式 Token，通常能動到你所有的倉庫。建議換成只給單一倉庫的 Fine-grained Token。</p>`}
    ${linkCards()}
    <section><div class="line"><h2>倉庫</h2><small>${home?.repos?home.repos.length+(home.more?'+':'')+' 個':''}</small></div>
      ${home?.repos?.length>6&&h`<input type="search" id="filter" placeholder="找倉庫" aria-label="找倉庫" value="${q}" maxlength="100" data-no-hans>`}
      ${home?.repos&&h`<div class="rows">${rows.map(r=>h`<button type="button" class="item" data-op="repo" data-id="${r.repo}">${svg(r.private?'lock':'dir')}
        <span><b data-no-hans>${r.repo}</b><small>${r.private?'私人':'公開'}${r.archived&&' · 已封存'}${r.pushed&&' · '+day(r.pushed)}</small>${r.about&&h`<small class="about" data-no-hans>${r.about}</small>`}</span>${svg('right')}</button>`)}
        ${!rows.length&&h`<p class="empty">${home.repos.length?'沒有符合的倉庫。':'這把 Token 沒有開放任何倉庫。到 GitHub 的 Token 設定加上倉庫，再回來重新整理。'}</p>`}</div>`}
      ${home?.more&&h`<small>只列最近更新的 300 個，其他的直接輸入名稱打開。</small>`}
    </section>
    <section class="card"><h2>打開指定的倉庫</h2><p>別人的公開倉庫也可以。</p>${askRepo()}</section>`);
}
async function goHome(reload=false) {
  Object.assign(state,{view:'home',repo:null,push:null,done:null});
  const epoch=next();
  render();count(epoch);
  if (!secret||state.home?.repos&&!reload)return;
  const found=await client.repos();
  if (stale(epoch))return;
  state.home={...found,q:state.home?.q||''};
  render();
}
// 首頁上每個倉庫有幾個改動。在本機算，不連網。
async function count(epoch) {
  for (const link of sync.links()) {
    let n;
    try { n=(await sync.changes(link)).items.length; } catch { continue; }
    if (stale(epoch))return;
    state.counts[link.id]=n;
    const tag=[...view.querySelectorAll('[data-count]')].find(el=>el.dataset.count===link.id);
    if (tag) { tag.textContent=n?n+' 個有改動':'沒有改動';tag.classList.toggle('on',!!n); }
  }
}
async function login(form) {
  const token=form.elements.token.value.trim();
  if (!goodToken(token))throw Error('bad_token');
  const epoch=next(),me=await connect({token,signal:control.signal}).me();
  if (stale(epoch))return;
  const saved={token,login:me.login,kind:tokenKind(token)};
  try { await V.putSecret(SECRET,saved); } catch { throw Error('vault'); }
  if (stale(epoch))return;
  secret=saved;form.reset();state.home=null;shut();
  await goHome(true);
}
function account() {
  open('GitHub Token',h`<p>目前是 <b data-no-hans>${secret.login}</b>。Token 加密存在這台裝置，換裝置要重新填。</p>
    <form id="login"><label>換一把 Token<input name="token" type="password" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="255" required data-no-hans></label><button type="submit" class="primary">換上</button></form>
    <p>中斷連接會刪掉這台的 Token。帶進來的檔案都會留著。要完全作廢，請到 GitHub 撤銷。</p>
    <div class="row">${out(SITE+'/settings/personal-access-tokens','到 GitHub 管理')}${button('logout','中斷連接','warn')}</div>`);
}

// ---------- 看倉庫 ----------
async function openRepo(name,branch='') {
  const epoch=next(),info=await client.repo(name);
  if (stale(epoch))return;
  if (!info.branch)throw Object.assign(Error('empty'),{code:'empty'});
  const at=branch||info.branch,[names,snap]=await Promise.all([client.branches(info.repo),client.snapshot(info.repo,at)]);
  if (stale(epoch))return;
  state.view='repo';
  state.repo={info,branches:names.names.includes(at)?names.names:[at,...names.names],more:names.more,snap,dir:'',q:'',picked:new Map(),limit:ROWS,loaded:new Set(['']),result:null};
  render();view.scrollTop=0;
}
const inside=(r,dir)=>r.snap.entries.filter(e=>!e.dir&&e.path.startsWith(dir+'/'));
const usable=e=>!e.dir&&!blocked(e);
function drawRepo() {
  const r=state.repo,{snap,info}=r,prefix=r.dir?r.dir+'/':'',term=r.q.toLowerCase();
  head(info.repo.split('/')[1],info.repo.split('/')[0]);
  const all=(term?snap.entries.filter(e=>!e.dir&&e.path.toLowerCase().includes(term)):
    snap.entries.filter(e=>e.path.startsWith(prefix)&&!e.path.slice(prefix.length).includes('/'))).sort((a,b)=>b.dir-a.dir||a.path.localeCompare(b.path));
  const parts=r.dir?r.dir.split('/'):[],link=sync.find(info.repo),known=new Set(Object.values(link?.files||{}).map(f=>f.path));
  set(view,h`<section class="card tools"><label class="branch">${svg('branch')}<select id="branch" aria-label="分支" data-no-hans>${r.branches.map(b=>h`<option ${b===snap.branch?'selected':''}>${b}</option>`)}</select></label>
      <input type="search" id="search" placeholder="在這個倉庫找檔案" aria-label="找檔案" value="${r.q}" maxlength="120" data-no-hans>
      ${r.more&&h`<small>分支太多，只列前 300 個。</small>`}
      ${snap.partial&&h`<small>這個倉庫很大，GitHub 沒有一次給完整清單。請一層一層打開資料夾，整個資料夾勾選先不能用。</small>`}
      ${link&&link.branch!==snap.branch&&h`<small>「<span data-no-hans>${link.title}</span>」目前跟著 <span data-no-hans>${link.branch}</span>。從這裡再帶入，之後就改和 <span data-no-hans>${snap.branch}</span> 比對。</small>`}</section>
    ${r.result&&drawResult(r.result)}
    ${!term&&h`<nav aria-label="位置" data-no-hans>${button('dir',info.repo.split('/')[1],parts.length?'plain':'plain here','')}${parts.map((p,i)=>h`<span aria-hidden="true">/</span>${button('dir',p,i===parts.length-1?'plain here':'plain',parts.slice(0,i+1).join('/'))}`)}</nav>`}
    <div class="rows">${all.slice(0,r.limit).map(e=>{
      const why=blocked(e),name=term?e.path:e.path.slice(prefix.length),group=e.dir&&!snap.partial?inside(r,e.path).filter(usable):[],n=group.filter(x=>r.picked.has(x.path)).length;
      const off=e.dir?!group.length:!!why,on=e.dir?n>0&&n===group.length:r.picked.has(e.path);
      return h`<div class="pickrow"><label class="tick"><input type="checkbox" data-pick="${e.path}" aria-label="勾選 ${name}" ${on?'checked':''} ${off?'disabled':''} ${n&&!on?'data-some':''}></label>
        <button type="button" class="item" data-op="${e.dir?'dir':'look'}" data-id="${e.path}">${svg(e.dir?'dir':'file')}<span><b data-no-hans>${name}</b><small>${e.dir?snap.partial?'資料夾':inside(r,e.path).length+' 個檔案'+(n&&!on?'，已勾 '+n:''):[why?SKIP[why]:kb(e.size),known.has(e.path)&&'已帶進來'].filter(Boolean).join(' · ')}</small></span>${e.dir&&svg('right')}</button></div>`;
    })}${!all.length&&h`<p class="empty">${term?'找不到這個檔名。':'這裡沒有檔案。'}</p>`}</div>
    ${all.length>r.limit&&button('more','再顯示 '+Math.min(ROWS,all.length-r.limit)+' 個（共 '+all.length+'）')}`);
  for (const el of view.querySelectorAll('[data-some]'))el.indeterminate=true;
  drawBar();
}
function drawBar() {
  const picked=[...state.repo.picked.values()],size=picked.reduce((n,e)=>n+e.size,0),over=picked.length>MAX_FILES;
  bar.hidden=!picked.length;
  if (picked.length)set(bar,h`<div><b>已勾 ${picked.length} 個 · ${kb(size)}</b><small>${over?'一次最多 '+MAX_FILES+' 個，請先取消一些':'放進「GH·'+state.repo.info.repo.split('/')[1]+'」'}</small></div>${button('unpick','清除','plain')}<button type="button" class="primary" data-op="bring" ${over?'disabled':''}>帶進來</button>`);
}
function drawResult(o) {
  const text=[o.added&&'新增 '+o.added+' 個',o.updated&&'更新 '+o.updated+' 個',o.same&&o.same+' 個本來就是最新'].filter(Boolean).join('、');
  return h`<section class="card result ${o.stopped?'bad':''}" role="status"><b>${o.stopped?'做到一半停下來了':o.skipped.length&&!text?'這些都沒有帶進來':'帶進來了'}</b>
    <p>${text}${text&&'。'}${o.stopped&&explain({message:o.stopped,code:o.stopped})+' 還有 '+o.left+' 個沒處理，已經帶進來的都留著，再按一次會接著做。'}</p>
    ${o.skipped.length>0&&h`<details ${o.skipped.length<6?'open':''}><summary>跳過 ${o.skipped.length} 個</summary><ul>${o.skipped.slice(0,100).map(s=>h`<li><span data-no-hans>${s.path}</span><small>${SKIP[s.why]||'沒有完成'}</small></li>`)}</ul></details>`}
    <p>想讓 TA 一起改，到虛擬檔案打開這個資料夾，按「分享」選角色。內容會送到你用的 AI 服務。</p>
    <div class="row">${button('folder','打開資料夾','primary',o.link.id)}${button('dismiss','知道了','plain')}</div></section>`;
}
async function enter(dir) {
  const r=state.repo,epoch=state.epoch;
  if (r.snap.partial&&dir&&!r.loaded.has(dir)) {
    const row=r.snap.entries.find(e=>e.path===dir&&e.dir);
    if (!row)return;
    const got=await client.tree(r.snap.repo,row.sha,dir+'/');
    if (stale(epoch))return;
    const have=new Set(r.snap.entries.map(e=>e.path));
    r.snap.entries.push(...got.filter(e=>!have.has(e.path)));r.loaded.add(dir);
  }
  Object.assign(r,{dir,q:'',limit:ROWS});
  drawRepo();view.scrollTop=0;
}
function pick(path,on) {
  const r=state.repo,row=r.snap.entries.find(e=>e.path===path);
  if (!row)return;
  for (const e of row.dir?inside(r,path).filter(usable):usable(row)?[row]:[])on?r.picked.set(e.path,e):r.picked.delete(e.path);
  drawRepo();
}
async function look(path) {
  const r=state.repo,row=r.snap.entries.find(e=>e.path===path),epoch=state.epoch,name=path.split('/').pop(),why=blocked(row);
  const picture=/^(?:png|jpe?g|webp|gif)$/.test(extOf(name))&&row.size<=4e6,where=SITE+'/'+r.snap.repo+'/blob/'+r.snap.commit+'/'+path.split('/').map(encodeURIComponent).join('/');
  open(name,h`<small>${path.includes('/')&&h`<span data-no-hans>${path}</span> · `}${kb(row.size)}${why&&' · '+SKIP[why]+'，不能帶進來'}</small><div id="look" data-no-hans><p>${picture||!why||why==='large'&&row.size<=1e6?'讀取中…':'這裡沒辦法預覽，請到 GitHub 看。'}</p></div>
    <div class="row">${!why&&button('mark',r.picked.has(path)?'取消勾選':'勾選這個檔案','primary',path)}${out(where,'在 GitHub 看')}</div>`);
  $('#task').setAttribute('data-no-hans','');
  const box=$('#look');
  if (!picture&&why&&!(why==='large'&&row.size<=1e6))return;
  const bytes=await client.blob(r.snap.repo,row.sha);
  if (stale(epoch)||!box.isConnected)return;
  if (picture) {
    const url=URL.createObjectURL(new Blob([bytes],{type:'image/'+extOf(name).replace('jpg','jpeg')})),img=new Image();
    pictures.push(url);img.src=url;img.alt=name;box.replaceChildren(img);
    return;
  }
  const text=toText(bytes);
  if (text===null) { box.textContent=SKIP.binary+'，沒辦法預覽。';return; }
  if (!text) { box.textContent='空白檔案';return; }
  const K=await kit(),p=await K.preview({kind:'text',title:name,body:text},()=>Promise.reject(Error('failed')));
  if (!stale(epoch)&&box.isConnected)box.innerHTML=p.html;   // work-files.js 全部跳脫過
}
async function bring() {
  const r=state.repo,epoch=state.epoch,list=[...r.picked.values()];
  if (!list.length||list.length>MAX_FILES)return;
  const result=await sync.bring({client,snap:r.snap,entries:list,step:(n,all)=>{if (epoch===state.epoch)say('帶進來 '+n+' / '+all+'…');}});
  if (stale(epoch))return;
  r.result=result;
  if (result.stopped)for (const e of list.slice(0,list.length-result.left))r.picked.delete(e.path);
  else r.picked.clear();
  delete state.counts[result.link.id];
  say();drawRepo();view.scrollTop=0;
}

// ---------- 看差異與推送 ----------
const stamp=()=>{const d=new Date(),two=n=>String(n).padStart(2,'0');return 'warmth-'+d.getFullYear()+two(d.getMonth()+1)+two(d.getDate())+'-'+two(d.getHours())+two(d.getMinutes());};
async function openPush(id,note='') {
  const link=sync.links().find(l=>l.id===id),keep=state.push?.link.id===id?state.push:null;
  if (!link)return goHome();
  const epoch=next();
  state.view='push';state.done=null;state.push={link,data:null,message:keep?.message||'',mode:keep?.mode||'new',name:keep?.name||stamp(),sure:false,off:keep?.off||new Set(),note};
  render();
  let names=[link.branch];
  try {
    const data=await sync.review({client,link}),K=await kit();
    if (stale(epoch))return;
    names=await client.branches(link.repo).then(b=>b.names).catch(()=>names);
    for (const item of data.ready) {
      item.diff=K.diff(item.before,item.text);
      item.leaks=leaks(item.text,item.before,secret?.token);
    }
    if (stale(epoch))return;
    state.push.data=data;state.push.branches=names.includes(link.branch)?names:[link.branch,...names];
    state.counts[link.id]=data.ready.length+data.clash.length;
  } catch(e) {
    if (stale(epoch))return;
    state.push.branches=e.code==='missing'?await client.branches(link.repo).then(b=>b.names).catch(()=>[]):[];
    state.push.failed=e;
    if (stale(epoch))return;
    render();throw e;
  }
  render();
}
const ready=()=>{const p=state.push;return (p?.data?.ready||[]).filter(i=>!p.off.has(i.doc)&&!i.leaks.length&&!i.named);};
function drawPush() {
  const p=state.push,{link,data}=p;
  head(link.title||'改動',link.repo);
  const pickBranch=label=>h`<label class="branch">${svg('branch')}<span>${label}</span><select id="compare" aria-label="${label}" data-no-hans>${!p.branches.includes(link.branch)&&h`<option value="" selected>選一個分支</option>`}${p.branches.map(b=>h`<option ${b===link.branch?'selected':''}>${b}</option>`)}</select></label>`;
  if (!data)return set(view,p.failed?h`<section class="card"><b>沒辦法和 GitHub 比對</b><p>${explain(p.failed)}</p>${p.branches?.length>0&&pickBranch('改跟這個分支比對')}<div class="row">${button('again','再試一次','primary')}${!secret&&button('home','連接 GitHub')}${button('folder','打開資料夾','',link.id)}</div></section>`:
    h`<section class="card"><p>重新抓 GitHub 上的最新版本，逐檔比對中…</p></section>`);
  const {ready:list,clash}=data,go=ready(),write=!!secret;
  set(view,h`${p.note&&h`<p class="warnbox">${p.note}</p>`}
    <section class="card tools">${pickBranch('比對')}
      <small>${data.moved?'這個分支有新的提交。'+(clash.length?'沒有衝突的可以推，有衝突的列在下面。':'你改的檔案沒有被動到，會接在最新的提交後面。'):'GitHub 上沒有新的提交。'}</small>
      ${data.gone>0&&h`<small>${data.gone} 個檔案在虛擬檔案裡刪掉或移走了。這裡不會刪 GitHub 上的檔案。</small>`}
      ${data.renamed>0&&h`<small>${data.renamed} 個檔案在虛擬檔案裡改了名字或換了位置。GitHub 上維持原本的路徑，要改名請到 GitHub 改。</small>`}
      ${data.other.length>0&&h`<small>圖片和文件檔不能從這裡推：<span data-no-hans>${data.other.slice(0,5).join('、')}</span>${data.other.length>5&&' 等 '+data.other.length+' 個'}</small>`}</section>
    ${clash.length>0&&h`<section><h2>GitHub 上也改過</h2><div class="cards">${clash.map(c=>h`<article class="card bad"><b data-no-hans>${c.path}</b>
      <p>${!c.there?'GitHub 上已經沒有這個檔案了。要放回去，就當成新檔案推。':c.fresh?'GitHub 上已經有同名的檔案，這一份先不推，免得蓋掉。':'你帶進來之後，GitHub 上又有人改過。這一份先不推，免得蓋掉。'}</p>
      <div class="row">${c.there?button('theirs','改用 GitHub 的版本','',c.doc):button('asnew','當成新檔案','',c.doc)}</div>${c.there&&h`<small>你現在的內容會留在這份檔案的「版本紀錄」，可以再合併回來。</small>`}</article>`)}</div></section>`}
    ${!list.length&&!clash.length&&h`<section class="card"><b>沒有要推的改動</b><p>帶進來的檔案，內容和 GitHub 一樣。</p><div class="row">${button('folder','打開資料夾','primary',link.id)}</div></section>`}
    ${list.length>0&&h`<section><div class="line"><h2>你的改動</h2><small>${go.length} / ${list.length} 個要推</small></div>
      <div class="cards">${list.map(i=>{const bad=i.named||i.leaks.length>0;return h`<article class="card change ${bad?'bad':''}"><div class="line"><label class="tick"><input type="checkbox" data-doc="${i.doc}" aria-label="推送 ${i.path}" ${!bad&&!p.off.has(i.doc)?'checked':''} ${bad?'disabled':''}><b data-no-hans>${i.path}</b></label><span class="stat"><i class="add">+${i.diff.add}</i> <i class="del">−${i.diff.del}</i></span></div>
        ${(i.fresh||i.ai||/^\.github\/workflows\//.test(i.path))&&h`<div class="row tags">${i.fresh&&h`<span class="tag on">新檔案</span>`}${i.ai&&h`<span class="tag">TA 寫的，AI 生成</span>`}${/^\.github\/workflows\//.test(i.path)&&h`<span class="tag">推上去可能會自動執行</span>`}</div>`}
        ${i.named&&h`<p class="error">這個檔名通常放金鑰，不能推。</p>`}
        ${i.leaks.length>0&&h`<p class="error">像是有金鑰，先不能推：${i.leaks.slice(0,3).map(l=>'第 '+l.line+' 行（'+l.what+'）').join('、')}。請先從檔案裡拿掉。</p>`}
        <details data-doc="${i.doc}"><summary>看差異</summary><div class="diff" data-no-hans></div></details>
        ${bad&&h`<div class="row">${button('edit','打開來改','',i.doc)}</div>`}</article>`;})}</div></section>
    ${write?h`<section class="card" id="ship"><h2>推回 GitHub</h2>
      <label>提交說明<textarea id="message" rows="3" maxlength="2000" placeholder="這次改了什麼">${p.message}</textarea></label>
      <fieldset><legend>推到哪裡</legend>
        <label class="opt"><input type="radio" name="mode" value="new" ${p.mode==='new'?'checked':''}><span><b>新分支</b><small>原本的分支不會動，之後你再決定要不要合併</small></span></label>
        ${p.mode==='new'&&h`<input id="name" value="${p.name}" aria-label="新分支名稱" maxlength="100" autocapitalize="off" autocomplete="off" spellcheck="false" data-no-hans>`}
        <label class="opt"><input type="radio" name="mode" value="same" ${p.mode==='same'?'checked':''}><span><b>直接推到 <span data-no-hans>${link.branch}</span></b><small>這個分支會立刻改變</small></span></label>
        ${p.mode==='same'&&h`<label class="opt sure"><input type="checkbox" id="sure" ${p.sure?'checked':''}><span>我知道會直接改到 <span data-no-hans>${link.branch}</span></span></label>`}</fieldset>
      <p class="error" id="missing" role="alert"></p>
      <button type="button" class="primary" data-op="ask">${go.length?'推送 '+go.length+' 個檔案':'沒有勾選檔案'}</button></section>`:
      h`<section class="card"><b>要推送，先連接 GitHub</b><p>現在是不用 Token 的瀏覽方式，只能看和帶入。</p><div class="row">${button('home','去連接','primary')}</div></section>`}`}`);
}
function plan() {
  const p=state.push,files=ready(),message=p.message.trim(),target=p.mode==='new'?p.name.trim():p.link.branch;
  if (!files.length)throw Error('至少勾一個檔案');
  if (files.length>100)throw Error('一次最多推 100 個檔案，請先取消一些');
  if (!message)throw Error('先寫一句提交說明，說這次改了什麼');
  if (p.mode==='new'&&(!goodBranch(target)||target===p.link.branch))throw Error(target===p.link.branch?'新分支的名稱不能和原本的一樣':WHY.bad_branch);
  if (p.mode==='same'&&!p.sure)throw Error('要直接推到 '+target+'，請先勾選確認');
  if (leaks(message,'',secret.token).length)throw Error('提交說明裡有像金鑰的文字，請先拿掉');
  return {files,message,target};
}
function ask() {
  let x;
  try { x=plan(); } catch(e) { $('#missing').textContent=e.message;return; }
  $('#missing').textContent='';
  open('要推送嗎？',h`<dl><dt>倉庫</dt><dd data-no-hans>${state.push.link.repo}</dd><dt>${state.push.mode==='new'?'新分支':'分支'}</dt><dd data-no-hans>${x.target}</dd><dt>說明</dt><dd data-no-hans>${x.message}</dd><dt>檔案</dt><dd data-no-hans>${x.files.slice(0,12).map(f=>h`<span>${f.path}</span>`)}${x.files.length>12&&h`<span>… 共 ${x.files.length} 個</span>`}</dd></dl>
    <p>推送前會再抓一次 GitHub。如果有人剛改過，就會停下來，不會強制覆蓋。</p>
    <div class="row">${button('ship','確認推送','primary')}${button('close','先不要')}</div>`);
}
async function ship() {
  const {files,message,target}=plan(),{link,data}=state.push,epoch=state.epoch;
  if (!await sync.fresh(files))return void await openPush(link.id,WHY.changed_local);
  say('推送中，請不要關掉這一頁…');
  let result;
  try {
    result=await client.push({repo:link.repo,branch:link.branch,review:data.snap,target,files,message,confirmed:true});
  } catch(e) {
    if (e.code==='moved') { shut();return void await openPush(link.id,WHY.moved); }
    throw e;
  }
  const from=link.branch;
  if (W.isCurrentProfile())sync.pushed(link,files,result);
  if (stale(epoch))return;
  shut();delete state.counts[link.id];
  Object.assign(state.push,{message:'',name:'',mode:'new',sure:false});   // 下一次推送重新寫
  state.done={...result,count:files.length,from,link};
  render();view.scrollTop=0;
}
function drawDone() {
  const d=state.done;
  head(d.link.title||'改動',d.link.repo);
  set(view,h`<section class="card done" role="status"><span class="ok">${svg('check')}</span><h2>推上去了</h2>
    <p>${d.count} 個檔案已經在 <b data-no-hans>${d.branch}</b>。${d.compare&&h`<span data-no-hans>${d.from}</span> 沒有變。要合併，請到 GitHub 開 Pull Request。`}</p>
    <div class="row">${d.compare?out(d.compare,'到 GitHub 合併','primary'):''}${out(d.url,'看這次提交')}</div>
    <small>這個資料夾接下來會和 <span data-no-hans>${d.branch}</span> 比對。</small>
    <div class="row">${button('changes','繼續看改動','plain',d.link.id)}${button('home','回倉庫','plain')}</div></section>`);
}
function toFolder(id,doc='') {
  const link=sync.links().find(l=>l.id===id);
  if (!link)return;
  sessionStorage.setItem('warmth.files.open',JSON.stringify({id:doc||link.dir,owner:W.draftOwner(),at:Date.now()}));
  W.go('Files.html');
}

// ---------- 操作 ----------
async function act(op,id) {
  const p=state.push;
  state.writing=op==='bring'||op==='ship'||op==='theirs';
  if (op==='repo')return openRepo(id);
  if (op==='dir')return enter(id);
  if (op==='look')return look(id);
  if (op==='bring')return bring();
  if (op==='changes')return openPush(id);
  if (op==='again')return openPush(p.link.id);
  if (op==='home')return goHome();
  if (op==='ship')return ship();
  if (op==='logout') {
    await V.dropSecret(SECRET);
    secret=null;state.home=null;shut();await goHome();say('已經刪掉這台的 Token。');return;
  }
  if (op==='theirs') {
    const item=p.data.clash.find(c=>c.doc===id);
    await sync.takeRemote({client,link:p.link,item});
    return openPush(p.link.id);
  }
  if (op==='asnew') { delete p.link.files[id];sync.save(p.link);return openPush(p.link.id); }
}
const quick={
  account,ask,
  close:shut,
  more:()=>{state.repo.limit+=ROWS;drawRepo();},
  unpick:()=>{state.repo.picked.clear();drawRepo();},
  dismiss:()=>{state.repo.result=null;drawRepo();},
  mark:id=>{pick(id,!state.repo.picked.has(id));shut();},
  folder:id=>toFolder(id),
  edit:id=>toFolder(state.push.link.id,id),
  forget:id=>{
    const link=sync.links().find(l=>l.id===id);
    if (link)open('移除紀錄',h`<p>只移除「<span data-no-hans>${link.title||link.repo}</span>」和 GitHub 的對應關係。虛擬檔案裡的檔案都會留著，GitHub 上也不會變，但之後不能從這裡比對和推送。</p><div class="row">${button('forgot','移除','warn',id)}${button('close','先不要')}</div>`);
  },
  forgot:id=>{sync.forget(id);shut();render();},
};
root.addEventListener('click',e=>{
  const el=e.target.closest('[data-op]');
  if (!el||state.closed)return;
  const {op,id}=el.dataset;
  // 推送只認真的手指或滑鼠；程式產生的點擊（包括 TA 的任何工具）一律不算
  if (['ask','ship'].includes(op)&&!e.isTrusted)return;
  if (op!=='close'&&state.busy)return;
  if (Object.hasOwn(quick,op))return quick[op](id);
  run(()=>act(op,id),{bring:'帶進來…',ship:'推送中，請不要關掉這一頁…',dir:state.repo?.snap.partial?'讀取中…':'',changes:'',again:''}[op]??'讀取中…');
});
root.addEventListener('submit',e=>{
  e.preventDefault();
  if (e.target.id==='login')run(()=>login(e.target),'確認中…');
  if (e.target.id==='pick') {
    const repo=parseRepo(e.target.elements.repo.value);
    if (!repo)return say(WHY.bad_repo,true);
    run(()=>openRepo(repo));
  }
});
let typing;
root.addEventListener('input',e=>{
  const {id,value}=e.target;
  if (id==='message')state.push.message=value;
  if (id==='name')state.push.name=value;
  if ((id==='message'||id==='name')&&$('#missing'))$('#missing').textContent='';
  if (id!=='filter'&&id!=='search'||e.isComposing)return;
  clearTimeout(typing);
  typing=setTimeout(()=>{
    if (id==='filter'&&state.view==='home'&&state.home)state.home.q=value;
    else if (id==='search'&&state.view==='repo')Object.assign(state.repo,{q:value,limit:ROWS});
    else return;
    render();
    const box=$('#'+id);
    if (box) { box.focus({preventScroll:true});box.setSelectionRange(value.length,value.length); }
  },180);
});
root.addEventListener('compositionend',e=>e.target.dispatchEvent(new Event('input',{bubbles:true})));
root.addEventListener('change',e=>{
  const el=e.target,p=state.push;
  if (el.dataset.pick!==undefined)return pick(el.dataset.pick,el.checked);
  if (el.id==='branch')return run(()=>openRepo(state.repo.info.repo,el.value));
  if (el.id==='compare'&&el.value) { p.link.branch=el.value;p.link.commit='';sync.save(p.link);return run(()=>openPush(p.link.id),''); }
  if (el.id==='sure')p.sure=el.checked;
  if (el.name==='mode') { Object.assign(p,{mode:el.value,sure:false});return keepPlace(drawPush); }
  if (el.dataset.doc&&el.type==='checkbox') { el.checked?p.off.delete(el.dataset.doc):p.off.add(el.dataset.doc);keepPlace(drawPush); }
});
function keepPlace(draw) {
  const top=view.scrollTop,opened=[...view.querySelectorAll('details[open][data-doc]')].map(d=>d.dataset.doc);
  draw();
  for (const d of view.querySelectorAll('details[data-doc]'))if (opened.includes(d.dataset.doc))d.open=true;
  view.scrollTop=top;
}
// 差異打開才畫，檔案多也不卡
root.addEventListener('toggle',e=>{
  const id=e.target.dataset?.doc,box=e.target.querySelector?.('.diff');
  if (id&&e.target.open&&box&&!box.firstChild)box.innerHTML=state.push?.data?.ready.find(i=>i.doc===id)?.diff.html||'';   // work-files.js 全部跳脫過
},true);

function back() {
  if (dialog.open) { if (!state.busy)shut();return true; }
  if (state.busy&&state.view==='push')return true;
  if (state.view==='repo'&&state.repo.q) { state.repo.q='';drawRepo();return true; }
  if (state.view==='repo'&&state.repo.dir) { state.repo.dir=state.repo.dir.split('/').slice(0,-1).join('/');drawRepo();return true; }
  if (state.view!=='home') {
    control?.abort();
    const leave=()=>state.busy?setTimeout(leave,40):run(()=>goHome(),'');
    leave();
    return true;
  }
  return false;
}
$('#back').onclick=()=>{if (state.closed||!back())W.back();};
$('#reload').onclick=()=>run(async()=>{
  if (state.view==='home')return goHome(true);
  if (state.view==='push')return openPush(state.push.link.id);
  const {info,snap,dir}=state.repo;
  await openRepo(info.repo,snap.branch);
  if (state.repo?.snap.entries.some(e=>e.dir&&e.path===dir))await enter(dir);
});
dialog.addEventListener('cancel',e=>{e.preventDefault();if (!state.busy)shut();});
W.hasBack=()=>true;
W.handleBack=()=>!state.closed&&back();

let started=false;
async function start() {
  if (started)return;
  started=true;
  let locked=false;
  try { secret=await V.getSecret(SECRET); } catch { locked=true; }
  if (state.closed||!W.isCurrentProfile())return close();
  if (secret&&!goodToken(secret.token))secret=null;
  await goHome();
  if (locked)say(WHY.locked,true);
}
if (!W.live)say('請從 WARMTH OS 打開這一頁。',true);
else {
  W.onOwnerChange(close);
  W.onVisibility(on=>{
    if (state.closed)return;
    if (!on) { if (!document.hidden)leave();return; }   // 只是切到別的 App（去複製 Token）不算離開
    if (!started)return void run(start);
    // 從虛擬檔案改完回來：重新比對；正在寫說明的話留著
    if (state.busy||dialog.open)return;
    if (state.view==='push'&&!state.done)run(()=>openPush(state.push.link.id),'');
    else if (state.view==='home')secret&&!state.home?.repos?run(()=>goHome(),''):count(state.epoch);
  });
}
