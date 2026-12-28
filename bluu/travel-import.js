'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const cap=160000;
 const sanitize=(x,n=120)=>typeof x==='string'?x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,n):'';
 const stopsOf=list=>list.map(x=>({n:x.n,d:x.d,t:x.t||'',dur:x.dur,kind:x.kind,city:x.city||'',area:x.area||'',ride:x.ride||''}));
 const wire=(p,rows)=>({type:'BLUU-ITINERARY',version:1,name:p.name,start:p.start,end:p.end,dest:p.cities.map(x=>x.name),stops:stopsOf(rows)});
 function normalize(data,p,d){
  const n=sanitize(data.n||data.name||data.title||data.地點||data.項目||data.景點||data.名稱||data.行程);
  if(!n)return null;
  const optional=(a,b)=>sanitize(a||b);
  const raw=data.d||data.date||data.日期||d,t=optional(data.t||data.time||data.時間||data.開始時間,'').replace(/^(.)[:：]/,'0$1:').replace('：',':').slice(0,5);
  const date=T.date(raw)?raw:d;
  const k=optional(data.kind||data.category,data.分類);
  const kind=T.kinds.includes(k)?k:guess(n);
  const x=T.slot(date,T.time(t)?t:'',n,Math.round(T.num(data.dur||data.duration||data.分鐘||data.時長||60,1,1440)),kind,{
   city:optional(data.city||data.城市,T.cityAt(p,date).name),area:optional(data.area,data.街區),
   address:optional(data.address,data.地址),ride:optional(data.ride,data.交通),
   note:sanitize(data.note||data.備註,1200),cost:T.round(T.num(data.cost||data.費用)),keep:true
  });
  const la=data.lat??data.緯度,lg=data.lng??data.lon??data.經度;
  if(A.coord(la,lg)){x.lat=+la;x.lng=+lg}
  if(!T.date(raw))x.readWarning='日期待核對';
  if(t&&!x.t)x.readWarning='時間待核對';
  return x
 }
 function guess(n){
  const choices=[[/早餐|午餐|晚餐|餐廳|吃|拉麵|小吃/,'美食'],[/咖啡|下午茶/,'咖啡廳'],[/機場|航班|電車|巴士|新幹線|交通|地鐵|火車|接送/,'交通'],[/商店|購物|百貨/,'購物'],[/住宿|飯店|民宿|入住/,'住宿'],[/海邊|沙灘/,'海邊'],[/溫泉/,'溫泉'],[/動漫|巡禮/,'動漫巡禮'],[/展覽|美術館/,'展覽'],[/樂園/,'主題樂園'],[/演唱會|音樂祭/,'演唱會'],[/集合/,'集合'],[/攝影|拍照/,'攝影']];
  return choices.find(([r])=>r.test(n))?.[1]||'自由探索'
 }
 function csv(text,sep=','){
  const rows=[];let row=[],val='',quotes=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quotes&&text[i+1]==='"'){val+='"';i++}else quotes=!quotes}
    else if(!quotes&&(c===sep||c==='\n')){row.push(val.trim());val='';if(c==='\n'){rows.push(row);row=[]}}
    else val+=c
  }
  if(quotes)throw Error('有一筆文字的引號尚未成對，請檢查。');
  if(val||row.length)rows.push([...row,val.trim()]);
  return rows
 }
 function agenda(text,p,d){
  const out=[];
  const instant=v=>{
    const m=v?.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/i);
    if(!m)return;
    const a=m[1]+'-'+m[2]+'-'+m[3],t=m[4]?m[4]+':'+m[5]:'';
    if(!T.date(a)||t&&!T.time(t))return;
    return {d:a,t,abs:!!m[6],stamp:Date.parse(a+'T'+(t||'00:00')+':00Z')}
  };
  for(const m of text.replace(/\n[ \t]/g,'').matchAll(/^BEGIN:VEVENT$[\s\S]*?^END:VEVENT$/gmi)){
   const main=m[0].split(/^BEGIN:VALARM$/mi)[0];
   const prop=key=>main.match(new RegExp('^'+key+'(?:;[^:\\n]+)?:(.*)$','mi'))?.[1]?.replace(/\\([,;\\nN])/g,(s,c)=>/[nN]/.test(c)?'\n':c).trim();
   const k=instant(prop('DTSTART')),end=instant(prop('DTEND'));
   if(!k||!prop('SUMMARY'))continue;
   let local=k,zone=prop('X-BLUU-ZONE'),readWarning='';
   if(k.abs){
    if(!zone||!J.clock(zone,k.stamp)){
     zone=T.cityAt(p,k.d)?.zone;
     readWarning=zone?'已按 '+zone+' 換算，請核對':'沿用 UTC，請核對時區'
    }
    if(zone)local=J.clock(zone,k.stamp)||k
   }else if(/^DTSTART;.*TZID=/im.test(main))readWarning='依匯入文件的鐘面時間，請核對時區';
   const x=normalize({n:prop('SUMMARY'),d:local.d,t:local.t,note:prop('DESCRIPTION'),address:prop('LOCATION')},p,d);
   if(!x)continue;
   if(end&&k.t&&end.t&&end.stamp>k.stamp&&k.abs===end.abs)x.dur=T.num((end.stamp-k.stamp)/60000,1,1440);
   if(readWarning)x.readWarning=readWarning;
   out.push(x)
  }
  return out
 }
 const hash=x=>[x.d,x.t,x.n.trim()].join('•');
 const section=/^\s*(?:[#●\-\d]+\s*)?(行李(?:清單)?|準備(?:事項)?|旅行須知|注意事項|待辦(?:事項)?|每日行程|行程)\s*[:：]?\s*$/;
 const asTable=(line,sep)=>line.includes(sep)&&/(?:^|[,\t])["']?(?:日期|項目|地點|時間|date|name|time|title|行程)["']?(?=[,\t]|$)/i.test(line);
 function parse(raw,p,d=p.start){
  let txt=small(raw),stops=[],pack=[],todo=[],notes=[];
  if(txt.startsWith('[')||txt.startsWith('{')){
    let obj;try{obj=JSON.parse(txt)}catch{throw Error('這份 JSON 格式不完整，請重新確認。')}
    const original=Array.isArray(obj)?obj:obj.stops||obj.itinerary||obj.行程;
    if(!Array.isArray(original))throw Error('找不到行程陣列，可以改貼上逐行行程。');
    stops=original.filter(x=>x&&typeof x==='object').map(x=>normalize(x,p,d)).filter(Boolean);
    for(const list of ['pack','notes','todo'])if(Array.isArray(obj[list])){
     for(const x of obj[list])if(x)add(list,typeof x==='string'?x:x.n||x.name,x)
    }
  }else if(txt.includes('BEGIN:VEVENT'))stops=agenda(txt,p,d);
  else if(asTable(txt.split('\n')[0],',')||asTable(txt.split('\n')[0],'\t')){
    const rows=csv(txt,txt.split('\n')[0].includes('\t')?'\t':','),names=rows.shift().map(x=>x.trim().toLowerCase());
    for(const data of rows){
     const o=Object.fromEntries(names.map((n,i)=>[n,data[i]]));
     const x=normalize(o,p,d);if(x)stops.push(x)
    }
  }else{
   let k='stops',date=d;
   for(let line of txt.split('\n')){
    let a=line.trim().replace(/^[-*•・✦→✔✅\s]+/,'').replace(/^\d{1,2}[)）.、]\s+/,'').trim();if(!a)continue;
    const sec=a.match(section);if(sec){k=kindOf(sec[1]);continue}
    const label=a.match(/^(行李|旅行須知|須知|注意|待辦|準備|行程)\s*[:：]\s*(.*)$/);
    const type=label?kindOf(label[1]):k;a=label?label[2]:a;
    if(type!=='stops'){for(const x of (type==='pack'?a.split(/[、,，]/):[a]))add(type,x,{});continue}
    const mark=a.match(/^(?:day\s*|第\s*|d)(\d{1,3})(?:\s*天)?\s*[:：·|]?\s*/i);
    if(mark){date=T.shift(p.start,Math.max(0,Number(mark[1])-1));a=a.slice(mark[0].length)}
    const stamp=a.match(/^(?:((?:19|20|21)\d\d)[\-\/.年])?(\d{1,2})[\/.月-](\d{1,2})日?(?=\s|,|，|$|[（(])/);
    if(stamp){
      const d0=(stamp[1]||date.slice(0,4))+'-'+pad2(stamp[2])+'-'+pad2(stamp[3]);
      if(!T.date(d0))throw Error('日期無效 · '+stamp[0]);
      date=!stamp[1]&&d0<p.start&&p.end.slice(0,4)>p.start.slice(0,4)?p.end.slice(0,4)+d0.slice(4):d0;
      a=a.slice(stamp[0].length).replace(/^[（(](?:星期|週)?[一二三四五六日天][)）]/,'').trim()
    }
    if(!a)continue;
    const slot=a.match(/^(?:(上午|下午|晚上|早上|中午)\s*)?(\d{1,2})[：:時點](\d{1,2})?分?(?:\s*[-~–—至]\s*(\d{1,2})[：:時點](\d{1,2})?分?)?[\s|｜·、,，:：\-]*/);
    let t='',dur;
    if(slot){
     const h=+slot[2],afternoon=/下午|晚上|中午/.test(slot[1]),hour=afternoon&&h<12?h+12:h===12&&slot[1]==='上午'?0:h;
     t=pad2(hour)+':'+pad2(slot[3]||0);
     if(!T.time(t))throw Error('請核對時間 · '+line.slice(0,72));
     if(slot[4])dur=(+slot[4]+(afternoon&&+slot[4]<12?12:0))*60+Number(slot[5]||0)-T.minutes(t);
     a=a.slice(slot[0].length)
    }else{
     const time=a.match(/^(上午|下午|晚上|早上|中午)[：:\s]+/);
     if(time){t=({上午:'09:00',早上:'08:00',中午:'12:00',下午:'14:00',晚上:'18:00'})[time[1]];a=a.slice(time[0].length)}
    }
    let parts=a.split(/[|｜\t]/).map(s=>s.trim()),n=parts[0],cost='';
    const fee=n.match(/\s+(?:NT\$|TWD\s*|費用[：: ]+)([\d,.]+)$/i);
    if(fee&&p.base==='TWD'){cost=Number(fee[1].replaceAll(',',''));n=n.slice(0,fee.index)}
    const x=normalize({n,t,d:date,dur:dur>0?dur:60,address:parts[1],note:parts[2],cost:cost||Number(parts[3])||0,ride:parts[4]},p,date);
    if(x)stops.push(x)
   }
  }
  function kindOf(name){return /行李/.test(name)?'pack':/須知|注意/.test(name)?'notes':/待辦|準備/.test(name)?'todo':'stops'}
  function add(k,n,x){
   if(!(n=sanitize(n)))return;
   const r={n,id:uid('a'),done:false,keep:true};
   if(k==='pack')pack.push({...r,kind:T.packGroups.includes(x.kind)?x.kind:'其他',q:T.num(x.q||1,1,999),g:T.num(x.g,0,1e5),bin:'b0',who:'m0',back:false});
   if(k==='notes')notes.push({...r,body:sanitize(x.body||x.n||n,900),source:'匯入文字'});
   if(k==='todo')todo.push({...r,d:T.date(x.d)?x.d:d,note:sanitize(x.note,600)})
  }
  if(stops.length+pack.length+notes.length+todo.length>650)throw Error('一次最多 650 項，請分段整理。');
  const seen=new Set(p.stops.map(hash));
  for(const x of stops){x.duplicate=seen.has(hash(x));seen.add(hash(x))}
  return {stops,pack,todo,notes}
 }
 function small(s){
   const val=String(s||'').replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').trim();
   if(!val)throw Error('請貼上行程或選擇檔案。');
   if(val.length>cap)throw Error('文字太長，請分次整理。');
   return val
 }
 function confirm(p,proposed,newTrip=false){
  const arr=proposed.stops||[],all=Object.values(proposed).flat();
  if(!all.length)throw Error('沒有找到可匯入的項目，請核對內容。');
  const bad=x=>x.d<p.start||x.d>p.end;
  const preview=()=>h`<div class="trPage trImportRows"><h3>${p.name}</h3><p>${span(p)} · ${all.length} 項</p>
    ${quiet('請勾選草稿，預設略過重複或超出日期者')}
    ${arr.length?head2('行程 '+arr.length):''}${arr.map(x=>check('pick',h`<b>${x.n}</b><small>${[x.d,x.t||'待定',x.kind,x.duplicate?'重複':'',bad(x)?'日期在範圍外':'',x.readWarning].filter(Boolean).join(' · ')}</small>`,!x.duplicate&&!bad(x),x.id))}
    ${['pack','notes','todo'].map((k,i)=>proposed[k]?.length?h`${head2(['行李','須知','待辦'][i])}
      ${proposed[k].map(x=>check('pick',x.n,!p[k].some(r=>x.n===r.n),x.id))}`:'')}
  </div>`;
  form('核對匯入資料',preview,(v,f)=>{
   const ids=new Set(new FormData(f).getAll('pick'));
   if(!ids.size)throw Error('請先勾選一項。');
   const fill=q=>{
     const rows=arr.filter(x=>ids.has(x.id)).map(x=>{const y={...x};delete y.duplicate;delete y.readWarning;return y});
     if(rows.length)T.savePlan(q,'匯入行程之前',[...q.stops,...rows].sort(T.compare));
     for(const k of ['pack','notes','todo'])q[k].push(...(proposed[k]||[]).filter(x=>ids.has(x.id)))
   };
   if(newTrip){const q=T.copy(p);fill(q);T.apply(q,T.propose(q));q.history=[];J.preview(q)}
   else edit(fill,{p,all:true,link:true,go:'route',msg:'匯入完成'})
  },{button:newTrip?'預覽整趟旅行':'加入這本手帳'})
 }
 function suggest(f){
  const text=f.elements.plan.value.trim();if(!text)return;
  let obj;try{obj=JSON.parse(text)}catch{}
  if(obj?.type==='BLUU-ITINERARY'&&obj.version===1&&Array.isArray(obj.stops)){
   const pick=(k,v)=>{if(!f.elements[k].value&&v)f.elements[k].value=v};
   pick('dest',Array.isArray(obj.dest)?obj.dest.filter(x=>typeof x==='string').join('、'):'');
   pick('n',sanitize(obj.name,66));
   if(T.date(obj.start))pick('start',obj.start);
   if(T.date(obj.end))pick('end',obj.end)
  }
  const ds=[...text.matchAll(/(20\d\d)[\-\/.年](\d\d?)[\-\/.月](\d\d?)/g)].map(m=>m[1]+'-'+pad2(m[2])+'-'+pad2(m[3])).filter(T.date).sort();
  if(ds.length&&!f.elements.start.value)f.elements.start.value=ds[0];
  if(ds.length&&!f.elements.end.value)f.elements.end.value=ds.at(-1)
 }
 ACTS.trSuggestImport=(v,el)=>{if(el.form.elements.start)suggest(el.form)};
 function launch(p){
  form(p?'匯入旅行資料':'由行程建立旅行',()=>h`
    ${p?'':jump('trRestore','lock','復原加密手帳','從自己的 .bluu 備份建立副本')}
    ${BluuReader.scanButton('plan','journey')}
    ${K.area('plan','貼上行程、攻略文字或匯入檔案','','Day 1\n09:00 早餐\n10:30 美術館 | 地址 | 備註\n行李：雨傘、相機\n須知：入場前請確認預約',cap,7,true)}
    ${quiet('請匯入有權使用的內容，不直接擷取網址')}
    ${p?select('d','沒有日期時歸入',J.steps(p),current(p)):h`
      ${input('dest','目的地（以頓號分隔）','','text',{req:true})}
      ${group(input('start','出發日期','','date',{req:true}),input('end','回程日期','','date',{req:true}))}
      ${input('n','旅行名稱')}`}
    <details class="trExtra"><summary>欄位格式</summary>
    <p>文字每行一站，地點後可加欄位</p>
    <p>地址 | 備註 | 費用 | 交通</p>
    <p>表格第一列填欄位，用逗號或 Tab 隔開</p>
    <p>日期、時間、地點、時長、分類、地址</p>
    <p>費用、交通、備註、經度、緯度</p>
    <p>費用沿用本趟帳本幣別</p></details>`,async(v,f)=>{
      if(!p&&A.needCities(T.split(v.dest))&&!await A.resolveForm(f))return;
      const root=p||T.plan({start:v.start,end:v.end,dest:v.dest,name:v.n,mode:'manual'});
      confirm(root,parse(v.plan,root,v.d||root.start),!p)
    },{button:'核對匯入結果',after:f=>{if(!p){const el=f.elements.plan;el.onchange=()=>suggest(f);el.addEventListener('input',()=>{if(el.value.length>45)suggest(f)},{once:true})}}})
 }
 ACTS.trImportRoot=()=>launch(null);
 ACTS.trImport=()=>launch(work());
 Object.assign(J,{wire,parse,importPreview:confirm,guess})
})();
