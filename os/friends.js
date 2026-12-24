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
    function reset() {
      generation++;
      watch?.stop();
      clearInterval(heartbeat);
      owner = null; rooms = []; requests = 0; offline = false;
      paint(true);
    }
    async function start() {
      await auth?.ready?.();
      if (!auth || !L.session() || auth.mode !== 'supabase') return;
      if (owner && owner !== L.session().id) reset();
      L.bindInbox();
      owner = L.session().id;
      L.protect().catch(()=>{});
      const run = ++generation;
      watch?.stop();
      watch = L.watchList(data => {
        if (generation !== run) return;
        rooms = data.rooms.map(project);
        requests = data.requests.incoming.length;
        offline = false;
        paint(false);
      }, e => {
        if (generation !== run) return;
        offline = !['LINK_NO_PROFILE','MISSING'].includes(e.code);
        if (!offline || e.code === 'AUTH') { rooms = []; requests = 0; }
        paint(false);
      });
      clearInterval(heartbeat);
      heartbeat = setInterval(() => {
        if (!L.hidden() && rooms.length) L.rpc('status').catch(() => {});
      }, 30000);
    }
    const host = window.top.document;
    const closed = e => { if (e.detail === 'Link' || e.detail === 'Social') watch?.now(); };
    document.addEventListener('wos:nest-closed',closed);
    host.addEventListener('yowen:logout',reset);
    host.addEventListener('yowen:authenticated',start);
    window.addEventListener('pagehide',() => {
      host.removeEventListener('yowen:logout',reset);
      host.removeEventListener('yowen:authenticated',start);
      generation++; watch?.stop(); clearInterval(heartbeat);
    });
    start();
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
      const Q = window.YWQuick, own = Q ? Q.groups().filter(g => Object.values(Q.chars()).some(c => c && c.grp === g[0])) : [];
      const more = own.map(g => { const k = 'g:' + g[0], s = Q.esc(k); return '<button type="button" data-wx="filter" data-g="1" data-f="'+s+'" aria-pressed="'+(k===filter)+'"><i class="wf-gc" style="background:'+(Q.hex(g[1])||'#A9B8F0')+'"></i>'+Q.esc(g[0])+'</button>'; }).join('');
      return '<div class="wf-tabs ns" role="group" aria-label="WARMTH Friends">' + nav + more +
        '<button type="button" class="wf-add" data-wx="friends" aria-label="'+t(9)+'">'+icon+'</button></div>' +
        (requests || offline ? '<button type="button" class="wf-request" data-wx="friends" data-f="requests">'+
          (offline ? t(11) : t(10)+' · '+requests)+' ›</button>' : '');
    }
    function select(list,f) {
      if (/^g:/.test(f || '') && window.YWQuick) return list.filter(c=>c.chId && window.YWQuick.char(c.chId).grp === f.slice(2));
      if (f==='unread') return list.filter(c=>c.unread);
      if (f==='group') return list.filter(c=>c.isGroup);
      if (f==='ai') return list.filter(c=>!c.remote && !c.isGroup);
      if (f==='friend') return list.filter(c=>c.remote && !c.isGroup);
      return list;
    }
    // Fixed row boxes only for long lists. Short lists keep the chosen skin's own sizing.
    function rows(list,row) {
      virtual = null;
      if (!list.length) return '<p class="wf-none">'+t(12)+'</p>';
      if (list.length<=32) return list.map(row).join('');
      virtual = {list,row};
      return '<div class="wf-window" style="height:'+list.length*80+'px"></div>';
    }
    function draw(force) {
      const box = virtual && sc.querySelector('.wf-window');
      if (!box) return;
      const {list,row} = virtual;
      const scale = sc.getBoundingClientRect().height/sc.offsetHeight || 1;
      const y = (sc.getBoundingClientRect().top-box.getBoundingClientRect().top)/scale;
      const start = Math.max(0,Math.floor(y/80)-5);
      if (!force && box.dataset.start===String(start)) return;
      box.dataset.start=start;
      const html=list.slice(start,start+Math.ceil(sc.clientHeight/80)+12).map((c,i)=>
        '<div class="wf-slot" style="top:'+(start+i)*80+'px">'+row(c)+'</div>').join('');
      if (box.rendered!==html) { box.innerHTML=html; box.rendered=html; }
    }
    window.addEventListener('resize',()=>draw(true));
    sc.addEventListener('scroll',()=>draw(false),{passive:true});
    return {merge,label,controls,select,rows,draw,
      count:()=>requests+rooms.concat(groups()).reduce((n,r)=>n+r.unread,0),
      open(key,view) {
        const r = rooms.find(c=>c.key===key);
        if (r) W.openNested('Link','#room='+r.id);
        else if (!key) W.openNested('Social',view==='requests'?'#requests':view==='code'?'#scan':'');
        else return false;
        return true;
      }
    };
  };
})();
