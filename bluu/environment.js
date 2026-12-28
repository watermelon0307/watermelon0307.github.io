'use strict';
/* BLUU · 私人環境日誌。室內讀數、主觀觀察與戶外城市預報分開呈現。
   Weather lookup requires the existing one-shot city confirmation. */
const BluuAir=window.BluuAir=(()=>{
 const K=BluuKit,H=BluuHome,U=BluuHomeUI,C=BluuCare,T=BluuTravel,X=BluuWeather;
 const {group,quiet,row,attr,input,select,empty,tag,link}=K;
 const {text,values}=H;
 const k='environment',route='go:health:'+k;
 const tags=JOURNALS[k][2].split(' '),origin='城市模型預報',source=['手動觀察','儀器讀值','測站資料','裝置檔案'];
 const aqiLabel=k=>k==='臺灣 AQI'||k==='台灣 AQI'?'中國台灣 AQI':k;
 const index=['未指定','美國 AQI','臺灣 AQI','中國 AQI','韓國 CAI','歐洲 AQI','其他'];
 const feels=['舒適','悶熱','涼爽','乾燥','潮濕','有風','空氣有味道','花粉較多','安靜','嘈雜','其他'];
 const state={view:'room',metric:'temp',range:30,limit:16,filter:'',ref:'',month:'',day:'',where:'',standard:''};
 const metrics={
   temp:['溫度','°C',-100,90],rh:['相對濕度','%',0,100],
   co2:['二氧化碳','ppm',0,1000000],noise:['環境音量','dBA',0,200],
   aqi:['空氣品質指標','',0,9999],pm:['PM2.5','µg/m³',0,99999],dust:['PM10','µg/m³',0,99999],
   uv:['紫外線指數','',0,100],rain:['降雨機率','%',0,100],
   wind:['風速','km/h',0,1000]
 };
 const read=(m,n)=>{
    if(n==null||typeof n==='string'&&!n.trim())return null;
    const v=typeof n==='number'?n:+String(n),[label,,lo,hi]=metrics[m];
    if(!Number.isFinite(v)||v<lo||v>hi)throw Error('請核對「'+label+'」的數值及單位。');
    return +v.toFixed(2)
 };
 const value=(m,x)=>Number.isFinite(x?.[m])?String(x[m])+(metrics[m][1]?' '+metrics[m][1]:''):'—';
 const pairs=x=>Object.entries(metrics).filter(([m])=>Number.isFinite(x?.[m]));
 const sourceText=x=>x.envSource===origin?text('城市模型',x.sourceDay,x.sourceTime,x.zone,'Open-Meteo · CAMS'):text(x.envSource,x.device);
 const extra=x=>text(sourceText(x),...pairs(x).map(([m,[n]])=>(m==='aqi'?aqiLabel(x.standard)||n:n)+' '+value(m,x)),x.sky,x.pollenText,Array.isArray(x.envFeel)?x.envFeel.join('、'):'',x.airMove);
 const tracked=()=>Vault.locked(k)?[]:Health.records(k);
 const history=()=>tracked().filter(x=>(!state.filter||state.filter===x.tag)&&(!state.where||x.value===state.where));
 const forecast=x=>x.envSource===origin;
 const byHour=x=>{
    const r=X.closest(x);if(!r)return null;
    const t=X.clock(x.city);
    const p=Object.entries(X.pollen).filter(([key])=>Number.isFinite(r[key])).map(([key,n])=>n+' '+r[key]).join('、');
    const v={tag:'城市預報',value:x.city.name,envSource:origin,device:'',sourceDay:r.d,sourceTime:r.t,sourceAt:X.stamp(x.at,x.city),zone:x.city.zone,
       sky:X.code(r.code),pollenText:p?p+' 粒/m³':'',standard:Number.isFinite(r.aqi)?'美國 AQI':'',airMove:'',envFeel:[]};
    if(!T.date(v.sourceDay)||t.d!==v.sourceDay||!Number.isFinite(r.temp))return null;
    for(const m of Object.keys(metrics))v[m]=read(m,r[m]);
    return v
 };
 const entry=(m,x)=>input(m,metrics[m][0]+(metrics[m][1]?'（'+metrics[m][1]+'）':''),x[m]??'','number',{
     min:metrics[m][2],max:metrics[m][3],step:.01,ph:'選填'
 });
 const airForm=x=>h`
    ${select('tag','觀察類型',tags.filter(v=>v!=='城市預報'),x.tag||tags[0])}
    ${input('value','房間、地點或情境',x.value,'text',{maxlength:120,ph:'例如　臥室、窗邊、社區公園'})}
    ${group(select('envSource','資料來源',source,x.envSource),input('device','設備或測站（選填）',x.device))}
    ${group(entry('temp',x),entry('rh',x))}
    ${group(entry('co2',x),entry('noise',x))}
    ${U.details('空氣品質與花粉',h`
        ${group(select('standard','使用指標',index.map(k=>[k,aqiLabel(k)]),x.standard||index[0]),entry('aqi',x))}
        ${group(entry('pm',x),entry('dust',x))}
        ${input('pollenText','花粉種類與讀值',x.pollenText,'text',{maxlength:200})}
        ${quiet('各地空氣指標可能不同，請先核對')}
    `,x.tag==='戶外'||x.aqi!=null||x.pm!=null||!!x.pollenText||x.dust!=null)}
    ${U.details('天氣、日曬與通風',h`
       ${group(input('sky','天氣觀察',x.sky),entry('uv',x))}
       ${group(entry('wind',x),entry('rain',x))}
       ${input('airMove','通風情況或設備狀態',x.airMove,'text',{ph:'例如　開窗、換氣扇或除濕機'})}
    `,!!x.sky||x.uv!=null||x.wind!=null||x.rain!=null||!!x.airMove||['通風','戶外','晾衣','出門準備'].includes(x.tag))}
    ${quiet('手動填寫，不錄音或定位')}
 `;
 const score=x=>h`<div class="envMeasures">${pairs(x).map(([m,[n]])=>h`<div><small>${m==='aqi'?aqiLabel(x.standard)||n:n}</small><b>${value(m,x)}</b></div>`)}</div>`;
 const note=x=>h`<div class="envRead">
    <b>${x.value} · ${x.sky}</b>
    <p>${x.sourceDay} ${x.sourceTime} · ${x.zone}</p>${score(x)}
    <p>${x.pollenText}</p>
    ${quiet('這是城市附近的逐時模型預報，讀取時間為 '+x.sourceAt+'（城市當地時間）')}
    ${X.attribution({withAir:x.aqi!=null||!!x.pollenText})}
 </div>`;
 const edit=(id='',preset={})=>C.pageForm(k,id,preset,{
    body:x=>h`<section class="envForm">
        ${forecast(x)?note(x):airForm(x)}
        ${C.dt(x,{dayLabel:'紀錄日期',timeLabel:'紀錄時間'})}
        ${C.choices('envFeel','自己的感受（選填）',feels,Array.isArray(x.envFeel)?x.envFeel:[])}
        ${C.free(x)}
    </section>`,
    read:(v,f,x)=>{
       const obs={...C.checkWhen(v),envFeel:C.ticks(f,'envFeel').filter(n=>feels.includes(n)),note:values(v.note,3000)};
       if(forecast(x)){
         if(!T.date(x.sourceDay)||!T.time(x.sourceTime)||!Number.isFinite(x.temp))throw Error('找不到這筆逐時預報，請重新選擇。');
         return obs
       }
       if(!tags.slice(0,-1).includes(v.tag)||!source.includes(v.envSource))throw Error('請選擇類型與來源。');
       const saved={...obs,tag:v.tag,envSource:v.envSource};
       for(const m of Object.keys(metrics))saved[m]=read(m,v[m]);
       for(const key of ['device','value','sky','pollenText','airMove'])saved[key]=values(v[key],key==='pollenText'?200:120);
       if(saved.aqi!=null&&(!index.includes(v.standard)||v.standard===index[0]))throw Error('請先確認數字採用的空氣品質指標。');
       saved.standard=saved.aqi==null?'':v.standard;
       if(!pairs(saved).length&&!saved.envFeel.length&&!saved.note&&!saved.sky&&!saved.pollenText&&!saved.airMove)throw Error('可填一項觀察、感受或備註。');
       return saved
    },
    afterSave:x=>{state.day=x.d;state.month=x.d;state.view='list';state.filter='';state.where='';state.limit=16}
 });
 C.register(k,{handles:()=>true,edit});
 const choose=(n,pic,hint,a,cls='')=>h`<button class="envAct ${cls}" data-a="${a}">
    ${img(pic)}<span><b>${n}</b><small>${hint}</small></span>${ic('right')}</button>`;
 const views=[['room','環境','leaf'],['sky','天氣','sun'],['list','日誌','book'],['graph','趨勢','pulse']];
 const latest=x=>h`<div class="envRecent">
     ${head2('最近一次','envTab:list','全部紀錄')}
     <button data-a="${'log2:environment:'+x.id}"><b>${text(x.tag,x.value)}</b>
     <p>${x.d} ${x.t} · ${sourceText(x)}</p>${score(x)}
     <span>${text(x.sky,x.pollenText,x.envFeel?.join?.('、'),x.airMove)}</span></button>
   </div>`;
 function room(){
    const a=tracked(),last=a[0];
    return h`<div class="envLayout">
       <section>
          <button class="envHero" data-a="envNew:室內">
            <span><b>窗邊觀察站</b>
              <p>室內溫濕度與感受</p>${tag('記錄室內','plus')}</span>${img('hf_meter')}
          </button>
          <div class="envShort">
             ${choose('戶外觀察','hf_pollen','空氣、花粉與感受','envNew:戶外')}
             ${choose('城市天氣','hf_sunrain','降雨、日曬與空氣','envTab:sky')}
          </div>
          ${last?latest(last):h`<p class="envCaption">先記下一次觀察，這裡會顯示最近的紀錄。</p>`}
       </section>
       <section>
          ${head2('生活安排')}
          ${choose('晾衣與出門','hf_laundry','查看天氣和準備清單','envReady')}
          ${window.BluuLiving&&!BluuSpace.privateView()&&BluuApps.allowed('h_environment')?choose('室內溫濕度','dy_morning','手動或相容的藍牙感測器','scSensor'):''}
          ${choose('通風紀錄','hf_look','寫下開窗或換氣時間','envNew:通風')}
          ${Health.hidden('habit')?'':choose('建立通風提醒','hf_clock','自訂日期、時間和休息日','dcNewPlan:air')}
          ${head2('日誌與權限')}
          ${C.gate(k)}
          ${U.details('紀錄及資料來源',h`
            ${quiet('記下實測讀值與來源，僅供回顧')}
            ${quiet('密碼只保護日誌與附件，不含預報和排程')}
            ${link('https://airtw.moenv.gov.tw/','環境部空氣品質監測網')}
            ${link('https://www.airkorea.or.kr/','韓國 AirKorea')}
            ${link('https://www.airnow.gov/','美國 AirNow')}
            ${link('https://soramame.env.go.jp/','日本環境省大気汚染物質広域監視')}
            ${link('https://www.cnemc.cn/','中國環境監測總站')}
          `)}
       </section>
    </div>`
 }
 const cacheRow=()=>X.snapshot().find(x=>X.key(x.city)===state.ref)||X.snapshot()[0];
 function sky(){
   const cities=X.snapshot(),x=cacheRow(),r=x&&X.closest(x),d=x&&X.report(x);
   const bar=h`<button class="envHero envSky" data-a="envCity">
      <span><small>BLUU SKY</small><b>看看窗外</b><p>選擇城市，確認後才會連線。</p>${tag('查詢城市','search')}</span>
      ${img('hf_sunrain')}</button>`;
   return h`<div class="envLayout">
     <section>${bar}
      ${cities.length?head2('離線預報'):''}
      ${cities.length?h`<div class="envChips">${cities.map(y=>chip('envForecast:'+X.key(y.city),y.city.name,X.key(y.city)===X.key(x.city)))}</div>`:''}
      ${x?h`<h3>${x.city.name} · ${X.qualifier(x)}</h3>
        <p class="envCaption">讀取於 ${X.stamp(x.at,x.city)}（${x.city.zone}）</p>
        ${d?X.notes(x,d.d):quiet('這份預報不涵蓋當地今天。')}
        ${row(btn('envRead','查看逐時預報','s sm','cloud'),btn('envRefresh','更新','s sm','rewind'))}
      `:quiet('可在本機保留六個城市的預報')}
      ${jump('envReady','check','晾衣與出門準備')}
     </section>
     <section>
        ${x&&r?h`<div class="envNow"><small>${x.city.name}　${r.d} ${r.t}</small>
           <h2>${X.code(r.code)}　${value('temp',r)}</h2>${score({...r,temp:null,standard:'美國 AQI'})}
           ${x.withAir?quiet(byHour(x)?.pollenText||'此地或這個時段沒有花粉預報。') :''}
           ${Number.isFinite(r.temp)?btn('envKeep','記下這小時的預報','wide','book'):''}
        </div>`:h`${choose('戶外手記','hf_pollen','記錄自己的觀察與感受','envNew:戶外')}
           ${quiet('缺少空氣或花粉資料時，請查當地公告')}`}
        ${X.attribution(x)}
     </section>
   </div>`
 }
 ACTS.envReady=()=>{
    const items=['查看官方天氣和警特報','選擇通風位置或室內晾衣備案','查看降雨機率，安排收衣時間','確認空氣品質與花粉資訊','備妥衣物、雨具和遮陽用品','核對隨身物品'];
    Sheet.open({title:'出門與晾衣準備',protected:true,body:()=>h`
       <div class="envPrep">${tag('這次的清單','check')}
         ${items.map((s,i)=>K.check('prepare'+i,s))}
       </div>${quiet('勾選不會保留，可另寫日誌')}
       ${row(btn('envNew:晾衣','晾衣紀錄','s'),btn('envNew:出門準備','出門紀錄','s'))}`,
       foot:()=>btn('close','完成','wide','check')})
 };
 const filters=()=>h`<div class="envFilter">${group(select('kind','類型',[['','所有類型'],...tags],state.filter,'envFilter:filter'),
     select('where','地點或情境',[['','全部地點'],...K.uniq(tracked().map(x=>x.value))],state.where,'envFilter:where'))}</div>`;
 function list(){
    const a=history(),d=state.day,m=state.month||today(),map=C.byDay(a);
    const b=d?map.get(d)||[]:a;
    return h`${filters()}<div class="envLayout"><section>
         ${C.month(m,map,'envDay','envMonth',d)}
         ${row(btn('envDay:all','全部日期','s sm','list'),btn('statKind:environment','歷史報告','s sm','book'))}
       </section><section>
         ${head2(d||'全部紀錄','envNew:室內','新增')}
         ${b.length?Health.list(b.slice(0,state.limit)):empty('leaf','這裡還沒有觀察','選擇其他日期或更新篩選條件。')}
         ${b.length>state.limit?btn('envMore','載入更多','s wide','down'):''}
       </section></div>`
 }
 // Do not average across AQI scales, dates or sources. Daily dots show only
 // the final reading in each day. Missing days break the line.
 const series=(list,m,range)=>{
    const start=T.shift(today(),1-range),all=new Map();
    for(const x of list){
       if(!Number.isFinite(x[m])||x.d<start||x.d>today())continue;
       const label=text(x.tag,x.value,sourceText(x),m==='aqi'?aqiLabel(x.standard):'');
       const key=JSON.stringify([x.tag,x.value,x.envSource,x.device,x.zone,m==='aqi'?aqiLabel(x.standard):'']);
       if(!all.has(key))all.set(key,{key,label:forecast(x)?text(x.value,'城市預報',m==='aqi'?aqiLabel(x.standard):''):label,days:new Map()});
       const a=all.get(key).days;
       if(!a.has(x.d)||a.get(x.d).t<x.t)a.set(x.d,x)
    }
    return [...all.values()].map(({key,label,days})=>({key,label,points:[...days.values()].sort((a,b)=>a.d.localeCompare(b.d))}))
 };
 function chart(g,m,range){
    const a=g.points,start=T.shift(today(),1-range),last=a.at(-1),nums=a.map(x=>x[m]);
    const lo=Math.min(...nums),hi=Math.max(...nums),spread=hi-lo;
    const x=r=>18+T.diff(start,r.d)*276/(range-1),y=r=>spread?106-85*(r[m]-lo)/spread:64;
    return h`<section class="envSeries">
      <small>${g.label}</small>
      <h2>${value(m,last)}</h2>
      <p>${last.d} ${last.t} · 共 ${a.length} 天有資料</p>
      <svg viewBox="0 0 312 137" aria-hidden="true" class="envChart">
       ${[21,64,107].map(v=>h`<path d="${'M18 '+v+'H294'}" stroke="#ccdeee" stroke-dasharray="4 4" fill="none"/>`)}
       ${a.map((r,i)=>{
          const p=a[i-1];
          return h`${p&&T.diff(p.d,r.d)===1?h`<line x1="${x(p)}" x2="${x(r)}" y1="${y(p)}" y2="${y(r)}" stroke="#6098ca" stroke-width="2.5"/>`:''}
             <circle cx="${x(r)}" cy="${y(r)}" r="${range>40?2:4}" fill="#407bae"/>`
       })}
       <text x="8" y="129">${start.slice(5)}</text><text text-anchor="end" x="304" y="129">${today().slice(5)}</text>
      </svg>
      <p>${spread?'最低 '+lo+'　最高 '+hi:lo+'（相同讀值）'} ${metrics[m][1]}</p>
      ${U.details('查看每天的最後一筆',Health.list([...a].reverse()))}
    </section>`
 }
 function graph(){
    const m=state.metric,r=state.range,a=series(history(),m,r);
    return h`${filters()}${group(select('metric','觀察項目',Object.entries(metrics).map(([m,[n]])=>[m,n]),m,'envMetric'),
       select('range','最近',[[7,'7 天'],[30,'30 天'],[90,'90 天']],r,'envRange'))}
       ${quiet('分來源顯示每天最後讀值，缺值留白')}
       <div class="envPlots">${a.length?a.slice(0,state.limit).map(g=>chart(g,m,r)):empty('pulse','還沒有符合的數值','可更換觀察項目、範圍或篩選條件。')}</div>
       ${a.length>state.limit?btn('envMore','查看其他組別','s wide','down'):''}`
 }
 const ordered={room,sky,list,graph};
 const refresh=()=>{if(UI.tab==='health'&&UI.sub===k)UI.render()};
 ACTS.envCity=()=>X.query(null);
 ACTS.envTab=t=>{if(Object.hasOwn(ordered,t)){state.view=t;state.limit=16;state.day='';refresh()}};
 ACTS.envNew=t=>{if(tags.slice(0,-1).includes(t))edit('',{tag:t})};
 ACTS.envDay=d=>{state.day=T.date(d)&&state.day!==d?d:'';if(state.day)state.month=d;state.limit=16;refresh()};
 ACTS.envMonth=n=>{state.month=C.shiftMonth(state.month||today(),n);state.day=+n?'':today();refresh()};
 ACTS.envFilter=(v,key)=>{if(['filter','where'].includes(key)){state[key]=v;state.limit=16;state.day='';refresh()}};
 ACTS.envRange=v=>{if([7,30,90].includes(+v))state.range=+v;refresh()};
 ACTS.envMetric=v=>{if(Object.hasOwn(metrics,v))state.metric=v;refresh()};
 ACTS.envMore=()=>{state.limit+=16;refresh()};
 ACTS.envForecast=ref=>{state.ref=ref;refresh()};
 ACTS.envRead=()=>{const x=cacheRow();if(x)X.display(x,'',true);else refresh()};
 ACTS.envRefresh=()=>{const x=cacheRow();if(x)X.prompt(x.city);else refresh()};
 ACTS.envKeep=()=>{
    const x=cacheRow();if(!x)return toast('找不到這個城市的預報。');
    let item;try{item=byHour(x)}catch{}
    if(!item)return toast('這份預報沒有可用的當地逐時資料。');
    C.guard(k,()=>{
       const last=tracked().find(a=>forecast(a)&&a.sourceDay===item.sourceDay&&a.sourceTime===item.sourceTime&&a.zone===item.zone&&a.value===item.value);
       if(last)return ask2('這小時已經有預報紀錄','若要另外留下當下感受，可以新增一筆。','另建一筆',()=>edit('',item));
       edit('',item)
    })
 };
 const opts=BluuApps.data.get('h_environment');
 if(opts)Object.assign(opts,{hint:'空氣、濕度、噪音、天氣與紫外線',picture:'hf_meter'});
 PAGES['health-'+k]=()=>{
    if(Vault.locked(k))return Vault.gate(k);
    const body=ordered[state.view]||room;
    C.keepSelected('.envPage .hmTabs');
    return h`<div class="envPage" data-view="${state.view}">
       ${back('go:health','健康中心')}
       ${title2('AIR','環境日誌',btn('envNew:室內','新增','sm','plus'))}
       ${U.tabs(views,state.view,'envTab')}
       ${body()}
    </div>`
 };
 return {k,state,edit,choose,metrics,pairs,byHour,extra,series,read,value,views,tracked}
})();
