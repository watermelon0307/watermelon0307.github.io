/* Shared inbox projection only. Never put remote text into inst.state.threads,
   charOf, local search indexing, character prompts or cloud saves. */
(function () {
  'use strict';
  const L = window.WarmthLink;
  const copy = {
    'zh-Hant': ['全部','AI 角色','好友','群聊','未讀','真人','真人群','混合群','AI 群','好友與申請','好友申請','暫時無法同步','沒有這類對話'],
    'zh-Hans': ['全部','AI 角色','好友','群聊','未读','真人','真人群','混合群','AI 群','好友与申请','好友申请','暂时无法同步','没有这类对话'],
    ja: ['すべて','AI','友達','グループ','未読','友達','人のみ','人＋AI','AIチャット','友達・申請','友達申請','同期できません','会話はありません'],
    ko: ['전체','AI','친구','그룹','안 읽음','사람','친구 그룹','혼합','AI 그룹','친구 및 요청','친구 요청','동기화 실패','대화 없음'],
    en: ['All','AI','Friends','Groups','Unread','Human','People','Mixed','AI group','Friends & requests','Friend requests','Sync unavailable','No chats here']
  };
  const t = i => (copy[window.WCS?.lang()] || copy['zh-Hant'])[i];
  const keys = ['all','ai','friend','group','unread'];
  function project(r) {
    const peer = r.peer, last = r.last;
    const prefix = last?.kind === 'bot' ? 'AI · ' : last?.kind === 'system' ? '系統 · ' :
      last?.kind === 'activity' ? '聯機 · ' : last?.by ? last.by + '：' : '';
    return {
      remote: true, key: 'friend:' + r.id, id: r.id, name: peer ? peer.remark || peer.nickname : r.name,
      avatar: L.okImg(peer ? peer.avatar : r.avatar), isGroup: r.kind === 'group' || r.ai, mixed: r.ai,
      ts: Date.parse(r.at) || 0, pinned: r.pinned, unread: r.muted ? 0 : r.unread, threads: [],
      sig: last ? prefix + last.text : '尚無訊息'
    };
  }
  window.WarmthFriends = function (W, pane, paint, icon, groups) {
    let owner, rooms = [], requests = 0, offline = false, watch, heartbeat, virtual, generation = 0;
    const sc = pane.firstChild, auth = window.top.YowenID;
    // Identity protection belongs to the account. The roster subscription
    // and its presence timer belong to this visible window only.
    let authRound=0, visible=false;
    function pause(){
      generation++;
      watch?.stop();
      watch=null;
      clearInterval(heartbeat);
      heartbeat=0;
    }
    function reset(){
      ++authRound;
      pause();
      owner=null; rooms=[]; requests=0; offline=false;
      pending=shown=null;
      paint(true);
    }
    function subscribe(){
      if(!visible || watch || !owner || owner!==L.session()?.id || !W.isCurrentProfile())return;
      const run=++generation;
      const current=()=>run===generation && visible && owner===L.session()?.id && W.isCurrentProfile();
      watch=L.watchList(data=>{
        if(!current())return;
        rooms=data.rooms.map(project);
        requests=data.requests.incoming.length;
        offline=false;
        paint(false);
      },e=>{
        if(!current())return;
        offline=!['LINK_NO_PROFILE','MISSING'].includes(e.code);
        if(!offline || e.code==='AUTH'){rooms=[];requests=0;}
        paint(false);
      });
      heartbeat=setInterval(()=>{
        if(current() && !L.hidden() && rooms.length)L.rpc('status').catch(()=>{});
      },30000);
    }
    async function start(){
      const ticket=++authRound;
      try{await auth?.ready?.();}catch{
        if(ticket===authRound){reset();offline=true;paint(false);}
        return;
      }
      if(ticket!==authRound || !W.isCurrentProfile())return;
      const user=L.session()?.id;
      if(owner && owner!==user)reset();
      if(!auth || !user || auth.mode!=='supabase')return;
      L.bindInbox();
      owner=user;
      L.protect().catch(()=>{});
      pause();
      subscribe();
    }
    const host=window.top.document;
    document.addEventListener('wos:nest-closed',e=>{
      if(e.detail==='Link')watch?.now();
    });
    W.bindHost(()=>{
      host.addEventListener('yowen:logout',reset);
      host.addEventListener('yowen:authenticated',start);
      start();
      return ()=>{
        ++authRound;
        host.removeEventListener('yowen:logout',reset);
        host.removeEventListener('yowen:authenticated',start);
        pause();
      };
    });
    function merge(list) {
      return list.concat(groups(),rooms).sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned) || b.ts-a.ts);
    }
    function label(c) {
      const text = c.remote ? t(c.mixed ? 7 : c.isGroup ? 6 : 5) : c.isGroup ? t(8) : 'AI';
      return '<i class="wf-type' + (c.remote ? ' human' : '') + '">' + text + '</i>';
    }
    function controls(filter) {
      const f = keys.includes(filter) ? filter : /^g:/.test(filter || '') ? '' : 'all';
      const nav = keys.map((k,i) => '<button type="button" data-wx="filter" data-f="'+k+'" aria-pressed="'+(k===f)+'">'+t(i)+'</button>').join('');
      // 自訂分組（快捷中心）：只列有人的組；長按可以改名、換色（quick-list.js）
      const Q=window.YWQuick, groups=Q?Q.groups():[];
      const active=new Set();
      if(groups.length)for(const entry of Object.values(Q.chars()))if(entry?.grp)active.add(entry.grp);
      const own=groups.filter(g=>active.has(g[0]));
      const more = own.map(g => { const k = 'g:' + g[0], s = Q.esc(k); return '<button type="button" data-wx="filter" data-g="1" data-f="'+s+'" aria-pressed="'+(k===filter)+'"><i class="wf-gc" style="background:'+(Q.hex(g[1])||'#A9B8F0')+'"></i>'+Q.esc(g[0])+'</button>'; }).join('');
      return '<div class="wf-tabs ns" role="group" aria-label="WARMTH Friends">' + nav + more +
        '<button type="button" class="wf-add" data-wx="friends" aria-label="'+t(9)+'">'+icon+'</button></div>' +
        (requests || offline ? '<button type="button" class="wf-request" data-wx="friends" data-f="requests">'+
          (offline ? t(11) : t(10)+' · '+requests)+' ›</button>' : '');
    }
    function select(list,f) {
      if (/^g:/.test(f || '') && window.YWQuick) {
        const entries=window.YWQuick.chars(), group=f.slice(2);
        return list.filter(c=>c.chId && entries[c.chId]?.grp===group);
      }
      if (f==='unread') return list.filter(c=>c.unread);
      if (f==='group') return list.filter(c=>c.isGroup);
      if (f==='ai') return list.filter(c=>!c.remote && !c.isGroup);
      if (f==='friend') return list.filter(c=>c.remote && !c.isGroup);
      return list;
    }
    // Fixed row boxes only for long lists. Short lists keep the chosen skin's own sizing.
    let pending=null, shown=null;
    function rows(list,row) {
      pending=virtual=null;
      if (!list.length) return '<p class="wf-none">'+t(12)+'</p>';
      if (list.length<=32) {
        const parts=list.map(row);
        const html=parts.join('');
        pending={html,parts,keys:list.map(c=>c.key)};
        return html;
      }
      virtual = {list,row};
      return '<div class="wf-window" style="height:'+list.length*80+'px"></div>';
    }
    // Reconcile short lists only when the rest of the skin is identical.
    // Compare freshly rendered strings, not decorated DOM (swipe actions,
    // translated labels, avatar frames and local object URLs live there).
    function patch(body,html,force) {
      const current=pending, prev=shown;
      pending=shown=null;
      if(!current)return false;
      const {parts,keys}=current;
      const at=html.indexOf(current.html);
      if(at<0 || new Set(keys).size!==keys.length)return false;
      const head=html.slice(0,at), tail=html.slice(at+current.html.length);
      const profile=W.draftOwner?.();
      shown={parts,keys,head,tail,profile,owner};
      if(force || !prev || head!==prev.head || tail!==prev.tail ||
         prev.profile!==profile || prev.owner!==owner || !W.isCurrentProfile())return false;
      const box=body.querySelector('.cs-list,.wx-rows,.wxt-list,.lq-list');
      if(!box || box.children.length!==prev.keys.length)return false;
      const old=new Map(), next=[], added=[];
      for(let i=0;i<prev.keys.length;i++){
        const el=box.children[i];
        if(el.dataset.k!==prev.keys[i] || el.dataset.wx!=='open')return false;
        old.set(prev.parts[i],el);
      }
      // Validate every new button before touching the live list.
      const template=document.createElement('template');
      for(let i=0;i<keys.length;i++){
        let el=old.get(parts[i]);
        if(el)old.delete(parts[i]);
        else{
          template.innerHTML=parts[i];
          el=template.content.firstElementChild;
          if(template.content.childElementCount!==1 || el.dataset.k!==keys[i] ||
             !el.matches('button[data-wx="open"]'))return false;
          added.push(el);
        }
        next.push(el);
      }
      for(const el of old.values())el.remove();
      let cursor=box.firstElementChild;
      for(const el of next){
        if(el!==cursor)box.insertBefore(el,cursor);
        else cursor=el.nextElementSibling;
      }
      return added;
    }
    // Reuse overlapping rows as the viewport moves. A scroll by one
    // conversation should create one row, preserving pointer capture,
    // focus and already decoded avatars on the remaining buttons.
    let frame=0;
    function draw(force) {
      // A paint with the same HTML skipped patch(). Release that draft too.
      if(force)pending=null;
      if(frame){cancelAnimationFrame(frame);frame=0;}
      if(!visible || !virtual)return;
      const box=sc.querySelector('.wf-window');
      if(!box || !sc.offsetHeight)return;
      const {list,row}=virtual, bounds=sc.getBoundingClientRect();
      const scale=bounds.height/sc.offsetHeight || 1;
      const y=(bounds.top-box.getBoundingClientRect().top)/scale;
      const start=Math.max(0,Math.floor(y/80)-5);
      const end=Math.min(list.length,start+Math.ceil(sc.clientHeight/80)+12);
      const old=box.warmthSlots||new Map();
      if(!force && box.firstIndex===start && box.endIndex===end)return;
      const next=new Map(), focused=document.activeElement;
      const focus=box.contains(focused) ? focused.closest('.wf-slot')?.roomKey : null;
      const append=i=>{
        const item=list[i], key=item.key;
        let el=old.get(key);
        if(!el){
          el=document.createElement('div');
          el.className='wf-slot';
          el.roomKey=key;
        }
        if(el.rowIndex!==i){
          el.rowIndex=i;
          el.style.top=i*80+'px';
        }
        if(force || el.markup===undefined){
          const html=row(item);
          if(el.markup!==html){
            el.innerHTML=html;
            el.markup=html;
          }
        }
        next.set(key,el);
      };
      // Keep at most one keyboard-focused row outside the overscan area.
      let pinned=-1;
      if(focus!=null && focused.matches(':focus-visible')){
        pinned=old.get(focus)?.rowIndex??-1;
        if(list[pinned]?.key!==focus)pinned=list.findIndex(c=>c.key===focus);
      }
      if(pinned>=0 && pinned<start)append(pinned);
      for(let i=start;i<end;i++)append(i);
      if(pinned>=end)append(pinned);
      for(const [key,el] of old)if(!next.has(key))el.remove();
      let cursor=box.firstElementChild;
      for(const el of next.values()){
        if(el!==cursor)box.insertBefore(el,cursor);
        else cursor=el.nextElementSibling;
      }
      box.firstIndex=start;
      box.endIndex=end;
      box.warmthSlots=next;
      if(focus!=null && document.activeElement!==focused){
        next.get(focus)?.querySelector('[data-wx="open"]')?.focus({preventScroll:true});
      }
    }
    function schedule(){
      if(!visible || !virtual || frame)return;
      frame=requestAnimationFrame(()=>{frame=0;draw(false);});
    }
    W.onVisibility(show=>{
      visible=show;
      if(!show){cancelAnimationFrame(frame);frame=0;pause();}
      else{subscribe();schedule();}
    });
    window.addEventListener('resize',schedule);
    sc.addEventListener('scroll',schedule,{passive:true});
    return {merge,label,controls,select,rows,draw,patch,
      count:()=>requests+rooms.concat(groups()).reduce((n,r)=>n+r.unread,0),
      open(key,view) {
        const r = rooms.find(c=>c.key===key);
        if (r) W.openNested('Link','#room='+r.id);
        else if (!key) W.openNested('Link',view==='requests'?'#requests':view==='code'?'#qr':'#friends');
        else return false;
        return true;
      }
    };
  };
})();
