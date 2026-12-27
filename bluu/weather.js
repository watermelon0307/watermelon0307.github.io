'use strict';
/* Fetch only after a foreground confirmation. There is no automatic
   geolocation, background refresh or transfer of trip dates or records. */
const BluuWeather=window.BluuWeather=(()=>{
 const J=BluuJournal,K=BluuKit,A=BluuAtlas,T=BluuTravel;
 const {input,select,group,form,quiet,link,tag,row,check}=K;
 IC.sun??='<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>';
 IC.rain??='<path d="M7 15a4.8 4.8 0 1 1 .2-9.5A6 6 0 0 1 18 8a3.9 3.9 0 1 1-.7 7M9 14l-1 3m5-3-2 6m6-3-1 3"/>';
 IC.leaf??='<path d="M4 20c2-6 6-8 10-11m-8 8C.5 2 15 6 20 3c2 9-2 18-14 14"/>';
 const meteo='https://api.open-meteo.com/v1/forecast';
 const air='https://air-quality-api.open-meteo.com/v1/air-quality';
 const pollen={alder_pollen:'榿木',birch_pollen:'樺木',grass_pollen:'禾本科',mugwort_pollen:'艾草',olive_pollen:'橄欖',ragweed_pollen:'豚草'};
 const hourVars={temperature_2m:'temp',relative_humidity_2m:'rh',weather_code:'code',precipitation_probability:'rain',uv_index:'uv',wind_speed_10m:'wind'};
 const dayVars={temperature_2m_max:'max',temperature_2m_min:'min',weather_code:'code',uv_index_max:'uv',precipitation_probability_max:'rain',sunrise:'sunrise',sunset:'sunset'};
 const localName='bluu.weather.cache.v1';
 const key=c=>[c.cc,Number(c.lat).toFixed(2),Number(c.lng).toFixed(2)].join('-');
 const okCity=c=>c?.name&&A.coord(c.lat,c.lng);
 const clock=(c,t=Date.now())=>J.clock(c.zone||J.homeZone(),t)||J.clock(J.homeZone(),t);
 const code=n=>n==null?'天氣':n===0?'晴朗':n===1?'晴時多雲':n===2?'多雲':n===3?'陰天':n===45||n===48?'霧':n>=95?'雷雨':n>=85?'陣雪':n>=80?'陣雨':n>=70?'雪':n>=61?'雨':n>=51?'毛毛雨':'天氣';
 const icon=n=>n===0||n===1?'sun':n>=51?'rain':'cloud';
 const stamp=(t,c)=>{const k=clock(c,t);return k.d+' '+k.t};
 const value=(v,unit='')=>!Number.isFinite(v)?'—':v+unit;
 const brief=r=>[code(r.code),value(r.min)+'–'+value(r.max,'°C'),'降雨 '+value(r.rain,'%')].join(' · ');
 const finite=(v,d=1)=>typeof v==='number'&&Number.isFinite(v)?+v.toFixed(d):null;
 const trimTime=v=>typeof v==='string'&&T.time(v.slice(11,16))?v.slice(11,16):'';
 const forecastQuery=(url,c,opts)=>url+'?'+new URLSearchParams({latitude:(+c.lat).toFixed(2),longitude:(+c.lng).toFixed(2),timezone:c.zone||'auto',...opts}).toString();
 function clean(data,table,max,hour=false){
  if(!Array.isArray(data?.time))return [];
  const rows=[];
  data.time.slice(0,max).forEach((v,i)=>{
    if(typeof v!=='string'||!T.date(v.slice(0,10))||hour&&!trimTime(v))return;
    const r={d:v.slice(0,10)};if(hour)r.t=trimTime(v);
    for(const [k,key] of Object.entries(table)){
     const x=data[k]?.[i];r[key]=['sunrise','sunset'].includes(key)?trimTime(x):finite(x)
    }
    rows.push(r)
  });
  return rows
 }
 async function lookup(c,withAir=true,request=K.read){
  if(!okCity(c))throw Error('請先在清單裡選擇城市。');
  const weather=forecastQuery(meteo,c,{forecast_days:7,hourly:Object.keys(hourVars),daily:Object.keys(dayVars)});
  const aa={us_aqi:'aqi',pm2_5:'pm',pm10:'dust'};
  if(c.zone?.startsWith('Europe/'))for(const k of Object.keys(pollen))aa[k]=k;
  const aq=forecastQuery(air,c,{forecast_days:4,hourly:Object.keys(aa)});
  let m,a;
  try{[m,a]=await Promise.all([request(weather),withAir?request(aq).catch(()=>null):null])}catch{throw Error('這次無法取得天氣。請確認網路，先前保存的資料仍可查看。')}
  const daily=clean(m?.daily,dayVars,7),hours=clean(m?.hourly,hourVars,170,true),airs=clean(a?.hourly,aa,100,true);
  if(!hours.length||!daily.length||!hours.some(x=>x.temp!=null))throw Error('這個城市暫時沒有可用預報，請稍後再試。');
  const city={name:c.name,region:c.region,cc:c.cc,key:c.key||'',lat:+(+c.lat).toFixed(2),lng:+(+c.lng).toFixed(2),zone:c.zone||m.timezone};
  for(const r of hours){
    const q=airs.find(x=>x.t===r.t&&x.d===r.d);
    if(q)Object.assign(r,q)
  }
  return {city,at:Date.now(),daily,hours,withAir,air:airs.some(x=>x.aqi!=null)}
 }
 const snapshot=()=>{
  try{
   const a=JSON.parse(localStorage.getItem(localName));
   return Array.isArray(a)?a.filter(x=>okCity(x?.city)&&Array.isArray(x.daily)&&x.daily.every(r=>T.date(r?.d))&&Array.isArray(x.hours)&&x.hours.every(r=>T.date(r?.d)&&T.time(r?.t))&&Number.isFinite(x.at)):[]
  }catch{return []}
 };
 const stored=c=>okCity(c)?snapshot().find(x=>key(x.city)===key(c)):null;
 const erase=()=>{try{localStorage.removeItem(localName)}catch{}};
 function remember(x,remove=false){
   const a=snapshot().filter(y=>key(x.city)!==key(y.city));
   if(!remove)a.unshift(x);
   try{localStorage.setItem(localName,JSON.stringify(a.slice(0,6)));return true}catch{return false}
 }
 function closest(x){
  const c=clock(x.city),k=c.t.slice(0,2);
  return x.hours.find(y=>y.d===c.d&&y.t.startsWith(k))
 }
 const report=x=>x.daily.find(r=>r.d===clock(x.city).d);
 const qualifier=x=>{
  if(!x)return '未查詢';
  if(!report(x))return '已封存的預報，日期已過';
  if(Date.now()-x.at>12*3600000)return '已超過 12 小時，建議更新';
  return '模型預報'
 };
 function attribution(x){
  const c=x?.city;
  const src=c&&A.links[c.cc+'weather'];
  return h`<div class="blWeatherSource">
   ${quiet('資料為城市附近的模型預估，與測站和所在位置可能有差異。時間為目的地當地時間。變化劇烈時請優先查看官方警特報。')}
   ${src?link(src[1],src[0]):''}
   ${link('https://open-meteo.com/','Weather data by Open-Meteo')}
   ${x?.withAir?link('https://open-meteo.com/en/docs/air-quality-api','Air quality · CAMS ENSEMBLE & CAMS global via Open-Meteo'):''}
   ${link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0 · 欄位及數值已整理與四捨五入')}
   ${c?.cc==='TW'?link('https://airtw.moenv.gov.tw/','環境部空氣品質監測網'):''}
   </div>`
 }
 function notes(x,d){
  const r=x.daily.find(a=>a.d===d),hours=x.hours.filter(y=>y.d===d&&y.t>='08:00'&&y.t<'18:00');
  if(!r)return '';
  const peak=key=>{const a=hours.map(x=>x[key]).filter(Number.isFinite);return a.length?Math.max(...a):null};
  const risk=peak('rain'),uv=r.uv,air=peak('aqi'),temp=peak('rh');
  const bullets=[];
  if(risk!=null)bullets.push(risk>=40?'白天部分時段有降雨機會，出門可帶雨具，留一個室內備案。':'可以先查看逐時降雨，再決定是否帶傘。');
  if(uv>=3)bullets.push('安排戶外活動時，先找遮蔭處，準備合適的防曬用品。');
  if(air>100)bullets.push('空氣品質預報有變化，請查看當地官方的最新資訊與建議。');
  if(risk!=null&&temp!=null)bullets.push(risk>=40||temp>=85?'戶外晾衣可能會淋濕或較慢乾，留意室內通風。':'晾衣可先找濕度較低的時段，外出前再確認是否要收衣。');
  return h`<div class="wxMemo">${bullets.map(t=>h`<p>${t}</p>`)}</div>`
 }
 const detail=(x,day,hour)=>{
   const list=x.hours.filter(r=>r.d===day.d),r=list.find(y=>y.t===hour)||list[0]||day;
   const pollenRows=Object.entries(pollen).filter(([k])=>Number.isFinite(r[k]));
   return h`<div class="wxPanel">
     <div class="wxHero" data-wx="${icon(r.code)}"><small>${x.city.name}　·　${day.d}　${r.t||''}</small>
      <b>${ic(icon(r.code))}${value(r.temp,'°')} ${code(r.code)}</b>
      <span>${value(day.min,'°')} 至 ${value(day.max,'°')}　日出 ${day.sunrise||'—'}　日落 ${day.sunset||'—'}</span>
      <section>${[['降雨機率',value(r.rain,'%')],['紫外線',value(r.uv)],['濕度',value(r.rh,'%')],['風速',value(r.wind,' km/h')]].map(([label,v])=>h`<div>${label}<b>${v}</b></div>`)}</section>
     </div>
     <div class="wxDates">${x.daily.map((d,i)=>h`<button data-a="wxDay:${i}" aria-pressed="${d.d===day.d}">${J.stamp(d.d)}<b>${code(d.code)}</b><small>${value(d.min)}–${value(d.max,'°')}</small></button>`)}</div>
     <div class="wxHours">${list.map((v,i)=>h`<button data-a="wxHour:${i}" aria-label="${v.t} ${code(v.code)} ${value(v.temp,'度')}" aria-pressed="${v.t===r.t}">${v.t}<b>${value(v.temp,'°')}</b><i>${value(v.rain,'%')}</i></button>`)}</div>
     ${x.withAir?h`<section class="wxAir"><h3>空氣預報</h3>${Number.isFinite(r.aqi)?h`<p>US AQI　<b>${value(r.aqi)}</b>　PM2.5　<b>${value(r.pm)}</b> µg/m³</p>`:quiet('沒有這個時段的空氣預報。')}
      ${pollenRows.length?h`<p>花粉（粒 / m³）</p><div>${pollenRows.map(([k,label])=>tag(label+' '+r[k]))}</div>`:quiet('花粉模型僅支援部分歐洲地區與時段。沒有讀數不代表沒有花粉。','leaf')}
     </section>`:''}
     ${notes(x,day.d)}
     <small>${qualifier(x)} · 讀取於 ${stamp(x.at,x.city)}（${x.city.zone}）</small>
   </div>`
 };
 function display(x,day='',cached=false){
  const d=x.daily.find(y=>y.d===day)||report(x)||x.daily[0],r=closest(x);
  const o={title:x.city.name+' · 天氣與環境',x,wd:d,wh:r?.t||'12:00',cached,
   body:()=>h`<div id="wxView">${detail(x,o.wd,o.wh)}</div>
    ${row(btn('wxRefresh','重新查詢','s sm','rewind'),btn('wxPin',o.cached?'刪除這份預報':'留在本機','s sm',o.cached?'trash':'pin'))}
    ${o.cached?'':quiet('可選擇保留最近 6 個城市供離線查看。這些暫存只在這台裝置，不參與同步或備份。')}
    ${J.work()&&J.work().cities.some(c=>key(c)===key(x.city))?jump('wxRain','cloud','查看雨天備案','行程不會自動更動'):''}
    ${attribution(x)}`,
   after:()=>scrollHours()};
  Sheet.open(o)
 }
 function scrollHours(){
  for(const el of $$('#wxView [aria-pressed=true]')){
   const p=el.parentNode;p.scrollLeft=el.offsetLeft-p.offsetLeft-(p.clientWidth-el.offsetWidth)/2
  }
 }
 function update(o){
   $('#wxView').innerHTML=val(detail(o.x,o.wd,o.wh));scrollHours()
 }
 ACTS.wxDay=i=>{const o=Sheet.top();if(o?.x?.daily[i]){o.wd=o.x.daily[i];update(o)}};
 ACTS.wxHour=i=>{const o=Sheet.top(),x=o.x.hours.filter(y=>y.d===o.wd.d)[i];if(x){o.wh=x.t;update(o)}};
 ACTS.wxPin=()=>{
   const o=Sheet.top();if(!o.x)return;
   if(!remember(o.x,o.cached))return toast('本機儲存空間不足。');
   o.cached=!o.cached;Sheet.refresh();UI.render();toast(o.cached?'已保留這個城市的預報':'已從本機移除')
 };
 ACTS.wxRain=()=>{
  const o=Sheet.top(),p=J.work(),d=o.wd?.d;
  if(!p)return;
  if(d>=p.start&&d<=p.end)J.state(p).day=T.diff(p.start,d);
  Sheet.closeAll(true);J.go('route',p);ACTS.trRain()
 };
 ACTS.wxRefresh=()=>{const o=Sheet.top();prompt(o.x.city,o.wd.d,true)};
 function prompt(c,day='',again=false){
  if(!okCity(c))return query();
  form('確認連線查詢',()=>h`
   <h3>${c.name} · ${c.region}</h3>
   ${quiet('會將城市中心概略座標和時區傳給 Open-Meteo。服務也會收到網路位址。不會讀取你的目前位置或傳送手帳與健康資料。','globe')}
   ${check('air','一併查詢空氣與可用的花粉預報',true)}
   ${link('https://open-meteo.com/en/terms','Open-Meteo 非商用服務條款')}
   <p class="wxLoading" aria-live="polite"></p>`,async(v,f,o)=>{
    const el=$('.wxLoading',f);el.textContent='讀取預報中…';
    let x;try{x=await lookup(c,!!v.air)}finally{el.textContent=''}
    if(o.closed||o!==Sheet.top())return;
    Sheet.close();if(again)Sheet.close();
    display(x,day)
   },{button:'確認查詢',icon:'cloud'})
 }
 const cache=()=>snapshot().map((x,i)=>jump('wxRead:'+i,'cloud',x.city.name,qualifier(x)+' · '+stamp(x.at,x.city)));
 ACTS.wxRead=i=>{const x=snapshot()[i];if(x)display(x,'',true)};
 function query(p=J.work()){
  const list=(p?.cities||[]).filter(okCity);
  const d=p?J.current(p):'';
  const pick=(c)=>{const x=stored(c);if(x)display(x,d,true);else prompt(c,d)};
  const o={title:'城市天氣',choices:list,body:()=>h`
    ${input('city','搜尋城市','','search',{input:'wxFind',ph:'例如台北、東京、London'})}
    <div id="wxResults">${list.map((c,i)=>jump('wxChoose:'+i,'pin',c.name,c.region))}</div>
    ${snapshot().length?head2('離線預報'):''}${cache()}
    ${quiet('最多顯示未來 7 天，空氣預報的期間較短。出發日期較晚時，請接近行程前再確認。')}
    ${attribution()}`,cities:list,choose:pick};
  Sheet.open(o)
 }
 ACTS.wxFind=v=>{
  const o=Sheet.top();if(!o?.choices)return;
  const a=o.cities=v.trim()?A.search(v,10).filter(okCity):o.choices;
  $('#wxResults').innerHTML=val(a.length?a.map((c,i)=>jump('wxChoose:'+i,'pin',c.name,c.region+' · '+c.zone)):quiet('找不到這座城市，試試鄰近城市或當地語言。'))
 };
 ACTS.wxChoose=i=>{const o=Sheet.top(),c=o.cities?.[i];if(c)o.choose(c)};
 ACTS.trWeather=()=>query();
 const summary=(c,d='')=>{
   const x=stored(c);if(!x)return '';
   const r=d?x.daily.find(a=>a.d===d):report(x);
   return r?brief(r)+' · '+qualifier(x):'手帳日期暫無預報'
 };
 return {pollen,attribution,notes,stamp,lookup,clock,key,code,icon,brief,cache,summary,stored,closest,snapshot,erase,prompt,query,report,qualifier,display,remember}
})();
