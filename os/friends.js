/* 聊天首頁裡的真人好友：訊息列表的真人列、通訊錄整頁、長按的動作、隱藏的聊天。
   Shared inbox projection only. Never put remote text into inst.state.threads,
   charOf, local search indexing, character prompts or cloud saves.
   資料：rooms（聊天列表，link-api.js 盯著）＋ contacts（好友、標籤、狀態；先畫上次的快取，背後再更新）。
   能不能看、能不能傳都由伺服器判斷，這裡只負責畫。 */
(function () {
  'use strict';
  const L = window.WarmthLink;
  const shellNews = () => { try { return !!window.top.WarmthNews; } catch { return false; } };   // 外殼的新訊息提醒（os/social/news.mjs）在跑
  const CODES = ['zh-Hant','zh-Hans','ja','ko','en'];
  // [繁中, 簡中, 日, 韓, 英]
  const D = {
    all: ['全部','全部','すべて','전체','All'], ai: ['AI 角色','AI 角色','AI','AI','AI'], friend: ['好友','好友','友だち','친구','Friends'],
    group: ['群聊','群聊','グループ','그룹','Groups'], unread: ['未讀','未读','未読','안 읽음','Unread'],
    mixed: ['混合群','混合群','人＋AI','혼합','Mixed'], aiGroup: ['AI 群','AI 群','AIチャット','AI 그룹','AI group'],
    offline: ['暫時無法同步','暂时无法同步','同期できません','동기화 실패','Sync unavailable'], none: ['沒有這類對話','没有这类对话','会話はありません','대화 없음','No chats here'],
    wait: ['載入中…','加载中…','読み込み中…','불러오는 중…','Loading…'],
    noMsg: ['尚無訊息','暂无消息','メッセージはありません','메시지 없음','No messages yet'],
    draft: ['草稿：','草稿：','下書き：','임시 저장: ','Draft: '],
    fresh: ['新的朋友','新的朋友','新しい友だち','새 친구','New friends'], asks: ['陌生訊息','陌生消息','知らない人から','모르는 사람','Message requests'],
    groups: ['群聊','群聊','グループ','그룹 채팅','Group chats'], tags: ['好友標籤','好友标签','タグ','친구 태그','Tags'],
    stars: ['星標朋友','星标朋友','お気に入り','즐겨찾는 친구','Starred'], mine: ['我的 AI 角色','我的 AI 角色','マイ AI キャラ','내 AI 캐릭터','My AI characters'],
    buddies: ['遊戲搭子','游戏搭子','ゲーム仲間','게임 친구','Game buddies'], people: ['真人好友','真人好友','友だち','친구','Friends'],
    noPal: ['還沒有好友','还没有好友','まだ友だちがいません','아직 친구가 없어요','No friends yet'], add: ['新增好友','新增好友','友だちを追加','친구 추가','Add friend'],
    hidden: ['隱藏的聊天','隐藏的聊天','非表示のトーク','숨긴 대화','Hidden chats'], tagSec: ['標籤','标签','タグ','태그','Tags'],
    miss: ['沒有符合的結果','没有符合的结果','見つかりません','결과 없음','No results'], noHit: ['沒有符合的好友','没有符合的好友','該当する友だちはいません','해당하는 친구 없음','No matching friends'], clear: ['清除條件','清除条件','条件をクリア','조건 지우기','Clear filters'],
    played: ['一起玩過','一起玩过','一緒に遊んだ','함께 플레이','Played together'], inGroups: ['共同群聊','共同群聊','共通グループ','공통 그룹','Shared groups'], todos: ['共同待辦','共同待办','共同タスク','공동 할 일','Shared to-dos'], online: ['在線','在线','オンライン','온라인','Online'],
    find: ['搜尋好友、群聊、標籤','搜索好友、群聊、标签','友だち・グループ・タグを検索','친구·그룹·태그 검색','Search friends, groups, tags'], filter: ['篩選','筛选','絞り込み','필터','Filter'], jump: ['依字母跳到好友','按字母跳到好友','頭文字で移動','글자로 이동','Jump by letter'],
    study: ['學習中','学习中','勉強中','공부 중','Studying'], game: ['遊戲中','游戏中','ゲーム中','게임 중','Gaming'], busy: ['忙碌','忙碌','取り込み中','바쁨','Busy'], rest: ['休息','休息','休憩中','휴식','Resting'],
    work: ['工作中','工作中','仕事中','근무 중','Working'], music: ['聽歌中','听歌中','音楽を聴いています','음악 감상 중','Listening'], read: ['看書中','看书中','読書中','독서 중','Reading'], travel: ['旅行中','旅行中','旅行中','여행 중','Travelling'], custom: ['','','','',''],
    pinned: ['已置頂','已置顶','ピン留め','고정됨','Pinned'], muted: ['免打擾','免打扰','通知オフ','알림 끔','Muted']
  };
  const t = k => { const r = D[k]; return r ? r[Math.max(0,CODES.indexOf(window.WCS?.lang() || 'zh-Hant'))] : k; };
  const keys = ['all','ai','friend','group','unread'];
  const nameOf = p => p.remark || p.nick || p.nickname || '';
  const PIN = 'M9 3h6l-1 5.5 3.2 3V14H6.8v-2.5L10 8.5zM11.2 14h1.6v7h-1.6z';
  const store = {
    get(name) { try { const j = JSON.parse(localStorage.getItem('warmth.acct.social.'+name) || 'null'); return j && j.u === L.session()?.id ? j.v : null; } catch { return null; } },
    set(name,v) { try { localStorage.setItem('warmth.acct.social.'+name,JSON.stringify({u:L.session()?.id || '',t:Date.now(),v})); } catch { /* 空間不夠：不快取 */ } }
  };
  function project(r) {
    const peer = r.peer, last = r.last;
    const sys = last?.kind === 'system', prefix = last?.kind === 'bot' ? 'AI · ' : sys ? '' :
      last?.kind === 'activity' ? '一起玩 · ' : last?.by ? last.by + '：' : '';
    return {
      remote: true, key: 'friend:' + r.id, id: r.id, pid: peer?.id || '', name: peer ? peer.remark || peer.nickname : r.name, alt: peer?.nickname || '',
      avatar: L.okImg(peer ? peer.avatar : r.avatar), isGroup: r.kind === 'group' || r.ai, mixed: r.ai, n: r.n || 0,
      ts: Date.parse(r.at) || 0, pinned: r.pinned, muted: !!r.muted, unread: r.muted ? 0 : r.unread, quiet: !!r.muted && r.unread > 0, threads: [], sys,
      sig: last ? prefix + (sys ? L.tidy(last.text) : L.gist ? L.gist(last.text) : last.text) : t('noMsg')
    };
  }
  /** x：wx.js 給的 { esc, svg, avatar, I, tab(), canon(), people()（AI 角色幾位） } */
  window.WarmthFriends = function (W, pane, paint, icon, groups, x) {
    const {esc,svg,I} = x;
    let owner, rooms = [], raw = [], asks = {n:0,talk:0}, offline = false, watch, heartbeat, virtual, generation = 0;
    let book = null, loading = null, later = 0, off = null, order = null, away = {}, prefs = null, ties = null, tag = '', first = true, blank = false, asked = false;   // blank：登入了但還沒用過好友，是空的，不是載入中；asked：確認過有沒有登入了
    const S = {q:'',open:false,on:new Set()};   // 通訊錄的搜尋與篩選
    const sc = pane.firstChild, auth = window.top.YowenID;
    function reset() {
      generation++;
      watch?.stop(); off?.(); off = null; clearTimeout(later);
      clearInterval(heartbeat);
      owner = null; rooms = []; raw = []; asks = {n:0,talk:0}; offline = false; book = null; loading = null; ties = null; away = {}; prefs = null; tag = ''; first = true; blank = false; asked = true;
      S.q = ''; S.open = false; S.on.clear();
      paint(true);
    }

    // ---------- 通訊錄資料 ----------
    const friendsOf = () => book?.friends || [];
    const palOf = id => friendsOf().find(f=>f.id===id);
    /** 重新拿一次通訊錄（好友、標籤、狀態）；伺服器還沒更新就用舊的好友名單，其餘功能先收起來 */
    const NONE = ['LINK_NO_PROFILE','MISSING'];
    function load() {
      const run = generation;
      return loading ||= import('./social/share.mjs').then(m=>m.contacts()).then(c=>c,async e=>{
        if (e?.code !== 'MISSING') throw e;
        return {old:true,friends:(await L.friends()).map(f=>({...f,...(f.friend || {}),tags:[]})),tags:[],folders:[]};
      }).then(c=>{
        if (run !== generation) return;
        book = c; if (tag && !c.tags.some(g=>g.id===tag)) tag = '';
        sift(); carry(); paint(false);
      }).catch(e=>{ if (run === generation && !book && NONE.includes(e?.code)) { blank = true; paint(false); } }).finally(()=>{ if (run === generation) loading = null; });
    }
    function soon(ms) { clearTimeout(later); later = setTimeout(load,ms); }
    /** 第一次打開通訊錄或「我的」的人：這時才建立名片，不然看到的是沒有人搜得到的帳號編號，也沒有虹信號可以給人 */
    let greeted = -1;
    function greet() {
      if (!blank || greeted === generation || !['contacts','me'].includes(x.tab())) return;
      greeted = generation;
      L.ready(true).then(g=>{ if (g.state === 'ok') { blank = false; watch?.now(); return load(); } }).catch(()=>{});
    }
    const keep = () => { if (book && !book.old) store.set('contacts',book); };
    const gone = r => !!away[r.id] || !!palOf(r.pid)?.hidden;
    /** 隱藏的不進列表；數字也不算 */
    function sift() {
      rooms = raw.filter(r=>!gone(r));
      try {
        const key = 'warmth.link.badge', b = JSON.parse(localStorage.getItem(key) || 'null');
        if (b) { b.unread = rooms.reduce((n,r)=>n+r.unread,0); localStorage.setItem(key,JSON.stringify(b)); }
      } catch { /* 主畫面的數字下次再對 */ }
    }
    // 換手機、換電腦也一樣：群聊的隱藏名單放在帳號設定裡（好友的在伺服器的好友資料裡）
    function listen() {
      off = L.listen((topic,net)=>{
        if (['list','mine','sync'].includes(topic)) soon(500);
        else if (topic === 'mood') soon(x.tab()==='contacts' ? 1200 : 8000);
        void net;
      });
      const run = generation;
      import('./social/net.mjs').then(async m=>{
        if (run !== generation) return;
        prefs = m.prefs; const read = ()=>{ if (run !== generation) return; away = prefs.peek('rooms.hidden',{}) || {}; sift(); paint(false); };
        const stop = prefs.on('rooms.hidden',read), quit = prefs.on('draft:',()=>{ if (run === generation) paint(false); }), prev = off; off = ()=>{ prev?.(); stop(); quit(); };
        await prefs.get('rooms.hidden',{}); read();
      }).catch(()=>{});
      import('./social/order.mjs').then(m=>{ order = m; if (x.tab()==='contacts') paint(false); }).catch(()=>{});
    }
    /** 以前寫在這台裝置的狀態，搬到帳號上一次 */
    function carry() {
      if (!book || book.old) return;
      let s = ''; try { s = localStorage.getItem('warmth.wx.status') || ''; } catch { return; }
      if (!s) return;
      const done = ()=>{ try { localStorage.removeItem('warmth.wx.status'); } catch { /* 下次再清 */ } };
      if (book.me?.mood) return done();
      L.rpc('mood',{p_mood:{key:'custom',text:s,emoji:''}}).then(m=>{ if (book?.me) { book.me.mood = m; keep(); paint(false); } done(); }).catch(()=>{});
    }

    const last = fn=>import('./social/last.mjs').then(m=>fn(m.last)).catch(()=>null);
    /** 還不知道有沒有聊天（正在連、或連不上又沒留過）：先不說「還很安靜」 */
    const unsure = ()=>!asked || (auth?.mode === 'supabase' && !!L.session() && first && !blank);
    async function start() {
      await auth?.ready?.();
      const none = !asked; asked = true;
      if (!auth || !L.session() || auth.mode !== 'supabase') { if (none) paint(false); return; }
      if (owner && owner !== L.session().id) reset();
      L.bindInbox();
      owner = L.session().id;
      L.protect().catch(()=>{});
      const run = ++generation;
      watch?.stop(); off?.();
      book = store.get('contacts'); away = store.get('prefs')?.['rooms.hidden']?.v || {};
      listen();
      if (!book) load();
      // 上次的聊天列表先畫出來，沒有網路也看得到；伺服器回來就換掉（os/social/last.mjs）
      last(x=>x.rooms()).then(old=>{ if (generation === run && first && !raw.length && old?.length) { raw = old.map(project); sift(); paint(false); } });
      watch = L.watchList(async data => {
        if (generation !== run) return;
        last(x=>x.keepRooms(data.rooms));
        // 第一次在這台裝置打開：先知道哪些聊天隱藏了才畫，不會閃出來
        if (!book) await Promise.race([load(),new Promise(ok=>setTimeout(ok,4000))]);
        if (generation !== run) return;
        raw = data.rooms.map(project); sift();
        if (!shellNews()) import('./social/rings.mjs').then(m => m.heard(data.rooms)).catch(() => {});   // 專屬鈴聲（好友組）：免打擾、特別關注、隱藏由 heard() 判斷。外殼的 news.mjs 在跑就由它響
        const strangers = data.requests.strangers?.length || 0;
        asks = {n:data.requests.incoming.length,talk:strangers};
        offline = blank = false;
        paint(false);
        if (first) { first = false; (window.requestIdleCallback || (f=>setTimeout(f,800)))(()=>{ if (generation === run) load(); }); }
      }, e => {
        if (generation !== run) return;
        offline = !NONE.includes(e.code); blank = !offline;
        if (!offline || e.code === 'AUTH') { raw = []; rooms = []; asks = {n:0,talk:0}; }
        paint(false);
      });
      clearInterval(heartbeat);
      heartbeat = setInterval(() => {
        if (!L.hidden() && raw.length) L.rpc('status').catch(() => {});
      }, 30000);
    }
    const host = window.top.document;
    const closed = e => {
      if (!['Link','Social','Profile'].includes(e.detail)) return;
      watch?.now();
      if (owner) { book = store.get('contacts') || book; away = store.get('prefs')?.['rooms.hidden']?.v || {}; ties = null; sift(); paint(false); soon(300); }
    };
    document.addEventListener('wos:nest-closed',closed);
    host.addEventListener('yowen:logout',reset);
    host.addEventListener('yowen:authenticated',start);
    window.addEventListener('pagehide',() => {
      host.removeEventListener('yowen:logout',reset);
      host.removeEventListener('yowen:authenticated',start);
      generation++; watch?.stop(); off?.(); clearInterval(heartbeat); clearTimeout(later);
    });
    start();

    // ---------- 頭像與狀態 ----------
    const TONE = seed => { let n = 0; for (const c of String(seed)) n = (n*31+c.codePointAt(0))>>>0; return n%8; };
    /** 真人的頭像：不帶名字比對（跟角色同名也不會戴錯頭像框），沒有照片就用名字第一個字 */
    function face(p,cls,o) {
      const src = L.okImg(p.avatar), label = p.name || nameOf(p), dot = o?.dot;
      return '<span class="av wf-av t'+TONE(p.pid || p.id || label)+(o?.group || p.isGroup ? ' wf-sq' : '')+' '+(cls || 'sm')+'" data-pid="'+esc(p.pid || (p.isGroup ? '' : p.id) || '')+'" data-no-hans>'+
        (src ? '<img loading="lazy" alt="" src="'+esc(src)+'">' : p.isGroup || o?.group ? svg(I.people) : esc((Array.from(label).find(c => /[^\p{Cc}\p{Cf}\p{M}\p{Z}]/u.test(c)) || '？').toUpperCase()))+
        (dot ? '<i class="wf-dot '+dot+'"></i>' : '')+'</span>';
    }
    const moodText = m => m ? [m.emoji,m.text || t(m.key)].filter(Boolean).join(' ') : '';
    const dotOf = p => ({online:'on',busy:'busy',away:'away'})[p?.online] || '';

    // ---------- 訊息列表 ----------
    function merge(list,all) {
      return list.concat(groups(),(all ? raw : rooms).map(drafted)).sort((a,b) => Number(!!b.pinned)-Number(!!a.pinned) || b.ts-a.ts);
    }
    // 還沒送出的草稿（聊天室存在 prefs 'draft:<聊天室>'，換裝置也看得到）
    const draftOf = r => prefs?.peek('draft:'+r.id)?.t || '';
    const drafted = r => draftOf(r) ? {...r,sig:t('draft')+draftOf(r).replace(/\s+/g,' ').slice(0,60)} : r;
    // 只有 AI 會標出來；真人就是名字，不再貼「真人」
    function label(c) {
      const text = c.remote ? (c.mixed ? t('mixed') : '') : c.isGroup ? t('aiGroup') : 'AI';
      return text ? '<i class="wf-type">'+text+'</i>' : '';
    }
    /** 名字後面的小圖示：免打擾（置頂的在右上角，wx-manage.js 畫） */
    const marks = c => c.muted ? '<i class="wf-mute" role="img" aria-label="'+t('muted')+'">'+svg(I.mute)+'</i>' : '';
    /** 免打擾時有新訊息：一個安靜的小點，不算數字 */
    const hush = c => c.quiet ? '<i class="wf-hush" role="img" aria-label="'+t('unread')+'"></i>' : '';
    function controls(filter) {
      const f = keys.includes(filter) ? filter : 'all', tags = book?.tags || [];
      const nav = keys.map(k => '<button type="button" data-wx="filter" data-f="'+k+'" aria-pressed="'+(k===f)+'">'+t(k)+'</button>').join('');
      return '<div class="wf-tabs ns" role="group" aria-label="'+t('filter')+'">' + nav + '</div>' +
        (f==='friend' && tags.length ? '<div class="wf-chips ns" role="group" aria-label="'+t('tags')+'">'+tags.map(g=>chip('ftag',g.id,g.name,g.id===tag)).join('')+'</div>' : '') +
        (offline ? '<p class="wf-off" role="status">'+t('offline')+'</p>' : '');
    }
    const chip = (act,f,text,on) => '<button type="button" class="wf-chip" data-wx="'+act+'" data-f="'+esc(f)+'" aria-pressed="'+!!on+'" data-no-hans>'+esc(text)+'</button>';
    function select(list,f) {
      if (f==='unread') return list.filter(c=>c.unread);
      if (f==='group') return list.filter(c=>c.isGroup);
      if (f==='ai') return list.filter(c=>!c.remote && !c.isGroup);
      if (f==='friend') return list.filter(c=>c.remote && !c.isGroup && (!tag || palOf(c.pid)?.tags?.includes(tag)));
      return list;
    }
    /** 搜尋框：好友和群聊裡說過的話（伺服器找，一個聊天室回三則）。伺服器還沒更新、離線就當沒有 */
    const hits = q => !owner || !raw.length ? Promise.resolve(null) : L.rpc('find_all',{p_query:q.slice(0,80)}).then(r=>({more:r.more,rooms:r.rooms.filter(g=>!away[g.id]).map(g=>({...g,face:raw.find(c=>c.id===g.id)}))}),()=>null);
    // Fixed row boxes only for long lists. Short lists keep the chosen skin's own sizing.
    function rows(list,row) {
      virtual = null;
      if (!list.length) return '<p class="wf-none">'+t('none')+'</p>';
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

    // ---------- 長按的動作 ----------
    const say = e => W.toast(e?.message || '沒有改成功，稍後再試');
    /** 先改畫面再送出，失敗就改回來 */
    async function room(c,patch) {
      const r = raw.find(v=>v.id===c.id); if (!r) return;
      const old = {...r};
      if ('pinned' in patch) r.pinned = patch.pinned;
      if ('muted' in patch) { r.muted = patch.muted; r.quiet = patch.muted && old.unread > 0; if (patch.muted) r.unread = 0; }
      sift(); paint(true);
      try { await L.updateRoom(c.id,patch); watch?.now(); } catch (e) { Object.assign(r,old); sift(); paint(true); throw e; }
    }
    async function pal(id,patch) {
      const f = palOf(id); if (!f) throw new Error('好友資料還沒載入，稍後再試');
      const old = {...f}; Object.assign(f,patch); keep(); sift(); paint(true);
      try { await L.rpc('friend_set',{p_friend:id,p_patch:patch}); } catch (e) { Object.assign(f,old); keep(); sift(); paint(true); throw e; }
    }
    async function hide(c) {
      if (palOf(c.pid)) await pal(c.pid,{hidden:true});   // 已經不是好友的（被刪除、被封鎖）跟群聊一樣，記在帳號設定
      else {
        if (!prefs) throw new Error('設定還沒載入，稍後再試');
        away = {...away,[c.id]:{m:c.muted}}; prefs.set('rooms.hidden',away); sift(); paint(true);
        if (!c.muted) await L.updateRoom(c.id,{muted:true});
      }
      W.toast('已隱藏，可在通訊錄最下方找回');
    }
    const find = key => raw.find(c=>c.key===key) || null;
    function actions(c) {
      const act = (text,ic,run,o) => ({label:text,icon:ic,run:()=>Promise.resolve().then(run).catch(say),valid:()=>!!find(c.key),...o}), f = c.pid && palOf(c.pid), list = [];
      list.push(act(c.pinned?'取消置頂':'置頂','↑',()=>room(c,{pinned:!c.pinned})));
      if (c.unread || c.quiet) list.push(act('標為已讀','✓',()=>seen(c)));
      list.push(act(c.muted?'開啟通知':'免打擾','☾',()=>room(c,{muted:!c.muted})));
      if (f && !book.old) {
        list.push(act(f.special?'取消特別關注':'特別關注','♡',async()=>{ await pal(c.pid,{special:!f.special}); W.toast(f.special ? '已特別關注，新訊息會優先提醒' : '已取消特別關注'); }));
        list.push(act('設定備註','✎',()=>W.openNested('Social','#remark='+c.pid)));
      }
      if (f && !book.old) list.push(act('好友資料','☺',()=>W.openNested('Social','#friend='+c.pid)));
      if (!c.pid && c.isGroup && !book?.old) list.push(act('群組資料','☺',()=>W.openNested('Social','#group='+c.id)));
      if (!book?.old) list.push(act('隱藏聊天','−',()=>hide(c)));
      if (f || (c.pid && !book)) list.push(act('刪除好友','×',async()=>{ await L.unfriend(c.pid); raw = raw.filter(r=>r.key!==c.key); if (book) { book.friends = friendsOf().filter(p=>p.id!==c.pid); keep(); } sift(); paint(true); W.toast('已刪除好友'); },
        {danger:true,confirmLabel:'刪除',confirm:'備註、標籤、紀念日、共同暱稱和你這邊的聊天記錄都會刪除，共用的小程式也不能再打開。無法復原。'}));
      return list;
    }
    async function seen(c) {
      const r = find(c.key); if (!r) return; const old = {...r}; r.unread = 0; r.quiet = false; sift(); paint(true);
      try {
        await L.read(c.id);
        watch?.now();
      } catch (e) { Object.assign(r,old); sift(); paint(true); throw e; }
    }

    // ---------- 通訊錄 ----------
    const cut = name => order ? order.initial(name) : x.initial(name);
    const lc = s => String(s == null ? '' : s).toLowerCase();
    /** 找得到的地方：備註、暱稱、共同暱稱、虹信號、標籤 */
    function matches(p,q) {
      if (!q) return true;
      return [p.remark,p.nick,p.nickname,p.handle,...(p.tags || []).map(id=>book.tags.find(g=>g.id===id)?.name)].some(s=>s && lc(s).includes(q));
    }
    function passes(p) {
      for (const k of S.on) {
        if (k === 'online') { if (!p.online) return false; }
        else if (k.startsWith('t:')) { if (!p.tags?.includes(k.slice(2))) return false; }
        else if (!ties?.[p.id]?.[{inGroups:'groups'}[k] || k]) return false;
      }
      return true;
    }
    /** 兩種畫法共用一份：餘溫的排版（cs-*）和插畫主題、玻璃（wx-*） */
    function kit() {
      const c = x.canon();
      const one = o => c
        ? '<button type="button" class="cs-row cs-fnrow cs-one"'+o.at+'><span class="cs-fi">'+svg(o.ic)+'</span><span class="cs-tx"><b class="cs-name">'+esc(o.t)+'</b></span>'+(o.v?'<span class="wf-val">'+esc(o.v)+'</span>':'')+(o.b?'<i class="cs-badge">'+(o.b>99?'99+':o.b)+'</i>':'')+'<span class="cs-chev">'+svg(I.chev)+'</span></button>'
        : '<button type="button" class="wx-row wf-one"'+o.at+'><span class="av sm wf-ic">'+svg(o.ic)+'</span><span class="tx"><b><span>'+esc(o.t)+'</span></b></span>'+(o.v?'<span class="wf-val">'+esc(o.v)+'</span>':'')+(o.b?'<span class="wx-badge">'+(o.b>99?'99+':o.b)+'</span>':'')+svg(I.chev)+'</button>';
      const who = (at,av,title,sub) => c
        ? '<button type="button" class="cs-row cs-crow"'+at+'>'+av+'<span class="cs-tx"><b class="cs-name"><bdi>'+title+'</bdi></b>'+(sub?'<span class="cs-prev">'+esc(sub)+'</span>':'')+'</span></button>'
        : '<button type="button" class="wx-row"'+at+'>'+av+'<span class="tx"><b><span><bdi>'+title+'</bdi></span></b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span></button>';
      return {
        one, who, av: c ? 'cs-av' : 'sm',
        group: h => c ? '<div class="cs-group cs-fn">'+h+'</div>' : '<div class="wx-cur wx-glass wx-newc"><div class="wx-rows">'+h+'</div></div>',
        sect: (key,title,h) => c ? '<div class="cs-cgrp" data-letter="'+key+'"><h3 class="cs-sect">'+title+'</h3><div class="cs-group">'+h+'</div></div>'
          : '<div class="wx-cgrp" data-letter="'+key+'"><h3>'+title+'</h3><div class="list wx-glass">'+h+'</div></div>'
      };
    }
    const at = (act,o) => ' data-wx="'+act+'"'+Object.entries(o || {}).map(([k,v])=>' data-'+k+'="'+esc(v)+'"').join('');
    const mark = (text,q) => { const s = String(text || ''), i = q ? lc(s).indexOf(q) : -1; return i < 0 ? esc(s) : esc(s.slice(0,i))+'<mark>'+esc(s.slice(i,i+q.length))+'</mark>'+esc(s.slice(i+q.length)); };
    function pals(K,list,q) {
      return list.map(p=>K.who(at('bk-pal',{id:p.id}),face(p,K.av,{dot:dotOf(p)}),mark(nameOf(p),q),
        moodText(p.mood) || (q && !lc(nameOf(p)).includes(q) ? [p.nickname,p.handle].find(s=>s && lc(s).includes(q)) || (p.tags || []).map(id=>book.tags.find(g=>g.id===id)?.name).find(s=>s && lc(s).includes(q)) || '' : ''))).join('');
    }
    function contacts() {
      greet();
      const K = kit(), q = lc(S.q.trim()), all = friendsOf();
      if (q || S.on.size) return found(K,q,all);
      const old = !!book?.old, stars = all.filter(p=>p.starred), inbox = asks.n;
      let h = K.group(
        K.one({at:at('bk-go',{p:'#requests'}),ic:I.adduser,t:t('fresh'),b:inbox}) +
        (asks.talk ? K.one({at:at('bk-go',{p:'#strangers'}),ic:I.dots3,t:t('asks'),b:asks.talk}) : '') +
        K.one({at:at('bk-go',{p:'#groups'}),ic:I.people,t:t('groups'),v:raw.filter(r=>r.isGroup).length+groups().length || ''}) +
        (old ? '' : K.one({at:at('bk-go',{p:'#tags'}),ic:I.tag,t:t('tags'),v:book?.tags.length || ''}) + K.one({at:at('bk-go',{p:'#stars'}),ic:I.star5,t:t('stars'),v:stars.length || ''})) +
        K.one({at:at('hub',{f:'me'}),ic:I.bot,t:t('mine'),v:x.people() || ''}) +
        (old ? '' : K.one({at:at('bk-go',{p:'#buddies'}),ic:I.game,t:t('buddies')})));
      if (!book && owner && !blank) return h+'<p class="wf-wait" role="status">'+t(offline ? 'offline' : 'wait')+'</p>';   // 還不知道有沒有好友，不說「還沒有」
      if (!all.length) return h+'<div class="wf-empty"><b>'+t('noPal')+'</b><button type="button" class="wf-go" data-wx="bk-go" data-p="#add">'+t('add')+'</button></div>';
      h += '<h2 class="wf-head">'+t('people')+'<small>'+all.length+'</small></h2>';
      if (stars.length) h += K.sect('★','<span aria-hidden="true">★ </span>'+t('stars'),pals(K,sort(stars)));
      const rest = {};
      sort(all.filter(p=>!p.starred)).forEach(p=>{ const l = cut(nameOf(p)); (rest[l] ||= []).push(p); });
      for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#') if (rest[l]) h += K.sect(l,l,pals(K,rest[l]));
      const lost = all.filter(p=>p.hidden).length+raw.filter(r=>away[r.id]).length;
      if (lost) h += '<button type="button" class="wf-lost" data-wx="bk-go" data-p="#hidden">'+t('hidden')+' '+lost+'</button>';
      return h;
    }
    const by = new Intl.Collator('zh-Hans-CN-u-co-pinyin'), sort = list => list.slice().sort((a,b)=>by.compare(nameOf(a),nameOf(b)));
    function found(K,q,all) {
      const people = sort(all.filter(p=>matches(p,q) && passes(p))), only = S.on.size > 0;
      const chats = only || !q ? [] : raw.filter(r=>r.isGroup).concat(groups()).filter(r=>lc(r.name).includes(q)), tags = only || !q ? [] : (book?.tags || []).filter(g=>lc(g.name).includes(q));
      let h = '';
      if (people.length) h += K.sect('f',t('friend')+' '+people.length,pals(K,people.slice(0,200),q));
      if (chats.length) h += K.sect('g',t('group')+' '+chats.length,chats.map(r=>K.who(at('open',{k:r.key}),r.remote ? face(r,K.av,{group:true}) : x.avatar(r.name,r.avatar,K.av),mark(r.name,q),'')).join(''));
      if (tags.length) h += K.sect('t',t('tagSec')+' '+tags.length,tags.map(g=>K.one({at:at('bk-tag',{id:g.id}),ic:I.tag,t:g.name,v:g.n || ''})).join(''));
      if (h) return h;
      return '<div class="wf-empty"><b>'+t(only ? 'noHit' : 'miss')+'</b>'+(only ? '<button type="button" class="wf-go" data-wx="bk-none">'+t('clear')+'</button>' : '')+'</div>';
    }
    /** 搜尋框下面的篩選：一起做過什麼、在線、標籤 */
    function filters() {
      if (!S.open && !S.on.size) return '';
      const list = [...['played','inGroups','todos'].filter(()=>ties !== false).map(k=>[k,t(k)]),['online',t('online')],...(book?.tags || []).map(g=>['t:'+g.id,g.name])];
      return '<div class="wf-chips wrap" role="group" aria-label="'+t('filter')+'">'+list.map(([k,n])=>chip('bk-f',k,n,S.on.has(k))).join('')+'</div>';
    }
    async function tie() {
      if (ties !== null) return;
      ties = {};
      try { ties = await L.rpc('ties'); } catch (e) { ties = e.code === 'MISSING' ? false : null; for (const k of ['played','inGroups','todos']) S.on.delete(k); }
      paint(true);
    }
    /** 右邊的字母索引：好友多才出現，搜尋時收起來 */
    function index() {
      if (S.q.trim() || S.on.size || friendsOf().length < 12) return null;
      const has = new Set(friendsOf().filter(p=>!p.starred).map(p=>cut(nameOf(p)))); if (friendsOf().some(p=>p.starred)) has.add('★');
      return ['★',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'].filter(l=>l !== '★' || has.has(l)).map(l=>[l,has.has(l)]);
    }
    /** 通訊錄裡的點按；處理掉就回 true */
    function act(a,b) {
      if (a === 'bk-go') { if (book?.old) W.openNested('Link',b.dataset.p === '#requests' ? '#requests' : '#friends'); else W.openNested('Social',b.dataset.p); }
      else if (a === 'bk-pal') {
        const id = b.dataset.id, r = raw.find(v=>v.pid===id);
        if (book?.old) { if (r) W.openNested('Link','#room='+r.id); } else W.openNested('Social','#friend='+id);
      } else if (a === 'bk-filter') { S.open = !S.open; if (!S.open) S.on.clear(); else tie(); paint(true); }
      else if (a === 'bk-f') { const k = b.dataset.f; if (!S.on.delete(k)) S.on.add(k); paint(true); }
      else if (a === 'bk-tag') { S.on.add('t:'+b.dataset.id); S.open = true; S.q = ''; tie(); paint(true); return 'q'; }
      else if (a === 'bk-none') { S.on.clear(); paint(true); }
      else if (a === 'ftag') { tag = tag === b.dataset.f ? '' : b.dataset.f; paint(true); }
      else return false;
      return true;
    }
    return {merge,label,marks,hush,face,unsure,off:()=>offline,controls,select,rows,draw,find,hits,roomOf:id=>raw.find(c=>c.pid===id) || null,actions,room,hide,contacts,filters,index,act,t,S,
      count:()=>rooms.concat(groups()).reduce((n,r)=>n+r.unread,0),
      asks:()=>asks.n+asks.talk,
      sig:()=>raw.length+'|'+rooms.map(draftOf).join('\n')+'|'+groups().map(g=>g.key+':'+g.ts+':'+g.unread+':'+(g.pinned?1:0)).join(','),
      me:()=>{ greet(); return book?.me || L.me?.() || null; }, moodText, ready:()=>!!owner && !book?.old,
      open(key,view) {
        const r = raw.find(c=>c.key===key);
        if (r) W.openNested('Link','#room='+r.id);
        else if (!key) W.openNested('Social',view==='requests'?'#requests':'#');
        else return false;
        return true;
      }
    };
  };
})();
// 真人頭像戴上 TA 穿的頭像框（os/profile/wear.mjs；載不到就是原本的頭像）
import('./profile/wear.mjs').then(m => m.wearFaces(document.body)).catch(() => {});
