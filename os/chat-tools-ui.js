/* Accessible shell dialog. External lookups start on demand and stop when the
 * user closes the sheet, changes tools or leaves the current identity. */
(() => {
  'use strict';
  const E=window.WarmthExtras, OS=window.WarmthOS;
  if (!E || window!==top || !document.currentScript) return;
  const tools=[
    ['hud','對話浮窗','查看 AI 回覆與工具進度','M3 5h18v14H3zM10 10h8v6h-8z'],
    ['lock','系統鎖定','AI 休息與解鎖申請','M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'],
    ['history','角色對話','同一角色的對話紀錄','M3 5h18v12H9l-6 4zM7 9h10m-10 4h6'],
    ['life','AI 自主喚醒','自訂下次問候','M12 3a9 9 0 1 0 9 9M12 7v5l4 2M17 5h5M19.5 2.5v5'],
    ['pulse','想念脈衝','輕鬆的日常問候','M3 12h4l3-8 4 16 3-8h4'],
    ['meme','表情包站','批次匯入與分類','M4 4h16v16H4zM8 10h.5m7 0h.5M8 14q4 5 8 0'],
    ['vision','視覺助手','選圖給 TA 看','M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M15 8h1'],
    ['eye','鷹眼','公開景點與日出日落','M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
    ['world','世界窗','城市天氣與野生動物','M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m0 0h18M12 3q-8 9 0 18 8-9 0-18'],
    ['web','網頁搜尋','搜尋與閱讀網頁','M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6'],
    ['bili','嗶哩嗶哩','影片、字幕與彈幕','M3 7h18v13H3zM8 3l3 4m5-4-3 4M8 12v3m8-3v3'],
    ['guard','用詞檢查','禁詞、改寫與語氣','M4 5h16M4 10h10M4 15h6m3 2 3 3 6-8'],
    ['focus','專注計時','可隨時退出','M12 4a9 9 0 1 0 9 9h-9zM16 3v6h6q-1-5-6-6']
  ];
  let box,body,notice,back,title,selected,context,request,turn=0,session=0,roles=[];
  const make=(tag,parent,text,cls)=>{
    const node=document.createElement(tag);
    if (text!=null) node.textContent=text;
    if (cls) node.className='tx-'+cls;
    parent.append(node);
    return node;
  };
  const hint=(text,parent=body)=>make('p',parent,text,'hint');
  const card=(parent=body)=>make('section',parent);
  const row=(parent=body)=>make('div',parent,null,'row');
  const bold=(text,parent=body)=>make('strong',parent,text);
  const info=text=>{notice.textContent=text||'';};
  const action=(text,fn,parent=body,plain=false)=>{
    const b=make('button',parent,text,plain?'sub':'action');
    b.type='button';
    b.onclick=async()=>{
      if (b.disabled || !E.current()) return;
      const n=turn;
      info(''); b.disabled=true;
      try { await fn(); }
      catch (err) { if (n===turn && box.open && err.name!=='AbortError') info(err.message||'無法完成操作'); }
      finally { b.disabled=false; }
    };
    return b;
  };
  const field=(name,kind='text',value='',parent=body)=>{
    const lab=make('label',parent,name);
    const i=make(kind==='area'?'textarea':'input',lab);
    if (kind!=='area') i.type=kind;
    i.value=value;
    if (kind==='checkbox') i.checked=!!value;
    if (kind==='number') i.step=1;
    i.autocomplete='off';
    return i;
  };
  const choices=(name,items,value='',parent=body)=>{
    const i=make('select',make('label',parent,name));
    for (const [k,s] of items) make('option',i,s).value=k;
    if (value!=='') i.value=value;
    return i;
  };
  function link(parent,name,url) {
    const safe=E.publicURL(url);
    if (!safe) return;
    const a=make('a',parent,name);
    a.href=safe; a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
  }
  async function copy(text) {
    try {await navigator.clipboard.writeText(text);info('已複製');}
    catch {info('無法使用剪貼簿，請手動複製');field('可複製文字','area',text).select();}
  }
  function stop() { turn++;request?.abort();request=new AbortController(); }
  function cleanup() {
    session++;stop();context=null;roles=[];body.replaceChildren();selected.replaceChildren();info('');
  }
  function close() { if (box?.open) {box.close();cleanup();} }
  function go(page) {close();OS.nav(page,{});}
  function mount() {
    box=make('dialog',document.body);
    box.id='yw-toolbox';box.setAttribute('aria-labelledby','tx-title');
    const head=make('header',box);
    back=make('button',head,'‹');back.setAttribute('aria-label','返回工具');back.onclick=()=>show();
    title=make('h2',head);title.id='tx-title';
    const done=make('button',head,'×');done.setAttribute('aria-label','關閉工具');done.onclick=close;
    selected=make('select',box);selected.setAttribute('aria-label','使用工具的 AI 角色');selected.onchange=()=>show();
    body=make('div',box,null,'body');notice=make('div',box,null,'status');notice.setAttribute('role','status');
    box.oncancel=e=>{e.preventDefault();close();};
    box.addEventListener('click',e=>{
      const b=box.getBoundingClientRect();
      if (e.target===box && (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)) close();
    });
    // The lazy host owns these lifecycle callbacks. Retain them in an older
    // shell that still loads the view as an ordinary script.
    if (window.WarmthToolbox===view) {
      window.addEventListener('pagehide',close);
      document.addEventListener('yowen:logout',close);
      window.addEventListener('yw-phone-change',()=>{if (window.YWPhoneAgent?.locked) close();});
    }
    window.addEventListener('storage',()=>{if (!E.current()) close();});
    document.addEventListener('yowen:authenticated',()=>{if (!E.current()) close();});
  }
  async function open(chat) {
    if (!E.current() || window.YWPhoneAgent?.locked) return;
    if (!box) mount();
    cleanup();
    const n=session, quick=chat==='focus';
    if (quick) chat=null;
    if (!box.open) box.showModal();
    title.textContent='擴充工具';back.hidden=true;selected.hidden=true;
    info('正在讀取本機角色…');
    try {
      if (chat && (!chat.id||!chat.role)) throw Error('請從 AI 角色的私人對話開啟');
      const rows=await E.rooms(chat?.role,chat?.id,request.signal);
      if (n!==session) return;
      if (chat) {
        const c=rows[0];
        if (!c) throw Error('請從 AI 角色的私人對話開啟');
        context={...chat,title:c.title||chat.title};
      }
      roles=rows;
      const options=document.createDocumentFragment();
      for (const c of roles) make('option',options,'AI　·　'+c.title).value=c.actor;
      selected.append(options);
      if (chat) selected.value=chat.role;
      selected.hidden=roles.length===0; selected.disabled=!!chat;
      show(quick?'focus':'');
    } catch (err) { if(n===session) { if (!chat) show(); info(err.message); } }
  }
  function openHud() {
    const hud=window.WarmthChatHUD;
    if (!hud?.settings || !window.WarmthChatHUDView?.open) throw Error('對話浮窗尚未載入，請重新整理後再試。');
    // A chat can be a branch. Keep its exact ID instead of rebinding to the primary thread.
    const chat=context || roles.find(c=>c.actor===selected.value);
    close();
    hud.settings(chat ? {id:chat.id,title:chat.title} : null);
  }
  async function show(id='') {
    stop(); const n=turn;
    const data=tools.find(t=>t[0]===id);
    title.textContent=data?.[1]||'擴充工具';back.hidden=!data;
    body.replaceChildren();info('');body.scrollTop=0;
    const role=selected.value;
    if (!data) {
      const grid=make('div',body,null,'grid');
      for (const [k,name,desc,d] of tools) {
        const b=action('',k==='hud'?openHud:()=>show(k),grid,true);
        if (k==='hud') b.setAttribute('aria-haspopup','dialog');
        // Paths are compile-time constants. All imported and remote text uses textContent.
        b.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>';
        bold(name,b);make('small',b,desc);
        b.setAttribute('aria-label',name);
      }
      hint('角色工具只使用所選 AI 角色的對話。');
      return;
    }
    if (['lock','life','pulse','history','meme','vision'].includes(id) && !role) return hint('請先建立 AI 角色，再從聊天「＋」開啟工具。');
    try {
      await ({lock,life:wake,pulse:wake,history,meme,vision,eye:landscape,world:landscape,guard,web,bili,focus})[id](role,id,request.signal);
    } catch (err) {if (n===turn && err.name!=='AbortError') info(err.message);}
  }
  const date=ms=>ms?new Date(ms).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'未安排';
  function lock(role,id,signal) {
    const A=window.YWPhoneAgent;
    if (!A?.breakInfo) throw Error('請重新載入餘溫後再試。');
    const s=A.breakInfo(role), area=card();
    const name=selected.selectedOptions[0].textContent.replace(/^AI\s*·\s*/,'');
    bold(s.enabled?'已授權 '+name:'由 '+name+' 發起休息',area);
    hint('在一對一聊天時，這個 AI 角色可以主動暫停餘溫。時間到了自動解鎖，你也能隨時退出。',area);
    const minutes=field('每次最長時間（分鐘）','number',s.minutes,area);
    minutes.min=1;minutes.max=s.max;
    hint('可設 1 至 '+s.max+' 分鐘。今天還能使用 '+s.remaining+' 次，與角色鎖機共用每日 '+s.perDay+' 次的上限。',area);
    const review=card();
    bold('提前解鎖',review);
    hint('申請交給發起休息的角色回應。送出時只傳送所選原因、角色名稱和簡介給角色模型，可能消耗 AI 額度。',review);
    hint('只在本機的餘溫內生效，不會鎖住裝置或變更系統密碼和家長管控。',review);
    if (s.legacy) hint('切換後將關閉這個角色原有的「鎖手機」權限，保留其他設定。');
    async function save(limit) {
      await A.setBreak(role,limit,signal);
      if (!signal.aborted) {await show(id);info(limit?'已儲存，從下一次私聊生效。':'已撤銷這個角色的休息授權。');}
    }
    action(s.enabled?'儲存時間上限':s.legacy?'改為只鎖定餘溫':'授權此角色自動鎖定',()=>{
      if (!minutes.value || !minutes.checkValidity()) throw Error('請填寫 1 至 '+s.max+' 的整數。');
      return save(Number(minutes.value));
    });
    if (s.enabled) action('撤銷授權',()=>save(0),body,true);
  }

  async function wake(role,id,signal) {
    const path=E.rolePath(role)+'/wake', s=await E.local(path);
    if (signal.aborted) return;
    const p=s.prefs, pulse=id==='pulse', c=card();
    bold(s.can?'下次排程檢查　'+date(s.due):'角色目前無法主動聯絡',c);
    hint('沿用餘溫原有的主動聯絡權限、每日上限與安靜時段。排程須在餘溫執行時處理，產生回覆可能用到模型額度。',c);
    let read;
    if (pulse) {
      hint('只把原有問候換成偶爾分享的生活小事，不監看裝置。未回覆時不追加問候。');
      const on=field('啟用輕問候','checkbox',p.pulse);
      const gap=field('至少間隔幾分鐘（30–720）','number',p.gap);
      const cooldown=field('冷卻分鐘（60–1440）','number',p.cooldown);
      const chance=field('基準機率（1–95%）','number',p.chance);
      hint('最近說話　'+(s.last?date(s.last):'還沒有紀錄')+'　·　目前估計 '+s.chance+'%');
      read=()=>({pulse:on.checked,gap:+gap.value,cooldown:+cooldown.value,chance:+chance.value});
    } else {
      const mode=choices('喚醒模式',[['off','沿用餘溫原排程'],['normal','一般'],['sleep','休眠 · 間隔加倍']],p.mode);
      const minutes=field('參考間隔（10–1440 分鐘）','number',p.minutes);
      const model=field('允許此角色延後下次喚醒','checkbox',p.model);
      hint('一般模式會在間隔前後 15% 內調整。休眠時至少間隔 30 分鐘。關閉擴充不會關閉餘溫原有的主動聯絡。');
      read=()=>({mode:mode.value,minutes:+minutes.value,model:model.checked});
    }
    action('儲存設定',async()=>{
      const patch=read();
      if (!s.can && (patch.mode && patch.mode!=='off' || patch.pulse)) throw Error('請先檢查角色的主動聯絡權限');
      await E.local(path,patch,'PUT');
      if (!signal.aborted) {await show(id); info('已儲存');}
    });
    action('誰可以主動找我',()=>go('Proactive.html'),body,true);
  }
  async function history(role,id,signal) {
    const list=await E.chats(role,signal);
    if (signal.aborted) return;
    hint('只搜尋這張角色卡的私人對話與分支。已撤回的訊息、其他角色、群聊和內部思考都會排除。');
    const filter=field('按標題篩選','search'), picker=choices('選擇對話',list.map(c=>[c.id,c.title]),context?.id);
    const q=field('搜尋訊息（留空讀取最近 100 則）','search');
    const buttons=row(), manage=make('details',body);make('summary',manage,'管理選取的對話');
    const name=field('新標題','text','',manage);
    const result=make('div',body);
    // An in-place update (e.g. the voice track arriving) can race with
    // a search. Discard the snapshot immediately, then let the local
    // reader reapply visibility and ownership once the burst has settled.
    let search,timer;
    const cancel=()=>{
      clearTimeout(timer);
      const previous=search;
      search=null;
      previous?.ctrl?.abort();
      result.replaceChildren();
    };
    const reset=()=>{cancel();name.value='';manage.open=false;};
    const current=s=>s===search && !signal.aborted && box.open && E.current() &&
      picker.value===s.room && q.value.trim()===s.query && s.raw && s.raw===window.YWVecMemApp?.db?.raw &&
      !window.YWPhoneAgent?.locked;
    async function read(s) {
      if (!current(s)) { if (s===search) cancel(); return; }
      const ctrl=s.ctrl=new AbortController();
      result.replaceChildren();
      hint('正在讀取…',result);
      let rows;
      try { rows=await E.history(role,s.room,s.query,'read','',null,ctrl.signal); }
      catch (err) {
        if (s!==search || ctrl.signal.aborted) return;
        cancel();
        if (err.name!=='AbortError') info(err.message||'無法讀取，請再試一次。');
        return;
      }
      if (ctrl.signal.aborted || s!==search) return;
      if (!current(s)) { cancel(); return; }
      result.replaceChildren();
      hint(rows.length+' 則可見訊息',result);
      for (const m of rows) {const c=card(result);bold(m.who+'　·　'+date(m.at),c);make('p',c,m.text);}
    }
    const unsubscribe=OS.subscribe(ev=>{
      if (!search||!ev) return;
      const s=search, room=s.room;
      if (!current(s)) { cancel(); return; }
      if (ev.type==='message_update' && (ev.conversationId||ev.message?.conversationId)===room) {
        const m=ev.message;
        cancel();
        // Never follow removals, other rooms or an indefinite stream.
        if (m?.conversationId===room && !m.deletedAt && !m.meta?.recalled && !m.meta?.hidden &&
            document.visibilityState==='visible' && s.retries<2) {
          search=s;
          hint('正在更新對話…',result);
          timer=setTimeout(()=>{
            if (s!==search) return;
            if (document.visibilityState!=='visible') return cancel();
            s.retries++;
            read(s);
          },150);
        } else hint('對話有變動，請再讀取一次。',result);
      } else if (ev.type==='messages_moved'&&(ev.from===room||ev.to===room) ||
          ev.type==='refresh'&&['all','conversations','conversation:'+room].includes(ev.scope) ||
          ['messages_removed','channel_removed'].includes(ev.type)&&
            (ev.conversationId||ev.message?.conversationId)===room) {
        cancel();
        hint('對話有變動，請再讀取一次。',result);
      }
    });
    signal.addEventListener('abort',()=>{unsubscribe();cancel();},{once:true});
    picker.onchange=reset;
    q.oninput=cancel;
    filter.oninput=()=>{
      picker.replaceChildren();reset();
      for (const c of list) if (c.title.toLowerCase().includes(filter.value.toLowerCase())) make('option',picker,c.title).value=c.id;
    };
    action('讀取對話',()=>{
      const room=picker.value;
      if (!room) throw Error('找不到符合的對話');
      cancel();
      search={room,query:q.value.trim(),raw:window.YWVecMemApp?.db?.raw,retries:0};
      return read(search);
    },buttons);
    action('更改標題',async()=>{
      if (!name.value.trim()||!picker.value) throw Error('請選擇對話並輸入新標題');
      await E.history(role,picker.value,'','rename',name.value,null,signal,list.find(c=>c.id===picker.value)?.title);
      if (!signal.aborted) await show(id);
    },manage,true);
    hint('清空會刪除所選對話的所有訊息，保留角色與記憶。此操作無法復原。',manage);
    action('清空這段對話',async()=>{
      const chat=list.find(c=>c.id===picker.value);
      if (!chat) throw Error('請選擇對話');
      const receipt=await E.local('/api/conversations/'+encodeURIComponent(chat.id)+'/removal',undefined,'GET',signal);
      if (signal.aborted || picker.value!==chat.id) return;
      if (!receipt?.check || receipt.actor!==role || receipt.id!==chat.id || receipt.title!==chat.title)
        throw Error('對話已變動，請重新開啟工具。');
      if (!confirm('確認永久清空「'+chat.title+'」的所有訊息？')) return;
      if (signal.aborted || picker.value!==chat.id || !E.current()) return;
      await E.history(role,chat.id,'','wipe',chat.title,receipt.check,signal);
      if (!signal.aborted) {reset();info('已清空選取的對話');}
    },manage,true);
  }
  async function meme(role,id,signal) {
    hint('支援 Markdown、BBCode、HTML、JSON 和純網址。只接受 HTTPS，匯入後餘溫貼圖庫可能向原圖站載入圖片。');
    const category=field('預設分類','text','日常'), raw=field('貼上圖床內容','area');
    raw.placeholder='![微笑](https://…)';
    const preview=make('div',body), filter=field('搜尋這個角色的貼圖','search');
    const list=make('div',body);
    let own=[];
    function draw() {
      list.replaceChildren();
      const items=own.filter(v=>(v.name+' '+v.meaning).toLowerCase().includes(filter.value.toLowerCase()));
      hint('角色貼圖　'+items.length+' 張',list);
      for (const it of items) {
        const c=card(list);bold(it.name,c);hint(it.meaning,c);
        const btns=row(c), url=E.publicURL(it.url);
        if (url) {
          action('預覽',()=>photo(c,url),btns,true);
          action('複製引用',()=>copy('!['+it.name+']('+url+')'),btns,true);
        }
        action('刪除',async()=>{
          if (!confirm('從這個角色的貼圖庫刪除「'+it.name+'」？')) return;
          const data=await E.local(E.rolePath(role)+'/stickers');
          if (signal.aborted || !data.own.some(v=>v.id===it.id)) return;
          await E.local('/api/stickers/'+encodeURIComponent(it.id),undefined,'DELETE');
          await reload();
        },btns,true);
      }
    }
    async function reload() {
      const data=await E.local(E.rolePath(role)+'/stickers');
      if (!signal.aborted) {own=data.own;draw();}
    }
    filter.oninput=draw;
    const parse=action('預覽匯入清單',()=>{
      const batch=E.memes(raw.value,category.value);
      preview.replaceChildren();
      if (!batch.length) throw Error('沒有辨識到可用的 HTTPS 圖片');
      hint(batch.slice(0,6).map(it=>it.category+' · '+it.name).join('、')+(batch.length>6?'…':''),preview);
      action('匯入 '+batch.length+' 張到角色貼圖庫',async()=>{
        const count=await E.importMemes(role,batch);
        if (!signal.aborted) {preview.replaceChildren();raw.value='';filter.value='';await reload();info('新增 '+count+' 張，略過 '+(batch.length-count)+' 張');}
      },preview);
    });
    raw.oninput=category.oninput=()=>preview.replaceChildren();
    preview.before(parse);
    await reload();
  }
  function guard() {
    hint('只檢查貼入的文字。結果留在本機，改寫不會變更原訊息。');
    const val=field('要檢查的文字','area'), near=field('包含近義詞','checkbox',true);
    const mode=choices('處理方式',[['mark','標記'],['replace','建議替換'],['mask','方框遮蔽']]);
    const out=make('div',body);
    const run=action('檢查用詞與語氣',()=>{
      if (!val.value.trim()) throw Error('請先輸入文字');
      out.replaceChildren();
      const r=E.guard(val.value,mode.value,near.checked);
      bold('找到 '+r.hits.length+' 處',out);
      hint(r.notes.join(' · ')||'句型與語氣檢查完成',out);
      const text=field('結果','area',r.revised,out);
      action('複製結果',()=>copy(text.value),out,true);
      for (const h of r.hits.slice(0,80)) hint('第 '+(h.at+1)+' 字　'+h.word+' → '+h.fix+'　·　等級 '+h.level,out);
    });
    val.maxLength=20000;out.before(run);
  }
  async function vision(role,id,signal) {
    hint('由你選擇圖片，確認送出後才交給這段對話的模型。工具不掃描相簿。');
    const cap=await E.local(E.rolePath(role)+'/sees');
    if (signal.aborted) return;
    const c=card();
    bold(cap.vision===false?'目前模型不支援圖片':'送出前可以先預覽',c);
    if (!context?.preview) return hint('請從角色聊天「＋ → 擴充工具」開啟視覺助手。');
    const file=field('選擇圖片','file');file.accept='image/jpeg,image/png,image/webp,image/gif';
    const raw=field('或貼上 Base64 圖片','area');raw.placeholder='data:image/png;base64,…';
    action('前往傳送前預覽',()=>{
      let image=file.files?.[0];
      if (!image && raw.value.trim()) {
        const m=raw.value.trim().match(/^(?:data:(image\/(?:jpeg|png|webp|gif));base64,)?([A-Za-z0-9+/=\s]+)$/);
        if (!m || m[2].length>12000000) throw Error('請檢查圖片格式與大小');
        const bytes=Uint8Array.from(atob(m[2]),s=>s.charCodeAt(0));
        image=new File([bytes],'image',{type:m[1]||'image/png'});
      }
      if (!image || !/^image\/(?:jpeg|png|webp|gif)$/.test(image.type) || image.size>10*1024*1024) throw Error('請選擇 10 MB 以下的圖片');
      const preview=context.preview;
      close(); preview(image);
    });
  }
  function photo(parent,src) {
    const url=E.publicURL(src);
    if (!url) return;
    parent.querySelector('img')?.remove();
    const img=make('img',parent);
    img.alt='正在載入圖片';img.referrerPolicy='no-referrer';img.loading='lazy';
    img.onload=()=>{img.alt='來源圖片';};
    img.onerror=()=>{img.remove();hint('來源目前無法顯示圖片。',parent);};
    img.src=url;
  }
  function chooseCamera(parent,rows,random=false) {
    const c=card(parent);
    if (!rows.length) return hint('附近暫無符合的公開景點。',c);
    hint('共 '+rows.length+' 處。圖片由來源網站提供，更新時間可能不同。',c);
    const offset=random?Math.floor(Math.random()*rows.length):0;
    const batch=rows.slice(offset,offset+(random?1:100)), list=choices('選擇景點',batch.map(([name,city,co],i)=>[i,city+' · '+name+' ('+co+')']),'',c);
    if (!random && rows.length>100) hint('先列出前 100 處，可輸入關鍵字縮小範圍。',c);
    const display=make('div',c);
    function change() {
      display.replaceChildren();
      const [name,city,co,kind,src,zone,lat,lng]=batch[Number(list.value)];
      bold(name,display);hint(city+' · '+co+'　'+zone,display);
      try {hint('當地 '+E.solar(lat,lng,zone),display);} catch {hint('暫無時區資料',display);}
      action('載入公開畫面',()=>photo(display,src),display);
      link(display,'在來源網站開啟',src);
      action('複製圖片網址',()=>copy(src),display,true);
      if (context?.preview) action('在對話中預覽',async()=>{
        const r=await fetch(src,{credentials:'omit',referrerPolicy:'no-referrer',signal:request.signal,redirect:'error'});
        if (!r.ok || !/^image\/(png|jpeg|webp)/i.test(r.headers.get('content-type')||'')) throw Error('原圖無法讀取，請查看來源網站');
        const blob=await r.blob();
        if (blob.size>10*1024*1024) throw Error('圖片超過 10 MB');
        if (!display.isConnected || !E.current()) return;
        const preview=context.preview;close();preview(new File([blob],'scene',{type:blob.type}));
      },display,true);
    }
    list.onchange=change;change();
  }
  function landscape(role,id,signal) {
    const world=id==='world';
    hint(world?'地名會送至 Open-Meteo。當地天氣和附近物種使用 Open-Meteo 與 iNaturalist，無需手機定位。':'目錄搜尋與日出日落估算在本機進行。選擇載入圖片後才會連到景點網站。');
    const q=field(world?'城市或地名':'城市、國家或景點名稱','search');
    q.placeholder=world?'例如 東京':'可留空瀏覽所有景點';
    const cats={city:'城市',beach:'海濱',port:'港口',airport:'機場',volcano:'火山',wildlife:'野生動物',aurora:'極光',dam:'水壩',stadium:'體育場',nature:'自然',ferry:'渡輪'};
    const category=world?null:choices('類型',[['','全部'],...Object.entries(cats)]);
    const buttons=row(),out=make('div',body);
    const run=async random=>{
      out.replaceChildren();
      if (!world) {
        const rows=await E.cameras(q.value,category.value);
        if (!signal.aborted) chooseCamera(out,rows,random);
        return;
      }
      if (!q.value.trim()) throw Error('請輸入地名');
      info('正在取得當地資料…');
      const r=await E.world(q.value.trim().slice(0,100),signal);
      if (signal.aborted) return;
      info('');
      const c=card(out);bold(r.name,c);hint('當地 '+r.clock,c);
      if (r.weather) {
        const w=r.weather, k=w.weather_code;
        const weather=k===0?'晴朗':k<4?'多雲':k<=48?'有霧':k<60?'毛毛雨':k<70?'降雨':k<80?'降雪':k<90?'陣雨或雪':'雷雨';
        make('p',c,weather+'　'+w.temperature_2m+' °C　風速 '+w.wind_speed_10m+' km/h');
      } else hint('天氣來源暫時無法使用',c);
      hint('附近物種紀錄　'+(r.species?.join('、')||'暫無資料'),c);
      chooseCamera(out,r.nearby);
    };
    action(world?'查看當地':'搜尋景點',()=>run(false),buttons);
    if (!world) action('隨機選一處',()=>run(true),buttons,true);
  }
  function web(role,id,signal) {
    hint('只送出你輸入的關鍵字或公開網址。搜尋沿用餘溫聯網搜尋，閱讀網頁使用已授權的 Fetcher。');
    const q=field('關鍵字或公開 HTTPS 網址','search');
    const buttons=row(),out=make('div',body);
    action('搜尋',async()=>{
      if (!q.value.trim()) throw Error('請輸入關鍵字');
      out.replaceChildren();info('正在搜尋…');
      if (!window.YWWebSearch?.search) throw Error('請先在餘溫設定聯網搜尋');
      const found=await window.YWWebSearch.search(q.value.trim(),{limit:8});
      if (signal.aborted) return;
      info(found.items.length+' 筆結果');
      for (const it of found.items) {
        const c=card(out); link(c,it.t,it.u);hint(it.s,c);
        action('選取網址',()=>{q.value=it.u; q.focus();},c,true);
      }
    },buttons);
    action('讀取網頁',async()=>{
      const url=E.publicURL(q.value.trim());
      if (!url) throw Error('請使用完整的公開 HTTPS 網址');
      out.replaceChildren();info('正在讀取…');
      const r=await E.reader('fetcher','fetch_url',{url},signal);
      if (signal.aborted) return;
      info(''); const c=card(out);bold(r.title||url,c);make('p',c,r.content);
    },buttons,true);
    action('管理雲端工具',()=>go('Connect.html'),body,true);
  }
  function bili(role,id,signal) {
    hint('公開影片可查簡介、字幕和彈幕。站內搜尋與評論需要啟用 bilibili 雲端工具。登入、發言、按讚及刪除只在 B 站官方頁面操作。');
    const q=field('影片 BV／av 號、b23.tv 連結或關鍵字','search');
    const buttons=row(),out=make('div',body);
    function comments(parent,aid) {
      const content=make('div',parent);
      let page=1;
      const next=action('讀取公開評論',async()=>{
        const data=await E.reader('bili','get_comments',{oid:Number(aid),page_index:page},signal);
        if (!content.isConnected) return;
        for (const it of data.items||[]) hint(it.text+'　·　'+it.likes+' 個讚',content);
        if (!data.items?.length || page>=50) {hint('沒有更多公開評論',content);next.remove();return;}
        page++; next.textContent='讀取下一頁評論';
      },parent,true);
    }
    async function read(input) {
      out.replaceChildren();info('正在讀取影片…');
      let data;
      try { data=await E.bili(input,signal); }
      catch (error) {
        if (signal.aborted) return;
        const {bv,av,p}=E.biliId(input);
        if (bv || av) {
          const c=card(out);
          link(c,'在 B 站開啟這部影片','https://www.bilibili.com/video/'+(bv||'av'+av)+'?p='+p);
          if (bv) action('用已啟用的 bilibili 雲端工具查詢',async()=>{
            const r=await E.reader('bili','get_video_info',{bvid:bv},signal);
            if (!c.isConnected) return;
            out.replaceChildren();
            const cc=card(out);
            link(cc,r.title,r.url);hint(r.author+' · '+r.duration+' 秒',cc);make('p',cc,r.description);
            action('查詢公開字幕',async()=>{
              const sub=await E.reader('bili','get_video_subtitle',{bvid:bv,p,format:'txt'},signal);
              if (cc.isConnected) make('p',cc,sub.content);
            },cc,true);
            comments(cc,r.aid);
          },c,true);
        }
        throw error;
      }
      if (signal.aborted) return;
      info('');const c=card(out);
      link(c,data.title,'https://www.bilibili.com/video/'+encodeURIComponent(data.bvid));
      hint(data.owner+' · '+data.bvid+' · '+data.dur+' 秒',c);make('p',c,data.desc);
      for (const [name,lines,why] of [
        ['字幕',data.sub?.cues?.map(x=>x.s+'s　'+x.t),data.subWhy],
        ['彈幕',data.dm?.map(([at,t])=>at+'s　'+t),data.dmWhy]
      ]) {
        const list=make('details',c);make('summary',list,name+'　'+(lines?.length||0));
        make('p',list,lines?.join('\n')||why||'暫無公開資料');
        if (lines?.length) action('複製'+name,()=>copy(lines.join('\n')),list,true);
      }
      comments(c,data.aid);
    }
    action('讀取影片',()=>read(q.value.trim()),buttons);
    action('搜尋影片',async()=>{
      const word=q.value.trim().slice(0,80);
      if (!word) throw Error('請輸入影片關鍵字');
      out.replaceChildren();info('正在搜尋…');
      const found=await E.reader('bili','search_video',{keyword:word,page_size:10},signal);
      if (signal.aborted) return;
      info(found.items.length+' 部影片');
      for (const it of found.items) {
        const c=card(out);bold(it.title,c);hint(it.author+'　·　'+it.bvid,c);action('查看資料',()=>read(it.bvid),c,true);
      }
    },buttons,true);
    action('管理雲端工具',()=>go('Connect.html'),body,true);
    link(body,'前往 bilibili','https://www.bilibili.com/');
  }
  let until=0;
  function focus(role,id,signal) {
    hint('自願計時，不會鎖定手機或阻止切換其他 App。關閉面板仍會計時，重新整理後結束。');
    const minutes=field('專注分鐘數（5–60）','number',15);
    const c=card();const time=bold('',c);time.className='tx-clock';
    let tick;
    function update() {
      clearTimeout(tick);
      if (signal.aborted || document.hidden) return;
      const left=until-Date.now(),secs=Math.max(0,Math.ceil(left/1000));
      time.textContent=secs?String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0'):until?'已完成':'尚未開始';
      if (secs) tick=setTimeout(update,Math.max(16,left-(secs-1)*1000));
    }
    document.addEventListener('visibilitychange',update);
    signal.addEventListener('abort',()=>{
      clearTimeout(tick);
      document.removeEventListener('visibilitychange',update);
    },{once:true});
    const btns=row();
    action('開始計時',()=>{until=Date.now()+60000*Math.min(60,Math.max(5,Math.floor(+minutes.value)||15));update();},btns);
    action('立即結束',()=>{until=0;update();},btns,true);
    update();
  }
  const view=Object.freeze({open,close});
  document.currentScript.warmthPanel=view;
  window.WarmthToolbox ||= view;
})();
