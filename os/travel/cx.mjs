// 旅行頁共用：外殼、角色、頭像、相簿、下拉面板、圖示
import {h,set} from '../shared/markup.mjs';
export {h,set};
export const W=window.WOS,Y=window.YWSteps;
export const $=(s,el=document)=>el.querySelector(s);
export const root=$('#travel');
export const S={tab:'worlds',chars:null,charErr:'',places:[],city:null,user:{name:''},busy:new Map(),who:'',open:'',shot:new Map()};
export const night=()=>document.documentElement.classList.contains('wk-night');
export const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
export const lite=(navigator.deviceMemory&&navigator.deviceMemory<=4)||navigator.connection?.saveData===true;
/** 面板開著時，頁面的提示會被面板蓋住：改放在面板裡 */
export function toast(m) {
  if (!sheet.open) return W.toast(m,3200);
  let n=$('.tv-tip',sheet);
  if (!n) {n=document.createElement('div');n.className='tv-tip';n.setAttribute('role','status');n.append(document.createElement('span'));sheet.prepend(n);}
  n.firstChild.textContent=m;clearTimeout(n.t);n.t=setTimeout(()=>n.remove(),3200);
}
const P={
  back:'M14.5 5.5L8 12l6.5 6.5',more:'M5.5 12h.01M12 12h.01M18.5 12h.01',x:'M6.5 6.5l11 11M17.5 6.5l-11 11',plus:'M12 5.5v13M5.5 12h13',minus:'M5.5 12h13',
  globe:'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.7 12h16.6M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5S14.6 18.1 12 20.5C9.4 18.1 8.4 15.3 8.4 12S9.4 5.9 12 3.500z',
  brush:'M14.5 4.500l5 5-7.5 7.500H7v-5zM7 17l-2.5 2.5',search:'M10.8 4.500a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.600zM15.5 15.500l4.5 4.5',
  pin:'M12 20.500s-6.3-5.7-6.3-10.500a6.3 6.3 0 0 1 12.6 0c0 4.8-6.3 10.5-6.3 10.500zM12 7.800a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.600z',
  bag:'M5 8.500h14v11H5zM9 8.500V6.200A1.7 1.7 0 0 1 10.7 4.500h2.600A1.7 1.7 0 0 1 15 6.200v2.300M9 12v4M15 12v4',cam:'M4 8h3.500L9 5.500h6L16.5 8H20v11H4zM12 16.500a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  book:'M6 4.500h11.500v15H7.500A1.5 1.5 0 0 1 6 18zM6 18a1.5 1.5 0 0 1 1.5-1.500h10M9.5 8.500h5',heart:'M12 19.500S4.5 15 4.5 9.700A4.2 4.2 0 0 1 12 7.200a4.2 4.2 0 0 1 7.5 2.500C19.5 15 12 19.5 12 19.500z',
  dice:'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',send:'M20 4.500L10.5 14M20 4.500l-6 15.5-3.5-6-6-3.500z',trash:'M5 7.500h14M9.5 7.500V5h5v2.500M7 7.500l.8 12h8.400l.8-12',down:'M12 4.500v10M8 11l4 4 4-4M5.5 19.500h13',
  img:'M4.5 5.500h15v13h-15zM4.5 15.500l4.5-4 3.5 3 2.5-2 4.5 3.500M15 9.500h.01',check:'M5.5 12.500l4 4L18.5 7.5',walk:'M12.8 4.600h.01M10 20l1.5-5-2-2.5 1-4.5 3 .5 1.5 2.5 2.5 1M10.5 8.500L8 10l-.5 2.500M13 14.500l1.5 2 .5 3.5',
  clock:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.300l2.8 1.7',again:'M19 12a7 7 0 1 1-2.2-5.100M19 4.500v4h-4',edit:'M5 19l1-4L15.5 5.500l3 3L9 18z',cut:'M4 12h4M16 12h4M12 5v3M12 11v2M12 16v3',join:'M12 4.500v15M8.5 8L12 4.5 15.5 8M8.5 16l3.5 3.5 3.5-3.5'
};
export const ic=k=>h`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;

// ---- 角色 ----
export async function loadChars() {
  if (!W.live) {S.chars=[];S.charErr='要從餘溫主畫面打開，才看得到你的角色。';return;}
  try {
    const l=await W.api('/api/characters');
    S.chars=(Array.isArray(l)?l:l?.characters||[]).filter(c=>c?.id&&c.name&&c.kind!=='npc').map(c=>({id:String(c.id),name:String(c.name),avatar:String(c.avatar||c.data?.avatar||''),blocked:!!c.data?.blocked}));
    S.charErr='';
  } catch {S.chars=S.chars||[];S.charErr='角色名單沒有載到，等一下再試。';}
  W.api('/api/user').then(u=>{S.user={name:String(u?.nickname||u?.name||''),avatar:String(u?.avatar||'')};}).catch(()=>{});
}
export const char=id=>(S.chars||[]).find(c=>c.id===id)||null;
export const nameOf=t=>char(t.cid)?.name||t.name||'TA';
export async function person(id) {
  const c=await W.api('/api/characters/'+encodeURIComponent(id));
  if (!c?.id) throw Object.assign(Error('這位角色已經不在了。'),{why:'gone',again:false});
  return c;
}
const direct=a=>/^\/avatars\/[\w.-]+$/.test(a)?'..'+a:/^(data:image\/|blob:|https:\/\/)/i.test(a)?a:'';
export const avatarURL=a=>direct(a)||(/^\/uploads\/[\w.-]+$/.test(a)?a:'');
/** 頭像。上傳的圖交給 bridge.js 換成本機網址；載不到就留著第一個字 */
export function face(id,size=44,name='') {
  const c=char(id),n=c?.name||name||'?',src=c?avatarURL(c.avatar):'';
  return h`<span class="tv-face" style="--s:${size}px" aria-hidden="true"><i>${Array.from(n)[0]}</i>${src?h`<img src="${src}" alt="" draggable="false">`:''}</span>`;
}
document.addEventListener('error',e=>{if (e.target?.matches?.('.tv-face img')) e.target.remove();},true);
export async function pic(src) {   // 給畫布用的圖
  if (!src) return null;
  let u=src,own=false;
  if (/^\/uploads\//.test(src)) {const r=await W.host.fetch(src);if (!r.ok) return null;u=URL.createObjectURL(await r.blob());own=true;}
  try {return await new Promise(ok=>{const i=new Image();if (/^https:/.test(u)) i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=u;});}
  finally {if (own) setTimeout(()=>URL.revokeObjectURL(u),4000);}
}

// ---- 相簿（旅行照片放在「旅行相冊」，這裡只記編號） ----
let album;
export function albumReady() {return album||=(window.WarmthAlbum?Promise.resolve():W.loadScript?.('album-store.js')||new Promise((ok,no)=>{const s=document.createElement('script');s.src='album-store.js';s.onload=ok;s.onerror=no;document.head.append(s);})).then(()=>window.WarmthAlbum).then(async a=>{await a.all();return a;}).catch(e=>{album=null;throw e;});}
const urls=new Map();
/** 相簿裡的照片網址；不在這台裝置上（或被刪掉、鎖起來）就回空字串 */
export function photo(id) {
  if (!urls.has(id)) urls.set(id,albumReady().then(async a=>{const p=a.byId(id);if (!p||p.del||p.priv) return '';const b=await a.fullBlob(id);return b?URL.createObjectURL(b):'';}).catch(()=>''));
  return urls.get(id);
}
export const forget=id=>{urls.get(id)?.then(u=>u&&URL.revokeObjectURL(u));urls.delete(id);};

// ---- 下拉面板 ----
const sheet=$('#tv-sheet');let onClose=null;
export function openSheet(body,{label='',wide=false,close=null}={}) {
  onClose?.();onClose=close;
  sheet.className='tv-sheet'+(wide?' wide':'');sheet.setAttribute('aria-label',label);
  set(sheet,h`<div class="tv-grab" aria-hidden="true"></div><div class="tv-sheet-in">${body}</div>`);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
  return sheet;
}
export const redraw=body=>set($('.tv-sheet-in',sheet),body);
export const sheetOpen=()=>sheet.open;
export function closeSheet() {if (sheet.open) sheet.close();}
sheet.addEventListener('close',()=>{if (sheet.open) return;const f=onClose;onClose=null;sheet.replaceChildren();f?.();});
sheet.addEventListener('click',e=>{if (e.target===sheet) sheet.close();});
/** 要使用者確認的事（刪除之類） */
export function ask({title,body,yes,no='取消',danger=true}) {
  return new Promise(ok=>{
    let r=false;
    openSheet(h`<h2 class="tv-h2">${title}</h2><p class="tv-p">${body}</p><div class="tv-two"><button class="wk-btn-ghost" data-a="ask-no">${no}</button><button class="${danger?'wk-btn-ghost tv-danger':'wk-btn'}" data-a="ask-yes">${yes}</button></div>`,{label:title,close:()=>ok(r)});
    $('[data-a="ask-no"]',sheet).onclick=()=>closeSheet();
    $('[data-a="ask-yes"]',sheet).onclick=()=>{r=true;closeSheet();};
  });
}
/** 名字放進中文句子裡：英文名兩邊才留空格 */
export const sp=n=>(/^[\x21-\x7e]/.test(n)?' ':'')+n+(/[\x21-\x7e]$/.test(n)?' ':'');
export const pad=n=>String(n).padStart(2,'0');
export const dayText=at=>{const d=new Date(at),y=new Date().getFullYear();return (d.getFullYear()===y?'':d.getFullYear()+' 年 ')+(d.getMonth()+1)+' 月 '+d.getDate()+' 日';};
export const dot=at=>{const d=new Date(at);return d.getFullYear()+'.'+pad(d.getMonth()+1)+'.'+pad(d.getDate());};
export const hm=at=>{const d=new Date(at);return pad(d.getHours())+':'+pad(d.getMinutes());};
export function save(blob,name) {const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000);}
export function shrink(img,max,q=.82) {
  const w=img.naturalWidth||img.width,ht=img.naturalHeight||img.height,k=Math.min(1,max/Math.max(w,ht)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(ht*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return {url:()=>c.toDataURL('image/jpeg',q),blob:()=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('這張圖打不開。')),'image/jpeg',q))};
}
