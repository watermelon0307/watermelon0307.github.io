'use strict';
// 同一日期的兩項紀錄可並排查看。缺漏留空，沒有量測的日期不當作 0。
const ReportLens={
 left:'sleep',right:'water',day:'',
 metrics(rows){
  const m=new Map();
  const store=(id,name,unit,agg,kind)=>{
    if(!m.has(id))m.set(id,{id,name,unit,agg,kind,points:[]});
    return m.get(id)
  };
  const bases=[
    ['sleep','夜間睡眠','分鐘','sum','sleep'],['water','飲品容量','mL','sum','water'],
    ['steps','步數','步','sum','步數'],['move','活動時間','分鐘','sum','運動'],
    ['med','已服用紀錄','筆','count','med'],['nap','午睡','分鐘','sum','sleep']
  ];
  for(const a of bases)if(!Health.filter||a[4]===Health.filter)store(...a);
  for(const r of rows){
   const push=(metric,x)=>{
    if(metric&&Number.isFinite(x))metric.points.push({d:r.d,x})
   };
   if(r.kind==='water')push(m.get('water'),Number(r.value));
   if(r.kind==='sleep'&&['夜間睡眠','午睡'].includes(r.tag)&&r.minutes)push(m.get(r.tag==='午睡'?'nap':'sleep'),Number(r.minutes));
   if(r.kind==='步數')push(m.get('steps'),parseInt(r.value,10));
   if(r.kind==='運動')push(m.get('move'),parseFloat(r.value));
   if(r.kind==='med'&&r.tag==='已服用')push(m.get('med'),1);
   // Units and tag names must match. Free-form text is kept in the journal.
   if(r.kind==='vital'){
    const read=window.BluuBodyLog?.parse(r);
    if(read){
     const {unit,n,numbers}=read;
     const add=(tag,value)=>push(store(JSON.stringify([tag,unit]),tag,unit,'avg','vital'),value);
     if(numbers.length===2){add('收縮壓',numbers[0]);add('舒張壓',numbers[1])}
     else add(r.metric?n+' · '+r.tag:n,numbers[0])
    }
   }
   if(!['water','步數','運動'].includes(r.kind)){
    const name=(JOURNALS[r.kind]?.[0]||r.kind)+'紀錄';
    push(store('count/'+r.kind,name,'筆','count',r.kind),1)
   }
  }
  return [...m.values()].filter(x=>x.points.length).sort((a,b)=>(a.agg==='count')-(b.agg==='count'))
 },
 calc(rows){
  const [from,to]=Health.range,ms=86400000,start=Date.parse(from+'T00:00:00Z');
  const length=1+(Date.parse(to+'T00:00:00Z')-start)/ms;
  if(!Number.isInteger(length)||length<2||!rows.length)return;
  const span=length<=14?1:length<=42?3:length<=98?7:length<=168?14:Math.ceil(length/12);
  const n=Math.ceil(length/span),series=this.metrics(rows);
  if(!series.length)return;
  const dates=Array.from({length:n},(_,i)=>[addDay(from,i*span),addDay(from,Math.min((i+1)*span,length)-1)]);
  const fill=m=>{
    const buckets=dates.map(()=>({sum:0,n:0}));
    for(const p of m.points){
      const j=Math.floor((Date.parse(p.d+'T00:00:00Z')-start)/ms/span),v=buckets[j];
      if(v){v.sum+=p.x;v.n++}
    }
    const values=buckets.map(v=>!v.n?null:m.agg==='avg'?v.sum/v.n:v.sum);
    return {...m,values,min:Math.min(0,...values),max:Math.max(0,...values)}
  };
  const a=series.find(m=>m.id===this.left)||series[0];
  const b=series.find(m=>m.id===this.right&&m!==a)||series.find(m=>m!==a);
  const visible=[a,b].filter(Boolean).map(fill);
  let selected=dates.findIndex(([a,b])=>this.day>=a&&this.day<=b);
  if(selected<0)selected=dates.findLastIndex((_,i)=>visible.some(m=>m.values[i]!=null));
  return {dates,series,visible,index:Math.max(0,selected),span}
 },
 label(m){return m.name+'（'+(m.agg==='avg'?'平均':'合計')+' · '+m.unit+'）'},
 value(m,i){
   const n=m.values[i];if(n===null)return '無紀錄';
   return (m.unit==='分鐘'&&n>=60&&Number.isInteger(n))?duration2(n):n.toLocaleString('zh-TW',{maximumFractionDigits:2})+' '+m.unit
 },
 plot(rows){
  const data=this.calc(rows);if(!data)return '';
  const {dates,series,visible,index,span}=data,[a,b]=dates[index];
  return h`<section class="reportLens" aria-label="同一時段的紀錄">
  <header class="rowHead"><h3>${visible.length===2?'同期對照':'紀錄趨勢'}</h3><span class="note">每格 ${span} 天</span></header>
  <p class="note">${visible.length===2?'兩列各自使用不同刻度，':''}空白表示沒有紀錄。點選日期看數值。</p>
  <div class="lensPlot">${visible.map((m,k)=>h`<div class="lensRow">
   <div class="lensKey">
    <select aria-label="${k?'第二項':'第一項'}紀錄" data-c="lensKind:${k}" class="in noPrint">${series.map((s,j)=>h`<option value="${j}" ${s.id===m.id?new Raw('selected'):''}>${this.label(s)}</option>`)}</select>
    <b class="printOnly">${this.label(m)}</b>
    <strong>${this.value(m,index)}</strong>
   </div>
   <div class="lensSeries">${m.values.map((v,i)=>{
     const range=m.max-m.min||1,zero=-m.min/range*100;
     const val=v===null?null:v/range*100;
     return h`<button data-a="lensAt:${dates[i][0]}" aria-label="${mdOf(dates[i][0])} ${m.name} ${this.value(m,i)}" aria-pressed="${String(i===index)}" style="--base:${zero}%">
     ${v===null?'':h`<i style="height:${Math.abs(val)}%;bottom:${zero+Math.min(0,val)}%"></i>`}</button>`
   })}</div></div>`)}
  </div>
  <div class="lensAxis"><span>${mdOf(dates[0][0])}</span><b aria-live="polite">${a===b?a:mdOf(a)+' 至 '+mdOf(b)}</b><span>${mdOf(dates.at(-1)[1])}</span></div>
  <button data-a="lensOpen:${a}:${b}" class="more noPrint">查看這段時間的紀錄${ic('right')}</button>
  </section>`
 },
 update(focus){
   const el=$('#lens');if(!el)return;
   el.innerHTML=val(this.plot(Health.filtered()));
   if(focus)el.querySelector(focus)?.focus({preventScroll:true})
 }
};
ACTS.lensKind=(value,which)=>{
 const data=ReportLens.calc(Health.filtered()),m=data?.series[Number(value)];if(!m)return;
 const x=data.visible[Number(which)],other=data.visible[1-Number(which)];
 const side=which==='0'?'left':'right',alt=which==='0'?'right':'left';
 ReportLens[side]=m.id;ReportLens[alt]=other?.id===m.id?x.id:other?.id||'';
 ReportLens.update('[data-c="lensKind:'+which+'"]')
};
ACTS.lensAt=(day,el)=>{
 ReportLens.day=day;
 const row=el.closest('.lensRow')?.previousElementSibling?2:1;
 ReportLens.update('.lensRow:nth-child('+row+') [aria-pressed=true]')
};
ACTS.lensOpen=(from,to)=>Sheet.open({
 title:from===to?from:mdOf(from)+' 至 '+mdOf(to),
 body:()=>h`${Vault.banner()}${Health.list(Health.filtered().filter(r=>r.d>=from&&r.d<=to))}`
});
