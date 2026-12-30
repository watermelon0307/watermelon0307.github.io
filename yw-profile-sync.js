/* 帳號的基本資料跟著帳號走（window.YWProfile）
   問題：剛註冊、在這台填好「我的資料」（名字、暱稱、生日…），換一個瀏覽器登入同一個帳號，又要從頭填一次——
   因為這些資料只存在那個瀏覽器裡（App 的本機資料庫），帳號本身什麼都沒記。
   做法：填好（onboarded）之後，把一小份基本資料寫進 Supabase 帳號的 user_metadata.warmth_profile；
   在新的瀏覽器登入、本機還沒填過時，先去帳號拿這一份帶進來，就不用再填一次。
   - 只同步主身分（小號各自的資料不寫進帳號，跟小號的隔離規則一致）
   - 只放小欄位（名字、暱稱、性別、生日、作息、自我介紹、顯示偏好），頭像、背景、聊天紀錄這些大的不放
     （user_metadata 會跟著登入憑證一起傳，不能放大東西）；角色和聊天要換裝置，用「雲端存檔」
   - 沒登入、沒網路、帳號裡沒有資料：什麼都不做，照原本的流程填
   index.app.js 用到兩個地方：開機讀資料時（還沒填過 → pull）、存「我的資料」時（push）。 */
(function () {
  'use strict';
  var W = window;
  if (W.YWProfile) return;
  var cfg = W.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var KEY = String(cfg.supabasePublishableKey || cfg.supabaseAnonKey || '');
  var FIELDS = ['name', 'nickname', 'gender', 'birthday', 'sleepStart', 'sleepEnd', 'about', 'darkMode', 'skin', 'world', 'chatStyle', 'speechStyle', 'autoRhythm'];
  var SIG = 'warmth.acct.profileSig';

  function pick(u) {
    var o = {};
    FIELDS.forEach(function (k) {
      var v = u && u[k];
      if (v === undefined || v === null || v === '') return;
      if (typeof v === 'string') { if (v.length <= 600) o[k] = v; }
      else if (typeof v === 'boolean' || typeof v === 'number') o[k] = v;
    });
    return o;
  }
  // 只保留已確認的小欄位。工作綁定排程時的主身分，不能在取到
  // 登入憑證時重新決定要把誰的編輯送往哪個帳號。
  let active;
  function owner() {
    try {
      const idn=W.YWIdn, session=W.YowenID?.session?.()?.id;
      if (idn?.scope || idn?.isCurrent?.()===false || W.ywLock?.writable?.()===false) return '';
      if (idn && typeof idn.account==='string') {
        if (!idn.account || (session && session!==idn.account)) return '';
        return idn.account;
      }
      return session || '';
    } catch { return ''; }
  }
  function reset() {
    const previous=active;
    active=null;
    if (!previous) return;
    clearTimeout(previous.timer);
    previous.next=null;
    previous.read?.controller.abort();
    previous.write?.controller.abort();
  }
  for (const event of ['yowen:logout','yw:owner-leaving','yw:writer-paused','yw:guest-changed'])
    document.addEventListener(event,reset);
  function channel() {
    const id=owner();
    if (active && active.id!==id) reset();
    if (!id) return null;
    if (!active) active={id,confirmed:null,version:0};
    return active;
  }
  function current(ch) { return ch===active && ch.id===owner(); }

  // 舊版會把姓名、生日和自我介紹再抄一份到比對用快取。改存含帳號
  // 的摘要。沒有 Web Crypto 時只在這個頁面內比對，不寫入原文。
  function cached() {
    try { return localStorage.getItem(SIG)||''; } catch { return ''; }
  }
  function forget(ch) {
    if (!current(ch)) return;
    ch.confirmed=null;
    try { localStorage.removeItem(SIG); } catch { /* 快取不可用 */ }
  }
  async function digest(ch,sig) {
    try {
      const bytes=new TextEncoder().encode(JSON.stringify([ch.id,sig]));
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      return 'v2:'+Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');
    } catch { return ''; }
  }
  function confirm(ch,sig) {
    if (!current(ch)) return;
    ch.confirmed=sig;
    digest(ch,sig).then(value=>{
      if (!current(ch) || ch.confirmed!==sig) return;
      try {
        if (value) localStorage.setItem(SIG,value);
        else localStorage.removeItem(SIG);
      } catch { /* 僅留在記憶體 */ }
    });
  }

  async function request(ch,job,body) {
    if (!SB || !KEY || !W.fetch) return null;
    const controller=job.controller, signal=controller.signal;
    const valid=()=>!signal.aborted && current(ch) && W.YowenID?.session?.()?.id===ch.id;
    let waiting;
    const deadline=setTimeout(()=>controller.abort(),body?15000:6000);
    const cancelled=new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}));
    async function send() {
      // 開機時登入模組可能還在還原本機工作階段。
      for (let n=0;!W.YowenID && n<40 && !signal.aborted;n++)
        await new Promise(resolve=>{ waiting=setTimeout(resolve,100); });
      const auth=W.YowenID;
      if (!auth?.accessToken || signal.aborted) return null;
      await auth.ready?.();
      if (!valid()) return null;
      const token=await auth.accessToken({profileOwner:ch.id});
      if (!token || !valid()) return null;
      const response=await W.fetch(SB+'/auth/v1/user',{
        method:body?'PUT':'GET', signal, cache:'no-store', redirect:'error',
        headers:{apikey:KEY,authorization:'Bearer '+token,'content-type':'application/json'},
        body:body?JSON.stringify(body):undefined
      });
      if (!valid() || !response.ok) return null;
      const user=await response.json();
      return valid() && user?.id===ch.id ? user : null;
    }
    try { return await Promise.race([send(),cancelled]); }
    catch { return null; }
    finally { clearTimeout(deadline); clearTimeout(waiting); }
  }

  // 同一主身分開機只讀取一次。只共用尚未結束的工作，不向呼叫者
  // 共用同一個物件。使用者編輯後，先前請求的結果不再有效。
  async function pull() {
    const ch=channel();
    if (!ch || ch.write || ch.next) return null;
    const version=ch.version;
    if (!ch.read) {
      const job=ch.read={controller:new AbortController()};
      job.promise=request(ch,job).then(user=>{
        const p=user?.user_metadata?.warmth_profile;
        if (!current(ch) || version!==ch.version || !p?.onboarded) return null;
        const o=pick(p);
        if (!o.name && !o.nickname) return null;
        confirm(ch,JSON.stringify(o));
        return o;
      }).finally(()=>{ if (ch.read===job) ch.read=null; });
    }
    const result=await ch.read.promise;
    return result && current(ch) && ch.version===version ? {...result} : null;
  }

  async function drain(ch) {
    if (!current(ch) || ch.write || !ch.next?.ready) return;
    const job=ch.next;
    ch.next=null;
    if (job.sig===ch.confirmed) return;
    ch.write=job;
    try {
      const old=cached();
      if (ch.confirmed===null && old.startsWith('v2:')) {
        const hash=await digest(ch,job.sig);
        if (!current(ch) || ch.next) return;
        if (hash===old) { ch.confirmed=job.sig; return; }
      }
      // 寫入中斷時不假設伺服器一定還是舊值。
      forget(ch);
      const p=job.value, data={warmth_profile:{...p,onboarded:true,v:1,at:Date.now()}};
      if (p.nickname || p.name) data.nick=p.nickname||p.name;
      if (await request(ch,job,{data})) confirm(ch,job.sig);
    } finally {
      ch.write=null;
      if (current(ch)) drain(ch);
    }
  }
  function push(user) {
    const ch=channel();
    if (!ch || !user?.onboarded) return;
    const value=pick(user), sig=JSON.stringify(value);
    ch.version++;
    ch.read?.controller.abort();
    clearTimeout(ch.timer);
    ch.next=null;
    // 改完又改回原值仍須取消先前的計時器。已送出的寫入若還沒
    // 結束，則等到它確認之後，再判斷是否需要送最後一次變更。
    if (!ch.write && sig===ch.confirmed) return;
    const job=ch.next={value,sig,controller:new AbortController()};
    ch.timer=setTimeout(()=>{
      if (ch.next!==job) return;
      job.ready=true;
      drain(ch);
    },1500);
  }

  W.YWProfile = { pull: pull, push: push, fields: FIELDS.slice() };
})();
