import { html,useState,useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today,fmtDate } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { Page,Btn,Icon,IconBtn,Select,Img,Search,toast } from '../../core/ui.mjs';
import { Line,Nav,opt,run } from '../living/common.mjs';
import { Files,localDocuments } from '../living/docs.mjs';
import { ready } from '../ledger/lock.mjs';
import { fmt,veiled } from '../ledger/data.mjs';
import { editItem } from '../ledger/items.mjs';
import * as P from '../ledger/possessions.mjs';
import { available,arrange,goods,owned,wardrobe,outfits,path } from './data.mjs';
import { openPackage,low,garments,seasons,groups,recentDeal,wash } from './model.mjs';
import { editor,ensemble,wear } from './form.mjs';

const home=[['all','物品','package'],['stock','庫存','shopping-basket'],['parcels','包裹','truck'],['wishes','願望','heart'],['case','收藏櫃','cube'],['docs','文件','files']];
const closet=[['all','衣物','shirt'],['outfits','穿搭','coat-hanger'],['care','洗護','drop'],['case','收藏櫃','cube']];
const photo=x=>x.photos?.find(v=>/^blob_[0-9A-Z]{26}$/.test(v));
const files={kind:'lifefile',name:'生活文件',label:'新增文件',empty:'可在這裡整理說明書、維修單和保固文件。'};
const symbol={日用品:'house',電器:'plug',書籍:'book-open',文具:'pencil-ruler',美妝:'flower',收藏品:'diamond',服飾:'shirt',包款:'handbag',外套:'coat-hanger',配件:'watch'};
const join=parts=>parts.filter(Boolean).join(' · ');
const dueDate=(date,title)=>date&&title+' '+date;
const compareEta=(a,b)=>(a.shipment?.eta||'9').localeCompare(b.shipment?.eta||'9');
function Collection({items,open}){
  const [Room,set]=useState(null),[error,warn]=useState(false);
  useEffect(()=>{
    let active=true;
    import('./case.mjs').then(x=>active&&set(()=>x.default)).catch(()=>active&&warn(true));
    return()=>{active=false;};
  },[]);
  if(!items.length)return html`<section class="lv-card"><p>加入物品後就能在這裡瀏覽收藏。</p></section>`;
  if(error)return html`<p>收藏櫃未載入，先回物品頁查看清單。</p>`;
  return Room?html`<${Room} items=${items} open=${open}/>`:html`<p>正在整理櫃子…</p>`;
}
function Finder({q,search,group,pick,clothes,season,limit}){
  return html`<div class="lv-search">
    <${Search} value=${q} onInput=${search} placeholder=${clothes?'搜尋衣物、顏色或位置':'搜尋物品、位置、標籤或商家'}/>
    <${Select} label="類別" value=${group} options=${opt(clothes?garments:groups,'所有類別')} onChange=${pick}/>
    ${clothes&&html`<${Select} label="季節" value=${season} options=${opt(seasons,'季節')} onChange=${limit}/>`}
  </div>`;
}
function ItemCard({x,clothes,open}){
  const r=x.rack,thumbnail=photo(x),i=symbol[r?.garment]||symbol[r?.group]||(clothes?'shirt':'package');
  return html`<article class="th-card">
    <button type="button" aria-label=${'查看'+x.title} onClick=${()=>open(x)}>
      <div class="th-thumb">${thumbnail?html`<${Img} id=${thumbnail} alt=""/>`:html`<${Icon} n=${i} size=${32}/>`}</div>
      <div class="th-meta"><b>${x.title}</b>
        <small>${clothes?join([r.garment,r.hue,r.size]):join([r?.group,r?.spot])||'還沒設定位置'}</small>
        <small>${clothes?join([r.wash,r.season]):r?.stock!=null?'剩 '+r.stock+' '+x.unit:dueDate(x.warranty,'保固至')||x.date}</small></div>
    </button>
    <footer>${clothes?html`<${Btn} size="s" kind="plain" onClick=${()=>editor(x)}>衣物設定</${Btn}>`:
      html`<${Btn} size="s" kind="plain" onClick=${()=>editor(x)}>收納設定</${Btn}>
      ${x.rack?.stock!=null?html`<${IconBtn} size="s" label=${'調整'+x.title+'庫存'} n="shopping-basket" onClick=${()=>editor(x,'stock')}/>`:
        html`<${IconBtn} size="s" label=${'登記'+x.title+'包裹'} n="truck" onClick=${()=>editor(x,'package')}/>`}`}
    </footer>
  </article>`;
}
function Inventory({list,open}){
  const [only,choose]=useState(false),rows=list.filter(x=>x.rack?.stock!=null&&(!only||low(x))).sort((a,b)=>+low(b)-+low(a));
  return html`<section class="lv-card">
    <header><h2>日用品庫存</h2><${Btn} size="s" onClick=${()=>choose(!only)}>${only?'全部用品':'只看待補貨'}</${Btn}></header>
    ${!rows.length&&html`<small>${only?'沒有需要補充的用品。':'從物品的收納設定填入庫存與門檻，就能在這裡取用或補貨。'}</small>`}
    <div class="lv-list">${rows.map(x=>html`<${Line} key=${x.id} title=${x.title} cover=${photo(x)} icon="shopping-basket" onClick=${()=>open(x)}
      sub=${join(['剩 '+x.rack.stock+' '+x.unit,low(x)&&'待補貨',dueDate(x.rack.expires,'效期')])}>
      <${Btn} size="s" onClick=${()=>editor(x,'stock')}>取用與補貨</${Btn}>
    </${Line}>`)}</div>
  </section>`;
}
function Packages({list,open}){
  const rows=list.filter(x=>x.shipment).sort((a,b)=>+openPackage(b)-+openPackage(a)||compareEta(a,b));
  const free=list.filter(x=>!x.shipment);
  return html`<section class="lv-card"><header><h2>收件進度</h2>
    ${free.length>0&&html`<${Select} label="登記包裹" size="s" placeholder="登記包裹" value="" options=${free.map(x=>({v:x.id,label:x.title,sub:x.date}))} onChange=${id=>editor(free.find(x=>x.id===id),'package')}/>`}
  </header>
  ${!rows.length&&html`<small>選擇已購買的物品，記下物流和到貨日期。進度由你更新。</small>`}
  <div class="lv-list">${rows.map(x=>html`<${Line} key=${x.id} title=${x.title} cover=${photo(x)} icon="truck" onClick=${()=>open(x)}
    sub=${join([x.shipment.state,x.shipment.carrier,openPackage(x)&&x.shipment.eta])}>
    <${Btn} size="s" onClick=${()=>editor(x,'package')}>更新進度</${Btn}></${Line}>`)}</div></section>`;
}
function Wishes({list,open}){
  return html`<section class="lv-card"><h2>購物冷靜清單</h2>
    ${!list.length&&html`<small>先記下想買的東西和期望價格，設定回顧日期再決定。</small>`}
    <div class="lv-list">${list.map(x=>html`<${Line} key=${x.id} title=${x.title} onClick=${()=>open(x)} cover=${photo(x)} icon="heart"
      sub=${join([x.price!=null&&fmt(x.price,x.currency),!veiled()&&recentDeal(x)&&'已達期望價格',dueDate(x.revisit,'回顧')])}>
      <${Btn} size="s" onClick=${()=>editor(x,'quote')}>記下報價</${Btn}></${Line}>`)}</div>
  </section>`;
}
function Laundry({list,open}){
  const rows=[...list].sort((a,b)=>wash.indexOf(b.rack.wash)-wash.indexOf(a.rack.wash));
  return html`<section class="lv-card"><h2>洗護進度</h2>
    <div class="lv-list">${rows.map(x=>html`<${Line} key=${x.id} title=${x.title} sub=${x.rack.care||x.rack.garment} cover=${photo(x)} icon="shirt" onClick=${()=>open(x)}>
      <${Select} label=${x.title+'洗護'} value=${x.rack.wash} options=${wash} onChange=${value=>run(()=>{arrange(x,{...x.rack,wash:value});toast('已更新洗護進度',{undo:true});})}/>
    </${Line}>`)}</div>${!rows.length&&html`<small>加入衣物後可在這裡更新洗滌狀態。</small>`}
  </section>`;
}
function Lookbook({pieces}){
  const all=outfits();
  return html`<div class="lv-stack">
    <section class="lv-card"><header><h2>穿搭收藏</h2><${Btn} kind="primary" icon="plus" size="s" disabled=${!pieces.length} onClick=${()=>ensemble()}>新增穿搭</${Btn}></header>
      ${!all.length&&html`<small>${pieces.length?'組合喜歡的衣物，安排穿著日。':'先把衣物放進衣櫃，再來搭配。'}</small>`}</section>
    <div class="lv-cards">${all.map(x=>html`<section class="lv-card" key=${x.id}>
      <header><h2>${x.title}</h2><${IconBtn} n="pencil-simple" label="編輯穿搭" onClick=${()=>ensemble(x)}/></header>
      <div class="th-set">${x.items.map(id=>{
        const item=pieces.find(i=>i.id===id);
        return html`<div key=${id}>${item&&photo(item)?html`<${Img} id=${photo(item)} alt=""/>`:html`<${Icon} n="shirt"/>`}
          <small>${item?.title||'已停用'}</small></div>`;
      })}</div>
      <small>${join([x.season,x.date&&fmtDate(x.date),'穿過 '+x.worn.length+' 次',x.worn.length&&'上回 '+x.worn.at(-1)])}</small>
      ${x.note&&html`<p class="lv-text">${x.note}</p>`}
      <${Btn} icon="check" disabled=${x.worn.includes(today())} onClick=${()=>wear(x)}>${x.worn.includes(today())?'已記下今天的穿搭':'今天穿這套'}</${Btn}>
    </section>`)}</div>
  </div>`;
}
function Locker({clothes,tab,go}){
  const [q,search]=useState(''),[group,pick]=useState(''),[season,limit]=useState('');
  const nav=clothes?closet:home,active=nav.some(x=>x[0]===tab)?tab:'all';
  const pieces=clothes?wardrobe():owned(),wishes=clothes?[]:goods().filter(x=>P.statusOf(x)==='wish');
  const filtered=pieces.filter(x=>(!group||(clothes?x.rack?.garment:x.rack?.group)===group)&&(!season||x.rack?.season===season||x.rack?.season==='四季')&&
    (!q||[x.title,x.rack?.spot,x.rack?.hue,x.rack?.garment,x.shop,...(x.tags||[])].some(s=>P.normalize(s).includes(P.normalize(q)))));
  const open=x=>go(path(x)),base=clothes?'#/wardrobe':'#/things';
  const counts=clothes?[[pieces.length,'件衣物'],[pieces.filter(x=>x.rack.wash==='可穿').length,'件可穿'],[outfits().length,'套穿搭']]:
    [[pieces.length,'件物品'],[pieces.filter(low).length,'項待補貨'],[pieces.filter(openPackage).length,'件未收']];
  const due=pieces.flatMap(x=>P.reminders(x)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
  return html`<div class=${'lv-body th-wrap'+(clothes?' th-wardrobe':'')}>
    <section class="lv-intro th-intro">
      <div class="lv-stat">${counts.map(([n,label])=>html`<span key=${label}><strong>${n}</strong>${label}</span>`)}</div>
      <div class="lv-row">
        <${Btn} size="s" kind="primary" icon="plus" onClick=${()=>editItem({clothes})}>${clothes?'新增衣物':'新增物品'}</${Btn}>
        ${!clothes&&html`<${Btn} size="s" icon="heart" onClick=${()=>editItem({wish:true})}>新增願望</${Btn}>`}
        ${clothes&&isOn('things')&&html`<${Btn} size="s" kind="plain" onClick=${()=>go('#/things')}>收納盒</${Btn}>`}
        ${!clothes&&isOn('wardrobe')&&html`<${Btn} size="s" kind="plain" icon="shirt" onClick=${()=>go('#/wardrobe')}>衣櫃</${Btn}>`}
      </div>
    </section>
    <${Nav} value=${active} items=${nav} go=${k=>go(base+'?tab='+k,{replace:true})} label=${clothes?'衣櫃選單':'收納選單'}/>
    ${active==='case'?html`<${Collection} items=${pieces} open=${open}/>`:
      active==='stock'?html`<${Inventory} list=${pieces} open=${open}/>`:
      active==='parcels'?html`<${Packages} list=${pieces} open=${open}/>`:
      active==='outfits'?html`<${Lookbook} pieces=${pieces}/>`:
      active==='care'?html`<${Laundry} list=${pieces} open=${open}/>`:
      active==='wishes'?html`<${Wishes} list=${wishes} open=${open}/>`:html`
      ${(pieces.length>0||q||group)&&html`<${Finder} q=${q} search=${search} clothes=${clothes} group=${group} pick=${pick} season=${season} limit=${limit}/>`}
      ${filtered.length?html`<div class="th-shelf">${filtered.map(x=>html`<${ItemCard} key=${x.id} x=${x} open=${open} clothes=${clothes}/>`)}</div>`:
        html`<section class="lv-card th-empty"><${Icon} size=${36} n=${clothes?'coat-hanger':'package-open'}/>
          <h2>${pieces.length?'沒有符合的紀錄':clothes?'放入第一件衣物':'從一件常用物品開始'}</h2>
          <small>${pieces.length?'換個關鍵字或分類試試。':clothes?'新增衣物，或把起司錢包物品的類別設為服飾。':'新增物品或從錢包的交易加入，之後能一起查看購買資料、位置和保固。'}</small>
          <div><${Btn} icon="wallet" size="s" onClick=${()=>go('#/ledger/items')}>物品管理</${Btn}></div>
        </section>`}
      ${due.length>0&&!clothes&&html`<section class="lv-card"><h2>近期提醒</h2><div class="lv-list">
        ${due.map(d=>html`<${Line} key=${d.id+d.label} icon="calendar-days" title=${d.title} sub=${d.label+' · '+d.date} onClick=${()=>open(d)}/>`)}
      </div></section>`}
    `}
  </div>`;
}
export default function Things({query={},clothes=false}){
  const pane=usePane(),[ok,set]=useState(false);
  useEffect(()=>{let active=true;ready.then(()=>active&&set(true));return()=>{active=false;};},[]);
  const go=(...args)=>pane.go(...args),docs=!clothes&&query.tab==='docs';
  const action=html`<${IconBtn} n="wallet" label="起司錢包" onClick=${()=>go('#/ledger/items')}/>`;
  return html`<${Page} title=${clothes?'衣櫃':'收納盒'} actions=${action}>
    ${docs?html`<div class="lv-body"><${Nav} value="docs" items=${home} go=${k=>go('#/things?tab='+k,{replace:true})} label="收納選單"/>
      <${Files} docs=${localDocuments('lifefile',()=>true)} config=${files}/></div>`:!ok?null:available()?
      html`<${Locker} tab=${query.tab} clothes=${clothes} go=${go}/>`:
      html`<section class="lv-card"><h2>物品與起司錢包共用</h2>
        <small>請先開啟並解鎖起司錢包，才能查看物品。</small>
        <div class="lv-row"><${Btn} icon="wallet" onClick=${()=>go('#/ledger')}>打開起司錢包</${Btn}>
          ${!clothes&&html`<${Btn} icon="files" onClick=${()=>go('#/things?tab=docs')}>生活文件</${Btn}>`}</div>
      </section>`}
  </${Page}>`;
}
