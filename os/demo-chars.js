/* 各畫面的「設計稿示範角色」換成 App 裡真的角色（連上 App＝WOS.live 才做；原型模式照舊）
 *
 * 設計稿把沈硯、江逾白、顧聞舟（有些頁還有媽媽、林主任）寫死在各頁的名單裡。刪掉這些角色、或帳號裡本來就沒有，
 * 他們還是會出現在電話、短信、好友名單、鬧鐘、相簿、備忘錄、心情日曆、衣櫥……；自己建立的角色反而不在。
 * 這支檔案在每一頁載入後：
 *   - 名單換成 App 裡的角色（官方＋自己建立的，不含路人 NPC）；名字對上設計稿內建的三位就沿用設計稿的樣子與台詞，
 *     其他角色借設計稿的外觀樣板、換上自己的名字與顏色，台詞用不帶人設的句子（有 AI 的地方用你的 AI 照人設寫；時鐘、備忘錄批註不替 TA 編台詞）。
 *   - 指向已經不在的角色的舊資料（示範的通話紀錄、短信、範例筆記、相簿分類……）拿掉或改成「只有你」。
 *   - 一位角色都沒有：名單就是空的，不放示範角色。
 * 代號（key）跟 os/adapters.js 的 slotKey 一樣：沈硯 yan、江逾白 bai、顧聞舟 zhou，其他 c＋角色編號末 12 碼。
 * 朋友圈另外在 os/moments-live.js；信箱在 os/adapters.js（Letters）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__demoChars) return;
  window.__demoChars = true;

  var SLOT = { __proto__: null, '沈硯': 'yan', '江逾白': 'bai', '顧聞舟': 'zhou' };
  var TPL3 = ['yan', 'bai', 'zhou'];
  function keyOf(ch) { return SLOT[ch.name] || ('c' + String(ch.id).replace(/[^\w]/g, '').slice(-12)); }
  function lastChar(name) { var a = Array.from(String(name || '？')); return a[a.length - 1] || '？'; }
  function hashHue(str) { var h = 0; str = String(str || ''); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h % 360; }
  /** 角色的顏色（hex，有些頁拿顏色去混色，要 #RRGGBB） */
  function hex(h, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12, c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  }
  function colorsOf(ch) { var h = hashHue(ch.name + ch.id); return { bg: hex(h, 34, 62), ink: hex(h, 40, 14), tint: 'hsla(' + h + ',40%,62%,.45)' }; }
  const owner=W.draftOwner?.(), lists=new Map();
  let retired=false;
  function current() {
    return !retired && W.draftOwner?.()===owner && W.isCurrentProfile?.()!==false;
  }
  function invalidate() {
    for(const query of lists.values())query.ctrl.abort();
    lists.clear();
  }
  function chars(view='contacts') {
    if(!current())return Promise.resolve(null);
    if(lists.has(view))return lists.get(view).ready;
    const ctrl=new AbortController(), query={ctrl};
    lists.set(view,query);
    const path='/api/characters'+(view?'?view='+view:'');
    query.ready=W.api(path,{signal:ctrl.signal}).then(rows=>{
      // A failed or partial list is not an empty address book. In particular
      // it must not prune conversations, notes or settings as a side effect.
      if(!current() || ctrl.signal.aborted || lists.get(view)!==query)return null;
      if(!Array.isArray(rows) || rows.some(c=>!c || typeof c.id!=='string' || !c.id || typeof c.name!=='string' || !c.name))
        throw new Error('角色名單未完整載入');
      const seen=new Set(), out=[];
      for(const c of rows) {
        if(c.kind==='npc')continue;
        // SMS can represent two characters with the same name or legacy suffix.
        const k=view==='sms-list'?c.id:keyOf(c);
        if(seen.has(k))continue;
        seen.add(k);
        out.push(c);
      }
      return out;
    }).catch(()=>{
      if(lists.get(view)===query)lists.delete(view);
      return null;
    });
    return query.ready;
  }
  function refreshOn(fn, onRosterEdit) {
    let timer=0,visible=true,pending=false;
    function refresh() {
      invalidate();
      clearTimeout(timer);
      pending=true;
      if(visible && current())timer=setTimeout(()=>{
        if(!visible || !current())return;
        pending=false;
        fn();
      },300);
    }
    const off=W.on(ev=>{
      if(ev?.type!=='refresh')return;
      if(ev.scope==='all' || ev.scope==='characters' || (onRosterEdit && String(ev.scope).startsWith('characters:'))){
        onRosterEdit?.(ev);
        refresh();
      }
    });
    const hide=W.onVisibility?.(show=>{
      visible=show;
      if(show && pending)refresh();
    });
    const stop=W.onOwnerChange?.(()=>{
      retired=true;
      clearTimeout(timer);
      invalidate();
    });
    function leave() {
      pending=true;
      clearTimeout(timer);
      invalidate();
    }
    window.addEventListener('pagehide',leave);
    return ()=>{
      window.removeEventListener('pagehide',leave);
      clearTimeout(timer);
      if(typeof off==='function')off();
      hide?.();stop?.();
    };
  }
  function demoSafe(base, ghost) { return W.demoSafe ? W.demoSafe(base, ghost) : base; }
  function clip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }
  /** 簡短的人設（給 AI 用） */
  function profile(ch) {
    var d = ch.data || {}, sp = d.speech || {}, out = ['名字：' + ch.name];
    [['occupation', '職業'], ['age', '年齡'], ['relation', '和對方的關係'], ['persona', '人設'], ['personality', '個性'], ['background', '背景']].forEach(function (p) {
      var v = d[p[0]]; if (Array.isArray(v)) v = v.join('、'); if (v != null && typeof v !== 'object' && String(v).trim()) out.push(p[1] + '：' + clip(v, 240));
    });
    if (sp.notes) out.push('說話的方式：' + clip(sp.notes, 160));
    if (Array.isArray(sp.catchphrases) && sp.catchphrases.length) out.push('口頭禪：' + sp.catchphrases.slice(0, 4).join('、'));
    return out.join('\n');
  }
  function ask(system, prompt, max, signal) {
    return W.api('/api/ai/design', { signal, body: { system: String(system).slice(0, 7000), prompt: String(prompt).slice(0, 3000), maxTokens: max || 300 } }).then(function (r) {
      var t = String((r && r.text) || '').replace(/\[\[[^\]]*\]\]/g, '').trim().replace(/^["「『]+|["」』]+$/g, '').trim();
      if (!t) throw new Error('AI 沒有回話');
      return t;
    });
  }

  // ============================================================
  // 主畫面：電話（聯絡人、通話紀錄）、「大家在做什麼」「TA 的心情」小組件、桌面朋友圈小組件的名字
  // ============================================================
  // The phone book and the dialer must share one exact role ID, including
  // when two roles have identical names or the same shortened slot.
  if (W.page==='Home' && W.live) W.homePhone=true;
  W.adapt('Home', function (inst) {
    if (!W.live || !inst || !inst.WHO || inst.__demoChars) return;
    inst.__demoChars = true;
    const templates=inst.WHO, book=inst.wosPhone={
      rows:new Map(), status:'loading', retry:load, revision:0, sync,
      canDial:()=>valid() && visible && !pending && !active && book.status==='ready'
    };
    let active=null, stopped=false, pending=true, visible=false, timer=null;
    const owner=W.draftOwner?.();
    function valid() { return !stopped && W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner; }
    function cancel() {
      clearTimeout(timer);
      timer=null;
      if (!active) return;
      const read=active;
      active=null;
      pending=true;
      read.abort();
    }
    // Older cached Home scenes lack the update hook, so keep their
    // eager behaviour until the matching template has been activated.
    function wanted() { return visible && (inst.needsPhoneBook?.() ?? true); }
    function sync() {
      if (stopped) return;
      if (!wanted()) {
        if (timer || active) cancel();
      } else if (pending && !timer && !active) load();
    }
    function refresh() {
      if (!valid()) return;
      pending=true;
      if (timer) return;
      cancel();
      // Coalesce notifications without letting a busy roster delay the
      // first read indefinitely. No polling or retry timer behind another app.
      if (wanted()) timer=setTimeout(load,32);
    }
    function unchanged(list) {
      if (book.status!=='ready' || book.rows.size!==list.length) return false;
      const current=book.rows.values();
      for (const row of list) {
        const prev=current.next().value;
        if (!row || !prev || prev.id!==row.id || prev.name!==row.name ||
            prev.presence!==row.presence || prev.kind!==row.kind) return false;
      }
      return true;
    }
    function replace(list,status) {
      const previous=book.rows, slots=new Map(), rows=new Map(), people=Object.create(null);
      for (const [key,ch] of previous) slots.set(ch.id,key);
      const unique=new Map();
      for (const ch of list) {
        if (!ch?.id || !ch.name || ch.kind==='npc' || unique.has(ch.id)) continue;
        unique.set(ch.id,ch);
      }
      // Keep surviving slots stable on rename and reorder. Do not attach
      // an old call or an open contact sheet to a new owner of the slot.
      const reserved=new Set([...unique.keys()].map(id=>slots.get(id)).filter(Boolean));
      for (const ch of unique.values()) {
        let k=slots.get(ch.id);
        if (!k) {
          k=Object.hasOwn(SLOT,ch.name) ? SLOT[ch.name] : 'c'+String(ch.id).replace(/[^\w]/g,'').slice(-12);
          if (reserved.has(k) || rows.has(k)) k='phone:'+ch.id;
        }
        rows.set(k,ch);
        const color=colorsOf(ch);
        const t=Object.hasOwn(templates,k) ? templates[k] : {};
        const presence=typeof ch.presence==='string' ? ch.presence.trim() : '';
        const person=people[k]={...t, who:ch.name, mark:t.mark || lastChar(ch.name),
          color:t.color || color.bg, ink:t.ink || color.ink, tint:t.tint || color.tint,
          status:presence || '餘溫角色',dot:presence ? (/離線|忙碌|offline|busy/i.test(presence)?'var(--wk-line-2)':'var(--wk-ok)') : 'var(--wk-ink-3)'};
        if (inst.CTN) inst.CTN[k]=[ch.name,person.mark,person.color,person.ink];
        if (inst.CSCTN) {
          const label=inst.CSCTN[k]=[ch.name,person.mark,person.color];
          if (ch.name==='玄') inst.CSCTN.xuan=label;
          if (ch.name==='喬安') inst.CSCTN.qiao=label;
        }
      }
      for (const key of previous.keys()) if (!rows.has(key)) {
        if (inst.CTN) delete inst.CTN[key];
        if (inst.CSCTN) delete inst.CSCTN[key];
      }
      const same=k=>!k || rows.has(k) && rows.get(k).id===previous.get(k)?.id;
      const rec=inst.state.rec.filter(r=>r.id>5 && same(r.k));
      if (!same(inst.state.contact)) inst.setState({contact:null});
      book.rows=rows;
      book.status=status;
      book.revision++;
      inst.WHO=people;
      // SMS previews are memoized by their stored text. A changed contact
      // also invalidates the label, even when that text has not changed.
      if (status==='ready' && inst._extInputs?.delete('warmth.msg')) inst._readWidgets?.();
      inst.setState({rec});
    }
    async function load() {
      if (!valid()) return;
      cancel();
      if (!wanted()) { pending=true; return; }
      pending=false;
      const ctrl=active=new AbortController();
      if (book.status==='error') { book.status='loading'; W.refresh(); }
      try {
        const list=await W.api('/api/characters?view=phone',{signal:ctrl.signal});
        if (active!==ctrl || !valid()) return;
        if (!Array.isArray(list)) throw new Error('聯絡人格式錯誤');
        if (!unchanged(list)) replace(list,'ready');
      } catch (err) {
        if (active!==ctrl || !valid() || ctrl.signal.aborted) return;
        // A failed read must not discard prior contacts or a valid call log.
        book.status='error';
        W.refresh();
      } finally {
        if (active===ctrl) active=null;
      }
    }
    function stop() {
      if (stopped) return;
      stopped=true; cancel();
      replace([],'closed');
    }
    W.onOwnerChange?.(stop);
    window.addEventListener('wos:discard',stop,{once:true});
    W.on(ev=>{
      if (ev?.type==='refresh' && (!ev.scope || /^(all$|characters?($|:))/.test(ev.scope))) refresh();
    });
    inst.WHO=Object.create(null);
    // 設計稿的五筆示範通話（編號 1–5）和電話圖示上那個「1」未接不是真的：一開始就拿掉，只留這次真的打進打出的
    inst.setState({rec:(inst.state.rec || []).filter(r=>r.id>5),missed:0});
    function visibleChanged(show) {
      visible=show;
      sync();
    }
    if (W.onVisibility) W.onVisibility(visibleChanged);
    else visibleChanged(true);
  });

  // ============================================================
  // 短信：聯絡人裡的角色換成 App 裡的角色；示範的對話拿掉；自己建立的角色用你的 AI 照人設回簡訊
  // ============================================================
  W.adapt('Messages', function (inst) {
    if (!W.live || !inst || !inst.CT || inst.__demoChars) return;
    inst.__demoChars = true;
    var T = {}, custom = {}, byKey = {};
    TPL3.forEach(function (k) { if (inst.CT[k]) T[k] = inst.CT[k].slice(); });
    function isDemo(k) { var c = inst.CT[k]; return c && c[7] === 'npc'; }
    let generation=0;
    function apply() {
      const run=++generation;
      chars('sms-list').then(function (list) {
        const data=inst.state.data;
        if (run!==generation || !current() || !data?.convs || inst._blocked || inst._retired) return;
        if (!list) {
          if (inst._rosterPending) inst.setState({rosterFailed:true});
          return;
        }
        // Display slots are not identities. A rename, short-lived disappearance
        // or colliding suffix must not transfer a draft or prompt to another actor.
        const slots=new Map(), old=new Map(), held=[], convs={};
        for (const ch of list) {
          const k=keyOf(ch);
          if(!slots.has(k))slots.set(k,[]);
          slots.get(k).push(ch);
        }
        const addOld=(c,k)=>{
          const key=c.actor ? 'id:'+c.actor : 'key:'+k;
          if(old.has(key)) held.push(c);
          else old.set(key,{c,k});
        };
        for (const [k,c] of Object.entries(data.convs)) {
          if (inst.CT[k] && !isDemo(k)) convs[k]=c;
          else addOld(c,k);
        }
        for(const c of data.held||[])addOld(c,c.slot);
        custom={}; byKey={};
        for (const [base,rows] of slots) {
          // Keep a previously assigned primary slot even if the roster order changes.
          const primary=rows.find(ch=>old.get('id:'+ch.id)?.k===base) ||
            rows.reduce((a,b)=>a.id<b.id?a:b);
          for (const ch of rows) {
            const k=ch===primary ? base : 'sms:'+ch.id;
            const key=old.has('id:'+ch.id)?'id:'+ch.id:rows.length===1?'key:'+k:null;
            const oldItem=key && old.get(key)?.c;
            if (oldItem) old.delete(key);
            const c=colorsOf(ch), d=ch.data||{};
            byKey[k]=ch;
            convs[k]=oldItem?.actor===ch.id ? oldItem : { ...(oldItem || inst.newConv()), actor:ch.id };
            if (T[k]) inst.CT[k]=[ch.name].concat(T[k].slice(1));
            else {
              custom[k]=1;
              inst.CT[k]=[ch.name,lastChar(ch.name),c.bg,c.ink,'',ch.label || clip(d.occupation || d.relation || '好友',18),'friend','npc'];
            }
          }
        }
        // Keep retired conversations outside the active collection consumed by
        // the desktop, widgets, diary picker, search results and model context.
        for (const {c,k} of old.values()) {
          if (inst._seeded && !c.actor && !c.slot) continue;
          held.push(c.slot===k?c:{...c,slot:k});
        }
        for(const job of active.values())if(byKey[job.id]?.id!==job.actor)cancel(job);
        for(const k of Object.keys(inst.CT))if(isDemo(k) && !byKey[k])delete inst.CT[k];
        const dirty=Object.keys(convs).length!==Object.keys(data.convs).length ||
          Object.keys(convs).some(k=>convs[k]!==data.convs[k]) || held.length!==(data.held||[]).length;
        const st={rosterFailed:false};
        if(dirty)st.data={...data,convs,held};
        const same=k=>!k || (convs[k] && (!data.convs[k]?.actor || data.convs[k].actor===convs[k].actor));
        if(!same(inst.state.cur)) Object.assign(st,{cur:'',view:'list',sheet:'',quote:null,arg:null,confirm:null,typing:''});
        if(!same(inst.state.banner?.id))st.banner=null;
        if(!same(inst.state.typing))st.typing='';
        if(inst.state.sheet==='row' && !same(inst.state.arg))Object.assign(st,{sheet:'',arg:null});
        inst._seeded=false;
        inst._listMemo=null;
        inst._rosterPending=false;
        inst.setState(st);
        if(dirty)inst.persist();
        inst.reschedule?.();
      });
    }
    inst.retryRoster=apply;
    // 自己建立的角色沒有設計稿寫好的回覆：用你的 AI 照 TA 的人設回一則簡訊
    const active=new Map(),submitted=new Set();
    const typing=new Map();
    function end(job) {
      clearTimeout(job.timer);
      if(active.get(job.mid)===job)active.delete(job.mid);
      if(typing.get(job.id)!==job)return;
      typing.delete(job.id);
      if(current())inst.setState(s=>s.typing===job.id?{typing:''}:null);
    }
    function cancel(job) {job.read.abort();end(job)}
    function cancelAll() {for(const job of active.values())cancel(job)}
    window.addEventListener('pagehide',cancelAll);
    W.onOwnerChange?.(cancelAll);
    var origReply = inst.replyTo;
    inst.replyTo = async function (id, mid, extra) {
      if (!custom[id]) return origReply.apply(inst, arguments);
      const ch=byKey[id];
      const identity=JSON.stringify([id,mid]);
      if(!ch || !current() || inst._retired || inst._blocked || active.has(mid) || submitted.has(identity))return;
      if(inst.state.data?.convs[id]?.msgs.find(m=>m.id===mid)?.aiRequested)return;
      const read=new AbortController(),job={id,mid,read,actor:ch.id};
      active.set(mid,job);
      function valid(){
        const cv=inst.state.data?.convs[id];
        return current() && !inst._retired && !inst._blocked && !read.signal.aborted && active.get(mid)===job &&
          byKey[id]?.id===ch.id && cv && !cv.block && cv.msgs.some(m=>m.id===mid && !m.gone && m.from==='me');
      }
      function receipt(){
        const d=inst.state.data;
        if(d.cfg?.receipts)inst.patchMsg(id,mid,{st:'read'});
      }
      try {
        if(!valid())return;
        job.timer=setTimeout(()=>{
          if(!valid())return;
          receipt();
          job.seen=true;
          if(inst.state.data.cfg.typing){typing.set(id,job);inst.setState({typing:id})}
        },900);
        const detail=await W.api('/api/characters/'+encodeURIComponent(ch.id)+'?view=sms-persona',{signal:read.signal});
        if(!valid())return;
        if(!detail?.data || detail.id!==ch.id || detail.name!==ch.name)
          throw new Error('聯絡人已變更，請重新開啟簡訊');
        const cv=inst.state.data.convs[id];
        const recent=[];
        for (let i=cv.msgs.length-1; i>=0 && recent.length<10; i--) if (!cv.msgs[i].gone) recent.push(cv.msgs[i]);
        var hist = recent.reverse().map(function (m) { var t = m.text || (m.card ? '[' + (m.card.n || m.card.k || '卡片') + ']' : (m.t === 'voice' ? '[語音]' : '')); return t ? (m.from === 'me' ? '對方：' : ch.name + '：') + clip(t, 80) : ''; }).filter(Boolean).join('\n');
        var sys = ['你是「' + ch.name + '」，玩家在「餘溫」App 裡的虛構角色。現在你們用手機簡訊（SMS）聯絡。', '', profile(detail), '',
          '規則：繁體中文；像真的在傳簡訊，一到兩句、不超過 40 字；照你的個性和說話方式；不寫旁白和動作；不提到你是 AI；不寫露骨或性的內容。'].join('\n');
        // A delayed delivery callback can arrive even after a quick error.
        // An ambiguous network result is not permission for another paid call.
        if (inst.claimReply && !(await inst.claimReply(id,mid,read.signal,valid)))return;
        if (!valid())return;
        submitted.add(identity);
        job.asked=true;
        if(submitted.size>512)submitted.delete(submitted.values().next().value);
        const t=await ask(sys, '最近的簡訊：\n' + hist + '\n\n用「' + ch.name + '」的身分回下一則簡訊（只寫內容）。', 160,read.signal);
        if(!valid())return;
        if(!job.seen)receipt();
        inst.npcMsg(id, clip(t.replace(new RegExp('^' + ch.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[：:]\\s*'), ''), 120), true);
      } catch(e) {
        if(!valid())return;
        inst.toastMsg(/設定|provider|模型/.test(String(e && e.message)) ? '要先到「我的 → 連線與服務 → AI 設定」選好模型，' + ch.name + ' 才會回簡訊' : ch.name + ' 現在沒辦法回簡訊：' + (e && e.message || '連線失敗'));
      } finally { end(job) }
    };
    apply();
    refreshOn(apply,ev=>{
      const id=String(ev.scope).startsWith('characters:')?ev.scope.slice(11):'';
      for (const job of active.values()) if (id===job.actor && !job.asked) cancel(job);
    });
  });

  // ============================================================
  // 我：好友／黑名單＝App 裡的角色；加入、移出黑名單是真的拉黑（保留聊天紀錄）
  // ============================================================
  // 名單讀不到回 null（跟「一位都沒有」分開）；block 是真的拉黑／解除，聊天紀錄保留
  window.WarmthChars = {
    list: function () { return chars(''); }, key: keyOf, mark: lastChar, on: refreshOn,
    color: function (ch) { var c = colorsOf(ch); return { yan: ['#6E6A8A', '#F4F1FA'], bai: ['#F0A868', '#3A2410'], zhou: ['#7FA59B', '#0E2420'] }[keyOf(ch)] || [c.bg, c.ink]; },
    block: function (ch, on) {
      return W.api('/api/characters/' + encodeURIComponent(ch.id) + '/block', { body: { on: !!on, keepHistory: true, mode: 'restore' } })
        .then(function (r) { invalidate(); return r; }, function (e) { invalidate(); throw e; });
    }
  };

  // ============================================================
  // 時鐘：叫你起床的人＝App 裡的角色；指向已經不在的角色的鬧鐘改成一般鈴聲
  // 設計稿三位的固定台詞照舊（響鈴畫面標「範例」）；其他角色不放台詞，不替 TA 編句子
  // ============================================================
  W.adapt('Clock', function (inst) {
    if (!W.live || !inst || !inst.WHO || !inst.state || inst.__demoChars) return;
    inst.__demoChars = true;
    var base = inst.WHO, T = {};
    TPL3.forEach(function (k) { if (base[k]) T[k] = Object.assign({}, base[k]); });
    function apply() {
      chars().then(function (list) {
        if (!list) return;
        var keys = { sys: 1 };
        list.forEach(function (ch) {
          var k = keyOf(ch), c = colorsOf(ch); keys[k] = 1;
          base[k] = T[k] ? Object.assign({}, T[k], { n: ch.name }) : { n: ch.name, mark: lastChar(ch.name), bg: c.bg, ink: c.ink, tint: c.tint, line: '', tline: '' };
        });
        Object.keys(base).forEach(function (k) { if (!keys[k]) delete base[k]; });
        var fix = function (a) { return a && a.who && !keys[a.who] ? Object.assign({}, a, { who: 'sys' }) : a; };
        var st = { alarms: (inst.state.alarms || []).map(fix) };
        if (inst.state.ed) st.ed = fix(inst.state.ed);
        if (inst.state.ring) st.ring = fix(inst.state.ring);
        inst.setState(st);
      });
    }
    apply(); refreshOn(apply);
  });

  // ============================================================
  // 相簿：「和誰」的分類、分享對象＝App 裡的角色；照片上標著已經不在的角色就改成「只有你」
  // ============================================================
  W.adapt('Photos', function (inst) {
    if (!W.live || !inst || !inst.WHO || !inst.state || inst.__demoChars) return;
    inst.__demoChars = true;
    var base = inst.WHO, T = {};
    TPL3.forEach(function (k) { if (base[k]) T[k] = Object.assign({}, base[k]); });
    function apply() {
      chars().then(function (list) {
        if (!list) return;
        var keys = {};
        list.forEach(function (ch) {
          var k = keyOf(ch), c = colorsOf(ch); keys[k] = 1;
          base[k] = T[k] ? Object.assign({}, T[k], { n: ch.name }) : { n: ch.name, mark: lastChar(ch.name), bg: c.bg, ink: c.ink, reply: '看到了，拍得很好。' };
        });
        Object.keys(base).forEach(function (k) { if (!keys[k]) delete base[k]; });
        var ph = inst.state.photos;
        if (Array.isArray(ph) && ph.some(function (p) { return p.who && !keys[p.who]; })) inst.setState({ photos: ph.map(function (p) { return p.who && !keys[p.who] ? Object.assign({}, p, { who: '' }) : p; }) });
        else inst.setState({});
        if (inst.state.album && !keys[inst.state.album] && ['fav', 'rain', 'shot'].indexOf(inst.state.album) < 0) inst.setState({ album: null });
      });
    }
    apply(); refreshOn(apply);
  });

  // ============================================================
  // 備忘錄：「分享給 TA」的對象＝App 裡的角色；範例筆記裡寫著已經不在的角色、而且你沒改過的，拿掉；
  // 已經不在的角色留的留言、建議、共用設定一起拿掉
  // ============================================================
  W.adapt('Notes', function (inst) {
    if (!W.live || !inst || !inst.TAS || inst.__demoChars) return;
    inst.__demoChars = true;
    var base = inst.TAS, T = {};
    TPL3.forEach(function (k) { if (base[k]) T[k] = Object.assign({}, base[k]); });
    inst.TAS = demoSafe(base, { n: '已刪除的角色', mark: '?', c: '#8A92B0', ink: '#ffffff' });
    var NAMES = ['沈硯', '江逾白', '顧聞舟', '小白', '顧醫師'];
    function apply() {
      chars().then(function (list) {
        if (!list) return;
        var keys = {}, names = {};
        list.forEach(function (ch) {
          var k = keyOf(ch), c = colorsOf(ch); keys[k] = 1; names[ch.name] = 1;
          base[k] = T[k] ? Object.assign({}, T[k], { n: ch.name }) : { n: ch.name, mark: lastChar(ch.name), c: c.bg, ink: c.ink };
        });
        Object.keys(base).forEach(function (k) { if (!keys[k]) delete base[k]; });
        var db = inst.state.db;
        if (!db || !Array.isArray(db.notes)) return;
        // 設計稿的範例筆記：仍是 App 寫的範例（備忘錄記的範例記號和指紋對得上，你沒改過）而且提到已經不在的示範角色 → 拿掉
        var gone = function (n) {
          if (typeof inst.isSample !== 'function' || !inst.isSample(n, '', true)) return false;
          var txt = n.title + ' ' + n.blocks.map(function (b) { return (typeof b.v === 'string' ? b.v : '') + ' ' + (b.body || ''); }).join(' ');
          var who = Object.keys(n.share || {}).concat((n.cmts || []).map(function (c) { return c.who; }), (n.sugs || []).map(function (x) { return x.who; }));
          return NAMES.some(function (x) { return txt.indexOf(x) >= 0 && !names[x]; }) || who.some(function (k) { return k && !keys[k]; });
        };
        var dirty = false;
        var notes = db.notes.filter(function (n) { if (gone(n)) { dirty = true; return false; } return true; }).map(function (n) {
          var sh = n.share || {}, cm = n.cmts || [], sg = n.sugs || [];
          var bad = Object.keys(sh).some(function (k) { return !keys[k]; }) || cm.some(function (c) { return c.who && !keys[c.who] && c.src !== 'ai'; }) || sg.some(function (x) { return x.who && !keys[x.who]; });
          if (!bad) return n;
          dirty = true;
          var sh2 = {}; Object.keys(sh).forEach(function (k) { if (keys[k]) sh2[k] = sh[k]; });
          return Object.assign({}, n, { share: sh2, cmts: cm.filter(function (c) { return !c.who || keys[c.who] || c.src === 'ai'; }), sugs: sg.filter(function (x) { return !x.who || keys[x.who]; }) });
        });
        if (dirty) { inst.setState({ db: Object.assign({}, db, { notes: notes }) }); if (typeof inst.persist === 'function') setTimeout(function () { inst.persist(); }, 0); }
        var pr = inst.state.presence;
        if (pr && Object.keys(pr).some(function (k) { return !keys[k]; })) { var p2 = {}; Object.keys(pr).forEach(function (k) { if (keys[k]) p2[k] = pr[k]; }); inst.setState({ presence: p2 }); }
        if (inst.state.cur && !db.notes.some(function (n) { return n.id === inst.state.cur; })) inst.setState({ cur: null });
      });
    }
    apply(); refreshOn(apply);
  });

  // ============================================================
  // 心情日曆自行取得主卡指定的一人，毋須再讀一次名單。

  // ============================================================
  // 衣櫥：幫誰換裝＝App 裡的角色（借設計稿三位的紙娃娃樣板，換上自己的名字和顏色）；送禮紀錄裡已經不在的角色拿掉
  // ============================================================
  W.adapt('Closet', function (inst) {
    if (!W.live || !inst || !inst.CHARS || !inst.state || inst.__demoChars) return;
    inst.__demoChars = true;
    var base = inst.CHARS, T = {};
    TPL3.forEach(function (k) { if (base[k]) T[k] = Object.assign({}, base[k]); });
    var ghost = Object.assign({}, T.yan || {}, { n: '還沒有角色' });
    inst.CHARS = demoSafe(base, ghost);
    function apply() {
      chars().then(function (list) {
        if (!list) return;
        var keys = {};
        list.forEach(function (ch, i) {
          var k = keyOf(ch), c = colorsOf(ch); keys[k] = 1;
          if (T[k]) base[k] = Object.assign({}, T[k], { n: ch.name });
          else base[k] = Object.assign({}, T[TPL3[i % 3]] || ghost, { n: ch.name, c: c.bg, ink: c.ink,
            wear: ['這樣穿好看嗎？', '你挑的，我就穿。', '嗯，這套不錯。'], gift: ['給我的？謝謝。', '我會好好穿的。', '你怎麼知道我喜歡這個。'] });
        });
        Object.keys(base).forEach(function (k) { if (!keys[k]) delete base[k]; });
        var s = inst.state, db = s.db, st = {}, first = Object.keys(keys)[0];
        if (db) {
          var chs = Object.assign({}, db.chars || {}), dirty = false;
          Object.keys(keys).forEach(function (k) { if (!chs[k] && base[k].def) { chs[k] = Object.assign({}, base[k].def); dirty = true; } });
          Object.keys(chs).forEach(function (k) { if (!keys[k]) { delete chs[k]; dirty = true; } });
          if (dirty) st.db = Object.assign({}, db, { chars: chs });
        }
        if (s.ch && !keys[s.ch.who] && first) st.ch = Object.assign({}, s.ch, { who: first, say: null });
        if (s.rm && s.rm.who !== 'me' && !keys[s.rm.who]) st.rm = Object.assign({}, s.rm, { who: 'me', cmp: null });
        if (s.tr && s.tr.who && s.tr.who !== 'me' && !keys[s.tr.who]) st.tr = Object.assign({}, s.tr, { who: 'me' });
        inst.setState(st);
        if (st.db && typeof inst.persist === 'function') setTimeout(function () { inst.persist(); }, 0);
        // 聊天室「TA 的世界 → 角色裝扮」：sessionStorage「warmth.closet.char」＝角色 id，直接換到幫這位換裝；用過就拿掉
        var want = ''; try { want = sessionStorage.getItem('warmth.closet.char') || ''; if (want) sessionStorage.removeItem('warmth.closet.char'); } catch (e) { want = ''; }
        var one = want && list.filter(function (ch) { return String(ch.id) === want; })[0];
        if (one && keys[keyOf(one)] && typeof inst.rmWho === 'function') { inst.setState({ pg: '', stack: [], sheet: '', tab: 'home' }); inst.rmWho(keyOf(one)); }
      });
    }
    apply(); refreshOn(apply);
    document.addEventListener('wos:shown', function () { try { if (sessionStorage.getItem('warmth.closet.char')) apply(); } catch (e) { /* 略過 */ } });
  });

  // ============================================================
  // 介面工作室只拿排序與姓名。實際文字要在前景明確選擇才讀。
  // ============================================================
  W.adapt('Studio', function (inst) {
    if (!W.live || !inst || !inst.CHARS || !inst.state || inst.__demoChars) return;
    inst.__demoChars=true;
    const base=inst.CHARS,T={},fill=['在嗎？','剛剛想到你。','我在呀','那等一下聊？','好'];
    for(const k of TPL3)if(base[k])T[k]={...base[k],m:base[k].m.slice()};
    inst.CHARS=demoSafe(base,{n:'TA',i:'T',av:'linear-gradient(140deg, #8FB8FF, #C7A8FF)',st:'在線',m:fill});
    function apply() {
      chars('studio').then(list=>{
        if(!list || !current())return;
        inst.clearExcerpt?.(false);
        const rank=c=>c.rank>0?c.rank:Infinity;
        const ordered=list.slice().sort((a,b)=>rank(a)-rank(b));
        for(const k of Object.keys(base))delete base[k];
        for(const ch of ordered){
          const k=keyOf(ch), c=colorsOf(ch), t=T[k];
          base[k]={n:ch.name,i:lastChar(ch.name),av:t?t.av:'linear-gradient(140deg, '+c.bg+', '+c.ink+')',
            st:t?t.st:'在線',m:t?t.m.slice():fill.slice(),reader:ch.rank==null?'':ch.id};
        }
        const bind=inst.state.bindWho;
        inst.setState(bind && bind!=='all' && !base[bind] ? {bindWho:'all'} : {});
      });
    }
    apply(); refreshOn(apply);
  });
})();
