'use strict';
/* Multiple requests share the space of one reply. No automatic task, diary,
   health or network operation. Resolve a request only when it is selected. */
const BluuQuestions=window.BluuQuestions=(()=>{
 const groups=new WeakMap();
 const link=(m,rows)=>groups.set(m,{rows,at:0,cache:[]});
 const lines=s=>s.split(/\r\n?|\n|\u2028|\u2029/).map(x=>x.trim()).filter(Boolean);
 const clean=s=>s.replace(/^(?:[-•·▪﹣*]\s+|\d{1,2}[、.)）]\s+(?=\S)|[①-⑫]\s*)/u,'')||s;
 const open=(box,text)=>{
   if(Sheet.top()||!BluuApps.allowed('ask')||!text.includes('\n')&&!text.includes('\r'))return false;
   const a=lines(text);
   if(a.length<2)return false;
   if(a.length>12)return review(text);
   if(Mic.live){Mic.onText=null;Mic.stop()}
   const s={
     title:'分開整理',protected:true,questions:true,keepDraft:true,from:box,original:box.value,
     rows:a.map(t=>({t,on:true})),visit:UI.visit,
     capture:()=>{
       const form=$('#brLines');if(!form)return;
       s.rows.forEach((x,i)=>{
         x.t=form.elements['q'+i].value;x.on=form.elements['c'+i].checked
       })
     },
     body:()=>h`<form id="brLines" data-s="brSplit">
       <div class="brLinesHead">${img('s_think')}<div><b>一行一件，先看草稿</b>
       <small>未勾選的會留在輸入框</small></div></div>
       ${s.rows.map(({t,on},i)=>h`<div class="brLine">
         <label><input type="checkbox" name="${'c'+i}" aria-label="${'整理第 '+(i+1)+' 件'}" ${on?'checked':''}><small>${pad2(i+1)}</small></label>
         <input class="in" aria-label="${'第 '+(i+1)+' 件'}" name="${'q'+i}" maxlength="400" value="${t}" autocomplete="off">
       </div>`)}
       <div class="brLineHint" role="status"></div>
     </form>`,
     foot:()=>h`<div class="brLineActions"><button class="btn s" data-a="brOne">當成一題</button>
       <button class="btn" type="submit" form="brLines">${ic('vSpark')}<span>分開整理</span></button></div>`,
     after:()=>{
       const form=$('#brLines');
       form.addEventListener('input',()=>check(s));check(s)
     }
   };
   Sheet.open(s);
   return true
 };
 function check(s){
   s.capture();
   const take=[],rest=[];
   for(const {t,on} of s.rows)if(t.trim())(on?take:rest).push(t.trim());
   const use=take.map(clean),paragraph=take.join('\n');
   const many=use.length!==new Set(use).size,tooLong=s.rows.map(x=>x.t.trim()).join('\n').length>400;
   const reason=!take.length?'請勾選有內容的項目':tooLong?'合計最多 400 字':'';
   const one=$('.brLineActions [data-a=brOne]');
   one.disabled=!!reason||take.length<2;
   const btn=$('.brLineActions [type=submit]');
   btn.disabled=!!reason||many;
   $('span',btn).textContent='整理 '+use.length+' 件';
   $('.brLineHint').textContent=reason||(many?'內容重複，請取消一項':'只在本機分行，儲存前會再確認');
   return {use,rest,paragraph}
 }
 function submit(one){
   const s=Sheet.top();if(!s?.questions)return;
   const {use,rest,paragraph}=check(s);
   if($('.brLineActions '+(one?'[data-a=brOne]':'[type=submit]')).disabled)return;
   const box=$('#askin');
   if(!box||s.from!==box||s.visit!==UI.visit||s.original!==box.value||!BluuApps.allowed('ask')){
     Sheet.close();return toast('內容已變動，請重新確認')
   }
   const left=rest.join('\n');
   box.value='';box.blur();Sheet.close();
   Ask.run(one?paragraph:use[0],one?null:use);
   const field=$('#askin');
   if(field&&left&&UI.tab==='ask'){field.value=left;BluuView.fitAsk(field)}
 }
 ACTS.brOne=()=>submit(true);
 ACTS.brSplit=()=>submit(false);

 function rail(m,i){
   const group=groups.get(m);if(!group)return '';
   const {rows,at,cache}=group;
   return h`<nav class="brQuestions" data-part="${i}" aria-label="分開整理">
     <b aria-live="polite">${at+1} / ${rows.length}</b>
     <span>${rows.map((q,n)=>h`<button data-a="${'brPart:'+i+':'+n}" aria-pressed="${String(at===n)}"
       aria-label="${'第 '+(n+1)+' 件，'+q}">${(at===n?Ask.log[i+1]:cache[n])?.used?ic('check'):''}<span>${q}</span></button>`)}</span>
   </nav>`
 }
 ACTS.brPart=(id,n)=>{
   const i=+id,m=Ask.log[i],g=groups.get(m),k=+n,row=$('.msg.me[data-line="'+i+'"]');
   const next=row?.nextElementSibling;
   if(!g||g.at===k||!g.rows[k]||+next?.dataset.reply!==i+1||!BluuApps.allowed('ask')||Sheet.top()||UI.tab!=='ask')return;
   const q=g.rows[k],x=g.cache[k],before=row.getBoundingClientRect().top;
   let answer=x;
   if(!answer){
     const [t,acts,,extra]=Ask.resolve(q);
     answer={b:1,t,acts:acts||[],extra,private:true}
   }
   // Store the actual reply object so returning to a reviewed draft retains
   // its used flag. Only the active question is input to its own actions.
   g.cache[g.at]=Ask.log[i+1];g.at=k;m.t=q;Ask.log[i+1]=answer;
   const fragment=document.createElement('template');
   fragment.innerHTML=val(askMessages(i,i+2));
   const a=$('.brQuestions [aria-pressed=true]',fragment.content);
   next.remove();row.replaceWith(fragment.content);
   a?.focus({preventScroll:true});
   if(a){
     const bar=a.parentElement;bar.scrollLeft=a.offsetLeft-(bar.clientWidth-a.offsetWidth)*.5;
     const pos=a.closest('.msg').getBoundingClientRect().top;
     scrollBy(0,pos-Math.max(12,before))
   }
 };
 document.addEventListener('keydown',e=>{
   const b=e.target.closest?.('.brQuestions button');
   if(!b||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||Sheet.top())return;
   const keys=['ArrowLeft','ArrowRight','Home','End'];
   if(!keys.includes(e.key))return;
   const siblings=Array.from(b.parentElement.children),last=siblings.length-1;
   const at=siblings.indexOf(b)+(e.key==='ArrowLeft'?-1:1);
   e.preventDefault();
   const target=siblings[e.key==='Home'?0:e.key==='End'?last:Math.max(0,Math.min(last,at))];
   if(target===b)return;
   if(target.getAttribute('aria-pressed')==='true')target.focus();else target.click()
 });
 // Keep pasted announcements and itineraries intact. Offer the existing
 // on-device editors before the browser can flatten or truncate the input.
 function review(text){
   if(text.length>6000){toast('超過 6,000 字，請分段貼上');return true}
   const s={title:'整理長文',protected:true,paste:true,value:text,keepDraft:true,
     capture:()=>{s.value=$('#brLongText')?.value??s.value},
     body:()=>h`<div class="brLongHead">${img('dy_pad')}<div><b id="brLongTotal"></b><small>先看全文，再選擇用途</small></div></div>
       <textarea id="brLongText" class="in" rows="8" maxlength="6000" aria-label="貼上的全文" autocomplete="off">${s.value}</textarea>
       <div class="brLongTools">
       ${BluuApps.allowed('plain')?btn('brLong:plain','白話筆記','s','book'):''}
       ${BluuDay.enabled('lists')||BluuDay.enabled('agenda')?btn('brLong:tasks','任務規劃','s','check'):''}</div>
       <div id="brLongHint" class="brLineHint"></div>`,
     foot:()=>btn('brLong:ask','帶回輸入框','','edit'),
     after:()=>{
       const box=$('#brLongText'),ask=$('[data-a="brLong:ask"]'),tasks=$('[data-a="brLong:tasks"]'),plain=$('[data-a="brLong:plain"]');
       const check=()=>{
         const n=box.value.length,k=lines(box.value).length;
         $('#brLongTotal').textContent=k+' 行 · '+n+' 字';
         ask.disabled=!k||n>400||k>12;
         if(tasks)tasks.disabled=!k||n>1800||k>12;
         if(plain)plain.disabled=!k;
         $('#brLongHint').textContent=n>400||k>12?'對話最多 12 行、400 字':'尚未儲存或送出'
       };
       box.addEventListener('input',check);check()
     }
   };
   Sheet.open(s);return true
 }
 ACTS.brLong=kind=>{
   const s=Sheet.top();if(!s?.paste||!BluuApps.allowed('ask'))return;
   const text=$('#brLongText')?.value||'';
   if(!text.trim()||text.length>6000)return;
   if(kind==='plain'&&BluuApps.allowed('plain'))return BluuLife.plain('',{book:{text}});
   if(lines(text).length>12)return;
   if(kind==='tasks'&&text.length<=1800)return ACTS.daPlan(text);
   if(kind==='ask'&&text.length<=400){
     Sheet.closeAll(true);
     if(UI.tab!=='ask')UI.go('ask');
     const b=$('#askin');if(b){b.value=text;BluuView.fitAsk(b);b.focus()}
   }
 };
 // Only handle a paste requested by the user. Never inspect clipboard
 // contents on focus or in the background.
 document.addEventListener('paste',e=>{
   const b=e.target;
   if(e.defaultPrevented||b.id!=='askin'||Sheet.top()||!BluuApps.allowed('ask'))return;
   const pasted=e.clipboardData?.getData('text/plain');
   if(!pasted)return;
   const s=(b.value.slice(0,b.selectionStart)+pasted+b.value.slice(b.selectionEnd)).replace(/\r\n?|[\u2028\u2029]/g,'\n');
   if(s.length>400||lines(s).length>12){e.preventDefault();review(s);return}
   if(b.tagName==='INPUT'&&s.includes('\n')&&open(b,s))e.preventDefault()
 });
 // A linked card can take the user to a different tool. Hold their
 // unsent text only in this conversation and forget it on cover or idle.
 let held=null,expiry;
 const clear=()=>{clearTimeout(expiry);held=null};
 function leave(){
   clear();
   const box=$('#askin'),owner=Ask.log.at(-1);
   if(!box?.value||box.dataset.page!=='ask'||!owner?.private||!BluuApps.allowed('ask')||BluuSpace.privateView())return;
   held={owner,value:box.value,begin:box.selectionStart,end:box.selectionEnd,until:Date.now()+600000};
   expiry=setTimeout(clear,600000)
 }
 function resume(){
   const d=held,box=$('#askin');clear();
   if(!d||d.until<Date.now()||!Ask.log.includes(d.owner)||!box||box.value||box.dataset.page!=='ask'||
     !BluuApps.allowed('ask')||BluuSpace.privateView())return;
   box.value=d.value;box.setSelectionRange(d.begin,d.end);BluuView.fitAsk(box)
 }
 addEventListener('pagehide',clear);
 addEventListener('bluu:covered',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 return {open,link,rail,leave,resume,clear}
})();
