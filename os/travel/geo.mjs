// 旅行頁的地理資料與換算：海岸線解碼、城市座標表、找最近的城市。沒有街道資料，也不連外。
const RAD=Math.PI/180;

export function decode(b64) {
  const bin=typeof atob==='function'?Uint8Array.from(atob(b64),c=>c.charCodeAt(0)):Uint8Array.from(Buffer.from(b64,'base64'));
  let i=0;
  const num=()=>{let n=0,k=1,b;do{b=bin[i++];n+=(b&127)*k;k*=128;}while(b&128);return n&1?-(n+1)/2:n/2;};
  const q=num(),out={land:[],lakes:[]};
  for (const kind of ['land','lakes']) {
    for (let n=num();n>0;n--) {
      const len=num(),pts=new Float32Array(len*2);
      let x=0,y=0,a=999,b=999,c=-999,d=-999;
      for (let p=0;p<len;p++) {
        x+=num();y+=num();
        const lng=pts[p*2]=x/q,lat=pts[p*2+1]=y/q;
        a=Math.min(a,lng);c=Math.max(c,lng);b=Math.min(b,lat);d=Math.max(d,lat);
      }
      out[kind].push({pts,box:[a,b,c,d]});
    }
  }
  return out;
}

const land={};
/** 海岸線：110＝粗的（先畫）、50＝細的（放大才載）。載不到就丟出錯誤，下次可以再試。 */
export function coast(detail=110) {
  if (!land[detail]) {
    land[detail]=(detail===50?import('./land-50.mjs'):import('./land-110.mjs')).then(m=>decode(m.default));
    land[detail].catch(()=>{delete land[detail];});
  }
  return land[detail];
}

export function parsePlaces(text) {
  return text.trim().split('\n').map((line,i)=>{
    const [zh,hans,en,iso,lat,lng,size]=line.split('|');
    return {id:i,zh,hans:hans||zh,en,iso,lat:+lat,lng:+lng,size:+size};
  });
}
let table;
export const places=()=>table||=import('./places.mjs').then(m=>parsePlaces(m.default)).catch(e=>{table=null;throw e;});
let known;
/** 認「現在在哪個城市」用的表：places 加上 places-cn.mjs 補的地級市與大城市、邊界的參考點（spot:true，同一座城市的另一個座標）。
    旅行頁的地圖仍只用 places。 */
export const cities=()=>known||=Promise.all([places(),import('./places-cn.mjs')]).then(([base,cn])=>{
  const skip=new Set(cn.within.split(' ')),list=base.filter(p=>!(skip.has(p.zh)&&/^(CN|TW)$/.test(p.iso)));
  for (const p of parsePlaces(cn.default)) list.push({...p,id:base.length+p.id});
  for (const line of cn.spots.split('\n')) {
    const [zh,iso,at,size]=line.split('|'),city=list.find(p=>p.zh===zh&&p.iso===iso);
    for (const q of at.split(' ')) {const [lat,lng]=q.split(',').map(Number);list.push({...city,lat,lng,size:+size||city.size,spot:true});}
  }
  return list;
}).catch(e=>{known=null;throw e;});

export const fold=s=>String(s||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[\s·・'’.\-（）()]/g,'').replace(/臺/g,'台').replace(/[市]$/,'');

export function km(a,b) {
  const p=a.lat*RAD,q=b.lat*RAD,d=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin((b.lng-a.lng)*RAD/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(d)));
}
/** 座標附近最近的城市（只是座標表裡的城市中心，不是反查地址）。超過 max 公里就說沒有。 */
export function nearest(list,at,max=120) {
  let best=null,score=Infinity,dist=0;
  for (const p of list) {
    if (Math.abs(p.lat-at.lat)>max/110) continue;
    const d=km(p,at);
    if (d>max) continue;
    const s=d-p.size*2.4;   // 同樣近的時候，選大的那一個
    if (s<score) {score=s;best=p;dist=d;}
  }
  return best&&{place:best,km:dist};
}
export function search(list,text,limit=30) {
  const q=fold(text);
  if (!q) return list.slice(0,limit);
  const hit=[];
  for (const p of list) {
    const a=[fold(p.zh),fold(p.hans),fold(p.en)];
    const s=a.some(n=>n===q)?0:a.some(n=>n.startsWith(q))?1:a.some(n=>n.includes(q))?2:9;
    if (s<9) hit.push([s,p]);
  }
  return hit.sort((a,b)=>a[0]-b[0]||b[1].size-a[1].size||a[1].id-b[1].id).slice(0,limit).map(x=>x[1]);
}
/** AI 說的城市名對回座標表。對得到才用表裡的座標；同名的城市看地區代碼，再不然看 AI 給的座標近不近。 */
export function match(list,{zh='',en='',iso='',lat,lng}={}) {
  const names=[fold(zh),fold(en)].filter(Boolean);
  const got=list.filter(p=>[fold(p.zh),fold(p.hans),fold(p.en)].some(n=>names.includes(n)));
  const same=got.filter(p=>iso&&p.iso===String(iso).toUpperCase());
  if (same.length) return same[0];
  if (!got.length) return null;
  const known=Number.isFinite(lat)&&Number.isFinite(lng);
  const near=known?got.filter(p=>km(p,{lat,lng})<300):[];
  return near[0]||(got.length===1&&!iso&&!known?got[0]:null);
}
let names;
export function region(iso,lang='zh-Hant') {
  if (!/^[A-Z]{2}$/.test(iso||'')) return '';
  try {
    names||=new Intl.DisplayNames([lang],{type:'region',style:'short',fallback:'none'});
    return (names.of(iso)||'').replace(/^中國?(香港|澳門).*$/,'$1');
  } catch {return '';}
}
export const coordText=(lat,lng)=>Math.abs(lat).toFixed(2)+'°'+(lat<0?'S':'N')+'　'+Math.abs(lng).toFixed(2)+'°'+(lng<0?'W':'E');

// ---- 麥卡托（弧度） ----
export const MAXLAT=84;
export const merY=lat=>-Math.log(Math.tan(Math.PI/4+Math.max(-MAXLAT,Math.min(MAXLAT,lat))*RAD/2));
export const unmerY=y=>(2*Math.atan(Math.exp(-y))-Math.PI/2)/RAD;
export const wrap=lng=>((lng+180)%360+360)%360-180;
export {RAD};
