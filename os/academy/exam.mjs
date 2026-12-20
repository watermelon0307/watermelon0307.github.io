import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';

const action=(op,label,cls='',key='')=>h`<button type="button" class="${cls}" data-exam="${op}" data-key="${key}">${label}</button>`;
const dt=value=>new Date(value).toLocaleString(undefined,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const percent=row=>Math.round(100*row.correct/row.total);
const cat={kana:'假名',vocab:'字詞',vocab2:'選字',alpha:'字母',cloze:'填空',phon:'發音',batchim:'收音',grammar:'文法',reading:'閱讀'};
const messages={
  attempt_open:'這種語言還有進行中的測驗，請先繼續或結束它。',
  bank_changed:'未取得正確的教材版本。請連線後重試。',short_bank:'目前沒有足夠題目，請更換題數。',
  invalid_bank:'無法核對教材，請更新後重試。',exam_changed:'其他視窗已更新這份測驗。請重新讀取後再選擇。',
  exam_limit:'個人存檔已達 80 份測驗。可以先保存檢討，再選擇要移除的紀錄。',
  missing_exam:'這份測驗已不存在。',bad_attempt:'測驗資料不完整，已保留原紀錄。',
  invalid_due:'請選擇未來一分鐘到 366 天內的時間。',
  file_changed:'同名檔案已經變更，原檔已保留。',name_conflict:'檔名重複，請先在檔案裡重新命名。',
  out_of_space:'空間不足，請先整理個人檔案。',confirmation:'請先核對你要儲存的內容。',
  profile_changed:'請回到原本的身分和可以寫入的分頁。',clock:'請先核對裝置時間，再重試。'
};
function options(size,minutes) {
  const select=(name,label,choices,value)=>h`<label>${label}<select name="${name}">${choices.map(([v,t])=>
    h`<option value="${v}" ${v===value?'selected':''}>${t}</option>`)}</select></label>`;
  return h`<div class="ex-pair">${select('size','題數',[[6,'6 題'],[12,'12 題'],[18,'18 題']],size)}
    ${select('minutes','時間',[[0,'不限時'],[5,'5 分鐘'],[15,'15 分鐘']],minutes)}</div>`;
}
function listing(x,size,minutes) {
  const active=x.rows.find(y=>!y.closed),past=x.rows.filter(y=>y.closed);
  return h`<section class="ex-cover">
    <small>WARMTH ACADEMY</small>
    <h2>${x.label} · ${active?'繼續作答':'模擬考'}</h2>
    ${active?h`<p>已答 ${active.answered} / ${active.total} 題 · ${active.due?'截止 '+dt(active.due):'不限時'}</p>
      <div class="ex-row">${action('open','繼續','dark',active.id)}${action('remove','移除這一份','subtle',active.id)}</div>`:h`
      <p>從已開放的免費章節抽題，每次作答都會儲存。交卷後再查看答案與解析。</p>
      ${options(size,minutes)}
      <p class="fine">限時測驗離開後仍會計時。截止後會依已儲存的答案計分，未作答的題目不計分。</p>
      ${x.count>=x.limit?h`<p role="alert">${messages.exam_limit}</p>`:action('begin','開始作答','dark')}`}
  </section>
  <div class="ex-row"><h3>測驗紀錄 · ${past.length}</h3>${action('list','重新整理')}</div>
  <p class="fine">分數供自我練習參考。所有語言合計已使用 ${x.count} / ${x.limit} 份。</p>
  ${past.length?past.map(row=>h`<article class="ex-panel">
    <small>${dt(row.closed)} · ${row.review?'錯題重練':row.due?'限時':'不限時'}</small>
    <div class="ex-row"><b>${row.correct} / ${row.total} 題答對</b><b class="ex-score">${percent(row)}%</b></div>
    <div class="ex-row">${action('open','查看檢討','',row.id)}${action('remove','移除','bad',row.id)}</div></article>`):
    h`<p class="ex-panel">交卷後，可在這裡看成績或重練錯題。</p>`}`;
}
function working(row,i) {
  const q=row.items[i];
  return h`<div class="ex-row"><strong>${cat[q.c]||'練習'} · ${i+1} / ${row.total}</strong>
    <time id="exam-time">${row.due?'計時中':'不限時'}</time></div>
    <progress max="${row.total}" value="${row.answered}" aria-label="作答進度"></progress>
    <article class="ex-panel">
      ${q.passage?h`<p class="ex-reading" data-no-hans>${q.passage}</p>`:''}
      <h2 id="ex-question" dir="auto" data-no-hans>${q.text}</h2>
      <div class="ex-answers" role="group" aria-labelledby="ex-question">
        ${q.options.map((o,n)=>h`<button type="button" data-exam="choose" data-key="${n}"
          aria-pressed="${String(q.pick===n)}" data-no-hans><b>${String.fromCharCode(65+n)}</b><span dir="auto">${o}</span></button>`)}
      </div>
      <div class="ex-row">
        ${action('flag',q.flag?'取消標記':'標記這題',q.flag?'flag':'')}
        ${q.pick!==null?action('clear','清除選擇'):''}</div>
    </article>
    <div class="ex-row">
      ${i?action('jump','上一題','',i-1):''}
      ${i+1<row.total?action('jump','下一題','dark',i+1):action('check','核對與交卷','dark')}
    </div>
    <div class="ex-row"><b>答題卡</b><small>已答 ${row.answered} / ${row.total} · 已儲存</small></div>
    <div class="ex-map">${row.items.map((item,n)=>h`<button data-exam="jump" data-key="${n}" type="button"
      class="${item.pick===null?'':'filled'}" aria-current="${n===i?'step':'false'}"
      aria-label="第 ${n+1} 題，${item.pick===null?'未答':'已答'}${item.flag?'，已標記':''}">${n+1}${item.flag?' ★':''}</button>`)}</div>
    <div class="ex-row">${action('list','稍後繼續')}${i+1<row.total?action('check','提前交卷'):''}</div>`;
}
function grade(row,all) {
  const flagged=row.items.filter(q=>q.flag).length;
  return h`<section class="ex-cover">
      <small>${row.label} · ${row.review?'錯題重練':'模擬考'} · ${row.closed===row.due?'時間到':'已交卷'}</small>
      <h2>${percent(row)}%　${row.correct} / ${row.total} 題答對</h2>
      <p>未作答 ${row.total-row.answered} 題 · 標記 ${flagged} 題</p>
      <div class="ex-row">${row.wrong?action('drill','重練錯題 · '+row.wrong,'dark'):''}${action('list','回紀錄','subtle')}</div>
    </section>
    <div class="ex-row">
      ${row.file?action('files','已另存 · 檔案'):action('paper','另存檢討')}
      ${row.todo?action('calendar','已加入 · 行事曆'):action('schedule','安排複習')}
    </div>
    <div class="ex-row"><h3>逐題檢討</h3>${action('filter',all?'只看錯題與標記':'顯示全部')}</div>
    ${row.items.map((q,i)=>{
      const ok=q.pick===q.answer;
      if(!all&&ok&&!q.flag)return '';
      return h`<article class="ex-panel">
        <b class="${ok?'ok':'bad'}">${i+1} · ${ok?'答對':q.pick===null?'未作答':'答錯'}${q.flag?' · 已標記':''}</b>
        ${q.passage?h`<p class="ex-reading" data-no-hans>${q.passage}</p>`:''}
        <h3 dir="auto" data-no-hans>${q.text}</h3>
        ${!ok?h`<p>我的選擇　<span data-no-hans>${q.options[q.pick]??'未作答'}</span></p>`:''}
        <p class="ok">答案　<span data-no-hans>${q.options[q.answer]}</span></p>
        <p data-no-hans>${q.explanation}</p>
      </article>`;
    })}
    ${!all&&!row.wrong&&!flagged?h`<p>全部答對，也沒有標記的題目。</p>`:''}
    ${action('list','回測驗紀錄')}`;
}

function nextDay(){
  const d=new Date(Date.now()+86400000);
  d.setHours(19,0,0,0);
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function confirm(op,row){
  const title={remove:'移除這份測驗？',check:'準備好交卷了嗎？',paper:'另存到個人檔案',schedule:'加入行事曆的待辦'}[op];
  const detail=op==='remove'
    ?h`<p>${row.label} · ${dt(row.created)} · ${row.total} 題</p>
        <p>確定後這份作答與檢討就無法復原。已另存的檔案、待辦和其他練習會保留。</p>`
    :op==='check'
    ?h`<p>已答 ${row.answered} 題，未答 ${row.total-row.answered} 題。標記 ${row.items.filter(q=>q.flag).length} 題。</p>
        <p>交卷後不能修改選擇。未答題目列入錯題。</p>
        <time id="exam-time">${row.due?'計時中':'不限時'}</time>`
    :op==='paper'
    ?h`<p>會在個人檔案儲存一份文字副本。錯題和標記的題目含你的選擇，請先核對內容。</p>
        <strong>${row.share.title}</strong><pre data-no-hans>${row.share.body}</pre>
        ${row.share.canFile?'':h`<p role="alert">檢討內容過長，請在學院內查看。</p>`}`
    :h`<p>只加入下列標題和時間，不附成績或答案。行事曆更新會依你的工作流設定處理。</p>
        <strong>${row.share.title}</strong>
        <label>複習時間（當地時間）<input type="datetime-local" value="${nextDay()}" name="when" required></label>`;
  return h`<section class="ex-panel">
    <h2>${title}</h2>${detail}
    <p class="fine" role="alert"></p>
    <div class="ex-row">${action('cancel',op==='check'?'繼續作答':'取消')}
    ${op==='paper'&&!row.share.canFile?'':action('confirm',{remove:'確定移除',check:'交卷計分',paper:'確定另存',schedule:'確定加入'}[op],op==='remove'?'danger':'dark')}</div>
  </section>`;
}

export function mount(root,{lang,label,api,current}) {
  const controller=new AbortController(),{signal}=controller;
  const valid=()=>!signal.aborted&&root.isConnected&&current();
  const view=root.closest('.ac-view');
  let busy=false,clock=0,archive=null,row=null,ask=null,index=0,all=false,minutes=0,size=12;
  const history=()=>({op:'history',lang});
  const show=(body,keep=false)=>{
    if(!valid())return;
    const at=keep?view.scrollTop:0;
    const last=keep?document.activeElement?.dataset:null;
    set(root,body);
    view.scrollTop=at;
    if(last?.exam){
      const same=Array.from(root.querySelectorAll('[data-exam]')).find(x=>
        x.dataset.exam===last.exam&&x.dataset.key===last.key);
      same?.focus({preventScroll:true});
    }else{
      const title=root.querySelector('h2,h3,[role="alert"]');
      if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
    }
  };
  function countdown(){
    clearTimeout(clock);
    if(!valid()||busy||!row||!row.due||row.closed||ask==='remove')return;
    const box=root.querySelector('#exam-time');
    if(!box)return;
    const ms=row.due-Date.now();
    if(ms<=0){
      box.textContent='時間到，核對中…';
      send({op:'get',id:row.id});return;
    }
    const seconds=Math.ceil(ms/1000);
    box.textContent='剩餘 '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    clock=setTimeout(countdown,ms%1000+25);
  }
  function paint(keep=false){
    show(ask?confirm(ask,row):row?row.closed?grade(row,all):working(row,index):listing(archive,size,minutes),keep);
    countdown();
  }
  async function send(body){
    if(busy||!valid())return;
    busy=true;clearTimeout(clock);
    root.setAttribute('aria-busy','true');
    const status=document.createElement('p');
    status.setAttribute('role','status');status.className='ex-wait';
    status.textContent=body.op==='begin'?'正在準備題目…':['get','history'].includes(body.op)?'正在讀取…':'正在儲存…';
    root.append(status);
    try{
      const request=body=>api('/api/core/academy',{body,signal});
      let result=await request(body);
      if(!valid())return;
      if(result?.removed&&body.op==='remove')result=await request(history());
      if(!valid())return;
      if(!result||result.lang!==lang)throw Error('profile_changed');
      const keep=body.op==='mark'&&!result.closed;
      ask=null;
      if(result.rows){archive=result;row=null;}
      else{
        row=result;
        if(!keep){
          all=false;
          index=Math.max(0,row.items.findIndex(q=>q.pick===null));
        }
      }
      busy=false;
      paint(keep);
    }catch(e){
      if(valid())show(h`<section class="ex-panel"><h2>${label} · 無法完成</h2>
        <p role="alert">${Object.hasOwn(messages,e.message)?messages[e.message]:'請回到紀錄核對最後儲存的內容，再試一次。'}</p>
        ${action('list','重新讀取紀錄','dark')}</section>`);
    }finally{
      busy=false;status.remove();root.setAttribute('aria-busy','false');
    }
  }
  function click(e){
    const btn=e.target.closest('button[data-exam]');
    if(!btn||!e.isTrusted||busy||!valid()||btn.disabled)return;
    const {exam:op,key}=btn.dataset;
    if(op==='list')return send(history());
    if(op==='open')return send({op:'get',id:key});
    if(op==='begin'||op==='drill'){
      const drill=op==='drill';
      if(!drill){
        size=Number(root.querySelector('[name=size]').value);
        minutes=Number(root.querySelector('[name=minutes]').value);
      }
      return send({op:'begin',id:uuid().replaceAll('-',''),lang,
        size:drill?0:size,minutes:drill?0:minutes,from:drill?row.id:null});
    }
    if(op==='remove')row=archive.rows.find(r=>r.id===key);
    if(!row)return;
    if(['remove','paper','schedule','check'].includes(op)){ask=op;paint();return;}
    if(op==='cancel'){
      if(ask==='remove')row=null;
      ask=null;paint();return;
    }
    const {id,rev}=row;
    if(op==='confirm'&&ask){
      if(ask==='check'||ask==='remove')return send({op:ask==='check'?'finish':'remove',id,rev,confirm:true});
      const task=ask==='schedule',input=task&&root.querySelector('input[name=when]');
      const due=task?new Date(input.value).getTime():null,now=Date.now();
      if(task&&(!Number.isSafeInteger(due)||due<now+60000||due>now+366*86400000)){
        root.querySelector('[role=alert]').textContent=messages.invalid_due;input.focus();return;
      }
      return send({op:'share',target:task?'todo':'file',id,rev,due,confirm:true});
    }
    if(op==='calendar'||op==='files')return globalThis.WOS.go(op==='files'?'Files.html':'Clock.dc.html');
    if(op==='filter'){all=!all;paint(true);return;}
    if(op==='jump'&&row.items[Number(key)]){index=Number(key);paint();return;}
    if(['choose','flag','clear'].includes(op)){
      const q=row.items[index];
      return send({op:'mark',id,rev,index,pick:op==='choose'?Number(key):op==='clear'?null:q.pick,
        flag:op==='flag'?!q.flag:q.flag});
    }
  }
  root.addEventListener('click',click,{signal});
  send(history());
  return {dispose(){
    clearTimeout(clock);controller.abort();row=archive=null;root.replaceChildren();
  }};
}
