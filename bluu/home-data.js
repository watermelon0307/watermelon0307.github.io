'use strict';
/* Local household index. History snapshots keep the location that was
   actually confirmed, including the old address of a moved box. */
const BluuHome=window.BluuHome=(()=>{
 const K=BluuKit,T=BluuTravel,D=BluuGoods;
 const tables={item:'homeThing',box:'homeBox',date:'homeDate',size:'homeSize',stock:'homeBuy',shop:'homeShopping',brand:'homeBrand'};
 const types=Object.keys(tables);
 const stat={in:'已收好',out:'隨身',loan:'借出',lost:'尋找中'};
 const sections=['臥室','客廳','廚房','書房','玄關','浴室','儲藏室','陽台','辦公室','旅行中'];
 const docs=['護照','簽證','身分證件','租屋合約','保險','家電保固','商品保固','會員資格','訂閱服務','學生證','票券','證照','合約','網路方案','其他'];
 const cats=['家具','窗簾','門窗','床墊','衣物','鞋子','相框','行李箱','收納盒','電子設備','家電','空間','自訂'];
 const stockCats=['口腔','洗浴','頭髮','生理用品','居家紙品','眼睛','護膚','清潔','其他'];
 const units={mm:1,cm:10,m:1000,in:25.4,ft:304.8},uLabels={mm:'公釐 mm',cm:'公分 cm',m:'公尺 m',in:'英吋 in',ft:'英尺 ft'};
 const unitsOpt=Object.entries(uLabels);
 const mm=(n,u)=>+(Number(n)*units[u]).toFixed(6);
 const convert=(n,from,to)=>+(mm(n,from)/units[to]).toPrecision(14);
 const compare=new Intl.Collator('zh-TW',{numeric:true}).compare;
 const sort=(a,b)=>b.updated-a.updated||compare(a.n,b.n);
 const last=items=>items.slice(-1)[0];
 const get=(k,id)=>Object.hasOwn(tables,k)&&T.validId(id)?DB.get(tables[k],id):undefined;
 const read=k=>DB.all(tables[k]).filter(v=>v&&T.validId(v.id)&&typeof v.n==='string').sort(sort);
 // Index only movable goods. A box change invalidates the inherited path,
 // searchable text and room groups even if no item itself was edited.
 let saved;
 const reset=()=>{saved=null};
 addEventListener('pagehide',reset);
 addEventListener('bluu:covered',reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
 function places(){
    const a=DB.version(tables.item),b=DB.version(tables.box);
    if(saved&&saved.a===a&&saved.b===b)return saved;
    const item=saved?.a===a?saved.item:read('item'),box=saved?.b===b?saved.box:read('box');
    const packed=new Map(),rooms=new Map(),docs=new WeakMap();
    for(const key of ['items','boxes']){
       for(const x of key==='items'?item:box){
          const parent=look(x),name=parent.room||'未分房間',area=parent.at||'未分家具';
          let room=rooms.get(name);
          if(!room)rooms.set(name,room=new Map());
          let group=room.get(area);
          if(!group){
             group={id:'f'+room.size,n:area,design:area,items:[],boxes:[]};
             room.set(area,group)
          }
          group[key].push(x);
          if(key==='items'&&x.box){
             const list=packed.get(x.box);
             if(list)list.push(x);else packed.set(x.box,[x])
          }
       }
    }
    return saved={a,b,item,box,packed,rooms,docs}
 }
 const all=k=>k==='item'||k==='box'?places()[k].slice():read(k);
 function rooms(chosen){
    const map=places().rooms,rooms=[...map.keys()],room=map.has(chosen)?chosen:rooms[0]||'';
    return {rooms,room,items:[...(map.get(room)?.values()||[])]}
 }
 const values=(v,m=200)=>String(v??'').trim().slice(0,m);
 const lines=s=>K.uniq(String(s||'').split(/[\n、]/g).map(t=>values(t,128))).slice(0,70);
 const fmt=n=>Number(n).toLocaleString('zh-TW',{maximumFractionDigits:9});
 const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replaceAll('臺','台').replaceAll('裏','裡').trim();
 const findWhat=s=>clean(s).replace(/^(?:布嚕|幫我|請問|幫忙|找找|找一下|想找|找|我的|記得|查一下|[。，、!?\s])+/g,'').replace(/(?:有沒有|放到|收在|擺在|放在哪|放在|放|位置|還在|在哪|在哪個|在|哪裡|哪邊|兒|裡|什麼地方|哪個位置|去哪|找不到|不見|現在|怎麼找|怎麼辦|嗎|啊|呀|呢|喔|了|[。，、!?\s])+$/g,'').trim();
 const text=(...a)=>a.filter(x=>x!==''&&x!=null).join(' · ');
 const stamp=(t=Date.now())=>new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 const days=(d,base=today())=>T.date(d)?T.diff(base,d):Infinity;
 const dueLabel=(d,base)=>{const a=days(d,base);return a===Infinity?'未設定日期':a===0?'今天':a<0?'已過 '+(-a)+' 天':a===1?'明天':'剩 '+a+' 天'};
 const checkDate=(d,required=false)=>{if(!d&&!required)return '';if(!T.date(d))throw Error('請確認日期。');return d};
 function addMonths(d,n){
   if(!T.date(d)||!Number.isInteger(+n)||+n<=0||+n>1200)return '';
   const [y,m,a]=d.split('-').map(Number);
   const v=new Date(Date.UTC(y,m-1+Number(n),1));
   v.setUTCDate(Math.min(a,new Date(Date.UTC(y,m+Number(n),0)).getUTCDate()));
   const r=v.toISOString().slice(0,10);
   return T.date(r)?r:''
 }
 // Return only full, unambiguous YMD (Gregorian or ROC) in an OCR draft.
 // Numeric D/M vs M/D forms are separate candidates displayed to the user.
 function dateDraft(s){
    const r=[], seen=new Set();
    const add=(context,y,m,d,format,i)=>{
      const text=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
      if(!T.date(text)||seen.has(text))return;
      seen.add(text);
      r.push({text,format,context:context.trim(),i,priority:/有效|截止|到期|期限|EXP|VALID|EXPIRE|至\s*$/i.test(context)?1:0})
    };
    const raw=String(s||'').normalize('NFKC').slice(0,90000);
    for(const a of raw.matchAll(/(?:^|[^\d])((?:19|20|21)\d{2}|1\d\d)\s*[-年.\/]\s*(\d{1,2})\s*[-月.\/]\s*(\d{1,2})(?!\d)/g)){
       const y=+a[1],i=a.index;add(raw.slice(Math.max(0,i-19),i+1),y<1000?y+1911:y,+a[2],+a[3],y<1000?'民國年':'年／月／日',i)
    }
    for(const a of raw.matchAll(/(?:^|[^\d])(\d{1,2})\s*[-.\/]\s*(\d{1,2})\s*[-.\/]\s*((?:19|20|21)\d{2})(?!\d)/g)){
       const i=a.index,context=raw.slice(Math.max(0,i-19),i+1);
       add(context,+a[3],+a[2],+a[1],'日／月／年',i);add(context,+a[3],+a[1],+a[2],'月／日／年',i)
    }
    return r.sort((a,b)=>b.priority-a.priority||a.i-b.i).slice(0,32)
 }
 const address=x=>[x?.room,x?.at,x?.level,x?.part].filter(Boolean).join(' › ');
 function path(x,box=null){
   const b=x?.box&&(box&&x.box===box.id?box:get('box',x.box));
   return (b?[address(b),text(b.code,b.n),x.part].filter(Boolean).join(' › '):address(x))||(x?.box&&x?.lastPlace)||'還沒有記下位置'
 }
 const location=x=>x.status==='lost'?'最後確認在 '+(x.lostAt||path(x)):x.status==='loan'?text('借給 '+x.who,x.due?'預計 '+x.due+' 歸還':''):x.status==='out'?text('隨身',x.who):path(x);
 const look=(x,box=null)=>x?.box?(box&&x.box===box.id?box:get('box',x.box)||x):x;
 const roomOf=x=>look(x)?.room||'未分房間';
 const areaOf=x=>look(x)?.at||'未分家具';
 const kids=b=>(places().packed.get(b.id)||[]).slice();
 const fold=(v)=>clean(v).replace(/[,，、。\s]/g,'');
 const matches=(s,...a)=>{
  if(!s)return true;
  const list=clean(s).split(/\s+/).filter(Boolean),hay=fold(a.flat(Infinity).join(' '));
  return !list.length||list.every(t=>hay.includes(fold(t)))
 };
 function matcher(k,q){
   const terms=clean(q).split(/\s+/).filter(Boolean).map(fold);
   if(!terms.length)return ()=>true;
   const {docs,packed}=places();
   return x=>{
      if(!docs.has(x)){
         const a=k==='item'?[x.n,x.alias,location(x),path(x),x.code,x.note,x.barcode,x.who]:
           [x.n,x.code,path(x),x.note,...(packed.get(x.id)||[]).map(y=>y.n)];
         docs.set(x,fold(a.join(' ')))
      }
      const hay=docs.get(x);
      return terms.every(t=>hay.includes(t))
   }
 }
 const listEvents=(v)=>Array.isArray(v.events)?v.events:[];
 function event(v,what,why='',where='',time=Date.now()){
   return {...v,events:[...listEvents(v),{what,why,where,time}].slice(-480),updated:time}
 }
 const numbers=['a','b','c'];
 const solid=x=>x&&Object.hasOwn(units,x.unit)&&numbers.every(k=>Number.isFinite(+x[k])&&+x[k]>0);
 const dim=x=>numbers.map(k=>mm(x[k],x.unit));
 const sizeText=(x,u=x.unit)=>text(numbers.map((k,i)=>+x[k]?['寬 ','深 ','高 '][i]+fmt(convert(x[k],x.unit,u))+' '+u:'').filter(Boolean).join(' × '),x.extra);
 function compareSize(x,y,i=0,space=0){
    if(!solid(x))return null;
    const a=dim(x),b=solid(y)?dim(y):null,loss=2*Number(space);
    const orientations=[[0,1,2],[1,0,2],[0,2,1],[1,2,0],[2,1,0],[2,0,1]].map((r,j)=>{
       const inner=r.map(k=>a[k]),margin=b&&b.map((v,k)=>+(v-inner[k]-loss).toFixed(6));
       return {i:j,order:r.map(k=>'寬深高'[k]).join('・'),inner,outer:b,margin,pass:b?margin.every(v=>v>=0):null}
    });
    const preferred=b?orientations.find(z=>z.pass)?.i:0;
    return {...(orientations[i]||orientations[preferred]||orientations[0]),choices:orientations,preferred}
 }
 const sizeCaption=spec=>!spec?.outer?'物品尺寸':spec.pass?'這個方向放得下':spec.preferred==null?'六種方向都超出空間':'換個方向看看';
 const expires=x=>[x.exp,x.open&&addMonths(x.open,x.pao),x.next].filter(T.date).sort()[0]||'';
 const countLeft=x=>Math.max(0,+x.q||0);
 function dueList(base=today(),future=false){
    const rows=[];
    const push=(k,x,d,n,span=0)=>{
       if(!T.date(d)||x.closed)return;
       const left=days(d,base);
       if(future||left<=span)rows.push({k,id:x.id,n:x.n,d,what:n,left,span,more:dueLabel(d,base)})
    };
    for(const x of all('item'))if(x.status==='loan')push('item',x,x.due,'歸還',x.notice??2);
    for(const x of all('date'))push('date',x,x.due,x.cat,x.notice??30);
    for(const x of all('stock')){
       if(x.closed)continue;
       const earliest=expires(x);
       push('stock',x,earliest,earliest===x.next?'更換提醒':earliest===x.exp?'標示效期':'開封期限',x.notice??7)
    }
    return rows.sort((a,b)=>a.left-b.left||compare(a.n,b.n))
 }
 function finder(q){
   const text=findWhat(q);
   if(!text)return [];
   return all('item').filter(x=>matches(text,x.n,x.alias,path(x),x.barcode,x.code,x.note,location(x)))
 }
 function addRevision(k,v,prior){
   if(prior&&get(k,prior.id)!==prior)throw Error('資料已有更新，請關閉後重開。');
   const data={...v,id:v.id||uid('h'),updated:Date.now(),created:prior?.created||Date.now()};
   if(!valid(k,data))throw Error('請檢查名稱、日期與欄位。');
   return data
 }
 function valid(k,v){
    if(!v||!types.includes(k)||!T.validId(v.id)||!v.n||typeof v.n!=='string'||v.n.length>240)return false;
    if(v.color!=null&&v.color!==''&&!(Number.isInteger(+v.color)&&+v.color>=0&&+v.color<D.swatches.length))return false;
    if(v.design&&!D.goods.includes(v.design)||v.box&&!T.validId(v.box)||v.item&&!T.validId(v.item))return false;
    if(['exp','due','next','open','date','bought'].some(f=>v[f]&&!T.date(v[f])))return false;
    if(k==='size'&&(!Object.hasOwn(units,v.unit)||numbers.some(f=>v[f]&&(!Number.isFinite(+v[f])||+v[f]<0||mm(v[f],v.unit)<=0))))return false;
    if(k==='item'&&!Object.hasOwn(stat,v.status)||k==='date'&&!T.date(v.due))return false;
    if(['stock','shop','item'].includes(k)&&(!Number.isFinite(+v.q)||+v.q<0))return false;
    if(['events','tasks','renewals','checks','purchases'].some(f=>v[f]&&(!Array.isArray(v[f])||v[f].some(y=>!y||typeof y!=='object'))))return false;
    if(Object.values(v).some(x=>typeof x==='object'&&x&&!Array.isArray(x)))return false;
    return true
 }
 const tableName=k=>Object.keys(tables).find(t=>tables[t]===k);
 function commit(entries){
    if(!Vault.commit(entries.map(([k,id,data])=>[tables[k]+'/'+id,data])))throw Error('未儲存，請檢查空間或重新載入')
 }
 function put(k,v,prior,also=[]){
    const data=addRevision(k,v,prior);
    if(k==='box'&&all('box').some(b=>b.id!==data.id&&data.code&&clean(data.code)===clean(b.code)))throw Error('這個箱號已經用過。');
    if(k==='item'&&data.box&&!get('box',data.box))throw Error('找不到這個收納箱，請重新選擇。');
    if(k==='box'&&prior){
       for(const child of kids(prior)){
          const before=path(child,prior),after=path(child,data);
          if(before===after)continue;
          also.push(['item',child.id,event(child,child.status==='in'?'收納箱變更':'原收納箱變更',before+' → '+after,child.status==='in'?after:'')])
       }
    }
    commit([[k,data.id,data],...also]);
    return data
 }
 const dropPhotos=x=>[x.ph,x.wherePh].filter(K.isPhoto).forEach(k=>K.drop(k));
 function remove(k,x){
    if(x!==get(k,x.id))throw Error('這筆資料已變更，請重新確認。');
    const changes=[];
    if(k==='box'){
       if(kids(x).length)throw Error('請先移出箱內物品，位置才不會遺失。')
    }
    if(k==='item'){
       for(const t of ['date','size','stock'])for(const r of all(t).filter(v=>v.item===x.id))changes.push([t,r.id,{...r,item:''}])
    }
    if(k==='stock')for(const r of all('shop').filter(y=>y.source===x.id))changes.push(['shop',r.id,{...r,source:''}]);
    commit([[k,x.id,null],...changes]);dropPhotos(x)
 }
 const uuid=(k,x)=>'BLUU#'+k+'/'+x.id;
 function resolve(s){
    const m=String(s).trim().match(/^BLUU#(item|box|stock)\/([a-zA-Z0-9_-]{1,52})$/);
    if(m)return get(m[1],m[2])?[{k:m[1],x:get(m[1],m[2])}]:[];
    if(/^[a-z0-9._ -]{2,71}$/i.test(s))return ['item','box','stock'].flatMap(k=>all(k).filter(x=>[x.code,x.barcode].some(v=>clean(v)===clean(s))).map(x=>({k,x})));
    return []
 }
 return {rooms,matcher,tables,types,stat,sections,docs,cats,stockCats,units,uLabels,unitsOpt,mm,convert,sort,last,get,all,values,lines,clean,findWhat,text,stamp,days,dueLabel,checkDate,addMonths,dateDraft,address,path,location,look,roomOf,areaOf,kids,matches,listEvents,event,solid,dim,sizeText,compareSize,sizeCaption,expires,countLeft,dueList,finder,fmt,put,commit,remove,dropPhotos,uuid,resolve,valid,tableName}
})();
