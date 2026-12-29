/* 餘溫 WARMTH CONNECT · MCP 用戶端（window.WMCP）
   ------------------------------------------------------------------
   瀏覽器可以直連支援跨網域的服務（包括本機橋接器）。
   選用轉送時，JSON-RPC 由 Supabase 的「mcp」函式送到遠端服務。

   這個檔不做決定：要不要執行某個工具、要不要付款，是「工具權限」和「任務中心」的事。
   它只負責：記住有哪些 Server、連上去、問有哪些工具、照要求呼叫一個工具。

   存在這台裝置上（localStorage）
     warmth.connect.servers   [{ id, name, url, vaultRef, on, tools, info, at, err }]（加密後憑證另存 IndexedDB）
     warmth.connect.perms     預設只開 search、read
     warmth.connect.tasks     最近 60 筆任務（等待授權／執行中／等待確認／已完成／失敗／已取消）
     warmth.connect.log       最近 200 筆操作紀錄
     warmth.mcp.roles         每位角色、每個工具的等級 L0–L4（WMCP.role；萬物互聯和聊天裡的 TA 共用）
     warmth.mcp.chat          每位角色「在聊天裡用工具」的總開關（只記關掉的）
     warmth.mcp.mem           內建「餘溫記憶」本機 MCP 服務的開關（WMCP.MEM，預設開）
   Server 上的 memSrc／memWrite：使用者標成「記憶來源」的外部記憶服務（聊天時一起查／同步寫一份）。
   這個檔也在外殼（index.html）載入一份，給聊天裡的 os/mcp-agent.js 用。
   Server 清單、權限、紀錄會跟著雲端存檔同步。yw-cloud-save.js 在上傳前移除
   auth、網址中的 key 與 session。換裝置要重新填。使用轉送時函式會收到呼叫需要的憑證。 */
(function () {
  'use strict';
  if (window.WMCP) return;

  var keyFor=window.WMCPVault?.keyFor || function(k){return k;};
  var SK=keyFor('warmth.connect.servers'),PK=keyFor('warmth.connect.perms'),TK=keyFor('warmth.connect.tasks'),LK=keyFor('warmth.connect.log');
  var PROTO = '2025-06-18', MODERN = '2026-07-28', LEGACY = ['2025-11-25', PROTO, '2025-03-26', '2024-11-05'];
  function version(s, method) {
    return method === 'server/discover' ? MODERN : (s.info && s.info.proto) || (s.protocol === 'auto' ? LEGACY[0] : PROTO);
  }
  function modernName(method, params) {
    var v = method === 'tools/call' || method === 'prompts/get' ? params.name : method === 'resources/read' ? params.uri : undefined;
    if (v === undefined) return '';
    return encodeField(v);
  }
  function encodeField(v){
    v=String(v);
    if(v.length>2048)throw Error('協議標頭太長');
    if (/^[ -~]+$/.test(v) && v === v.trim() && !/^=\?base64\?.*\?=$/.test(v)) return v;
    return '=?base64?' + btoa(unescape(encodeURIComponent(v))) + '?=';
  }
  // 2026-07-28 Streamable HTTP: only named primitive properties may be
  // mirrored. Unknown names never become authentication or arbitrary headers.
  function mirrorDeclarations(schema) {
    var names=new Set(), out=[];
    function visit(s,path,depth){
      if(depth>32)throw Error('Schema 超出巢狀上限');
      if(!s||typeof s!=='object')return;
      if(Object.hasOwn(s,'x-mcp-header')){
        var key=s['x-mcp-header'];
        if(!path||!path.length||typeof key!=='string'||!/^[!#$%&'*+\-.^_\x60|~0-9A-Za-z]{1,96}$/.test(key)||
          names.has(key.toLowerCase())||!['string','integer','boolean'].includes(s.type)||out.length>=24)
          throw Error('無效 x-mcp-header 宣告');
        names.add(key.toLowerCase());out.push({path:path,name:key,type:s.type});
      }
      Object.entries(s.properties||{}).forEach(function(entry){visit(entry[1],path&&path.concat(entry[0]),depth+1);});
      Object.keys(s).forEach(function(k){
        if(!['properties','default','const','enum','examples'].includes(k)&&s[k]&&typeof s[k]==='object')visit(s[k],null,depth+1);
      });
    }
    visit(schema,[],0);
    return out;
  }
  function paramHeaders(srv,method,params){
    if(method!=='tools/call')return {};
    var t=(srv.tools||[]).find(function(item){return item.name===params.name;});
    var h={};
    mirrorDeclarations(t&&t.schema).forEach(function(d){
      var value=params.arguments;
      d.path.forEach(function(k){value=value&&typeof value==='object'&&Object.hasOwn(value,k)?value[k]:undefined;});
      if(value==null)return;
      if(d.type==='integer'?!Number.isSafeInteger(value):typeof value!==d.type)throw Error('參數標頭型別錯誤');
      h['Mcp-Param-'+d.name]=encodeField(value);
    });
    return h;
  }
  function metadata(params) {
    return Object.assign({}, params, { _meta: {
      'io.modelcontextprotocol/protocolVersion': MODERN,
      'io.modelcontextprotocol/clientInfo': { name: 'warmth-connect', version: '2.0.0' },
      'io.modelcontextprotocol/clientCapabilities': {}
    } });
  }
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }

  function ls() { try { return TOP.localStorage || localStorage; } catch (e) { return localStorage; } }
  function get(k, d) { try { var v = ls().getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { ls().setItem(k, v); return true; } catch (e) { return false; } }
  function load(k, d) { try { var v = JSON.parse(get(k, '')); return v == null ? d : v; } catch (e) { return d; } }
  var authorityRevision=0;
  function permissionsChanged() {
    authorityRevision++;
    // No identifiers, payloads or credentials in this local notification.
    try { TOP.dispatchEvent(new TOP.Event('warmth:mcp-change')); } catch (_) {}
  }
  function save(k,v) {
    if (owner()!==initialOwner || !initialOwner) return false;
    try {
      if (!set(k,JSON.stringify(v))) return false;
      if ([SK,PK,RK,CHK,MEMK].includes(k)) permissionsChanged();
      if (k===SK) serverChange(v);
      return true;
    } catch (_) { return false; }
  }

  // 同一個身分的 iframe 共用未成功寫入的撤銷。只有重試成功才移除限制。
  const blocked = TOP.__warmthToolRevocations || (TOP.__warmthToolRevocations = new Set());
  function grantId(key, id) {
    return JSON.stringify([TOP.YWIdn?.scope || '', initialOwner, key, id || '']);
  }
  function grantSave(key, value, id, revoke) {
    const ref = grantId(key,id), saved = save(key,value);
    if (saved) blocked.delete(ref);
    else if (revoke) { blocked.add(ref); permissionsChanged(); }
    return saved;
  }
  function readGrant(key) {
    if (!initialOwner || initialOwner!==owner()) return false;
    try {
      const value = ls().getItem(key);
      if (value == null) return null;
      const obj = JSON.parse(value);
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : false;
    } catch { return false; }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // Local emergency stop applies to the shell, open windows and other tabs.
  function owner() {
    if(window.WMCPVault?.owner)return window.WMCPVault.owner();
    try {
      var cloud=JSON.parse(get('yowen_supabase_auth_v1','null'))?.user?.id;
      if(cloud)return String(cloud);
      var user=JSON.parse(get('yowen_session','null'))?.id;
      return user?'local:'+String(user):'guest';
    }
    catch { return null; }
  }
  var initialOwner=owner(), stopKey='warmth.local.mcp-stopped.'+initialOwner;
  // 同一帳號與身分的外殼和工具視窗共用停止訊號。已經發出的工作不能因為立即重開而復活。
  const stopRef=grantId(stopKey);
  const groups=TOP.__warmthPendingTools || (TOP.__warmthPendingTools=new Map());
  if(!groups.has(stopRef))groups.set(stopRef,new Set());
  const requests=groups.get(stopRef);
  function stopped() {
    if(!initialOwner || initialOwner!==owner() || blocked.has(stopRef))return true;
    try {
      if(TOP.YWIdn?.isCurrent?.()===false)return true;
      const store=TOP.localStorage || window.localStorage;
      const value=store?.getItem(stopKey);
      return value!=null && value!=='0';
    } catch (_) { return true; }
  }
  var sseModule;
  function abortPending() { resetHealth();if(sseModule)sseModule.disconnectAll();requests.forEach(function(c){c.abort();}); requests.clear(); }
  function stop(on) {
    if(initialOwner!==owner())throw Error('帳號已切換');
    permissionsChanged();
    if(on){blocked.add(stopRef);abortPending();}
    try {ls().setItem(stopKey,on?'1':'0');} catch (_) {return false;}
    blocked.delete(stopRef);
    log({kind:'perm',note:on?'已緊急停用裝置 MCP':'已解除裝置 MCP 停用'});
    return true;
  }
  if (window.addEventListener) window.addEventListener('storage',function(e){
    if(!e.key||e.key.endsWith('yowen_supabase_auth_v1')||e.key.endsWith('yowen_session'))resetHealth();
    if(!e.key||[SK,PK,RK,CHK,MEMK,stopKey,'yowen_supabase_auth_v1','yowen_session'].some(k=>e.key.endsWith(k)))permissionsChanged();
    if(!e.key || (e.key.endsWith(stopKey) && (e.newValue==='1' || stopped())) ||
        ((e.key.endsWith('yowen_supabase_auth_v1') || e.key.endsWith('yowen_session')) && stopped()))abortPending();
    if(e.key?.endsWith(SK)){
      let rows;
      try {rows=JSON.parse(e.newValue);} catch (_) {rows=null;}
      serverChange(rows);
    }
  });
  function serverChange(rows) {
    requests.forEach(function(work){if(work.changed)work.changed(rows);});
  }
  function watchServer(s) {
    if(stopped() || !s?.id || !s.on || s.locked || !window.AbortController)return null;
    let before;
    try {before=serversForWrite().find(row=>row.id===s.id);} catch (_) {return null;}
    if(!before?.on || before.vaultRef!==s.vaultRef || before.connectionId!==s.connectionId)return null;
    const snapshot=JSON.stringify(before), controller=new AbortController();
    const watch={
      abort(){controller.abort();},
      changed(rows){
        const current=Array.isArray(rows)&&rows.find(row=>row?.id===s.id);
        if(!current || JSON.stringify(current)!==snapshot)controller.abort();
      }
    };
    requests.add(watch);
    return {signal:controller.signal,valid(){
      if(stopped() || controller.signal.aborted)return false;
      try {watch.changed(serversForWrite());} catch (_) {return false;}
      return !controller.signal.aborted;
    },close(){requests.delete(watch);}};
  }
  function requestScope(opt,ms) {
    var ctl=window.AbortController?new AbortController():null;
    if(ctl)requests.add(ctl);
    var timeout=setTimeout(function(){if(ctl)ctl.abort();},ms);
    var cancel=function(){if(ctl)ctl.abort();};
    if(opt.signal && ctl) {
      if(opt.signal.aborted)cancel();
      else opt.signal.addEventListener('abort',cancel,{once:true});
    }
    return {signal:ctl?ctl.signal:opt.signal,close:function(){
      clearTimeout(timeout);
      requests.delete(ctl);
      if(opt.signal&&ctl)opt.signal.removeEventListener('abort',cancel);
    }};
  }
  function routingState() {
    return [owner(),get(SK,''),get(PK,''),get(RK,''),get(CHK,''),get(MEMK,''),get(stopKey,''),window.WMCPVault?.revision,authorityRevision];
  }

  /* ---------- 轉送函式 ---------- */
  function fn() {
    if (window.__wc && window.__wc.base) return { url: window.__wc.base, key: 'test-key' };   // 測試用
    var a = null; try { a = TOP.YOWEN_AUTH_CONFIG; } catch (e) { a = null; }
    a = a || window.YOWEN_AUTH_CONFIG;
    if (!a || !a.supabaseUrl) return null;
    return { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/mcp', key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') };
  }
  // 登入後的 token：轉送函式開著 Verify JWT，沒登入就用不了
  function token() {
    try {
      var raw = ls().getItem('yowen_supabase_auth_v1');
      var j = raw ? JSON.parse(raw) : null;
      return (j && j.access_token) || '';
    } catch (e) { return ''; }
  }
  // Only the project configured by the app can receive this account's session.
  // Never derive a token destination from a server preset, import or relay URL.
  var readerProject = TOP.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG || {};
  var readerBase = String(readerProject.supabaseUrl || '').replace(/\/+$/, '');
  var readerIds = ['mcd', 'bili', 'fetcher'];
  function readerURL(id) {
    return /^https:\/\/[a-z0-9.-]+$/i.test(readerBase) && readerIds.includes(id)
      ? readerBase + '/functions/v1/readers/' + id : '';
  }
  function readerId(srv) {
    if (!srv || !srv.url || srv.authType !== 'warmth' || srv.via !== 'direct' || srv.transport !== 'http') return '';
    return readerIds.find(function (id) { return srv.url === readerURL(id); }) || '';
  }
  // Health GET only. Never replay or merge a tool invocation. A failed check
  // can recover on the next use, without a polling timer or retaining a JWT.
  let health = null;
  function resetHealth() {
    const current = health;
    health = null;
    current?.control?.abort();
  }
  for (const name of ['offline','pagehide']) window.addEventListener?.(name,resetHealth);
  for (const name of ['yw:owner-leaving','yw:writer-paused','yowen:logout'])
    window.document?.addEventListener?.(name,resetHealth);
  function relayHealth() {
    if (window.navigator?.onLine===false) return false;
    return health?.ok ?? null;
  }
  function ready(force) {
    const f=fn();
    if (!f) {
      resetHealth();
      return Promise.resolve({ok:false,why:'noconf',msg:'這個網站還沒設定 Supabase，連不了外部服務'});
    }
    const network={ok:false,why:'net',msg:'連不到轉送函式，等一下再試'};
    if (stopped() || window.navigator?.onLine===false) {
      resetHealth();
      return Promise.resolve(network);
    }
    if (health && health.url!==f.url) resetHealth();
    if (health && (health.pending || (!force && health.until>Date.now()))) return health.promise;
    const control=window.AbortController ? new AbortController() : null;
    const entry={url:f.url,control,pending:true,ok:relayHealth()};
    health=entry;
    const headers=f.key ? {apikey:f.key,Authorization:'Bearer '+(token() || f.key)} : {};
    entry.promise=exchange(f.url,{headers,redirect:'error',cache:'no-store'},{signal:control?.signal,ms:5500},
      r=>r.ok ? r.json() : null)
      .then(j=>j?.ok ? {ok:true,v:j.v} : {ok:false,why:'nofn',msg:'「mcp」小函式還沒部署，連不了 MCP Server'})
      .catch(()=>network)
      .then(result=>{
        if (health!==entry || stopped() || fn()?.url!==entry.url) {
          if (health===entry) resetHealth();
          return network;
        }
        entry.control=null;
        entry.pending=false;
        entry.ok=result.ok;
        entry.until=Date.now()+(result.ok ? 180000 : 15000);
        return result;
      });
    return entry.promise;
  }

  // The quick connector is deliberately separate from manually configured DiDi servers.
  // Its key is encrypted as a credential, never part of the saved or editable URL.
  var didiEndpoint = 'https://mcp.didichuxing.com/mcp-servers';
  var didiQueries = Object.freeze({
    maps_textsearch: '搜尋地點', maps_place_around: '搜尋周邊', maps_regeocode: '座標查地址',
    maps_direction_transit: '公車與地鐵', maps_direction_walking: '步行', maps_direction_bicycling: '騎行',
    maps_direction_driving: '駕車', taxi_estimate: '預估車資', wyc_estimate: '預估車資'
  });
  function didiProfile(s) {
    return !!s && (s.authType === 'didi-query' || s.marketId === 'didi-query');
  }
  const baiduQueries = Object.freeze({
    map_search_places:'搜尋地點', map_place_details:'地點詳情', map_geocode:'地址轉座標',
    map_reverse_geocode:'座標查地址', map_directions:'規劃路線', map_directions_matrix:'查詢距離和時間',
    map_weather:'天氣', map_road_traffic:'即時路況', map_district_search:'行政區查詢', map_geoconv:'座標轉換'
  });
  function baiduProfile(s) {
    return !!s && (s.authType === 'baidu-query' || s.marketId === 'baidu-query');
  }
  const baidu = Object.freeze({is:baiduProfile, endpoint:'https://mcp.map.baidu.com/mcp', queries:baiduQueries,
    authType:'baidu-query', param:'ak', name:'百度地圖', label:'AK'});
  const didi = Object.freeze({is:didiProfile, endpoint:didiEndpoint, queries:didiQueries,
    authType:'didi-query', param:'key', name:'滴滴出行', label:'MCP Key'});
  function queryProfile(s) {
    return baiduProfile(s) ? baidu : didiProfile(s) ? didi : null;
  }
  function queryAllowed(profile,t) {
    var ann = t && (t.annotations || t.ann) || {};
    return !!t && Object.hasOwn(profile.queries,t.name) && ann.destructiveHint !== true && ann.readOnlyHint !== false;
  }
  // 驗證資料不跟著雲端存檔走。換裝置後先請使用者補填，不要送出空白或範例金鑰。
  function credentialError(srv) {
    if (srv.vaultRef && !window.WMCPVault) return '憑證庫未載入';
    if (srv.locked) return '憑證已鎖定，請重新驗證';
    if (String(srv.url || '').includes('~device-key~')) return '請補上這台裝置的服務金鑰';
    const profile = queryProfile(srv);
    if (profile) {
      if (srv.authType !== profile.authType || (srv.marketId && srv.marketId !== profile.authType) || srv.transport !== 'http' || srv.via !== 'relay' ||
          srv.url !== profile.endpoint || srv.protocol !== 'legacy' || srv.info?.proto === MODERN)
        return profile.name + '查詢僅可連接官方端點，請重新綁定';
      if (!/^[\x21-\x7e]{1,512}$/.test(srv.auth || '') || /^(?:https?:|YOUR_(?:MCP|API)_KEY$)/i.test(srv.auth))
        return '請填入個人' + profile.name + ' ' + profile.label + '，不要貼網址';
      return '';
    }
    if (srv.authType === 'warmth' && !readerId(srv)) return '雲端工具網址不符，請從萬物互聯重新啟用';
    if (srv.marketId === 'horoscope') return '星座運勢已暫停接入';
    if (srv.transport === 'rest') {
      if (srv.via !== 'direct' || !REST_AUTH.includes(srv.authType)) return 'HTTP 工具的設定不對，請重新編輯';
      if (srv.authType !== 'none' && !/^[\x20-\x7e]{1,4096}$/.test(String(srv.auth || '').trim())) return '請填入這個服務的金鑰';
      if (/^(header|query)$/.test(srv.authType) && !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(srv.authName || '')) return '請填金鑰要放在哪個名稱';
      return '';
    }
    var url = srv.url || '';
    if (!window.WMCPVault && typeof url === 'string' && /\/mcp[-/][a-z0-9_-]{16,}/i.test(url)) return '憑證庫未載入';
    if (/^https:\/\/mcp\.didichuxing\.com\/mcp-servers\b/i.test(url) &&
        !/[?&]key=(?!YOUR_API_KEY(?:[&#]|$))[^&#\s]+/i.test(url)) return '請在「網址裡的金鑰」填入滴滴 MCP Key';
    var mcd = /^https:\/\/mcp\.mcd\.cn\/mcp-servers\/mcd-mcp\b/i.test(url);
    if (srv.authType==='apikey' && !/^[\x21-\x7e]{1,512}$/.test(srv.auth||'')) return '請填入有效的 X-API-Key（最多 512 個字元）';
    if (srv.auth && (String(srv.auth).length>4096 || /[\r\n]/.test(srv.auth)))return '認證資料無效';
    if (mcd || srv.authType === 'bearer') {
      var token = String(srv.auth || '').trim().replace(/^Bearer(?:\s+|$)/i, '');
      if (!token || /^YOUR_MCP_TOKEN$/i.test(token)) return mcd ? '請填入麥當勞 MCP Token' : '請填入這台服務的 Bearer Token';
    }
    return '';
  }

  // 服務可能在錯誤中回顯網址或憑證。先遮掉再截短，避免片段寫進紀錄或雲端存檔。
  function privateValues(srv) {
    var values=[String(srv.auth || '').trim().replace(/^(Bearer|Basic|Token)\s+/i,''),srv.session];
    var address=window.WMCPVault?.inspectUrl?.(srv.url);
    if(address) return values.concat(address.secrets);
    // 獨立測試、未載入憑證庫的舊頁面也要遮蔽參數。
    try {
      var url=new URL(srv.url);
      url.searchParams.forEach(function(v,k){
        if(/key|token|auth|secret|password|session|^ak$|^sig/i.test(k))values.push(v);
      });
    } catch (_) { /* 沒有網址 */ }
    return values;
  }
  function maskError(srv, message) {
    var text = String(message || '');
    var values = privateValues(srv);
    values.forEach(function (v) {
      if (v) text = text.split(v).join('••••••').split(encodeURIComponent(v)).join('••••••');
    });
    return text.replace(/([?&](?:key|ak|api_key|token|access_token)=)[^&#\s]+/gi, '$1••••••');
  }
  // Don't let an upstream echo a credential through a successful tool result or its metadata.
  function cleanResult(srv,value) {
    if(!value)return value;
    var sensitive=privateValues(srv);
    var keys=sensitive.filter(Boolean).flatMap(function(v){return [v,encodeURIComponent(v)];});
    if(!keys.length)return value;
    function scrub(data,depth) {
      if(depth>64)throw Error('服務回應巢狀過深');
      if(typeof data==='string'){
        keys.forEach(function(key){if(key.length>=6 || data===key)data=data.split(key).join('••••••');});
        return data;
      }
      if(data&&typeof data==='object')Object.keys(data).forEach(function(k){
        if(keys.some(function(key){return key.length>=6&&k.includes(key);}))throw Error('回應欄位包含憑證');
        data[k]=scrub(data[k],depth+1);
      });
      return data;
    }
    return scrub(value,0);
  }
  function rpcError(srv, problem) {
    var e = new Error(maskError(srv, problem.message || 'MCP Server 回報錯誤'));
    e.rpc = { code: typeof problem.code === 'number' ? problem.code : undefined, message: e.message };
    return e;
  }

  /* ---------- 一則 JSON-RPC ---------- */
  function cancelled() {
    return Object.assign(new Error('已取消等待。若請求已送出，請先核對執行結果。'), { name:'AbortError', code:'CANCELLED' });
  }
  // Headers alone are not completion. Stop waiting even when a server keeps a
  // body open, and release the caller's listener on every exit path.
  function exchange(url, init, opt, read) {
    const parent = opt.signal;
    if (parent?.aborted) return Promise.reject(cancelled());
    const ctl = window.AbortController ? new AbortController() : null;
    const ms = Math.min(180000, Math.max(1, Number(opt.ms) || 28000));
    let timer, stop;
    const interrupted = new Promise((_, reject) => {
      stop = () => { reject(cancelled()); ctl?.abort(); };
      parent?.addEventListener('abort', stop, {once:true});
      timer = setTimeout(() => {
        reject(Object.assign(new Error('MCP 回應逾時。請先確認先前操作的結果。'),{name:'TimeoutError',code:'TIMEOUT'}));
        ctl?.abort();
      }, ms);
    });
    const request={abort:stop};
    requests.add(request);
    const work = Promise.resolve().then(() => {
      if (parent?.aborted || ctl?.signal.aborted) throw cancelled();
      if (stopped()) throw cancelled();
      return fetch(url, {...init, signal:ctl?.signal});
    }).then(r => read(r,ctl?.signal));
    return Promise.race([work, interrupted]).finally(() => {
      requests.delete(request);
      clearTimeout(timer);
      parent?.removeEventListener('abort',stop);
    });
  }
  async function rpcBody(response,id,signal) {
    const streaming=response.ok && /event-stream/i.test(response.headers.get('content-type') || '');
    if (!response.body?.getReader || typeof TextDecoder==='undefined') {
      const text=await response.text();
      if (text.length>2097152) throw Error('回應超過 2 MB');
      return text;
    }
    // A stream can carry progress notifications and responses for other IDs.
    // Consume complete events, including CRLF and UTF-8 split across chunks.
    const reader = response.body?.getReader?.();
    const decoder = reader ? new TextDecoder() : null;
    const cancel = () => { if (reader) reader.cancel().catch(() => {}); };
    let buf = '', size = 0;
    const parse = event => {
      const text = event.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
      try {
        const value = JSON.parse(text);
        if (value?.id === id && ('result' in value || 'error' in value)) return text;
      } catch { /* Keep-alive or partial event */ }
      return '';
    };
    signal?.addEventListener('abort',cancel,{once:true});
    try {
      while (!signal?.aborted) {
        const chunk = reader ? await reader.read() : {done:true};
        buf += reader ? decoder.decode(chunk.value,{stream:!chunk.done}) : await response.text();
        size += chunk.value?.byteLength || 0;
        if (size>2097152) throw Error('回應超過 2 MB');
        if (!streaming) { if (chunk.done) return buf; continue; }
        const events = buf.split(/\r?\n\r?\n/);
        buf = chunk.done ? '' : events.pop();
        for (const event of events) { const text = parse(event); if (text) return text; }
        if (chunk.done) return '';
      }
      throw cancelled();
    } finally { signal?.removeEventListener('abort',cancel); cancel(); }
  }
  function checkResponse(message, id) {
    if (!message || message.id!==id || message.jsonrpc!=='2.0' || message.method!==undefined)
      throw Error('JSON-RPC 回應識別碼不符，MCP 回應編號不符或版本錯誤');
  }
  var seq = 0;
  /* ---------- HTTP 工具（transport: 'rest'） ----------
     一台「服務」= 一個固定的 https 主機；工具是使用者自己填的網址樣板，存在 s.rest（不含金鑰，會跟著雲端存檔走）。
     驗證、組網址、看回應都在 os/rest-tools.mjs，用到才載入。這裡只決定它需要哪一項權限，並沿用同一道閘。 */
  var REST_AUTH = ['none','bearer','apikey','header','query'];
  function rest(s) { return !!s && s.transport === 'rest'; }
  // 有沒有加過 HTTP 工具：只看存檔字串，不解析整份清單（每一句聊天都會問到這裡）
  var restRaw = null, restHas = false;
  function restAny() { var raw = get(SK,'') || ''; if (raw !== restRaw) { restRaw = raw; restHas = raw.indexOf('"transport":"rest"') >= 0; } return restHas; }
  function restNeed(def, s) {
    var word = [def.name, def.title, def.desc, def.template].join(' '), name = String(def.name || '');
    var risky = RULES[0][1].test(word) ? 'pay' : (RULES[2][1].test(word) || POSTN.test(name) || MODN.test(name)) ? 'post' : '';
    // 只有 GET 可能算讀取。使用者寫的說明只會讓分類變嚴，不會變鬆。
    if (def.method !== 'GET') return risky || 'order';
    if (risky || RULES[1][1].test(word) || DEL.test(word)) return risky || 'order';
    return s.authType === 'none' ? 'search' : 'read';
  }
  // 工具清單每次都由 s.rest 重新推出來，不相信存檔裡的 need。
  function restTools(s) {
    var seen = {};
    return (Array.isArray(s.rest) ? s.rest : []).slice(0,20).filter(function (d) {
      if (!d || typeof d !== 'object' || !/^[a-z][a-z0-9_]{1,47}$/i.test(d.name || '') || seen[d.name] || !Array.isArray(d.params)) return false;
      return seen[d.name] = true;
    }).map(function (d) {
      var props = {}, req = [];
      d.params.forEach(function (p) {
        if (!p || !/^[a-z_][a-z0-9_.[\]-]{0,63}$/i.test(p.name || '') || p.name === '__proto__') return;
        props[p.name] = Object.assign({type:/^(integer|number|boolean)$/.test(p.type) ? p.type : 'string'},
          p.desc ? {description:String(p.desc).slice(0,160)} : {}, Array.isArray(p.options) && p.options.length ? {enum:p.options} : {});
        if (p.required) req.push(p.name);
      });
      var http = {origin:String(s.url || '').replace(/\/+$/,''), method:d.method, template:d.template, params:d.params, headers:d.headers || [], pick:d.pick || []};
      return {name:d.name, title:String(d.title || ''), desc:String(d.desc || ''), schema:{type:'object',properties:props,required:req,additionalProperties:false},
        outputSchema:null, ann:{}, need:restNeed(d,s), http:http};
    });
  }
  async function restCall(srv, name, args, opt) {
    opt = opt || {};
    var error = credentialError(srv);
    if (error) throw Error(error);
    var t = (srv.tools || []).find(function (x) { return x.name === name; });
    if (!t || !t.http) throw Error('這個服務沒有「' + name + '」這個工具');
    // 沒有本人剛剛按下的確認，任何會改東西的方法都不送。
    if (t.http.method !== 'GET' && opt.confirmed !== true) throw Error('這個操作要你先確認');
    var R = await import('./rest-tools.mjs');
    var def = Object.assign({name:t.name, title:t.title, desc:t.desc}, t.http);
    var q = R.request(srv, def, args);
    if (srv.id) checkAccess(srv, t, opt);
    if (stopped() || opt.signal?.aborted) throw cancelled();
    var sent = false;
    try {
      var reply = await exchange(q.url, q.init, {signal:opt.signal, ms:opt.ms || (srv.ms || 30)*1000}, async function (r, signal) {
        sent = true;
        return {status:r.status, type:r.headers.get('content-type') || '', body:await rpcBody(r, undefined, signal)};
      });
    } catch (e) {
      if (e?.name === 'TypeError') throw Error(sent ? '對方的回應讀到一半斷了，請先核對結果' : R.unreachable(q.host, q.method));
      if (e?.name === 'TimeoutError') throw Object.assign(Error(q.host + ' 太久沒有回應' + (q.method === 'GET' ? '' : '。先到對方那邊看一下有沒有收到，不要馬上重送')), {name:'TimeoutError',code:'TIMEOUT'});
      throw e;
    }
    return cleanResult(srv, R.result(def, reply));
  }
  function rpc(srv, method, params, opt) {
    if (rest(srv)) return Promise.reject(Error('HTTP 工具不是 MCP Server，沒有這個功能'));
    const profile = queryProfile(srv);
    return profile ? queryRpc(profile, srv, method, params, opt || {}) : sendRpc(srv, method, params, opt);
  }
  async function queryRpc(profile, srv, method, params, opt) {
    var error = credentialError(srv);
    if (error) throw Error(error);
    if (!['initialize','notifications/initialized','ping','tools/list','tools/call'].includes(method))
      throw Error(profile.name + '查詢不支援這個操作');
    var key = srv.auth;
    var name = params?.name;
    if (method === 'tools/call' && (!Object.hasOwn(profile.queries,name) || !srv.id || opt.confirmed !== true))
      throw Error('僅可執行經本人確認的' + profile.name + '查詢');
    if (stopped() || opt.signal?.aborted) throw cancelled();
    var login = requestScope(opt, 12000);
    var access;
    try {
      access = await Promise.race([
        typeof TOP.YowenID?.accessToken === 'function' ? TOP.YowenID.accessToken() : token(),
        new Promise(function (_, reject) {
          login.signal?.addEventListener('abort', function () {
            reject(opt.signal?.aborted ? cancelled() : Error('登入驗證逾時，請重新開啟'));
          }, {once:true});
        })
      ]);
    } finally { login.close(); }
    if (!access || !token()) throw Error('請先登入餘溫，再連接' + profile.name);
    if (stopped() || opt.signal?.aborted || queryProfile(srv) !== profile || credentialError(srv) || key !== srv.auth) throw cancelled();
    if (method === 'tools/call') {
      var t = srv.tools?.find(function (x) { return x.name === name; });
      if (!queryAllowed(profile,t) || params.name !== name) throw Error('這個工具不在' + profile.name + '查詢清單');
      checkAccess(srv,t,opt);
    }
    var result = await sendRpc(srv,method,params,opt,access);
    if (method === 'tools/list' && Array.isArray(result?.tools)) result.tools = result.tools.filter(t => queryAllowed(profile,t));
    return result;
  }
  function sendRpc(srv, method, params, opt, access) {
    opt = opt || {};
    if (stopped()) return Promise.reject(Error('裝置 MCP 已停用或帳號已切換'));
    if(srv.via==='direct'||srv.transport==='sse'){
      try{
        var endpoint=new URL(srv.url);
        if(endpoint.username||endpoint.password||endpoint.hash||!(endpoint.protocol==='https:'||endpoint.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)))throw Error();
      }catch{return Promise.reject(Error('僅接受 HTTPS 或本機 HTTP 端點'));}
    }
    var err = credentialError(srv);
    if (err) return Promise.reject(new Error(err));
    if(srv.transport==='sse'){
      var eventScope=requestScope(opt,opt.ms||(srv.ms||30)*1000);
      return import('./flow/legacy-sse.mjs').then(function(module){
        sseModule=module;
        return module.legacyRequest(srv,method,params,{signal:eventScope.signal,notify:opt.notify,changed:function(method){
          var current=server(srv.id);
          if(current && current.url===srv.url && current.auth===srv.auth && current.authType===srv.authType){
            current.err='上游 '+method.split('/')[1]+' 清單已變更，請重新同步';
            putServer(current);
          }
        }});
      }).then(function(value){return cleanResult(srv,value);}).finally(eventScope.close);
    }
    var proto = version(srv, method);
    if (proto === MODERN && srv.via!=='direct') params = metadata(params);
    if (srv.via === 'direct') return directRpc(srv, method, params, opt.notify, opt);
    var f = fn();
    if (!f) return Promise.reject(new Error('這個網站還沒設定 Supabase'));
    const profile = queryProfile(srv);
    if (profile && (!/^https:\/\/[a-z0-9.-]+$/i.test(readerBase) || !f.key || f.url !== readerBase + '/functions/v1/mcp'))
      return Promise.reject(Error(profile.name + '查詢只能透過餘溫專案的轉送服務'));
    var msg = { jsonrpc: '2.0', method: method };
    if (!opt.notify) msg.id = ++seq;
    if (params) msg.params = params;
    var body = { url: srv.url, rpc: msg, protocol: proto };
    if (proto===MODERN&&method==='tools/call')body.headers=paramHeaders(srv,method,params);
    if (profile) body.url = profile.endpoint + '?' + profile.param + '=' + encodeURIComponent(srv.auth);
    else if (srv.authType==='apikey')body.headers=Object.assign({},body.headers,{'X-API-Key':srv.auth});
    else if (srv.auth) body.auth = /^(Bearer|Basic|Token)\s/i.test(srv.auth) ? srv.auth : 'Bearer ' + srv.auth;
    if (proto !== MODERN && srv.session) body.session = srv.session;
    var h = { 'Content-Type': 'application/json' };
    if (f.key) { h.apikey = f.key; h.Authorization = 'Bearer ' + (access || token() || f.key); }
    return exchange(f.url,{method:'POST',headers:h,body:JSON.stringify(body),redirect:'error'},
      {signal:opt.signal,ms:opt.ms || Math.min((srv.ms || 30)*1000,28000)},async (r,signal)=>{
        const text=await rpcBody(r,undefined,signal);
        let j;
        try { j=JSON.parse(text); } catch { j=null; }
        return {st:r.status,j};
      })
      .then(function (x) {
        var j = x.j;
        if (profile && x.st === 401) throw Error('餘溫登入已失效，請重新登入');
        if (!j) throw new Error('轉送函式回了看不懂的東西（' + x.st + '）');
        var upstreamStatus=j.status||Number(/^http_(\d+)$/.exec(j.code||'')?.[1]);
        if ([400,404,405,406,415].includes(upstreamStatus)&&method==='server/discover')throw Object.assign(new Error('HTTP '+upstreamStatus),{status:upstreamStatus,code:j.rpc?.error?.code});
        if (j.status === 429 || x.st === 429) throw new Error(j.error && x.st === 429 ? maskError(srv, j.error) : '服務請求過多（429），請等一分鐘再試');
        if (j.status === 401 || j.status === 403) throw new Error('MCP 服務拒絕存取，請檢查金鑰與帳號權限');
        // 轉送函式收到沒有內文的上游 404，會包成 HTTP 502、code=http_404。
        if (j.status === 404 || j.code === 'http_404') throw Object.assign(new Error('MCP Server 回了 HTTP 404'), { status: 404 });
        if (j.error) throw new Error(maskError(srv, j.error));
        var m = j.rpc;
        if (opt.notify) { if (proto !== MODERN && j.session && j.ok !== false) srv.session = j.session; return null; }
        if (!m) throw new Error('這個 MCP Server 沒有回應');
        checkResponse(m, msg.id);
        if (m.error) throw rpcError(srv, m.error);
        if (j.ok === false || m.result == null) throw new Error('MCP 服務未回傳有效結果，請檢查金鑰與網址');
        if (proto !== MODERN && j.session) srv.session = j.session;
        return cleanResult(srv,m.result);
      });
  }

  /* ---------- 連上一台、問它有哪些工具 ---------- */
  async function connect(srv,opt={}) {
    srv.session = '';
    if (rest(srv)) {
      // 只檢查設定，不替使用者先打一次：有些服務每次呼叫都會計費。
      var R = await import('./rest-tools.mjs');
      var home = R.split(srv.url);
      if (home.origin !== srv.url.replace(/\/$/,'')) throw Error('服務網址只能是主機，例如 https://api.example.com');
      srv.rest = R.cleanAll(srv.rest);
      return srv.info = {name:new URL(srv.url).host, version:'', proto:'HTTP', caps:['tools'], capabilities:{tools:{}}};
    }
    if(srv.transport==='sse')return handshake(srv,opt);
    if (srv.protocol === 'auto' || srv.protocol === MODERN) {
      srv.info = null;
      try {
        var data = await rpc(srv,'server/discover',{},opt);
        if (!data || !Array.isArray(data.supportedVersions) || data.supportedVersions.indexOf(MODERN)<0 || !data.capabilities) throw Error('服務未宣告支援 '+MODERN);
        var identity = data._meta && data._meta['io.modelcontextprotocol/serverInfo'] || {};
        return srv.info = {name:identity.name || '', version:identity.version || '', proto:MODERN, caps:Object.keys(data.capabilities), capabilities:data.capabilities};
      } catch (e) {
        if (srv.protocol !== 'auto' || ![400,404,405,406,415].includes(e.status) || e.code === -32022 || e.code === -32023) throw e;
      }
    }
    return handshake(srv,opt);
  }
  function handshake(srv,opt={}) {
    srv.session = '';
    return rpc(srv, 'initialize', {
      protocolVersion: version(srv, 'initialize'),
      capabilities: {},
      clientInfo: { name: 'WARMTH CONNECT', version: '1' }
    }, opt).then(function (r) {
      if (r && r.protocolVersion && LEGACY.indexOf(r.protocolVersion)<0) throw Error('不支援的協議版本');
      srv.info = {
        name: (r && r.serverInfo && r.serverInfo.name) || '',
        version: (r && r.serverInfo && r.serverInfo.version) || '',
        proto: (r && r.protocolVersion) || '',
        caps: Object.keys((r && r.capabilities) || {}), capabilities:(r && r.capabilities) || {}
      };
      // 照規格要回一則「我準備好了」，對方沒收到也不影響後面
      return rpc(srv, 'notifications/initialized', {}, { notify:true, ms:8000, signal:opt.signal }).catch(function (error) { if (opt.signal?.aborted) throw error; return null; }).then(function () { return srv.info; });
    });
  }
  async function pages(srv, method, key, opt) {
    var rows = [], cursor, seen = new Set();
    do {
      var result = await rpc(srv, method, cursor ? {cursor:cursor} : {}, opt);
      if (!result || !Array.isArray(result[key])) throw Error('MCP 服務沒有傳回 '+key+' 清單');
      rows = rows.concat(result[key]); cursor = result.nextCursor;
      if (rows.length>5000 || seen.size>=100 || seen.has(cursor)) throw Error('清單超出限制或游標重複');
      seen.add(cursor);
    } while(cursor);
    return rows;
  }
  function list(srv,opt) {
    if (rest(srv)) return Promise.resolve(srv.tools = restTools(srv));
    if (srv.info && srv.info.caps.length && srv.info.caps.indexOf('tools')<0) return Promise.resolve(srv.tools=[]);
    return pages(srv,'tools/list','tools',opt).then(function (raw) {
      if(srv.info?.proto===MODERN){
        var before=raw.length;
        raw=raw.filter(function(t){try{mirrorDeclarations(t.inputSchema);return true;}catch(e){return false;}});
        srv.info.excludedTools=before-raw.length;
      }
      if(new Set(raw.map(function(t){return t.name;})).size!==raw.length)throw Error('服務回傳重複的工具名稱');
      const profile = queryProfile(srv);
      srv.tools = raw.map(function (t) {
        return {
          name: String(t.name || ''),
          title: profile ? profile.queries[t.name] : String((t.annotations && t.annotations.title) || t.title || ''),
          desc: String(t.description || '').slice(0, 600),
          schema: t.inputSchema || null, outputSchema:t.outputSchema || null,
          ann: t.annotations || {},
          need: profile || (readerId(srv) && t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false)
            ? 'search' : needOf(t)
        };
      }).filter(function (t) { return t.name; });
      if (profile && !srv.tools.length) throw Error('這把 ' + profile.label + ' 沒有開放可用的' + profile.name + '查詢工具');
      return srv.tools;
    });
  }
  async function call(srv, name, args, opt) {
    if (rest(srv)) return restCall(srv, name, args, opt);
    return rpc(srv, 'tools/call', { name: name, arguments: args || {} }, opt).then(function (r) {
      if (!r || (!Array.isArray(r.content) && !r.structuredContent)) throw new Error('MCP 工具沒有傳回結果');
      var items = (r && r.content) || [];
      var text = items.filter(function (c) { return c && c.type === 'text'; }).map(function (c) { return String(c.text || ''); }).join('\n');
      // GBcui/horoscope-serve 1.0.0 會把上游失敗包成普通文字，且沒有設定 isError。
      var horoscopeFailed = name === 'get_horoscope' && /^Unable to get horoscope data/i.test(text.trim());
      var failed = r.isError || horoscopeFailed ||
        (name === 'send_moments' && /^Failed:/i.test(text)) ||
        (/^Spotify/.test(name) && /^(?:Error[: ]|An error occurred with the Spotify Client:|Unexpected error occurred:)/i.test(text)) || (/^qqbot_/.test(name) && r.structuredContent && r.structuredContent.ok === false);
      if (failed) {
        if (horoscopeFailed) {
          text = '星座 MCP 已連線，但沒有取得運勢。請檢查星座和時間參數，以及執行橋接器的電腦能否連到 api.vvhan.com。';
          items = r.content = [{ type: 'text', text: text }];
        }
        text = maskError(srv, text);
        items.forEach(function (c) { if (c && c.type === 'text') c.text = maskError(srv, c.text); });
        if (r.structuredContent) r.structuredContent = JSON.parse(JSON.stringify(r.structuredContent, function (k, v) {
          return typeof v === 'string' ? maskError(srv, v) : v;
        }));
      }
      return { ok: !failed, text: text, content: items, structured: r.structuredContent || null, raw: r };
    });
  }

  /* ---------- 這個工具要哪一種權限 ----------
     MCP 不會告訴我們「這是付款」，所以照名字、說明和 annotations 分類。
     認不出來的一律當成要確認的那一類，不會因為看不懂就放行。 */
  var RULES = [
    ['pay', /pay|payment|checkout|charge|refund|billing|red_?packet|付款|支付|結算|结算|退款|紅包|红包|轉帳|转账/i],
    ['order', /order|submit|book|reserve|purchase|buy|hail|ride|下單|下单|訂單|订单|預訂|预订|叫車|叫车|購買|购买/i],
    ['post', /\b(post|publish|send|reply|share|tweet|broadcast)\b|send_message|發布|发布|發文|发帖|發送|发送|發私訊|发私信|留言/i],
    ['cart', /cart|basket|加入購物車|加入购物车|購物車|购物车/i],
    ['cart', /\b(click|tap|press|scroll|swipe|navigate|goto|open_page|type|fill|select)\b|點擊|点击|滑動|滑动|輸入|输入/i],   // 操作網頁：會動到畫面，但不花錢
    ['plan', /calendar|event|schedule|todo|task|remind|日曆|日历|行程|待辦|待办|提醒/i],
    // 名字開頭就是在「動自己帳號裡的東西」：收藏、紅心、追蹤。不花錢，但會真的寫進去，所以要你先開權限
    ['cart', /^(add|put|save|star|like|unlike|fav|favorite|unfavorite|collect|subscribe|unsubscribe|follow|unfollow|insert)[_\-]/i],
    ['read', /profile|account|history|favorite|collection|inbox|login|session|帳號|帐号|收藏|歷史|历史|我的|登入|登录/i],
    ['read', /friend|contact|group_member|member_list|chat|context|好友|聯絡人|联系人|群成員|群成员|聊天|消息|訊息/i],   // 聊天軟體裡的好友、群、對話：是你帳號裡的東西，不是公開資訊
    ['search', /search|find|query|lookup|list|get|read|fetch|搜尋|搜索|查詢|查询|列表/i]
  ];
  // 名字開頭就寫明是在「讀」的
  // wait_for_reply、poll_…：等對方的新訊息；screenshot_chat：截聊天畫面。都只是讀
  // resolve_share_url（抖音）：把分享短網址解析成影片，也只是讀
  var READV = /^(get|list|read|fetch|search|find|query|lookup|check|show|view|describe|wait|poll|screenshot|resolve)[_\-\s]/i;
  // 名字就寫明在找公開的東西：說明裡提到「收藏」只是在講用途，不是說它會碰你的帳號
  var PUBV = /^(search|find|query|lookup|browse|discover)[_\-\s]/i;
  var MINE = /profile|account|history|favorite|collection|inbox|login|session|status|friend|contact|group|member|chat|message|帳號|帐号|收藏|歷史|历史|我的|登入|登录|私訊|私信|會話|会话|訂單|订单|好友|聯絡人|联系人|群|聊天|消息|訊息/i;
  var MONEY = /pay|payment|checkout|order|purchase|buy|refund|付款|支付|下單|下单|結算|结算|購買|购买|退款/i;
  // 名字就寫明是「傳出去」的：send_…、…_send_…、recall_…（收回訊息）、排程傳訊息。
  // 微信、QQ 的傳文字／圖片／語音／檔案、群公告、收回都在這裡：一律算「發文與傳訊息」，每一次都要你點頭。
  var POSTN = /^(send|recall|retract|forward|broadcast)[_\-]|[_\-](send|recall)[_\-]|^schedule[_\-]\w*(message|msg)/i;
  // 群組管理：禁言、解除禁言、踢人、改群名片。別人看得到，也動到別人：算「發文與傳訊息」，每一次都要你點頭，確認時寫出對象
  var MODN = /^(kick|mute|unmute|ban|unban|set_member_card|set_group_card|set_group_admin|set_admin|remove_member)([_\-]|$)/i;
  // 只有你自己能按的：登入、登出、掃碼，與 QQ 那台的「喚醒規則」「定時器」（會在你電腦上自己動起來）。
  // 角色一律不能用（再怎麼設都是 L0）；你自己在萬物互聯裡用，也每一次都要你確認。
  // xhs_login 這種「服務名_login」也算：小紅書那台的 xhs_login 還能從你電腦上真的瀏覽器（Chrome／Edge）讀出登入 Cookie
  // 微信桥（weixin-bridge-mcp）的 weixin_connect／weixin_initialize 會在你電腦上開掃碼頁、起背景服務、建新的設定檔；
  // weixin_share_file_link／weixin_open_my_files／weixin_open_workbench 會把你電腦上的檔案、工作台用公開的臨時網址傳給微信那一頭。都只有你自己能按
  var USERN = /^(login|logout|log_out|sign_?in|sign_?out)([_\-]|$)|[_\-](login|logout)$|qr_?code|(^|[_\-])(wake|timers?)([_\-]|$)|^weixin_(connect|initiali[sz]e|share_file_link|open_my_files|open_workbench)$/i;
  // 會在你電腦上存檔、或把影片送去語音轉文字（用你自己的 ASR 帳號、會計費、跑很久）：抖音那台的 download_video、
  // download_aweme_images、ocr_aweme_images、transcribe_video、batch_transcribe。不花平台的錢，但每一次都要你點頭
  var LOCALN = /^(download|ocr)[_\-]|(^|[_\-])transcribe([_\-]|$)/i;
  // 名字結尾就是「狀態」：xhs_status 這種（服務名開頭，所以 READV 認不出來）。照讀取算
  var STATN = /[_\-]status$/i;
  function writes(t) { return !!(t && t.http && t.http.method !== 'GET'); }
  // HTTP 工具的參數是不是地點、地址或聯絡方式：看名稱和使用者寫的說明。是的話每次都要確認，不能設成自動。
  var PLACE = /(?:^|_)(?:lat|lng|lon|long|latitude|longitude|latlng|latlon|lnglat|lonlat|coords?|coordinates?|location|geo|gps|position|address|addr|street|phone|mobile|tel|telephone|contact|consignee|receiver|recipient)(?:_|$)/;
  var PLACEZ = /座標|坐标|經度|经度|緯度|纬度|經緯|经纬|地址|位置|門牌|门牌|電話|电话|手機|手机|收件|收貨|收货|聯絡方式|联系方式/;
  function personal(t) {
    return !!(t && t.http) && (t.http.params || []).some(function (p) {
      return p && (PLACEZ.test(p.desc || '') || PLACE.test(String(p.name || '').replace(/([a-z0-9])([A-Z])/g,'$1_$2').replace(/[^a-z0-9]+/gi,'_').toLowerCase()));
    });
  }
  function userOnly(t) { return USERN.test(String((t && t.name) || '')) || /^(delete_cookies|browser_install|qqbot_discard_event)$/.test(t && t.name); }
  function moderate(t) { return MODN.test(String((t && t.name) || '')); }
  // 好友私訊與 QQ 帳號只給這次操作使用，不把回傳內容抄進操作紀錄。
  function privateQQ(t) { return /^(get_qqbot_status|read_qqbot_messages|send_qqbot_message|qqbot_list_pending|qqbot_list_history|qqbot_reply_event)$/.test(t.name); }
  // 高德的官方工具（2026-03 官方 npm 套件 @amap/amap-maps-mcp-server 0.0.8 的清單）。有三個和滴滴同名，所以提示要看是哪一台給的。
  var AMAP = /^maps_(regeocode|geo|ip_location|weather|search_detail|bicycling|direction_(walking|driving|transit_integrated)|distance|text_search|around_search)$/;
  // 這幾個會把地址、座標或目前位置送出去：聊天、任務、工作流都一樣，每次確認
  var AMAP_PLACE = /^maps_(geo|regeocode|ip_location|bicycling|distance|around_search|direction_\w+|schema_\w+)$/;
  function actionWarning(t) {
    if (AMAP.test(t.name) && (t[foreign] || !Object.hasOwn(didiQueries,t.name))) return '本次查詢會送往高德地圖。請確認願意提供上方的地點或座標，並使用你自己 Key 的額度。';
    if (t.http) return '會直接連到 ' + t.http.origin.replace(/^https:\/\//,'') + '（' + t.http.method + '）' + (writes(t) ? '，可能會新增、修改或刪除那邊的資料。請核對內容。' : personal(t) ? '，填進去的地點、地址或電話會送給對方。請核對內容。' : '，參數會送給對方。');
    if (Object.hasOwn(baiduQueries,t.name)) return '本次查詢會送往百度地圖。請核對地址或座標，並確認願意使用個人 AK 的額度。';
    if (Object.hasOwn(didiQueries,t.name)) return '本次查詢會經餘溫轉送至滴滴。請確認願意提供上方地點或座標，不會叫車。';
    if (t.name === 'add_food_to_cart') return '即將在美團視窗加購一份餐點。請核對店家、餐點和價格。若無法確認結果，請先檢查購物車。';
    if (t.name === 'click_target') return '將在本機視窗點擊指定項目。請核對頁面及完整店名。';
    if (t.name === 'qqbot_reply_event') return '將使用 QQ 官方機器人回覆一則已授權的訊息。請核對事件編號及內容。';
    if (t.name === 'send_qqbot_message') return '將用 NapCat 登入的 QQ 傳送好友私訊。請核對好友 QQ 號、文字和圖片網址。';
    if (t.name === 'wyc_new_order') return '這一步會取得叫車連結。請在滴滴 App 或微信小程式確認叫車。';
    if (t.name === 'auto-bind-coupons') return '這一步會領取所有目前可領的麥麥省券。';
    if (t.name === 'send_moments') return '這一步會把草稿填入微信朋友圈，請在微信核對後再發佈。';
    if (t.name === 'douyin_browser_login') return '將在執行橋接器的電腦開啟抖音。請核對登入裝置，再用手機抖音 App 掃碼。登入成功後會更新本機登入狀態。';
    if (t.name === 'get_login_qrcode') return '登入碼僅供本人使用。請在對應的 App 核對登入裝置，不要分享登入碼。';
    if (t.name === 'delete_cookies') return '這一步會清除本機的小紅書登入狀態。';
    if (t.name === 'qqbot_discard_event') return '這一步會丟棄指定的待處理事件。';
    if (t.name === 'browser_install') return '這一步會在執行 Fetcher 的電腦下載並安裝瀏覽器。';
    if (t.name === 'weixin_connect') return '將在執行橋接器的電腦開啟微信桥的掃碼頁。請用手機微信掃碼，掃完在微信對小桥傳一句「你好」。';
    if (t.name === 'weixin_initialize') return '這一步會在執行橋接器的電腦另建一套新的微信桥設定檔（舊的會保留）。';
    if (/^weixin_(share_file_link|open_my_files|open_workbench)$/.test(t.name)) return '這一步會把你電腦上的檔案或工作台，用公開的臨時網址傳到微信。';
    if (t.name === 'weixin_ack_events') return '這一步會把微信桥裡到這個位置為止的訊息標成已處理。';
    if (userOnly(t)) return '帳號與本機設定僅限你本人操作，請核對服務和參數。';
    if (DEL.test(t.name || '')) return '這一步可能會刪除資料。';
    return ({
      pay: '這一步會動用你的款項。', music: '這一步會操作 Spotify 的播放、佇列或歌單。',
      account: '這一步會變更你的帳號資料或互動紀錄。', order: '這一步可能會送出訂單。',
      post: '這一步會對外發佈內容或傳送訊息。'
    })[t.need] || '請核對操作內容和參數，確認後才會執行。';
  }
  // 工具名稱來自各服務的 tools/list。含多個 action 的 Spotify 工具按可寫入處理。
  function knownNeed(nm) {
    if (nm === 'get_qqbot_status' || nm === 'read_qqbot_messages') return 'read';
    if (nm === 'send_qqbot_message') return 'post';
    if (/^(campaign-calender|campaign-calendar|now-time-info|wyc_estimate|get_horoscope|fetch_urls?|SpotifySearch|qqbot_capabilities|search_feeds|get_feed_detail|user_profile)$/.test(nm)) return 'search';
    if (/^map_(geocode|reverse_geocode|search_places|place_details|directions_matrix|directions|weather|road_traffic|poi_extract)$/.test(nm)) return 'search';
    if (nm === 'maps_ip_location') return 'read';
    if (AMAP.test(nm)) return 'search';
    // 官方雲端版另外有打開高德 App 的連結（叫車、導航、行程地圖）。沒有實際核對過，一律當成要你點頭的
    if (/^maps_schema_/.test(nm)) return 'order';
    if (/^(available-coupons|my-coupons|map_ip_location|SpotifyGetInfo|qqbot_(status|list_pending|list_history|wait_event)|list_feeds|get_my_profile|get_unread_count|list_notifications|get_creator_stats|get_note_stats|get_login_qrcode|douyin_browser_login)$/.test(nm)) return 'read';
    if (/^(auto-bind-coupons|like_feed|favorite_feed|like_notification|delete_cookies|qqbot_discard_event)$/.test(nm)) return 'account';
    if (/^(publish_content|publish_with_video|post_comment_to_feed|reply_comment_in_feed|reply_notification|send_moments|qqbot_reply_event)$/.test(nm)) return 'post';
    if (/^Spotify(Playback|Playlist|Queue)$/.test(nm)) return 'music';
    if (/^(wyc_new_order|taxi_create_order|taxi_cancel_order|taxi_generate_ride_app_link)$/.test(nm)) return 'order';
    if (nm === 'browser_install') return 'local';
    // 微信桥（joinwell52-AI/weixin-bridge，npm weixin-bridge-mcp 0.2.9；2026-12-15 讀過原始碼）：名字都以 weixin_ 開頭，
    // 一般規則會分錯（讀訊息被說明裡的 events、cursor order 帶去行程／訂單，存附件變讀取，英文說明下回覆到微信的 weixin_window_reply 變讀取）
    if (/^weixin_(channel_status|read_events|delivery_status|get_form_result|window_receive|connect)$/.test(nm)) return 'read';
    if (/^weixin_(ack_events|initialize)$/.test(nm)) return 'account';     // 標成已處理（游標往前推）、另建設定檔
    if (/^weixin_(send_message|window_reply|create_form|share_file_link|open_my_files|open_workbench)$/.test(nm)) return 'post';
    if (/^weixin_(download_attachment|save_my_file)$/.test(nm)) return 'order';   // 把附件存到你電腦上
    return '';
  }
  function needOf(t) {
    var a = (t && (t.annotations || t.ann)) || {};
    var nm = String((t && t.name) || '');
    var s = nm + ' ' + String((t && (t.description || t.desc)) || '');
    var known = knownNeed(nm);
    if (known) {
      if (known === 'read' || known === 'search') {
        if (a.destructiveHint === true || a.readOnlyHint === false) return 'account';
      }
      return known;
    }
    if (MODN.test(nm)) return 'post';
    if (POSTN.test(nm)) return RULES[0][1].test(s) ? 'pay' : 'post';   // 傳紅包、轉帳：照付款算
    if (LOCALN.test(nm)) return RULES[0][1].test(s) ? 'pay' : 'order';
    // get_video_comments、read_messages 這種：名字就是在讀，說明裡出現「評論」「私信」不代表它會發出去。
    // 對方自己說它會改東西（readOnlyHint === false），或沾到錢，就不走這條捷徑。
    if ((READV.test(nm) || STATN.test(nm)) && !MONEY.test(s)) {
      // 名字說在讀，但對方自己承認會改東西：名不副實，每次都要你點頭
      if (a.readOnlyHint === false) return 'order';
      return MINE.test(nm) || (MINE.test(s) && !PUBV.test(nm)) ? 'read' : 'search';
    }
    var hit = '';
    for (var i = 0; i < RULES.length; i++) {
      if (!RULES[i][1].test(s)) continue;
      // 名字像搜尋，但對方自己說它會改東西：不當成搜尋
      if (RULES[i][0] === 'search' && a.readOnlyHint === false) return 'order';
      hit = RULES[i][0];
      break;
    }
    if (!hit) hit = a.readOnlyHint === true ? 'search' : 'order';   // 看不懂＝要你點頭才做
    // 說明裡有「收藏」不代表它只是在讀：對方自己說會改東西，就不能當成讀取
    if (hit === 'read' && a.readOnlyHint === false) hit = 'cart';
    // 對方自己說它會刪東西：不管歸到哪一類，每次都要你點頭
    if (a.destructiveHint === true && hit !== 'pay' && hit !== 'order') hit = 'order';
    return hit;
  }

  /* ---------- 權限 ---------- */
  var PERMS = [
    { k: 'search', n: '搜尋公開資訊', d: '搜尋餐廳、影片、商品這類公開的東西', risk: 0 },
    { k: 'read', n: '讀取帳號資料', d: '已授權的收藏、訂單與個人資料。工作流備份行程時仍需逐次勾選。', risk: 0 },
    { k: 'cart', n: '建立購物車', d: '加入商品但不付款', risk: 1 },
    { k: 'plan', n: '建立行程', d: '新增日曆及待辦', risk: 1 },
    { k: 'music', n: '控制 Spotify', d: '播放、切歌、管理佇列與歌單', risk: 2 },
    { k: 'account', n: '領券與帳號操作', d: '領取優惠券、按讚、收藏、清除登入或丟棄訊息', risk: 2 },
    { k: 'local', n: '安裝瀏覽器', d: '只允許你本人安裝 Fetcher 所需的瀏覽器', risk: 2 },
    { k: 'order', n: '提交訂單', d: '包含取得滴滴叫車連結，仍需到滴滴確認叫車', risk: 2 },
    { k: 'pay', n: '付款操作', d: '每次付款前都要你確認', risk: 2 },
    { k: 'post', n: '發文與傳訊息', d: '發文、留言、傳訊息、群組管理，每次都要你確認', risk: 2 }
  ];
  var ALWAYS = { order: 1, pay: 1, post: 1, music: 1, account: 1, local: 1 };
  var DEFP = { search: 1, read: 1 };                           // 預設只開這兩項唯讀的
  function perms() {
    var p = readGrant(PK), first = p === null;
    var out = {};
    PERMS.forEach(function (x) { out[x.k] = !blocked.has(grantId(PK,x.k)) && (first ? !!DEFP[x.k] : p[x.k] === true); });
    return out;
  }
  function setPerm(k, on) {
    var p = perms();
    if (!Object.hasOwn(p,k)) return false;
    if (on) p[k] = true; else delete p[k]; // 部分設定內的缺省項一律關閉
    return grantSave(PK,p,k,!on);
  }
  // 現在可不可以跑這個工具：{ ok, need, confirm, why }
  function gate(need,snapshot) {
    if(!snapshot && stopped())return {ok:false,need:need,confirm:false,why:'裝置 MCP 已停用或帳號已切換'};
    var p = snapshot||perms();
    if (!Object.hasOwn(p,need)) return { ok:false, need:'unknown', confirm:false, why:'沒有對應的工具權限，請重新取得工具清單' };
    if (!p[need]) {
      var it = PERMS.filter(function (x) { return x.k === need; })[0];
      return { ok: false, need: need, confirm: false, why: '還沒開放「' + (it ? it.n : need) + '」這項權限' };
    }
    return { ok: true, need: need, confirm: !!ALWAYS[need], why: '' };
  }

  /* ---------- 固定參數 ----------
     有些社群 Server 的工具預設會「一直等」：QQ 的 send_message 傳完會等對方回（wait_reply 預設 True、不設上限），
     微信 iLink 那台的 get_messages 帶 wait=true 會等到有新訊息（最久七天）。角色叫它的時候不能讓轉送卡住，
     所以照工具自己的參數表把這幾個參數固定成「不等／等一下就好」，不管那台 Server 是怎麼加進來的。 */
  var FIX = [
    { tool: /^qqbot_wait_event$/, prop: 'timeout_seconds', why: '最多等 20 秒', set: function (sc, args) { var n = Math.floor(Number(args.timeout_seconds)); return { timeout_seconds: n > 0 ? Math.min(n, 20) : 15 }; } },
    { tool: /^send_message$/, prop: 'wait_reply', why: '不等對方回覆', set: function () { return { wait_reply: false }; } },
    { tool: /^get_messages$/, prop: 'wait', why: '不長時間等新訊息', set: function (sc) { var o = { wait: false }; if (sc.timeout) o.timeout = 10000; return o; } },
    { tool: /^wait_for_reply$/, prop: 'timeout', why: '最多等 20 秒', set: function (sc, args) { var v = Number(args && args.timeout); return { timeout: v > 0 && v < 20 ? v : 20 }; } },
    // 抖音那台的下載／OCR 可以指定 save_dir（任意資料夾）：一律存到它自己的預設下載資料夾（~/Downloads/douyinmcp），角色不能挑地方寫檔
    { tool: /^(download|ocr)[_\-]/, prop: 'save_dir', why: '存到它預設的下載資料夾', set: function () { return { save_dir: '' }; } }
  ];
  function props(t) { var sc = t && (t.schema || t.inputSchema); return (sc && sc.properties && typeof sc.properties === 'object') ? sc.properties : {}; }
  // 這個工具會被固定的參數：[{ k, v, why }]
  function fixedArgs(t, args) {
    if (t && t.http) return [];
    var nm = String((t && t.name) || ''), pr = props(t), out = [];
    FIX.forEach(function (f) {
      if (!f.tool.test(nm) || !(f.prop in pr)) return;
      var o = f.set(pr, args || {});
      Object.keys(o).forEach(function (k) { out.push({ k: k, v: o[k], why: f.why }); });
    });
    return out;
  }
  // 真的送出去的參數：呼叫端給的＋固定的（固定的蓋過去）
  function argsFor(t, args) {
    var out = {}, a = args && typeof args === 'object' ? args : {};
    Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    fixedArgs(t, a).forEach(function (f) { out[f.k] = f.v; });
    return out;
  }
  // 確認時要寫清楚「傳給誰／對誰做」：收件人、群號、QQ 號、好友名字
  var TOK = ['to', 'to_user', 'to_users', 'contact_name', 'target', 'targets', 'recipient', 'recipients', 'user_id', 'group_id', 'chat_id', 'friend', 'friends', 'event_id', 'feed_id', 'comment_id', 'notification_id', 'conversation_id'];
  function targets(args) {
    var a = args && typeof args === 'object' ? args : {}, out = [];
    TOK.forEach(function (k) {
      var v = a[k]; if (v == null || v === '') return;
      (Array.isArray(v) ? v : [v]).forEach(function (x) {
        var t = typeof x === 'object' && x ? (x.target || x.id || x.name || JSON.stringify(x)) : x;
        t = String(t).slice(0, 60); if (t && out.indexOf(t) < 0) out.push(t);
      });
    });
    return out;
  }

  /* ---------- Server 清單 ---------- */
  var sourceRevision = Symbol('sourceRevision'), foreign = Symbol('foreign');
  function servers() {
    if(owner()!==initialOwner)return [];
    var all = load(SK, []);
    if (!Array.isArray(all)) return [];
    all = all.filter(s => s && s.id && s.id !== MEMID && typeof s === 'object');
    // 舊清單也要套用已知工具的新權限，不能等到下一次重新測連線。
    all.forEach(function (s) {
      if (blocked.has(grantId(SK,s.id))) s.on = false;
      delete s.builtin;
      s.tools = Array.isArray(s.tools) ? s.tools.filter(t=>t && typeof t.name === 'string') : [];
      if(window.WMCPVault) window.WMCPVault.restore(s);
      else if(s.vaultRef){s.locked=true;s.auth='';s.session='';}
      if (!Array.isArray(s.tools)) s.tools=[];
      const profile = queryProfile(s);
      if (profile) {
        s.memSrc = false;
        s.memWrite = false;
        s.tools = s.tools.filter(t => queryAllowed(profile,t)).map(t => Object.assign(t,{need:'search',title:profile.queries[t.name]}));
      }
      if (rest(s)) s.tools = restTools(s);
      else (s.tools || []).forEach(function (t) { delete t.http; if (knownNeed(t.name)) t.need = needOf(t); });
      (s.tools || []).forEach(function (t) { t[sourceRevision]=s.connectionId||''; if (!profile) t[foreign]=true; });
      if (credentialError(s)) { s.err = credentialError(s); s.tools = []; s.session = ''; }
    });
    return all;
  }
  function needsVault(s) {
    if (window.WMCPVault?.needsSeal) return window.WMCPVault.needsSeal(s);
    return !!(s.auth || s.session || /[?#@%]|\/mcp[-/][a-z0-9_-]{16,}/i.test(s.url || ''));
  }
  // 寫入前嚴格讀取最新清單。讀不到與尚未新增任何服務是兩種不同狀態。
  function serversForWrite() {
    if(!initialOwner || owner()!==initialOwner)throw Error('帳號已切換');
    try {
      const raw=ls().getItem(SK);
      if(raw==null)return [];
      const all=JSON.parse(raw);
      if(Array.isArray(all) && all.every(row=>row && typeof row==='object' && !Array.isArray(row) && row.id))return all;
    } catch (_) { /* 不可用空陣列覆蓋舊清單 */ }
    throw Error('無法讀取目前的服務清單');
  }
  function importPublicServers(rows) {
    const all=serversForWrite();
    if(!Array.isArray(rows)||!rows.length||all.length+rows.length>40)return false;
    const used=new Set(all.map(s=>s.id));
    for (const s of rows) {
      if(!s || !s.id || s.id===MEMID || used.has(s.id) || s.builtin || s.vaultRef || s.on!==false ||
         !s.url || needsVault(s) || s.memSrc || s.memWrite || !Array.isArray(s.tools) || s.tools.length)return false;
      used.add(s.id);
    }
    return save(SK,all.concat(rows.map(s=>({...s,at:Date.now()}))));
  }
  function exportPublicServers() {
    if(!window.WMCPVault?.inspectUrl)throw Error('憑證庫未載入');
    return serversForWrite().filter(s=>s.id!==MEMID && s.transport!=='stdio' && s.url).map(s=>{
      window.WMCPVault.restore(s);
      const address=window.WMCPVault.inspectUrl(s.url);
      if(!address)throw Error('服務網址無法驗證');
      const url=new URL(address.publicUrl);
      return Object.assign({name:maskError(s,s.name||url.hostname),url:url.origin+url.pathname,via:s.via,transport:s.transport,
        ms:s.ms,protocol:s.protocol||'legacy',authType:s.authType},
        rest(s) ? {authName:s.authName||'',rest:JSON.parse(maskError(s,JSON.stringify(s.rest||[])))} : {});
    });
  }
  function putServer(s) {
    if (!s || s.id === MEMID || s.builtin) return null;
    if(owner()!==initialOwner)throw Error('帳號已切換');
    if(s.vaultRef&&!window.WMCPVault)throw Error('憑證庫未載入');
    var all;
    try {all=serversForWrite();} catch (_) {
      if(s.id && !s.on){blocked.add(grantId(SK,s.id));permissionsChanged();}
      return null;
    }
    var i = -1;
    all.forEach(function (x, n) { if (x.id === s.id) i = n; });
    if(i<0 && all.length>=40)throw Error('服務數量已達上限');
    if(!s.id)s.id=uid();
    if(!s.at)s.at=Date.now();
    if(!s.vaultRef&&needsVault(s)){
      if(i<0||all[i].auth!==s.auth||all[i].session!==s.session||all[i].url!==s.url)throw Error('包含憑證的服務請先加密');
    }
    var row=window.WMCPVault?window.WMCPVault.strip(s):s;
    // A locked view is never a source of truth for encrypted fields or cached tools.
    if (s.locked && i>=0) row=Object.assign({},all[i],{on:s.on});
    if(i>=0)all[i]=row;else all.push(row);
    if (!grantSave(SK,all,s.id,i>=0)) return null;
    return s;
  }
  async function saveSecure(s) {
    var vault=window.WMCPVault, old=s.vaultRef;
    if (!s.id) s.id=uid();
    if (!s.at) s.at=Date.now();
    if(owner()!==initialOwner||!initialOwner)throw Error('帳號已切換');
    var before=serversForWrite().find(function(x){return x.id===s.id;});
    if(before&&before.vaultRef!==old)throw Error('憑證已變更，請重新載入');
    var previous=server(s.id);
    if(previous&&previous.locked)throw Error('請回到原帳號解鎖，或建立新連線');
    var same=previous&&JSON.stringify(previous.tools||[])===JSON.stringify(s.tools||[])&&['url','auth','authType','authName','transport','via','protocol'].every(function(key){return (previous[key]||'')===(s[key]||'');});
    s.connectionId=same&&previous.connectionId||uid();
    if (vault) await vault.seal(s);
    else if (needsVault(s)) throw Error('憑證庫未載入');
    try {
      var latest=serversForWrite().find(function(x){return x.id===s.id;});
      if(JSON.stringify(before)!==JSON.stringify(latest))throw Error('服務設定已變更，請重新載入');
      if (!putServer(s)) throw Error('儲存失敗，請檢查本機空間');
    }catch(error){
      if(vault&&s.vaultRef&&s.vaultRef!==old)vault.remove(s.vaultRef).catch(function(){});
      s.vaultRef=old;
      throw error;
    }
    if(vault&&old&&old!==s.vaultRef) vault.remove(old).catch(function(){});
    return s;
  }
  function delServer(id) {
    if(owner()!==initialOwner||server(id)?.locked)throw Error('請使用原帳號及裝置刪除服務');
    var all;
    try {all=serversForWrite();} catch (_) {
      blocked.add(grantId(SK,id));permissionsChanged();
      return false;
    }
    var removed=all.find(function(s){return s.id===id;});
    if (!grantSave(SK,all.filter(function(s){return s.id!==id;}),id,true)) return false;
    if(removed&&window.WMCPVault)window.WMCPVault.remove(removed.vaultRef).catch(function(){});
    return true;
  }
  function server(id) { return servers().filter(function (x) { return x.id === id; })[0] || null; }
  // 現在能用的工具（Server 開著、而且那項權限開著）
  function tools(opt) {
    opt = opt || {};
    var p = perms(), out = [];
    servers().forEach(function (s) {
      if (!s.on) return;
      (s.tools || []).forEach(function (t) {
        if (!opt.all && !p[t.need]) return;
        out.push({ sid: s.id, sname: s.name || s.info && s.info.name || 'MCP', name: t.name, title: t.title, desc: t.desc, schema: t.schema, need: t.need });
      });
    });
    return out;
  }

  /* ---------- 任務中心 ---------- */
  var ST = { wait_auth: '等待授權', running: '執行中', confirm: '等待確認', done: '已完成', failed: '失敗', cancelled: '已取消' };
  function tasks() {
    const list = load(TK, []);
    return Array.isArray(list) ? list.filter(t => t && typeof t.id === 'string') : [];
  }
  function task(t) {
    var all = tasks();
    t.id = t.id || uid(); t.at = t.at || Date.now(); t.state = t.state || 'running';
    if (t.state !== 'confirm') delete t.args;
    all.unshift(t);
    if (!save(TK, all.slice(0, 60))) return null;
    return t;
  }
  function upTask(id, patch) {
    var all = tasks(), hit = null;
    all.forEach(function (t) { if (t.id === id) { for (var k in patch) t[k] = patch[k]; t.upAt = Date.now(); hit = t; } });
    if (hit) {
      if (patch.state && patch.state !== 'confirm') delete hit.args;
      if (patch.result != null) hit.result = hit.state === 'done' ? '已完成' : hit.state === 'cancelled' ? '已停止等待' : '未完成，請確認工具服務和權限';
      if (!save(TK, all)) return null;
    }
    return hit;
  }
  function clearTasks() { return save(TK, []); }

  /* ---------- 操作紀錄 ---------- */
  function log(e) {
    // Keep outcomes for diagnosis, not request text, private tool results or credentials.
    if (e.kind === 'call') e = {...e, note:e.ok === false ? '工具執行未完成' : '已收到回應'};
    var all = load(LK, []) || [];
    all.unshift({ id: uid(), at: Date.now(), kind: e.kind || 'call', sid: e.sid || '', tool: e.tool || '', need: e.need || '', ok: e.ok !== false, note: String(e.note || '').slice(0, 200) });
    save(LK, all.slice(0, 200));
  }
  function logs() { return load(LK, []) || []; }
  function clearLogs() { save(LK, []); return true; }

  /* ---------- 執行一個工具（會過權限閘、會寫任務與紀錄） ----------
     confirm：交易類的工具要你先點頭。呼叫端給 opt.confirmed = true 才會真的做。 */
  function run(sid, name, args, opt) {
    opt = opt || {};
    var s = server(sid);
    if (!s) return Promise.reject(new Error('找不到這台 MCP Server'));
    if (!s.on) return Promise.reject(new Error('這台 MCP Server 是關著的'));
    var t = (s.tools || []).filter(function (x) { return x.name === name; })[0];
    if (!t) return Promise.reject(new Error('這台 Server 沒有「' + name + '」這個工具'));
    args = argsFor(t, args);
    var g = userOnly(t) && opt.cid ? { ok: false, need: t.need, confirm: false, why: '「' + name + '」只有你自己能用，角色不能呼叫' } : gate(t.need);
    if (g.ok && opt.cid) {
      const role = roleGate(opt.cid,sid,t);
      if (!role.ok) g = {...g, ok:false, why:role.why};
      else if (role.confirm) g.confirm = true;
    }
    if (g.ok && (userOnly(t) || moderate(t) || sensitive(t))) g.confirm = true;
    var job = task({ sid: sid, sname: s.name || '', tool: name, title: t.title || name, need: t.need, cid: opt.cid || '', args: g.ok && g.confirm && !opt.confirmed ? args : undefined, state: g.ok ? (g.confirm && !opt.confirmed ? 'confirm' : 'running') : 'wait_auth', why: g.why });
    if (!job) return Promise.reject(new Error('無法保存工具工作，請檢查本機儲存空間後再試'));
    if (!g.ok) { log({ kind: 'blocked', sid: sid, tool: name, need: t.need, ok: false, note: g.why }); return Promise.reject(Object.assign(new Error(g.why), { task: job, need: t.need })); }
    if (g.confirm && !opt.confirmed) {
      log({ kind: 'ask', sid: sid, tool: name, need: t.need, note: '等你確認' });
      return Promise.reject(Object.assign(new Error('這個操作要你先確認'), { task: job, confirm: true, need: t.need }));
    }
    return callVia(s, name, args, opt).then(function (r) {
      // 附近店名可透露位置，操作紀錄只保留結果狀態。
      var summary = privateQQ(t) || /^(fetch_meituan_content|click_target|add_food_to_cart)$/.test(t.name) ? (r.ok ? '已取得回應' : '服務回報失敗') : String(r.text || '');
      upTask(job.id, { state: r.ok ? 'done' : 'failed', result: summary.slice(0, 2000) });
      log({ kind: 'call', sid: sid, tool: name, need: t.need, ok: r.ok, note: summary.slice(0, 120) });
      return r;
    }, function (e) {
      upTask(job.id, { state: e?.name === 'AbortError' ? 'cancelled' : 'failed', result: (e && e.message) || '失敗' });
      log({ kind: 'call', sid: sid, tool: name, need: t.need, ok: false, note: (e && e.message) || '失敗' });
      throw e;
    });
  }

  /* ---------- 瀏覽器直連（對方有開 CORS 才行；本機橋接器 http://localhost 常用這條） ---------- */
  var dseq = 0;
  async function directRpc(srv, method, params, notify, opt) {
    if (queryProfile(srv)) throw Error('地圖查詢僅能經餘溫轉送');
    if (srv.authType === 'warmth') {
      var id = readerId(srv);
      if (!id || stopped()) throw Error('雲端工具網址或帳號已變更');
      if (!token()) throw Error('請先登入餘溫帳號再啟用雲端工具');
      // Discovery is public. Only a tool call needs the current token, on a disposable copy.
      var access = '';
      if (method === 'tools/call') {
        access = typeof TOP.YowenID?.accessToken === 'function' ? await TOP.YowenID.accessToken() : token();
        if (!access || !token()) throw Error('請重新登入餘溫後再試');
        if (opt?.signal?.aborted || stopped() || id !== readerId(srv)) throw cancelled();
        if (srv.id) checkAccess(srv, srv.tools?.find(function (t) { return t.name === params.name; }), opt);
      }
      srv = Object.assign({}, srv, {url:readerURL(id), auth:access, session:''});
    }
    opt = opt || {};
    var proto=version(srv,method);
    if (proto===MODERN) params=metadata(params);
    var msg = { jsonrpc: '2.0', method: method };
    if (!notify) msg.id = ++dseq;
    if (params) msg.params = params;
    var h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': proto };
    if (proto === MODERN) {
      h['Mcp-Method']=method;
      var name=modernName(method,params);
      if(name) h['Mcp-Name']=name;
      Object.assign(h,paramHeaders(srv,method,params));
    } else if (srv.session) h['Mcp-Session-Id'] = srv.session;
    if (srv.authType==='warmth' && readerProject.supabasePublishableKey) h.apikey = readerProject.supabasePublishableKey;
    if (srv.authType==='apikey')h['X-API-Key']=srv.auth;
    else if (srv.auth) h.Authorization = /^(Bearer|Basic|Token)\s/i.test(srv.auth) ? srv.auth : 'Bearer ' + srv.auth;
    if(stopped())return Promise.reject(Error('裝置 MCP 已停用或帳號已切換'));
    return exchange(srv.url, {method:'POST',headers:h,body:JSON.stringify(msg),mode:'cors',credentials:'omit',redirect:'error'},
      {signal:opt.signal,ms:opt.ms || (srv.ms || 30)*1000}, async (r,signal) => {
        const sid = proto!==MODERN && r.headers.get('mcp-session-id');
        if (notify) {
          r.body?.cancel?.().catch(() => {});
          return {sid, ok:r.ok, notice:true};
        }
        return {sid, ok:r.ok, status:r.status, text:await rpcBody(r,msg.id,signal)};
      }).then(({sid,ok,status,notice,text}) => {
        if (notice) { if (ok && sid) srv.session = sid; return null; }
        if (!ok) {
          if (srv.authType === 'warmth' && status === 401) throw Error('請重新登入餘溫後再試');
          const error=Object.assign(new Error('HTTP '+status+(text?'：'+maskError(srv,text).slice(0,160):'')),{status});
          try { error.code=JSON.parse(text).error.code; } catch {}
          throw error;
        }
        let message;
        try { message = JSON.parse(text); } catch {}
        if (!message) throw new Error('回應不是 JSON-RPC（HTTP ' + status + '）');
        checkResponse(message,msg.id);
        if (message.error) throw rpcError(srv,message.error);
        if (message.result == null) throw new Error('MCP 服務未回傳有效結果');
        if (sid) srv.session = sid;
        return cleanResult(srv,message.result);
      }, error => {
        if (error?.name !== 'TypeError') throw error;
        throw new Error('無法連線至 MCP，請檢查網路與跨來源存取設定');
      });
  }
  // Re-read permissions after a confirmation sheet or a session handshake.
  // An old approval is invalid if the server, tool definition or role changed.
  function checkAccess(srv, t, opt = {}) {
    if (opt.signal?.aborted) throw cancelled();
    if (stopped()) throw Error('裝置 MCP 已停用或帳號已切換');
    if (opt.chat && (!opt.cid || !chatOn(opt.cid))) throw new Error('角色工具權限已關閉');
    const builtin = srv.id === MEM.id && srv.builtin && t?.builtin && MEM.tools.includes(t);
    if (srv.id === MEM.id && !builtin) throw new Error('本機工具身分無效');
    const active = builtin ? {on:MEM.on(),tools:MEM.tools} : server(srv.id);
    const tool = active?.tools?.find(entry => entry.name === t?.name);
    if (!active?.on || !tool || !t) throw new Error('工具已停用或移除，請重新選擇');
    if (!builtin && (active.url !== srv.url || active.auth !== srv.auth || active.via !== srv.via ||
        active.authType!==srv.authType || (active.authName||'')!==(srv.authName||'') || active.locked || active.connectionId!==srv.connectionId ||
        active.protocol!==srv.protocol || active.transport !== srv.transport || active.err || JSON.stringify(tool) !== JSON.stringify(t)))
      throw new Error('連線或工具內容已變更，請重新檢查並確認');
    if (opt.mirror && (!active.memSrc || !active.memWrite || !memOn())) throw new Error('記憶同步已停用');
    if (opt.memory && (!active.memSrc || !['read','search'].includes(tool.need))) throw new Error('記憶來源已停用或不是唯讀工具');
    const globalGrant = builtin ? {ok:true} : gate(tool.need);
    if (!globalGrant.ok) throw new Error(globalGrant.why);
    const role = opt.cid ? roleGate(opt.cid,srv.id,tool) : {ok:true};
    if (!role.ok) throw new Error(role.why);
    if ((globalGrant.confirm || role.confirm || userOnly(tool) || moderate(tool) || sensitive(tool)) && !opt.confirmed)
      throw new Error('這個操作要你先確認');
    return active;
  }
  function callVia(srv, name, args, opt) {
    opt = opt || {};
    if (srv.transport === 'stdio') return Promise.reject(new Error('STDIO 請用背景主機或橋接器'));
    if (stopped()) return Promise.reject(Error('裝置 MCP 已停用或帳號已切換'));
    const tool = srv.tools?.find(t => t.name === name);
    const check = () => {
      if (opt.signal?.aborted || stopped()) throw cancelled();
      if (srv.id === MEM.id) throw new Error('本機工具不能透過外部服務呼叫');
      if (srv.id) checkAccess(srv, tool, opt);
    };
    const once = () => {
      check();
      return call(srv, name, args || {}, opt);
    };
    return Promise.resolve().then(once).catch(function (e) {
      if (rest(srv) || !/session (?:not found|expired|invalid)|invalid session|not initiali[sz]ed|未初始化/i.test(String(e && e.message)) && !(srv.session && e.status === 404)) throw e;
      check();
      // Retry a known read only. A timeout or ambiguous result from a write
      // must be checked by the user before another external operation.
      if (srv.info?.proto===MODERN || srv.transport==='sse' || !tool || !['search','read'].includes(tool.need) || sensitive(tool) || userOnly(tool) || moderate(tool))
        throw Object.assign(new Error('MCP 工作階段失效，請先核對執行結果再重新連線。'),{code:'SESSION_EXPIRED'});
      return handshake(srv,{signal:opt.signal}).then(once);
    }).then(async function (r) {
      check();
      var cur = server(srv.id);
      if (cur && cur.url === srv.url && cur.auth === srv.auth && cur.authType===srv.authType && cur.via === srv.via && cur.session !== srv.session) {
        cur.session = srv.session;
        try {await saveSecure(cur);} catch(error) {log({kind:'server',sid:srv.id,ok:false,note:'工作階段未能儲存，請重新測試連線'});}
      }
      return r;
    });
  }

  /* ---------- 角色權限 L0–L4（萬物互聯「角色權限」和聊天裡的 TA 共用同一份） ----------
     存在 warmth.mcp.roles：{ 角色 id 或 '*': { 'sid::工具名': 0..4 } } */
  var RK = keyFor('warmth.mcp.roles');
  var LV = [
    { n: 'L0 禁止', d: '完全不能使用' },
    { n: 'L1 唯讀', d: '只允許查詢資料' },
    { n: 'L2 草稿', d: '可以建立草稿、購物車、行程，但不能直接提交' },
    { n: 'L3 確認執行', d: '每次操作前都要你確認' },
    { n: 'L4 有限自動化', d: '在你核准的範圍內自動執行低風險任務' }
  ];
  // 付款、下單、對外發訊息、刪除：再怎麼開都最多 L3（每次都要你確認）
  var DEL = /delete|remove|drop|destroy|erase|purge|unlink|刪除|删除|清空/i;
  function sensitive(t) { if (!t) return false; if (writes(t)) return true; if (t.http) return !!ALWAYS[t.need] || DEL.test(t.name || '') || personal(t); return AMAP_PLACE.test(t.name) || Object.hasOwn(baiduQueries,t.name) || Object.hasOwn(didiQueries,t.name) || /^(add_food_to_cart|click_target)$/.test(t.name) || !!ALWAYS[t.need] || DEL.test(t.name || '') || !!(t.ann && t.ann.destructiveHint); }
  function maxLv(t) { return userOnly(t) ? 0 : sensitive(t) ? 3 : 4; }
  function roles() { return readGrant(RK) ?? {}; }
  function level(cid, sid, t, snapshot) {
    var r = snapshot || roles();
    if (r === false || blocked.has(grantId(RK,[cid,sid,t.name])) || blocked.has(grantId(RK,['*',sid,t.name]))) return 0;
    var m = r[cid] || r['*'] || {};
    var v = m[sid + '::' + t.name];
    if (v == null) v = (r['*'] || {})[sid + '::' + t.name];
    // 沒設過：唯讀給 L1；購物車、行程給 L2（只能建草稿）；叫車、下單、付款給 L3（每次確認）；發文、刪除、看不懂的禁止
    if (v == null && privateQQ(t)) return 0;  // 私訊交給角色前要先授權
    if (v == null) v = DEL.test(t.name || '') ? 0 : ({ search: 1, read: 1, cart: 2, plan: 2, order: 3, pay: 3, music: 3, account: 3 })[t.need] || 0;
    if(typeof v==='object'){
      if(v.owner!==initialOwner||v.source!==(t[sourceRevision]||''))return 0;
      v=v.level;
    }else if(v===4&&t[sourceRevision])return 0;
    return Math.min(v | 0, maxLv(t));
  }
  function setLevel(cid, sid, t, v) {
    if (!initialOwner || owner()!==initialOwner) throw Error('帳號已切換');
    const r = roles(), key = [cid,sid,t.name];
    if (!r || !cid || ['__proto__','prototype','constructor'].includes(cid)) return false;
    const next = Math.max(0,Math.min(v | 0,maxLv(t)));
    const revoke = next < level(cid,sid,t) || !next;
    r[cid] = {...r[cid], [sid+'::'+t.name]:{level:next,owner:initialOwner,source:t[sourceRevision]||''}};
    return grantSave(RK,r,key,revoke);
  }
  // 這個角色現在能不能跑這個工具：{ ok, confirm, why }
  function roleGate(cid, sid, t, snapshot) {
    if(!snapshot&&stopped())return {ok:false,why:'裝置 MCP 已停用'};
    var lv = level(cid, sid, t, snapshot), need = t.need;
    if (userOnly(t)) return { ok: false, why: '「' + t.name + '」只有你自己能用（登入、掃碼、喚醒、定時器這類），角色不能呼叫' };
    if (lv <= 0) return { ok: false, why: '這個角色沒有「' + t.name + '」的權限（L0）' };
    if (lv === 1 && need !== 'search' && need !== 'read') return { ok: false, why: 'L1 只能查資料，這個工具會改東西' };
    if (lv === 2 && !(need === 'search' || need === 'read' || need === 'cart' || need === 'plan')) return { ok: false, why: 'L2 只能建立草稿，不能直接提交' };
    return { ok: true, level:lv, confirm: lv === 3 || sensitive(t) || moderate(t) };
  }
  // 每位角色「在聊天裡用工具」的總開關（預設開；資料卡可以關）：warmth.mcp.chat { off: { 角色 id: 1 } }
  var CHK = keyFor('warmth.mcp.chat');
  function chatOn(cid) {
    const o = readGrant(CHK);
    return !stopped() && !!cid && o !== false && !blocked.has(grantId(CHK,cid)) && !o?.off?.[cid];
  }
  function setChatOn(cid, on) {
    const o = readGrant(CHK) ?? {};
    if (!o || !cid) return false;
    o.off = {...o.off}; if (on) delete o.off[cid]; else o.off[cid] = 1;
    return grantSave(CHK,o,cid,!on);
  }

  /* ---------- 內建：「餘溫記憶」本機 MCP 服務 ----------
     把餘溫自己的長期記憶（事件簿，頁內後端的 /api/characters/:id/memories，記憶館 os/memory.js 用的同一份）
     包成三個工具：memory.search、memory.list、memory.add。不另外開資料庫。
     搜尋的排序用 yw-mind.js 的 ywMind.rank（和聊天時想起相關的事同一套）。
     不走「工具權限」（那是給外部服務的），只看這裡的總開關和每位角色的等級（預設：查 L1、記 L2）。
     「哪一位角色的記憶」由呼叫端給（聊天裡就是正在說話的那位）。
     記憶來源：使用者在萬物互聯把某台外部 MCP Server 標成「記憶來源」（s.memSrc），聊天時也會去查它；
     勾了「TA 記新記憶時也寫一份過去」（s.memWrite）的，memory.add 成功後同步寫一份。 */
  var MEMK = keyFor('warmth.mcp.mem'), MEMID = 'warmth-memory';
  var KINDS = ['event', 'fact', 'preference', 'promise'];
  var MEMT = [
    { name: 'memory.search', title: '翻記憶', desc: '在你和對方的長期記憶（事件簿）裡找相關的事，意思相近的也找得到，也會帶出很久以前聊過的片段：對方問「你還記得…嗎」、提到過去時用', need: 'read', ann: { readOnlyHint: true },
      schema: { type: 'object', properties: { query: { type: 'string', description: '要找什麼，例如「生日」「上次吵架」' }, limit: { type: 'integer', description: '最多幾條（預設 5）' } }, required: ['query'] } },
    { name: 'memory.list', title: '最近記下的事', desc: '列出最近記下的幾件事，新的在前', need: 'read', ann: { readOnlyHint: true },
      schema: { type: 'object', properties: { limit: { type: 'integer', description: '幾條（預設 6，最多 20）' }, kind: { type: 'string', description: 'event 事件／fact 事實／preference 偏好／promise 約定' } } } },
    { name: 'memory.add', title: '記下來', desc: '把對方說的一件值得記住的事寫進長期記憶：喜好、習慣、計畫、重要經歷、你們的約定。寒暄不用記', need: 'plan', ann: { readOnlyHint: false },
      schema: { type: 'object', properties: { content: { type: 'string', description: '發生了什麼（平實地寫，一句話）' }, kind: { type: 'string', description: 'event／fact／preference／promise' }, importance: { type: 'integer', description: '1–5，預設 3' }, state: { type: 'string', description: '這件事現在的狀態（選填）' } }, required: ['content'] } }
  ];
  MEMT.forEach(function (t) { t.builtin = true; });
  function memOn() { const o = readGrant(MEMK); return !stopped() && o !== false && !blocked.has(grantId(MEMK)) && o?.on !== false; }
  function setMemOn(on) { return grantSave(MEMK, { on: !!on, at: Date.now() }, '', !on); }
  // 頁內後端：在外殼（top）上用 fetch 打 /api/…；從 iframe 呼叫也是交給 top
  function api(path, opt) {
    opt = opt || {};
    var f = null; try { f = TOP.fetch ? TOP.fetch.bind(TOP) : null; } catch (e) { f = null; }
    if (!f) f = window.fetch.bind(window);
    if (opt.signal?.aborted) return Promise.reject(cancelled());
    var init = { signal: opt.signal, method: opt.method || (opt.body !== undefined ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, cache: 'no-store' };
    if (opt.body !== undefined) init.body = JSON.stringify(opt.body);
    return f(path, init).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok || !j) throw new Error((j && j.error) || (r.status === 404 ? '要從餘溫主畫面打開才讀得到記憶' : '讀不到記憶（HTTP ' + r.status + '）'));
        return j;
      });
    }, function (e) { if (e?.name === 'AbortError') throw e; throw new Error('讀不到記憶'); });
  }
  function memLine(m) {
    var d = new Date(Number(m.createdAt) || Date.now());
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(m.content || '').replace(/\s+/g, ' ').slice(0, 120) + (m.state ? '（現在：' + String(m.state).slice(0, 40) + '）' : '');
  }
  function memList(cid,signal) {
    return api('/api/characters/' + encodeURIComponent(cid) + '/memories?view=recall',{signal}).then(function (j) {
      if (signal?.aborted) throw cancelled();
      return ((j && j.memories) || []).filter(function (m) { return m && m.content && !m.retracted && !m.supersededBy && m.state!=='待你同意' && String(m.kind||'').trim().toLowerCase()!=='dream'; });
    });
  }
  function memOut(items, empty) {
    var lines = items.map(function (m, i) { return (i + 1) + '. ' + memLine(m); });
    return { ok: true, text: lines.length ? lines.join('\n') : empty, structured: { items: items.map(function (m) { return { id: m.id, content: m.content, state: m.state || '', kind: m.kind, importance: m.importance, at: m.createdAt }; }) } };
  }
  function memRun(name, args, cid, options = {}) {
    const signal = options.signal;
    if (signal?.aborted) return Promise.reject(cancelled());
    args = args && typeof args === 'object' ? args : {};
    cid = cid || String(args.character_id || '');
    if (!memOn()) return Promise.reject(new Error('「餘溫記憶」在萬物互聯裡關著'));
    if (!cid) return Promise.reject(new Error('要指定是哪一位角色的記憶'));
    if (name === 'memory.search') {
      var q = String(args.query || args.q || '').trim().slice(0, 120), n = Math.max(1, Math.min(10, args.limit | 0 || 5));
      if (!q) return Promise.reject(new Error('要給搜尋的字（query）'));
      return memList(cid,signal).then(function (all) {
        if (options?.from!=null || options?.to!=null) all=all.filter(function(m){
          return (options.from==null || Number(m.createdAt)>=options.from) && (options.to==null || Number(m.createdAt)<options.to);
        });
        var mind = null; try { mind = TOP.ywMind || window.ywMind || null; } catch (e) { mind = window.ywMind || null; }
        var kw = function () { return mind && mind.rank ? mind.rank(all, q, { limit: n }) : all.filter(function (m) { return String(m.content + ' ' + (m.state || '')).indexOf(q) >= 0; }).slice(0, n); };
        // 優先用向量記憶（os/vecmem.js）：意思相近也找得到；不夠的再用關鍵字補，向量那邊不能用就照舊
        var V = null; try { V = TOP.YWVecMem || window.YWVecMem || null; } catch (e) { V = window.YWVecMem || null; }
        if (!V || !V.search || (V.enabled && !V.enabled(cid))) return memOut(kw(), '沒有找到和「' + q + '」有關的記憶');
        return V.search(cid, q, { limit: n + 2, signal, localOnly:!!options?.localOnly,
          from:options?.from, to:options?.to, types:options?.includeChats===false?['mem']:undefined }).then(function (vh) {
          if (signal?.aborted) throw cancelled();
          var byId = Object.create(null); all.forEach(function (m) { byId[m.id] = m; });
          var hit = [], seen = Object.create(null), chats = [];
          vh.forEach(function (h) {
            if (h.type === 'mem' && byId[h.id] && !seen[h.id] && hit.length < n) { seen[h.id] = 1; hit.push(byId[h.id]); }
            else if (h.type === 'msg' && options?.includeChats!==false &&
              (options?.from==null || Number(h.at)>=options.from) &&
              (options?.to==null || Number(h.at)<options.to) && chats.length < 2) chats.push(h);
          });
          if (hit.length < n) kw().forEach(function (m) { if (!seen[m.id] && hit.length < n) { seen[m.id] = 1; hit.push(m); } });
          var out = memOut(hit, chats.length ? '' : '沒有找到和「' + q + '」有關的記憶');
          if (chats.length) {
            // 很久以前聊過、意思相近的對話片段（不是記憶條目，標成「聊過」）
            var lines = chats.map(function (h) { var d = new Date(Number(h.at) || Date.now()); return '聊過 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (h.sender === 'user' ? '對方說' : '你說') + '「' + String(h.text).slice(0, 80) + '」'; });
            out.text = (out.text ? out.text + '\n' : '') + lines.join('\n');
            out.structured.chats = chats.map(function (h) { return { id: h.id, text: h.text, sender: h.sender === 'user' ? 'user' : 'character', at: h.at }; });
          }
          out.structured.semantic = true;
          return out;
        }, function () { if (signal?.aborted) throw cancelled(); return memOut(kw(), '沒有找到和「' + q + '」有關的記憶'); });
      });
    }
    if (name === 'memory.list') {
      var k = KINDS.indexOf(String(args.kind || '')) >= 0 ? String(args.kind) : '', c = Math.max(1, Math.min(20, args.limit | 0 || 6));
      return memList(cid,signal).then(function (all) {
        var a = all.filter(function (m) { return !k || m.kind === k; }).sort(function (x, y) { return (Number(y.createdAt) || 0) - (Number(x.createdAt) || 0); }).slice(0, c);
        return memOut(a, '事件簿裡還沒有記下任何事');
      });
    }
    if (name === 'memory.add') {
      var content = String(args.content || args.text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (!content) return Promise.reject(new Error('沒有內容可以記'));
      var body = { content: content, kind: KINDS.indexOf(String(args.kind || '')) >= 0 ? String(args.kind) : 'event', importance: Math.max(1, Math.min(5, args.importance | 0 || 3)), state: String(args.state || '').slice(0, 120), source: 'chat' };
      if (options.toolSource)body.toolSource=options.toolSource;
      return api('/api/characters/' + encodeURIComponent(cid) + '/memories', { body: body,signal }).then(function (m) {
        if (!m || m.id === 'mem_off') return { ok: false, text: '這位角色的長期記憶是關著的，沒有記下來（記憶館裡可以打開）' };
        if (m.id === 'mem_refused') return { ok: false, text: '這件事沒有記下來：對方更正過，或設成不讓這位角色想起' };
        if (m.result === 'held') return { ok: false, text: '這件事比較敏感，還沒有記下來：要等對方在記憶館按同意才算數' };
        if (m.result === 'same') return { ok: true, text: '這件事本來就記得，沒有另外再記一條', structured: { id: m.id, content: m.content } };
        if (!signal?.aborted && !options.localOnly && (!options.current || options.current())) mirror(cid, content);
        return { ok: true, text: '記下了：「' + content + '」', structured: { id: m.id, content: m.content } };
      });
    }
    return Promise.reject(new Error('「餘溫記憶」沒有「' + name + '」這個工具'));
  }

  /* ---------- 外部的記憶來源 ---------- */
  var SEARCHN = /(^|[_.\-])(search|query|recall|retrieve|find|lookup)([_.\-]|$)|search_memor|搜尋|搜索|查詢|回憶/i;
  var ADDN = /(^|[_.\-])(add|save|store|remember|create|insert|write|upsert)([_.\-]|$)|add_memor|記住|記下|新增/i;
  function memSources() { return servers().filter(function (s) { return s.on && !s.err && s.memSrc && (s.tools || []).length && s.transport !== 'stdio' && (s.transport !== 'sse'||s.via==='direct'); }); }
  function memTool(s, kind) {
    var re = kind === 'add' ? ADDN : SEARCHN, ts = s.tools || [];
    return ts.filter(function (t) { return re.test(t.name) && /memor|記憶|记忆|note|fact/i.test(t.name + ' ' + (t.desc || '')); })[0] || ts.filter(function (t) { return re.test(t.name); })[0] || null;
  }
  // 照工具自己的參數表，把「要找的字／要記的內容」和「這是哪個角色的」填進去
  var QK = ['query', 'q', 'text', 'search', 'keyword', 'keywords', 'question', 'prompt', 'input'];
  var CK = ['content', 'text', 'memory', 'messages', 'message', 'data', 'input', 'note'];
  var UK = ['user_id', 'userId', 'agent_id', 'agentId', 'namespace', 'collection', 'tag', 'tags', 'session_id'];
  function memorySpace(cid){
    var user=owner(), scope=window.YWIdn?.scope||'';
    if(!user||!cid||stopped())throw Error('缺少帳號或角色');
    // Keep the original namespace for ordinary UUID account IDs. Encode
    // separators and include the identity for accounts with subprofiles.
    function part(v){return encodeURIComponent(String(v)).replaceAll('_','%5F');}
    return 'warmth_'+part(user)+(scope?'_'+part(scope):'')+'_'+part(cid);
  }
  function argsFill(t, kind, value, cid) {
    var sc = (t && t.schema) || {}, pr = (sc.properties && typeof sc.properties === 'object') ? sc.properties : {}, req = Array.isArray(sc.required) ? sc.required : [], out = {};
    var keys = Object.keys(pr), main = (kind === 'add' ? CK : QK).filter(function (k) { return k in pr; })[0];
    if (!main) main = req.filter(function (k) { return !pr[k] || !pr[k].type || pr[k].type === 'string'; })[0] || keys[0] || (kind === 'add' ? 'content' : 'query');
    out[main] = main === 'messages' ? [{ role: 'user', content: value }] : (pr[main] && pr[main].type === 'array') ? [value] : value;
    UK.forEach(function (k) { if (k in pr && !(k in out)) out[k] = (pr[k] && pr[k].type === 'array') ? [memorySpace(cid)] : memorySpace(cid); });
    if (kind !== 'add') ['limit', 'top_k', 'topK', 'k', 'n'].forEach(function (k) { if (k in pr && !(k in out)) out[k] = 5; });
    return out;
  }
  // 從外部記憶的回應裡挑出一條一條的記憶（JSON 陣列、{ results: [...] }、或一行一條的文字都認得）
  function hitsOf(r) {
    var raw = r && (r.structured || null), txt = String((r && r.text) || '').trim(), out = [];
    if (!raw && /^[\[{]/.test(txt)) { try { raw = JSON.parse(txt); } catch (e) { raw = null; } }
    var arr = Array.isArray(raw) ? raw : raw && (raw.results || raw.memories || raw.items || raw.data || raw.hits);
    if (Array.isArray(arr)) arr.forEach(function (x) { var v = typeof x === 'string' ? x : x && (x.memory || x.content || x.text || x.value || x.fact || x.note); if (v) out.push(String(v)); });
    else if (txt) txt.split(/\n+/).forEach(function (l) { l = l.replace(/^\s*(?:[-*・•]|\d+[.、)])\s*/, '').trim(); if (l.length > 1) out.push(l); });
    return out.map(function (s) { return s.replace(/\s+/g, ' ').slice(0, 160); }).filter(function (s, i, a) { return s && a.indexOf(s) === i; }).slice(0, 6);
  }
  function memSearchExt(cid, query, options) {
    var list = chatOn(cid)&&memOn()?memSources().filter(function(s){
      return !options?.ids||options.ids.includes(s.id);
    }).slice(0,4):[];
    return Promise.all(list.map(function (s) {
      var t = memTool(s, 'search');
      if (!t) return { sid: s.id, sname: s.name || 'MCP', hits: [], err: '找不到搜尋類的工具' };
      var grant=roleGate(cid,s.id,t);
      if(!['search','read'].includes(t.need)||!gate(t.need).ok||!grant.ok||grant.level!==4||grant.confirm||!hasNamespace(t,'search'))return {sid:s.id,sname:s.name,hits:[],err:'需要角色 L4 唯讀授權與獨立命名空間'};
      return callVia(s, t.name, argsFill(t, 'search', query, cid), { ms:12000, signal:options?.signal, cid:cid, chat:true, memory:true }).then(function (r) {
        if (options?.signal?.aborted || owner()!==initialOwner || stopped())
          return {sid:s.id,sname:s.name,hits:[],err:'已停止'};
        const hits=r.ok?hitsOf(r):[];
        log({ kind: 'call', sid: s.id, tool: t.name, need: 'read', ok: r.ok, note: '記憶來源：' + hits.length + ' 條' });
        return { sid: s.id, sname: s.name || 'MCP', hits, err: r.ok ? '' : String(r.text || '').slice(0, 80) };
      }, function (e) { return { sid: s.id, sname: s.name || 'MCP', hits: [], err: (e && e.message) || '連不上' }; });
    }));
  }
  function hasNamespace(t,kind){
    var fields=props(t);
    return UK.some(function(k){return k!=='tag' && k!=='tags' && Object.hasOwn(fields,k);}) &&
      (kind==='add'?CK:QK).some(function(k){return Object.hasOwn(fields,k);});
  }
  function mirror(cid, content) {
    if(!chatOn(cid)||!memOn())return;
    servers().filter(function (s) { return s.on && !s.err && s.memSrc && s.memWrite; }).forEach(function (s) {
      var t = memTool(s, 'add'); if (!t||s.err||!hasNamespace(t,'add')) return;
      var grant=roleGate(cid,s.id,t);
      if(!gate(t.need).ok||!grant.ok||grant.confirm||grant.level!==4||!['plan','cart'].includes(t.need)) return;
      callVia(s, t.name, argsFill(t, 'add', content, cid), { ms: 12000, cid, mirror:true }).then(function (r) {
        log({ kind: 'call', sid: s.id, tool: t.name, need: 'cart', ok: r.ok, note: '同步寫入記憶來源' });
      }, function (e) { log({ kind: 'call', sid: s.id, tool: t.name, need: 'cart', ok: false, note: '同步寫入失敗' }); });
    });
  }
  var MEM = {
    id: MEMID, name: '餘溫記憶', desc: '餘溫自己的長期記憶（事件簿、記憶館），包成本機 MCP 服務', tools: MEMT,
    on: memOn, setOn: setMemOn, run: memRun,
    sources: memSources, searchExt: memSearchExt, toolOf: memTool
  };

  function scheduleSlot(f,now) {
    if (!f?.on || !Array.isArray(f.steps) || !f.steps.length) return '';
    const hm = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    if (f.trig === 'daily' && f.at === hm) {
      const slot = [now.getFullYear(),now.getMonth()+1,now.getDate(),hm].join('-');
      return slot === f.lastSlot ? '' : slot;
    }
    if (f.trig === 'every') {
      const last = Math.max(+f.last || 0,+f.scheduledAt || 0);
      if (last && now.getTime()-last >= Math.max(5,f.mins|0 || 30)*60000) return 'interval-'+now.getTime();
    }
    return '';
  }

  window.WMCP = {
    didi, baidu, queryProfile,
    scheduleSlot: scheduleSlot,
    PERMS: PERMS, ALWAYS: ALWAYS, STATES: ST, PROTO: PROTO,
    ready: ready, relayHealth, relay: fn, credentialError: credentialError, readerURL: readerURL, readerId: readerId,
    connect: connect, list: list, pages: pages, call: call, run: run, rpc: rpc, callVia: callVia, direct: directRpc,
    exportPublicServers, importPublicServers, needsVault, watchServer,
    servers: servers, server: server, putServer: putServer, saveSecure:saveSecure, delServer: delServer, tools: tools,
    checkAccess: checkAccess, perms: perms, setPerm: setPerm, gate: gate, needOf: needOf,
    privateQQ: privateQQ, userOnly: userOnly, moderate: moderate, actionWarning: actionWarning, fixedArgs: fixedArgs, argsFor: argsFor, targets: targets,
    tasks: tasks, task: task, upTask: upTask, clearTasks: clearTasks,
    log: log, logs: logs, clearLogs: clearLogs,
    role: { LEVELS: LV, DEL: DEL, level: level, setLevel: setLevel, gate: roleGate, sensitive: sensitive, maxLv: maxLv, roles: roles },
    chatOn: chatOn, setChatOn: setChatOn, stopped:stopped, stop:stop, routingState:routingState, owner:owner,keyFor:keyFor,
    rest: { is: rest, any: restAny, tools: restTools, AUTH: REST_AUTH, personal: personal },
    MEM: MEM
  };
})();
