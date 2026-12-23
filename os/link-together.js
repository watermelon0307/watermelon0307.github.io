"use strict";
/* 雙人活動：兩個座位、輪到誰、計時、存下來的畫都由伺服器管。 */
window.WarmthTogether = function ({L,S,el,add,svg,action,openSheet,closeSheet,fail,toast,setPanel,memName,onIncoming,media,calls,touch}) {
  const titles={voicecall:'語音通話',videocall:'視訊通話',grid:'圈圈叉叉',draw:'一起畫畫',study:'一起學習',music:'一起聽歌',video:'一起看影片'};
  /** 這個檔案畫得出來的邀請；其他型別交給 os/link/ 的擴充 */
  const knows=m=>m.kind==='activity' && !!m.meta && (m.meta.type in titles || ['casebook','studio','play'].includes(m.meta.type));
  function card(m) {
    if(m.meta?.type==='casebook'){
      const title=['第七封潮信','消失的首映','玻璃花房的雪'][m.meta.story];
      return el('button.lk-bub.lk-invite',{'data-a':'case-room','data-id':m.meta.activity},[
        el('small',{text:'真人推理'}),el('b',{text:title||'霧港調查社'}),
        el('span',{text:'查看調查'})
      ]);
    }
    if(m.meta?.type==='studio'){
      return el('button.lk-bub.lk-invite',{'data-a':'studio-room','data-id':m.meta.activity},[
        el('small',{text:'雙人創作室'}),el('b',{text:m.meta.kind==='stage'?'共同編劇':'共同寫作'}),
        el('span',{text:'查看邀請'})
      ]);
    }
    if(m.meta?.type==='play'){
      const mode=({farm:'晴田小舖',bake:'月台烘焙屋',canal:'引水花園',kitchen:'潮汐食堂'})[m.meta.mode];
      return el('button.lk-bub.lk-invite',{'data-a':'play-room','data-id':m.meta.activity},[
        el('small',{text:'雙人合作'}),el('b',{text:mode||'好友遊戲'}),
        el('span',{text:'查看房間'})
      ]);
    }
    if (m.meta.type.endsWith('call')) {
      const [say,on]=calls.note(m,m.sender===S.me?.id), video=m.meta.type==='videocall', left=121000-(Date.now()-new Date(m.at));
      if (on && left>0) setTimeout(()=>touch(m),left);   // 兩分鐘沒接就過了
      return el('button.lk-bub.lk-call'+(on?'.on':''),{'data-a':'call','data-id':m.meta.activity},[
        svg(video?'camera':'phone'),el('b',{text:titles[m.meta.type]}),el('small',{text:say})
      ]);
    }
    return el('button.lk-bub.lk-invite',{'data-a':'activity','data-id':m.meta.activity},[
      el('small',{text:'一起玩'}),el('b',{text:titles[m.meta.type]}),el('span',{text:'查看邀請'})
    ]);
  }
  async function create(kind) {
    const C=S.chat;
    if (!C?.info?.peer?.friend) return toast('請從真人好友私聊發起雙人活動');
    setPanel('');
    const args={p_room:C.id,p_type:kind,p_client_id:L.clientId()};
    async function invite(track) {
      if (C!==S.chat) return;
      const m=await L.rpc('create_activity',{...args,p_track:track||null});
      if (C!==S.chat) return;
      closeSheet();onIncoming([m],false);
      open(m.meta.activity);
    }
    const shared=kind==='music'||kind==='video';
    const tracks=C.msgs.filter(m=>!m.recalled && m.kind==='asset' && m.meta.mime.startsWith(kind==='music'?'audio/':'video/'));
    openSheet(titles[kind],[
      el('p.lk-p',{text:shared?'選擇聊天中已載入的影音。若沒有，請先用「檔案」分享 5 MB 以內的音訊或影片。':
        ({grid:'輪流落子，先連成一線就獲勝。',draw:'一人一色，共享一張畫布，可保存 300 筆。',study:'兩人一起專注 25 分鐘。'})[kind]}),
      el('div.lk-list',null,shared ? tracks.map(m=>action('邀請 · '+media.label(m.meta),()=>invite(m.id))) :
        action('建立房間並發送邀請',()=>invite()))
    ]);
  }
  function open(id) {
    const C=S.chat, me=S.me.id;
    const title=el('div.lk-room-title'), people=el('div.lk-seats'), stage=el('div.lk-stage'), actions=el('div.lk-list');
    let state,closed=false,pending=false,element,url,clock,timer,off,refresh,painting=false;
    function stop() {
      closed=true;clearInterval(clock);clearInterval(timer);clearTimeout(refresh);off?.();
      element?.pause?.();
      if (url) URL.revokeObjectURL(url);
    }
    openSheet('雙人活動',[title,people,stage,actions],{cls:'tall',onClose:stop});
    function sync() {
      if (closed || !stage.isConnected || S.chat!==C) return stop();
      if (!L.hidden()) update();
    }
    async function update(p_action='get',p_arg) {
      if (closed || pending || painting) return;
      if (p_action!=='get') pending=true;
      try {
        const data=await L.rpc('activity',{p_id:id,p_action,p_arg,p_rev:state?.rev});
        if (closed || C!==S.chat || data.rev<(state?.rev||0)) return;
        if (p_action==='leave') return closeSheet();
        if (data.rev!==state?.rev || data.phase!==state?.phase) {
          state=data;
          render();
        } else if (data.track && element && !element.paused && Math.abs(element.currentTime-data.elapsed)>1.5) {
          element.currentTime=data.elapsed;
        }
      } catch(e) {
        if (closed) return;
        if (e.code==='LINK_FORBIDDEN' && p_action==='get') closeSheet();
        if (p_action!=='get'||!state) fail(e);
        if (p_action!=='get') refresh=setTimeout(sync,150);
      } finally {if (p_action!=='get') pending=false;}
    }
    function render() {
      const s=state,host=s.host===me,joined=s.players.includes(me),done=s.phase==='done';
      title.replaceChildren(el('b',{text:titles[s.kind]}));
      people.replaceChildren(...s.players.map(p=>el('div',null,[
        el('b',{text:p===me?'我':memName(p)}),el('small',{text:(p===s.host?'房主':'好友')+' · '+(s.ready.includes(p)?'已準備':'未準備')})
      ])));
      actions.replaceChildren();
      function btn(label,cmd) { add(actions,action(label,()=>update(cmd))); }
      if (done) {
        title.append(el('small',{text:s.winner?(s.winner===me?'你贏了':'對方獲勝'):'活動已結束'}));
        element?.pause?.();clearInterval(clock);
      } else if (!joined) btn('接受邀請並加入','join');
      else {
        if (s.phase==='lobby') {
          if (s.ready.includes(me)) btn('取消準備','unready');else btn('準備','ready');
          if (host && s.ready.length===2) btn('開始活動','start');
        }
        if (host && s.players.length===2) btn('轉移房主','transfer');
        if (s.phase==='playing' && host && s.track) btn(s.started_at?'同步暫停':'繼續播放',s.started_at?'pause':'resume');
        if (host) btn('結束活動','finish');
        btn(s.phase==='playing'?'退出並結束雙人活動':'退出房間','leave');
      }
      if (s.phase==='lobby') {
        stage.textContent=s.players.length<2?'等待好友加入':'兩人準備後由房主開始';
        return;
      }
      if (s.kind==='grid') {
        const board=el('div.lk-board');
        stage.replaceChildren(board);
        for(const [i,cell] of Array.from(s.board).entries()) {
          const b=el('button',{'aria-label':'第 '+(i+1)+' 格',text:cell==='.'?'':cell});
          b.disabled=done||s.turn_id!==me||cell!=='.';
          b.onclick=()=>update('move',{cell:i+1});
          add(board,b);
        }
        if (!done) add(stage,s.turn_id===me?'輪到你了':'等待好友落子');
      } else if (s.kind==='draw') {
        if (!element) {
          element=el('canvas',{width:600,height:600,'aria-label':'共享畫布'});
          stage.replaceChildren(element);
          drawInput(element);
        }
        if (!painting) redraw(element,s.strokes);
      } else if (s.kind==='study') {
        clearInterval(clock);
        const end=Date.now()+(1500-s.elapsed)*1000;
        const tick=()=>{
          const n=Math.max(0,Math.ceil((end-Date.now())/1000));
          stage.textContent=done?'專注結束':Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
        };
        tick();if (!done) clock=setInterval(tick,500);
      } else if (!done && s.track) {
        if (!element) {
          element=el(s.kind==='video'?'video':'audio',{playsinline:true,controls:true});
          stage.replaceChildren(element);
          add(stage,el('p.lk-fine',{text:'若裝置阻擋自動播放，請按播放。房主可同步暫停。'}));
          media.asset(s.track).then(a=>{
            if (closed) return URL.revokeObjectURL(a.url);
            url=a.url;element.src=url;element.onloadedmetadata=()=>playback(state);
          }).catch(fail);
        } else playback(s);
      }
    }
    function playback(s) {
      if (closed || s.phase!=='playing') return;
      element.currentTime=s.elapsed;
      if (s.started_at) element.play().catch(()=>{});else element.pause();
    }
    function redraw(canvas,strokes) {
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,600,600);ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
      for (const stroke of strokes) {
        ctx.beginPath();ctx.strokeStyle=stroke.ink?'#306d9e':'#b65c70';
        for (const [x,y] of stroke.points) ctx.lineTo(x,y);
        ctx.stroke();
      }
    }
    function drawInput(canvas) {
      let stroke,pointer;
      function point(e) {
        const box=canvas.getBoundingClientRect();
        const scale=n=>Math.max(0,Math.min(600,Math.round(n*600)));
        stroke.points.push([scale((e.clientX-box.left)/box.width),scale((e.clientY-box.top)/box.height)]);
        redraw(canvas,state.strokes.concat(stroke));
      }
      canvas.onpointerdown=e=>{
        if (painting||pending||state.phase!=='playing') return;
        painting=true;pointer=e.pointerId;canvas.setPointerCapture(pointer);
        stroke={ink:state.players[0]===me,points:[]};point(e);
      };
      canvas.onpointermove=e=>{if (painting&&pointer===e.pointerId&&stroke.points.length<180) point(e);};
      canvas.onpointerup=canvas.onpointercancel=e=>{
        if (!painting||pointer!==e.pointerId) return;
        painting=false;point(e);
        update('stroke',stroke.points).then(()=>redraw(canvas,state.strokes));
      };
    }
    off=L.listen(topic=>{
      if (['sync','activity','list','room'].includes(topic)) {
        clearTimeout(refresh);refresh=setTimeout(sync,80);
      }
    });
    timer=setInterval(sync,5000);
    sync();
  }
  return {create,open,card,knows};
};
