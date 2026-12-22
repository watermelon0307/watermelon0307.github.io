// 遊記：依 TA 分卡、照片左右撥、單篇、紀念卡、存進日記、讓 TA 記得
import {W,S,sp,h,set,$,ic,face,char,nameOf,photo,forget,albumReady,openSheet,closeSheet,redraw,ask,toast,dayText,pic,avatarURL,save,shrink,reduced} from './cx.mjs';
import * as store from './store.mjs';
import * as ai from './ai.mjs';
import * as engine from './engine.mjs';
import {region} from './geo.mjs';
import {scene,souvenir,make} from './card.mjs';

const log=$('#tv-log'),page=$('#tv-page');
export const INBOX='warmth.local.diary.inbox';
const CITIES={'上海':'shanghai','北京':'beijing','廣州':'guangzhou','深圳':'shenzhen','杭州':'hangzhou','蘇州':'suzhou','南京':'nanjing','西安':'xian','成都':'chengdu','青島':'qingdao','哈爾濱':'harbin','重慶':'chongqing','東京':'tokyo','京都':'kyoto','大阪':'osaka','奈良':'nara','橫濱':'yokohama','鎌倉':'kamakura','神戶':'kobe','名古屋':'nagoya','札幌':'sapporo','福岡':'fukuoka','仙台':'sendai','那霸':'naha'};
export const styleNow=()=>store.setting('style')||'porcelain';
export const whenText=t=>t.year!=null?ai.yearText(t.year):dayText(t.at);
const SURE={high:'TA 對這段史實比較有把握',mid:'這段史實 TA 只有幾分把握',low:'這段史實 TA 沒什麼把握，請當成想像來讀'};

// ---- 照片：左右撥 ----
const strip=(t,i0=0,big=false)=>h`<div class="tv-strip${big?' big':''}" data-strip="${t.id}"><div class="tv-reel" tabindex="0" role="group" aria-label="${t.city.zh}的 ${t.stops.length} 個停留點，左右滑動">
  ${t.stops.map((s,i)=>h`<figure data-stop="${i}"><canvas data-scene="${t.id}:${i}" width="720" height="540" role="img" aria-label="${s.place}，${s.time}（地圖畫面）"></canvas>
  ${s.photo?h`<span class="tv-ai">${s.photo.ai?'AI 生成':s.photo.w3d?'平行漫遊':'你的照片'}</span>`:''}</figure>`)}</div>
  ${t.stops.length>1?h`<div class="tv-dots" aria-hidden="true">${t.stops.map((_,i)=>h`<i class="${i===i0?'on':''}"></i>`)}</div>`:''}</div>`;
const drawn=new WeakSet();
// 看得到才畫，滑遠了就把畫布還回去：遊記一多，iPhone 的畫布記憶體會不夠
const watch=new IntersectionObserver(es=>es.forEach(e=>{const c=e.target;if (e.isIntersecting) paint(c);else if (drawn.has(c)&&c.isConnected) {drawn.delete(c);c.width=c.height=0;}}),{rootMargin:'480px'});
async function paint(c) {
  const [id,i]=c.dataset.scene.split(':'),t=store.trip(id),s=t?.stops[+i];
  if (!s||drawn.has(c)) return;
  drawn.add(c);c.width=720;c.height=540;
  const g=c.getContext('2d');
  if (s.photo) {
    const u=await photo(s.photo.id),img=u&&await pic(u);
    if (img) {const k=Math.max(720/img.width,540/img.height);g.drawImage(img,(720-img.width*k)/2,(540-img.height*k)/2,img.width*k,img.height*k);c.setAttribute('aria-label',s.place+'的照片');return;}
    const tag=c.parentNode?.querySelector('.tv-ai');if (tag) tag.textContent='照片不在這台裝置上';
  }
  try {await scene(g,720,540,t,+i,styleNow());} catch {g.fillStyle='#8aa0b033';g.fillRect(0,0,720,540);}
}
export function hydrate(el) {
  el.querySelectorAll('canvas[data-scene]').forEach(c=>watch.observe(c));
  el.querySelectorAll('.tv-reel').forEach(r=>r.addEventListener('scroll',()=>{
    const n=Math.round(r.scrollLeft/r.clientWidth);r.parentNode.querySelectorAll('.tv-dots i').forEach((d,i)=>d.classList.toggle('on',i===n));
  },{passive:true}));
}

const stateText=t=>engine.busy(t.id)==='plan'?'正在排行程…':engine.busy(t.id)==='write'?'正在寫遊記…':t.err?'停在半路':t.mode==='together'?'還在路上':'等著出發';
export function cardOf(t) {
  const going=t.status!=='done',first=t.stops.find(s=>s.text)?.text||t.order||'';
  return h`<article class="wk-card tv-card" data-trip="${t.id}">
    ${t.stops.length?strip(t):h`<div class="tv-blank">${ic('bag')}</div>`}
    <button class="tv-card-b" data-a="open" data-id="${t.id}">
      <span class="tv-meta">${whenText(t)}${t.mode==='together'?' · 一起去':''}${going?h` · <b>${stateText(t)}</b>`:''}</span>
      <strong>${t.city.zh||'目的地還沒決定'}</strong>
      ${first?h`<span class="tv-excerpt">${first}</span>`:''}
    </button></article>`;
}
export function renderLog() {
  const all=store.trips();
  const ids=[...new Set(all.map(t=>t.cid))];
  if (S.who&&!ids.includes(S.who)) S.who='';
  if (!all.length) return set(log,h`<div class="tv-empty"><div class="tv-stamp" aria-hidden="true">${ic('book')}</div><h2 class="tv-h2">還沒有遊記</h2><p class="tv-p">讓 TA 去一座城市走走，回來會寫下路上看到的東西。</p><button class="wk-btn" data-a="depart">讓 TA 去旅行</button></div>`);
  const show=ids.filter(id=>!S.who||id===S.who);
  set(log,h`${ids.length>1?h`<div class="tv-chips" role="group" aria-label="看誰的遊記"><button class="${S.who?'':'on'}" aria-pressed="${!S.who}" data-a="who" data-id="">全部</button>${ids.map(id=>h`<button class="${S.who===id?'on':''}" aria-pressed="${S.who===id}" data-a="who" data-id="${id}">${face(id,26,all.find(t=>t.cid===id).name)}${char(id)?.name||all.find(t=>t.cid===id).name}</button>`)}</div>`:''}
    ${show.map(id=>{const l=all.filter(t=>t.cid===id),n=nameOf(l[0]),c=new Set(l.filter(t=>t.status==='done').map(t=>t.city.zh)).size;
      return h`<section class="tv-group" aria-label="${n}的遊記"><header>${face(id,44,n)}<div><h2>${n}</h2><p>${l.length} 篇${c?' · 去過 '+c+' 座城市':' · 還在路上'}${char(id)?'':' · 這位角色已經不在了'}</p></div></header><div class="tv-grid">${l.map(cardOf)}</div></section>`;})}
    <p class="tv-foot">遊記由 AI 以 TA 的口吻寫成，不是真的發生過。史實與店家請另外查證。</p>`);
  hydrate(log);
}

// ---- 單篇 ----
let cardURL='';
export function openTrip(id) {
  S.open=id;page.hidden=false;$('#tv-main').inert=true;
  renderPage();page.scrollTop=0;page.focus({preventScroll:true});
  if (!reduced()) page.animate([{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.22,.8,.3,1)'});
}
export function closeTrip() {S.open='';page.hidden=true;page.replaceChildren();$('#tv-main').inert=false;if (cardURL) {URL.revokeObjectURL(cardURL);cardURL='';}}
function saved(t) {   // 日記裡有沒有這一篇（使用者自己刪掉就又可以再存）
  try {
    if ((JSON.parse(localStorage.getItem(INBOX)||'null')?.list||[]).some(x=>x.from==='travel:'+t.id)) return true;
    return (JSON.parse(localStorage.getItem('warmth.diary')||'null')?.books||[]).some(b=>(b.pages||[]).some(p=>String(p.from||'').startsWith('travel:'+t.id+':')));
  } catch {return false;}
}
export function renderPage() {
  const t=store.trip(S.open);
  if (!t) return closeTrip();
  const keepText=$('#tv-say',page)?.value||'',n=nameOf(t),nn=sp(n),b=engine.busy(t.id),done=t.status==='done',alive=!!char(t.cid),shots=S.shot.get(t.id);
  const written=t.stops.filter(s=>s.text).length,talk=!done&&t.mode==='together'&&written>0,last=written===t.stops.length&&written>0;
  const walk=CITIES[t.city.zh]&&t.year==null?CITIES[t.city.zh]:'',far=t.stops.some(s=>s.view||s.plan);
  set(page,h`<header class="tv-ptop"><button class="wk-round" data-a="close" aria-label="回到遊記">${ic('back')}</button><span>${nn}${t.mode==='together'?'和你':''}的遊記</span>${done||t.err||!b?h`<button class="wk-round" data-a="del" aria-label="刪除這篇遊記">${ic('trash')}</button>`:h`<i></i>`}</header>
  <div class="tv-read">
    ${t.stops.length?strip(t,0,true):h`<div class="tv-blank big">${ic('bag')}<p>${b?nn+'正在排行程…':'還沒有出發'}</p></div>`}
    <div class="tv-title"><p class="tv-meta">${[whenText(t),region(t.city.iso),t.mode==='together'?'一起去':'一個人去'].filter(Boolean).join(' · ')}</p>
      <h2>${t.city.zh||'目的地還沒決定'}</h2>
      ${t.old&&t.old!==t.city.zh?h`<p class="tv-old">那時候叫「${t.old}」</p>`:''}
      ${t.order?h`<blockquote>${t.order}</blockquote>`:''}
      ${t.year!=null&&t.stops.length?h`<p class="tv-hist ${t.sure||'mid'}"><b>${SURE[t.sure]||SURE.mid}</b>${t.unsure?h`${t.unsure}`:''}</p>`:''}
      ${t.city.approx?h`<p class="tv-small">這座城市不在內建的座標表裡，地圖上的位置是 TA 說的，只是大概。</p>`:''}</div>
    <ol class="tv-stops">${t.stops.map((s,i)=>s.text||!t.stops[i-1]||t.stops[i-1].text&&b?h`<li class="${s.text?'':'wait'}"><p class="tv-when">${s.time}</p><h3>${s.place}</h3>${s.text?h`<p class="tv-text">${s.text}</p>`:b?h`<p class="tv-writing" role="status"><i></i><i></i><i></i><span>${nn}正在寫這一站</span></p>`:h`<p class="tv-small">${s.plan}</p>`}
      ${s.mine?h`<p class="tv-mine"><span>你說</span>${s.mine}</p>`:''}
      ${done&&(!s.photo||!s.photo.ai)?h`<div class="tv-line">${!s.photo&&far&&alive?h`<button class="tv-link" data-a="shoot" data-i="${i}" ${shots?'disabled':''}>${ic('cam')}${shots?.[0]===i?'TA 正在拍…':'請 TA 拍這裡'}</button>`:''}<button class="tv-link" data-a="mine" data-i="${i}">${ic('img')}${s.photo?'換照片':'放自己的照片'}</button></div>`:''}</li>`:'')}</ol>
    ${t.photoErr?h`<div class="tv-note"><p>${t.photoErr}</p>${/AI 設定|生圖/.test(t.photoErr)?h`<button class="tv-link" data-a="ai">去設定</button>`:''}</div>`:shots&&done?h`<p class="tv-note" role="status">${nn}正在拍照，還剩 ${shots.length} 張。一張大約 10 到 40 秒，可以先看別的。</p>`:''}
    ${t.err&&!b?h`<div class="tv-note bad"><p>${t.err}</p><div class="tv-line">${t.errSet?h`<button class="wk-btn-ghost" data-a="ai">去 AI 設定</button>`:''}<button class="wk-btn" data-a="go">${ic('again')}${t.stops.length?'接著寫':'再試一次'}</button></div></div>`:''}
    ${!t.err&&!b&&!done&&!talk?h`<div class="tv-note"><p>這趟停在半路，還沒寫完。</p><button class="wk-btn" data-a="go">${t.stops.length?'接著寫':'出發'}</button></div>`:''}
    ${talk&&!b&&!t.err?h`<form class="tv-talk" data-form="say"><label for="tv-say">${last?'最後想跟'+nn+'說什麼？':'跟'+nn+'說一句再往下走'}</label><textarea id="tv-say" class="wk-input" rows="2" maxlength="200" placeholder="可以不寫"></textarea>
      <button class="wk-btn" type="submit">${last?'寫成遊記':'往下一站走'}</button><p class="tv-small">${last?'不會再用到 AI。':'每一站用一次 AI。TA 不會替你說話。'}</p></form>`:''}
    ${done&&t.end?h`<p class="tv-end">${t.end}</p>`:''}
    ${done?h`<section class="tv-keep" aria-label="紀念卡"><button class="tv-cardimg" data-a="card" aria-label="看大張的紀念卡"><img alt="${t.city.zh}的紀念卡" id="tv-cardimg" hidden></button>
      <div class="tv-acts"><button class="wk-btn" data-a="diary">${ic('book')}${saved(t)?'到日記看':'存進日記'}</button>
        <button class="wk-btn-ghost" data-a="savecard">${ic('down')}存紀念卡</button>
        ${alive&&!t.copied?h`<button class="wk-btn-ghost" data-a="mem" aria-pressed="${!!t.mem}">${ic(t.mem?'check':'heart')}${t.mem?t.mem.held?'等你同意記下':nn+'記得這趟':'讓'+nn+'記得'}</button>`:''}
        ${walk?h`<button class="wk-btn-ghost" data-a="walk" data-c="${walk}">${ic('walk')}去平行漫遊看</button>`:''}</div>
      <p class="tv-small">${t.copied?'這篇從平行漫遊收進來。那裡的事不會寫進 TA 的記憶。':t.mem?t.mem.held?'這段記憶在「記憶」裡等你確認，同意後聊天才會提起。':'聊天時 TA 可能會提起。再按一次可以忘掉。':'預設 TA 聊天時不會知道這趟旅行。'}</p></section>
    <p class="tv-foot">${t.copied?'':'文字由 AI 以'+nn+'的口吻寫成'+(t.model?'（'+t.model+'）':'')+'。'}${t.year!=null?'穿越是想像，史實可能有誤。':'店家與景點請另外查證。'}沒有照片的地方，畫面是用真實海岸線畫的地圖。</p>`:''}
  </div>`);
  const ta=$('#tv-say',page);if (ta&&keepText) ta.value=keepText;
  hydrate(page);
  if (done) renderCard(t);
}
page.addEventListener('scroll',()=>page.classList.toggle('scrolled',page.scrollTop>230),{passive:true});
async function buildCard(t) {
  const s=t.stops.find(x=>x.photo),u=s?await photo(s.photo.id):'';
  const cover=u?await pic(u):null,c=char(t.cid);
  const me=t.mode==='together'&&S.user.avatar?await pic(avatarURL(S.user.avatar)):null;
  return souvenir(t,{cover,who:nameOf(t),userName:S.user.name,faces:[c?await pic(avatarURL(c.avatar)):null,me],styleId:styleNow()});
}
let cardBlob=null,cardFor='';
async function renderCard(t) {
  const key=JSON.stringify([t.id,t.mt,styleNow()]);
  if (cardFor!==key) {
    cardFor=key;cardBlob=null;
    try {const c=await buildCard(t);const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.92));if (cardFor!==key) return;cardBlob=b;} catch (e) {console.warn('[travel] card',e);cardFor='';return;}
    if (cardURL) URL.revokeObjectURL(cardURL);cardURL=cardBlob?URL.createObjectURL(cardBlob):'';
  }
  const i=$('#tv-cardimg',page);if (i&&cardURL&&S.open===t.id) {i.src=cardURL;i.hidden=false;}
}
const fileName=t=>'旅行紀念卡-'+t.city.zh+'.jpg';
export function openCard(t) {
  if (!cardBlob) return;
  const f=new File([cardBlob],fileName(t),{type:'image/jpeg'}),can=!!navigator.canShare?.({files:[f]});
  openSheet(h`<img class="tv-cardbig" src="${cardURL}" alt="${t.city.zh}的紀念卡"><div class="tv-two">${can?h`<button class="wk-btn-ghost" data-a="cardalbum">放進相簿</button><button class="wk-btn" data-a="cardshare">分享</button>`:h`<button class="wk-btn-ghost" data-a="cardalbum">放進相簿</button><button class="wk-btn" data-a="savecard">存到裝置</button>`}</div>`,{label:'紀念卡'});
}

/** 交給日記：文字和縮小的照片先放在這台裝置的收件匣，日記一打開就排成手帳頁 */
async function toDiary(t) {
  if (saved(t)) return W.go('Diary');
  const pages=[];
  for (let i=0;i<t.stops.length;i++) {
    const s=t.stops[i];let img='';
    const c=make(720,540);c.dataset.scene=t.id+':'+i;
    const u=s.photo?await photo(s.photo.id):'',p=u?await pic(u):null;
    if (p) img=shrink(p,560,.78).url();else {await scene(c.getContext('2d'),720,540,t,i,styleNow());img=shrink(c,560,.8).url();}
    pages.push({place:s.place,time:s.time,text:s.text,mine:s.mine||'',img,cap:s.place});
  }
  const item={from:'travel:'+t.id,copied:!!t.copied,book:'旅行遊記',at:t.doneAt||t.at,city:t.city.zh,when:whenText(t),who:nameOf(t),together:t.mode==='together',order:t.order,card:t.card,end:t.end,pages};
  const box=JSON.parse(localStorage.getItem(INBOX)||'null')||{v:1,list:[]};
  box.list=box.list.filter(x=>x.from!==item.from).concat(item);
  try {localStorage.setItem(INBOX,JSON.stringify(box));} catch {throw Error('這台裝置的空間不夠，沒有存進日記。先清掉一些不要的內容再試。');}
  W.go('Diary');
}
async function ownPhoto(t,i) {
  const f=document.createElement('input');f.type='file';f.accept='image/*';
  f.onchange=async()=>{
    const file=f.files?.[0];if (!file) return;
    try {
      const a=await albumReady(),p=await a.add(file,{kind:['travel'],src:'travel',chars:[{id:t.cid,name:nameOf(t)}],place:t.city.zh,name:t.city.zh+'・'+t.stops[i].place});
      const old=t.stops[i].photo?.id;if (old) forget(old);
      store.patch(t.id,x=>{x.stops[i].photo={id:p.id};});renderPage();
    } catch (e) {toast(e?.message||'這張圖打不開。');}
  };
  f.click();
}
export async function pageAction(a,el) {
  const t=store.trip(S.open);if (!t) return;
  if (a==='close') {closeTrip();return 'closed';}
  if (a==='go') return engine.advance(t.id);
  if (a==='shoot') {
    const i=+el.dataset.i;
    if (!store.setting('photoTold')) {
      if (!await ask({title:'請 TA 拍一張',body:'會用你在「AI 設定 → 生圖」填的服務畫一張景物，不拍人，每張都算一次用量。圖會標上「AI 生成」，放進相簿的旅行相冊。',yes:'拍',danger:false})) return;
      store.set('photoTold',true);
    }
    return engine.shoot(t.id,i);
  }
  if (a==='mine') return ownPhoto(t,+el.dataset.i);
  if (a==='card') return openCard(t);
  if (a==='savecard') {if (cardBlob) {save(cardBlob,fileName(t));toast('交給瀏覽器存檔了');}return;}
  if (a==='cardshare') {try {await navigator.share({files:[new File([cardBlob],fileName(t),{type:'image/jpeg'})]});} catch (e) {if (e.name!=='AbortError') toast('這裡不能直接分享，可以先存下來。');}return;}
  if (a==='cardalbum') {
    try {const al=await albumReady(),o='travel-card:'+t.id+':'+(t.mt||0);if (al.all&&(await al.all()).some(p=>p.origin===o&&!p.del)) return toast('相簿裡已經有這張了');
      await al.add(cardBlob,{kind:['travel'],src:'travel',ai:true,origin:o,chars:[{id:t.cid,name:nameOf(t)}],place:t.city.zh,name:fileName(t)});toast('放進「旅行相冊」了');} catch (e) {toast(e?.message||'沒有放進去，等一下再試。');}
    return;
  }
  if (a==='diary') {el.disabled=true;try {await toDiary(t);} catch (e) {toast(e.message);} finally {el.disabled=false;}return;}
  if (a==='walk') {try {localStorage.setItem('warmth.wander.city',el.dataset.c);} catch {}return W.go('Wander');}
  if (a==='mem') {
    el.disabled=true;
    try {
      if (t.mem) {await engine.unremember(t.id);toast('這趟旅行從'+sp(nameOf(t))+'的記憶拿掉了');}
      else {const r=await engine.remember(t.id);toast(r==='ok'?sp(nameOf(t))+'會記得這趟':r==='held'?'先放在「記憶」裡，等你確認':r==='off'?sp(nameOf(t))+'的長期記憶關著，沒有記下。':'這段沒有記下來：你之前刪過類似的記憶。');}
    } catch (e) {toast(e?.data?.error||'沒有成功，等一下再試。');}
    renderPage();return;
  }
  if (a==='del') {
    if (await ask({title:'刪除這篇遊記？',body:'遊記和紀念卡會一起刪掉，沒辦法復原。相簿裡的照片、已經存進日記的頁面'+(t.mem?'、TA 記得的那一段':'')+'會留著。',yes:'刪除'})) {store.drop(t.id);closeTrip();return 'closed';}
  }
}

// ---- 出發 ----
let D=null;
const goers=()=>(S.chars||[]).filter(c=>!c.blocked);
const eraOf=y=>y<=-1200?'上古':y<=-221?'先秦前後':y<=220?'秦漢與羅馬前後':y<=600?'中古早期':y<=1000?'唐與中古盛期':y<=1300?'宋元與中世紀':y<=1600?'明與文藝復興':y<=1840?'清與啟蒙時代':y<=1911?'蒸汽時代':y<=1949?'二十世紀前半':'現代';
export async function openDepart(city) {
  if (!goers().length) return toast(S.charErr||(S.chars?.length?'角色都在黑名單裡，解除拉黑後才能一起出門。':S.chars?'還沒有角色。先去認識一位，再一起出門。':'角色名單還在讀，再按一次。'));
  const last=store.trips()[0],able=id=>goers().some(c=>c.id===id);
  D={cid:able(S.who)?S.who:able(last?.cid)?last.cid:goers()[0].id,city:city||null,era:'now',year:1900,together:false,wish:'',photos:!!store.setting('photos'),route:null,find:false,q:''};
  openSheet(departBody(),{label:'出發',wide:true,close:()=>{D=null;}});
  look();
}
async function look() {
  const cid=D.cid;D.route=null;
  try {const r=await engine.route(cid);if (D?.cid===cid) D.route=r;} catch (e) {if (D?.cid===cid) D.route={mode:'err',msg:e.message};}
  if (D?.cid===cid) foot();
  if (D&&!D.img) try {const i=await W.api('/api/settings/image');if (D) {D.img={ok:!!i.configured,left:Math.max(0,(i.dailyCap||0)-(i.usedToday||0))};if (!D.img.ok||!D.img.left) D.photos=false;set($('#tv-dpho'),photoRow());}} catch {}
}
const calls=()=>D.together?'一站用一次，加上排行程，大約 4 到 6 次':'兩次：先排行程，再寫遊記';
const photoRow=()=>{const i=D.img,no=i&&(!i.ok||!i.left);return h`<div><b>請 TA 拍照</b><p>${i&&!i.ok?'還沒設定生圖服務。到「AI 設定 → 生圖」填好就能用。':no?'今天的生圖次數用完了。':'最多 3 張，用你設定的生圖服務，每張算一次'}</p></div><button type="button" class="wk-switch" role="switch" aria-checked="${D.photos}" aria-label="請 TA 拍照" data-a="d-pho" ${no?'disabled':''}></button>`;};
const footer=()=>{const r=D.route,n=char(D.cid)?.name;
  return h`${r&&r.mode!=='demo'&&r.mode!=='err'?h`<p class="tv-small">會用 ${r.mode==='official'?'餘溫官方的 AI':r.provider+(r.model?'・'+r.model:'')}，${calls()}。</p>`:''}
  ${r?.mode==='demo'?h`<div class="tv-note bad"><p>還沒有設定 AI，TA 沒辦法出發。</p><button type="button" class="wk-btn-ghost" data-a="ai">去 AI 設定</button></div>`:r?.mode==='err'?h`<div class="tv-note bad"><p>${r.msg}</p></div>`:''}
  <button class="wk-btn tv-wide" type="submit" ${!r||r.mode==='demo'||r.mode==='err'?'disabled':''}>${D.together?'和'+sp(n)+'一起出發':'讓'+sp(n)+'出發'}</button>`;};
const foot=()=>{const f=$('#tv-dfoot');if (f) set(f,footer());};
const departBody=()=>h`<form data-form="depart"><h2 class="tv-h2">出發</h2>
  <div class="tv-people" role="radiogroup" aria-label="誰去">${goers().map(c=>h`<button type="button" role="radio" aria-checked="${c.id===D.cid}" data-a="d-who" data-id="${c.id}">${face(c.id,54)}<span>${c.name}</span></button>`)}</div>
  <h3 class="tv-h3">去哪裡</h3>
  ${D.find?h`<input class="wk-input tv-wide" id="tv-dq" type="search" autocomplete="off" placeholder="城市名，中文或英文" value="${D.q}" aria-label="搜尋城市"><div class="tv-list" id="tv-dlist"></div>`:
  h`<div class="tv-opts" role="radiogroup" aria-label="去哪裡"><button type="button" role="radio" aria-checked="${!D.city}" data-a="d-any">TA 自己挑</button><button type="button" role="radio" aria-checked="${!!D.city}" data-a="d-find">${D.city?h`${D.city.zh}<small>換一座</small>`:'指定城市'}</button></div>`}
  <h3 class="tv-h3">什麼時候</h3>
  <div class="tv-opts" role="radiogroup" aria-label="什麼時候"><button type="button" role="radio" aria-checked="${D.era==='now'}" data-a="d-era" data-v="now">現在</button><button type="button" role="radio" aria-checked="${D.era==='year'}" data-a="d-era" data-v="year">指定年份</button><button type="button" role="radio" aria-checked="${D.era==='rand'}" data-a="d-era" data-v="rand">隨機年代</button></div>
  ${D.era==='year'?h`<div class="tv-year"><div class="tv-yrow"><button type="button" class="tv-bc" data-a="d-bc" aria-pressed="${D.year<0}">${D.year<0?'公元前':'公元'}</button><input id="tv-y" class="wk-input" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${Math.abs(D.year)}" aria-label="年份"><span>年</span><em id="tv-era">${eraOf(D.year)}</em></div>
    <input type="range" id="tv-yr" min="${ai.MIN_YEAR}" max="${ai.thisYear()}" value="${D.year}" aria-label="拖曳選年份" aria-valuetext="${ai.yearText(D.year)}"><div class="tv-ends"><span>公元前 3000</span><span>今年</span></div></div>`:''}
  ${D.era!=='now'?h`<p class="tv-small">${D.era==='rand'?'出發時才抽，公元前 3000 年到近代都有可能。':''}TA 會避開沒把握的史實，拿不準的地方會寫明。讀的時候還是當成想像。</p>`:''}
  <div class="tv-row"><div><b>我也一起去</b><p>一站一站走，每一站你都可以說句話</p></div><button type="button" class="wk-switch" role="switch" aria-checked="${D.together}" aria-label="我也一起去" data-a="d-tog"></button></div>
  <div class="tv-row" id="tv-dpho">${photoRow()}</div>
  <input class="wk-input tv-wide" id="tv-wish" maxlength="120" value="${D.wish}" placeholder="想看什麼？可以不寫" aria-label="想看什麼">
  <div id="tv-dfoot">${footer()}</div></form>`;
export function cityRows(list,act) {
  return list.length?list.map(p=>h`<button type="button" data-a="${act}" data-id="${p.id}"><b>${p.zh}</b><span>${p.en}</span><em>${region(p.iso)}</em></button>`):h`<p class="tv-small">座標表裡沒有這座城市。換個名字，或讓 TA 自己挑。</p>`;
}
const keep=()=>{const w=$('#tv-wish');if (w) D.wish=w.value;};
export async function departAction(a,el,search) {
  if (!D) return false;
  keep();
  if (a==='d-who') {D.cid=el.dataset.id;look();}
  else if (a==='d-any') D.city=null;
  else if (a==='d-find') {D.find=true;D.q='';redraw(departBody());const i=$('#tv-dq'),l=$('#tv-dlist'),r=()=>set(l,h`${cityRows(search(i.value),'d-city')}`);i.oninput=r;r();i.focus();return true;}
  else if (a==='d-city') {D.city=S.places[+el.dataset.id];D.find=false;}
  else if (a==='d-era') {D.era=el.dataset.v;}
  else if (a==='d-bc') {const y=-D.year;D.year=ai.okYear(y)?y:y>0?ai.thisYear():ai.MIN_YEAR;}
  else if (a==='d-tog') D.together=!D.together;
  else if (a==='d-pho') D.photos=!D.photos;
  else return false;
  const box=$('.tv-people'),x=box?.scrollLeft,top=$('#tv-sheet').scrollTop,id=el.dataset.id,sel=`[data-a="${a==='d-city'?'d-find':a}"]`+(a==='d-who'?`[data-id="${CSS.escape(id)}"]`:a==='d-era'?`[data-v="${el.dataset.v}"]`:'');
  redraw(departBody());bindYear();
  if (x!=null) $('.tv-people').scrollLeft=x;$('#tv-sheet').scrollTop=top;$(sel)?.focus({preventScroll:true});
  return true;
}
function bindYear() {
  const r=$('#tv-yr'),i=$('#tv-y');if (!r) return;
  const upd=(y,from)=>{D.year=y===0?1:y;if (from!=='i') i.value=Math.abs(D.year);if (from!=='r') r.value=D.year;$('.tv-bc').textContent=D.year<0?'公元前':'公元';$('.tv-bc').setAttribute('aria-pressed',D.year<0);$('#tv-era').textContent=eraOf(D.year);r.setAttribute('aria-valuetext',ai.yearText(D.year));};
  r.oninput=()=>upd(+r.value,'r');
  i.oninput=()=>{const n=+i.value.replace(/\D/g,'');if (n) {const y=D.year<0?-n:n;if (ai.okYear(y)) upd(y,'i');}};
  i.onblur=()=>{const n=+i.value.replace(/\D/g,'');if (n&&ai.okYear(D.year<0?-n:n)) upd(D.year);};   // 打錯的年份留著，出發時會說；不要偷偷換成別的年份
}
export function submitDepart() {
  keep();
  const i=$('#tv-y');
  if (D.era==='year'&&i) {const n=+i.value.replace(/\D/g,''),y=D.year<0?-n:n;if (!ai.okYear(y)) {toast('年份要在公元前 3000 年到今年之間。');i.focus();return null;}D.year=y;}
  const year=D.era==='now'?null:D.era==='rand'?ai.randomYear():D.year;
  try {
    if (D.img?.ok) store.set('photos',D.photos);
    const t=engine.create({who:char(D.cid),city:D.city,year,together:D.together,wish:D.wish,photos:D.photos});
    closeSheet();engine.advance(t.id);return t;
  } catch (e) {toast(e.why==='newer'?'存檔是比較新的版本寫的。更新餘溫以後再試。':e.message);return null;}
}
