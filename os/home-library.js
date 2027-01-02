/* WARMTH OS 主畫面：App 資料庫（os/home-library.js，在 adapters.js 之後載入）
   主畫面右上角的放大鏡 → 整頁玻璃面板：搜尋＋依用途分好類的所有 App（分類與桌面「＋」同一份：os/desk.js）。
   主畫面原本的排列（頁面、資料夾、自己拖過的位置）完全不動；這裡只是「找得到」的另一個入口。
   圖示用主畫面同一份 App 清單（inst.A）與桌面目錄的名字、連結與圖形。「＋」面板（desk/panel.mjs）也從這裡打開。 */
(function () {
  'use strict';
  var W = window.WOS;
  var D = window.WarmthDesk;   // 桌面目錄：可以放上桌面的 App 與捷徑
  if (!W || !D || typeof W.adapt !== 'function') return;
  // Home has no dependency on the much larger Settings dictionary.
  // These strings are for fixed interface copy only, never user content.
  const copy={
    "天氣瓶載入中…":["天气瓶加载中…","天気ボトルの読込中…","날씨 병 불러오는 중…","Loading weather…"],
    "載入失敗":["加载失败","読込失敗","로딩 실패","Unable to load"],
    "連線恢復或回桌面時重試":["联网或返回桌面时重试","再接続時やホームに戻る時に再試行","재연결 또는 홈 복귀 시 다시 시도","Retries on reconnect or return to Home"],
    "便利貼暫時只保留在這個畫面，請檢查儲存空間":["便签仅保留在当前画面，请检查存储空间","メモはこの画面でのみ保持されます。空き容量をご確認ください","메모는 이 화면에서만 유지됩니다. 저장 공간을 확인하세요","This note is only available on this screen. Check storage space."],
    "桌面已滿，已保留原來的排列":["桌面已满，已保留原来的排列","ホーム画面に空きがないため、元の配置を維持しました","홈 화면이 가득 차 기존 배치를 유지했어요","Home is full. Your layout is unchanged."],
    "只有前五頁可以放小組件。":["只有前五页可以放小组件。","ウィジェットは最初の 5 ページにのみ配置できます。","위젯은 처음 다섯 페이지에만 배치할 수 있어요.","Widgets fit on the first five pages only."],
    "這一頁放不下了":["这一页放不下了","このページには空きがありません","이 페이지에 공간이 없습니다","No room on this page"],
    "Dock 已滿，App 已放回資料夾":["Dock 已满，应用已放回文件夹","Dock がいっぱいです。アプリをフォルダに戻しました","Dock이 가득 차 앱을 폴더에 다시 넣었어요","The Dock is full. The app is back in its folder."],
    "桌面分頁":["桌面分页","ホームのページ","홈 화면 페이지","Home pages"],
    "分頁載入失敗，請重試":["分页加载失败，请重试","ページを開けません。もう一度お試しください","페이지를 열지 못했어요. 다시 시도하세요","Couldn’t open pages. Try again."],
    "正在載入桌面工具…":["正在加载桌面工具…","デスクトップを読込中…","홈 도구 불러오는 중…","Loading Home tools…"],
    "桌面工具載入失敗，請點「＋」重試":["桌面工具加载失败，请点「＋」重试","読み込めません。「＋」を押して再試行","불러오지 못했습니다. +로 다시 시도하세요","Home tools couldn’t load. Tap + to retry."],
    "已移除圖示。可從「＋」加回。":["已移除图标。可用「＋」加回。","削除しました。「＋」で再追加できます。","아이콘을 삭제했습니다. +로 다시 추가할 수 있습니다.","Icon removed. Use + to add it back."],
    "聊天與陪伴":["聊天与陪伴","会話","대화","Chat"],
    "生活":["生活","暮らし","생활","Life"],
    "探索與遊戲":["探索与游戏","探検とゲーム","탐험과 게임","Explore & play"],
    "芝芝":["芝芝","チーズ","치즈","CHIZU"],
    "創作與學習":["创作与学习","創作と学習","창작과 학습","Create & learn"],
    "系統":["系统","システム","시스템","System"],
    "我的 App":["我的应用","自作アプリ","내 앱","My apps"],
    "其他":["其他","その他","기타","Other"],
    "找不到這個 App":["找不到此应用","該当するアプリはありません","앱을 찾을 수 없습니다","No matching apps"],
    "搜尋 App":["搜索应用","アプリを検索","앱 검색","Search apps"],
    "搜尋與 App 資料庫":["搜索与应用库","検索とライブラリ","검색 및 앱 보관함","Search and app library"],
    "宅邸":["宅邸","邸宅","저택","Manor"],
    "餘溫宅邸地圖":["余温宅邸地图","邸宅マップ","저택 지도","Manor map"],
    "主題地圖":["主题地图","テーママップ","테마 지도","Theme map"],
    "搜尋 App、角色、檔案與訊息（App 資料庫）":["搜索应用、角色、文件与消息","アプリ、キャラクター、ファイル、メッセージを検索","앱, 캐릭터, 파일, 메시지 검색","Search apps, characters, files and messages"],
    "新增":["新增","追加","추가","Add"],
    "新增捷徑":["添加快捷方式","ショートカットを追加","바로가기 추가","Add shortcut"],
    "桌布":["壁纸","壁紙","배경","Wallpaper"],
    "完成":["完成","完了","완료","Done"],
    "第 # 頁":["第 # 页","# ページ","#페이지","Page #"],
    "# 則通知":["# 条通知","通知 # 件","알림 #개","Notifications, #"],
    "資料夾":["文件夹","フォルダ","폴더","Folder"],
    "關閉資料夾":["关闭文件夹","フォルダを閉じる","폴더 닫기","Close folder"],
    "拖曳功能載入失敗，請重新開啟資料夾":["拖动功能加载失败，请重新打开文件夹","ドラッグを読み込めません。フォルダを開き直してください","드래그를 불러올 수 없습니다. 폴더를 다시 열어 주세요","Drag unavailable. Reopen the folder to retry."],
    "天氣":["天气","天気","날씨","Weather"],
    "依時區":["按时区","推定","추정","est."],
    "目前位置":["当前位置","現在地","현재 위치","Here"],
    "台北":["台北","台北","타이베이","Taipei"],
    "北京":["北京","北京","베이징","Beijing"],
    "上海":["上海","上海","상하이","Shanghai"],
    "東京":["东京","東京","도쿄","Tokyo"],
    "首爾":["首尔","ソウル","서울","Seoul"],
    "香港":["香港","香港","홍콩","Hong Kong"],
    "新加坡":["新加坡","シンガポール","싱가포르","Singapore"],
    "還沒有天氣資料":["还没有天气数据","天気情報なし","날씨 정보 없음","No weather yet"],
    "讀取中…":["读取中…","読込中…","불러오는 중…","Loading…"],
    "天氣讀不到":["无法读取天气","取得できません","불러오기 실패","Unavailable"],
    "天氣服務回應逾時，稍後再試":["天气服务超时，稍后再试","応答時間切れ","응답 시간 초과","Timed out"],
    "天氣服務今天的查詢額度用完了":["今日天气额度已用完","本日の上限です","오늘 한도 도달","Daily limit hit"],
    "連不上天氣服務":["天气服务离线","接続できません","연결할 수 없음","Offline"],
    "天氣資料太舊了":["天气数据已过期","更新が必要です","정보 만료","Out of date"],
    "還沒選城市":["还没选择城市","都市を未選択","도시 미선택","Pick a city"],
    "打開天氣瓶，選你的城市":["打开天气瓶选择城市","天気の瓶で都市を選択","날씨병에서 도시 선택","Choose a city in Weather"],
    "正在讀天氣瓶的資料":["正在读取天气","天気を確認中","날씨 확인 중","Checking weather"],
    "點右上角重新整理，或打開天氣瓶":["点右上角刷新或打开天气瓶","右上で更新するか天気の瓶を開く","새로 고침 또는 날씨병 열기","Refresh or open Weather"],
    "稍後再試一次":["稍后再试","後でもう一度","나중에 다시 시도","Try again later"],
    "正在更新天氣":["正在更新天气","天気を更新中","날씨 업데이트 중","Updating weather"],
    "重新整理天氣":["刷新天气","天気を更新","날씨 새로 고침","Refresh weather"],
    "用目前城市":["使用当前城市","現在地を使う","현재 도시 사용","Use city"],
    "開自動定位":["开启定位","位置を使う","자동 위치","Auto-locate"],
    "不用自動定位，不再提示":["不用定位，不再提示","自動位置情報の案内を非表示","자동 위치 안내 숨기기","Dismiss location suggestion"],
    "現在的城市是用時區猜的。":["当前城市按时区推测。","タイムゾーンからの推定です。","시간대로 추정한 도시입니다. ","City estimated from your time zone. "],
    "已經允許定位，按一下就用目前城市":["已允许定位，点按使用当前城市","現在地の使用は許可済みです。タップで適用","위치가 허용되었습니다. 탭하여 현재 도시 사용","Location allowed. Tap to use your city"],
    "按一下打開自動定位":["点按开启自动定位","タップして自動位置情報を有効にする","탭하여 자동 위치 켜기","Tap to enable automatic location"],
    "點一下編輯":["点按编辑","タップして編集","탭하여 편집","Tap to edit"],
    "打開天氣瓶":["打开天气瓶","天気の瓶を開く","날씨병 열기","Open Weather"],
    "明天":["明天","明日","내일","Tomorrow"],
    "後天":["后天","明後日","모레","In 2 days"],
    "還沒有預報資料":["暂无预报","予報なし","예보 없음","No forecast"],
    "新霓市（虛構）":["新霓市（虚构）","新霓市（架空）","신예시 (가상)","Neon (fiction)"],
    "新霓市還沒開始":["新霓市尚未开始","新霓市は未開始","신예시 시작 전","City not started"],
    "先到新霓市入住，或在天氣瓶改看真實天氣":["入住新霓市或改看真实天气","入居するか現実の天気に変更","입주 또는 실제 날씨 선택","Move in or choose real weather"],
    "新霓市沒有預報":["新霓市暂无预报","新霓市は予報なし","가상 예보 없음","No city forecast"],
    "晴天":["晴天","晴れ","맑음","Sunny"],
    "多雲":["多云","曇り","구름","Cloudy"],
    "陰天":["阴天","曇天","흐림","Overcast"],
    "小雨":["小雨","小雨","이슬비","Drizzle"],
    "大雨":["大雨","大雨","비","Rain"],
    "雷雨":["雷雨","雷雨","뇌우","Storms"],
    "下雪":["下雪","雪","눈","Snow"],
    "起霧":["起雾","霧","안개","Fog"],
    "大風":["大风","強風","강풍","Windy"],
    "沙塵":["沙尘","黄砂","먼지","Dust"],
    "日出":["日出","日の出","일출","Sunrise"],
    "日落":["日落","日の入","일몰","Sunset"],
    "晴朗夜晚":["晴朗夜晚","快晴の夜","맑은 밤","Clear"],
    "雨後放晴":["雨后放晴","雨上がり","갬","Clearing"],
    "新霓市的天氣":["新霓市的天气","新霓市の天気","신예시 날씨","City weather"],
    "新霓市 · 虛構的城市":["新霓市 · 虚构城市","新霓市（架空）","신예시 (가상)","Neon City (fictional)"],
    "離線":["离线","オフライン","오프라인","Offline"],
    "那時的預報":["当时的预报","予報","예보","Forecast"],
    "昨天":["昨天","昨日","어제","Yesterday"],
    "更新":["更新","更新","업데이트","Updated"],
    "高":["高","最高","최고","H"],
    "低":["低","最低","최저","L"],
    "小組件":["小组件","ウィジェット","위젯","Widgets"]
  };
  let language=-1, dayFormat, lastDay, dayLine;
  const text=key=>language>0 && Object.hasOwn(copy,key) ? copy[key][language-1] || key : key;
  function changeLanguage() {
    const next=D.languageIndex?.()??0;
    if (language===next) return false;
    language=next;
    const code=D.locale?.()||'zh-Hant';
    document.documentElement.lang=code;
    lastDay=null;
    try {
      dayFormat=language>1 && new Intl.DateTimeFormat(code,{weekday:'short',month:'short',day:'numeric'});
    } catch {dayFormat=null;}
    return true;
  }
  function dateLine(d) {
    if(!dayFormat)return '';
    const day=d.getFullYear()*512+d.getMonth()*32+d.getDate();
    if(day!==lastDay) {dayLine=dayFormat.format(d);lastDay=day;}
    return dayLine;
  }
  function weather(wx,v,edit) {
    wx.guessLabel=text('依時區');
    wx.dismiss=text('不用自動定位，不再提示');
    if(!language)return;
    const t=text, T=wx.city;
    // A typed city keeps its own spelling. Only translate system guesses.
    if(v.guess || v.src==='neon' || !v.city || T==='目前位置')wx.city=t(T);
    for(const field of ['et','es','syncLabel','hintText','name','fcNote'])wx[field]=t(wx[field]);
    if(v.src==='neon')wx.big=t(wx.big);
    const time=s=>s.replace(/^昨天 /,t('昨天')+' ');
    function status(s) {
      const value=t(s||'');
      return time(value)
        .replace(/^高 (.+°) 低 (.+°)$/,t('高')+' $1 '+t('低')+' $2')
        .replace(/^即時天氣 · (.+) 更新$/,(_,at)=>t('更新')+' '+time(at))
        .replace(/^離線 · (?:最後更新 )?(.+?)(（顯示那時的預報）)?$/,(_,at,fc)=>
          t('離線')+' · '+time(t(at))+(fc?' · '+t('那時的預報'):''));
    }
    wx.sub=status(v.sub);
    wx.hintLabel=t('現在的城市是用時區猜的。')+t(v.granted?'已經允許定位，按一下就用目前城市':'按一下打開自動定位');
    if(wx.fc.length){
      const days=['','日一二三四五六','日月火水木金土','일월화수목금토',['Su','Mo','Tu','We','Th','Fr','Sa']][language];
      wx.fc=wx.fc.map(row=>{
        const idx='日一二三四五六'.indexOf(row.t.slice(1));
        return {...row,t:row.t.startsWith('週')&&idx>=0?days[idx]:t(row.t)};
      });
    }
    return [t('天氣'),wx.has ? [wx.city,wx.name,v.temp!=null?v.temp+'°':'',status(v.line||v.sub)].filter(Boolean).join(' ')
      : wx.et+', '+wx.es,edit?t('點一下編輯'):wx.has?t('打開天氣瓶'):''].filter(Boolean).join(', ');
  }
  changeLanguage();
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function solid(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return c || '#CFE0FF'; var p = m[1].split(','); return 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')'; }

  W.adapt('Home', function (inst) {
    var root = W.root();
    if (!root || !inst || !inst.A || root.__hl) return;
    root.__hl = true;
    D.RETIRED.forEach(function (id) { delete inst.A[id]; });
    // 「備忘錄」捷徑改由芝芝開啟。仍在多工列表中的舊視窗保留自己的標題，改名也不影響芝芝。
    const notesWindowHref = inst.A.notes?.href;
    if (inst.A.notes) inst.A.notes.href = 'Chizu.html#/notes?view=memo';
    if (inst.A.phone) { inst.A.phone.n = '通信'; inst.A.phone.k += ' 通訊 SMS'; }
    // 舊版模板會另加預設元件。只過濾實際呈現的清單，使用者的備忘、訊息和信件仍留在原處。
    var order = inst.WORDER.slice(), loadWidgets = inst.wLoad.bind(inst);
    // Snapshot-aware launchers validate one layout/widget pair and park
    // locked tiles in revealWidgets. Filtering earlier would discard them
    // on the next edit. Only older templates need the compatibility filter.
    if (typeof inst.revealWidgets !== 'function') {
      inst.wLoad = function () {
        var state = loadWidgets.apply(null, arguments);
        state.wl = D.visibleWidgets(state.wl);
        return state;
      };
    }
    function refreshWidgets() {
      var open = D.unlocked('phone');
      inst.WORDER = order.filter(function (k) { return open || (k !== 'mail' && k !== 'sms'); });
      var state = inst.state, wl = D.visibleWidgets(state.wl);
      if (wl.length !== state.wl.length || !open && state.phone) {
        inst.setState({ wl: wl, phone: open && state.phone });
      }
    }
    refreshWidgets();
    // Public modules can outlive a tap. A late download must not open a
    // picker or restore an old arrangement over another page or account.
    const requests=new Map(), attempts=new Map();
    const modules={
      panel:n=>n?import('./desk/panel.mjs#retry-'+n):import('./desk/panel.mjs'),
      pages:n=>n?import('./desk/pages.mjs#retry-'+n):import('./desk/pages.mjs'),
      picker:n=>n?import('./desk/picker.mjs#retry-'+n):import('./desk/picker.mjs'),
      folders:n=>n?import('./desk/folders.mjs#retry-'+n):import('./desk/folders.mjs')
    };
    function part(name) {
      if(requests.has(name))return requests.get(name);
      let timer;
      const n=attempts.get(name)||0;
      const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('desktop_timeout')),12000);});
      const task=Promise.race([modules[name](n),limit]).catch(error=>{
        requests.delete(name);
        attempts.set(name,n+1);
        throw error;
      }).finally(()=>clearTimeout(timer));
      requests.set(name,task);
      return task;
    }
    let deskActive=true, openingDesk, deskVisit=0;
    function deskReady(owner,epoch) {
      return root.isConnected && deskActive && epoch===deskVisit && W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner;
    }
    function clearOpening(ticket){
      if(ticket!==openingDesk||!ticket)return;
      clearTimeout(ticket.timer);
      clearTimeout(ticket.wait);
      ticket.wake?.(false);
      ticket.note.remove();
      root.classList.remove('hl-wait');
      openingDesk=null;
    }
    W.onVisibility?.(shown=>{
      deskActive=shown;
      if(!shown){deskVisit++;clearOpening(openingDesk);}
      else openingDesk?.wake?.(true);
    });
    function cancelOpening(){
      if(openingDesk){deskVisit++;clearOpening(openingDesk);}
    }
    document.addEventListener('keydown',e=>{
      if(openingDesk && !e.isComposing && e.key==='Escape'){
        e.preventDefault();
        cancelOpening();
      }
    });
    document.addEventListener('wos:home-library',()=>{if(root.hasAttribute('data-wos-home-library'))cancelOpening();});
    async function chooser(){
      const ui=await part('picker');
      if(await ui.css()===false)throw Error('desktop_style');
      return ui;
    }
    // On Back the shell can paint Home two frames before resuming it.
    // Accept a tap on the revealed surface, never one behind an app.
    function revealing() {
      const flags=document.documentElement.classList;
      return !document.hidden && flags.contains('wos-covered') && !flags.contains('wos-home-obscured');
    }
    // A pinch is only eligible while the first finger is still a stationary
    // press. Never steal a widget edit, folder, horizontal swipe or app drag.
    let bounce;
    inst.beginOverview = function(g,e) {
      const s=inst.state, surface=document.getElementById('hmroot');
      if (!surface || !g?.touch || g.mode!=='press' || e.pointerType!=='touch' ||
          g.pid===e.pointerId || g.wid || !inst.deskCurrent() || !deskActive || openingDesk ||
          s.page>=s.L.pages.length || s.dr || s.wdr || s.fo || s.wed || s.wpOn || s.libOn ||
          root.hasAttribute('data-wos-home-library') ||
          e.target.closest?.('[data-nog],[data-wg],[data-x],input,textarea,select,[contenteditable]')) return false;
      const a={x:g.x0,y:g.y0}, b={x:e.clientX,y:e.clientY};
      const span=()=>Math.hypot(b.x-a.x,b.y-a.y);
      const start=span();
      if (start<80*g.scale) return false;
      const still=()=>window.WarmthMotion?.still?.() || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const move=!still();
      bounce?.cancel();
      clearTimeout(inst.lpT);
      g.mode='pinch';
      g.second=e.pointerId;
      inst.capture(g.pid);
      inst.capture(g.second);
      let scale=1, frame, cancelled=false;
      g.pinchSample=ev=>{
        const point=ev.pointerId===g.pid ? a : ev.pointerId===g.second ? b : null;
        if (!point || cancelled) return false;
        point.x=ev.clientX;
        point.y=ev.clientY;
        const d=span();
        // Spreading two fingers or translating both as a pair isn't a pinch.
        if (d>start*1.14) cancelled=true;
        scale=1-Math.min(.14,Math.max(0,(1-d/start)*.36));
        if (move && frame==null) frame=requestAnimationFrame(()=>{
          frame=null;
          if (g===inst.g) surface.style.scale=String(scale);
        });
        return !cancelled && start-d>=Math.max(42*g.scale,start*.24);
      };
      g.untie=()=>{
        if (frame!=null) cancelAnimationFrame(frame);
        const from=surface.style.scale;
        surface.style.removeProperty('scale');
        if (from && from!=='1' && !still() && surface.animate && !document.hidden) {
          try {
            bounce=surface.animate([{scale:from},{scale:'1'}],{duration:180,easing:'cubic-bezier(.2,.85,.28,1)'});
          } catch {}
        }
        try { if (surface.hasPointerCapture(g.second)) surface.releasePointerCapture(g.second); } catch {}
      };
      return true;
    };
    inst.openDesk=function(tab) {
      if(openingDesk){openingDesk.tab=tab;return openingDesk.task;}
      const owner=W.draftOwner?.(), epoch=deskVisit;
      if(!deskReady(owner,epoch) && !revealing())return;
      if(document.querySelector('.dk:not(.out):not([hidden])'))return;
      const ticket={tab,note:document.createElement('div')};
      openingDesk=ticket;
      root.classList.add('hl-wait');
      ticket.timer=setTimeout(()=>{
        if(!deskReady(owner,epoch) || openingDesk!==ticket)return;
        ticket.note.setAttribute('role','status');
        ticket.note.className='hl-loading';
        ticket.note.textContent=text('正在載入桌面工具…');
        document.body.appendChild(ticket.note);
      },350);
      const ready=deskActive?Promise.resolve(true):new Promise(resolve=>{
        ticket.wake=resolve;
        ticket.wait=setTimeout(()=>resolve(false),220);
      });
      ticket.task=ready.then(async shown=>{
        if(!shown || openingDesk!==ticket || !deskReady(owner,epoch))return;
        let panel,ui,kind;
        // Resolve the latest tap only. Loading a slow chunk must not
        // resurrect the first surface after a different request.
        do {
          kind=ticket.tab==='pages' && !inst._deskProblem?'pages':'panel';
          [panel,ui]=await Promise.all([part(kind),chooser()]);
          if(openingDesk!==ticket || !deskReady(owner,epoch))return;
        } while (kind!==(ticket.tab==='pages' && !inst._deskProblem?'pages':'panel'));
        panel.open(inst,W,ticket.tab,ui);
      }).catch(()=>{
        if(openingDesk===ticket && deskReady(owner,epoch))W.toast(text(ticket.tab==='pages'?'分頁載入失敗，請重試':'桌面工具載入失敗，請點「＋」重試'));
      }).finally(()=>clearOpening(ticket));
      return ticket.task;
    };
    // 拿掉一個圖示：底下說一聲，可以復原
    inst.removed=function(n,was) {
      const owner=W.draftOwner?.(), epoch=deskVisit;
      chooser().then(m=>{
        if(!deskReady(owner,epoch))return;
        m.snack(m.T('gone',{n}),m.T('undo'),()=>{
          if(deskReady(owner,deskVisit) && inst.deskUndo(was)===false)W.toast(m.T('changed'));
        });
      }).catch(()=>{if(deskReady(owner,epoch))W.toast(text('已移除圖示。可從「＋」加回。'));});
    };
    // 聊天組合包（2026-12）：原本桌面上有信箱、電話等，第一次打開時說一聲去哪裡取得，只說一次
    try {
      var lay = D.stored(), had = lay && (+lay.sc || 0) < 2 && D.ids(lay).some(function (id) { return D.PACKS.talkpack.indexOf(id) >= 0; });
      if (had && D.got().indexOf('phone') < 0 && !localStorage.getItem('warmth.home.pack')) {
        localStorage.setItem('warmth.home.pack', '1');
        chooser().then(function (m) { m.snack(m.T('moved'), m.T('pack.go'), function () { W.go('Market.html#talkpack'); }, 9000); }).catch(function () { /* 只是少一行提示 */ });
      }
    } catch (e) { /* 讀不到排版 */ }
    // 平板、電腦的虛擬桌面可以放哪些 App：就是這份 A 表裡有自己頁面的那些（不帶 #、? 的入口），交給外殼；
    // 外殼再扣掉遊戲、3D 這類不留在背景的頁面。舊外殼沒有 setAppCatalog 時，桌面照舊只放常用的五個。
    // A link can point inside an app. Never add those aliases as separate
    // resident windows. Resolve the current name and availability on demand.
    inst.searchLinks = function () {
      var entries = [], hidden = inst.offHome(), shortcut=D.shortcuts?.()||D.app;
      var ids = new Set(Object.keys(inst.A).concat(Object.keys(D.SC || {})));
      ids.forEach(function (id) {
        var descriptor = inst.A[id] || D.SC[id];
        if (hidden[id] || !descriptor || !String(descriptor.href || '').includes('#')) return;
        var entry = inst.A[id]||shortcut(id);
        if (entry && entry.href) entries.push({id:id, name:entry.n, href:entry.href, keys:[id,descriptor.n,entry.k].join(' ')});
      });
      return entries;
    };
    function catalogSync() {
      try {
      var catalog = [], hidden = inst.offHome();
      Object.keys(inst.A).forEach(function (id) {
        if (hidden[id]) return;
        var a = inst.A[id], href = a && a.href;
        if (typeof href !== 'string' || !/^[A-Za-z0-9_-]+(\.dc)?\.html$/.test(href)) return;
        catalog.push({ page: href.replace(/(\.dc)?\.html$/, ''), file: href, name: String(a.n || ''), keys: String(a.k || '') });
      });
      catalog.push({page:'Widgets',file:'Widgets.html',name:'小組件',keys:'桌面 小組件 Widget 工作空間'});
      if (!hidden.phone) catalog.push({page:'Messages',file:'Messages.dc.html',name:'通信',keys:'電話 通訊 簡訊 短信 SMS 聯絡人'});
      var shell = window.parent !== window && window.parent.WarmthOS;
      if (shell && typeof shell.setAppCatalog === 'function') shell.setAppCatalog(catalog);
      } catch (e) { /* 外殼不在或不同源：略過 */ }
    }
    catalogSync();
    window.addEventListener('storage', function (e) {
      if (!e.key || /(^|:)warmth\.market\.builtin$/.test(e.key)) {
        refreshWidgets();
        catalogSync();
        if (inst.state.fo && !D.unlocked('phone') && !inst.state.F[inst.state.fo]) inst.setState({fo:null});
      }
    });
    let folderPending;
    inst.loadFolderDrag=()=>{
      if(inst.pressFolder || folderPending)return;
      folderPending=part('folders').then(({press})=>{
        if(!root.isConnected)return;
        inst.pressFolder=press;
      }).catch(()=>{
        if(root.isConnected && inst.state.fo)inst.flash(text('拖曳功能載入失敗，請重新開啟資料夾'));
      }).finally(()=>{folderPending=null;});
    };
    inst.homeText=text;
    inst.homeDate=dateLine;
    inst.homeWeather=weather;
    const key='warmth.home.labels.v1';
    const read=()=>{
      try {
        const value=JSON.parse(localStorage.getItem(key));
        if(value&&typeof value==='object'&&!Array.isArray(value))return value;
      }catch{}
      return {};
    };
    const names=Object.create(null);
    function applyNames() {
      const labels=read();
      let changed=false;
      for(const id of Object.keys(inst.A)){
        const app=inst.A[id];
        if(!Object.hasOwn(names,id)){
          names[id]=app.n;
          if(D.title?.(id,'',4))app.k=((app.k||'')+' '+app.n+' '+D.title(id,app.n,4)).trim();
        }
        const label=labels[id];
        if(id.startsWith('my_') && !label)continue;
        const next=typeof label==='string' && label.trim() ? label.slice(0,20)
          : D.title?.(id,names[id],language)||names[id];
        if(app.n!==next){app.n=next;changed=true;}
      }
      return changed;
    }
    // 改過的名稱也告訴外殼：視窗標題、最近使用、拖曳列跟主畫面同一個名字（來源仍只有 warmth.home.labels.v1）
    const windowHref=id=>id==='notes'?notesWindowHref:inst.A[id].href;
    const publish=()=>{
      if(W.isCurrentProfile?.()===false)return;
      const map=Object.create(null);
      for(const [id,name] of Object.entries(read())){
        if(!Object.hasOwn(inst.A,id))continue;
        const href=windowHref(id);
        if(id.startsWith('sc_') && /[?#]/.test(href))continue;
        const page=typeof href==='string'&&href.split(/[?#]/)[0].replace(/^.*\//,'').replace(/(\.dc)?\.html$/,'');
        if(page&&typeof name==='string'&&name.trim()&&!map[page])map[page]=name.trim().slice(0,20);
      }
      // The localized default must remain available even while a user
      // label overrides it. Never send a translated name as a user edit.
      const defaults=Object.create(null);
      if(language)for(const id of Object.keys(inst.A)){
        if(id.startsWith('sc_'))continue;
        const label=D.title?.(id,'',language);
        if(!label)continue;
        const page=/^([\w-]+)(?:\.dc)?\.html$/.exec(windowHref(id))?.[1];
        if(page && !defaults[page])defaults[page]=label;
      }
      try{window.parent!==window&&window.parent.WarmthOS?.setAppNames?.(map,defaults);}catch{}
    };
    const initial=applyNames();
    publish();
    if(initial || language)inst.setState({});
    // Clearing a custom name restores the localized default. Never write
    // a translation back to the stored layout or a user's folder.
    function localize(event) {
      if(W.isCurrentProfile?.()===false)return;
      const changed=changeLanguage();
      if(!changed && event?.type!=='storage')return;
      if(applyNames()||changed)inst.setState({});
      topLabels();
      publish();
      catalogSync();
    }
    window.addEventListener('storage',event=>{
      if(!event.key || /(^|:)warmth\.(?:lang|home\.labels\.v1)$/.test(event.key))localize(event);
    });
    document.addEventListener('warmth:lang',localize);
    document.addEventListener('wos:shown',localize);
    window.addEventListener('languagechange',localize);
    (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu,openMenuFor})=>{

      // The primary press on an app belongs exclusively to drag. Keep the
      // secondary menu available to right-click and keyboard users.
      const folder=node=>Object.hasOwn(inst.state.F,node.closest('[data-app]').dataset.app);
      inst.canHoldMenu=g=>g.node && (g.wid || g.id && Object.hasOwn(inst.state.F,g.id));
      function pressed(node) {
        clearTimeout(inst.lpT);
        const g=inst.g;
        if (g?.mode==='lift' && g.node?.contains(node)) {
          queueMicrotask(()=>{
            if (inst.g===g) g.menu=document.querySelector('dialog.warmth-context[open]');
          });
        } else inst.cancelHomePointer();
      }
      const appActions=node=>{
        const id=node.closest('[data-app]').dataset.app;
        const {L,edit}=inst.state;
        const at=inst.where(L,id);
        if (!edit && at && inst.state.F[id]) {
          const folder=inst.state.F[id];
          pressed(node);
          return [
            {label:'打開資料夾',run:()=>inst.openFolder(id)},
            {label:'重新命名',run:()=>inst.openFolder(id,false,'rename')},
            {label:'更換外觀',run:()=>inst.openFolder(id,false,'style')},
            {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})},
            {label:'解散資料夾',confirm:'解散「'+folder.n+'」？所有 App 都會留在桌面。',run:()=>{
              if(inst.state.F[id]===folder) inst.dissolveFolder(id);
            }}
          ];
        }
        if(edit||!at||!Object.hasOwn(inst.A,id))return [];
        pressed(node);
        const app=inst.A[id];
        const group=at.z==='dock'?L.dock:L.pages[at.p];
        function move(delta){
          if(inst.state.L!==L)return;
          const order=group.slice();
          order.splice(at.i,1);
          order.splice(at.i+delta,0,id);
          const layout=at.z==='dock'?{...L,dock:order}:{...L,pages:L.pages.map((p,i)=>i===at.p?order:p)};
          inst.setState({L:layout});
          inst.saveLay(layout);
        }
        const last=at.z==='dock'?-1:inst.state.L.pages.length-1;
        return [
          {label:'開啟',icon:'↗',run:()=>app.href?W.go(app.href,node):inst.tapApp(id)},
          {label:'重新命名',icon:'✎',run:()=>{
            const name=prompt('圖示名稱（最多 20 字，留空＝原本的名稱）',app.n)?.trim();
            if(name===undefined)return;
            if(name.length>20)return inst.flash('名稱請限制在 20 字以內');
            const all=read();
            if(name)all[id]=name;else delete all[id];
            try{localStorage.setItem(key,JSON.stringify(all));}
            catch{return inst.flash('無法保存名稱');}
            app.n=name||D.item(id)?.n0||names[id]||app.n;
            inst.setState({});
            publish();
            catalogSync();
          }},
          {label:'更換圖示',icon:'◇',hidden:!window.WarmthIcons?.APPS[id],run:()=>W.go('IconStudio.html?app='+id,node)},
          {label:'移動',children:[
            {label:'往前一格',disabled:at.i===0?'已在最前面':'',run:()=>move(-1)},
            {label:'往後一格',disabled:at.i===group.length-1?'已在最後面':'',run:()=>move(1)},
            {label:'移到上一頁',hidden:last<0,disabled:at.p===0?'已在第一頁':'',run:()=>inst.toPage(id,at.p-1)},
            {label:'移到下一頁',hidden:last<0,disabled:at.p===last&&(last+1>=(D.MAX_PAGES??64)||group.length<2)?'沒有下一頁':'',run:()=>inst.toPage(id,at.p+1)},
            {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})}
          ]},
          {label:'從桌面移除',confirm:'移除「'+app.n+'」？只拿掉圖示，功能與資料都會保留。',run:()=>{
            if(inst.where(inst.state.L,id))inst.removeApp(id);
          }}
        ];
      };
      const widgetActions=node=>{
        const id=node.dataset.wg;
        const {wl,edit}=inst.state;
        const widget=wl.find(w=>w.id===id);
        if(edit||!widget)return [];
        pressed(node);
        const [name,supported]=inst.WT[widget.k];
        const sizes=Object.entries({s:'小',m:'中',l:'大'}).map(([sz,label])=>{
          const onPage=inst.wOn(widget.p,wl).map(w=>w.id===id?{...w,sz}:w);
          const disabled=!supported.includes(sz)?'不支援':widget.sz===sz?'目前尺寸':
            !inst.wFits(widget.p,onPage)?'本頁空間不足':'';
          return {label,disabled,run:()=>inst.wSize(id,sz)};
        });
        const skins=inst.wSkins().map(([sk,label])=>({
          label,disabled:widget.st?.sk===sk?'目前樣式':'',
          run:()=>{if(inst.wSkins().some(k=>k[0]===sk))inst.wSt(id,{sk});}
        }));
        return [
          {label:'調整尺寸',children:sizes},
          {label:window.WarmthI18n?.t('widget.open')||'開啟桌面小組件',run:()=>W.go('Widgets.html',node)},
          {label:'更換樣式',children:skins,disabled:skins.length?'':'沒有可用樣式'},
          {label:'詳細設定',run:()=>inst.setState({wed:id})},
          {label:'進入拖曳編輯',run:()=>inst.setState({edit:true})},
          {label:'移除小組件',confirm:'移除「'+name+'」及其桌面設定？',run:()=>inst.wRm(id)}
        ];
      };
      registerMenu('[data-app] .app',appActions,{longPress:folder});
      registerMenu('.wgw[data-wg]',widgetActions);
      inst.openHeldMenu=g=>{
        const node=g.wid?g.node:g.node?.querySelector('.app');
        if (node?.isConnected) openMenuFor(node,g.wid?widgetActions:appActions);
      };
      root.dataset.iconMenus='ready';
    }).catch(()=>{ /* 舊離線快取仍使用原本的桌面手勢 */ });
    // 主畫面上的「通信」：短信頁的分頁、應用中心與 App 資料庫用 Home.dc.html#phone/<分頁> 打開
    function fromHash() {
      var m = /^#phone(?:\/(recent|contacts|keypad))?$/.exec(location.hash); if (!m) return;
      history.replaceState(history.state, '', location.pathname + location.search);
      if (!D.unlocked('phone')) { W.go('Market.html#talkpack'); return; }
      inst.setState({ phone: true, missed: 0, contact: null, fo: null, tab: m[1] || inst.state.tab });
    }
    window.addEventListener('hashchange', fromHash); fromHash();
    css();
    var manor = D.SC.sc_manor, atlas = D.SC.sc_atlas, widgets = D.SC.sc_widgets;
    function app(id) { return inst.A[id] || D.app(id); }
    var map = document.createElement('button');
    map.type = 'button'; map.className = 'hl-btn hl-manor'; map.setAttribute('aria-label', '餘溫宅邸地圖');
    map.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="' + manor.d + '"/></svg>宅邸';
    map.addEventListener('click', function () { W.go(manor.href, map); });
    root.appendChild(map);
    var themes = document.createElement('button');
    themes.type = 'button'; themes.className = 'hl-atlas'; themes.setAttribute('aria-label','主題地圖');
    themes.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="'+atlas.d+'"/></svg>';
    themes.addEventListener('click', function () { W.go(atlas.href, themes); });
    root.appendChild(themes);
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'hl-btn'; btn.setAttribute('aria-label', '搜尋 App、角色、檔案與訊息（App 資料庫）');
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
    root.appendChild(btn);
    // A shortcut is opt-in per desk and device. Its face never displays
    // tasks, titles or any private source, even while the app is unlocked.
    var shortcut=document.createElement('button');
    shortcut.type='button';shortcut.className='hl-btn hl-widgets';
    shortcut.hidden=true;shortcut.setAttribute('aria-label',window.WarmthI18n?.t('widget.title')||widgets.n);
    shortcut.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="'+widgets.d+'"/></svg>';
    shortcut.addEventListener('click',function(){ W.go(widgets.href,shortcut); });
    // 打開電話、App、資料夾或來電時，放大鏡不要浮在那些畫面上面；整理桌面時上方是編輯列，也先收起來。
    // 宅邸、主題地圖可以在「我的 → 桌面與捷徑」關掉（warmth.home.top：{ manor: 0, atlas: 0 }），關掉後照樣能從「＋」加成捷徑
    var tops = {};
    function readTops() { try { tops = JSON.parse(localStorage.getItem('warmth.home.top')) || {}; } catch (e) { tops = {}; } }
    readTops();
    window.addEventListener('storage', function (e) { if (!e.key || e.key === 'warmth.home.top') { readTops(); sync(); } });
    function topLabels(){
      map.lastChild.data=text('宅邸');
      map.setAttribute('aria-label',text('餘溫宅邸地圖'));
      themes.setAttribute('aria-label',text('主題地圖'));
      btn.setAttribute('aria-label',text('搜尋 App、角色、檔案與訊息（App 資料庫）'));
      shortcut.setAttribute('aria-label',text('小組件'));
    }
    topLabels();
    var pinned=false;
    function pin(){
      try{
        var ctx=W.host.widgetContext();
        pinned=!!ctx&&localStorage.getItem('warmth.local.widget-view.v1.'+encodeURIComponent(ctx.owner)+'.'+ctx.active+'.shortcut')==='yes';
      }catch(e){pinned=false;}
      if(pinned&&!shortcut.parentNode)root.appendChild(shortcut);
      if(!pinned)shortcut.remove();
      sync();
    }
    W.on(function(e){if(e.type==='refresh'&&e.scope==='widgets:change')pin();});
    document.addEventListener('wos:shown',pin);document.addEventListener('wos:uncovered',pin);
    window.addEventListener('storage',function(e){if(!e.key||e.key.includes('warmth.local.widget-view.')||e.key.includes('warmth.vdesk.'))pin();});
    let mode='', hint, expiry;
    function hideTip() {
      clearTimeout(expiry);
      hint?.remove();
      hint=null;
    }
    document.addEventListener('wos:covered',hideTip);
    document.addEventListener('wos:library',hideTip);
    document.addEventListener('pointerdown',hideTip,true);
    function tip(kind) {
      if(mode===kind)return;
      mode=kind;
      hideTip();
      if(!kind)return;
      let guide;
      try { guide=window.parent.YWTutorial; } catch { return; }
      guide?.desktopHint?.(kind,line=>{
        const s=inst.state;
        if(mode!==kind || !root.isConnected || document.hidden || W.isCurrentProfile?.()===false ||
          s.foStyle || s.wpOn || s.wed || s.libOn || document.activeElement?.id==='fdname' ||
          document.documentElement.matches('.wos-covered,.wos-parked'))return false;
        hint=document.createElement('div');
        hint.className='hm-first';
        hint.setAttribute('role','status');
        hint.textContent=line;
        const panel=kind==='folder' && document.getElementById('fdwell');
        if(panel) {
          hint.style.top=panel.offsetTop+panel.offsetHeight+20+'px';
          hint.style.bottom='auto';
        }
        (panel ? panel.parentElement : root).appendChild(hint);
        expiry=setTimeout(hideTip,4200);
        return true;
      });
    }
    pin();
    function sync() {
      var st = inst.state || {}, hide = !!(st.phone || st.fo != null || st.call || st.edit);
      function set(b, off) { if (b.hidden !== off) b.hidden = off; }
      tip(st.phone || st.call ? '' : st.fo ? 'folder' : st.edit ? 'edit' : '');
      set(btn, hide); set(map, hide || tops.manor === 0); set(themes, hide || tops.atlas === 0); set(shortcut, !pinned || hide || !!st.page);
    }
    if (typeof inst.watchHomeOverlays === 'function') inst.watchHomeOverlays(sync);
    else setInterval(sync, 300); // An older cached Home can load a newer adapter.

    var pane = document.createElement('div');
    pane.className = 'hl-pane'; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-modal','true'); pane.setAttribute('aria-label', '搜尋與 App 資料庫'); pane.hidden = true;
    root.appendChild(pane);

    function tile(id,shortcut) {
      var a = inst.A[id]||shortcut(id); if (!a || (!a.href && id !== 'phone') || off[id]) return '';   // 不放主畫面的 App（錢包、還沒從應用中心取得的）不列出來
      var col = solid(a.glow);
      return '<button type="button" class="hl-app" data-id="' + id + '" data-n="' + esc(a.n + (a.k ? ' ' + a.k : '')) + '"><span class="hl-ic" style="--c:' + col + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + esc(a.d || '') + '"/></svg></span><b>' + esc(a.n) + '</b></button>';
    }
    var off = {}, lastLayout, tileIndex;
    function simpleFold(s) { return s.normalize('NFKC').toLowerCase(); }
    function clearTiles() {
      pane.replaceChildren();
      lastLayout=null;
      tileIndex=null;
    }
    function build() {
      off = inst.offHome ? inst.offHome() : {};
      const shortcut=D.shortcuts?.()||D.app;
      pane.setAttribute('aria-label',text('搜尋與 App 資料庫'));
      var used = {}, html = '', header = '<div class="hl-top"><label class="hl-q"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" aria-label="搜尋 App" spellcheck="false" autocorrect="off" autocapitalize="none" maxlength="96" placeholder="搜尋 App" enterkeyhint="search" autocomplete="off"></label><button type="button" class="hl-close">完成</button></div>';
      D.groups().forEach(function (g) {
        if (g[0] === 'pick') return;   // 「常加的」是給「＋」用的，這裡照用途分就好
        var t = g[2].map(function (id) { used[id] = 1; return tile(id,shortcut); }).join('');
        if (t) html += '<section class="hl-g" data-g="' + g[0] + '"><h4>' + esc(text(g[1])) + '</h4><div class="hl-grid">' + t + '</div></section>';
      });
      var rest = Object.keys(inst.A).filter(function (id) { return !used[id] && inst.A[id] && inst.A[id].href && !/^tel:/.test(inst.A[id].href); }).map(id=>tile(id,shortcut)).join('');
      if (rest) html += '<section class="hl-g" data-g="other"><h4>' + text('其他') + '</h4><div class="hl-grid">' + rest + '</div></section>';
      html += '<p class="hl-none">' + text('找不到這個 App') + '</p>';
      const scroll = pane.querySelector('.hl-scroll'), top = pane.querySelector('.hl-top');
      // Reuse only app tiles, after checking every name, icon and visibility
      // rule again. Always replace the search field so a late lookup or
      // previous input listener cannot affect this opening.
      if (html === lastLayout && scroll && top && !pane.querySelector('.hl-results,.hl-filters')) {
        top.outerHTML = header;
        for (const el of scroll.querySelectorAll('.hl-app[hidden],.hl-g[hidden]')) el.hidden = false;
        scroll.querySelector('.hl-none').classList.remove('on');
      } else {
        pane.innerHTML = header + '<div class="hl-scroll">' + html + '</div>';
        lastLayout = html;
        tileIndex = null;
      }
      var input = pane.querySelector('input');
      input.placeholder=text('搜尋 App');
      input.setAttribute('aria-label',input.placeholder);
      pane.querySelector('.hl-close').textContent=text('完成');
      var fold = window.top.WarmthSearch?.fold || simpleFold;
      // No search history is cached. Index only visible catalog metadata
      // on the first filter, and drop it together with the tile elements.
      function index() {
        if (!tileIndex || tileIndex.fold!==fold) {
          const groups=Array.from(pane.querySelectorAll('.hl-g'),g=>({
            g, tiles:Array.from(g.querySelectorAll('.hl-app'),b=>({b,name:b.textContent,key:fold(b.getAttribute('data-n'))}))
          }));
          tileIndex={fold,groups};
        }
        return tileIndex.groups;
      }
      var empty = pane.querySelector('.hl-none');
      var composing = false, turn = 0;
      function paint(q,spell) {
        var any=false;
        for(const {g,tiles} of index()){
          var shown=false;
          for(const {b,name,key} of tiles){
            var on=!q || key.includes(q) || !!spell?.(name);
            if(b.hidden===on)b.hidden=!on;
            if(on)shown=true;
          }
          if(g.hidden===shown)g.hidden=!shown;
          if(shown)any=true;
        }
        empty.classList.toggle('on',!any);
      }
      function filter(e){
        const id=++turn;
        const q=fold(input.value.trim());
        const spell=!composing&&!e?.isComposing&&window.top.WarmthSearch?.nameMatcher?.(q);
        paint(q,typeof spell==='function'?spell:null);
        if(spell?.then)spell.then(result=>{
          if(result&&turn===id&&input.isConnected&&pane.classList.contains('on')&&q===fold(input.value.trim()))
            paint(q,result);
        });
      }
      input.addEventListener('input',filter);
      input.addEventListener('compositionstart',()=>{turn++;composing=true;});
      input.addEventListener('compositionend',()=>{composing=false;filter();});
    }
    var hideTimer, returnFocus = false, finder;
    // The list is usable before Finder arrives. Reserve the same wrapping
    // rows so a late response never moves a tile out from under a finger.
    function reserveFilters() {
      var locale;
      try { locale = window.WarmthI18n?.lang?.() || localStorage.getItem('warmth.lang'); } catch {}
      var lang = [locale, ...(navigator.languages || [navigator.language])]
        .find(code => /^(zh|ja|ko|en)/i.test(code))?.slice(0,2).toLowerCase() || 'zh';
      pane.classList.toggle('hl-wide-labels', lang !== 'zh');
      var reserved = document.createElement('div');
      reserved.className = 'hl-finder-reserve';
      reserved.setAttribute('aria-hidden','true');
      for (var n=0;n<7;n++) reserved.append(document.createElement('span'));
      pane.querySelector('.hl-scroll').before(reserved);
      return function finish(failed) {
        if (!failed) { reserved.remove(); return; }
        var note = document.createElement('div');
        note.className='hl-finder-error';
        note.setAttribute('role','status');
        note.textContent = ({en:'Only app search is available right now.',ja:'現在はアプリのみ検索できます。',ko:'현재는 앱만 검색할 수 있어요.'})[lang]
          || (locale==='zh-Hans'?'目前只能搜索 App':'目前只能搜尋 App');
        reserved.removeAttribute('aria-hidden');
        reserved.append(note);
      };
    }
    // Keep the actual Home document alive while its full-screen dialog
    // covers it. A quick reopen cancels the pending close notification.
    function coverHome(on) {
      var root = document.documentElement;
      if (root.hasAttribute('data-wos-home-library') === on) return;
      if (on) root.setAttribute('data-wos-home-library', '');
      else root.removeAttribute('data-wos-home-library');
      document.dispatchEvent(new Event('wos:home-library'));
    }
    function visit(page, button, keyboard) {
      returnFocus = keyboard;
      try { W.go(page, button); }
      finally { close(); }
    }
    function trimTiles() {
      // Keep the regular tile cache for quick re-entry. A covered picker
      // has no user input to preserve and can be rebuilt from the launcher.
      if (pane.hidden && pane.firstChild &&
          (window.WarmthFluid?.policy?.lowMemory || navigator.deviceMemory<=2)) {
        clearTiles();
      }
    }
    let returning;
    function finishClose() {
      clearTimeout(hideTimer);
      if (pane.classList.contains('on')) return;
      pane.hidden=true;
      coverHome(false);
      trimTiles();
    }
    function suspend() {
      if (inst.g?.mode==='search') inst.cancelHomePointer();
      returning?.cancel();
      returning=null;
      // An opaque app can cover Home before the fade finishes. Otherwise
      // a quick return shows the old overlay or leaves widgets paused.
      close();
      finishClose();
    }
    W.onOwnerChange(function () {
      suspend();
      returnFocus=false;
      clearTiles();
    });
    W.onVisibility(function (show) { if (!show) suspend(); });
    window.addEventListener('wos:fluid',trimTiles);
    W.on(function (event) {
      if (finder && ['refresh','message','message_update','messages_removed'].includes(event.type)) finder.refresh();
    });
    function open(e) {
      if (pane.classList.contains('on')) return;
      clearTimeout(hideTimer);
      returnFocus = false;
      pane.querySelector('.hl-finder-reserve')?.remove();
      build();
      var settle = W.live && reserveFilters();
      pane.inert = false; pane.hidden = false;
      pane.querySelector('.hl-scroll').scrollTop = 0;
      void pane.offsetWidth;
      pane.classList.add('on');
      coverHome(true);
      document.dispatchEvent(new Event('wos:library'));
      btn.setAttribute('aria-expanded', 'true');
      // 鍵盤開啟時可直接搜尋。觸控開啟時不主動叫出螢幕鍵盤。
      var input = pane.querySelector('input');
      if (e.detail === 0) input.focus({ preventScroll: true });
      if (settle) import('./finder/panel.mjs').then(function (mod) {
        if (!input.isConnected || !pane.classList.contains('on')) return;
        finder = mod.mount({W,pane,esc,visit});
        settle(false);
      }).catch(function () {
        if (input.isConnected && pane.classList.contains('on')) settle(true);
      });
    }
    function close(focus) {
      if (!pane.classList.contains('on')) return;
      pane.classList.remove('on');
      if (finder) { finder.dispose(); finder = null; }
      pane.querySelector('input').value = '';
      pane.inert = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focus && !btn.hidden) btn.focus({ preventScroll: true });
      hideTimer = setTimeout(finishClose, 320);
    }
    // Reuse the desktop's press, pointer capture, direction lock and cancel
    // paths. The status area owns top-edge pulls. Do not build or query
    // anything until a deliberate release on the active desktop.
    inst.startLibraryPull = function(g) {
      const motion=window.WarmthMotion;
      if (g.y0<96 || g.sy<92 || g.sy>=680 || !motion?.gestures()) return;
      const owner=W.draftOwner?.(), epoch=deskVisit, page=inst.state.page;
      const available=()=>inst.homeVisible() && deskReady(owner,epoch) &&
        !openingDesk && !btn.hidden && pane.hidden && inst.state.page===page &&
        !inst.state.edit && !inst.state.call && !inst.state.phone && inst.state.fo==null &&
        !document.querySelector('dialog[open],.dk:not(.out):not([hidden])');
      if (!available()) return;
      returning?.cancel();
      returning=null;
      const cancel=()=>{ if (inst.g===g) inst.cancelHomePointer(); };
      const check=()=>{ if (!motion.gestures()) cancel(); };
      window.addEventListener('wos:motion',check);
      window.addEventListener('wos:fluid',check);
      document.addEventListener('wos:library',cancel);
      g.untie=()=>{
        window.removeEventListener('wos:motion',check);
        window.removeEventListener('wos:fluid',check);
        document.removeEventListener('wos:library',cancel);
        const transform=btn.style.transform;
        btn.style.transform='';
        if (transform && motion.gestures() && inst.homeVisible()) {
          const animation=returning=motion.animate(btn,[{transform},{transform:'none'}],'page');
          const done=()=>{ if (returning===animation) returning=null; };
          animation?.finished.then(done,done);
        }
      };
      return {
        move() {
          if (g.drawFrame!=null) return;
          g.drawFrame=requestAnimationFrame(()=>{
            g.drawFrame=null;
            if (inst.g!==g) return;
            const dy=Math.max(0,g.ly-g.sy), ratio=dy/(dy+75);
            btn.style.transform='translate3d(0,'+(ratio*58).toFixed(1)+'px,0) scale('+(1+ratio*.36).toFixed(3)+')';
          });
        },
        release(e) {
          const dy=(e.clientY-g.y0)/g.scale;
          const vy=(g.input?.speed(e).vy || 0)/g.scale;
          if (!e.defaultPrevented && dy>Math.abs(e.clientX-g.x0)*1.25/g.scale &&
              (dy>=76 || dy>=42 && vy>.55) && vy>-.4 && motion.gestures() && available()) {
            open({detail:0});
          }
        }
      };
    };
    btn.addEventListener('click', open);
    document.addEventListener('keydown', function (e) {
      if (!pane.classList.contains('on') || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Tab') {
        var views = Array.from(pane.querySelectorAll('input,button:not([disabled])')).filter(function (el) { return el.getClientRects().length; });
        if (!views.length) return;
        var first = views[0], last = views[views.length - 1];
        if (!pane.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault(); (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      close(true);
    });
    pane.addEventListener('click', function (e) {
      if (!pane.classList.contains('on')) return;
      if (e.target.closest('.hl-close')) { close(true); return; }
      var b = e.target.closest('.hl-app'); if (!b || b.hidden) return;
      var a = app(b.getAttribute('data-id')); if (!a) return;
      // 讓外殼在面板收合前取得正確的圖示位置。收合動效可與開窗同時進行。
      returnFocus = e.detail === 0;
      try { if (!a.href) inst.tapApp(b.getAttribute('data-id')); else if (W.go) W.go(a.href, b); else location.href = a.href; }
      finally { close(); }
    });
    document.addEventListener('wos:uncovered', function () {
      if (returnFocus && !btn.hidden) btn.focus({ preventScroll: true });
      returnFocus = false;
    });
    document.addEventListener('wos:shown', function () { if (!pane.hidden) close(); });
  });

  function css() {
    if (document.getElementById('hl-css')) return;
    var s = document.createElement('style');
    s.id = 'hl-css';
    s.textContent = [
      // 霧／夜都走 kit.css 的變數（放大鏡按鈕的玻璃用 Home 的 --hglass）
      '.hl-atlas,.hl-btn{position:absolute;right:18px;top:42px;z-index:30;width:36px;height:36px;border:0;border-radius:18px;display:flex;align-items:center;justify-content:center;color:var(--hw-sub,var(--wk-ink-2));cursor:pointer;',
      ' background:var(--hglass,var(--wk-glass));-webkit-backdrop-filter:var(--wk-glass-blur);backdrop-filter:var(--wk-glass-blur);box-shadow:var(--hw-edge,var(--wk-edge)),0 6px 16px -10px var(--hsc,rgba(30,44,62,.4))}',
      '.hl-atlas{right:62px}',
      'html[lang="en"] .hl-btn.hl-manor{font-size:12px;letter-spacing:.2px}',
      '.hl-wait .addt{opacity:.58;cursor:progress}.hl-loading{position:fixed;bottom:calc(116px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);max-width:90%;padding:10px 16px;border-radius:20px;background:var(--wk-surface,#fff);color:var(--wk-ink,#223);box-shadow:0 4px 18px #0002;pointer-events:none;z-index:180;white-space:nowrap;font-size:14px}',
      '.hl-btn.hl-manor{left:18px;right:auto;width:78px;gap:5px;font-size:13px;font-weight:600;letter-spacing:1px}',
      '.hl-btn.hl-widgets{left:18px;right:auto;top:102px;width:44px;height:44px;border-radius:50%}',
      '.hl-atlas[hidden],.hl-btn[hidden]{display:none}',
      // A centered focus/scroll request must move the app list alone. The
      // hidden Home canvas also overflows, and snapping it back a frame later
      // can put a different tile under a tap that is already on its way.
      'html[data-wos-home-library] .hroot{overflow:clip!important}',
      '.hl-pane{position:absolute;left:0;top:0;width:100%;height:100%;z-index:60;box-sizing:border-box;padding:52px 20px 24px;display:flex;flex-direction:column;color:var(--wk-ink);opacity:0;transition:opacity .2s var(--wk-ease);',
      ' background:color-mix(in srgb,var(--wk-bg1) 97%,transparent)}',  // 整頁面板不做背景模糊（裡面的清單會捲動）
      '.hl-pane.on{opacity:1}.hl-pane[hidden]{display:none}',
      '.hl-top{display:flex;align-items:center;gap:12px}',
      '.hl-q{flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:44px;padding:0 16px;border-radius:22px;color:var(--wk-ink-3);background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}',
      '.hl-q input{flex:1;min-width:0;border:0;outline:0;background:none;color:var(--wk-ink);font:400 15px/1 var(--wk-sans);-webkit-appearance:none;appearance:none}',
      '.hl-q input::placeholder{color:var(--wk-ink-3)}.hl-q input::-webkit-search-cancel-button{display:none}',
      '.hl-close{flex:none;min-height:44px;min-width:44px;border:0;background:none;color:var(--wk-acc);font:500 15px/1 var(--wk-sans);padding:8px 2px;cursor:pointer}',
      '.hl-scroll{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;margin:8px -20px 0;padding:0 20px 24px;scrollbar-width:none}.hl-scroll::-webkit-scrollbar{display:none}',
      '.hl-g{margin-top:16px;padding:14px 8px 8px;border-radius:24px;background:var(--wk-surface);outline:1px solid var(--wk-line);outline-offset:-1px}',
      '.hl-g h4{margin:2px 0 10px 12px;font:600 15px/1.3 var(--wk-serif);letter-spacing:.04em;color:var(--wk-ink)}',
      '.hl-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 0}',
      '.hl-app{display:flex;flex-direction:column;align-items:center;gap:7px;padding:6px 0 8px;border:0;background:none;color:var(--wk-ink);cursor:pointer;border-radius:16px}',
      '.hl-app:active{background:var(--wk-surface-2)}',
      '.hl-ic{width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;color:var(--wk-ink-2);',
      ' background:var(--wk-surface-solid);outline:1px solid var(--wk-line);outline-offset:-1px}',
      '.hl-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
      '.hl-app b{max-width:78px;font-size:11.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.hl-app[hidden],.hl-g[hidden]{display:none}',
      '.hl-none{display:none;margin:40px 0;text-align:center;font-size:13px;color:var(--wk-ink-2)}.hl-none.on{display:block}',
      `.hl-pane[data-find-mode]:not([data-find-mode=apps]){background:var(--wk-bg1)}
.hl-pane.on .hl-q input:focus-visible{outline:none!important}
.hl-filters,.hl-task-filters,.hl-finder-reserve{display:flex;gap:2px;margin-top:12px;flex:none;flex-wrap:wrap;overflow-x:auto;scrollbar-width:none}
.hl-pane{--hl-hit-size:max(44px,calc(44px / var(--wos-s,1)))}
.hl-pane .hl-q,.hl-pane .hl-close{min-height:var(--hl-hit-size)}
.hl-pane .hl-close{min-width:var(--hl-hit-size)}
.hl-pane .hl-q input{font-size:max(16px,calc(16px / var(--wos-s,1)))}
.hl-task-filters[hidden]{display:none}
.hl-task-filters:not([hidden]){margin-top:6px;margin-inline:2px}
.hl-hit .hl-task-info{display:flex;flex-wrap:wrap;gap:4px 16px;font:400 12px/1.55 var(--wk-sans);color:var(--wk-ink-2);font-variant-numeric:tabular-nums}
.hl-hit .hl-task-state{font:500 12px/1.5 var(--wk-sans);color:var(--wk-acc);flex:none}
.hl-pane :is(.hl-filters,.hl-task-filters) button,.hl-results button,.hl-clear{border:0;background:none;font:500 13px/1.4 var(--wk-sans);color:var(--wk-acc);min-height:var(--hl-hit-size);min-width:var(--hl-hit-size);cursor:pointer;border-radius:14px;padding:0 8px}
.hl-pane :is(.hl-filters,.hl-task-filters) button{color:var(--wk-ink-2);flex:1 0 auto;white-space:nowrap;padding:0 4px}
.hl-finder-reserve{position:relative}
.hl-finder-reserve span{flex:1 0 auto;min-width:var(--hl-hit-size);height:var(--hl-hit-size);border-radius:14px;background:var(--wk-surface)}
.hl-finder-error{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font:500 13px/1.4 var(--wk-sans);background:var(--wk-bg1);color:var(--wk-ink-2)}
.hl-pane.hl-wide-labels :is(.hl-filters button,.hl-finder-reserve span){flex-basis:22%}
@media(max-width:365px){.hl-pane :is(.hl-filters button,.hl-finder-reserve span){flex-basis:22%}}
.hl-pane :is(.hl-filters,.hl-task-filters) button[aria-pressed=true]{color:var(--wk-ink);background:var(--wk-surface);box-shadow:inset 0 0 0 1px var(--wk-line);font-weight:650}
.hl-pane :is(.hl-filters,.hl-task-filters) button:focus-visible,.hl-pane .hl-results button:focus-visible,.hl-clear:focus-visible,.hl-q:focus-within{outline:2px solid var(--wk-acc);outline-offset:-2px}
.hl-pane[data-find-mode]:not([data-find-mode=apps]) .hl-none,.hl-pane[data-find-mode]:not([data-find-mode=apps]):not([data-find-mode=all]) .hl-g,.hl-clear[hidden]{display:none}
.hl-clear{padding:0;margin:0 -12px 0 -6px;font-size:22px;color:var(--wk-ink-2)}
.hl-live{position:absolute;clip-path:inset(50%);overflow:hidden;width:1px;height:1px;white-space:nowrap}
.hl-notice{display:flex;align-items:center;flex-direction:column;text-align:center;gap:10px;padding:22px 12px;font:400 14px/1.65 var(--wk-sans);color:var(--wk-ink-2)}
.hl-block{margin:12px 0;padding:0 6px 6px;border-radius:22px;background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}
.hl-row,.hl-first,.hl-pages{display:flex;align-items:center;justify-content:space-between;min-width:0;gap:8px}
.hl-row{min-height:44px;padding:0 4px 0 10px}
.hl-row h4{margin:0;font:600 15px/1.35 var(--wk-serif)}
.hl-results .hl-hit{color:var(--wk-ink);text-align:start;display:flex;flex-direction:column;gap:5px;width:100%;padding:10px}
.hl-results .hl-hit + .hl-hit{border-top:1px solid var(--wk-line);border-radius:0}
.hl-results button:active{background:var(--wk-surface-2)}
.hl-first{width:100%;align-items:baseline}
.hl-name,.hl-path,.hl-time{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.hl-name{font:600 15px/1.5 var(--wk-sans);display:flex;min-width:0}
.hl-name bdi{overflow:hidden;text-overflow:ellipsis}
.hl-name small{flex:none;margin-inline-start:4px}
.hl-time{flex:none;max-width:45%;font-variant-numeric:tabular-nums}
.hl-path,.hl-time,.hl-ordinal{color:var(--wk-ink-2);font:400 12px/1.5 var(--wk-sans)}
.hl-text{font:400 14px/1.5 var(--wk-sans);overflow-wrap:anywhere;max-width:100%}
.hl-text .hl-by{color:var(--wk-ink-2)}
.hl-results mark{color:inherit;background:color-mix(in srgb,var(--wk-acc) 22%,transparent);border-radius:3px;font-weight:600}
.hl-pages{padding:4px}
.hl-pages .hl-next{margin-inline-start:auto}`,
      '@media (prefers-reduced-motion:reduce){.hl-pane{transition:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }
})();
