/* 信箱只載入目前一頁的信封。信件內文留在帳號的本機資料庫。 */
(function () {
  'use strict';
  const limit=16;
  const key=id=>'mail:'+id;
  const date=ms=>{const d=new Date(ms);return (d.getMonth()+1)+' 月 '+d.getDate()+' 日';};
  const endpoint=id=>'/api/letters/'+encodeURIComponent(id);

  function node(tag,cls,text) {
    const n=document.createElement(tag);
    n.className=cls;
    if (tag==='button') n.type='button';
    if (text!=null) n.textContent=text;
    return n;
  }
  // Only the visible portion of the address book owns DOM. Keep the
  // scroll container and focus stable across pointer, IME and key events.
  function recipientList(picker,search,list,{current,select,describe}) {
    const body=node('div','mail-rows'), empty=node('p','mail-empty','沒有符合的角色');
    const rendered=new Map();
    let source, items=[], query, height=56, active=-1, frame, composing=false, dirty=false;
    let previous;
    list.id='mail-options';
    list.setAttribute('role','listbox');
    list.setAttribute('aria-labelledby','mail-recipients');
    list.tabIndex=0;
    search.setAttribute('aria-controls',list.id);
    list.append(body);
    empty.setAttribute('role','status');
    list.after(empty);
    function choose(index) {
      const row=items[index];
      if (!picker.open || !row || dirty || composing) return;
      select(row);
    }
    function draw() {
      if (!items.length || !picker.open) return;
      // Safari can report a negative or overshooting scrollTop during bounce.
      const viewport=list.clientHeight;
      const top=Math.max(0,Math.min(list.scrollTop,items.length*height-viewport));
      const first=Math.floor(top/height);
      const last=Math.min(items.length,Math.ceil((top+viewport)/height));
      const start=Math.max(0,first-4), end=Math.min(items.length,last+4);
      if(active<first || active>=last)active=Math.min(first,items.length-1);
      if(previous && previous.start===start && previous.end===end && previous.active===active && previous.height===height)return;
      previous={start,end,active,height};
      for (const [i,b] of rendered) {
        if (i>=start && i<end) continue;
        rendered.delete(i);
        b.remove();
      }
      // Keep the accessibility tree in the same order even on reverse scroll.
      let next=null;
      for(let i=end-1;i>=start;i--){
        let b=rendered.get(i);
        if(!b){
          const ch=items[i], style=describe(ch);
          b=node('button','mail-contact');
          b.id='mail-option-'+i;
          b.tabIndex=-1;
          b.setAttribute('role','option');
          b.setAttribute('aria-setsize',String(items.length));
          b.setAttribute('aria-posinset',String(i+1));
          b.setAttribute('aria-label',ch.name);
          b.setAttribute('aria-selected',String(ch.k===current()));
          const badge=node('span','mail-initial',style.mark);
          badge.setAttribute('aria-hidden','true');
          badge.style.backgroundColor=style.color;
          badge.style.color=style.ink;
          b.append(badge,node('span','mail-name',ch.name));
          b.title=ch.name;
          b.onclick=()=>{if (items[i]===ch && rendered.get(i)===b) choose(i)};
          rendered.set(i,b);
          body.insertBefore(b,next);
        }
        if(b.style.height!==height+'px'){
          b.style.top=(i*height)+'px';
          b.style.height=height+'px';
        }
        b.classList.toggle('mail-active',i===active);
        next=b;
      }
      if(rendered.has(active))list.setAttribute('aria-activedescendant',rendered.get(active).id);
      else list.removeAttribute('aria-activedescendant');
    }
    function reset() {
      previous=null;
      list.removeAttribute('aria-activedescendant');
      body.replaceChildren();
      rendered.clear();
    }
    function update() {
      frame=0;
      if(!picker.open || !source)return;
      if(dirty&&!composing){
        dirty=false;
        const text=search.value.trim().normalize('NFKC').toLowerCase();
        if(query!==text){
          query=text;
          items=[];
          for(const ch of source.values()){
            if(text && !(ch.search??=String(ch.name).normalize('NFKC').toLowerCase()).includes(text))continue;
            items.push(ch);
          }
          reset();
          list.scrollTop=0;
          active=items.length?0:-1;
          list.hidden=!items.length;
          empty.hidden=!!items.length;
        }
      }
      if(!items.length)return;
      const total=items.length*height+'px';
      if(body.style.height!==total)body.style.height=total;
      draw();
    }
    function queue(){
      if(!frame && picker.open)frame=requestAnimationFrame(update);
    }
    function measure(){
      const value=Math.max(56,Math.ceil(parseFloat(getComputedStyle(list).fontSize)*2.7+16));
      if(Number.isFinite(value) && value!==height){
        const y=list.scrollTop/height;
        height=value;
        body.style.height=items.length*height+'px';
        list.scrollTop=y*height;
      }
    }
    const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{
      if(picker.open){measure();queue();}
    }):null;
    function move(index) {
      if(!items.length)return;
      active=Math.max(0,Math.min(items.length-1,index));
      const y=active*height, top=list.scrollTop, bottom=top+list.clientHeight;
      if(y<top)list.scrollTop=y;
      else if(y+height>bottom)list.scrollTop=y+height-list.clientHeight;
      draw();
      list.focus({preventScroll:true});
    }
    function keydown(e){
      if(composing || e.isComposing || e.keyCode===229 || e.altKey || e.ctrlKey || e.metaKey)return;
      const atSearch=e.target===search;
      if(atSearch && !['ArrowDown','ArrowUp'].includes(e.key))return;
      if(dirty){
        cancelAnimationFrame(frame);
        update();
      }
      if(!items.length)return;
      const page=Math.max(1,Math.floor(list.clientHeight/height));
      const target={Home:0,End:items.length-1,ArrowDown:atSearch?0:active+1,
        ArrowUp:atSearch?items.length-1:active-1,PageDown:active+page,PageUp:active-page};
      if(Object.hasOwn(target,e.key)){
        e.preventDefault();
        move(target[e.key]);
      }else if(!atSearch && (e.key==='Enter'||e.key===' ')){
        e.preventDefault();
        if(!e.repeat)choose(active);
      }
    }
    search.addEventListener('keydown',keydown);
    list.addEventListener('keydown',keydown);
    list.addEventListener('scroll',queue,{passive:true});
    search.addEventListener('compositionstart',()=>{composing=true});
    search.addEventListener('compositionend',()=>{composing=false;dirty=true;queue()});
    search.addEventListener('input',()=>{dirty=true;queue()});
    function clear(){
      cancelAnimationFrame(frame);
      frame=0;
      resize?.disconnect();
      reset();
      source=query=undefined;
      items=[];
      dirty=composing=false;
      search.value='';
      body.style.height='';
    }
    picker.addEventListener('close',()=>{if(!picker.open)clear()});
    return {
      clear,
      show(contacts,message) {
        if(!picker.open){
          clear();
          picker.showModal();
          search.focus({preventScroll:true});
          resize?.observe(list);
        }
        source=contacts;
        query=undefined;
        list.setAttribute('aria-busy',String(!source && !message));
        empty.textContent=message||(source?'沒有符合的角色':'正在更新收件人…');
        if(!source){
          reset();
          items=[];
          empty.hidden=false;
          list.hidden=true;
          return;
        }
        dirty=true;
        measure();
        cancelAnimationFrame(frame);
        update();
      }
    };
  }
  function mount(inst,W,{status,write,demoSafe,hashHue,hsl,lastChar}) {
    const root=W.root(), rack=document.getElementById('rack');
    const confirm=document.getElementById('lt3d')?.previousElementSibling;
    let lastFocus;
    if (confirm?.classList.contains('gls')) {
      confirm.setAttribute('role','alertdialog');
      confirm.setAttribute('aria-modal','true');
      confirm.setAttribute('aria-label','燒掉這封信？');
      confirm.addEventListener('keydown',e=>{
        if (!inst.state.confirm) return;
        if (e.key==='Escape') { e.preventDefault(); if (!mutation) inst.cancelBurn(); }
        if (e.key==='Tab') {
          const buttons=confirm.querySelectorAll('button');
          e.preventDefault();
          buttons[document.activeElement===buttons[0]?1:0]?.focus({preventScroll:true});
        }
      });
    }
    const nav=node('nav','mail-pager');
    const newer=node('button','mail-page','較新'),older=node('button','mail-page','較早');
    const label=node('span','mail-label');
    nav.setAttribute('aria-label','信箱分頁');
    label.setAttribute('aria-live','polite');
    nav.append(newer,label,older);
    const saved=node('button','mail-saved','☆ 收藏');
    saved.setAttribute('aria-label','只看收藏的來信');
    saved.onclick=()=>inst.setFilter('in',!current.saved);
    root.append(nav,saved);
    status.setAttribute('aria-live','polite');
    const samples=['yan','bai','zhou'].map(k=>inst.WHO[k]||{});
    // The design document enumerates all keys. A role's colors and
    // monogram are needed only for a visible envelope or recipient.
    const cards=Object.create(null);
    function display(key) {
      const i=cards[key];
      if(typeof i!=='number')return i;
      const {name}=contacts.get(key), h=hashHue(name);
      return cards[key]={...samples[i%samples.length],name,mark:lastChar(name),
        color:hsl(h,32,58),ink:hsl(h,40,14),set:i%inst.SETS.length,place:'收件地址'};
    }
    const roles=typeof Proxy==='function'?new Proxy(cards,{get:(_,k)=>display(k)}):cards;
    inst.WHO=demoSafe(roles,{name:'已移除',mark:'?',color:'#8A92B0',ink:'#fff',set:0,place:''});
    let retired=false, contacts=null, roster=0, loadedRoster=-1, pending=true, error='', seq=5000, pageNumber=1;
    let current={filter:'all'}, cursors={}, request=null, reading=null, unread=0, reloadTimer, clock;
    let mutation=null, photoVersion=0, importing=false, intent=null, notice=null, maxBody;
    let retry=null, requestedFilter='', latestIncoming=null;
    const live=()=>!retired && W.isCurrentProfile?.()!==false;
    const visible=()=>live() && !document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered');
    const browsing=()=>inst.state.view==='list' && !inst.state.cfm && inst.state.sel==null && !inst.state.burn && !inst.state.block;
    function warn(e) {
      if (live() && e?.name!=='AbortError') W.toast(e?.message || '信箱暫時無法使用，請稍後再試');
    }
    function updateChrome() {
      const s=inst.state, ready=live() && browsing();
      const loading=!!request && !s.letters.length;
      saved.hidden=!ready;
      saved.setAttribute('aria-pressed',String(!!current.saved));
      saved.textContent=current.saved?'★ 收藏':'☆ 收藏';
      nav.hidden=!ready || !(cursors.newer || cursors.older);
      newer.disabled=!cursors.newer || !!request;
      older.disabled=!cursors.older || !!request;
      label.textContent=request?'讀取中':'第 '+pageNumber+' 頁';
      status.hidden=!ready || !!(s.letters.length && !error);
      status.disabled=!error;
      status.textContent=error || (loading?'正在整理信箱…':!contacts?.size?'先加入角色，再寫第一封信。':current.saved?'還沒有收藏的來信':
        ({draft:'抽屜裡還沒有草稿',in:'還沒有收到信',out:'還沒有寄出的信',all:'這裡還沒有信，寫一封給 TA 吧。'})[s.filter]);
      if (write) write.disabled=!contacts?.size || !live();
      rack?.setAttribute('aria-busy',String(!!request));
    }
    // 名稱可能重複，收件一律使用完整 ID。通訊錄不必隨信件逐頁重新抓取。
    function bindContacts(list) {
      for (const k of Object.keys(roles)) delete roles[k];
      contacts=new Map();
      list.forEach((ch,i)=>{
        const k=key(ch.id);
        contacts.set(k,{id:ch.id,name:ch.name,k});
        cards[k]=i;
        if(roles===cards)display(k);
      });
    }
    function header(row,prev) {
      const who=key(row.characterId);
      const item={id:prev?.id || ++seq,sid:row.id,who,dir:row.dir,ts:row.createdAt,date:date(row.createdAt),
        title:row.title||'一封信',set:row.style??roles[who]?.set??0,body:'',revision:row.revision};
      if (!inst.SETS[item.set]) item.set=0;
      if (row.dir==='in') {
        item.read=row.readAt!=null;
        item.fav=!!row.favorite;
        if (row.locked && !item.read) {
          item.locked=true;
          item.when=row.anniversary||'指定的日子';
          item.asks=prev?.asks||0;
        }
      } else if (row.dir==='out') {
        item.sent=row.createdAt;
        item.eta=row.dueAt||item.sent;
        item.state=row.status==='pending'?'transit':row.readAt!=null?'read':'delivered';
      }
      return item;
    }
    function stopLoading() {
      clearTimeout(reloadTimer);
      request?.abort();
      request=null;
      reading?.abort();
      reading=null;
    }
    async function load(target=current,num=pageNumber,reset=false) {
      if (!live()) return;
      if (!browsing() || mutation || reading) { pending=true; return; }
      stopLoading();
      pending=false;
      error='';
      const ctrl=request=new AbortController();
      const {signal}=ctrl;
      requestedFilter=target.filter;
      updateChrome();
      const q=new URLSearchParams({...target,limit:String(limit)});
      const revision=roster, fetchRoles=loadedRoster!==revision || !contacts;
      try {
        const [v,list]=await Promise.all([
          W.api('/api/letters?'+q,{signal}),
          fetchRoles ? W.api('/api/characters?view=contacts',{signal}) : null
        ]);
        if (signal.aborted || !live()) return;
        if (!browsing() || reading || mutation) { pending=true; return; }
        if (!Array.isArray(v?.rows) || (fetchRoles && !Array.isArray(list))) throw Error('讀取信箱失敗');
        // 若較新的角色事件在查詢期間抵達，不讓舊快照蓋過新名單。
        if (revision!==roster) return load(target,num,reset);
        if (list) { bindContacts(list); loadedRoster=revision; }
        if (!v.rows.length && num>1) return load({filter:target.filter},1,true);
        const old=new Map(inst.state.letters.map(l=>[l.sid,l]));
        const letters=v.rows.map(row=>header(row,old.get(row.id)));
        if (letters.some(l=>!contacts.has(l.who))) { roster++; throw Error('收件人已變更'); }
        const incoming=letters.find(l=>l.dir==='in');
        if (incoming && num===1 && target.filter==='all') {
          if (!reset && latestIncoming && !incoming.read && !incoming.locked &&
              incoming.ts>latestIncoming.ts && !old.has(incoming.sid)) notice=incoming;
          latestIncoming={ts:incoming.ts};
        }
        current=target;
        pageNumber=num;
        cursors={newer:v.newer,older:v.older};
        unread=v.unread;
        maxBody=v.bodyMax;
        const to=contacts.has(inst.state.to)?inst.state.to:contacts.keys().next().value||'';
        inst.setState({letters,filter:target.filter,to,seq:seq+1,rackOp:1,now:Date.now()});
        if (reset) inst.initScroll();
        if (notice) {
          const letter=notice;
          notice=null;
          inst.notify(inst.WHO[letter.who].name+' 寄來一封信',letter.who,
            {label:'拆開',run:()=>inst.openLetter(letter.id)});
        }
      } catch (e) {
        if (signal.aborted || !live()) return;
        error='暫時讀不到信箱，點此重試';
        retry=()=>load(target,num,reset);
        warn(e);
      } finally {
        if (request===ctrl) {
          request=null;
          requestedFilter='';
          updateChrome();
          schedule();
        }
      }
    }
    function schedule() {
      clearTimeout(reloadTimer);
      if (pending && !error && !request && !reading && !mutation && browsing() && visible())
        reloadTimer=setTimeout(()=>load(),70);
    }
    const selection=()=>current.saved?{filter:'in',saved:'1'}:{filter:current.filter};
    newer.onclick=()=>cursors.newer && load({...selection(),newer:cursors.newer},Math.max(1,pageNumber-1),true);
    older.onclick=()=>cursors.older && load({...selection(),older:cursors.older},pageNumber+1,true);
    status.onclick=()=>{ if (error) retry?.(); };
    inst.setFilter=(filter,onlySaved=false)=>{
      if (!live() || mutation || (filter===requestedFilter && !error)) return;
      inst.stop();
      inst.dropSel(true);
      stopLoading();
      inst.setState({filter,letters:[],rackOp:1,block:false});
      cursors={};
      void load(onlySaved?{filter,saved:'1'}:{filter},1,true);
    };
    // 只在打開時取得內文。畫面、信件版本或帳號切換後丟棄遲來的回應。
    const open=inst.openLetter, go=inst.cfmGo, alt=inst.cfmAlt, tap=inst.tapCard;
    async function inspect(letter,show,selected=false) {
      if (!letter || !live() || letter.locked || reading || mutation || inst.state.view!=='list') return;
      const ctrl=reading=new AbortController(), signal=ctrl.signal;
      const sid=letter.sid, id=letter.id;
      const valid=()=>live() && !signal.aborted && inst.get(id)?.sid===sid && inst.state.view==='list' &&
        (!selected || inst.state.cfm?.id===id);
      try {
        if (request) { request.abort(); request=null; pending=true; }
        const first=letter.dir==='in' && !letter.read;
        if (selected) inst.setState({cfm:{...inst.state.cfm,asking:true}});
        const data=await W.api(endpoint(sid)+(first?'/read':''),first?{body:{},signal}:{signal});
        if (!valid()) return;
        if (data?.id!==sid || typeof data.body!=='string') throw Error('讀取內容失敗，請重試');
        if ((data.revision??null)!==(letter.revision??null)) {
          inst.dropSel(true); pending=true;
          throw Error('這封信已更新，請再打開一次');
        }
        if (first) unread=Math.max(0,unread-1);
        if (selected) inst.setState({cfm:{...inst.state.cfm,asking:false}});
        inst.patchL(id,{body:data.body,photo:data.photo||null,timing:data.timing||0});
        show();
        if (letter.dir==='draft') inst.setState({when:data.timing||0});
      } catch (e) {
        if (!signal.aborted) {
          if (live() && selected && inst.state.cfm?.id===id) inst.setState({cfm:{...inst.state.cfm,asking:false}});
          if (e.status===404) { inst.dropSel(true); pending=true; }
          warn(e);
        }
      } finally {
        if (reading===ctrl) reading=null;
        updateChrome();
        schedule();
      }
    }
    inst.openLetter=id=>inspect(inst.get(id),()=>open.call(inst,id));
    inst.cfmGo=()=>{
      const l=inst.get(inst.state.cfm?.id);
      if (l?.locked) return go.call(inst);
      return inspect(l,()=>go.call(inst),true);
    };
    inst.cfmAlt=()=>{
      const l=inst.get(inst.state.cfm?.id);
      if (l?.state==='transit') return inspect(l,()=>alt.call(inst),true);
      reading?.abort(); reading=null;
      alt.call(inst);
    };
    inst.tapCard=(id,index)=>{
      if (live() && !reading && !mutation && !request) tap.call(inst,id,index);
    };

    const picker=node('dialog','mail-picker');
    const title=node('h2','','選擇收件人'), search=node('input','mail-search'), list=node('div','mail-contacts');
    const close=node('button','mail-close','取消');
    search.type='search';
    search.placeholder='搜尋角色名稱';
    search.setAttribute('aria-label',search.placeholder);
    title.id='mail-recipients';
    picker.setAttribute('aria-labelledby',title.id);
    close.onclick=()=>picker.close();
    picker.append(title,search,list,close);
    document.body.append(picker);
    const recipients=recipientList(picker,search,list,{
      current:()=>inst.state.to,
      describe:ch=>roles[ch.k],
      select(ch){
        if(live() && inst.state.view==='write' && loadedRoster===roster && contacts?.get(ch.k)===ch)inst.setState({to:ch.k});
        picker.close();
      }
    });
    let lookup, refreshFrame;
    function stopLookup() {
      cancelAnimationFrame(refreshFrame);
      refreshFrame=0;
      lookup?.abort();
    }
    picker.addEventListener('close',()=>{if(!picker.open)stopLookup()});
    // One refresh can invalidate many individual names in a single frame.
    // Block stale clicks immediately, then read only the latest directory.
    function refreshPicker(){
      if(!picker.open || refreshFrame)return;
      lookup?.abort();
      recipients.show(null);
      refreshFrame=requestAnimationFrame(()=>{
        refreshFrame=0;
        if(picker.open)void chooseRole();
      });
    }
    async function chooseRole() {
      if(!visible() || inst.state.view!=='write')return;
      lookup?.abort();
      if(contacts && loadedRoster===roster)return recipients.show(contacts);
      const revision=roster, ctrl=lookup=new AbortController();
      recipients.show(null);
      const valid=()=>!ctrl.signal.aborted && revision===roster && picker.open &&
        visible() && inst.state.view==='write';
      try{
        const list=await W.api('/api/characters?view=contacts',{signal:ctrl.signal});
        if(!valid())return;
        if(!Array.isArray(list))throw Error('收件人名單無法讀取');
        const selected=inst.state.to, prior=contacts?.get(selected)?.name;
        bindContacts(list);
        loadedRoster=revision;
        if(contacts.get(selected)?.name!==prior)inst.setState({to:selected});
        recipients.show(contacts);
      }catch{
        if(valid())recipients.show(null,'無法更新收件人，請關閉後重試。');
      }finally{if(lookup===ctrl)lookup=null}
    }
    function favorite(l) {
      return act('正在保存…',async()=>{
        const target=!l.fav;
        inst.patchL(l.id,{fav:target});
        try {
          const r=await W.api(endpoint(l.sid)+'/favorite',{body:{favorite:target}});
          if (!r || r.id!==l.sid || r.favorite!==target) throw Error('收藏未更新，請重試');
        } catch(e) {
          if (live()) inst.patchL(l.id,{fav:l.fav});
          throw e;
        } finally { pending=true; }
      });
    }
    function recall(l) {
      return act('正在收回…',async()=>{
        const r=await W.api(endpoint(l.sid)+'/recall',{body:{revision:l.revision}});
        if (!live()) return;
        if (r?.draft!==true || r.id!==l.sid) throw Error('寄送狀態已更新，請重新核對');
        inst.stop();
        inst.dropSel(true);
        pending=true;
        current={filter:'draft'}; pageNumber=1; cursors={};
        inst.setState({view:'list',filter:'draft',letters:[],trackId:null,readId:null,retTrack:false});
        inst.notify('已取消寄送，原稿放回抽屜。',null,null);
      });
    }
    const render=inst.renderVals.bind(inst), update=inst.componentDidUpdate.bind(inst);
    const still=()=>document.documentElement.hasAttribute('data-fluid-still') ||
      window.top.WarmthFluid?.policy.motion===false || matchMedia('(prefers-reduced-motion: reduce)').matches;
    inst.renderVals=()=>{
      const s=inst.state;
      // 信件仍能按 ID 查整份通訊錄。設計稿列舉收件鈕時只需要目前的一位。
      const all=inst.WHO, one=Object.create(all);
      if (roles[s.to]) one[s.to]=roles[s.to];
      let v;
      try { inst.WHO=one; v=render(); }
      finally { inst.WHO=all; }
      // 保留設計稿的信紙、印章和手寫效果，只替換資料和可用操作。
      v.unr={op:unread?1:0,text:unread+' 封還沒拆'};
      v.filters[1].hasBadge=unread>0;
      v.filters[1].badge=unread;
      v.rcpts=s.view==='write' ? [{...v.rcpts.find(r=>r.on==='true'),
        aria:'更換收件人，目前為 '+inst.WHO[s.to].name,mark:inst.WHO[s.to].name+' ﹀',
        color:'var(--wk-surface-solid,#353956)',ink:'var(--wk-ink,#fff)',on:'true',op:1,ring:'none',pick:chooseRole}] : [];
      if (maxBody) {
        v.onDraft=ev=>inst.setState({draft:ev.target.value});
        v.wbar.count=Array.from(s.draft||'').length+' / '+maxBody;
      }
      const l=s.view==='read' && inst.get(s.readId);
      if (l?.dir==='in') v.acts.items[1].run=()=>favorite(l);
      if (l?.dir==='out') {
        const transit=l.state==='transit';
        Object.assign(v.acts.items[0],{name:transit?'收回抽屜':'燒掉',icon:transit?inst.ICON.edit:inst.ICON.flame,
          ink:transit?'var(--wk-ink,#eee)':'var(--wk-bad,#e56a78)',run:transit?()=>recall(l):inst.askBurn});
      }
      if (s.view==='seal' && !s.when) v.ask.sub='送達前可從寄出頁收回。';
      if (reading) v.cfm.p1='正在讀信…';
      if (mutation) v.ask.sub=mutation;
      if (s.cfm && inst.get(s.cfm.id)?.locked && !s.cfm.asking) v.cfm.p1='詢問能否提前拆信';
      return v;
    };
    // 原型的每秒整頁重畫只用於倒數，在清單和背景完全停下。
    function syncClock() {
      const s=inst.state;
      const l=inst.get(s.view==='track'?s.trackId:s.cfm?.id);
      const on=visible() && l?.state==='transit' && !l.ff && l.eta>Date.now();
      if (on && !clock) clock=setInterval(()=>inst.setState({now:Date.now()}),1000);
      if (!on && clock) { clearInterval(clock); clock=null; }
    }
    inst.componentDidUpdate=(p,s)=>{
      update(p,s);
      if (!live()) return;
      if (inst.state.confirm && !s?.confirm) {
        lastFocus=document.activeElement;
        confirm?.querySelector('button:last-of-type')?.focus({preventScroll:true});
      } else if (!inst.state.confirm && s?.confirm && lastFocus) {
        if (!inst.state.burn && inst.state.view===s.view) lastFocus.focus({preventScroll:true});
        lastFocus=null;
      }
      updateChrome();
      syncClock();
      if (browsing()) schedule();
    };
    // 計時器執行完就從元件移除，離開時仍可整批取消未執行的工作。
    inst.later=(ms,fn)=>{
      const timer=setTimeout(()=>{
        const i=inst.timers.indexOf(timer);
        if (i>=0) inst.timers.splice(i,1);
        if (live()) fn();
      },ms);
      inst.timers.push(timer);
      return timer;
    };
    const oldSeal=inst.startSeal.bind(inst),oldOpen=inst.openSel.bind(inst),oldStart=inst.startWrite;
    inst.startWrite=()=>{
      if (!contacts?.size || !live()) { W.toast('請先加入角色'); return; }
      oldStart();
    };
    inst.startSeal=data=>{
      const text=data?.draft??inst.state.draft;
      if (!text?.trim()) { W.toast('請先寫信'); return; }
      if (maxBody && Array.from(text.trim()).length>maxBody) { W.toast('信件最多 '+maxBody+' 字，請縮短內容'); return; }
      if (importing) { W.toast('照片正在處理'); return; }
      if (!contacts?.has(data?.to??inst.state.to)) {
        W.toast('收件人已移除，請重新選擇');
        if (inst.state.view==='write') void chooseRole();
        return;
      }
      if (still()) { inst.stop(); inst.setState({...data,view:'seal',step:5}); }
      else oldSeal(data);
    };
    inst.openSel=l=>{
      if (!still() && !l.read) return oldOpen(l);
      inst.dropSel(true);
      inst.patchL(l.id,{read:true});
      inst.setState({view:'read',readId:l.id,step:9,retTrack:false,s3:null,block:false});
    };
    const direct=inst.openLetter;
    inst.openLetter=id=>still()?inspect(inst.get(id),()=>inst.openSel(inst.get(id))):direct(id);
    const originalWhen=inst.whenTs.bind(inst);
    inst.whenTs=i=>{
      const at=originalWhen(i);
      if (i!==3 || at>Date.now()) return at;
      const d=new Date(at);
      return d.setFullYear(d.getFullYear()+1);
    };
    // 只存小幅、重編碼的 JPEG，不將機器上的 blob URL、相片中繼資料帶到下次啟動。
    inst.onPhoto=async e=>{
      const file=e.target.files?.[0];
      if (!file) return;
      e.target.value='';
      const version=++photoVersion;
      importing=true;
      let bitmap;
      try {
        if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size>12*1024*1024)
          throw Error('請選擇 12 MB 以內的常見圖片格式');
        bitmap=await createImageBitmap(file);
        if (version!==photoVersion || !live() || inst.state.view!=='write') return;
        const scale=Math.min(1,900/Math.max(bitmap.width,bitmap.height));
        const cv=document.createElement('canvas');
        cv.width=Math.max(1,Math.round(bitmap.width*scale));
        cv.height=Math.max(1,Math.round(bitmap.height*scale));
        const ctx=cv.getContext('2d');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
        ctx.drawImage(bitmap,0,0,cv.width,cv.height);
        const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',0.8));
        if (!blob || blob.size>670000) throw Error('照片無法儲存，請選擇較小的圖片');
        const photo=await new Promise((res,rej)=>{
          const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob);
        });
        if (version===photoVersion && live() && inst.state.view==='write') inst.setState({photo});
      } catch(e) {
        if (version===photoVersion) warn(e);
      } finally {
        bitmap?.close();
        if (version===photoVersion) importing=false;
      }
    };
    inst.dropPhoto=()=>{photoVersion++; importing=false; inst.setState({photo:null});};
    // 在寫入及耗用回執前檢查帳號。回應遺失時對同一操作使用同一識別碼與排定時間。
    async function act(message,work) {
      if (mutation || !live()) return;
      mutation=message;
      root.setAttribute('aria-busy','true');
      W.refresh();
      try { await work(); }
      catch (e) { warn(e); }
      finally {
        mutation=null;
        root.removeAttribute('aria-busy');
        if (live()) { W.refresh(); schedule(); }
      }
    }
    const originalEdit=inst.editIt;
    inst.editIt=()=>{if (!mutation) originalEdit();};
    function save(draft) {
      const s=inst.state, ch=contacts?.get(s.to);
      if (s.view!=='seal' || s.step!==5 || !live() || importing || mutation) return;
      if (!ch) { W.toast('請選擇收件人'); return; }
      const edited=inst.get(s.editId);
      if (s.editId!=null && (!edited || edited.dir!=='draft')) { W.toast('草稿已變更，請先核對'); return; }
      const data={characterId:ch.id,status:draft?'draft':'pending',style:s.setIdx,body:s.draft.trim(),
        timing:s.when,title:inst.titleOf(s.draft),photo:s.photo||null,id:edited?.sid,revision:edited?.revision};
      if (!intent || Object.keys(data).some(k=>data[k]!==intent[k])) {
        const requestId=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        intent={...data,requestId,dueAt:draft?null:s.when?inst.whenTs(s.when):Date.now()+inst.deliveryMs()};
      }
      return act(draft?'正在收進抽屜…':'正在確認寄送…',async()=>{
        const receipt=await W.api('/api/letters',{body:intent});
        if (!live() || inst.state.view!=='seal' || inst.state.draft!==s.draft) return;
        if (!receipt?.id || receipt.characterId!==ch.id || !['draft','pending','done'].includes(receipt.status))
          throw Error('無法確認是否保存，請先核對信箱');
        intent=null;
        inst.stop();
        inst.resetTilt();
        const savedDraft=receipt.status==='draft';
        const letter=header({...receipt,title:data.title,style:data.style,dir:savedDraft?'draft':'out'},edited);
        Object.assign(letter,{body:data.body,photo:data.photo});
        inst.focusId=letter.id;
        const filter=savedDraft?'draft':'all';
        current={filter};pageNumber=1;cursors={};error='';pending=true;
        inst.setState({letters:[letter],seq:seq+1,now:Date.now(),view:savedDraft?'list':'track',trackId:savedDraft?null:letter.id,
          filter,step:0,editId:null,draft:'',photo:null,when:0});
        if (savedDraft) inst.notify(draft?'已收進抽屜':'收件人目前無法接收，已保留原稿。',null,null);
      });
    }
    inst.sendIt=()=>save(false);
    inst.keepIt=()=>save(true);
    inst.ffTrack=()=>{
      const l=inst.get(inst.state.trackId);
      if (l?.state!=='transit' || inst.state.view!=='track') return;
      return act('確認送達中…',async()=>{
        const r=await W.api(endpoint(l.sid)+'/deliver',{body:{revision:l.revision}});
        if (!live()) return;
        pending=true;
        if (r.delivered && r.id===l.sid) {
          inst.patchL(l.id,{state:'delivered',eta:Date.now(),revision:null});
          inst.notify(inst.WHO[l.who].name+' 收到了你的信',l.who,null);
        } else if (r.draft) {
          inst.setState({view:'list',letters:[]});
          W.toast('目前無法寄出，已保留在抽屜');
        } else throw Error('無法確認送達，請先核對信箱');
      });
    };
    const burn=inst.doBurn, cancel=inst.cancelBurn;
    inst.cancelBurn=()=>{if (!mutation) cancel();};
    inst.doBurn=()=>{
      const s=inst.state;
      if (!s.confirm || s.burn) return;
      const id=s.view==='read'?s.readId:s.editId, l=inst.get(id);
      return act('正在核對信件…',async()=>{
        if (id!=null) {
          if (!l?.sid) throw Error('信件已變更，請重新開啟');
          const q=l.revision==null?'':'?revision='+l.revision;
          const r=await W.api(endpoint(l.sid)+q,{method:'DELETE'});
          if (!r?.ok) throw Error('刪除失敗，請再試一次');
        }
        if (!live()) return;
        pending=true;
        intent=null;
        if (l?.dir==='in' && !l.locked && !l.read) unread=Math.max(0,unread-1);
        if (!still()) burn();
        else {
          inst.stop();
          inst.setState({confirm:false,view:'list',retTrack:false,step:0,editId:null,draft:'',photo:null,
            letters:inst.state.letters.filter(item=>item.id!==id)});
          inst.notify('已燒掉這封信',null,null);
        }
      });
    };
    let tracking=null;
    async function syncTrack() {
      const s=inst.state, l=inst.get(s.trackId);
      if (s.view!=='track' || l?.state!=='transit' || mutation || !visible()) return;
      tracking?.abort();
      const c=tracking=new AbortController();
      try {
        const r=await W.api(endpoint(l.sid),{signal:c.signal});
        if (!live() || c.signal.aborted || inst.state.view!=='track' || inst.state.trackId!==l.id || mutation) return;
        if (r.status==='done') {
          inst.patchL(l.id,{state:'delivered',revision:null});
          inst.notify(inst.WHO[l.who].name+' 收到了你的信',l.who,null);
        } else if (r.status==='draft') {
          pending=true;
          inst.setState({view:'list',letters:[]});
          W.toast('目前無法寄出，已保留在抽屜');
        }
      } catch (e) {
        if (live() && e.status===404) {pending=true; inst.setState({view:'list',letters:[]});}
        if (!c.signal.aborted) warn(e);
      } finally { if (tracking===c) tracking=null; }
    }
    const unsub=W.on(ev=>{
      if (!live() || ev?.type!=='refresh') return;
      const scope=String(ev.scope||'all');
      const rosterChanged=/^(all$|characters?($|:))/.test(scope);
      if (!rosterChanged && !scope.startsWith('letters:')) return;
      if(rosterChanged){
        roster++;
        refreshPicker();
      }
      pending=true;
      schedule();
      if (inst.state.view==='track') void syncTrack();
    });
    function background() {
      if (!visible()) {
        if(picker.open){
          stopLookup();
          picker.close();
          recipients.clear();
        }
        if (request || reading) pending=true;
        stopLoading();
        tracking?.abort();
        if (inst.state.cfm?.asking) inst.setState({cfm:{...inst.state.cfm,asking:false}});
      } else { schedule(); void syncTrack(); }
      syncClock();
    }
    for (const name of ['wos:hidden','wos:shown','wos:covered','wos:uncovered','visibilitychange'])
      document.addEventListener(name,background);
    function retire() {
      if (retired) return;
      retired=true; photoVersion++; intent=null; contacts=null; notice=null; retry=null;
      tracking?.abort(); stopLoading(); clearInterval(clock); unsub?.();
      inst.stop();
      inst.timers.forEach(clearTimeout);
      inst.timers.length=0;
      if (inst.raf3) cancelAnimationFrame(inst.raf3);
      inst.L3=null;
      stopLookup();
      recipients.clear();
      picker.remove();nav.remove();saved.remove();status.remove();
      for (const k of Object.keys(roles)) delete roles[k];
      inst.setState({view:'list',letters:[],photo:null,cfm:null,draft:'',sel:null,readId:null,
        editId:null,trackId:null,s3:null,toast:{text:'',on:false},to:'',confirm:false});
      root.inert=true;
      root.style.visibility='hidden';
    }
    W.onOwnerChange?.(retire);
    window.addEventListener('wos:discard',retire,{once:true});
    updateChrome();
    return load(current,1,true);
  }
  window.WarmthLetters=Object.freeze({mount});
})();
