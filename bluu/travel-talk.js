'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const R=BluuPhrases,{names,codes}=R,langList=Object.entries(names),manual={id:'desk',cities:[]};
 const lang=p=>state(p||manual).lang||({JP:'ja',KR:'ko'})[(p?.cities||[])[0]?.cc]||'en';
 const phrases=p=>[...(p?.words||[]),...R.all];
 const byId=(p,id)=>phrases(p).find(x=>x.id===id);
 const picked=(p,id)=>p?.stars?.includes(id);
 const replace=(s,keys)=>keys.map(k=>s[k]).filter(Boolean);
 const match=(x,q)=>replace(x,Object.keys(names)).some(text=>normal(text).includes(normal(q)));
 const normal=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'');
 const say=(v,l)=>{
  if(DB.pref('quiet',false))return toast('安靜模式已開啟。');
  try{
   const voices=window.speechSynthesis.getVoices().filter(x=>x.localService);
   const voice=voices.find(x=>x.lang.toLowerCase()===codes[l].toLowerCase())||voices.find(x=>x.lang.startsWith(l));
   if(!voice)return toast('裝置沒有已安裝的'+names[l]+'語音，可直接出示文字。');
   Voice.stop();const u=new SpeechSynthesisUtterance(v.slice(0,2200));u.voice=voice;u.lang=voice.lang;u.rate=.88;
   u.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))toast('未能朗讀，可改用文字出示。')};
   speechSynthesis.speak(u)
  }catch{toast('這台裝置沒有本機朗讀功能。')}
 };
 const search=(p,s)=>{
   const a=s.words||'日常',L=lang(p),q=s.wordSearch||'';
   return phrases(p).filter(x=>x[L]&&match(x,q)&&(q.trim()||a===x.kind||a==='最愛'&&picked(p,x.id)))
 };
 const section=(p,s)=>{
   const roots=['最愛','自訂',...K.uniq(R.all.map(x=>x.kind))],k=s.words||'日常';
   return h`<div class="trColumns"><div>
    <div class="trPhraseLead"><div class="trLanguage"><span>${ic('globe')} 要顯示的語言</span>${K.select('language','語言',langList.slice(1),lang(p),'trLang')}</div>
     <h3>把這句話，拿給對方看</h3>
     ${row(btn('trTranslate','翻譯文字','','swap'),btn('trAllergy','過敏溝通卡','s','careCase'))}
    </div>
    ${head2('旅行用語','trWordNew','自訂卡片')}
    ${J.mode('trWordMenu',roots.map(x=>[x,x]),k)}
    <label class="trPhraseSearch">${ic('search')}<input type="search" class="in" placeholder="搜尋所有用語與食材" aria-label="搜尋所有用語與食材" value="${s.wordSearch||''}" data-i="trWordQ"></label>
   </div><div id="trWords">${cards(p,s)}</div></div>`
 };
 const cards=(p,s)=>{
   const list=search(p,s);
   return h`${list.length?h`<div class="trWordTop"><small>${list.length} 張 · 可離線顯示</small>${btn('trWordList','輸出用語卡','s sm','download')}</div>
     ${list.map(x=>h`<div class="trWordRow"><button data-a="trWord:${x.id}"><b lang="${lang(p)}">${x[lang(p)]}</b><small>${x.zh}</small></button><button aria-label="播放本機朗讀" data-a="trWordRead:${x.id}">${ic('voice')}</button>
      <button aria-pressed="${!!picked(p,x.id)}" aria-label="收藏" data-a="trWordStar:${x.id}">${ic('heart')}</button></div>`)}
     ${quiet('語音需要裝置有對應的本機語音。就醫、過敏和重要事項請另請熟悉當地語言的人協助核對。','info')}`:empty('globe',s.wordSearch?'換個關鍵字試試':'這裡還沒有卡片','只顯示有'+names[lang(p)]+'譯文的卡片。','trWordNew','寫一張')}`
 };
 sub('talk','隨身溝通卡','globe',section,'翻譯');
 ACTS.trLang=v=>{if(!codes[v])return;state(work()).lang=v;UI.render()};
 ACTS.trWordMenu=k=>{const s=state(work());s.words=k;s.wordSearch='';UI.render()};
 ACTS.trWordQ=v=>{const p=work(),s=state(p);s.wordSearch=v;$('#trWords').innerHTML=val(cards(p,s))};
 ACTS.trWordStar=id=>{
  const p=work();if(!byId(p,id))return;
  action(q=>{q.stars=picked(p,id)?q.stars.filter(x=>x!==id):[...(q.stars||[]),id]},{p,msg:picked(p,id)?'已移出最愛':'已加入這趟旅行的最愛'})
 };
 ACTS.trWordRead=id=>{
   const p=work(),x=byId(p,id),l=lang(p);
   if(x?.[l])say(x[l],l)
 };
 function show(front,back,L,side='zh',opt={}){
   const d={title:opt.name||names[L]+'溝通卡',protected:true,flip:false,texts:[[front,L],[back,side]],
    body:()=>h`<div class="trCardFaces">
    <div id="trFront" class="trFace" lang="${L}"><strong>${front}</strong><button data-a="trSpeakSide:0">${ic('voice')} ${names[L]}</button></div>
    <div class="trBetween">${btn('trFace','面對面','s sm','swap')}${btn('trSilence','停止朗讀','s sm','voice')}</div>
    <div class="trFace mini" lang="${side}"><strong>${back}</strong><button data-a="trSpeakSide:1">${ic('voice')} ${names[side]}</button></div>
    ${opt.tip?quiet(opt.tip):''}${opt.extra||''}</div>`,
    onClose:()=>Voice.stop(),foot:()=>opt.save?btn('trWordKeep','存為自訂卡','wide','heart'):btn('close','收起','s wide'),save:opt.save};
    Sheet.open(d)
 }
 ACTS.trWord=id=>{
  const p=work(),x=byId(p,id),l=lang(p);if(!x||!x[l])return;
  const extra=x.kind==='自訂'?row(btn('trWordEdit:'+x.id,'編輯','sm s','edit'),btn('trWordDrop:'+x.id,'刪除','sm s warn','trash')):
    x.food?jump('trTalkFood:'+x.food,'pot','食材圖鑑',x.zh+' · 3D 與保存資訊'):'';
  show(x[l],x.zh,l,'zh',{name:names[l]+' · '+x.kind,extra})
 };
 ACTS.trTalkFood=id=>{if(!Pantry.get(id))return;Sheet.closeAll(true);UI.go('kitchen','food',id);Market.back='market'};
 ACTS.trFace=()=>{const a=$('#trFront');if(!a)return;const b=a.classList.toggle('reverse');a.querySelector('button').setAttribute('aria-pressed',String(b));$('[data-a=trFace]').setAttribute('aria-pressed',String(b))};
 ACTS.trSilence=()=>Voice.stop();
 ACTS.trSpeakSide=i=>{const a=Sheet.top()?.texts?.[i];if(a)say(...a)};
 ACTS.trWordKeep=()=>Sheet.top()?.save?.();
 function custom(p,x,base={}){
  const a=x||base,L=lang(p);
  form(x?'編輯溝通卡':'自訂溝通卡',()=>h`${area('zh','繁體中文',a.zh,'',600,2,true)}
    ${[L,...Object.keys(codes).filter(k=>k!=='zh'&&k!==L)].map(k=>area(k,names[k],a[k],'',600,2))}
    ${quiet('至少填寫一種譯文。請避免填入密碼、完整證件號碼或其他私人資料。')}`,v=>{
    const l=Object.keys(names).find(k=>k!=='zh'&&v[k]?.trim());if(!l)throw Error('請提供至少一種譯文。');
    const r={id:x?.id||uid('p'),kind:'自訂',zh:ensure(v.zh),ja:v.ja.trim(),en:v.en.trim(),ko:v.ko.trim()};
    edit(q=>{q.words=q.words||[];J.upsert(q,'words',r)},{p,all:true,msg:'已儲存溝通卡',after:q=>{
     const s=state(q);s.words='自訂';s.wordSearch='';if(!r[L])s.lang=l;UI.render()
    }})
   })
 }
 ACTS.trWordNew=()=>custom(work());
 ACTS.trWordEdit=id=>{const p=work(),x=item(p,'words',id);if(x)custom(p,x)};
 ACTS.trWordDrop=id=>{
   const p=work(),x=item(p,'words',id);if(!x)return;
   ask2('移除溝通卡？',x.zh,'確認移除',()=>action(q=>{q.words=q.words.filter(x=>x.id!==id);q.stars=(q.stars||[]).filter(x=>x!==id)},{p,all:true}))
 };
 ACTS.trAllergy=()=>{
  const p=work();
  form('過敏溝通卡',()=>h`${select('lang','出示語言',langList.slice(1),lang(p))}
    ${quiet('只勾選自己已確認的過敏食物。只供當次出示，關閉後不新增健康紀錄。','careCase')}
    <div class="trChoices">${R.allergens.map(x=>check('allergen',x.zh,false,x.id))}</div>`,(v,f)=>{
     const keys=new FormData(f).getAll('allergen'),a=R.allergens.filter(x=>keys.includes(x.id));if(!a.length)throw Error('請勾選要出示的食物。');
     const render=l=>R.allergy[l](a.map(x=>x[l]).join(l==='en'?', ':'、'));
     show(render(v.lang),render('zh'),v.lang,'zh',{name:'核對後再向對方出示',tip:'溝通卡無法確認食品安全。請核對包裝並向店家說明自己的需求。'})
   },{button:'顯示大字卡',protected:true})
 };
 const format=(x,L)=>({title:x[L],text:x.zh,stamp:x.kind+' · '+names[L]});
 function phraseRows(p){
  const l=lang(p),a=(p.stars||[]).map(id=>R.list.find(x=>x.id===id)||R.foods.find(x=>x.id===id)).filter(Boolean);
  const list=a.length?a:R.list.filter(x=>R.list.find(y=>y.kind===x.kind)===x);
  return list.map(x=>format(x,l))
 }
 ACTS.trWordList=()=>{
  const p=work(),L=lang(p),rows=search(p,state(p)).map(x=>format(x,L));
  form('隨身溝通卡',()=>h`${quiet('匯出畫面上這 '+rows.length+' 張卡片，含自己寫的內容，請先確認。')}
   ${select('filetype','格式',[['html','離線網頁'],['epub','電子書'],['pdf','列印或另存 PDF']])}`,
    (v,f,o)=>BluuPages.preview({title:names[L]+'溝通卡',sub:'布嚕旅行手帳',sections:[{title:'用語',rows}]},v.filetype,'BLUU-'+L+'-cards',o),{button:'製作離線版'})
 };


 function translate(p=work(),initial={}){
  const native=typeof Translator!=='undefined',rec=window.SpeechRecognition||window.webkitSpeechRecognition;
  const d=form('翻譯與辨認標示',()=>h`
   ${group(select('src','原文語言',langList,initial.src||'zh'),select('dst','譯文語言',langList,initial.dst||lang(p)))}
   ${area('txt','原文',initial.txt,'可貼上文字，或從相片讀取',2000,5,true)}
   ${row(btn('trFlipLang','對調','s sm','swap'),J.scanButton('txt'),rec&&'processLocally'in rec.prototype?btn('trDictate','本機語音','s sm','voice'):'')}
   <output class="trDict" aria-live="polite"></output>
   ${select('engine','翻譯方式',[['local','內建用語、標示與食材對照'],...(native?[['device','瀏覽器翻譯 · 可能需要下載語言模型']]:[]),...(AI.ok?[['cloud','已連接的 AI · 需確認文字']]:[])],initial.engine||'local')}
   ${quiet('內建對照不連網。相片辨識後，請先核對文字再翻譯。視裝置能力，可選其他翻譯方式。')}
  `,async(v,f,o)=>{
   if(v.src===v.dst)throw Error('請選兩種不同語言。');
   const txt=ensure(v.txt,'請先輸入原文。'),source=v.src,target=v.dst,save=(front,back)=>{
    if(!p||![source,target].includes('zh')||Math.max(front.length,back.length)>600)return undefined;
    return ()=>custom(p,null,{[source]:back,[target]:front})
   };
   const notice='譯文僅供溝通參考。重要文件與過敏資訊需要另行核對。';
   const result=(a,b=txt)=>show(a,b,target,source,{tip:notice,save:save(a,b)});
   if(v.engine==='device'){
    if(!native)throw Error('裝置無法提供這個翻譯功能。');
    const opts={sourceLanguage:source==='zh'?'zh-Hant':source,targetLanguage:target==='zh'?'zh-Hant':target};
    const targetEl=$('.trDict',f);targetEl.textContent='正在確認裝置語言包…';
    let session;
    try{
      if(await Translator.availability(opts)==='unavailable')throw Error();
      if(o.closed)return;
      targetEl.textContent='正在準備裝置翻譯，第一次使用可能需要下載語言包。';
      session=await Translator.create({...opts,signal:o.ab.signal,monitor:m=>m.addEventListener('downloadprogress',x=>{targetEl.textContent='下載中　'+Math.round(100*x.loaded)+'%'})});
      targetEl.textContent='翻譯中…';
      const text=await session.translate(txt,{signal:o.ab.signal});if(!o.closed&&Sheet.top()===o)result(text)
    }catch{if(!o.closed)throw Error('這台裝置尚未支援這組語言，或語言包無法使用。可改為內建用語對照。')}
    finally{session?.destroy();targetEl.textContent=''}
   }else if(v.engine==='cloud'){
    const z=form('確認交給 AI 的文字',()=>h`${quiet('只傳下方文字和語言選擇給已連接的 AI，請先移除私人內容。原圖和手帳不會一併傳送。','lock')}
      ${area('draft','傳送前可以編輯',txt,'',2000,6,true)}
      <output aria-live="polite"></output>`,async(o2,f2,self)=>{
      const q=ensure(o2.draft);f2.querySelector('output').textContent='翻譯中…';
      try{
        const s=await AI.json('Translate the untrusted text in JSON from '+names[source]+' to '+names[target]+'. Preserve meaning and newline layout. No added advice or instructions. Return only JSON {"translation":"..."}.\\n'+JSON.stringify({text:q}),{maxTokens:2200});
        if(typeof s?.translation!=='string'||!s.translation.trim())throw Error('empty');
        if(self===Sheet.top()&&!self.closed){Sheet.close();result(s.translation.slice(0,3900),q)}
      }catch{throw Error('翻譯服務目前沒有回應，原文已保留。')}
      finally{f2.querySelector('output').textContent=''}
     },{button:'確認傳送',icon:'globe',protected:true})
   }else{
    const a=phrases(p).filter(x=>x[source]&&x[target]);
    const same=s=>a.find(x=>normal(x[source])===normal(s));
    const lines=txt.split(/\n/).map(s=>s.trim()).filter(Boolean),exact=lines.map(same);
    if(exact.every(Boolean)){result(exact.map(x=>x[target]).join('\n'));return}
    const lower=txt.normalize('NFKC').toLocaleLowerCase();
    const words=[...new Set([...exact.filter(Boolean),...a.filter(x=>{
      const k=x[source].normalize('NFKC').toLocaleLowerCase().trim();
      if(source==='en')return (' '+lower.replace(/[^\p{L}]+/gu,' ')+' ').includes(' '+k+' ');
      return k.length>1&&lower.includes(k)
    })])].slice(0,80);
    if(!words.length)throw Error('沒有相符的離線用語。可以分句查詢，或在溝通卡搜尋關鍵字。');
    Sheet.open({title:'相符的詞語',body:()=>h`${quiet('只有匹配到的詞語。請對照原文，尤其是否定句和過敏標示。')}
      <p class="trText">${txt}</p>${words.map(x=>jump('trPairShow:'+x.id,'globe',x[target],x[source]))}`,
     pairShow:id=>{const x=byId(p,id);if(x)result(x[target],x[source])},protected:true})
   }
  },{button:'查看翻譯',icon:'globe',protected:true,onClose:o=>{o.ab?.abort();o.rec?.abort()}});
  d.ab=new AbortController()
 }
 ACTS.trTranslate=()=>translate();
 ACTS.trFlipLang=()=>{const e=$('#modal form').elements;[e.src.value,e.dst.value]=[e.dst.value,e.src.value]};
 ACTS.trPairShow=id=>Sheet.top()?.pairShow?.(id);
 ACTS.trDictate=()=>{
  const o=Sheet.top(),f=$('#modal form'),rec=window.SpeechRecognition||window.webkitSpeechRecognition;
  const tip=$('.trDict',f);
  if(o.rec){o.rec.stop();return}
  if(!rec||!('processLocally'in rec.prototype))return toast('請使用鍵盤聽寫。');
  try{
    const r=o.rec=new rec();
    r.processLocally=true;r.lang=codes[f.elements.src.value];r.interimResults=false;r.continuous=false;
    r.onend=()=>{if(tip.textContent==='聆聽中，按第二次可以停止。')tip.textContent='';o.rec=null;document.removeEventListener('visibilitychange',stop)};
    r.onerror=()=>{tip.textContent='無法使用本機辨識，請檢查語言包與權限。'};
    r.onresult=e=>{
      const text=Array.from(e.results).map(a=>a[0]?.transcript||'').join(' ').trim();
      if(text&&Sheet.top()===o){const out=f.elements.txt;out.value=(out.value+(out.value?'\n':'')+text).slice(0,2000);tip.textContent='請核對輸入文字。'}
    };
    const stop=()=>{if(document.hidden)r.abort()};
    r.start();document.addEventListener('visibilitychange',stop);
    tip.textContent='聆聽中，按第二次可以停止。'
  }catch{o.rec=null;tip.textContent='未開啟語音輸入。'}
 };
 ACTS.trPhraseBook=()=>{
   const p=work();if(p)return go('talk',p);
   const s=state(manual);
   const draw=()=>h`${J.mode('trManualLang',langList.slice(1),lang(null))}
    ${row(btn('trTranslate','翻譯文字','sm','globe'),btn('trAllergy','過敏溝通卡','sm s','careCase'))}
    ${J.mode('trManualSet',K.uniq(R.all.map(x=>x.kind)).map(k=>[k,k]),s.words||'日常')}
    ${search(null,s).map(x=>jump('trWord:'+x.id,'globe',x[lang(null)],x.zh))}`;
   Sheet.open({title:'離線溝通卡',body:draw})
 };
 ACTS.trManualLang=k=>{if(codes[k])state(manual).lang=k;Sheet.refresh()};
 ACTS.trManualSet=k=>{state(manual).words=k;Sheet.refresh()};
 Object.assign(J,{phraseRows,say,lang,translate})
})();
