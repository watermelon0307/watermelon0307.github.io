import {html,useRef,useState,useEffect} from '../../core/lib.mjs';
import {Btn,Icon,Field,Check,toast} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {isOn} from '../../core/registry.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {request} from '../../connect/http.mjs';
import {current,putPack} from './data.mjs';
import {citySearch,places,dailyFields,forecast,inTrip,suggestionsFor} from './weather-model.mjs';

export function available(t){
  if(!isOn('travel')||globalThis.YWIdn?.isCurrent?.()===false)return null;
  try{
    const fresh=current(t.id);
    if(['destination','from','to','timezone'].some(k=>fresh[k]!==t[k]))return null;
    return fresh;
  }catch{return null;}
}

const day=d=>d.slice(5).replace('-','/');
const temp=x=>x.low==null?'—':x.low+'° – '+x.high+'°';
const rain=x=>x.rain==null?'—':x.rain+'%';
function Pack({t,list}){
  const [selected,pick]=useState([]);
  const items=suggestionsFor(list,t.pack),chosen=items.filter(x=>!x.exists&&selected.includes(x.title));
  function save(){
    if(!chosen.length||!available(t)||localOnly())return;
    try{
      putPack(t,chosen.map(x=>({title:x.title,group:'隨身',qty:1})));
      pick([]);toast('已加入行李',{undo:true});
    }catch(e){toast(e.message,{tone:'bad'});}
  }
  if(!items.length)return null;
  return html`<section class="tr-w-pack">
    <strong>依預報整理行李</strong>
    ${items.map(x=>html`<${Field} row key=${x.title} label=${x.title} hint=${day(x.date)+' · '+x.why}>
      ${x.exists?html`<small>已列入</small>`:html`
        <${Check} label=${x.title} on=${selected.includes(x.title)}
          onChange=${on=>pick(old=>on?[...old,x.title]:old.filter(k=>k!==x.title))}/>`}
    </${Field}>`)}
    ${items.some(x=>!x.exists)&&html`<${Btn} icon="backpack" disabled=${!chosen.length} onClick=${save}>加入行李 ${chosen.length} 件</${Btn}>`}
  </section>`;
}
function Report({t,report:r,place}){
  const [date,select]=useState('');
  const during=inTrip(r.days,t);
  const list=during.length?during:r.days.slice(0,7);
  const d=list.find(x=>x.date===date)||list[0];
  const incomplete=during.length&&(during[0].date!==t.from||during.at(-1).date!==t.to);
  return html`<section class="tr-w-data">
    ${!during.length?html`<p role="status">旅程日期不在預報內，以下是當地近期天氣。</p>`:
      incomplete?html`<p role="status">只顯示已取得預報的旅程日期。</p>`:null}
    <article class="tr-w-sky" aria-live="polite">
      <div>
        <strong translate="no">${place.name}</strong>
        <small translate="no">${place.area}</small>
        <small>${d.date} · ${r.zone}</small>
      </div>
      <${Icon} n=${d.icon} size=${46}/>
      <div class="tr-w-temperature"><b>${temp(d)}</b>${d.label}</div>
      <dl>
        <div><dt>降雨機率</dt><dd>${rain(d)}</dd></div>
        <div><dt>最大風速</dt><dd>${d.wind==null?'—':d.wind+' km/h'}</dd></div>
        <div><dt>紫外線指數</dt><dd>${d.uv??'—'}</dd></div>
      </dl>
    </article>
    <div class="tr-w-days" role="group" aria-label="選擇預報日期">
      ${list.map(x=>html`<button key=${x.date} type="button" aria-pressed=${String(x.date===d.date)} onClick=${()=>select(x.date)}>
        <span>${day(x.date)}</span><span><${Icon} n=${x.icon}/>${x.label}</span>
        <span>${temp(x)}</span><span><${Icon} n="drop" size=${14}/>${rain(x)}</span>
      </button>`)}
    </div>
    <small>當地日期 · 攝氏溫度 · 每日最高降雨機率。空白資料以「—」標示。</small>
    ${during.length>0&&html`<${Pack} t=${t} list=${during}/>`}
  </section>`;
}

export function Weather({t,query}){
  const [hits,show]=useState([]),[place,choose]=useState(null),[report,set]=useState(null);
  const [busy,wait]=useState(''),[error,warn]=useState('');
  const ctl=useRef(null),owner=useRef(me.value.id);
  const name=citySearch(query);
  const ok=()=>owner.current===me.value.id&&!localOnly()&&!!available(t);
  const stop=()=>{ctl.current?.abort();ctl.current=null;};
  const enabled=ok();
  useEffect(()=>{if(!enabled){stop();set(null);choose(null);show([]);wait('');}return stop;},[enabled]);
  async function ask(city){
    if(!ok()||ctl.current||name.length<2)return;
    const ac=ctl.current=new AbortController();
    const valid=()=>!ac.signal.aborted&&ctl.current===ac&&ok();
    warn('');set(null);wait(city?'forecast':'find');
    if(!city){show([]);choose(null);}
    try{
      const url=city?'https://api.open-meteo.com/v1/forecast':'https://geocoding-api.open-meteo.com/v1/search';
      const query=city?{latitude:city.lat,longitude:city.lon,daily:dailyFields,timezone:'auto',forecast_days:16,
        temperature_unit:'celsius',wind_speed_unit:'kmh'}:{name,count:8,language:'zh',format:'json'};
      const res=await request(url,{query,signal:ac.signal,timeout:15,redirect:'error',
        onProgress:(_,size)=>{if(size>262144||!valid())ac.abort();}});
      if(!valid())return;
      if(city)set(forecast(res.data));
      else{
        const matches=places(res.data);
        show(matches);
        if(!matches.length)warn('找不到這個城市，可以改用當地名稱或英文。');
      }
    }catch{
      if(valid())warn(city?'沒取得完整預報，請稍後重試。':'無法查詢城市，請確認網路連線。');
    }finally{
      if(ctl.current===ac){
        ctl.current=null;wait('');
        if(ac.signal.aborted&&ok())warn('這次回傳的資料太大，已停止讀取。');
      }
    }
  }
  if(!enabled)return null;
  return html`<section class="tr-weather">
    ${!hits.length&&!busy&&html`
      <small>點「搜尋城市」只會將上方的城市名稱送到 Open-Meteo。請勿填入住址。</small>
      <${Btn} icon="map-pin" kind="primary" disabled=${name.length<2||name!==query.trim()} onClick=${()=>ask()}>搜尋城市</${Btn}>
      ${(name.length<2||name!==query.trim())&&html`<small>請輸入 2 到 80 個字的城市名稱。</small>`}`}
    ${hits.length>0&&!place&&html`<div class="tr-w-hits">
      ${hits.map(x=>html`<button key=${x.key} type="button" onClick=${()=>{choose(x);warn('');}}>
        <${Icon} n="map-pin"/><span translate="no">${x.name}<small>${x.area}</small></span><${Icon} n="caret-right"/>
      </button>`)}</div>`}
    ${place&&!busy&&html`
      ${!report&&html`<div class="tr-w-found"><b translate="no">${place.name} · ${place.area}</b>
        <small>只傳送所選城市的約略座標。旅行日期和行李清單留在本機。</small></div>`}
      <div class="lv-row">
        <${Btn} size="s" onClick=${()=>{choose(null);set(null);warn('');}}>重選城市</${Btn}>
        <${Btn} size="s" kind="primary" icon="cloud-sun" onClick=${()=>ask(place)}>${report?'更新預報':'取得預報'}</${Btn}>
      </div>`}
    ${busy&&html`<${Btn} onClick=${()=>{stop();wait('');}}>停止查詢</${Btn}>`}
    ${error&&html`<p role="alert">${error}</p>`}
    ${report&&html`<${Report} t=${available(t)} report=${report} place=${place}/>`}
    <small>資料來源 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · GeoNames</small>
  </section>`;
}
