'use strict';
/* Common questions stay on the device. Guide actions refer to existing entry
   points so availability, confirmation and the active account never diverge. */
const BluuGuide=window.BluuGuide=(()=>{
 const fold=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s·?？。，！!.,]/g,'');
 const desk=()=>[
  ['start','整理我的首頁','s_wave','常用工具與時段','首頁 桌布 自訂 快捷 拖曳 卡片 長按 時段 模式 入口',
   ['在「今日」長按常用應用','拖曳排序，或點選調整','完成後儲存這個模式的排列'],
   [['編輯快捷','apIsland'],['自訂首頁','apSettings']]],
  ['find','快速找工具','s_book','搜尋、紀錄與草稿','搜尋 全域 快速新增 查詢 找東西 快捷鍵 鍵盤',
   ['從「今日」點放大鏡','電腦可按 Ctrl 或 ⌘ 加 K','輸入工具名稱或想找的紀錄','點進結果核對後再儲存'],
   [['開啟搜尋','apGlobal'],['全部工具','go:apps:tools']]],
  ['tools','找回隱藏的應用','s_tilt','桌面與顯示設定','消失 不見 還原 功能 隱藏 顯示 應用 模組 資料夾',
   ['先檢查應用是否啟用','再看所屬模組是否顯示','健康工具可以個別隱藏','停用入口會保留原紀錄'],
   [['管理應用','dsManage'],['模組管理','spaceModules'],['健康工具','modules']]],
  ['ai','AI 連不上','s_think','檢查餘溫設定','連接 連線 模型 帳號 登入 網路 離線 AI 重試 語音 安排行程 無法使用',
   ['從餘溫開啟 Bluu.','檢查帳號與 AI 模型設定','回到原工具，重新確認模型','看過內容與費用提示再送出'],[]],
  ['trip','用 AI 安排行程','s_walk','先看草稿，再加入手帳','旅行 行李 海外 行程規劃 旅遊 交通 旅遊規劃 AI',
   ['填入地點、人數與日期','選擇要安排的天數','確認送給 AI 的內容','核對草稿與預約再加入手帳'],
   [['安排行程','trNewAI','tripAI'],['旅行手帳','go:travel','travel'],['連線說明','vwGuideRead:ai']],'travel'],
  ['house','陪布嚕玩','s_hop','鏡頭、互動與換裝','狗狗 3D 摸摸 旋轉 互動 服裝 衣服 換裝 小屋 暫停 攝影 放大',
   ['滑動畫面空白處轉動鏡頭','雙指捏合調整遠近','點耳朵、臉頰或小爪試試','想看全景時，點「沉浸」'],
   [['進入小屋','go:house','house'],['衣帽間','go:collection:closet','closet'],['布嚕圖鑑','go:collection','collect']],'house'],
  ['day','補記之前的生活','s_water','選日期與紀錄類別','補登 健康 飲水 補記 歷史 日誌 上週 昨天 時間軸',
   ['在健康中心點選日期','選要補記的工具','核對時間與內容再儲存','用藥只確認實際服用情況'],
   [['健康中心','go:health','health'],['生活庫','go:library']],'health'],
  ['kitchen','把食材變成餐單','s_cook','從庫存找到食譜','智慧廚房 料理 冰箱 食譜 庫存 食材 餐單 採買',
   ['先在冰箱登記現有食材','開啟食譜，選「庫存優先」','挑選料理後加入餐單','實際使用後再調整庫存'],
   [['我的冰箱','go:kitchen:fridge','pantry'],['開啟食譜','go:kitchen:recipes','recipes'],['小廚房','go:kitchen','kitchen']],'kitchen'],
  ['notify','調整生活提醒','s_rest','提醒時間與靜音','通知 安靜 提醒 靜音 音效 聲音 沒聲音 晚安 語音 鬧鐘',
   ['檢查提醒時間與分類開關','確認安靜時段與裝置音量','背景通知依瀏覽器而定','重要提醒請另設系統鬧鐘'],
   [['生活提醒','reminders','remind'],['音效與語音','vwSettings:1']]],
  ['display','閱讀與低耗電','s_love','大字、對比與動畫','字體 太小 放大 卡頓 耗電 動畫 深色 3D 看不到 耳朵 不動 對比 速度',
   ['在一般設定調大文字','需要時可開啟高對比','勾選「減少動態效果」','低耗電時點場景載入 3D'],
   [['一般設定','settings'],['首頁模式','space']]],
  ['save','離線與備份','s_report','保留紀錄和照片','儲存 空間 離線 素材 下載 匯出 匯入 還原 同步 備份 跨裝置 資料',
   ['儲存管理可檢查離線素材','備份時可選擇包含附件','先確認檔案能讀取再換機','別在備份前清除網站資料'],
   [['儲存管理','volPanel'],['資料與備份','vwSettings:3']]],
  ['private','保護私人紀錄','s_sleep','摘要、日誌與文件','隱私 安全 加密 上鎖 密碼 隱藏 保險庫 私密 個人',
   ['隱私模式可隱藏摘要','需要保護的日誌請另設密碼','私人文件可放入保險庫','請妥善保管個人密碼'],
   [['隱私設定','vwSettings:2'],['個人資料保險庫','go:safe']]],
  ['link','連動芝芝','s_eat','查看可連動的內容','芝芝 聯動 連動 連結 共用 chizu 連接',
   ['從餘溫開啟布嚕和芝芝','確認使用同一帳號','在芝芝連動中選擇內容','核對資料後再確認'],
   [['芝芝連動','go:chizu','chizu']],'chizu']
 ];
 const visible=x=>!x[7]||BluuApps.allowed(x[7]);
 const topics=()=>desk().filter(visible);
 const readQuery=q=>q.replace(/^(?:請問|請|教我|布嚕|幫我)\s*/,'').replace(/^(?:(?:請)?問一下|使用指南|操作說明|怎麼|如何|在哪裡|教學)\s*(?:找到|找|開啟|看|用|使用|進入|設定)?/,'');
 const get=k=>topics().find(t=>t[0]===k);
 const intent=t=>{
  const s=fold(t).replace(/^(?:請問|請|幫我|教我|布嚕)+/g,'');
  if(/^(?:(?:bluu|bluulife|布嚕|功能)?(?:使用|操作|入門|新手|上手|說明)?(?:指南|說明|教學|手冊|幫助)|怎麼用|如何使用|help)$/.test(s))return ['使用指南','找操作說明與設定','vwGuide'];
  if(/^(?:檢查|確認|設定|查看)?(?:餘溫|連上)?(?:ai|模型)(?:怎麼|無法|不能|連不上|沒|沒有|未|不會|不|用不了|斷線|失敗|連線|連接|連上|設定|連結|開啟|問題|檢查|怎麼辦|網路|起來)+$/.test(s))return ['AI 連線說明','檢查餘溫模型設定','vwGuideRead:ai'];
  if(/^(?:使用指南|操作說明|怎麼|如何|在哪裡|教學)/.test(s)){
   const target=readQuery(s);
   if(target.length>1){
    const t=topics().find(x=>fold(x[1]+' '+x[4]).includes(target));
    if(t)return [t[1],'查看使用指南','vwGuideRead:'+t[0]]
   }
  }
 };
 const art={start:'dy_lodge',find:'dy_search',tools:'dy_folders',ai:'s_think',trip:'dy_travel',house:'s_hop',day:'dy_health',kitchen:'dy_kitchen',notify:'dy_alarm',display:'dy_color',save:'dy_inbox',private:'dy_pass',link:'g_k_link'};
 const results=q=>{
   const words=readQuery(q.normalize('NFKC')).split(/\s+/).map(fold).filter(Boolean);
   const found=topics().filter(t=>words.every(s=>[t[1],t[3],t[4],...t[5]].some(x=>fold(x).includes(s))));
   return found.length?h`<div class="vwLessons">${found.map(([k,name,pic,sub])=>h`<button data-a="vwGuideRead:${k}">${img(art[k]||pic)}<span><strong>${name}</strong><small>${sub}</small></span>${ic('right')}</button>`)}</div>`:
     h`<div class="vwNoLesson">${img('s_empty')}<strong>換個關鍵字試試</strong><button class="btn s" data-a="vwGuideReset">顯示全部</button></div>`
 };
 ACTS.vwGuide=()=>{
  const o={title:'使用指南',query:'',body:()=>h`<div class="vwGuide">
    <div class="vwWelcome"><div><small>BLUU LIFE · 1.1</small><h3>想先試試什麼？</h3></div>${img('s_book')}</div>
    <label class="vwLearnFind">${ic('search')}<input type="search" enterkeyhint="search" aria-label="搜尋操作說明" placeholder="搜尋操作說明" value="${o.query}" maxlength="48" autocomplete="off" autocapitalize="none"></label>
    <div id="vwLearnResults">${results(o.query)}</div>
   </div>`,after:m=>{
    const input=$('.vwLearnFind input',m);
    const show=()=>{
      o.query=input.value;$('#vwLearnResults',m).innerHTML=val(results(o.query));
      $('.body',m).scrollTop=0
    };
    input.addEventListener('input',show);
    input.addEventListener('keydown',ev=>{
     if(ev.key==='Enter'&&!ev.isComposing&&ev.keyCode!==229){
       ev.preventDefault();$('#vwLearnResults .vwLessons button',m)?.click()
     }
    });
    o.reset=()=>{input.value='';show();input.focus({preventScroll:true})}
   }};
   Sheet.open(o)
 };
 ACTS.vwGuideReset=()=>Sheet.top()?.reset?.();

 const bridge=()=>window.BluuShell?.textAI;
 const available=()=>navigator.onLine!==false;
 const initial=()=>!available()?'裝置目前離線':bridge()?'可檢查餘溫模型設定':AI.ok?'裝置 AI 可用':'此處可用本機工具';
 // A configuration lookup only. Never submit a prompt, request a completion
 // or expose the route object. Invalidate the result as soon as we leave.
 function provider(o){
   let checking;
   const active=()=>Sheet.top()===o&&!document.hidden&&!window.BluuShell?.covered;
   const paint=(title=initial(),hint='',busy=false)=>{
     if(Sheet.top()!==o)return;
     const el=$('#modal .vwConnection');if(!el)return;
     $('b',el).textContent=title;
     $('small',el).textContent=hint||(!available()?'連線後再試':bridge()?'只查設定，不會送出提問':AI.ok?'實際回覆視服務狀態而定':'線上 AI 請從餘溫開啟');
     const b=$('[data-a=vwGuideTest]',el);
     if(b){
       b.disabled=busy||!available();
       b.textContent=busy?'檢查中…':'檢查設定'
     }
     el.setAttribute('aria-busy',String(busy))
   };
   const stop=()=>{const c=checking;checking=null;c?.abort();paint()};
   const status=e=>{
    if(e?.type==='bluu:covered'||e?.type==='pagehide'||!active()||!available())stop();
    else if(!checking)paint()
   };
   const watch=['pagehide','online','offline','bluu:covered','bluu:visible'];
   watch.forEach(k=>addEventListener(k,status));
   document.addEventListener('visibilitychange',status);
   o.capture=stop;
   o.onClose=()=>{
    watch.forEach(k=>removeEventListener(k,status));
    document.removeEventListener('visibilitychange',status);
    stop()
   };
   o.after=()=>{if(!checking)paint()};
   o.settings=()=>{if(active()&&bridge()?.current()){stop();bridge().settings()}};
   o.lookup=async()=>{
    const host=bridge();
    if(!active()||!host||!available()||checking)return;
    if(!host.current())return paint('帳號已切換','請從餘溫重新開啟');
    const c=checking=new AbortController(),limit=setTimeout(()=>c.abort(),10000);
    paint('正在確認模型設定','只查設定，不會送出提問',true);
    try{
     const match=await AI.until(c.signal,()=>host.route(c.signal));
     if(c!==checking||!active())return;
     if(bridge()!==host||!host.current())return paint('帳號已切換','請從餘溫重新開啟');
     if(match?.mode==='official')paint('已設定官方模型','送出提問時可能使用虹幣');
     else if(match?.mode==='own')paint('已設定自備模型','送出提問時依服務計費');
     else paint('尚未選好模型','請檢查餘溫 AI 設定')
    }catch{
     if(c===checking&&active())paint(c.signal.aborted?'檢查逾時':'無法讀取模型設定','請檢查網路或重新登入')
    }finally{
     clearTimeout(limit);if(c===checking)checking=null
    }
   }
 }
 ACTS.vwGuideTest=()=>Sheet.top()?.lookup?.();
 ACTS.vwGuideSetup=()=>Sheet.top()?.settings?.();
 ACTS.vwGuideRead=k=>{
   const t=get(k);if(!t)return ACTS.vwGuide();
   const o={title:'操作說明',protected:true,body:()=>{
     const item=get(k);
     if(!item)return h`<p>此工具已隱藏</p>`;
     const [,name,pic,sub,,steps]=item;
     return h`<div class="vwTopic">
       <div class="vwWelcome"><div><small>${sub}</small><h3>${name}</h3></div>${img(pic)}</div>
       ${k==='ai'?h`<div class="vwConnection"><span role="status"><b>${initial()}</b><small></small></span>${bridge()?h`<button class="btn s" data-a="vwGuideTest">檢查設定</button>`:''}</div>`:''}
       <ol>${steps.map((s,i)=>h`<li><i aria-hidden="true">${i+1}</i>${s}</li>`)}</ol>
       ${k==='ai'&&!bridge()&&!AI.ok?h`<p>離線仍可使用手動紀錄</p>`:''}
      </div>`
   },foot:()=>{
     const rows=(get(k)?.[6]||[]).filter(r=>!r[2]||BluuApps.allowed(r[2]));
     if(k==='ai'){
      if(bridge()?.settings)rows.push(['餘溫 AI 設定','vwGuideSetup']);
      if(BluuApps.allowed('ask'))rows.push(['問問布嚕','go:ask'])
     }
     if(!rows.length)rows.push(['全部工具','go:apps:tools']);
     return h`<div class="vwTry">${rows.map(([label,a],i)=>h`<button class="btn ${i?'s':''}" data-a="${a}">${label}</button>`)}</div>`
   }};
   if(k==='ai')provider(o);
   Sheet.open(o)
 };
 return {intent,topics}
})();
