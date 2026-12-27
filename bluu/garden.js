'use strict';
window.BluuGarden=(()=>{
 const C=BluuCare,T=BluuTravel,H=BluuHome,K=BluuKit,U=BluuHomeUI,M=BluuPetals;
 const {text,fmt,values}=H,{input,group,area,quiet,select,form,check,row,tag}=K;
 const categories=['日記','壓力感受','觸發事件','感謝','諮商筆記','學習','自由書寫','我的支持資源'];
 const prompts=[
   '今天有哪一小段時間讓你印象深刻？','此刻最想用哪幾個詞形容自己的感受？','有哪件事可以留到明天再處理？',
   '周圍有什麼聲音、顏色或氣味？','想記住今天的哪一件小事？','有什麼話想留給之後的自己？',
   '如果想被聽見，會想和誰說些什麼？','今天有什麼需要被照顧的地方？','最近遇到的事情，還有其他理解方式嗎？',
   '今天遇到困難時，什麼給了你一點支持？','想把哪個片刻畫成一張小卡片？','接下來想怎麼安排一小段空檔？'
 ];
 const stress=['很低','較低','一般','較高','很高'];
 const keys=['mood','journal'],active=k=>keys.includes(k)&&!Vault.locked(k);
 const init=()=>({v:'main',d:today(),month:today(),n:24,offset:0,days:'7',q:'',tag:'',saved:false,from:'',to:'',week:0});
 const states={mood:init(),journal:init()};
 const leave=()=>{for(const k of keys)states[k]=init()};
 const clean=v=>String(v||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 const read=k=>active(k)?Health.records(k).filter(x=>T.date(x.d)).sort((a,b)=>(b.d+b.t).localeCompare(a.d+a.t)||(b.entered||0)-(a.entered||0)):[];
 const extra=x=>text(x.stress?'壓力 '+x.stress:'',x.cause,x.thanks,x.labels,x.prompt,x.kind==='mood'?text(M.shape(x),M.tone(x)):'');
 const visible=k=>{
    const s=states[k];
    return read(k).filter(x=>(!s.tag||s.tag===x.tag)&&(!s.saved||x.kept)&&(!s.from||x.d>=s.from)&&(!s.to||x.d<=s.to)
       &&(!s.q||clean(text(x.tag,x.value,x.note,extra(x))).includes(clean(s.q))))
 };
 const interval=w=>{const end=T.shift(today(),-7*w);return [T.shift(end,-6),end]};
 const recent=(a,w)=>{const [a1,b]=interval(w);return a.filter(x=>x.d>=a1&&x.d<=b)};
 const garden=()=>{
    const s=states.mood,a=read('mood'),all=s.days==='all'?a:recent(a,0);
    const pages=Math.max(1,Math.ceil(all.length/7));
    s.offset=Math.min(pages-1,Math.max(0,s.offset));
    return {a:all,items:all.slice(s.offset*7,s.offset*7+7),pages}
 };
 const options=(k,x)=>K.uniq([...(k==='mood'?M.pick:categories),x.tag].filter(Boolean));
 const moodCard=(x)=>{
    const custom=!!x.tag&&!M.pick.includes(x.tag);
    return h`<div class="egMoods">${C.choices('tag','現在的感受',M.pick.concat('自訂'),custom?'自訂':x.tag||'',false)}
       <div class="egCustom"${K.attr('hidden',!custom)}>${input('named','自訂心情',custom?x.tag:'','text',{maxlength:30,ph:'用自己的話命名'})}</div>
       ${group(select('bloom','花型',[['','隨心情切換'],...M.templates],x.bloom),
          select('tint','花色',[['','隨心情切換'],...Object.keys(M.tones)],x.tint))}
       <div class="egSwatch" role="status" aria-live="polite"></div>
    </div>`
 };
 const suggestion=x=>h`<div class="egPrompts">
   ${select('prompt','書寫提示（選填）',[['','自由書寫'],...K.uniq([...prompts,x.prompt].filter(Boolean))],x.prompt,'egPrompt')}
   <button type="button" data-a="egNext">${ic('spark')}換一題</button>
   <p class="egQuestion"></p>
 </div>`;
 const fields=(k,x)=>{
    const mood=k==='mood';
    return h`${mood?moodCard(x):select('tag','筆記類型',options(k,x),x.tag||'日記','egCategory')}
      ${mood?'':h`<div class="egSupport" hidden>${quiet('可保存信任的人或專業機構名稱。電話或聯絡方式建議寫在私人備註，避免出現在日誌標題。','lock')}</div>`}
      ${suggestion(x)}
      ${area('value',mood?'現在想寫的話（選填）':'內容',x.value,'可以只寫一句，也可以附上照片或錄音。',8000,4)}
      ${C.dt(x)}
      <details class="egMore"${K.attr('open',!!(x.stress||x.cause||x.thanks||x.labels||x.note))}>
      <summary>情境、壓力與私人備註</summary>
      ${select('stress','主觀壓力',[['','不指定'],...K.uniq([...stress,x.stress].filter(Boolean))],x.stress)}
      ${input('cause','當時的情境或觸發事件',x.cause,'text',{maxlength:600})}
      ${input('thanks','想記下的一件小事',x.thanks,'text',{maxlength:600})}
      ${input('labels','自訂標籤',x.labels,'text',{maxlength:200,ph:'例如 學校、朋友、家人'})}
      ${C.free(x,'私人備註',3000,3)}
      </details>
      ${check('kept','加到這本日誌的收藏',x.kept)}
    `
 };
 const promptLabel=f=>{
    const s=f.elements.prompt.value;
    $('.egQuestion',f).textContent=s;
    $('.egQuestion',f).hidden=!s;
    const box=$('.egSupport',f);
    if(box)box.hidden=f.elements.tag.value!=='我的支持資源'
 };
 const color=f=>{
    const v=Object.fromEntries(new FormData(f));
    const sw=$('.egSwatch',f),box=$('.egCustom',f);
    if(!sw||!box)return;
    box.hidden=v.tag!=='自訂';
    if(!v.tag){sw.textContent='選擇一種感受，或用自己的話命名。';return}
    if(v.tag==='自訂')v.tag=v.named;
    sw.innerHTML=val(h`<i style="background:${M.key(v)}"></i>${text(M.shape(v),M.tone(v))}`)
 };
 const recolor=f=>{promptLabel(f);color(f)};
 ACTS.egNext=()=>{
    const f=$('#modal form.bkForm');if(!f?.elements.prompt)return;
    const y=f.elements.prompt;
    y.value=prompts[(prompts.indexOf(y.value)+1)%prompts.length];promptLabel(f)
 };
 ACTS.egPrompt=(v,el)=>promptLabel(el.form);
 ACTS.egCategory=ACTS.egPrompt;

 const validate=(k,v,f,x,o)=>{
    const date=C.checkWhen(v),mood=k==='mood';
    const n=mood&&v.tag==='自訂'?values(v.named,30):v.tag;
    if(!n||!n.trim()||mood&&n==='自訂')throw Error('請選擇心情或填寫自己的名稱。');
    const out={...date,tag:n,cause:values(v.cause,600),stress:v.stress||'',value:values(v.value,8000),
      note:values(v.note,3000),thanks:values(v.thanks,600),labels:values(v.labels,200),
      kept:!!v.kept,prompt:v.prompt||'',entered:x.entered||Date.now()};
    if(!mood&&!out.value&&!out.thanks&&!out.note&&!out.cause&&!out.stress&&!o.localFiles?.queue?.length)throw Error('請先寫下一些內容，或加上附件。');
    if(mood){out.tint=v.tint||'';out.bloom=v.bloom||''}
    return out
 };
 function edit(k,id='',preset={}){
    return C.pageForm(k,id,preset?.nodeType?{}:preset,{
       n:k==='mood'?'心情':'私人筆記',
       body:x=>fields(k,x),read:(v,f,x,o)=>validate(k,v,f,x,o),
       after:f=>{f.onchange=()=>recolor(f);recolor(f)},
       afterSave:x=>{
          const previous=states[k];states[k]=init();
          if(x.d!==today()||previous.v==='month')day(k,x.d,false)
       }
    })
 }
 for(const k of keys)C.register(k,{handles:()=>true,edit:(id,preset)=>edit(k,id,preset)});
 const day=(k,d,update=true)=>{
    if(!active(k)||!T.date(d))return;
    Object.assign(states[k],{d,month:d,v:'month',n:24});
    if(update)UI.render()
 };
 const set=(k,patch)=>{if(!active(k))return;Object.assign(states[k],patch);UI.render()};
 ACTS.egDay=(k,d)=>day(k,d);
 ACTS.egMonth=(k,j)=>day(k,C.shiftMonth(states[k].month,j));
 ACTS.egTab=(k,v)=>set(k,{v,n:24});
 ACTS.egRange=v=>set('mood',{days:v,offset:0});
 ACTS.egPot=i=>set('mood',{offset:+i});
 ACTS.egMore=k=>set(k,{n:states[k].n+24});
 ACTS.egWeek=(k,n)=>set(k,{week:Math.min(5000,Math.max(0,states[k].week+(+n||0)))});
 ACTS.egClear=k=>set(k,{tag:'',q:'',from:'',to:'',saved:false,n:24});
 ACTS.egKeep=k=>set(k,{v:'history',saved:true,q:'',tag:'',from:'',to:'',n:24});
 ACTS.egDate=k=>{if(active(k)&&states[k].d<=today())edit(k,'',{d:states[k].d})};
 ACTS.egJournal=n=>C.guard('journal',()=>edit('journal','',{tag:categories[+n]||'日記'}));
 ACTS.egPromptNew=()=>C.guard('journal',()=>edit('journal','',{tag:'日記',prompt:prompts[new Date().getDate()%prompts.length]}));
 ACTS.egFilter=k=>{
    if(!active(k))return;
    const s=states[k],names=K.uniq(read(k).map(x=>x.tag).concat(s.tag).filter(Boolean));
    form('搜尋'+JOURNALS[k][0],()=>h`
       ${input('q','搜尋內容與標籤',s.q,'search',{ph:'包含私人備註'})}
       ${select('tag',k==='mood'?'心情名稱':'筆記類型',[['','全部'],...names],s.tag)}
       ${group(input('from','從',s.from,'date'),input('to','至',s.to,'date'))}
       ${check('saved','只看收藏',s.saved)}
       ${quiet('離開畫面或上鎖時，會清除這次搜尋。','lock')}`,(v,f,o)=>{
       if(s!==states[k]||!C.active(o,k))return;
       if(v.from&&!T.date(v.from)||v.to&&!T.date(v.to)||v.from&&v.to&&v.from>v.to)throw Error('請確認搜尋日期範圍。');
       Sheet.close();set(k,{n:24,v:'history',q:values(v.q),tag:v.tag,from:v.from,to:v.to,saved:!!v.saved})
    },{protected:true,button:'搜尋',icon:'search'})
 };
 ACTS.egOut=k=>{
    if(!active(k))return;
    const a=states[k].v==='history'?visible(k):recent(read(k),states[k].week);
    BluuDossier.subset(k,a)
 };
 ACTS.egRead=(k,id)=>{
    if(!active(k))return;const x=C.find(k,id);if(!x)return;
    const f=CareFiles.init(k,x),m=k==='mood';
    Sheet.open({title:m?'這一朵心情':'翻開筆記',protected:true,localFiles:f,body:()=>h`
       <section class="egEntry">
       <div class="hfItemHead">${img(m?'hf_bloom':'hf_postnote')}<div><small>${text(x.d,x.t)}</small><h2>${x.tag}</h2></div>
       ${x.kept?ic('heart'):''}</div>
       ${m?row(tag(M.shape(x),'petal'),tag(M.tone(x))):''}
       ${x.prompt?h`<p class="egQuestion">${x.prompt}</p>`:''}
       ${x.value?h`<p class="egProse">${x.value}</p>`:''}
       <dl class="hfEntry">${[['cause','當時的情境'],['stress','主觀壓力'],['thanks','記下的小事'],['labels','自訂標籤'],['note','私人備註']].map(([a,n])=>x[a]?U.line(n,x[a]):'')}</dl>
       ${f.queue.map(({file},i)=>jump('showAttachment:'+i,file.type?.startsWith('audio/')?'voice':'paper',file.name,Math.ceil(file.size/1024)+' KB'))}
       ${jump('obSame:'+k+':'+x.d,'cal','查看同期紀錄','自行選擇這次一起查看的日誌')}
       </section>`,
       foot:()=>btn('log2:'+k+':'+id,'編輯紀錄','wide','edit'),onClose:()=>CareFiles.close(f)})
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else if(UI.tab==='health'&&keys.includes(UI.sub)&&!Sheet.st.length)UI.soft()});
 window.addEventListener('pagehide',leave);
 return {states,keys,active,visible,read,garden,interval,recent,options,extra,leave,init,categories,prompts}
})();
