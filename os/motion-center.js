// Local, disposable scenes only. Never read a real conversation or dispatch a message.
(() => {
  'use strict';
  const M=window.WarmthMotion, F=window.WarmthFluid, preferences=window.YWPreferences;
  const $=s=>document.querySelector(s);
  const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#'+id+'"/></svg>';
  for (const svg of document.querySelectorAll('#motion svg:not(.defs):not([viewBox])')) svg.setAttribute('viewBox','0 0 24 24');
  $('strong svg').setAttribute('viewBox','0 0 40 32');
  const controls=[
    ['stiffness','彈簧剛度','Stiffness',80,700,5],
    ['damping','阻尼','Damping',5,55,1],
    ['mass','質量','Mass',.5,3,.1]
  ];
  const presets=[
    ['ultra','spark','極致動效','完整物理與視覺效果'],
    ['balanced','layers','均衡模式','兼顧效能與質感'],
    ['eco','leaf','省電模式','降低動畫渲染負擔'],
    ['minimal','circle','極簡模式','僅保留必要轉場']
  ];
  const options={vibe:'觸覺震動回饋',glass:'動態背景模糊',gestures:'手勢跟隨與慣性滑動',spring:'物理彈簧效果',hz:'高刷新率適配'};
  const scene=$('#scene'), dialog=$('dialog');
  const state=()=>({...M.config,vibe:preferences.read().vibe!==false,glass:F.config.glass,hz:F.config.hz!==60});
  const mode=()=>!F.config.motion?'minimal':F.config.mode==='fast'?'balanced':F.config.mode;
  let current='', replay=()=>{}, dispose=()=>{}, onSettings=()=>{}, feedbackTimer;
  $('#sliders').innerHTML=controls.map(([id,label,en,min,max,step])=>
    `<div><label for="${id}">${label}<span>${en}</span><output for="${id}"></output></label>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`).join('');
  $('#modes').innerHTML=presets.map(([id,img,title,desc])=>
    `<button class="mode" data-mode="${id}">${icon(img)}<span><b>${title}</b><small>${desc}</small></span><i></i></button>`).join('');
  $('#options').innerHTML=Object.entries(options).map(([id,name])=>
    `<button role="switch" data-key="${id}">${name}<i></i></button>`).join('');
  function paintField(id,value) {
    const field=$('#'+id), output=$('output[for="'+id+'"]');
    if (field.valueAsNumber!==value) field.value=value;
    const formatted=id==='speed'?value.toFixed(2)+'×':id==='mass'?value.toFixed(1):String(value);
    if (output.textContent===formatted) return;
    field.style.setProperty('--pct',100*(value-field.min)/(field.max-field.min)+'%');
    output.textContent=formatted;
  }
  function refresh() {
    const settings=state();
    for (const id of [...controls.map(c=>c[0]),'speed'])
      paintField(id,pending?.id===id ? pending.value : settings[id]);
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',mode()===b.dataset.mode);
    for (const b of document.querySelectorAll('[data-key]')) b.setAttribute('aria-checked',settings[b.dataset.key]);
    onSettings();
    const notices=[];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) notices.push('已跟隨系統減少動態效果。');
    else if (preferences.low()) notices.push('系統省電設定已暫停動效。');
    else if (mode()==='minimal') notices.push('極簡模式已暫停動畫，仍可調整並儲存偏好。');
    else if (mode()==='eco') notices.push('省電模式採用輕量轉場，暫停彈簧與動態模糊。');
    else if (F.policy.adaptive) notices.push('裝置目前採用輕量動畫，暫停背景模糊與部分彈簧效果。');
    else if (F.config.mode==='fast') notices.push('效能設定已啟用快速模式，轉場時間已縮短。');
    if (!M.glass() && F.config.glass) notices.push('目前的裝置或效能設定已停用模糊。');
    $('#notice').textContent=notices.join(' ');
    $('#notice').hidden=!notices.length;
  }
  function checked(ok) {
    $('.status').textContent=ok?'已自動儲存':'無法儲存';
    $('.status').classList.toggle('error',!ok);
    if (!ok) { refresh(); window.WOS.toast('無法儲存，請確認瀏覽器的儲存權限'); }
    return ok;
  }
  function updateSlider(id,value) {
    if (!checked(M.save({[id]:value}))) return;
    if (current==='physics') replay(true);
  }
  // During a scrub only the number, range fill and local spring change.
  // A single release commits to storage and notifies all other WOS frames.
  let pending=null,sliderProfile=null,frame=null,sliding=null;
  function previewSlider() {
    frame=null;
    if (!pending) return;
    const {id,value}=pending;
    sliderProfile={...M.config,[id]:value};
    paintField(id,value);
    if (current==='physics') replay(true);
  }
  function finishSlider() {
    if (frame!=null) cancelAnimationFrame(frame);
    frame=null;sliding=null;sliderProfile=null;
    if (!pending) return;
    const {id,value}=pending;
    pending=null;
    if (M.config[id]!==value) updateSlider(id,value);
    else paintField(id,value);
  }
  for (const field of document.querySelectorAll('#motion input')) {
    field.onpointerdown=()=>{finishSlider();sliding=field;};
    field.oninput=()=>{
      pending={id:field.id,value:field.valueAsNumber};
      if (sliding!==field) finishSlider();
      else if (frame==null) frame=requestAnimationFrame(previewSlider);
    };
    field.onchange=field.onlostpointercapture=field.onblur=finishSlider;
  }
  for (const event of ['pointerup','pointercancel','pagehide','wos:discard','blur']) addEventListener(event,finishSlider);
  document.addEventListener('wos:hidden',finishSlider);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) finishSlider();});
  $('#back').onclick=()=>WOS.back();
  const previousBack=WOS.handleBack;
  WOS.handleBack=function(){
    if (dialog.open) { dialog.close(); return true; }
    return previousBack?.call(this) ?? false;
  };
  $('#normal').onclick=()=>updateSlider('speed',1);
  $('#reset').onclick=()=>{
    const {stiffness,damping,mass}=M.defaults;
    if (checked(M.save({stiffness,damping,mass}))) replay();
  };
  $('#modes').onclick=e=>{
    const name=e.target.closest('[data-mode]')?.dataset.mode;
    if (!name) return;
    const preset=F.preset(name==='minimal'?'eco':name);
    if (checked(F.save({...preset,motion:name!=='minimal'}))) replay();
  };
  $('#options').onclick=e=>{
    const id=e.target.closest('[data-key]')?.dataset.key;
    if (!id) return;
    const on=!state()[id];
    if (id==='vibe') {
      if (checked(preferences.save({vibe:on})) && on) {
        if (navigator.vibrate) M.haptic();
        else WOS.toast('已儲存偏好，此瀏覽器不支援震動');
      }
    } else if (id==='glass' || id==='hz') checked(F.save({...F.config,[id]:id==='hz'?(on?0:60):on}));
    else checked(M.save({[id]:on}));
    if (id==='vibe') refresh();
    if (id==='spring') replay();
  };
  function openDialog(title) {
    $('.dialog-title h2').textContent=title;
    const content=$('#content');
    content.replaceChildren();
    dialog.showModal();
    M.animate(dialog,[{opacity:0,translate:'0 40px'},{opacity:1,translate:'0 0'}],'sheet');
    return content;
  }
  $('.dialog-title button').onclick=()=>dialog.close();
  $('#export').onclick=async()=>{
    const data=JSON.stringify({engine:'WARMTH Motion Engine',version:1,mode:mode(),...state(),targetHz:F.config.hz,performance:F.config.mode},null,2);
    try {
      await navigator.clipboard.writeText(data);
      const button=$('#export');
      button.textContent='已複製配置';
      clearTimeout(feedbackTimer);
      feedbackTimer=setTimeout(()=>button.innerHTML=icon('copy')+'複製動效配置',1700);
    } catch {
      const field=document.createElement('textarea');
      field.value=data; field.readOnly=true; field.setAttribute('aria-label','動效配置');
      openDialog('選取並複製配置').append(field); field.select();
    }
  };
  $('#spec').onclick=()=>{
    const content=openDialog('目前動效時間');
    const labels=['按鈕點擊','頁面切換','應用開啟','應用關閉','資料夾展開','底部彈窗','下拉刷新','主題切換','通知浮窗'];
    content.innerHTML=Object.keys(M.times).map((key,i)=>'<p>'+labels[i]+'<b>'+M.ms(key)+' ms</b></p>').join('')+
      '<p>側滑返回<b>'+(M.gestures()?'手勢控制':'已停用')+'</b></p><small>以上為標準時長。裝置負載、手勢速度與轉場風格會影響實際表現。</small>';
  };
  // Reuse the bounded sample from the performance panel. No listener runs
  // in the background, and no input contents or coordinates are collected.
  const measure=$('#measure'), report=$('#measurement'), preview=$('.hud b');
  let probe=null;
  function onInput(e) {
    if (!probe || !e.isPrimary) return;
    const sample=probe, t=performance.now();
    requestAnimationFrame(()=>{
      if (sample===probe) sample.wait.push(performance.now()-t);
    });
  }
  function stopProbe(discard=false) {
    if (!probe) return;
    const sample=probe;
    probe=null;
    clearTimeout(sample.timer);
    scene.removeEventListener('pointerdown',onInput,true);
    measure.removeAttribute('aria-busy');
    measure.querySelector('span').textContent='量測';
    if (discard) { report.hidden=true;preview.textContent='即時預覽';return; }
    const {frame,fps,over50}=F.snapshot();
    if (!frame || !fps || frame.n<2) {
      report.textContent='樣本不足，請保持畫面開啟並再試一次。';
      preview.textContent='即時預覽';
      return;
    }
    preview.textContent=fps+' FPS';
    const waits=sample.wait;
    const latency=waits.length?'按下至下次繪圖回呼平均 '+(waits.reduce((a,b)=>a+b,0)/waits.length).toFixed(1)+' ms（'+waits.length+' 次）。':
      '量測期間可點按預覽區，查看至下次繪圖回呼的等待時間。';
    report.innerHTML='<b></b><small></small>';
    report.firstChild.textContent=fps+' FPS · P95 '+frame.p95+' ms · '+over50+' 幀超過 50 ms';
    report.lastChild.textContent=latency+'共取樣 '+frame.n+' 個幀間隔。結果僅反映此頁的瀏覽器回呼，不含實際顯示延遲。';
  }
  measure.onclick=()=>{
    if (probe) return stopProbe(true);
    F.sample(true);
    measure.setAttribute('aria-busy','true');
    measure.querySelector('span').textContent='取消';
    preview.textContent='取樣中…';
    report.hidden=false;
    report.textContent='請在預覽區操作約兩秒，結果只會顯示在這個頁面。';
    scene.addEventListener('pointerdown',onInput,{capture:true,passive:true});
    probe={timer:setTimeout(()=>stopProbe(),2150),wait:[]};
    if (current==='physics' && !M.still()) replay();
  };
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stopProbe(true);});
  document.addEventListener('wos:hidden',()=>stopProbe(true));
  addEventListener('pagehide',()=>stopProbe(true));
  function hint(text) { $('.hint span').textContent=text; }
  function physicsHint() {
    hint(M.still()?'已減少動態效果':!M.gestures()?'點按重播，預覽回彈':
      M.spring()?'拖曳球體，放開感受回彈':'拖曳球體，預覽輕量回彈');
    $('.playground').style.touchAction=M.gestures()?'none':'pan-y';
    $('.playground').style.cursor=M.gestures()?'grab':'auto';
  }
  function previewPoint(paint) {
    if (M.track2D) return M.track2D(0,0,paint,()=>sliderProfile || M.config);
    // A service worker can update this page while a previous desktop is
    // still open. Reuse its scalar tracks until the next normal app launch.
    const draw=()=>paint(x.x,y.x);
    const x=M.track(0,draw), y=M.track(0,draw);
    return {
      get x(){return x.x;}, get y(){return y.x;},
      get vx(){return x.velocity;}, get vy(){return y.velocity;},
      stop(){x.stop();y.stop();},
      set(px,py,vx,vy){x.set(px,vx);y.set(py,vy);},
      to(px,py,vx,vy){x.to(px,vx);y.to(py,vy);}
    };
  }
  function physics(resume) {
    scene.innerHTML=`<div class="playground" data-no-press>
      <svg class="track" viewBox="0 0 700 300" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="trail"><stop stop-opacity="0"/><stop offset=".38"/><stop offset=".68"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>
        <g fill="none" class="rings"><ellipse cx="350" cy="246" rx="87" ry="13" opacity=".62"/><ellipse cx="350" cy="246" rx="135" ry="21"/><ellipse cx="350" cy="246" rx="181" ry="30" opacity=".55"/></g>
        <g stroke="url(#trail)" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 7">
          <path d="M-15 169 Q53 170 96 101 T201 118 T350 132 T499 146 T604 163 Q647 94 715 95" fill="none"/>
        </g>
      </svg>
      <div id="shadow"></div><div id="ball">${icon('wave')}</div>
    </div>`;
    const box=$('.playground'), ball=$('#ball'), shadow=$('#shadow');
    let drag=null;
    const position=previewPoint((x,y)=>{
      ball.style.transform='translate3d('+x+'px,'+y+'px,0)';
      shadow.style.transform='translate3d('+x+'px,0,0) scale('+Math.max(.4,1+y/240)+')';
    });
    onSettings=physicsHint;
    physicsHint();
    box.onpointerdown=e=>{
      if (!M.gestures() || drag || e.button!==0) return;
      box.setPointerCapture(e.pointerId);
      position.stop();
      drag={pointer:M.pointer(e),startX:position.x,startY:position.y,
        w:(box.clientWidth-ball.clientWidth)/2,h:(box.clientHeight-ball.clientHeight)/2};
    };
    function follow() {
      const limit=(v,r)=>Math.max(-r,Math.min(v,r));
      const x=limit(drag.startX+drag.pointer.dx,drag.w),y=limit(drag.startY+drag.pointer.dy,drag.h);
      if (x!==position.x || y!==position.y) position.set(x,y);
    }
    box.onpointermove=e=>{if (drag?.pointer.move(e)) follow();};
    box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
      if (!drag || drag.pointer.id!==e.pointerId) return;
      const {vx,vy}=drag.pointer.speed(e);
      if (e.type==='pointerup') follow();
      const speed=v=>Math.min(1250,Math.max(-1250,v*1000));
      position.to(0,0,speed(vx),speed(vy));drag=null;
      if (e.type==='pointerup') M.haptic();
    };
    replay=live=>{
      if (drag || M.still()) return;
      const moving=Math.abs(position.x)>7 || Math.abs(position.vx)>35;
      if (live && moving) position.to(0,0);
      else if (live) position.to(0,0,-Math.min(2150,box.clientWidth*5));
      else if (moving) position.to(0,0,position.vx-Math.min(1900,box.clientWidth*4));
      else {position.set(-box.clientWidth*.31,position.y,0,position.vy);position.to(0,0);}
    };
    dispose=()=>{
      const {x,y,vx,vy}=position;
      drag=null;position.set(0,0);
      return {x,y,vx,vy};
    };
    if (resume) {
      position.set(resume.x,resume.y,resume.vx,resume.vy);
      position.to(0,0);
    } else replay();
  }
  function desktop() {
    scene.innerHTML=`<div class="demo desk"><div class="tiles" data-no-press>${['聊天','相簿','時鐘','資料夾'].map((n,i)=>
      '<button><i>'+icon(['chat','spark','dial','apps'][i])+'</i>'+n+'</button>').join('')}</div></div>`;
    const desk=$('.desk'),tiles=$('.tiles'),folderButton=tiles.lastElementChild;
    let open=null,press=null,blockClick=0,merge=null;
    const overview=()=>hint(M.gestures()?'點按開啟，或長按拖曳到另一個圖示':'點按圖示展開，再點一下收回');
    onSettings=()=>{
      if (!open) { if (!M.gestures()) release();overview(); }
      else {
        desk.classList.toggle('blur',M.glass());
        hint(M.gestures()?'向右滑動或點一下收回':'點一下收回');
      }
    };
    overview();
    function launch(b,merged) {
      if (open) { open.click();return; }
      const folder=!!merged || b===folderButton;
      const title=folder?'資料夾':b.textContent;
      const card=document.createElement('button');
      card.className='demo-app'+(folder?' folder':'');
      card.dataset.noPress='';
      card.setAttribute('aria-label','收回'+title);
      const items=merged || (folder?Array.from(tiles.children).slice(0,3):[b]);
      card.innerHTML=items.map(item=>item.querySelector('i').innerHTML).join('')+'<b>'+title+'</b>';
      if (folder) card.style.gridTemplateColumns='repeat('+items.length+',auto)';
      const origin=b.querySelector('i').getBoundingClientRect();
      desk.append(card);open=card;
      tiles.inert=true;
      if (M.glass()) desk.classList.add('blur');
      const base=card.getBoundingClientRect(),time=folder?'folder':'open';
      const pose=r=>({translate:(r.left-base.left+(r.width-base.width)/2)+'px '+(r.top-base.top+(r.height-base.height)/2)+'px',scale:r.width/base.width+' '+r.height/base.height});
      let animation=M.flip(card,origin,time,base),closing=false,swipe=null,suppress=0;
      card.focus({preventScroll:true});
      hint(M.gestures()?'向右滑動或點一下收回':'點一下收回');
      function settle(close,speed=0) {
        closing=close;
        const from={...pose(card.getBoundingClientRect()),opacity:getComputedStyle(card).opacity};
        card.style.translate=card.style.scale=card.style.opacity='';
        desk.classList.toggle('blur',!close && M.glass());
        const target=close?b.querySelector('i').getBoundingClientRect():card.getBoundingClientRect();
        const end=close?{...pose(target),opacity:0}:{translate:'0 0',scale:'1 1',opacity:1};
        const duration=close?'close':time;
        const distance=parseFloat(end.translate)-parseFloat(from.translate);
        animation=M.animate(card,[from,end],duration,{easing:M.easing(M.release(speed,distance,duration),true)});
        if (!close) return;
        const finish=()=>{
          if (!closing || open!==card) return;
          card.remove();tiles.inert=false;open=null;
          b.focus({preventScroll:true});overview();
        };
        if (animation) animation.finished.then(finish,()=>{});
        else finish();
      }
      card.onclick=e=>{if (!e.detail || performance.now()>=suppress) settle(!closing);};
      card.onpointerdown=e=>{
        if (swipe || !M.gestures() || e.button!==0 || !e.isPrimary) return;
        swipe=M.pointer(e);
        card.setPointerCapture(e.pointerId);
      };
      card.onpointermove=e=>{
        if (!swipe?.move(e) || (!swipe.on && swipe.dx<5)) return;
        if (!swipe.on) {
          swipe.on=true;
          const r=card.getBoundingClientRect();
          swipe.start=pose(r);
          swipe.alpha=Number(getComputedStyle(card).opacity);
          animation?.cancel();
          closing=false;
        }
        const x=Math.max(0,swipe.dx),p=Math.min(1,x/base.width);
        const [sx,sy]=swipe.start.scale.split(' ').map(Number);
        card.style.translate=(parseFloat(swipe.start.translate)+x)+'px '+swipe.start.translate.split(' ')[1];
        card.style.scale=(sx*(1-.08*p))+' '+(sy*(1-.08*p));
        card.style.opacity=String(swipe.alpha*(1-.35*p));
      };
      card.onpointerup=card.onpointercancel=card.onlostpointercapture=e=>{
        if (e.type==='lostpointercapture' && e.target!==card) return;
        if (!swipe || e.pointerId!==swipe.id) return;
        const s=swipe;swipe=null;
        if (!s.on) return;
        suppress=performance.now()+400;
        const {vx}=s.speed(e);
        settle(e.type==='pointerup' && s.dx>0 && vx>-.45 && s.dx+vx*130>base.width/3,vx);
      };
    }
    // The demo has no persistent layout. A drop previews the merged folder,
    // then the same four practice tiles are ready for the next attempt.
    function release(e) {
      const s=press;
      if (!s || (e && s.pointer.id!==e.pointerId)) return;
      press=null;
      clearTimeout(s.timer);
      if (!s.held) return;
      blockClick=performance.now()+400;
      const {button,target}=s;
      const start=button.getBoundingClientRect();
      button.classList.remove('held');
      tiles.classList.remove('sorting');
      target?.classList.remove('join');
      button.style.translate='';
      if (e?.type==='pointerup' && target && M.gestures()) {
        const end=target.getBoundingClientRect(),base=button.getBoundingClientRect();
        const pos=r=>(r.left-base.left)+'px '+(r.top-base.top)+'px';
        M.haptic();
        merge=M.animate(button,[{translate:pos(start),scale:'1.12',opacity:1},{translate:pos(end),scale:'.32',opacity:0}],215);
        const finish=()=>{merge=null;if (desk.isConnected && !open) launch(target,target===folderButton?null:[button,target]);};
        if (merge) merge.finished.then(finish,()=>{}); else finish();
      } else {
        if (e) M.flip(button,start,'refresh');
        overview();
      }
    }
    tiles.onpointerdown=e=>{
      const button=e.target.closest('button');
      if (!button || button===folderButton || press || merge || !M.gestures() || e.button!==0 || !e.isPrimary) return;
      const s=press={pointer:M.pointer(e),button};
      button.setPointerCapture(e.pointerId);
      s.timer=setTimeout(()=>{
        if (press!==s || open || !M.gestures()) return;
        s.held=true;
        s.slots=Array.from(tiles.children).filter(b=>b!==button).map(b=>[b,b.getBoundingClientRect()]);
        tiles.classList.add('sorting');button.classList.add('held');M.haptic();
        hint('拖曳到另一個圖示，放開合併');
      },320);
    };
    tiles.onpointermove=e=>{
      const s=press;
      if (!s?.pointer.move(e)) return;
      const {dx,dy}=s.pointer;
      if (!s.held) {
        if (Math.hypot(dx,dy)>10) {blockClick=performance.now()+400;release(e);}
        return;
      }
      s.button.style.translate=dx+'px '+dy+'px';
      const target=s.slots.find(([,r])=>e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom)?.[0];
      if (s.target!==target) {
        s.target?.classList.remove('join');s.target=target;
        target?.classList.add('join');
        if (target) M.haptic();
      }
    };
    tiles.onpointerup=tiles.onpointercancel=release;
    tiles.onlostpointercapture=e=>{if (e.target===press?.button) release(e);};
    tiles.oncontextmenu=e=>{if (press) e.preventDefault();};
    for (const b of tiles.children) b.onclick=e=>{
      if (!merge && (!e.detail || performance.now()>=blockClick)) launch(b);
    };
    dispose=()=>{release();merge?.cancel();merge=null;};
    replay=()=>{dispose();launch(tiles.firstElementChild);};
  }
  // This clock, notification and drawer are local practice controls. They
  // neither request notification permission nor change the real system tone.
  function system() {
    scene.innerHTML=`<div class="demo system">
      <div class="weather">
        <button class="sky" data-no-press aria-label="刷新時間">
          <svg viewBox="0 0 360 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M-5 95 Q47 72 101 91 T223 79 T365 67 V124 H-5Z" fill="var(--far)"/>
            <path d="M-5 99 Q75 80 127 105 T256 96 T365 91 V124 H-5Z" fill="var(--near)"/>
            <path d="m210 28 2 6 6 2-6 2-2 6-2-6-6-2 6-2zm113-12 1 4 4 1-4 2-1 4-2-4-4-2 4-1z" fill="#fff"/>
          </svg>
          <span><b>16:28</b><small>餘溫 · 午後</small></span>
          <i>${icon('repeat')}</i>
        </button>
        <div class="actions">
          <button data-tone aria-pressed="false">${icon('sun')}主題</button>
          <button data-ping>${icon('bell')}通知</button>
          <button data-sheet>${icon('layers')}彈窗</button>
        </div>
      </div>
      <div class="banner" role="status" hidden></div>
      <div class="shade" hidden></div>
      <div class="drawer" role="group" aria-label="底部彈窗" hidden>
        <div class="handle" data-no-press></div>
        <b>動態效果</b><small></small>
        <button>完成</button>
      </div>
    </div>`;
    const card=$('.system'),body=$('.weather'),sky=$('.sky'),banner=$('.banner'),drawer=$('.drawer'),shade=$('.shade');
    const tone=$('[data-tone]'),sheet=$('[data-sheet]');
    let minute=28, dark=document.documentElement.classList.contains('wk-night');
    let autoHide,sliding,drag,opening=false,blocked=0,dragBack;
    const time=()=>{ $('.sky b').textContent=(dark?'21':'16')+':'+String(minute).padStart(2,'0'); };
    function label() {
      hint(opening ? (M.gestures()?'向下拖曳或點完成':'點按完成收回彈窗') :
        M.gestures()?'下拉時鐘刷新，或試試下方按鈕':'點按時鐘刷新，或試試下方按鈕');
      $('.drawer small').textContent='底部彈窗 · '+M.ms('sheet')+' ms';
    }
    function hideBanner() {
      clearTimeout(autoHide);
      if (banner.hidden) return;
      const a=M.animate(banner,[{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -12px'}],'press');
      const finish=()=>{banner.hidden=true;};
      if (a) a.finished.then(finish,()=>{}); else finish();
    }
    function notify() {
      clearTimeout(autoHide);
      banner.innerHTML=icon('wave')+'<div><b>餘溫</b><small>收到一則新訊息</small></div><small>現在</small>';
      banner.hidden=false;
      M.animate(banner,[{opacity:0,translate:'0 -100%',scale:'.88'},{opacity:1,translate:'0 0',scale:'1'}],'notification');
      autoHide=setTimeout(hideBanner,2000);
    }
    function setDrawer(show,velocity=0) {
      const height=drawer.hidden ? 0 : drawer.offsetHeight;
      const y=drawer.hidden ? null : parseFloat(getComputedStyle(drawer).translate.split(' ')[1])||0;
      const alpha=drawer.hidden ? 0 : Number(getComputedStyle(shade).opacity);
      sliding?.cancel();
      drawer.hidden=shade.hidden=false;
      opening=body.inert=show;
      hideBanner();
      label();
      const h=height||drawer.offsetHeight, start=y??h, end=show ? 0 : h;
      const easing=M.easing(M.release(velocity,end-start,'sheet'),true);
      drawer.style.translate='0 '+end+'px';
      shade.style.opacity=show?'1':'0';
      sliding=M.animate(drawer,[{translate:'0 '+start+'px'},{translate:'0 '+end+'px'}],'sheet',{easing});
      M.animate(shade,[{opacity:alpha},{opacity:show?1:0}],'sheet',{easing});
      if (show) $('.drawer button').focus({preventScroll:true});
      else {
        sheet.focus({preventScroll:true});
        const endSlide=()=>{if (!opening) drawer.hidden=shade.hidden=true;};
        if (sliding) sliding.finished.then(endSlide,()=>{}); else endSlide();
      }
    }
    function update(buzz=true) {
      minute=(minute+1)%60;time();
      if (buzz) M.haptic();
      M.animate($('.sky b'),[{translate:'0 5px',opacity:.4},{translate:'0 0',opacity:1}],'refresh');
    }
    function pickup(e,drawerDrag) {
      if (!M.gestures() || drag || e.button!==0 || !e.isPrimary || drawerDrag && e.target.closest('button')) return;
      const node=drawerDrag?drawer:sky;
      const y=parseFloat(getComputedStyle(drawerDrag?drawer:body).translate.split(' ')[1])||0;
      drag={p:M.pointer(e),node,y,h:node.offsetHeight,drawerDrag};
      node.setPointerCapture(e.pointerId);
    }
    function move(e) {
      if (!drag?.p.move(e)) return;
      const s=drag,dy=s.p.dy;
      if (!s.active) {
        if (Math.abs(dy)<4) return;
        s.active=true;
        if (s.drawerDrag) {
          sliding?.cancel();
          shade.getAnimations().forEach(a=>a.cancel());
        } else dragBack?.cancel();
      }
      if (s.drawerDrag) {
        s.delta=Math.min(s.h,Math.max(0,s.y+dy));
        drawer.style.translate='0 '+s.delta+'px';
        shade.style.opacity=String(1-s.delta/s.h);
      } else {
        s.delta=M.rubber(Math.max(0,s.y+dy),51);
        body.style.translate='0 '+s.delta+'px';
        const ready=s.delta>=27;
        if (ready && !s.ready) M.haptic();
        s.ready=ready;
        sky.style.setProperty('--pull',Math.min(1,s.delta/27));
        hint(ready?'放開刷新':'繼續下拉');
      }
    }
    function drop(e) {
      if (!drag || e.pointerId!==drag.p.id || e.type==='lostpointercapture' && e.target!==drag.node) return;
      const s=drag;drag=null;
      if (!s.active) return;
      const {vy}=s.p.speed(e),commit=e.type==='pointerup' && M.gestures();
      if (s.drawerDrag) {
        setDrawer(!(commit && vy>-.45 && s.delta+vy*100>s.h*.35),vy);
      } else {
        blocked=performance.now()+350;
        const start=body.style.translate;
        body.style.translate='';sky.style.removeProperty('--pull');
        dragBack=M.animate(body,[{translate:start},{translate:'0 0'}],'refresh',
          {easing:M.easing(M.release(vy,-s.delta,'refresh'))});
        if (commit && s.ready) update(false);
        label();
      }
    }
    sky.onpointerdown=e=>pickup(e,false);
    drawer.onpointerdown=e=>pickup(e,true);
    card.onpointermove=move;
    card.onpointerup=card.onpointercancel=card.onlostpointercapture=drop;
    sky.onclick=e=>{if (!e.detail || performance.now()>=blocked) update();};
    function setTone() {
      tone.setAttribute('aria-pressed',dark);
      card.classList.toggle('twilight',dark);
      $('.sky small').textContent=dark?'餘溫 · 夜晚':'餘溫 · 午後';
      time();
    }
    setTone();
    tone.onclick=()=>{dark=!dark;setTone();};
    $('[data-ping]').onclick=notify;
    sheet.onclick=()=>setDrawer(true);
    shade.onclick=$('.drawer button').onclick=()=>setDrawer(false);
    card.onkeydown=e=>{if (opening && e.key==='Escape'){e.stopPropagation();setDrawer(false);}};
    replay=()=>{if (opening) setDrawer(false);notify();};
    onSettings=label;
    dispose=()=>{
      if (drag) drop({type:'pointercancel',pointerId:drag.p.id});
      clearTimeout(autoHide);
      banner.hidden=true;
    };
    label();
  }
  function chat() {
    scene.innerHTML=`<div class="demo chat">
      <button class="ask" aria-label="今天過得好嗎？開啟訊息選單" aria-expanded="false" data-no-press>今天過得好嗎？</button>
      <div class="messages" aria-live="polite"></div>
      <button class="compose" aria-label="送出今天很開心"><i>今天很開心</i><b>↑</b></button>
      <div class="chat-menu" hidden><div role="group" aria-label="訊息選單">
        <button>引用回覆</button><button>取消</button>
      </div></div>
    </div>`;
    const send=$('.compose'), ask=$('.ask'), menu=$('.chat-menu'), messages=$('.messages'), room=$('.chat');
    const input=send.querySelector('i'), text='真好，想聽你分享！';
    let timer,press,bounce,blocked=0,quoted=false;
    function label() {
      hint(!menu.hidden?'選擇引用回覆，或點空白處收起':quoted?'點按送出，預覽引用回覆':
        M.gestures()?'長按或左滑訊息，點按送出':'點按訊息引用，或直接送出');
    }
    function showMenu(show,focus=false) {
      if (show===!menu.hidden) return;
      menu.hidden=!show;
      send.inert=show;
      ask.setAttribute('aria-expanded',String(show));
      if (show) {
        M.animate(ask,[{scale:'.98'},{scale:'1.05'}],'notification');
        M.animate(menu.firstElementChild,[{translate:'0 -9px',scale:'.85',opacity:0},{translate:'0 0',scale:'1',opacity:1}],'notification');
        if (focus) menu.querySelector('button').focus({preventScroll:true});
      } else if (focus) ask.focus({preventScroll:true});
      label();
    }
    function quote() {
      showMenu(false);
      quoted=true;
      send.querySelector('small')?.remove();
      const snippet=document.createElement('small');
      snippet.textContent=ask.textContent;
      input.before(snippet);
      send.setAttribute('aria-label','引用今天過得好嗎，送出今天很開心');
      M.animate(snippet,[{translate:'0 5px',opacity:0},{translate:'0 0',opacity:1}],'notification');
      label();
    }
    function resetQuote(){
      quoted=false;
      send.querySelector('small')?.remove();
      send.setAttribute('aria-label','送出今天很開心');
      label();
    }
    const [replyButton,cancel]=menu.querySelectorAll('button');
    replyButton.onclick=()=>{quote();send.focus({preventScroll:true});};
    cancel.onclick=()=>showMenu(false,true);
    menu.onclick=e=>{if(e.target===menu) showMenu(false,true);};
    room.onkeydown=e=>{
      if(e.key!=='Escape' || menu.hidden && !quoted) return;
      e.stopPropagation();e.preventDefault();
      if (!menu.hidden) showMenu(false,true);else resetQuote();
    };
    ask.onclick=e=>{
      if (!e.detail || performance.now()>=blocked) showMenu(menu.hidden,true);
    };
    ask.oncontextmenu=e=>{e.preventDefault();showMenu(true);};
    ask.onpointerdown=e=>{
      if (!menu.hidden || !e.isPrimary || e.button!==0 || press) return;
      const s=press={p:M.pointer(e)};
      try {ask.setPointerCapture(e.pointerId);} catch {}
      s.timer=setTimeout(()=>{
        if (press!==s) return;
        s.held=true;
        M.haptic(10);
        showMenu(true);
      },460);
    };
    ask.onpointermove=e=>{
      const s=press;
      if (!s || !s.p.move(e) || s.held) return;
      const {dx,dy}=s.p;
      if (!s.on) {
        if (Math.hypot(dx,dy)<7) return;
        clearTimeout(s.timer);
        if (!M.gestures() || dx>=0 || -dx<Math.abs(dy)) {s.held=true;return;}
        s.on=true;
        s.start=parseFloat(getComputedStyle(ask).translate)||0;
        bounce?.cancel();
      }
      s.x=M.rubber(Math.min(0,dx+s.start),64);
      ask.style.translate=s.x+'px 0';
      s.ready=dx<=-44;
      if (s.ready && !s.buzz) M.haptic();
      s.buzz=s.ready;
      ask.classList.toggle('reply-ready',s.ready);
    };
    function release(e) {
      if (!press || e && e.pointerId!==press.p.id) return;
      const s=press; press=null;
      clearTimeout(s.timer);
      if (s.held || s.on) blocked=performance.now()+330;
      if (!s.on) return;
      ask.classList.remove('reply-ready');
      ask.style.translate='';
      const vx=e?s.p.speed(e).vx:0;
      bounce=M.animate(ask,[{translate:s.x+'px 0'},{translate:'0 0'}],'refresh',
        {easing:M.easing(M.release(vx,-s.x,'refresh'))});
      if (e?.type==='pointerup' && s.ready && M.gestures()) quote();
    }
    ask.onpointercancel=ask.onpointerup=ask.onlostpointercapture=release;
    function finish() {
      clearTimeout(timer);
      if (messages.children.length>1 && messages.lastChild.textContent!==text) {
        const reply=document.createElement('span');
        reply.textContent=text;
        messages.lastChild.replaceWith(reply);
      }
      input.textContent='今天很開心';
    }
    onSettings=()=>{if (!M.gestures()) release();if (M.still()) finish();label();};
    replay=send.onclick=()=>{
      release();showMenu(false);clearTimeout(timer);
      const start=send.getBoundingClientRect();
      messages.innerHTML='<span>今天很開心</span><em aria-label="正在輸入"><i></i><i></i><i></i></em>';
      if (quoted) messages.firstChild.prepend(send.querySelector('small'));
      resetQuote();
      if (M.still()) return finish();
      input.textContent='回覆中…';
      M.flip(messages.firstChild,start);
      timer=setTimeout(()=>{
        const reply=document.createElement('span');
        messages.lastChild.replaceWith(reply);
        M.animate(reply,[{opacity:0,scale:'.7'},{opacity:1,scale:'1'}],'notification');
        let i=0;
        function type(){
          reply.textContent=text.slice(0,++i);
          if (i<text.length) timer=setTimeout(type,M.ms(65));
          else input.textContent='今天很開心';
        }
        type();
      },M.ms(650));
    };
    label();
    dispose=()=>{release();showMenu(false);resetQuote();finish();messages.replaceChildren();};
  }
  function guide() {
    scene.innerHTML=`<div class="demo guide"><div></div><b></b><button></button><button>跳過</button><i></i></div>`;
    hint('固定教學腳本，不使用 AI 或虹幣');
    const panel=$('.guide'), [image,label,next,skip,progress]=panel.children;
    const steps=[['wave','歡迎來到餘溫','開始'],['apps','點按桌面圖示','開啟聊天'],['chat','你好，餘溫！','送出'],['spark','收到你的訊息了！','再試一次']];
    let step=0;
    function show(i) {
      step=i;panel.dataset.step=String(i);
      const [img,text,action]=steps[i];
      image.innerHTML=icon(img); label.textContent=text; next.textContent=action;
      if (i===1 || i===2) next.insertAdjacentHTML('beforeend',icon('drag'));
      progress.style.transform='scaleX('+((i+1)/4)+')';
      skip.hidden=i===3; skip.style.display=skip.hidden?'none':'';
      M.animate(image,[{scale:'.55',opacity:0},{scale:'1',opacity:1}],'open');
      M.animate(label,[{translate:'0 10px',opacity:0},{translate:'0 0',opacity:1}],'page');
    }
    next.onclick=()=>show((step+1)%4);
    skip.onclick=()=>show(3);
    dispose=M.magnet(panel,'button');
    replay=()=>show(0);replay();
  }
  // Keep one non-interactive visual of the departing practice scene. Only
  // the small local mock is copied, never a WOS window or a conversation.
  const selection=document.createElement('i');
  selection.className='selection';
  selection.setAttribute('aria-hidden','true');
  let exit;
  function clearExit() {
    if (!exit) return;
    exit.animation?.cancel();
    exit.layer.remove();
    exit=null;
  }
  function select(id) {
    if (id===current) return;
    const first=!current, leaving=current;
    const full=!first && !M.still() && !F.policy.light;
    // Don't resurrect a barely visible intermediate scene at full opacity.
    // Keep the dominant outgoing scene on its original timeline. On a quick
    // reversal, swap the two opacities at the exact point of interruption.
    const alpha=full && exit ? Number(getComputedStyle(exit.layer).opacity) : 0;
    const returning=exit?.id===id && alpha>0;
    const carry=!returning && alpha>.5;
    const previous=full && !carry ? scene.firstElementChild.cloneNode(true) : null;
    const incoming=returning ? alpha : 0;
    const resume=returning ? exit.pose : null;
    if (!carry) clearExit();
    const from=full ? selection.getBoundingClientRect() : null;
    const pose=dispose();dispose=onSettings=()=>{};current=id;
    for (const b of document.querySelectorAll('[data-scene]')) {
      b.setAttribute('aria-pressed',b.dataset.scene===id);
      if (b.dataset.scene===id) {
        selection.getAnimations?.().forEach(a=>a.cancel());
        b.append(selection);
      }
    }
    if (from) M.flip(selection,from,'page');
    ({physics,desktop,system,chat,guide})[id](resume);
    if (first || carry) return;
    const easing=M.easing(0,true);
    if (previous) {
      const layer=document.createElement('div');
      layer.className='scene-out';
      layer.inert=true;
      layer.setAttribute('aria-hidden','true');
      layer.append(previous);
      scene.before(layer);
      const animation=M.animate(layer,[{opacity:1-incoming,translate:'0 '+(incoming*8)+'px'},{opacity:0,translate:'0 -8px'}],'page',{easing,fill:'forwards'});
      exit={layer,animation,id:leaving,pose};
      const done=()=>{layer.remove();if (exit?.layer===layer) exit=null;};
      if (animation) animation.finished.then(done,done);else done();
    }
    const offset=returning ? -8*(1-incoming) : 8;
    M.animate(scene,[{opacity:previous?.isConnected?incoming:.65,translate:full?'0 '+offset+'px':'0 0'},{opacity:1,translate:'0 0'}],'page',{easing});
  }
  document.addEventListener('wos:hidden',clearExit);
  addEventListener('pagehide',clearExit);
  $('nav').onclick=e=>{const b=e.target.closest('button');if(b) select(b.dataset.scene);};
  $('#replay').onclick=()=>replay();
  for (const name of ['wos:motion','warmth:motion','pageshow']) addEventListener(name,refresh);
  addEventListener('storage',e=>{ if (!e.key || e.key.endsWith('warmth.settings')) refresh(); });
  addEventListener('wos:discard',()=>dispose(),{once:true});
  document.addEventListener('wos:hidden',()=>{dialog.close();if(current!=='guide')dispose();});
  document.addEventListener('wos:shown',refresh);
  refresh();
  select('physics');
})();
