/* 我的 App（APP 工坊做出來的小程式）：存放、匯出格式、沙盒執行。window.YWApps
 * 存在這台裝置的 localStorage（鍵都以 warmth. 開頭，雲端存檔 yw-cloud-save.js 會一起帶走）：
 *   warmth.myapps             清單 { v:1, list:[{ id, name, emoji, color, icon(PNG data URL), ver, author, desc, home, at, made }] }
 *   warmth.myapp.<id>          程式本體 { html, q(最後一次的描述), hist:[{ html, q, at }]（前幾版，最多 3 份） }
 *   warmth.myapp.data.<id>     這個 App 自己存的資料（App 裡的 localStorage 會轉存到這裡）
 * 執行：一律放進 sandbox="allow-scripts" 的 iframe（沒有同源、不能開新視窗、不能送表單、不能跳走外層），
 *   而且在文件最前面加 CSP：不能連網（connect-src、img-src、font-src… 都只允許內嵌的 data:）。
 *   App 用 localStorage 時其實是外層代存；外層只認自己開的那個 iframe 送來的訊息。
 * 匯出格式（給之後的「應用市場」）：{ schema:'warmth.app', schemaVersion:1, name, icon:{ emoji, color, png }, version, html, author, description, createdAt, updatedAt } */
(function () {
  'use strict';
  if (window.YWApps) return;
  var IDX = 'warmth.myapps', BODY = 'warmth.myapp.', DATA = 'warmth.myapp.data.';
  var MAX_APPS = 40, MAX_HTML = 150000, MAX_DATA = 262144, MAX_VAL = 65536;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } }
  function parse(t, d) { try { var v = JSON.parse(t); return v == null ? d : v; } catch (e) { return d; } }
  function uid() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n); }
  function okId(id) { return typeof id === 'string' && /^[a-z0-9]{4,24}$/i.test(id); }
  function okColor(c) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toUpperCase() : '#8FB8FF'; }
  function okPng(u) { return typeof u === 'string' && /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(u) && u.length < 60000 ? u : ''; }
  function emit() { try { window.dispatchEvent(new CustomEvent('yw-myapps')); } catch (e) { /* 略過 */ } }

  // ---------- 清單 ----------
  function list() {
    var o = parse(lsGet(IDX), null), a = o && Array.isArray(o.list) ? o.list : [];
    return a.filter(function (m) { return m && okId(m.id) && typeof m.name === 'string'; });
  }
  function saveList(a) { return lsSet(IDX, JSON.stringify({ v: 1, list: a.slice(0, MAX_APPS) })); }
  function meta(id) { var a = list(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function body(id) { var b = okId(id) ? parse(lsGet(BODY + id), null) : null; return b && typeof b.html === 'string' ? b : null; }
  function get(id) {
    var m=meta(id), b=m&&body(id);
    if(!m||!b||!!m.sdk!==!!b.sdk||m.pin!==b.pin)return null;
    return Object.assign({},m,{html:b.html,q:b.q||'',hist:Array.isArray(b.hist)?b.hist:[]});
  }

  // 存一個 App（新的或改版）：app＝{ id?, name, emoji, color, icon?, html, q?, author?, desc?, home? }
  function save(app, managed) {
    var html = String(app.html || '');
    if (!html.trim()) return { ok: false, msg: '還沒有程式可以存' };
    if (html.length > MAX_HTML) return { ok: false, msg: '這個 App 太大了（超過 150 KB），請 AI 精簡一點' };
    var a = list(), id = okId(app.id) ? app.id : uid(), old = null, i;
    for (i = 0; i < a.length; i++) if (a[i].id === id) { old = a[i]; break; }
    if (!old && a.length >= MAX_APPS) return { ok: false, msg: '最多存 ' + MAX_APPS + ' 個 App，先刪掉幾個不用的' };
    var prev = body(id), hist = prev && Array.isArray(prev.hist) ? prev.hist.slice() : [];
    if ((old && old.sdk || prev && prev.sdk) && !managed) return { ok: false, msg: '請到開發者控制台升級 SDK 應用' };
    if (prev && prev.html && prev.html !== html) hist.unshift({ html: prev.html, q: prev.q || '', at: Date.now() });
    var emoji = clean(app.emoji, 8) || '✨', color = okColor(app.color);
    var m = {
      id: id, name: clean(app.name, 16) || '我的 App', emoji: emoji, color: color,
      icon: okPng(app.icon) || icon(emoji, color), ver: old ? (old.ver || 1) + (prev && prev.html !== html ? 1 : 0) : 1,
      author: clean(app.author != null ? app.author : (old && old.author) || '我', 24), desc: clean(app.desc != null ? app.desc : (old && old.desc) || '', 80),
      home: app.home != null ? !!app.home : !!(old && old.home), at: Date.now(), made: (old && old.made) || Date.now()
    };
    var b = { html: html, q: clean(app.q != null ? app.q : (prev && prev.q) || '', 400), hist: [] };
    if (managed) {
      b.sdk = m.sdk = managed.sdk;
      b.pin = m.pin = managed.pin;
      if(managed.seal) b.seal = m.seal = managed.seal;
      if(managed.history?.length)m.handoffs=managed.history;
      // A rollback would resurrect unreviewed code. Old exports can
      // be inspected as text but must be versioned again to execute.
      hist = [];
    }
    var before = lsGet(BODY+id);
    for (i = 0; i < hist.length && b.hist.length < 3; i++) { b.hist.push(hist[i]); if (JSON.stringify(b).length > MAX_HTML * 3) { b.hist.pop(); break; } }
    if (!lsSet(BODY + id, JSON.stringify(b))) { b.hist = []; if (!lsSet(BODY + id, JSON.stringify(b))) return { ok: false, msg: '裝置空間不夠，存不下這個 App' }; }
    if (old) a[i = a.indexOf(old)] = m; else a.unshift(m);
    if (!saveList(a)) {
      if (before==null) lsDel(BODY+id); else lsSet(BODY+id,before);
      return { ok: false, msg: '裝置空間不夠，存不下清單' };
    }
    emit();
    return { ok: true, id: id, app: m };
  }
  async function installSDK(raw, pin, previous, current, release=null, history=[], approveTransfer=false) {
    const kit=window.YWDevKit, pkg=kit.normalize(raw), owner=window.WOS?.draftOwner?.();
    const source=release&&list().find(m=>m.sdk?.id===pkg.sdk.id);
    const prior=source?.seal?{pkg:kit.stored(source,body(source.id)),seal:source.seal,history:source.handoffs}:null;
    const checked=release?await window.YWRelease.handoff.authorize(pkg,release,history,prior):null;
    const seal=checked?.seal||null;
    if(prior&&prior.seal.key!==seal.key)kit.check(approveTransfer===true,'source_conflict',409);
    const actual=await kit.digest(pkg);
    kit.check(actual===pin,'changed',409);
    const commit=()=>{
      kit.check((!current||current()) && window.WOS?.isCurrentProfile() && owner===window.WOS.draftOwner() && window.top.ywLock?.writable?.()!==false,'profile_changed',409);
      const all=list(), matches=all.filter(m=>m.sdk?.id===pkg.sdk.id), old=matches[0];
      kit.check(matches.length<=1 && (old?.pin||'')===previous,'changed',409);
      if(old) {
        const last=kit.stored(old,body(old.id));
        if(prior){
          // No async operations between this re-read and the local write.
          // A synced replacement cannot inherit a previous review.
          kit.check(old.id===source.id&&old.seal?.signature===prior.seal.signature&&
            kit.source(old)===kit.source(source)&&JSON.stringify(old.handoffs)===JSON.stringify(prior.history)&&
            kit.serialize(last)===kit.serialize(prior.pkg),'changed',409);
        }else if(old.seal||seal)window.YWRelease.upgrade(old.seal,seal);
        kit.check(kit.compare(pkg.sdk.version,last.sdk.version)>0,'obsolete',409);
      }
      const id=old?.id||('a'+kit.random().slice(0,21));
      if(!old)kit.check(!body(id)&&!meta(id)&&lsGet(DATA+id)==null,'changed',409);
      const key=kit.pinKey(id), local=parse(lsGet(key),null);
      if(local?.id===pkg.sdk.id && local.pin!==pin)
        kit.check(kit.compare(pkg.sdk.version,local.version)>0,'obsolete',409);
      // Installing new source never silently enables it. Existing versions
      // keep their identity and home icon, but cannot reuse launch consent.
      const result=save({id,name:pkg.name,html:pkg.html,author:pkg.author,desc:pkg.description,
        emoji:pkg.icon.emoji,color:pkg.icon.color},{sdk:pkg.sdk,pin,seal,history:checked?.history});
      kit.check(result.ok,'storage',409);
      return id;
    };
    return navigator.locks?.request ? navigator.locks.request('warmth.sdk.install',commit) : commit();
  }
  function patch(id, o) {
    var a = list(), hit = false;
    a = a.map(function (m) {
      if (m.id !== id) return m;
      if (m.sdk && Object.keys(o).some(k=>k!=='home')) return m;
      hit = true; var n = Object.assign({}, m);
      if (o.name != null) n.name = clean(o.name, 16) || m.name;
      if (o.emoji != null || o.color != null) { n.emoji = clean(o.emoji != null ? o.emoji : m.emoji, 8) || m.emoji; n.color = okColor(o.color != null ? o.color : m.color); n.icon = icon(n.emoji, n.color); }
      if (o.home != null) n.home = !!o.home;
      if (o.desc != null) n.desc = clean(o.desc, 80);
      n.at = Date.now(); return n;
    });
    if (hit) { if (!saveList(a)) return false; emit(); }
    return hit;
  }
  function remove(id, pin) {
    const m=meta(id);
    if(!m || m.sdk && (!pin || pin!==m.pin)) return false;
    if(!saveList(list().filter(function (item) { return item.id !== id; })))return false;
    lsDel(BODY + id); lsDel(DATA + id);
    if(m.sdk)lsDel('warmth.local.sdk.v1.'+id);
    emit();
    return true;
  }
  // 退回上一版
  function revert(id) {
    var b = body(id), m = meta(id);
    if (!b || !m || b.sdk || m.sdk || !b.hist || !b.hist.length) return false;
    var h = b.hist[0];
    lsSet(BODY + id, JSON.stringify({ html: h.html, q: h.q || '', hist: b.hist.slice(1) }));
    patch(id, {});
    return true;
  }

  // ---------- 這個 App 自己的資料 ----------
  function data(id) { var d = parse(lsGet(DATA + id), {}); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
  function setData(id, d) { var t = JSON.stringify(d || {}); if (t.length > MAX_DATA) return false; return lsSet(DATA + id, t); }

  // ---------- 圖示：漸層方塊＋一個 emoji，畫成 PNG ----------
  function icon(emoji, color) {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'), col = okColor(color), r = parseInt(col.slice(1, 3), 16), gg = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16);
      var lin = g.createLinearGradient(0, 0, 128, 128);
      lin.addColorStop(0, 'rgb(' + Math.min(255, r + 50) + ',' + Math.min(255, gg + 50) + ',' + Math.min(255, b + 50) + ')');
      lin.addColorStop(1, 'rgb(' + Math.round(r * 0.72) + ',' + Math.round(gg * 0.72) + ',' + Math.round(b * 0.72) + ')');
      g.fillStyle = lin; g.fillRect(0, 0, 128, 128);
      var hl = g.createRadialGradient(36, 24, 4, 36, 24, 90); hl.addColorStop(0, 'rgba(255,255,255,.38)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl; g.fillRect(0, 0, 128, 128);
      g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
      g.fillStyle = '#FFFFFF'; g.fillText(String(emoji || '✨'), 64, 70);
      return c.toDataURL('image/png');
    } catch (e) { return ''; }
  }

  // ---------- 匯出／匯入（應用市場預留） ----------
  function exportObj(id) {
    var a = get(id);
    if (!a) return null;
    if (a.sdk) {
      try { return window.YWDevKit.stored(a,body(id)); } catch (_) { return null; }
    }
    return { schema: 'warmth.app', schemaVersion: 1, name: a.name, icon: { emoji: a.emoji, color: a.color, png: a.icon }, version: String(a.ver || 1), html: a.html, author: a.author || '', description: a.desc || '', createdAt: new Date(a.made || Date.now()).toISOString(), updatedAt: new Date(a.at || Date.now()).toISOString() };
  }
  function exportText(id) { var o = exportObj(id); return o ? JSON.stringify(o, null, 2) : ''; }
  function importText(t) {
    var o = parse(String(t || ''), null);
    if (!o || typeof o !== 'object' || o.schema !== 'warmth.app') return { ok: false, msg: '看不懂這個檔案：需要 schema 是 warmth.app 的 App 檔' };
    if (typeof o.html !== 'string' || !o.html.trim()) return { ok: false, msg: '檔案裡沒有程式（html）' };
    if ('sdk' in o) return { ok:false, msg:'SDK 應用請按「開發者控制台」匯入並核對版本' };
    var ic = o.icon && typeof o.icon === 'object' ? o.icon : {};
    return save({ name: o.name, emoji: ic.emoji, color: ic.color, icon: ic.png, html: o.html, author: o.author, desc: o.description, home: false });
  }

  // ---------- 沙盒 ----------
  var CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'";
  function js(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }
  // 放在 App 最前面的小程式：localStorage／sessionStorage 改成外層代存、錯誤回報、沒有對話框時的替代
  function shim(tok, d) {
    return '(function(){"use strict";var T=' + js(tok) + ',D=' + js(d || {}) + ',S={};' +
      'function send(m){m.ywApp=T;try{parent.postMessage(m,"*")}catch(e){}}' +
      'function mk(o,p){return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(o,k)?o[k]:null},' +
      'setItem:function(k,v){k=String(k);v=String(v);o[k]=v;if(p)send({t:"set",k:k,v:v})},removeItem:function(k){k=String(k);delete o[k];if(p)send({t:"del",k:k})},' +
      'clear:function(){for(var k in o)delete o[k];if(p)send({t:"clear"})},key:function(i){var a=Object.keys(o);return i<a.length?a[i]:null},get length(){return Object.keys(o).length}}}' +
      'var L=mk(D,true),SS=mk(S,false);' +
      'try{Object.defineProperty(window,"localStorage",{value:L,configurable:true})}catch(e){}' +
      'try{Object.defineProperty(window,"sessionStorage",{value:SS,configurable:true})}catch(e){}' +
      'window.appStorage=L;' +
      'function toast(t){try{var b=document.body||document.documentElement,x=document.createElement("div");x.textContent=String(t);x.setAttribute("style","position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:80%;padding:10px 16px;border-radius:14px;background:rgba(20,24,40,.92);color:#fff;font:14px/1.5 sans-serif;z-index:2147483647;box-shadow:0 8px 24px rgba(0,0,0,.3)");b.appendChild(x);setTimeout(function(){x.remove()},2600)}catch(e){}}' +
      'window.alert=function(t){toast(t)};window.confirm=function(){return true};window.prompt=function(){return null};window.open=function(){return null};' +
      'window.addEventListener("error",function(e){send({t:"err",msg:String(e.message||"程式錯誤").slice(0,200),line:e.lineno||0})});' +
      'window.addEventListener("securitypolicyviolation",function(e){send({t:"csp",uri:String(e.blockedURI||"").slice(0,120)})});' +
      'document.addEventListener("DOMContentLoaded",function(){send({t:"ready",title:String(document.title||"").slice(0,40)})});' +
      '})();';
  }
  // This function is serialized into the opaque child. The child obtains
  // a proposal-only port, not a credential, API endpoint or trusted ticket.
  function client(tok, info) {
    // Browser dialogs inside a sandbox never represent user consent.
    window.confirm=()=>false;
    const {port1:port,port2}=new MessageChannel();
    let next=0, pending;
    const granted=Object.freeze(info.permissions.slice());
    function send(cap,data) {
      return new Promise((resolve,reject)=>{
        if(!granted.includes(cap))return reject(new Error('permission_denied'));
        if(pending)return reject(new Error('busy'));
        const id=++next;
        try{port.postMessage({id,cap,data});}catch{return reject(new Error('invalid_request'));}
        const timer=setTimeout(()=>{
          if(pending?.id===id){pending=null;reject(new Error('expired'));}
        },65000);
        pending={id,resolve,reject,timer};
      });
    }
    port.onmessage=e=>{
      if(!pending||e.data?.id!==pending.id)return;
      const p=pending;pending=null;clearTimeout(p.timer);
      if(e.data.ok===true)p.resolve(Object.freeze({ok:true}));
      else p.reject(new Error(e.data.error||'denied'));
    };
    Object.defineProperty(window,'WarmthSDK',{value:Object.freeze({
      info:Object.freeze({...info,permissions:granted}),
      proposeNote:data=>send('notes.propose',data),
      proposeReminder:data=>send('agenda.propose',data)
    })});
    parent.postMessage({ywApp:tok,t:'sdk-ready'},'*',[port2]);
  }
  function srcdoc(html, tok, d, info, probe) {
    var head = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><meta name="viewport" content="width=device-width,initial-scale=1"><script>' + shim(tok, d) + (info?'('+client.toString()+')('+js(tok)+','+js(info)+');':'') +
      // 工坊預覽才有的探針（os/lab-run.js）：壓成一行，錯誤回報的行號才對得上使用者的檔案
      (!info && typeof probe === 'function' ? '(' + String(probe).replace(/\s*\n\s*/g, ' ').replace(/<\//g, '<\\/') + ')(' + js(tok) + ');' : '') + '<\/script>';
    var h = String(html || '')
      .replace(/<meta[^>]*http-equiv\s*=\s*["']?\s*(content-security-policy|refresh)[^>]*>/gi, '')
      .replace(/<base\b[^>]*>/gi, '');
    var m = h.match(/^\s*<!doctype[^>]*>/i);
    return m ? m[0] + head + h.slice(m[0].length) : '<!DOCTYPE html>' + head + h;
  }
  // 在 box 裡跑一個 App；opt＝{ id（有就把資料存起來；沒有就只存在記憶體，給預覽用）, data, onError(msg), onReady(title), onBlocked(uri), probe＋onProbe(m)（工坊預覽：在沙盒裡多放一段探針，收它回報的東西；SDK App 不放） }
  // 回傳 { frame, stop(), reload(html) }
  function run(box, html, opt) {
    opt = opt || {};
    var persist = !opt.sdk && okId(opt.id), store = persist ? data(opt.id) : Object.assign({}, opt.data || {}), tok = '', fr = null, timer = 0, port = null;
    function disconnect() { if(port){port.close();port=null;} }
    function flush() { timer = 0; if (persist && !setData(opt.id, store) && opt.onError) opt.onError('這個 App 存的資料太多了（超過 256 KB），最近的資料沒存到'); }
    function onMsg(e) {
      if (!fr || e.source !== fr.contentWindow) return;
      var m = e.data;
      if (!m || typeof m !== 'object' || m.ywApp !== tok) return;
      if (m.t === 'sdk-ready' && opt.sdk && !port && e.origin==='null' && e.ports.length===1 && opt.onChannel) {
        port=e.ports[0]; opt.onChannel(port); return;
      }
      if (opt.sdk && m.t!=='ready' && m.t!=='err' && m.t!=='csp') return;
      if (m.t === 'probe') { if (opt.probe && opt.onProbe) opt.onProbe(m); return; }
      if (m.t === 'set' && typeof m.k === 'string' && typeof m.v === 'string') { if (m.k.length > 200 || m.v.length > MAX_VAL) { if (opt.onError) opt.onError('有一筆資料太大，沒有存'); return; } store[m.k] = m.v; }
      else if (m.t === 'del' && typeof m.k === 'string') delete store[m.k];
      else if (m.t === 'clear') store = {};
      else if (m.t === 'err') { if (opt.onError) opt.onError(String(m.msg || '') + (m.line ? '（第 ' + m.line + ' 行）' : '')); return; }
      else if (m.t === 'csp') { if (opt.onBlocked) opt.onBlocked(String(m.uri || '')); return; }
      else if (m.t === 'ready') { if (opt.onReady) opt.onReady(String(m.title || '')); return; }
      else return;
      if (persist && !timer) timer = setTimeout(flush, 300);
      if (opt.onData) opt.onData(store);
    }
    function mount(h) {
      disconnect();
      tok='y'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
      if (fr) fr.remove();
      fr = document.createElement('iframe');
      fr.setAttribute('sandbox', 'allow-scripts');
      fr.setAttribute('referrerpolicy', 'no-referrer');
      const denied="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'; clipboard-read 'none'";
      fr.setAttribute('allow', denied+(opt.sdk?"; clipboard-write 'none'; display-capture 'none'; fullscreen 'none'; autoplay 'none'; accelerometer 'none'; gyroscope 'none'; midi 'none'; xr-spatial-tracking 'none'":""));
      fr.setAttribute('title', opt.title || '我的 App');
      fr.className = 'yw-app-frame';
      fr.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#fff';
      fr.srcdoc = srcdoc(h, tok, store, opt.sdk, opt.probe);
      box.appendChild(fr);
    }
    window.addEventListener('message', onMsg);
    mount(html);
    return {
      get frame() { return fr; },
      data: function () { return store; },
      ask: function (m) { if (fr && !opt.sdk && opt.probe) fr.contentWindow.postMessage(Object.assign({}, m, { ywProbe: tok }), '*'); },
      reload: function (h) { if (h != null) html = h; mount(html); },
      reset: function () { store = {}; if (persist) setData(opt.id, store); mount(html); },
      stop: function () { disconnect(); window.removeEventListener('message', onMsg); if (timer) { clearTimeout(timer); flush(); } if (fr) fr.remove(); fr = null; }
    };
  }

  window.YWApps = { list: list, meta: meta, get: get, save: function(app){return save(app);}, installSDK:installSDK, patch: patch, remove: remove, revert: revert, data: data, setData: setData, icon: icon, exportObj: exportObj, exportText: exportText, importText: importText, srcdoc: srcdoc, run: run, CSP: CSP, MAX_HTML: MAX_HTML };
})();
