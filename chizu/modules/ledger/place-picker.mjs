// 選擇城市或在本機輪廓圖標示區域。位置由使用者指定，不讀取 GPS 或照片中繼資料。
import {html,useState,useRef,useEffect} from '../../core/lib.mjs';
import {Btn,Field,Input,Icon,Select,loadCSS} from '../../core/ui.mjs';
import {Atlas,loadAtlas,regionAt} from '../../views/atlas.mjs';
import {pinOf,normalPlace} from './place-data.mjs';

const cities=[
  ['台北',25.05,121.55],['新北',25,121.45],['基隆',25.15,121.75],['桃園',25,121.3],
  ['新竹',24.8,120.95],['苗栗',24.55,120.8],['台中',24.15,120.7],['彰化',24.1,120.55],
  ['南投',23.9,120.7],['斗六',23.7,120.55],['嘉義',23.5,120.45],['台南',23,120.2],
  ['高雄',22.65,120.3],['屏東',22.65,120.5],['宜蘭',24.75,121.75],['花蓮',24,121.6],
  ['台東',22.75,121.15],['澎湖',23.55,119.55],['金門',24.45,118.3],
  ['香港',22.3,114.15],['澳門',22.2,113.55],['北京',39.9,116.4],['上海',31.25,121.45],
  ['廣州',23.15,113.25],['深圳',22.55,114.05],['杭州',30.25,120.15],['南京',32.05,118.8],
  ['成都',30.65,104.05],['重慶',29.55,106.55],['廈門',24.5,118.1],['福州',26.1,119.3],
  ['東京',35.7,139.75],['大阪',34.7,135.5],['京都',35,135.75],['名古屋',35.2,136.9],
  ['札幌',43.05,141.35],['福岡',33.6,130.4],['那霸',26.2,127.7],
  ['首爾',37.55,126.95],['釜山',35.15,129.05],['新加坡',1.3,103.85],['曼谷',13.75,100.5],
  ['吉隆坡',3.15,101.7],['胡志明市',10.8,106.7],['河內',21.05,105.85],['雪梨',-33.85,151.2],
  ['倫敦',51.5,-.15],['巴黎',48.85,2.35],['柏林',52.5,13.4],['羅馬',41.9,12.5],
  ['溫哥華',49.3,-123.1],['多倫多',43.65,-79.4],['紐約',40.7,-74],['洛杉磯',34.05,-118.25],
  ['舊金山',37.8,-122.4],['西雅圖',47.6,-122.35],['芝加哥',41.9,-87.65]
];

// 台灣有縣市界，其餘地區用較寬的範圍保留世界輪廓作為參照。
export const placeZoom=p=>p.lat>21.7&&p.lat<25.5&&p.lng>119&&p.lng<122.2?8.6:5.8;
export function LocalAtlas({points,handle,pick,open,selected,label,reset}){
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let live=true;
    Promise.all([loadCSS(new URL('../../views/views.css',import.meta.url).href),loadAtlas()]).catch(()=>{if(live)fail(true);});
    return ()=>{live=false;};
  },[]);
  return html`<div class="le-local-map">
    <${Atlas} label=${label} offline handle=${handle} onFit=${reset} maxFitZoom=${points.length?placeZoom(points[0]):8} points=${points} tapPick=${!!pick}
      onOpen=${open} onPick=${pick} selected=${selected}>
      ${pick&&html`<i aria-hidden="true" class="le-map-cross"/>`}
    </${Atlas}>
    ${failed&&html`<span class="le-map-error" role="status">底圖未載入，可以使用下方清單。</span>`}
  </div>`;
}

export function PinPicker({value,apply,back}){
  const map=useRef(null),version=useRef(0);
  const [pin,move]=useState(()=>pinOf(value.pin)),[name,set]=useState(value.place||'');
  const [city,choose]=useState(''),[region,hint]=useState(''),[busy,wait]=useState(false);
  useEffect(()=>()=>{version.current++;},[]);
  function here({lat,lng},preset=''){
    const next=pinOf({lat,lng:((lng+180)%360+360)%360-180});
    if(!next)return;
    const rev=++version.current;
    if(preset||city&&name===city)set(preset);
    choose(preset);move(next);hint(preset);
    if(preset){
      if(name.trim()&&name!==city&&!cities.some(([c])=>name===c))set(name);
      map.current?.flyTo(next.lat,next.lng,placeZoom(next));
    }
    wait(!preset);
    if(!preset)regionAt(next.lat,next.lng).then(g=>{
      if(rev===version.current)hint(g?.name||'');
    }).catch(()=>{}).finally(()=>{if(rev===version.current)wait(false);});
  }
  const pickCity=v=>{
    const c=cities.find(([label])=>label===v);
    if(c)here({lat:c[1],lng:c[2]},c[0]);
  };
  const suggested=cities.find(([s])=>normalPlace(value.place).includes(s))?.[0];
  const label=name.trim()||region;
  const center=()=>{const p=map.current?.view();if(p)here(p);};
  return html`<div class="le-form le-pick-place">
    <${Field} label="常用城市" row>
      <${Select} size="s" label="常用城市" value=${city} onChange=${pickCity}
        options=${[{v:'',label:'選擇城市'},...cities.map(([s])=>({v:s,label:s}))]}/>
    </${Field}>
    ${suggested&&!pin&&html`<div><${Btn} size="s" icon="map-pin" onClick=${()=>pickCity(suggested)}>標在${suggested}</${Btn}></div>`}
    <${LocalAtlas} label="選擇消費地點" handle=${map} pick=${here}
      points=${pin?[{id:'here',...pin,title:label||'手動標記',tone:'caramel'}]:[]} selected="here"/>
    <div class="le-pick-info"><span aria-live="polite">${pin?html`<${Icon} n="map-pin"/>${region||'已標記'}`:'點地圖或選城市'}</span>
      <${Btn} kind="plain" size="s" icon="plus" onClick=${center}>標記中央</${Btn}></div>
    <${Field} label="地點名稱"><${Input} aria-label="地點名稱" maxlength="80" placeholder=${region||'城市或店家'} value=${name} onInput=${set}/></${Field}>
    <p class="cz-dim">只記概略區域。使用離線底圖，不讀取裝置定位。</p>
    <footer><${Btn} onClick=${back}>返回</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${!pin||busy||!label} onClick=${()=>apply({pin,place:label.slice(0,80)})}>套用位置</${Btn}></footer>
  </div>`;
}
