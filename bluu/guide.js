'use strict';
/* Common questions stay on the device. Guide actions refer to existing entry
   points so availability, confirmation and the active account never diverge. */
const BluuGuide=window.BluuGuide=(()=>{
 const fold=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s·?？。，！!.,]/g,'');
 const desk=()=>[
  ['week','幫我安排這週的生活','s_wave','從空檔安排家務與休息','本週 下週 一週安排 時段 待辦 生活規劃 時間 安排生活',
   ['打開一週安排，選本週或下週','點「安排生活」查看空檔','勾選項目後可改時間與名稱','確認後才會加入日曆'],
   [['一週安排','wkView','agenda'],['生活日曆','go:days:agenda','agenda']],'agenda'],
  ['plant','照顧我的植物','s_love','圖鑑、提醒與成長相簿','植物圖鑑 植物花園 澆水 葉子 種植 養護 成長 照顧植物',
   ['從植物圖鑑挑選品種','點「加入我的花園」','填入名稱與照護時間','照顧後可存下照片與筆記'],
   [['植物圖鑑','go:days:gardenBook','gardenBook'],['我的植物','go:days:plants','plants']],'gardenBook'],
  ['look','換布嚕的外觀','s_hop','造型、毛色與個性','造型 柴犬 比熊 馬爾濟斯 毛色 外觀 個性 性格 換狗狗',
   ['開啟「我的布嚕」','選造型、毛色與個性','點「套用」看看布嚕','可隨時恢復原版'],
   [['我的布嚕','palEdit','pal'],['衣帽間','go:collection:closet','closet']],'pal'],
  ['rules','自訂生活流程','s_rest','按時間或開啟時執行','自動化 建立流程 觸發條件 簡報 生活流程 新增流程',
   ['在「流程」點「新增流程」','選時間、條件與想看的內容','先預覽，再儲存並啟用','開啟布嚕時才會執行'],
   [['生活自動化','go:rules','autoLife']],'autoLife'],
  ['start','整理我的首頁','s_wave','常用工具與時段','首頁 桌布 自訂 快捷 拖曳 卡片 長按 時段 模式 入口',
   ['在首頁長按常用工具','拖曳排序，或點選調整','完成後儲存這個模式的排列'],
   [['編輯快捷','apIsland'],['自訂首頁','apSettings']]],
  ['find','快速找工具','s_book','搜尋、紀錄與草稿','搜尋 全域 快速新增 查詢 找東西 快捷鍵 鍵盤',
   ['從首頁點放大鏡','電腦可按 Ctrl 或 ⌘ 加 K','輸入工具名稱或想找的紀錄','點進結果核對後再儲存'],
   [['開啟搜尋','apGlobal'],['全部工具','go:apps:tools']]],
  ['tools','找回隱藏的應用','s_tilt','桌面與顯示設定','消失 不見 還原 功能 隱藏 顯示 應用 模組 資料夾',
   ['先檢查應用是否啟用','再看所屬模組是否顯示','健康工具可以個別隱藏','停用入口會保留原紀錄'],
   [['管理應用','dsManage'],['模組管理','spaceModules'],['健康工具','modules']]],
  ['ai','AI 連不上','s_think','檢查餘溫設定','連接 連線 模型 帳號 登入 網路 離線 AI 重試 語音 安排行程 無法使用',
   ['從餘溫開啟 Bluu.','檢查帳號與 AI 模型設定','回到原工具，重新確認模型','看過內容與費用提示再送出'],[]],
  ['trip','用 AI 安排行程','s_walk','先看草稿，再加入手帳','旅行 行李 海外 行程規劃 旅遊 交通 旅遊規劃 AI 旅行草稿 暫放 手動帶入',
   ['試試「下個月三號去京都住三晚」','核對日期和人數','暫放後可回旅行頁繼續','離開布嚕後清除暫放草稿','確認送給 AI 的內容','核對草稿與預約再加入手帳'],
   [['安排行程','trNewAI','tripAI'],['旅行手帳','go:travel','travel'],['連線說明','vwGuideRead:ai']],'travel'],
  ['house','陪布嚕玩','s_hop','鏡頭、互動與換裝','狗狗 3D 摸摸 旋轉 互動 服裝 衣服 換裝 小屋 暫停 攝影 放大',
   ['滑動畫面空白處轉動鏡頭','雙指捏合調整遠近','點耳朵、臉頰或小爪試試','想看全景時，點「沉浸」'],
   [['進入小屋','go:house','house'],['衣帽間','go:collection:closet','closet'],['布嚕圖鑑','go:collection','collect']],'house'],
  ['one','今天先做一件','s_sit','記待辦、改期與回顧','一次一件 今天完成 生活待辦 今日安排 先做一件 回顧待辦 子任務',
   ['從「今日安排」選日期','輸入「下午三點取包裹」','核對時間後按加號','有多項待辦可選「一次一件」','完成後勾選，也能取消'],
   [['今日事項','dyBrief','agenda'],['一次一件','dyOne','agenda'],['今天做過的事','dyDone','agenda']],'agenda'],
  ['day','補記之前的生活','s_water','選日期與紀錄類別','補登 健康 飲水 補記 歷史 日誌 上週 昨天 時間軸',
   ['在健康中心點選日期','選要補記的工具','核對時間與內容再儲存','用藥只確認實際服用情況'],
   [['健康中心','go:health','health'],['日記','go:library','library']],'health'],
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
   ['儲存管理可檢查離線素材','素材下載可暫停及接續','備份可選擇包含附件','先確認檔案能讀取再換機'],
   [['儲存管理','volPanel'],['資料與備份','vwSettings:3']]],
  ['private','保護私人紀錄','s_sleep','摘要、日誌與文件','隱私 安全 加密 上鎖 密碼 隱藏 保險庫 私密 個人',
   ['隱私模式可隱藏摘要','需要保護的日誌請另設密碼','私人文件可放入保險庫','請妥善保管個人密碼'],
   [['隱私設定','vwSettings:2'],['個人資料保險庫','go:safe']]],
  ['desk','每頁換小組件','s_tilt','桌面總覽與小組件','小組件 調整小組件 換小組件 桌布 換背景 共用 桌面總覽 分頁 桌面 排列',
   ['在應用桌面長按小組件','選「共用」或指定一頁','挑選左右兩個工具並儲存','多頁時點頁數可開總覽'],
   [['生活應用','go:apps'],['桌布與小組件','dsWall']]],
  ['review','回顧這個月','s_report','週、月、年與照片','看週報 生活週報 月報 年報 匯出回顧 年度 回顧 月曆',
   ['先挑一週、一個月或一年','點日曆查看那天的紀錄','右上角可匯出回顧','可另選加上美食照片'],
   [['生活週報','go:report','weekly'],['日記','go:library','library']],'weekly'],
  ['clothes','排一週穿搭','s_rain','挑單品和安排日期','衣櫃 穿搭 搭一套 衣物 洗衣 配衣服 造型 衣著',
   ['放入常穿的衣物','點「搭一套」挑選單品','選擇日期，儲存穿搭','實際穿過再記錄'],
   [['電子衣櫃','go:days:outfits','outfits']],'outfits'],
  ['tray','安排一週餐單','s_eat','選菜和對調餐次','整週餐單 一週餐單 複製本週 換餐 對調餐次 每週餐單',
   ['在每日餐單點「看整週」','切到「一週總覽」','點空格挑選食譜','拖曳圖片可對調餐次'],
   [['每日餐單','go:kitchen:plan','table'],['開啟食譜','go:kitchen:recipes','recipes']],'table'],
  ['clinic','找醫院和診所','s_book','院所名冊和科別','醫療聯絡簿 院所 科別 看診 韓國 日本 中國台灣 中國 美國 醫院 診所',
   ['在醫療聯絡簿選地區','輸入地名或院所名稱','日本名冊可搜尋科別','聯絡前請再向院所核對'],
   [['醫療聯絡簿','go:dossier:contact','dossierClinic']],'dossierClinic'],
  ['atlas','一起排幾座城市','s_walk','收集景點和旅行願望','多城市 多國旅行 景點 郵票 想去的地方 目的地 願望清單',
   ['在旅行手帳探索目的地','選城市與想去的景點','存願望或再加一座城市','安排行程前先核對順序'],
   [['旅行手帳','go:travel','travel']],'travel'],
  ['play','打開玩具箱','s_focus','接球、翻牌與拼圖','玩具箱 小遊戲 接球 翻牌 拼圖 食材猜一猜 記憶配對',
   ['挑一個想玩的遊戲','拼圖可點兩片交換位置','也能試著認出不同食材','接球需要即時 3D'],
   [['布嚕玩具箱','playbox','game']],'game'],
  ['film','把動作拍成動圖','s_hop','GIF 和無聲短片','拍動圖 做動圖 拍成動圖 GIF WebM 影片 輸出 短片 攝影棚 錄影',
   ['開啟圖鑑中的動作','在即時 3D 畫面點相機','選「拍成動圖」和格式','製作後可先試播再下載'],
   [['試拍糰子彈跳','go:collection:view:move_sig_bounce','collect'],['布嚕圖鑑','go:collection','collect']],'collect'],
  ['album','整理小屋相片','s_love','喜歡的照片與留言','小屋相簿 回憶 相冊 相框 相片 拍照 寄語 最愛 愛心',
   ['在小屋或圖鑑拍照','選好相框後存入相冊','打開照片加愛心或編輯','在相冊搜尋寫過的文字'],
   [['回憶相冊','go:collection:memory','mem'],['進入小屋','go:house','house']],'mem'],
  ['camera','遮住照片裡的字','s_think','旋轉、裁切與遮蓋','裁切照片 相片裁切 轉向 遮蓋 遮住 遮擋 遮掉 馬賽克 塗黑 個資 遮字 掃描 萬物相機',
   ['在萬物相機選擇圖片','點「修整」旋轉或裁切','畫出遮蓋區，放大檢查','核對完再決定是否送出'],
   [['萬物相機','dyLens','dayLens']],'dayLens'],
  ['compact','減少紀錄佔用','s_report','預覽與還原儲存格式','精簡儲存 壓縮 容量 使用量 紀錄佔用 本機資料',
   ['先備份，再開啟儲存管理','選「本機資料」和「精簡儲存」','預覽後決定是否切換','回舊版前先恢復相容格式'],
   [['儲存管理','volPanel'],['資料與備份','vwSettings:3']]],
  ['link','連動芝芝','s_eat','查看可連動的內容','芝芝 聯動 連動 連結 共用 chizu 連接',
   ['從餘溫開啟布嚕和芝芝','確認使用同一帳號','在芝芝連動中選擇內容','核對資料後再確認'],
   [['芝芝連動','go:chizu','chizu']],'chizu']
 ];
 const groups=[
  ['上手','start find week desk tools ai link'],
  ['生活','one day clinic kitchen plant tray clothes review'],
  ['玩樂','house look play film album atlas trip'],
  ['設定','notify rules display save compact private camera']
 ].map(([title,keys])=>[title,keys.split(' ')]);
 // Exact titles take priority over a mention in a step or troubleshooting note.
 // A connection question can also contain a travel command.
 const connection=t=>{
   const s=fold(t);
   return /(?:ai|模型)/.test(s)&&/(?:連不(?:上|到)|(?:沒有|沒|不能|無法|未)連(?:線|上|接)|(?:模型|連接|連線|連結|載入|檢查)(?:逾時|超時|失敗|中斷|異常)|無法使用(?:ai|模型)|(?:沒|未|尚未)設定(?:ai|模型)|(?:提示|叫我|要)回(?:餘|余)溫|模型讀不到|找不到(?:ai|模型)|ai(?:無法使用|不能用|用不了|沒反應|沒有回應|無回應))/.test(s)
 };
 const matching=(list,words)=>{
   const phrase=words.join('');
   if(connection(phrase))return list.filter(t=>t[0]==='ai');
   const rank=t=>{
    const title=fold(t[1]),keywords=t[4].split(/\s+/).map(fold);
    if(title===phrase)return 0;
    if(title.includes(phrase)||keywords.includes(phrase))return 1;
    const tags=[title,fold(t[3]),...keywords];
    if(words.every(s=>tags.some(k=>k.includes(s))))return 2;
    const fields=tags.concat(t[5].map(fold));
    return words.every(s=>fields.some(k=>k.includes(s)))?3:-1
   };
   return list.map(t=>[t,rank(t)]).filter(([,n])=>n>=0).sort((a,b)=>a[1]-b[1]).map(([t])=>t)
 };
 const visible=x=>(x[0]!=='one'||!BluuSpace.privateView()&&BluuApps.allowed('lists'))&&(!x[7]||BluuApps.allowed(x[7]))&&(x[0]!=='week'||BluuApps.allowed('ask'));
 const topics=()=>desk().filter(visible);
 const readQuery=q=>q.replace(/^(?:請問|請|教我|布嚕|幫我)\s*/,'').replace(/^(?:(?:請)?問一下|使用指南|操作說明|怎麼|如何|在哪裡|教學)\s*(?:找到|找|開啟|看|用|使用|進入|設定)?/,'');
 const get=k=>topics().find(t=>t[0]===k);
 const intent=t=>{
  const s=fold(t).replace(/^(?:請問|請|幫我|教我|布嚕)+/g,'');
  if(/^(?:(?:bluu|bluulife|布嚕|功能)?(?:使用|操作|入門|新手|上手|說明)?(?:指南|說明|教學|手冊|幫助)|怎麼用|如何使用|help)$/.test(s))return ['使用指南','找操作說明與設定','vwGuide'];
  if(connection(s)||/^(?:檢查|確認|設定|查看)?(?:餘溫|連上)?(?:ai|模型)(?:怎麼|無法|不能|連不上|沒|沒有|未|不會|不|用不了|斷線|失敗|連線|連接|連上|設定|連結|開啟|問題|檢查|怎麼辦|網路|起來)+$/.test(s))return ['AI 連線說明','檢查餘溫模型設定','vwGuideRead:ai'];
  if(/^(?:使用指南|操作說明|怎麼|如何|在哪裡|教學)/.test(s)){
   const target=readQuery(s);
   if(target.length>1){
    const t=matching(topics(),[target])[0];
    if(t)return [t[1],'查看使用指南','vwGuideRead:'+t[0]]
   }
  }
 };
 const art={week:'dy_today',plant:'dy_plant',look:'dy_pupbluu',rules:'dy_rules',start:'dy_lodge',find:'dy_search',tools:'dy_folders',ai:'s_think',trip:'dy_travel',house:'s_hop',day:'dy_health',kitchen:'dy_kitchen',notify:'dy_alarm',display:'dy_color',save:'dy_inbox',private:'dy_pass',link:'g_k_link',desk:'dy_tasks',review:'dy_popup',clothes:'dy_hangers',tray:'dy_bento',clinic:'hf_book',atlas:'dy_stamptokyo',play:'dy_playbox',film:'dy_camera',album:'dy_memory',camera:'dy_post',compact:'dy_box'};
 const results=(q,group)=>{
   const words=readQuery(q.normalize('NFKC')).split(/\s+/).map(fold).filter(Boolean);
   const list=topics(),ids=groups[group][1];
   const found=words.length?matching(list,words):ids.map(k=>list.find(t=>t[0]===k)).filter(Boolean);
   return found.length?h`<div class="vwLessons">${found.map(([k,name,pic,sub])=>h`<button data-a="vwGuideRead:${k}">${img(art[k]||pic)}<span><strong>${name}</strong><small>${sub}</small></span>${ic('right')}</button>`)}</div>`:
     h`<div class="vwNoLesson">${img('s_empty')}<strong>換個關鍵字試試</strong><button class="btn s" data-a="vwGuideReset">回到主題</button></div>`
 };
 ACTS.vwGuide=()=>{
  const lessons=new Set(topics().map(t=>t[0]));
  const o={title:'使用指南',group:0,query:'',body:()=>h`<div class="vwGuide">
    <div class="vwWelcome"><div><small>BLUU LIFE · 2.2</small><h3>想先試試什麼？</h3></div>${img('s_book')}</div>
    <label class="vwLearnFind">${ic('search')}<input type="search" enterkeyhint="search" aria-label="搜尋操作說明" placeholder="搜尋操作說明" value="${o.query}" maxlength="48" autocomplete="off" autocapitalize="none"></label>
    <div class="vwLearnGroups" role="group" aria-label="指南分類"${BluuKit.attr('hidden',!!o.query.trim())}>
     ${groups.map(([title,keys],i)=>keys.some(k=>lessons.has(k))?h`<button type="button" data-guide="${i}" aria-pressed="${i===o.group}">${title}</button>`:'')}
    </div>
    <div id="vwLearnResults">${results(o.query,o.group)}</div>
   </div>`,after:m=>{
    const input=$('.vwLearnFind input',m),bar=$('.vwLearnGroups',m);
    const show=()=>{
      o.query=input.value;bar.hidden=!!o.query.trim();
      for(const b of $$('[data-guide]',bar))b.setAttribute('aria-pressed',String(+b.dataset.guide===o.group));
      $('#vwLearnResults',m).innerHTML=val(results(o.query,o.group));
      $('.body',m).scrollTop=0
    };
    bar.addEventListener('click',ev=>{
      const b=ev.target.closest('[data-guide]');if(!b||+b.dataset.guide===o.group)return;
      o.group=+b.dataset.guide;show()
    });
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
      if(bridge()&&BluuApps.allowed('tripAI'))rows.push(['AI 安排行程','trNewAI']);
      if(BluuApps.allowed('ask'))rows.push(['問問布嚕','go:ask'])
     }
     if(!rows.length)rows.push(['全部工具','go:apps:tools']);
     const os=k==='ai'&&!bridge()&&!AI.ok;
     const url='https://watermelon0307.github.io/?bluu=';
     return h`<div class="vwTry">${os?h`<a class="btn" target="_blank" rel="noopener noreferrer" href="${url+'home'}">開啟餘溫 Bluu.</a>
       ${BluuApps.allowed('tripAI')?h`<a class="btn s" target="_blank" rel="noopener noreferrer" href="${url+'travel&bluuPlan=new'}">AI 安排行程</a>`:''}`:''}${rows.map(([label,a],i)=>h`<button class="btn ${os||i?'s':''}" data-a="${a}">${label}</button>`)}</div>`
   }};
   if(k==='ai')provider(o);
   Sheet.open(o)
 };
 return {intent,topics,connection}
})();
