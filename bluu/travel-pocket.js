'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 // Calculators use local units. Amounts entered here never become a charge.
 const units={
   長度:[['毫米',.001],['公分',.01],['公尺',1],['公里',1000],['英寸',.0254],['英尺',.3048],['碼',.9144],['英里',1609.344]],
   重量:[['公克',1],['公斤',1000],['盎司',28.349523125],['磅',453.59237],['台斤',600]],
   容量:[['毫升',1],['公升',1000],['日式量杯',200],['美制液量盎司',29.5735295625],['美制加侖',3785.411784],['英制加侖',4546.09]],
   溫度:[['攝氏 °C',1,0],['華氏 °F',5/9,-32],['絕對溫度 K',1,-273.15]],
   面積:[['平方公尺',1],['平方英尺',.09290304],['坪',400/121],['公頃',10000]],
   時長:[['分鐘',1],['小時',60],['天',1440],['週',10080]]
 };
 const paper=[['A3',297,420],['A4',210,297],['A5',148,210],['A6',105,148],['B5（ISO）',176,250],['B5（JIS）',182,257],['Letter',215.9,279.4],['Legal',215.9,355.6],['4 × 6 相片',101.6,152.4]];
 const disp=(x,d=5)=>Number(x.toFixed(d)).toLocaleString('zh-TW',{maximumFractionDigits:d});
 function convert(kind,v,src,dst){
  const [a,m,r=0]=units[kind][src],[b,n,s=0]=units[kind][dst];
  const norm=(+v+r)*m;
  if(kind==='溫度'&&norm< -273.150001||kind!=='溫度'&&norm<0)return null;
  return norm/n-s
 }
 const box=(main='',body='')=>h`<div class="trTotal" role="status"><b>${main}</b>${body?h`<small>${body}</small>`:''}</div>`;
 const calcForm=(title,html,run,note,more={})=>{
   form(title,()=>h`${html}<output class="trConverter" aria-live="polite"></output>${note?quiet(note):''}${more.extra||''}`,
   ()=>Sheet.close(),{button:'完成',after:f=>{
    const update=()=>{
     const output=f.querySelector('output');
     try{
      if(f.querySelector('input:invalid'))throw Error('請檢查欄位的格式與範圍。');
      output.innerHTML=val(run(Object.fromEntries(new FormData(f)),f))
     }catch(e){output.textContent=e.message}
    };
    f.oninput=f.onchange=update;f._run=update;update()
   }})
 };
 ACTS.trUnits=()=>{
  const id='長度',opts=units[id].map(([n],i)=>[i,n]);
  calcForm('旅行換算尺',h`${select('k','要換算什麼？',Object.keys(units),id)}
   ${num('v','數值',1,{min:-1e9,req:true})}${group(select('a','原單位',opts,1),select('b','換算為',opts,4))}
   ${row(btn('trUnitsSwap','對調單位','s sm','swap'))}`,(v,f)=>{
    const k=v.k,o=units[k],e=f.elements;
    if((f.unit||id)!==k){
     const opts=o.map(([n],i)=>[i,n]);
     e.a.innerHTML=val(K.opts(opts,0));e.b.innerHTML=val(K.opts(opts,1));v.a=0;v.b=1
    }
    f.unit=k;
    const n=convert(k,v.v,v.a,v.b);
    return n==null?quiet('請檢查輸入值。'):box(disp(n,7)+' '+o[v.b][0],v.v+' '+o[v.a][0])
   },'鞋碼、成衣尺寸與托運規格請依品牌及承運單位的對照表核對。',{
    extra:h`<details><summary>紙張與相片尺寸</summary><div class="trLines">${paper.map(([n,a,b])=>h`<div><b>${n}</b><span>${a} × ${b} mm</span></div>`)}</div></details>`
   })
 };
 ACTS.trUnitsSwap=()=>{const f=$('#modal form'),e=f.elements;[e.a.value,e.b.value]=[e.b.value,e.a.value];f._run()};
 const currency=(p=work())=>{const k=p?.cities?.[0]?.currency;return T.currencies.includes(k)?k:p?.base||'TWD'};
 ACTS.trTip=()=>{
  const p=work();
  calcForm('小費和分帳',h`
   ${group(num('sum','帳單金額','',{req:true}),select('cur','幣別',T.currencies,currency(p)))}
   ${group(num('fee','服務費 %',0,{max:100}),num('tip','小費 %',0,{max:100}))}
   ${num('count','一起分幾份？',p?.size||2,{min:1,max:100,step:1,req:true})}`,
   v=>{
    const service=T.round(v.sum*v.fee/100),tip=T.round(v.sum*v.tip/100),total=T.round(+v.sum+service+tip);
    const shares=Object.values(T.shares(total,Array(+v.count).fill(1))),g=[...new Set(shares)];
    return h`${box(T.money(total,v.cur),'服務費 '+T.money(service,v.cur)+'　·　小費 '+T.money(tip,v.cur))}
    <div class="trLines">${g.map(a=>h`<div><b>${shares.filter(i=>i===a).length} 份</b><span>每份 ${T.money(a,v.cur)}</span></div>`)}</div>`
   },'以未含服務費與小費的帳單為基準，兩項分開計算。依店家明細調整，這裡不會付款或記帳。')
 };
 ACTS.trPassWorth=()=>calcForm('交通票券試算',h`
  ${group(num('pass','周遊券價格',0,{req:true}),select('cur','幣別',T.currencies,currency()))}
  ${num('add','另加自付車資',0)}
  ${area('rides','逐段單買車資','', '一段一行，或以空格、逗號分開',1400,4,true)}`,
  v=>{
   const a=v.rides.trim().split(/[\s,，、]+/);if(!a.length||!a.every(x=>/^[0-9]+(\.\d{1,4})?$/.test(x)&&+x<1e7))return quiet('請逐段輸入金額，省略千分位符號。');
   const full=T.round(a.reduce((a,x)=>a+Number(x),0)),cost=T.round(+v.pass+(+v.add)),delta=T.round(full-cost),fmt=n=>T.money(n,v.cur);
   return box(!delta?'兩種方式金額相同':(delta<0?'分段購買':'使用周遊券')+'少 '+fmt(Math.abs(delta)),a.length+' 段單買 '+fmt(full)+'　·　周遊券與另付車資 '+fmt(cost))
  },'請依業者資料輸入票價，另外確認路線、日期、車種、預約費和適用資格。');
 ACTS.trParking=()=>calcForm('停車費試算',h`
    ${group(num('length','停車分鐘',60,{req:true,max:1e6}),num('free','免費分鐘',0))}
    ${group(num('unit','每幾分鐘計費？',30,{min:1,max:1440,req:true}),num('unitCost','每次費用',0,{req:true}))}
    ${group(num('limit','本次上限（選填）',''),select('cur','幣別',T.currencies,currency()))}`,
    v=>{
     const n=Math.ceil(Math.max(0,v.length-v.free)/v.unit),total=Math.min(v.limit===''?Infinity:Number(v.limit),n*v.unitCost);
     return box(T.money(total,v.cur),'共計 '+n+' 個收費時段')
    },'扣除免費時間後，未滿一個時段以一個時段計。跨日或分時費率請分開計算。');
 const zoneTime=(zone,t)=>{
   const a=J.clock(zone,t);
   return a?[a.d,a.t].join('　'):'請檢查時區'
 };
 const prZone=(z,p)=>p?.cities.find(x=>x.zone===z)?.name||z;
 ACTS.trClock=()=>{
  const p=work()||{cities:[]},here=J.homeZone(),zones=K.uniq([here,...p.cities.map(x=>x.zone),'Asia/Taipei','Asia/Tokyo','Asia/Seoul','Europe/Paris','Europe/London','America/New_York','America/Los_Angeles','UTC']);
  const list=J.zoneList(p,'','').filter(x=>typeof x==='string'),c=J.clock(here),to=zones.find(z=>z!==here);
  const clocks=ms=>h`<div class="trClockList">${zones.filter(z=>J.clock(z,ms)).map(z=>{const a=J.clock(z,ms),hr=Number(a.t.slice(0,2));return h`<div>${ic(hr>=6&&hr<18?'sun':'moon')}<span>${prZone(z,p)}<small>${a.d}</small></span><b>${a.t}</b></div>`})}</div>`;
  calcForm('世界時鐘',h`${select('from','從這個時區',list,here)}
   ${group(input('d','日期',c.d,'date',{req:true}),input('t','時間',c.t,'time',{req:true}))}
   ${select('dest','轉為',list,to)}${row(btn('trNow','現在時間','s sm','time'),btn('trClockSwap','對調','s sm','swap'))}`,
   v=>{
    const ts=J.instant(v.d,v.t,v.from);
    if(ts==null)return quiet('這個時間不存在或因日光節約時間而重複。請另外確認。');
    const a=J.clock(v.dest,ts);if(!a)return quiet('這個目的地的時區尚未確認。');
    const delta=(T.diff(v.d,a.d)*1440+T.minutes(a.t)-T.minutes(v.t))/60;
    return h`${box(zoneTime(v.dest,ts),v.dest+'　·　'+(delta===0?'同一時間':(delta>0?'快 ':'慢 ')+disp(Math.abs(delta))+' 小時'))}
     ${head2('同一刻的世界')}${clocks(ts)}`
   },'日夜圖示以當地早上 6 點到傍晚 6 點區分。時間依裝置的時區資料計算。')
 };
 ACTS.trNow=()=>{const f=$('#modal form'),e=f.elements,{d,t}=J.clock(e.from.value);e.d.value=d;e.t.value=t;f._run()};
 ACTS.trClockSwap=()=>{
   const f=$('#modal form'),e=f.elements,a=J.instant(e.d.value,e.t.value,e.from.value);if(a==null)return;
   const {d,t}=J.clock(e.dest.value,a);[e.from.value,e.dest.value]=[e.dest.value,e.from.value];e.d.value=d;e.t.value=t;f._run()
 };
 ACTS.trDates=()=>{
  const p=work(),a=p?.start||today(),b=p?.end||T.shift(a,1),here=J.homeZone(),dest=p?.cities[0]?.zone||here,list=J.zoneList(p||{cities:[]},dest,here).filter(x=>typeof x==='string');
  calcForm('時間與天數',h`
   ${group(input('d','出發地日期',a,'date',{req:true}),input('t','出發時間','09:00','time',{req:true}))}${select('fromZone','出發地時區',list,here)}
   ${group(input('end','目的地日期',b,'date',{req:true}),input('arrive','抵達時間','15:00','time',{req:true}))}${select('toZone','目的地時區',list,dest)}`,
   v=>{
    const timing=J.timing(v),n=T.diff(v.d,v.end);
    if(timing.min==null)return quiet('無法確認當地時間，請留意日光節約時間重複或缺少的時段。');
    return h`${box(J.spanMin(timing.min),n>=0?'按日曆日期計 '+(n+1)+' 天 '+n+' 夜':'目的地的日曆日期較早')}
      <div class="trLines">${[['年 / 月 / 日',0,1,2],['日 / 月 / 年',2,1,0],['月 / 日 / 年',1,2,0]].map(([s,...order])=>h`<div><b>${s}</b><span>${order.map(i=>v.end.split('-')[i]).join(' / ')}</span></div>`)}</div>`
   },'日期順序以文件發行單位為準。跨越國際換日線時，日曆天數與實際經過時間可能不同。')
 };
 ACTS.trRegion=()=>{
  const o={title:'目的地小抄',body:()=>h`
    ${input('n','查城市或地區',work()?.cities[0]?.name||'','search',{input:'trRegionFind'})}
    <div id="trRegionList"></div>${link(...[...A.links.plug].reverse())}${link(...[...A.links.bag].reverse())}
    ${quiet('國碼、幣別與時區以地名資料為參考。國際電話以 +、國碼、當地規定的號碼組成，前導 0 的處理依目的地而異。')}`,after:()=>ACTS.trRegionFind($('#modal [name=n]').value)};
  Sheet.open(o)
 };
 ACTS.trRegionFind=q=>{
  const a=A.search(q,7);$('#trRegionList').innerHTML=val(a.length?a.map(c=>{
   const m=A.ref(c);return h`<article class="trRegion"><b>${c.name} · ${c.region}</b>
     <span>${[c.phone?'+'+c.phone:'',c.currency,c.zone].filter(Boolean).join('　')}</span>${m?link(m[1],m[0]):''}</article>`
  }):quiet('請換個地名查查看。'))
 };
 Object.assign(J,{convert,calcForm,currency,zoneTime})
})();
