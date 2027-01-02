/* 雲端語音辨識（ElevenLabs Scribe／OpenAI）＋辨識方式自動選擇。
   瀏覽器的語音辨識在 iPhone／iPad 上常常收不到，所以有設定金鑰時改成「收音 → 斷句 → 送去辨識 → 回傳文字」。
   - YWSTT.use()：要不要用雲端（設定 yw_asr_mode：auto｜browser｜cloud；auto＝iPhone、沒有瀏覽器辨識、主畫面 App 模式時用雲端）
   - YWSTT.auto(onFinal, onInterim, continuous, opts)：通話與聊天用。自動挑最好的方式（雲端或瀏覽器內建），
     一種方式真的不能用時安靜地換另一種；暫時性的問題自己重試，只有需要使用者處理時才回報一次（opts.onError）。回傳停止函式
   - YWSTT.listen(onFinal, onInterim, continuous, opts)：雲端辨識。直接讀麥克風的 PCM（不靠計時器抽樣）：
       · 預錄緩衝 0.4 秒，開頭不會被切掉；斷句看「聲音的時間」不是「畫面的時間」，畫面再忙也不會漏
       · 噪音底自適應、停頓約 0.62 秒算一句、句子太長（12 秒以上）在換氣處自動分段
       · TA 說話時（YWSTT.playback(true)）門檻提高，喇叭的回音不會被當成你在說話
       · 太短或不像人聲的聲音不送出；辨識結果只有標點或是常見的幻聽字幕就丟掉
   - YWSTT.dictate(opts)：按住說話用（聊天）。跟通話同一套斷句：邊說邊送、字一段一段出來（opts.onText(段落, 正在說='…')），
       放開後保留聽出的字和原音。只有每一段都明確遭拒，而且原音完整，才整段再試一次。
       → Promise<{ parts, redo }>；失敗時 reject 的 Error 帶 code 與 parts（已經辨識出來的段落）。cancel() 直接丟掉
   - YWSTT.record(opts)：舊的「錄完一段再辨識」，{ stop() → Promise<文字>, cancel() }（只剩拿不到 PCM 時的備援）
   - 名字提示：每個入口都可以帶 opts.hints（陣列或回傳陣列的函式）；YWSTT.hints(角色 id, 額外的詞, 對話 id) 回傳一個函式，
     讀取當前對話的名字提示（/api/characters/:id/asr-hints，最多 5 分鐘，資料變更時失效）。ElevenLabs 的名字提示開不開看 yw_asr_keyterms（預設見 KT_DEFAULT）
   - opts.pri：辨識請求在 ElevenLabs 共用排隊器（後端 ywEl）的優先順序；沒給時通話中＝0、其他＝1
   - 收音被系統打斷（來電、FaceTime、Siri、分割畫面）：收音軌 mute 時暫停斷句、丟掉正在錄的那一段（yw-asr-status error interrupted，soft）；
     unmute 接著聽；10 秒沒恢復而且畫面在前景，就照「收音軌結束」的流程重開麥克風
   - 耳機：拿到麥克風權限後看裝置名稱（AirPods、Buds、耳機…），裝置有變就重新判斷；戴耳機時 TA 說話也不提高門檻（沒有回音，直接開口就能打斷）。
     YWSTT.headset 讀目前判斷；YWSTT.setHeadset(true|false|null) 手動切（null＝自動）；有變化時發 yw-headset 事件
   - 同一條麥克風串流給通話畫面的聲波用（YWSTT.stream、YWSTT.level()），不會開第二個麥克風
   - YWSTT.voice：雲端辨識正在聽的這一段聲音 { on 有沒有在說、ms 已經出聲多久、quiet 安靜了多久 }（通話用它分辨「真的在接著說」和短促雜音）
   - 繁體：雲端回簡體時轉成台灣常用的繁體字
   狀態用 yw-asr-status 事件通知（listening／speaking／ended／error；error 帶 soft:true 的是「已經自己處理、不用告訴使用者」）。 */
(function () {
  'use strict';
  if (window.YWSTT) return;
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  var IOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var STANDALONE = false;
  try { STANDALONE = !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) { STANDALONE = false; }
  var HAS_SR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  var HAS_REC = typeof window.MediaRecorder === 'function' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  var HAS_PCM = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));   // 通話的雲端辨識直接讀 PCM，不需要 MediaRecorder
  var avail = null, availAt = 0;

  // 名字提示（ElevenLabs keyterms）的預設值。D6c 回答前是「開，而且設定頁一行講費用與送出的內容」；那一行說明在 VO3 才加，
  // 所以在 VO3 合併前先維持關（''）。VO3 的說明上線時把 KT_DEFAULT 改成 'on'：沒設定過的裝置會在下次載入時打開一次
  // （只有真的套用過預設才寫 yw_asr_kt_def，所以現在維持關的裝置之後仍然會套用到）。
  // 她在「我的 → 通知與聲音 → 聲音與通話」關掉＝值是空字串，之後不會再被預設打開。
  var KT_DEFAULT = '';
  try { if (KT_DEFAULT && LS && !LS.getItem('yw_asr_kt_def')) { if (LS.getItem('yw_asr_keyterms') == null) LS.setItem('yw_asr_keyterms', KT_DEFAULT); LS.setItem('yw_asr_kt_def', '1'); } } catch (e) { /* 略過 */ }
  function mode() { var m = ''; try { m = LS.getItem('yw_asr_mode') || ''; } catch (e) { m = ''; } return m === 'browser' || m === 'cloud' ? m : 'auto'; }
  function inCall() { try { var C = window.YWCall, st = C && C.state; return !!(st && st.id); } catch (e) { return false; } }
  function lang() { var v = ''; try { v = LS.getItem('yw_asr_lang') || ''; } catch (e) { v = ''; } return v || 'zh-TW'; }
  // A signed-in profile owns every recognizer, recording and pending upload.
  // Hiding the tab does not end an active call. A profile handoff does.
  var session = 0, leases = new Set(), checking = null, initialCheck = 0;
  function lease(cancel) {
    leases.add(cancel);
    return function () { leases.delete(cancel); };
  }
  function cancelled() { return new DOMException('已取消語音辨識','AbortError'); }
  // Race an adapter that may ignore abort. Always unsubscribe, even on a
  // normal result, so a finished utterance never retains the recording.
  function waitFor(promise, signal, ms, timeout) {
    return new Promise(function (resolve,reject) {
      var timer = 0, closed = false;
      function finish(fn,value) {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        signal.removeEventListener('abort',abort);
        fn(value);
      }
      function abort() { finish(reject,cancelled()); }
      Promise.resolve(promise).then(function (value) { finish(resolve,value); },function (err) { finish(reject,err); });
      if (signal.aborted) { abort(); return; }
      signal.addEventListener('abort',abort,{once:true});
      if (ms) timer=setTimeout(function () { finish(reject,timeout()); },ms);
    });
  }
  function leave() {
    session++;
    clearTimeout(initialCheck);
    if (checking) checking.ctrl.abort();
    checking = null; avail = null; availAt = 0;
    HC.forEach(function (_,key) {dropHints(key);});
    // Close existing resources before a new account can request its own.
    var old=Array.from(leases);
    leases.clear();
    old.forEach(function (stop) { try { stop(); } catch (_) {} });
    opening=null;
    users=0; capSubs=[];
    closeMic();
    headAuto=false; playing=false; live=null; lastErr=null;
  }
  ['yw:owner-leaving','yw:writer-paused','yowen:logout','yw:guest-changed'].forEach(function (name) {
    document.addEventListener(name,leave);
  });
  window.addEventListener('pagehide',leave);
  window.addEventListener('storage',function (e) {
    if (!e.key || e.key==='yowen_session') {
      try {
        if (e.key && JSON.parse(e.oldValue||'null')?.id===JSON.parse(e.newValue||'null')?.id) return;
      } catch (_) {}
      leave();
    }
  });
  // Limit the complete read. A local fetch adapter may deliver the headers
  // and then ignore cancellation while its body is still pending.
  async function readJSON(url,ctrl,ms) {
    try {
      var response=fetch(url,{signal:ctrl.signal,cache:'no-store'}).then(function (r) {
        if (ctrl.signal.aborted)throw cancelled();
        if (!r.ok)throw Error('語音服務暫時無法確認');
        return r.json();
      });
      return await waitFor(response,ctrl.signal,ms,cancelled);
    } catch (err) {
      ctrl.abort();
      throw err;
    }
  }
  function check(force) {
    if (checking) return checking.promise;
    if (!force && avail && Date.now()-availAt<60000) return Promise.resolve(avail);
    var task={ctrl:new AbortController()}, empty={elevenlabs:false,openai:false};
    checking=task;
    task.promise=Promise.resolve().then(function () {
      if (task.ctrl.signal.aborted) throw cancelled();
      return readJSON('/api/stt',task.ctrl,8000);
    }).then(function (j) {
      if (task!==checking || !j) return empty;
      avail={elevenlabs:!!j.elevenlabs,openai:!!j.openai};
      availAt=Date.now();
      return avail;
    }).catch(function () {
      return task===checking && avail || empty;
    }).finally(function () {
      if (checking===task) checking=null;
    });
    return task.promise;
  }
  var configured = function () { return !!(avail && (avail.elevenlabs || avail.openai)); };
  function use() {
    if (!HAS_REC && !HAS_PCM) return false;
    var m = mode();
    if (m === 'browser') return false;
    if (m === 'cloud') return configured();
    return configured() && (IOS || !HAS_SR || STANDALONE);
  }
  // The local router is usually ready before the home screen. Probe once,
  // with one bounded retry for a cold/failed boot. An explicit settings
  // refresh still bypasses the 60-second result cache.
  function warm() {
    clearTimeout(initialCheck);
    if (document.hidden) return;
    var stamp=session;
    check(false).then(function () {
      if (stamp!==session || avail || document.hidden) return;
      clearTimeout(initialCheck);
      initialCheck=setTimeout(function () { if (!document.hidden) check(false); },6500);
    });
  }
  initialCheck=setTimeout(warm,2500);
  document.addEventListener('wos:home-ready',warm,{once:true});
  document.addEventListener('yowen:authenticated',warm);
  document.addEventListener('visibilitychange',function () { if (!document.hidden) warm(); });
  window.addEventListener('pageshow',function (e) { if (e.persisted)warm(); });

  // ---------- 簡體 → 台灣繁體（常用字；有歧義的用詞組判斷） ----------
  var SC = '們這個說麼沒時會來對為還過後嗎讓給愛見覺現點學開關問聽話錯東車電腦飯買賣錢長發頭難歡樣兒幾從動夢氣節歲機場認識誰請謝實際經應該題無論進遠運邊遲適選達連結紅綠藍黃顏線紙級約終組細織絕統繼續維網羅緣紀練績緒語讀寫講記許設計訂議證評詞試訴詩課談調諒誠詳誤詢貝負財貴費資賞賽質購貼貸帳帳鐘鐵銀鎖鑰鏡鋪鏈鍋門閉間閒鬧閱聞闊馬鳥魚龍龜雞鴨鵝貓獅頁頂項須顧預領頻顆額順煩願飲餓館飽餃飛風剛張彈強歸當錄書樂習鄉親業叢絲兩嚴喪臨舉義烏喬億僅倉價眾優傘偉傳傷倫體俠侶偵債傾償興養獸岡冊軍農馮決況凍淨涼減湊鳳憑凱擊劃劉則創刪別劇劍剝勸辦務勁勞勢區醫華協單盧衛卻廠廳歷壓厭廁廚厲縣參雙變敘疊號嘆嚇呂啟員嗚詠響啞嘩喲喚囉噴囑團園圍圖國聖壞塊堅壇墳墜處備夠夾奪奮獎婦媽娛嬰孫寧寶寵審宮寬賓寢尋導壽將爾塵嘗層屆屬豈島幣帥師簾帶幫廣莊慶廟廢異棄彎彌徹徑憶憂懷態憐總戀惡懇懸驚懼慘慣憤懶戲戰戶撲執擴掃揚擾撫拋搶護報擔擁攔擇掛擠揮擋損換撿據攝擺搖攤撐敵數斷舊顯曬曉暈暫術殺雜權條楊極構槍櫃標欄樹檔橋檢樓橫歐畢毀匯漢湯溝淚潑澤潔淺測濟濃塗濤潤漲漸溫灣濕滿滾濾滅燈靈災爐煉爛燭煙熱燒爺牽狀猶獨獵豬獻環瑪畫暢療瘋癢蓋鹽監盤著睜碼礎確礙禮禍離種積稱穩窮競筆簡簽類緊罰罷職聯聰肅腸膚腫脹膽勝膠脈髒腳臉艦藝蘆蘇蘋範薦蕩藥蓮獲營蘿慮虛蟲蝦螞蟻補襯襪裝規視覽觀討訓訊訝訪詐診譯誕諸誼謀謊謎謠謙謹貞貢責賢敗貨販貪貧貫賤貿賀賦賭賠賺讚贈趙趕趨躍踐蹤軌轉輪軟轟輕載較輛輩輝輸輯遼遷違遜遞邏遺鄧郵鄰鄭醬釀釋針釘釣鋼鉤鈴鉛銷鋒錦鍵鎮閃闖悶階陽陰陣陸陳險隨隱霧靜韋韓頑頓飢飾餅驅駁駛駐駕驗罵驕騎騙騷鮮鳴麥齊齒齡絡唄聲諾曖嬌臥惱雖與專丟亂爭虧產亞側倆葉嘍圓牆壺誇妝屜懟掙棗燙窩純繞繩緩膩蠻褲譜賴鑽閨顛饞醜餘雲準於盡';
  var SS = '们这个说么没时会来对为还过后吗让给爱见觉现点学开关问听话错东车电脑饭买卖钱长发头难欢样儿几从动梦气节岁机场认识谁请谢实际经应该题无论进远运边迟适选达连结红绿蓝黄颜线纸级约终组细织绝统继续维网罗缘纪练绩绪语读写讲记许设计订议证评词试诉诗课谈调谅诚详误询贝负财贵费资赏赛质购贴贷账帐钟铁银锁钥镜铺链锅门闭间闲闹阅闻阔马鸟鱼龙龟鸡鸭鹅猫狮页顶项须顾预领频颗额顺烦愿饮饿馆饱饺飞风刚张弹强归当录书乐习乡亲业丛丝两严丧临举义乌乔亿仅仓价众优伞伟传伤伦体侠侣侦债倾偿兴养兽冈册军农冯决况冻净凉减凑凤凭凯击划刘则创删别剧剑剥劝办务劲劳势区医华协单卢卫却厂厅历压厌厕厨厉县参双变叙叠号叹吓吕启员呜咏响哑哗哟唤啰喷嘱团园围图国圣坏块坚坛坟坠处备够夹夺奋奖妇妈娱婴孙宁宝宠审宫宽宾寝寻导寿将尔尘尝层届属岂岛币帅师帘带帮广庄庆庙废异弃弯弥彻径忆忧怀态怜总恋恶恳悬惊惧惨惯愤懒戏战户扑执扩扫扬扰抚抛抢护报担拥拦择挂挤挥挡损换捡据摄摆摇摊撑敌数断旧显晒晓晕暂术杀杂权条杨极构枪柜标栏树档桥检楼横欧毕毁汇汉汤沟泪泼泽洁浅测济浓涂涛润涨渐温湾湿满滚滤灭灯灵灾炉炼烂烛烟热烧爷牵状犹独猎猪献环玛画畅疗疯痒盖盐监盘着睁码础确碍礼祸离种积称稳穷竞笔简签类紧罚罢职联聪肃肠肤肿胀胆胜胶脉脏脚脸舰艺芦苏苹范荐荡药莲获营萝虑虚虫虾蚂蚁补衬袜装规视览观讨训讯讶访诈诊译诞诸谊谋谎谜谣谦谨贞贡责贤败货贩贪贫贯贱贸贺赋赌赔赚赞赠赵赶趋跃践踪轨转轮软轰轻载较辆辈辉输辑辽迁违逊递逻遗邓邮邻郑酱酿释针钉钓钢钩铃铅销锋锦键镇闪闯闷阶阳阴阵陆陈险随隐雾静韦韩顽顿饥饰饼驱驳驶驻驾验骂骄骑骗骚鲜鸣麦齐齿龄络呗声诺暧娇卧恼虽与专丢乱争亏产亚侧俩叶喽圆墙壶夸妆屉怼挣枣烫窝纯绕绳缓腻蛮裤谱赖钻闺颠馋丑余云准于尽';
  var MAP = null;
  function map() {
    if (MAP) return MAP;
    MAP = {};
    var a = Array.from(SS), b = Array.from(SC);
    for (var i = 0; i < a.length && i < b.length; i++) MAP[a[i]] = b[i];
    delete MAP['后'];   // 后／後 看前後文
    return MAP;
  }
  var WORDS = [
    ['没关系', '沒關係'], ['关系', '關係'], ['联系', '聯繫'], ['头发', '頭髮'], ['理发', '理髮'], ['发型', '髮型'], ['白发', '白髮'], ['剪发', '剪髮'], ['卷发', '捲髮'], ['染发', '染髮'],
    ['干什么', '幹什麼'], ['干嘛', '幹嘛'], ['干活', '幹活'], ['能干', '能幹'], ['干净', '乾淨'], ['干杯', '乾杯'], ['饼干', '餅乾'], ['干燥', '乾燥'], ['吹干', '吹乾'], ['晒干', '曬乾'], ['干脆', '乾脆'], ['擦干', '擦乾'],
    ['面条', '麵條'], ['方便面', '方便麵'], ['泡面', '泡麵'], ['拉面', '拉麵'], ['面包', '麵包'], ['面粉', '麵粉'], ['炒面', '炒麵'], ['汤面', '湯麵'], ['凉面', '涼麵'], ['意大利面', '義大利麵'],
    ['周末', '週末'], ['周一', '週一'], ['周二', '週二'], ['周三', '週三'], ['周四', '週四'], ['周五', '週五'], ['周六', '週六'], ['周日', '週日'], ['这周', '這週'], ['上周', '上週'], ['下周', '下週'], ['每周', '每週'], ['一周', '一週'], ['周年', '週年'],
    ['复杂', '複雜'], ['复习', '複習'], ['重复', '重複'], ['复制', '複製'], ['回复', '回覆'], ['答复', '答覆'], ['复印', '影印'],
    ['日历', '日曆'], ['农历', '農曆'], ['阳历', '陽曆'], ['阴历', '陰曆'],
    ['放松', '放鬆'], ['轻松', '輕鬆'], ['松了', '鬆了'], ['松开', '鬆開'], ['松口气', '鬆口氣'],
    ['游戏', '遊戲'], ['旅游', '旅遊'], ['游乐', '遊樂'], ['游客', '遊客'], ['导游', '導遊'], ['游玩', '遊玩'],
    ['冲澡', '沖澡'], ['冲泡', '沖泡'], ['冲咖啡', '沖咖啡'], ['冲水', '沖水'], ['冲洗', '沖洗'], ['冲凉', '沖涼'], ['冲', '衝'],
    ['奋斗', '奮鬥'], ['战斗', '戰鬥'], ['斗嘴', '鬥嘴'], ['斗气', '鬥氣'], ['打斗', '打鬥'],
    ['制作', '製作'], ['制造', '製造'], ['自制', '自製'],
    ['尽管', '儘管'], ['尽量', '儘量'], ['尽快', '儘快'],
    ['舍不得', '捨不得'], ['舍得', '捨得'], ['不舍', '不捨'],
    ['好困', '好睏'], ['很困', '很睏'], ['困了', '睏了'], ['犯困', '犯睏'], ['困死', '睏死'],
    ['老板', '老闆'], ['手表', '手錶'], ['心脏', '心臟'], ['内脏', '內臟'], ['台风', '颱風'], ['皇后', '皇后'], ['王后', '王后'],
    ['后悔', '後悔'], ['以后', '以後'], ['然后', '然後'], ['最后', '最後'], ['之后', '之後'], ['后来', '後來'], ['后面', '後面'], ['后天', '後天'], ['后背', '後背'],
    ['只有', '只有'], ['只是', '只是'], ['只要', '只要'], ['只好', '只好'], ['只能', '只能'],
    ['公里', '公里'], ['里程', '里程'], ['里面', '裡面'], ['里头', '裡頭'], ['里边', '裡邊'], ['内', '內']
  ];
  var ONLY_RE = /([一二两三四五六七八九十几这那每半])只(?=[^有是要好能会想剩在不])/g;
  var LI_RE = /([这那哪心家夜手嘴梦屋眼城怀子间窝水店车包海山村院园校司房床被晚锅杯碗盒箱袋口耳田河湖林街镇市县国课书话脑肚胃身体群圈])里/g;
  function toTW(t) {
    t = String(t || '');
    var M = map(), hit = false;
    for (var k = 0; k < t.length; k++) if (M[t[k]] || t[k] === '里' || t[k] === '只' || t[k] === '干' || t[k] === '面' || t[k] === '系' || t[k] === '周' || t[k] === '复' || t[k] === '历' || t[k] === '内') { hit = true; break; }
    if (!hit) return t;
    t = t.replace(ONLY_RE, '$1隻').replace(LI_RE, '$1裡');
    WORDS.forEach(function (w) { if (t.indexOf(w[0]) >= 0) t = t.split(w[0]).join(w[1]); });
    var out = '';
    for (var ch of t) out += M[ch] || ch;
    return out.replace(/历/g, '歷').replace(/复/g, '復').replace(/(^|[^皇王太影天])后/g, '$1後');
  }
  function fixText(t) {
    var lg = lang();
    t = String(t || '').replace(/\s+/g, ' ').trim();
    if (/^(zh-TW|zh-HK|yue|zh$)/i.test(lg) || /Hant/.test(lg)) t = toTW(t);
    if (/^(zh|cmn|yue)/i.test(lg)) t = t.replace(/([㐀-鿿])\s+(?=[㐀-鿿])/g, '$1');
    return t;
  }

  // ---------- 麥克風與音量 ----------
  var stream = null, actx = null, srcNode = null, an = null, buf = null, users = 0;
  var lastErr = null;   // 最近一次開麥克風失敗的原始錯誤（{ code, raw, at }）：提示裡附上，方便回報
  function status(st, err, raw, soft) {
    if (err) lastErr = { code: err, raw: raw || '', at: Date.now() };
    try { document.dispatchEvent(new CustomEvent('yw-asr-status', { detail: err ? (soft ? { state: st, error: err, raw: raw || '', soft: true } : { state: st, error: err, raw: raw || '' }) : { state: st } })); } catch (e) { /* 略過 */ }
  }
  function rawOf(e) { try { return e ? String(e.name || 'Error') + (e.message ? '：' + String(e.message).slice(0, 120) : '') : ''; } catch (er) { return ''; } }
  function errCode(e) {
    var n = e && e.name;
    if (!window.isSecureContext) return 'insecure';
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'not-allowed';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'no-device';
    if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'audio-capture';
    if (n === 'InvalidStateError') return 'audio-session';   // iPhone／iPad：頁面的音訊模式是「純播放」時系統不給開麥克風
    return 'unknown';
  }
  // 麥克風權限狀態：granted／denied／prompt／unknown（Safari 舊版沒有 permissions API）
  function permission() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('unknown');
      return navigator.permissions.query({ name: 'microphone' }).then(function (r) { return r.state || 'unknown'; }, function () { return 'unknown'; });
    } catch (e) { return Promise.resolve('unknown'); }
  }
  // 依錯誤碼與平台給出中文說明（通話、聊天、設定頁共用）
  var ANDROID = /Android/i.test(navigator.userAgent);
  function hint(code) {
    var dev = /iPad/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : 'iPhone';
    var how = IOS ? '到 ' + dev + ' 的「設定」，找到你正在用的瀏覽器（Safari、Chrome 等），把「麥克風」打開，再回來按一次麥克風。'
      : ANDROID ? '點網址列左邊的鎖頭 → 權限 → 麥克風 → 允許，然後重新整理。'
      : '點網址列左邊的鎖頭（或設定圖示）→ 麥克風 → 允許，然後重新整理。';
    switch (code) {
      case 'not-allowed': case 'service-not-allowed':
        return { title: '麥克風被擋住了', body: '這個網站還沒有使用麥克風的權限。' + how };
      case 'insecure':
        return { title: '這個網址不能開麥克風', body: '瀏覽器只允許 https 網址使用麥克風。請用 https 開啟餘溫（例如 GitHub Pages 的網址）。' };
      case 'no-device':
        return { title: '找不到麥克風', body: '這台裝置沒有偵測到麥克風。請接上耳機或麥克風再試一次。' };
      case 'audio-capture':
        return { title: '麥克風被占用', body: '麥克風可能正被其他 App 或分頁使用（例如視訊會議）。關掉它們再試一次。' };
      case 'audio-session':
        return { title: '麥克風暫時開不了', body: '系統的音訊模式還沒切換過來。請再按一次麥克風；還是不行的話，到「我的 → 通知與聲音 → App 配樂」先把配樂關掉再試。' };
      case 'no-start':
        // iPhone／iPad：WebKit 的內建辨識只有 Safari 本身能用（第三方瀏覽器、加到主畫面、App 版都不行），雲端辨識是唯一到處都能用的路
        return { title: '瀏覽器的語音辨識沒有回應', body: (IOS ? dev + ' 上只有 Safari 本身能用內建辨識（也要在系統的「鍵盤」設定打開「啟用聽寫」）。在其他 App 或主畫面開的餘溫，請到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連上 ElevenLabs 或 OpenAI改用雲端辨識，或先打字。' : '這個瀏覽器可能沒有提供語音辨識（例如 Firefox、Brave）。可以先打字，或到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連上 ElevenLabs 或 OpenAI改用雲端辨識。') };
      case 'network': case 'network-repeat':
        return { title: '聽寫連不上', body: '瀏覽器內建的聽寫需要網路（Chrome 會送到 Google）。請檢查網路，或到「我的 → 通知與聲音 → 聲音與通話 → 麥克風與聽寫」改用雲端聽寫。' };
      case 'language-not-supported':
        return { title: '不支援這個聽寫語言', body: '請到「我的 → 通知與聲音 → 聲音與通話 → 麥克風與聽寫」換一個語言。' };
      case 'pack-language':
        return {title:'這個語音包聽不懂所選語言',body:'請選擇自動偵測，或使用華語、粵語、英語、日語或韓語。這次先用打字。'};
      case 'pack-missing':
      case 'pack-hash':
        return {title:'裝置多語包尚未就緒',body:'請到「聲音與通話」的語音引擎中重新下載。沒有改用雲端聽寫，可以先用打字。'};
      case 'pack-timeout':
      case 'pack-support':
        return {title:'本機語音辨識暫時無法使用',body:'裝置忙碌或瀏覽器不支援。沒有改用雲端聽寫，可以先用打字。'};
      case 'local-unavailable':
        return { title: '這個語言暫時無法在本機辨識', body: '請確認瀏覽器支援本機辨識，並已安裝所選的聆聽語言。可以先打字，麥克風不會切到雲端辨識。' };
      case 'unsupported':
        return { title: '這個瀏覽器不能用說的', body: '這個瀏覽器沒有內建聽寫，先幫你切到打字。想用說的，到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連上 ElevenLabs 或 OpenAI，就會改用雲端聽寫。' };
      case 'cloud-key':
        return { title: '雲端聽寫的金鑰不能用', body: '聽寫服務說這把金鑰無效或沒有權限。到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」重新連接一次；這通電話可以先用打字。' };
      case 'cloud-quota':
        return { title: '雲端聽寫的額度用完了', body: '聽寫服務回報額度不足或用量太密集。可以到服務商的後台看一下用量；這通電話先用打字。' };
      case 'cloud-network':
        return { title:'即時聽寫已停止', body:'請確認網路、金鑰與 Scribe v3 Live 使用權限。可以打字繼續通話。' };
      case 'cloud-slow':
        return { title:'聽寫跟不上通話', body:'已停止收音並取消排隊的片段。可以先用打字，網路恢復後再開啟麥克風。' };
      case 'cloud-fail':
        return { title: '雲端聽寫一直連不上', body: '試了幾次都沒有成功，先幫你切到打字。確認網路沒問題後，再按一次麥克風就可以繼續用說的。' };
      default:
        return { title: '聽寫發生問題', body: '請再試一次。如果一直失敗，可以到「我的 → 通知與聲音 → 聲音與通話 → 麥克風與聽寫」測試麥克風。' + (lastErr && lastErr.raw && Date.now() - lastErr.at < 15000 ? '（' + lastErr.raw + '）' : '') };
    }
  }
  // iPhone／iPad：頁面的音訊模式（navigator.audioSession.type）如果是 playback（App 配樂為了在靜音模式出聲會這樣設），
  // 系統會直接拒絕開麥克風（InvalidStateError）。開麥克風前先讓出來；收音時系統會自己切成 play-and-record。
  function sessionForMic() {
    try { var O = window.WarmthOST; if (O && O.micPrep) O.micPrep(); } catch (e) { /* 略過 */ }
    try { var a = navigator.audioSession; if (a && a.type && a.type !== 'auto' && a.type !== 'play-and-record') a.type = 'auto'; } catch (e) { /* 略過 */ }
  }
  function askMic(sense) {
    sessionForMic();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: sense?.prefs?.noise!==false, autoGainControl: true, channelCount: 1, ...(sense?.device?{deviceId:{exact:sense.device}}:{}) }, video: false });
  }
  // ---------- 耳機：戴耳機時沒有回音，TA 說話時不必提高門檻 ----------
  var HEAD_RE = /AirPods|Buds|Beats|耳機|headphone|headset|bluetooth|藍牙/i, NOT_HEAD = /speaker|喇叭|揚聲器/i;
  var headAuto = false, headMan = null;
  try { var hv0 = LS && LS.getItem('yw_headset'); headMan = hv0 === 'on' ? true : hv0 === 'off' ? false : null; } catch (e) { headMan = null; }
  function headset() { return headMan != null ? headMan : headAuto; }
  function headFire() { try { document.dispatchEvent(new CustomEvent('yw-headset', { detail: { on: headset(), auto: headAuto, manual: headMan } })); } catch (e) { /* 略過 */ } }
  function isHead(label) { label = String(label || ''); return HEAD_RE.test(label) && !NOT_HEAD.test(label); }
  // 先看正在用的麥克風（iPhone 接上 AirPods 時收音也走 AirPods），再看預設的輸出裝置。裝置名稱要拿到麥克風權限後才讀得到；
  // iOS 列不列得出 AirPods 的名字要實機確認，所以另外有 setHeadset() 給通話選單手動切。
  function headCheck() {
    var stamp=session,was = headset();
    var tr = null; try { tr = stream && stream.getAudioTracks()[0]; } catch (e) { tr = null; }
    if (tr && isHead(tr.label)) { headAuto = true; if (headset() !== was) headFire(); return Promise.resolve(headset()); }
    var md = navigator.mediaDevices;
    if (!md || !md.enumerateDevices) { headAuto = false; if (headset() !== was) headFire(); return Promise.resolve(headset()); }
    return md.enumerateDevices().then(function (L) {
      if (stamp!==session)return headset();
      L = L || [];
      var outs = L.filter(function (d) { return d.kind === 'audiooutput'; }), ins = L.filter(function (d) { return d.kind === 'audioinput'; });
      var out = outs.filter(function (d) { return d.deviceId === 'default'; })[0] || (outs.length === 1 ? outs[0] : null);
      var inp = ins.filter(function (d) { return d.deviceId === 'default'; })[0] || (ins.length === 1 ? ins[0] : null);
      headAuto = !!((out && isHead(out.label)) || (inp && isHead(inp.label)) || (!out && outs.some(function (d) { return isHead(d.label); })));
      if (headset() !== was) headFire();
      return headset();
    }, function () { return headset(); });
  }
  try { if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', function () { headCheck(); }); } catch (e) { /* 略過 */ }
  function setHeadset(v) {
    var was = headset();
    headMan = v === true ? true : v === false ? false : null;
    try { if (headMan == null) LS.removeItem('yw_headset'); else LS.setItem('yw_headset', headMan ? 'on' : 'off'); } catch (e) { /* 略過 */ }
    if (headset() !== was) headFire();
    return headset();
  }

  // 同時有兩個地方要開麥克風（例如第一次開、權限視窗還沒按，又按了一次）：共用同一個請求，不會開出兩條、留下一條關不掉的
  var opening = null;
  function openMic(sense) {
    var stamp=session;
    users++;
    if (stream && stream.active) return Promise.resolve(stream);
    if (!opening) {
      var request=opening=openNew(stamp,sense);
      function clear() { if (opening===request)opening=null; }
      request.then(clear,clear);
    }
    return opening.catch(function (e) {
      if (session===stamp)users=Math.max(0,users-1);
      throw e;
    });
  }
  function openNew(stamp,sense) {
    return askMic(sense).catch(function (e) {
      if (!e || e.name!=='InvalidStateError' || stamp!==session)throw e;
      return new Promise(function (res) { setTimeout(res,320); }).then(function () {
        if (stamp!==session)throw cancelled();
        return askMic(sense);
      });
    }).then(function (s) {
      if (!users || stamp!==session) {
        s.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
        throw cancelled();
      }
      // The previous track may have ended while a separate recorder
      // still holds its lease. Never wire a new stream to that old node.
      if (srcNode) {
        capStop();
        try { srcNode.disconnect(); } catch (e) { /* 略過 */ }
        srcNode = an = buf = null;
      }
      stream = s;
      setTimeout(function () { if (stamp===session && stream===s)headCheck(); },0);
      try { Object.defineProperty(s, '__ywstt', { value: true }); } catch (e) { /* 略過 */ }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          if (!actx || actx.state === 'closed') actx = new AC();
          if (actx.state !== 'running') actx.resume().catch(function () {});
          srcNode = actx.createMediaStreamSource(s); an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
          buf = new Float32Array(an.fftSize); srcNode.connect(an);   // 不接到喇叭，避免回音
          capStart();
        }
      } catch (e) { an = null; }
      return s;
    });
  }
  function closeMic(stamp) {
    if (stamp!=null && stamp!==session)return;
    users = Math.max(0, users - 1);
    if (users) return;
    capStop();
    try { if (srcNode) srcNode.disconnect(); } catch (e) { /* 略過 */ }
    srcNode = null; an = null; buf = null;
    if (capUrl) { URL.revokeObjectURL(capUrl); capUrl = null; }
    var old = actx; actx = null;
    try { if (old && old.close) Promise.resolve(old.close()).catch(function () {}); } catch (e) { /* 略過 */ }
    if (stream) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* 略過 */ } }); stream = null; }
  }
  function rms() {
    if (!an || !buf) return 0;
    try { an.getFloatTimeDomainData(buf); } catch (e) { return 0; }
    var s = 0; for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }
  function mimeType() {
    var L = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < L.length; i++) { try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(L[i])) return L[i]; } catch (e) { /* 略過 */ } }
    return '';
  }
  function recorder() {
    var mt = mimeType(), r;
    try { r = mt ? new MediaRecorder(stream, { mimeType: mt, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream); } catch (e) { r = new MediaRecorder(stream); }
    var chunks=[],finishTimer=0,settled=false,asked=false;
    r.ondataavailable=function (e) { if (!settled && e.data?.size)chunks.push(e.data); };
    var done=new Promise(function (resolve,reject) {
      function complete(err) {
        if (settled)return;
        settled=true;clearTimeout(finishTimer);
        r.ondataavailable=r.onstop=r.onerror=null;
        if (err)reject(err);
        else resolve(new Blob(chunks,{type:(r.mimeType || mt || 'audio/webm').split(';')[0]}));
        chunks=[];
      }
      r.onstop=function () { complete(); };
      r.onerror=function (e) { complete(e?.error || Error('裝置無法完成錄音')); };
    });
    // Some fallback recordings are intentionally discarded without awaiting.
    done.catch(function () {});
    r.start(400);
    return {r:r,done:done,t0:performance.now(),stop:function () {
      if (!asked && !settled) {
        asked=true;
        finishTimer=setTimeout(function () { if (r.onerror)r.onerror(); },2500);
        try { if(r.state!=='inactive')r.stop(); }catch (error) { if (r.onerror)r.onerror({error:error}); }
      }
      return done;
    }};
  }
  async function transcribe(blob, opts) {
    if (opts?.signal?.aborted)throw cancelled();
    if (!blob || blob.size < 1500) return Promise.resolve('');
    var ext = /wav/.test(blob.type) ? 'wav' : /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    var fd = new FormData();
    fd.append('file', new File([blob], 'voice.' + ext, { type: blob.type || 'audio/webm' }));
    // A call can request the original multilingual transcript. Never force
    // other dictation or voice messages to opt in to this route.
    var sense=opts?.sense;
    fd.append('lang', sense?.listening(false)||lang());
    if (sense) {
      fd.append('callLanguage','1');
      if (sense.prefs.nonverbal) fd.append('soundEvents','1');
    }
    var pv = ''; try { pv = LS.getItem('yw_asr_provider') || ''; } catch (e) { pv = ''; }
    if (pv) fd.append('provider', pv);
    // 名字提示：去掉重複與太長的，最多 24 個（後端再依 ElevenLabs 的上限截，前面的優先）
    var hl = opts && opts.hints ? (typeof opts.hints === 'function' ? opts.hints() : opts.hints) : null, seen = {};
    var hints = Array.isArray(hl) ? hl.map(function (x) { return String(x == null ? '' : x).replace(/[|\s]+/g, ' ').trim(); }).filter(function (x) { if (!x || x.length > 24 || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 24).join('|') : '';
    if (hints) fd.append('hints', hints);
    var kt = ''; try { kt = LS.getItem('yw_asr_keyterms') || ''; } catch (e) { kt = ''; }
    if (kt === 'on') fd.append('keyterms', '1');
    // ElevenLabs 共用排隊器的優先順序（通話 0、聊天 1、背景 2）與錄音秒數（記帳用）
    var pri = opts && (opts.pri === 0 || opts.pri === 1 || opts.pri === 2) ? opts.pri : inCall() ? 0 : 1;
    fd.append('pri', String(pri));
    var secs = opts && opts.secs > 0 ? opts.secs : /wav/.test(blob.type) ? Math.max(0, (blob.size - 44) / 32000) : 0;
    if (secs) fd.append('secs', secs.toFixed(1));
    var ctrl=new AbortController(), signal=opts && opts.signal, stamp=session;
    function abort() { ctrl.abort(); }
    var release=lease(abort);
    if (signal)signal.addEventListener('abort',abort,{once:true});
    try {
      if (signal?.aborted || stamp!==session)throw cancelled();
      var request=fetch('/api/stt',{method:'POST',body:fd,signal:ctrl.signal}).then(function (r) {
        return r.text().then(function (t) {
          if (ctrl.signal.aborted || stamp!==session)throw cancelled();
          var j=null;
          try { j=JSON.parse(t); } catch (_) {}
          if (!r.ok || typeof j?.text!=='string') {
            var er=new Error((j && j.error) || '聽寫失敗（'+r.status+'）');
            er.status=r.status;
            // Only an explicit input rejection is safe to retry as a full
            // clip. An interrupted connection may have reached the service.
            er.rejected=r.status===422 || /^(?:ElevenLabs|OpenAI) (?:400|422)\b/.test(er.message);
            throw er;
          }
          if (sense) {
            if (opts.meta) {
              if (typeof j.language==='string') opts.meta.language=j.language;
              if (Number.isFinite(j.languageConfidence)) opts.meta.languageConfidence=j.languageConfidence;
              if (j.nonverbal) opts.meta.nonverbal=true;
            }
            return j.text.trim();
          }
          return fixText(j.text);
        });
      });
      // Continuous calls and legacy voice messages have no outer deadline.
      // Bound each attempt, including the body, without replaying audio.
      // Leave extra upload time for long recordings and imported files.
      var longClip=secs>30 || (!secs && blob.size>128*1024);
      return await waitFor(request,ctrl.signal,longClip?120000:30000,function () {
        return new DOMException('語音辨識逾時','TimeoutError');
      });
    } catch (err) {
      if (err?.name==='TimeoutError')ctrl.abort();
      throw err;
    } finally {
      release();
      if (signal)signal.removeEventListener('abort',abort);
    }
  }
  // 辨識結果要不要丟掉：只有標點、聲音事件標記、太短的雜字、沒有人說話時常見的「幻聽字幕」
  var GHOST = /(字幕|訂閱|订阅|點贊|点赞|按讚|謝謝觀看|谢谢观看|謝謝收看|谢谢收看|感謝收看|請不吝|请不吝|明鏡與點點|Amara\.org|thanks? (you )?for watching|subtitles? by)/i;
  var ONE_OK = /^[嗯好對不是喔哦欸誒啊嘿哈有沒要行可嗨喂噢唉停噓等]$/;   // 一個字也算數的話（「停」「噓」：叫 TA 別唱、別說）
  // A single emitting CTC frame can be nearly tied between two
  // characters. Use that evidence only to give the caller more time.
  // No choice can unpause, speak, invoke a tool or change the transcript.
  function pauseHint(result) {
    const sense=window.WarmthVoiceSense;
    if(!sense||result.nonverbal||!result.localModel||!/^zh\b/.test(result.language)||
       !(result.languageConfidence>=.75)||!Array.isArray(result.choices))return;
    const clean=t=>t.trim().replace(/[。.!！]+$/u,"");
    const raw=clean(result.text);
    // Exclude quotations, questions, other speakers and embedded requests.
    if(!/^\p{sc=Han}{4,14}$/u.test(raw))return;
    const request=/^(?:你|[請请]你?)?(?:先[別别不]|不要|等我|[別别]急|我[還还都])/u.test(raw);
    const thinking=/^(?:[你嗯啊欸])?.?我想(?:一下下?|一想|想)[啊喔哦]?$/u.test(raw);
    if(!request&&!thinking||sense.decide(raw).kind!=="complete")return;
    let hint;
    for(const option of result.choices) {
      const alt=clean(option);
      if(alt.length!==raw.length||alt.at(-1)!==raw.at(-1)||
         alt[0]!==raw[0]||!/^\p{sc=Han}+$/u.test(alt))continue;
      let different=0;
      for(let i=0;i<raw.length;i++)different+=raw[i]!==alt[i];
      if(different!==1)continue;
      const kind=sense.decide(alt).kind;
      if(kind==="resume"||kind==="cancel")return;
      if((kind==="stop"&&request&&alt[1]===raw[1]&&alt[2]===raw[2])||
         (kind==="thinking"&&thinking)) {
        if(hint&&hint!==kind)return;
        hint=kind;
      }
    }
    return hint;
  }
  // A paused turn can contain a clear address but a damaged hand-off
  // verb. Recheck only that short local recording. The new, unbiased,
  // language-specific decode must independently hear the full command.
  function slowerCheck(samples,speed=.9) {
    // At most 3.2 s. Move phonemes relative to the recognizer's frame
    // boundaries. Never alter input level, mic rate or playback.
    const slower=new Int16Array(Math.floor((samples.length-1)/speed));
    for(let i=0;i<slower.length;i++){
      const t=i*speed,j=Math.floor(t);
      slower[i]=Math.round(samples[j]+(samples[j+1]-samples[j])*(t-j));
    }
    return slower;
  }
  function handoffText(r) {
    if(!r?.localModel||r.nonverbal||r.holdHint||typeof r.text!=="string"||r.language!=="zh"||
       !(r.languageConfidence>=.9))return "";
    return r.text.trim().replace(/[。.!！]$/u,"").replace(/[现话换说講讲]/gu,
      c=>({"现":"現","话":"話","换":"換","说":"說","講":"說","讲":"說"})[c]);
  }
  // On short local clips only, a noisy two-syllable lead-in can turn a
  // clear request to be heard into a question. Recheck that one case. The
  // second pass must agree on the *entire* request after the two syllables.
  // Alternatives can only keep the floor. Never patch text or give consent.
  function checkRequest(r) {
    const raw=handoffText(r);
    const suffix=raw.match(/^\p{sc=Han}{2}([讓让等聽听]我(?:把[話话])?說完[,，、]?(?:好|可以)[嗎吗][?？]?)$/u)?.[1];
    const other=/^[他她它別别不沒没誰谁我]|^\p{sc=Han}[不別别]/u;
    if(!suffix||other.test(raw)||window.WarmthVoiceSense?.decide(raw).kind!=="question")return;
    const spoken=s=>s.replace(/[,，、?？]/gu,"");
    const tail=spoken(suffix);
    return second=>{
      const plain=spoken(handoffText(second));
      if(plain.slice(2)!==tail||other.test(plain)||!/^\p{sc=Han}{2}/u.test(plain))return;
      const heads=[plain.slice(0,2)];
      for(const option of second.choices||[]) {
        const v=spoken(handoffText({...second,text:option}));
        if(v.slice(2)===tail && (v[0]===plain[0] || v[1]===plain[1]))heads.push(v.slice(0,2));
      }
      // Each syllable must have independent acoustic support. No guesses
      // from a general phonetic dictionary or a personal pronunciation.
      for(const h of ["你先","請先","请先","請你","请你","拜託","拜托","麻煩","麻烦"]) {
        if(heads.some(x=>x[0]===h[0])&&heads.some(x=>x[1]===h[1]))return "stop";
      }
    };
  }
  async function recheckRequest(r,recognize,current) {
    const review=checkRequest(r);
    if(!review||!current())return r;
    try {
      const heard=await recognize(review);
      if(current()&&heard?.holdHint==="stop")return {...r,holdHint:"stop"};
    }catch{} // Preserve the first pass if the optional check fails.
    return r;
  }
  async function recheckHandoff(r,recognize,current) {
    const first=handoffText(r);
    const hit=first.match(/^((?:現在|好了?|那)[,，、 ]?)[話唤喚](你說[了吧啦]?)$/u);
    // Code switching can map a spoken 好 to a Latin token. Never release
    // from that spelling alone. Recheck the same audio, require an explicit
    // handoff in Mandarin, and preserve the original pause if uncertain.
    const mixed=first.match(/^h(?:ao|ow)[,，、 ]?(現在換你(?:說[了吧啦]?)?)$/iu);
    const verb=first.match(/^好[,，、 ]?現在([話歡欢唤喚])(你(?:說[了吧啦]?)?)$/u);
    if(!(hit||mixed||verb)||!current())return r;
    try{
      // Keep the original timing close for the mixed-language opening or
      // an uncertain huan. A damaged "話你說" benefits from more spacing.
      const near=mixed||verb&&/[歡欢]/u.test(verb[1]);
      const heard=await recognize(undefined,near ? .98 : .9);
      if(!current())return r;
      const verified=handoffText(heard);
      if(hit&&verified===hit[1]+"換"+hit[2])return heard;
      const expected=mixed?"好"+mixed[1]:verb?"好現在換"+verb[2]:"";
      if(expected&&verified.replace(/^好[,，、 ]?/u,"好")===expected)return heard;
    }catch{} // A failed check cannot release a pause.
    return r;
  }
  function cleanFinal(t, voicedMs, sense) {
    t = String(t || '').replace(/[（(\[【][^）)\]】]{0,14}[）)\]】]/g, '').replace(/\s+/g, ' ').trim();
    var core = t.replace(/[\s，。、,.!?！？…~～—\-：:；;「」『』"'“”]/g, '');
    if (!core) return '';
    if (GHOST.test(t) && (voicedMs == null || voicedMs < 2600 || core.length < 14)) return '';
    if (Array.from(core).length === 1 && !ONE_OK.test(core) && !(sense && /^[네응啊嘿唔係噓咩嗨對嗯是哦不えあ]$/u.test(core))) return '';
    if (voicedMs != null && voicedMs < 320 && Array.from(core).length > 10) return '';
    return t;
  }

  // ---------- PCM 擷取：在音訊執行緒把麥克風的取樣送出來，轉成 16kHz ----------
  var capNode = null, capZero = null, capSubs = [], capFrames = 0, capUrl = '';
  // Match the 20 ms voice detector. Do not transfer microphone samples
  // to the main thread for a recording that only needs MediaRecorder.
  var CAP_SRC = `class YWCap extends AudioWorkletProcessor {
    constructor() {
      super();
      this.length = Math.max(1, Math.round(sampleRate / 50));
      this.b = new Float32Array(this.length);
      this.n = 0;
      this.port.onmessage = () => { this.b = null; };
    }
    process(input) {
      if (!this.b) return false;
      const x = input[0] && input[0][0];
      if (x) for (let k = 0; k < x.length; k++) {
        this.b[this.n++] = x[k];
        if (this.n === this.length) {
          this.port.postMessage(this.b, [this.b.buffer]);
          this.b = new Float32Array(this.length);
          this.n = 0;
        }
      }
      return true;
    }
  }
  registerProcessor('yw-cap', YWCap);`;
  function capFeed(f32) {
    capFrames++;
    // A callback may synchronously unsubscribe. Iterate the subscribers
    // present when this packet arrived, never a newly opened session.
    var listeners = capSubs;
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](f32, actx ? actx.sampleRate : 48000); } catch (e) { /* 略過 */ }
    }
  }
  function removeFeed(fn) {
    capSubs = capSubs.filter(function (f) { return fn !== f; });
    if (!capSubs.length) capStop();
  }
  function capStart() {
    if (capNode || !actx || !srcNode || !capSubs.length) return;
    var my = srcNode;
    function wanted() { return !capNode && srcNode === my && capSubs.length > 0; }
    function connect(node) {
      capNode = node;
      try {
        capZero = actx.createGain();
        capZero.gain.value = 0;
        my.connect(node);
        node.connect(capZero);
        capZero.connect(actx.destination);
      } catch (e) { capStop(); throw e; }
    }
    function viaScript() {
      if (!wanted()) return;
      try {
        var size = 256;
        while (size < actx.sampleRate / 50 && size < 16384) size *= 2;
        var n = actx.createScriptProcessor(size, 1, 1);
        n.onaudioprocess = function (e) {
          // Subscribers synchronously convert the input to owned PCM.
          if (capNode === n && srcNode === my) capFeed(e.inputBuffer.getChannelData(0));
        };
        connect(n);
      } catch (e) { /* The existing watchdog can switch to MediaRecorder. */ }
    }
    try {
      if (actx.audioWorklet && window.AudioWorkletNode) {
        if (!capUrl) capUrl = URL.createObjectURL(new Blob([CAP_SRC], { type: 'application/javascript' }));
        var ready = actx.__ywCap || (actx.__ywCap = actx.audioWorklet.addModule(capUrl));
        ready.then(function () {
          if (!wanted()) return;
          var n = new AudioWorkletNode(actx, 'yw-cap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
          n.port.onmessage = function (e) {
            if (capNode === n && srcNode === my) capFeed(e.data);
          };
          connect(n);
        }).catch(viaScript);
        return;
      }
    } catch (e) { /* 改用 ScriptProcessor */ }
    viaScript();
  }
  function capStop() {
    var old = capNode, zero = capZero;
    capNode = null; capZero = null;
    if (old) {
      try {
        if (old.port) {
          old.port.onmessage = null;
          old.port.postMessage('stop');
          old.port.close();
        } else old.onaudioprocess = null;
      } catch (e) { /* 略過 */ }
      try { if (srcNode) srcNode.disconnect(old); } catch (e) { /* 略過 */ }
      try { old.disconnect(); } catch (e) { /* 略過 */ }
    }
    try { if (zero) zero.disconnect(); } catch (e) { /* 略過 */ }
  }
  // 任意取樣率 → 16kHz 16-bit（先低通再線性內插）
  // One owned buffer per detector frame. Keep the fractional filter
  // position and a partly filled frame across arbitrary input boundaries.
  function resampler(inRate, receive) {
    var ratio = inRate / 16000, pos = 0, prev = 0, z1 = 0, z2 = 0;
    var w0 = 2 * Math.PI * Math.min(7000, inRate * 0.45) / inRate, cs = Math.cos(w0), al = Math.sin(w0) / (2 * 0.7071), a0 = 1 + al;
    var b0 = (1 - cs) / 2 / a0, b1 = (1 - cs) / a0, b2 = b0, a1 = -2 * cs / a0, a2 = (1 - al) / a0;
    var out = new Int16Array(FR), used = 0;
    return function (x) {
      for (var i = 0; i < x.length; i++) {
        var v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y;
        while (pos <= 1) {
          var o = prev + (y - prev) * pos;
          out[used++] = o <= -1 ? -32768 : o >= 1 ? 32767 : Math.round(o * 32767);
          pos += ratio;
          if (used === FR) {
            var complete = out;
            used = 0; out = new Int16Array(FR);
            if (!receive(complete)) return;
          }
        }
        pos -= 1; prev = y;
      }
    };
  }
  function wavBlob(frames, total) {
    var buf = new ArrayBuffer(44 + total * 2), dv = new DataView(buf), o = 44;
    var W = function (at, str) { for (var i = 0; i < str.length; i++) dv.setUint8(at + i, str.charCodeAt(i)); };
    W(0, 'RIFF'); dv.setUint32(4, 36 + total * 2, true); W(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); W(36, 'data'); dv.setUint32(40, total * 2, true);
    for (var f = 0; f < frames.length; f++) { var a = frames[f]; for (var k = 0; k < a.length && o < buf.byteLength; k++, o += 2) dv.setInt16(o, a[k], true); }
    return new Blob([buf], { type: 'audio/wav' });
  }

  // TA 正在出聲（通話畫面告訴我們）：這段時間門檻提高，喇叭傳回來的聲音不會被當成使用者開口。
  // 戴耳機時沒有回音，門檻不提高（Earshot：「戴耳機時直接開口也行」）
  var playing = false, echo = 0;
  function playback(on) { playing = !!on; if (!on) echo = 0; }

  // ---------- 雲端辨識：一直聽，一句話講完就送去辨識 ----------
  var live = null;                     // 正在聽的那一個（給 YWSTT.voice 讀）
  var FR = 320, FR_MS = 20;            // 16kHz 下每 20ms 一格
  var PRE = 20;                        // 預錄 0.4 秒
  var END_MS = 620, SPLIT_MS = 12000, SPLIT_GAP = 220, CAP_MS = 20000, TAIL = 12;
  var KEEP_MAX = 4500;                 // 整段錄音最多留 90 秒（按住說話用）
  var MUTE_MS = 10000;                 // 收音被系統暫停這麼久還沒恢復（而且畫面在前景）：重開麥克風
  // Keep one request ahead of the oldest transcription. Delivery stays in
  // microphone order even when a short correction finishes before a story.
  // The app's provider scheduler still enforces the account concurrency cap.
  function callJobs(signal, fail, serial=false) {
    const jobs = [];
    let running = 0, held = 0, closed = false;
    function clear() { closed = true; jobs.length = 0; held = 0; }
    signal.addEventListener('abort', clear, { once: true });
    function cancel(code, error) {
      clear();
      fail(code, error);
    }
    function pump() {
      while (!closed && jobs[0]?.ready) {
        const job = jobs.shift();
        held -= job.samples;
        if (job.failed) job.bad(job.error);
        else job.ok(job.text);
      }
      for (const job of jobs) {
        if (closed || running >= (serial?1:2)) break;
        if (job.started) continue;
        job.started = true;
        running++;
        const finish = (failed, value) => {
          running--;
          if (closed) return;
          if (failed && value?.fatal) return cancel(value.fatal, value);
          if (failed) job.error = value;
          else job.text = value;
          job.failed = failed;
          job.ready = true;
          pump();
        };
        Promise.resolve().then(() => {
          if (closed) return;
          const task = job.run;
          job.run = null;
          return task();
        }).then(t => finish(false, t), e => finish(true, e));
      }
    }
    return function schedule(run, samples, ok, bad) {
      if (closed || signal.aborted) return;
      // Count results stuck behind an older clip too. Never replay dropped
      // audio or let a long network stall turn into an unbounded upload queue.
      if (jobs.length >= 5 || held + samples > 45 * 16000) return cancel(serial?'pack-timeout':'cloud-slow');
      held += samples;
      jobs.push({ run, samples, ok, bad });
      pump();
    };
  }
  /* opts：status（狀態回呼，沒給就發 yw-asr-status）、hints（陣列或函式）、pri（排隊優先順序）、
     keep（陣列：把從頭到尾的 16kHz 錄音一格一格放進去，給「整段重新辨識」用；收音被打斷時丟掉的那一段也從這裡移掉）、
     soft（true＝按住說話用：單段失敗仍繼續收音，放開後由 dictate 核對能否重試）。
     回傳停止函式；它身上另外有 idle()（全部辨識完的 Promise）、audio()（整段錄音的 WAV）、abort()（停止而且不送最後一段） */
  function listen(onFinal, onInterim, continuous, opts) {
    opts = opts || {};
    var say = opts.status || status;
    var stamp=session, release=lease(abort);
    var controller = new AbortController(), signal = controller.signal;
    var keep = Array.isArray(opts.keep) ? opts.keep : null;
    var stopped = false, opened = false, legacyStop = null, wd = 0, ended = false, waiters = [];
    var rs = null, rsRate = 0;
    var ring = [];                     // 還沒開口時只留最近 PRE＋一點的格子；開口後整句都留
    var hist = [];                     // 最近 16 格：{ loud, voiced }
    var nf = 0.004, minA = 1, minB = 1, minN = 0;
    var speaking = false, uStart = 0, uLen = 0, lastVoice = 0, voiced = 0, endAt = 0, internalGap=0;
    // Only continuous calls request the shorter gate. Push-to-talk,
    // background dictation and their retry windows retain the old profile.
    var call = continuous && typeof opts.callEnd === 'function';
    var quietGate = call && opts.sense && window.WarmthVoiceSense?.QuietGate ? new window.WarmthVoiceSense.QuietGate() : null;
    var chain = Promise.resolve(), pending = 0, fails = 0, fatal = false;
    var pack=opts.pack===true, device=null, utterance=0, previewAfter=0, shortChunks=false;
    var probe=null, probeAfter=0;
    const pauseReview=n=>call&&opts.sense?.prefs?.semantic&&n<=3200*16 ? pauseHint : undefined;
    var schedule = call && opts.sense ? callJobs(signal, function (code, error) {
      fail(code, error ? rawOf(error) : '');
    },pack) : null;
    var accepted = false, clipped = false;
    var muted = false, muteT = 0, uKeep = 0;   // uKeep：正在說的這一段在 keep 裡從哪一格開始

    function settle() { if (ended) return; ended = true; quietGate?.close(); if(pack){device?.close();if(!signal.aborted)controller.abort();} release(); if (live===me)live=null; var w = waiters; waiters = []; w.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); }
    function done() { if (!ended && stopped && !pending) { say('ended'); settle(); } }
    function fail(code, raw) { if (fatal) return; fatal = true; say('error', code, raw); if (schedule) abort(); else stop(true); }
    function hintsNow() { try { return typeof opts.hints === 'function' ? opts.hints() : opts.hints; } catch (e) { return null; } }
    // A transferred buffer belongs to just this microphone and worker.
    function pcm(frames, total) {
      const result=new Int16Array(total);
      for(let i=0;i<frames.length;i++)result.set(frames[i],i*FR);
      return result;
    }
    function devicePreview(quiet) {
      if(!device||shortChunks||!onInterim||pending||device.busy||quiet>60||voiced*FR_MS<previewAfter)return;
      const id=utterance,start=performance.now();
      previewAfter=Infinity;
      device.decode(pcm(ring,ring.length*FR),opts.sense.listening(false),opts.terms?.()).then(result=>{
        if(stopped||signal.aborted||!speaking||utterance!==id||muted||stamp!==session)return;
        const ms=performance.now()-start;
        // Let a slow device reserve its next decode for the complete phrase.
        if(ms<520&&voiced*FR_MS<5000)previewAfter=voiced*FR_MS+1400;
        if(result.nonverbal||result.languageConfidence<.72||ms>1600)return;
        const t=cleanFinal(result.text,voiced*FR_MS,opts.sense);
        if(t)try {onInterim(t);} catch {}
      },()=>{}); // The worker's failure handler owns the error.
    }
    // On-device only. Start the final recognition during a tentative
    // lull, without merging the turn, sending text or permitting a reply.
    // Resumed speech invalidates it. A brief utterance has at most one
    // extra job and never submits two copies to a remote provider.
    function atLull(quiet,len,gap,low) {
      if(!device||shortChunks||pending||device.busy||probe||quiet<100||
         quiet>=gap||len>4200||voiced*FR_MS<probeAfter)return;
      // Only a quiet, locally confirmed tail can start work sooner. Don't
      // change the endpoint itself. A new syllable invalidates the work
      // below before a transcript can be delivered, even in Flash.
      const score=quietGate?.score;
      const clear=low&&score!=null&&score<.08&&gap<=320&&voiced*FR_MS>=600;
      if(quiet<(clear?(gap<=220?100:120):160))return;
      probeAfter=voiced*FR_MS+1600;
      const language=opts.sense.listening(false);
      const terms=opts.terms?.();
      const result=device.decode(pcm(ring,ring.length*FR),language,terms,pauseReview(ring.length*FR));
      result.catch(()=>{}); // Can be discarded, e.g. by a resumed voice.
      probe={id:utterance,lastVoice,language,terms,result};
    }
    function send(frames, total, voicedMs, endWall, info={},prepared=null) {
      const turn=utterance;
      pending++;
      var blob = pack ? null : wavBlob(frames, total);
      var run = function () {
        if (signal.aborted) return;
        if (pack) {
          if(!device)throw Object.assign(Error('pack-support'),{fatal:'pack-support'});
          const language=opts.sense.listening(false);
          const terms=opts.terms?.();
          const reusable=!!prepared&&prepared.language===language&&String(prepared.terms)===String(terms);
          let work=reusable?prepared.result:device.decode(pcm(frames,total),language,terms,pauseReview(total));
          if(call&&opts.sense?.prefs?.semantic&&(!language||language==="auto")&&
             !info.continues&&total<=3200*16&&!shortChunks&&!device.slow){
            const paused=opts.sense.paused;
            const current=()=>!signal.aborted&&stamp===session&&opened&&!muted&&!stopped&&turn===utterance&&
              opts.sense.paused===paused&&opts.sense.prefs.semantic&&!device.busy&&opts.sense.listening(false)===language;
            // A little more spacing for the two ambiguous syllables of a
            // request to wait. This can only retain the caller's turn.
            const again=(review,speed=.8)=>device.decode(slowerCheck(pcm(frames,total),speed),"zh",null,review);
            const check=paused?recheckHandoff:recheckRequest;
            work=work.then(r=>check(r,again,current));
          }
          return work.then(function (result) {
            if(reusable)info.earlyDecode=true;
            if(result.holdHint)info.holdHint=result.holdHint;
            info.language=result.language;
            info.languageConfidence=result.languageConfidence;
            if(Number.isFinite(result.wordPeak))info.wordPeak=result.wordPeak;
            info.localModel=true;
            if(result.nonverbal)info.nonverbal=true;
            return result.text;
          },function (error) {
            throw Object.assign(Error('local'),{fatal:error?.message==='pack-language'?'pack-language':'pack-support'});
          });
        }
        return transcribe(blob, { signal: signal, hints: hintsNow(), pri: opts.pri, secs: total / 16000, sense:opts.sense, meta:info }).catch(function (e) {
          var msg = (e?.status || '') + ' ' + String(e && e.message || '');
          var code = /\b40[13]\b/.test(msg) ? 'cloud-key' : /\b(402|429)\b|quota|額度|余额|餘額/i.test(msg) ? 'cloud-quota' : '';
          if (code === 'cloud-key') { e.fatal = code; throw e; }
          // 限流由服務端統一處理。連線斷開時上游可能已收到錄音，不能自動重送。
          if (code) e.fatal = code;
          throw e;
        });
      };
      // Overlap the short observation window at an ASR cut with the
      // request itself. A cut at 12 or 20 seconds says nothing about
      // sentence completeness. Reserve the floor only if speech resumes.
      if (info.continues) {
        const part=utterance, decode=run;
        const observeUntil=endWall+Math.max(340,Math.min(740,(Number(opts.callEnd())||END_MS)+120));
        run=async function () {
          const text=await decode();
          const left=observeUntil-Date.now();
          if(left>0&&part===utterance&&!signal.aborted)await new Promise(resolve=>{
            const finish=()=>{clearTimeout(timer);signal.removeEventListener('abort',finish);resolve();};
            const timer=setTimeout(finish,left);
            signal.addEventListener('abort',finish,{once:true});
          });
          info.continues=part!==utterance||speaking;
          return text;
        };
      }
      var accept = function (t) {
        pending--; if (signal.aborted) { done(); return; } fails = 0;
        // A successful request can have no usable words, including silence
        // and filtered text. It may still have consumed the caller's quota.
        accepted=true;
        t = cleanFinal(t, voicedMs,opts.sense);
        if (t) { try { onFinal(t, { voicedMs: voicedMs, endAt: endWall, sttAt: Date.now(),...info, pendingChunks:pending }); } catch (e) { /* 略過 */ } }
        else if (onInterim && (!schedule || !pending)) try { onInterim(''); } catch (e) { /* 略過 */ }
        done();
      };
      var reject = function (e) {
        pending--; if (signal.aborted) { done(); return; }
        try { console.warn('[stt]', e && e.message); } catch (er) { /* 略過 */ }
        if (onInterim && (!schedule || !pending)) try { onInterim(''); } catch (er) { /* 略過 */ }
        if (e && e.fatal === 'cloud-key') fail('cloud-key', rawOf(e));
        else if (opts.soft) say('error',e?.fatal || 'network',rawOf(e),true,e?.rejected===true);
        else if (++fails >= 3) fail(e && e.fatal ? e.fatal : 'cloud-fail', rawOf(e));
        else say('error', 'network', rawOf(e), true);   // 暫時性的：不打擾使用者
        done();
      };
      if (schedule) schedule(run, total, accept, reject);
      else chain = chain.then(run).then(accept, reject);
    }
    function finish(why) {
      var n = Math.min(ring.length, lastVoice - uStart + 1 + TAIL), frames = ring.slice(0, Math.max(0, n)), vms = voiced * FR_MS;
      var endWall = Date.now() - Math.max(0, uLen - 1 - lastVoice) * FR_MS;
      const prepared=probe?.id===utterance&&probe.lastVoice===lastVoice?probe:null;
      const turnHint=quietGate?.finishTurn?.(why==='pause');
      probe=null;
      speaking = false; endAt = Date.now();
      ring = ring.slice(Math.max(lastVoice + 1, ring.length - PRE)); hist = []; minA = minB = nf; minN = 0;   // 只留句尾之後的安靜當下一句的預錄，兩段錄音不重疊
      say('listening');
      if (vms < 160) { if (onInterim) try { onInterim(''); } catch (e) { /* 略過 */ } return; }   // 太短：咳嗽、喀噠聲，不送
      var info={};
      if (call&&opts.sense) {
        // Exclude pre-roll. Derive inter-clause spacing from the captured
        // frames, never from variable model or network turnaround times.
        info.startAt=endWall-Math.max(vms,(lastVoice+1-PRE)*FR_MS);
        // A hard clip boundary is never proof of a complete sentence.
        info.continues=why==='cap'||why==='split';
        if (quietGate?.yue) info.acousticYue=true;
        if(turnHint)info.turnHint=turnHint;
        if (opts.sense.prefs.prosody) info.prosody=opts.sense.tail?.(frames,lastVoice,internalGap)??window.WarmthVoiceSense?.tail(frames,lastVoice,internalGap);
      }
      send(frames, frames.length * FR, vms, endWall,info,prepared);
      if (!continuous) stop(true);
    }
    function frame(x) {
      var s = 0, zc = 0, p = x[0], pb = playing && !headset();
      for (var i = 0; i < FR; i++) { var v = x[i]; s += v * v; if ((v >= 0) !== (p >= 0)) zc++; p = v; }
      var r = Math.sqrt(s / FR) / 32768, z = zc / FR;
      if (!speaking) {
        // 噪音底：取最近 1～2 秒的最小音量（人聲有起伏，持續的底噪才會把它墊高）
        if (r < minA) minA = r;
        if (++minN >= 50) { minB = minA; minA = 1; minN = 0; }
        var est = Math.max(0.0006, Math.min(minA, minB, 0.04));
        nf += (est - nf) * (est < nf ? 0.2 : 0.04);
        if (pb) echo += (r - echo) * 0.012;   // TA 出聲時麥克風收到的平均音量（約 1.5 秒）：回音的底；調慢是為了不把使用者剛開口的聲音也算進去
      }
      var on = Math.max(0.011, nf * 3), off = Math.max(0.007, nf * 2);
      if (pb) on = Math.max(on * 1.7, echo * 2.2, 0.024);
      var useGate = opts.sense?.prefs?.nonverbal !== false;
      var softVoice = quietGate?.push(x, 16000, r, speaking, pb, useGate, null, opts.sense?.prefs, opts.sense);
      // During a short worker gap, keep collecting pre-roll instead of
      // promoting loud background audio into a fresh turn. A continuing
      // vowel or a real outage still has the energy fallback.
      var probable = quietGate?.score == null ? speaking || !useGate || !quietGate?.pending : quietGate.score >= (speaking ? .12 : .52);
      ring.push(x);
      if (!speaking) {
        if(quietGate?.cue&&r>Math.max(.004,echo*1.6))opts.onOverlap?.(quietGate.cue);
        var loud = r > on || softVoice;
        hist.push(loud ? (z < 0.3 ? 2 : 1) : 0); if (hist.length > 16) hist.shift();
        var win = pb ? 16 : 12, need = pb ? 11 : 7, needV = pb ? 6 : 3, c = 0, cv = 0, first = -1;
        for (var k = Math.max(0, hist.length - win); k < hist.length; k++) { if (hist[k]) { c++; if (first < 0) first = k; if (hist[k] === 2) cv++; } }
        // A tentative pause is reversible. Require five consecutive
        // 20 ms, voiced, above-echo-floor frames for the fast path.
        var fast = call && hist.length>=5 && hist.slice(-5).every(function (a) { return a===2; });
        if (probable && (fast || (c >= need && cv >= needV))) {
          var back = (hist.length - first) + PRE;                  // 從第一個有聲的格子再往前留預錄
          if (ring.length > back) ring = ring.slice(ring.length - back);
          // An earlier decode can finish mid-sentence. Adapt only at onset
          // so a moving deadline never splits the current phrase.
          shortChunks=!!device?.slow;
          utterance++; previewAfter=device?.previewAt??2600;probeAfter=440;probe=null;
          speaking = true; internalGap=0; uStart = 0; uLen = ring.length; lastVoice = uLen - 1; voiced = c;
          if (keep) uKeep = Math.max(0, keep.length - ring.length);
          say('speaking');
          if (onInterim) try { onInterim('…'); } catch (e) { /* 略過 */ }
        } else if (ring.length > PRE + 18) ring = ring.slice(ring.length - (PRE + 16));
        return;
      }
      uLen = ring.length;
      if (probable && (r > off || softVoice)) { internalGap=Math.max(internalGap,(uLen-2-lastVoice)*FR_MS); lastVoice = uLen - 1; voiced++; }
      var quiet = (uLen - 1 - lastVoice) * FR_MS, len = uLen * FR_MS;
      quietGate?.observeTurn?.(quiet,voiced*FR_MS);
      if(pack){
        if(!quiet)probe=null;
        devicePreview(quiet);
      }
      var gap = END_MS;
      if (call && quiet >= (pack ? 100 : 160)) {
        var target=Number(opts.callEnd());
        if (Number.isFinite(target)) gap=Math.max(180,Math.min(END_MS,target));
      }
      if (pack) atLull(quiet,len,gap,r<=off&&!softVoice);
      const segment=pack&&!pending&&!device?.busy ? (shortChunks?2800:5100) : SPLIT_MS;
      if (quiet >= gap) finish('pause');
      else if (len >= segment && quiet >= (pack?200:SPLIT_GAP)) finish('split');
      else if (len >= (shortChunks?4600:CAP_MS)) finish('cap');
    }
    function acceptFrame(fr) {
      if (keep) {
        if (keep.length < KEEP_MAX) keep.push(fr);
        else clipped=true;
      }
      frame(fr);
      return !stopped && opened && !muted && stamp === session;
    }
    function feed(f32, rate) {
      if (stopped || !opened || muted || stamp !== session) return;
      if (!rs || rsRate !== rate) { rs = resampler(rate, acceptFrame); rsRate = rate; }
      rs(f32);
    }
    function stop(internal) {
      if (stopped) return;
      stopped = true;
      if (live === me) live = null;
      clearTimeout(wd); clearTimeout(muteT);
      removeFeed(feed); rs = null; probe=null; quietGate?.close();
      if (legacyStop) { if (signal.aborted)legacyStop.abort();else legacyStop();return; }
      if (!internal && speaking && voiced * FR_MS >= 160) { var n = Math.min(ring.length, lastVoice + 1 + TAIL); send(ring.slice(0, n), n * FR, voiced * FR_MS, Date.now()); }
      speaking = false; ring = [];
      detach();
      if (opened) { opened = false; closeMic(stamp); }
      done();
    }
    // ---------- 收音軌：結束就重開；被系統暫停（mute）時先等，10 秒沒恢復就重開 ----------
    var reopens = [], track = null, vis = null, reopenTimer = 0;   // 最近重開的時間：60 秒內超過 3 次才放棄（一通長電話裡偶爾被打斷不會累積成錯誤）
    function detach() {
      if (vis) document.removeEventListener('visibilitychange', vis);
      vis = null; clearTimeout(reopenTimer);
      try { if (track && track.removeEventListener) { track.removeEventListener('ended', onTrackEnd); track.removeEventListener('mute', onMute); track.removeEventListener('unmute', onUnmute); } } catch (e) { /* 略過 */ }
      track = null;
    }
    function reopen(why) {
      if (stopped || !opened) return;
      clearTimeout(wd);
      opened = false; speaking = false; ring = []; hist = []; muted = false; clearTimeout(muteT);
      removeFeed(feed); rs = null; probe=null; quietGate?.suspend();
      detach();
      closeMic(stamp);
      var now = Date.now(); reopens = reopens.filter(function (t) { return now - t < 60000; }); reopens.push(now);
      if (reopens.length > 3) { stopped = true;controller.abort(); say('error', 'audio-capture', 'track ' + why); settle(); return; }
      reopenTimer = setTimeout(start, 350);
    }
    function onTrackEnd() { reopen('ended'); }
    function onMute() {
      if (stopped || !opened || muted) return;
      muted = true;
      quietGate?.suspend();
      var was = speaking;
      speaking = false; ring = []; hist = []; rs = null; minA = minB = nf; minN = 0;   // 正在錄的那一段丟掉（來電、Siri 之前講到一半的話不送）
      if (was) {
        if (keep && keep.length > uKeep) keep.length = uKeep;   // 整段錄音裡也丟掉，放開時重新辨識不會又送出去
        say('listening'); if (onInterim) try { onInterim(''); } catch (e) { /* 略過 */ }
      }
      say('error', 'interrupted', was ? 'track muted (dropped)' : 'track muted', true);
      clearTimeout(muteT);
      muteT = setTimeout(muteLong, MUTE_MS);
    }
    function muteLong() {
      if (stopped || !muted) return;
      if (document.hidden) {   // 在背景：等回到前景再看
        if (vis) document.removeEventListener('visibilitychange', vis);
        vis = function () { if (document.hidden) return; document.removeEventListener('visibilitychange', vis); if (!stopped && muted) reopen('muted'); };
        document.addEventListener('visibilitychange', vis);
        return;
      }
      reopen('muted');
    }
    function onUnmute() { if (!muted) return; muted = false; clearTimeout(muteT); }
    function start() {
     if (stopped) return;
     openMic(opts.sense).then(function (s) {
      if (stopped) { closeMic(stamp); return; }
      opened = true;
      capSubs = capSubs.concat(feed);
      capStart();
      try {
        track = s && s.getAudioTracks && s.getAudioTracks()[0];
        if (track && track.addEventListener) { track.addEventListener('ended', onTrackEnd); track.addEventListener('mute', onMute); track.addEventListener('unmute', onUnmute); }
      } catch (e) { /* 略過 */ }
      var f0 = capFrames, t0 = Date.now();
      // 極少數情況拿不到 PCM（音訊環境沒有啟動）：再叫一次，還是沒有就改用舊的錄音方式，不讓通話停擺。
      // 收音節點還在載入（裝置很忙時 AudioWorklet 要好幾秒）就多等，最多 9 秒；音訊環境在跑、只是還沒收到就等到 6 秒。舊方式沒有預錄、被打斷的處理與整段錄音
      var watch = function (first) {
        if (stopped || capFrames !== f0) return;
        if (first) try { if (actx && actx.state !== 'running') actx.resume().catch(function () {}); } catch (e) { /* 略過 */ }
        var waited = Date.now() - t0, limit = !capNode ? 9000 : actx && actx.state === 'running' ? 6000 : 3000;
        if (first || waited < limit) { wd = setTimeout(function () { watch(false); }, first ? 1600 : 800); return; }
        removeFeed(feed); rs = null; probe=null; quietGate?.close();
        detach(); opened = false; closeMic(stamp);
        if(pack)return fail('pack-support');
        legacyStop=listenLegacy(onFinal,onInterim,continuous,function (st,err,raw,soft,retry) {
          if (!signal.aborted || st==='ended')say(st,err,raw,soft,retry);
          if (st==='ended')settle();
        },opts);
      };
      wd = setTimeout(function () { watch(true); }, 1400);
     }, function (e) { if (!stopped) { stopped = true; say('error', errCode(e), rawOf(e)); settle(); } });
    }
    // A reply timer can expire in the 40–100 ms before a fresh onset
    // is confirmed. Expose just one hint, never the microphone history.
    function emerging() {
      if (!call || speaking || muted || stopped || hist.length < 2) return false;
      var n = hist.length, recent = 0, total = 0;
      if (hist[n - 1] !== 2 && hist[n - 2] !== 2) return false;
      // A sustained sound which the voice gate has already declined
      // is not a *new* onset. Never extend every turn for a loud fan.
      for (var i = 1; i <= Math.min(n, 10); i++) if (hist[n - i] === 2) {
        if (i <= 4) recent++;
        if (++total >= 7) return false;
      }
      return recent >= 2;
    }
    var me = live = { get emerging() {return emerging();}, get ready() {return !pack || !!device;}, get pending() { return schedule ? pending : 0; }, get on() { return speaking; }, get ms() { return speaking ? voiced * FR_MS : 0; }, get quiet() { return speaking ? Math.max(0, uLen - 1 - lastVoice) * FR_MS : 0; } };
    if (pack) {
      say('preparing');
      import('./os/call-pack.mjs').then(async function (model) {
        if(stopped||signal.aborted||stamp!==session)return;
        if(!call||!opts.sense||model.language(opts.sense.listening(false))==null)return fail('pack-language');
        const worker=await model.open(signal,fail);
        if(stopped||signal.aborted||stamp!==session){worker.close();return;}
        device=worker;say('listening');start();
      }).catch(function(e){
        if(!stopped&&!signal.aborted&&stamp===session)fail(/^pack-/.test(e?.message)?e.message:'pack-support');
      });
    } else {say('listening');start();}
    var api = function () { stop(false); };
    function abort() {
      if (signal.aborted)return;
      controller.abort();
      if (stopped && legacyStop)legacyStop.abort();
      stop(true);
      if (!ended)say('ended');
      settle();
    }
    api.abort=abort;
    api.idle = function () { return ended ? Promise.resolve() : new Promise(function (r) { waiters.push(r); }); };
    api.audio = function () { return stamp===session && keep && keep.length ? wavBlob(keep, keep.length * FR) : null; };
    // A retry must never replay an accepted phrase or a truncated backup.
    api.retryAudio = function () { return ended && !accepted && !clipped && !legacyStop ? api.audio() : null; };
    return api;
  }

  // 舊的錄音方式（MediaRecorder＋計時器抽樣音量）：只在拿不到 PCM 時當備援
  function listenLegacy(onFinal, onInterim, continuous, say, opts) {
    opts = opts || {};
    var stamp=session, opened = false, controller = new AbortController(), signal = controller.signal;
    var stopped = false, cur = null, speaking = false, voiceMs = 0, quietMs = 0, noise = 0.008, timer = 0, last = 0, pending = 0;
    function finish(rec, keep) {
      pending++;
      var info={};
      rec.stop().then(function (b) { if (signal.aborted) return; var h = null; try { h = typeof opts.hints === 'function' ? opts.hints() : opts.hints; } catch (e) { h = null; } return transcribe(b, { signal: signal, hints: h, pri: opts.pri, sense:opts.sense,meta:info }); }).then(function (t) {
        pending--; if (signal.aborted) { if (!pending) say('ended'); return; }
        t = cleanFinal(t,undefined,opts.sense);
        if (t) { try { onFinal(t,info); } catch (e) { /* 略過 */ } }
        else if (onInterim) try { onInterim(''); } catch (e) { /* 略過 */ }
        if (stopped && !pending) say('ended');
      }, function (e) {
        pending--; if (signal.aborted) { if (!pending) say('ended'); return; }
        say('error','network',rawOf(e),true,e?.rejected===true);
        try { console.warn('[stt]', e && e.message); } catch (er) { /* 略過 */ }
        if (stopped && !pending) say('ended');
      });
      if (keep && !stopped) cur = recorder();
    }
    function tick() {
      if (stopped) return;
      var now = performance.now(), dt = last ? Math.min(200, now - last) : 50; last = now;
      var v = rms(), loud = v > Math.max(0.014, noise * 3.2);
      if (!speaking && !loud) noise = Math.min(0.05, noise * 0.96 + v * 0.04);
      if (loud) { voiceMs += dt; quietMs = 0; } else { quietMs += dt; if (!speaking) voiceMs = Math.max(0, voiceMs - dt * 0.5); }
      if (!speaking && voiceMs > 160) { speaking = true; say('speaking'); if (onInterim) try { onInterim('…'); } catch (e) { /* 略過 */ } }
      var len = cur ? now - cur.t0 : 0;
      if (speaking && (quietMs > 700 || len > 28000)) {
        speaking = false; voiceMs = 0; quietMs = 0;
        say('listening');
        finish(cur, continuous);
        if (!continuous) { stop(true); return; }
      } else if (!speaking && !voiceMs && cur && len > 5000) {   // 完全沒有聲音時才丟掉重錄（有一點聲音就留著，免得切掉開頭）
        cur.stop(); cur = recorder();
      }
      timer = setTimeout(tick, 50);
    }
    function stop(internal) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      if (!internal && cur && speaking) finish(cur, false); else if (cur) cur.stop();
      cur = null;
      if (opened) { opened = false; closeMic(stamp); }
      if (!pending) say('ended');
    }
    openMic(opts.sense).then(function () {
      if (stopped) { closeMic(stamp); return; }
      opened = true;
      try { cur = recorder(); tick(); }
      catch (e) { stop(true); say('error', errCode(e), rawOf(e)); }
    }, function (e) { if (!stopped) { stopped=true;say('error', errCode(e), rawOf(e));say('ended'); } });
    var api = function () { stop(false); };
    api.abort = function () { controller.abort(); stop(true); };
    return api;
  }

  // ---------- 瀏覽器內建辨識：邊說邊出字、斷線自己重開、單次錯誤不打擾 ----------
  function listenBrowser(onFinal, onInterim, continuous, opts) {
    opts = opts || {};
    var say = opts.status || status;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var localOnly=opts.localOnly===true;
    if (!SR) { say('error', localOnly?'local-unavailable':'unsupported'); return function () {}; }
    var rec=null, stopped=false, closed=false, tries=0, wd=0, retry=0, endAt=0;
    var FATAL=['not-allowed','service-not-allowed','audio-capture','language-not-supported'];
    var release=lease(abort);
    function detach(r) {
      if (!r)return;
      r.onstart=r.onaudiostart=r.onspeechstart=r.onspeechend=r.onresult=r.onerror=r.onend=null;
    }
    function end(code,abortDevice) {
      if (closed)return;
      closed=stopped=true;
      release();clearTimeout(wd);clearTimeout(retry);
      var r=rec;rec=null;detach(r);
      if (abortDevice && r)try { r.abort(); }catch (_) {}
      if (code)say('error',code);
      else say('ended');
    }
    function abort() { end('',true); }
    function start() {
      if (stopped)return;
      try { rec=new SR(); }catch (_) { end(localOnly?'local-unavailable':'unsupported');return; }
      var r=rec;
      r.lang=opts.sense?.listening(true)||lang();r.interimResults=true;r.continuous=!!continuous;
      try { r.maxAlternatives=1; }catch (_) {}
      r.onstart=function () { if (r===rec && !stopped) { clearTimeout(wd);say('listening'); } };
      r.onaudiostart=function () { if (r===rec && !stopped)clearTimeout(wd); };
      r.onspeechstart=function () { if (r===rec && !stopped) { endAt=0;say('speaking'); } };
      r.onspeechend=function () {
        if (r!==rec || stopped || closed) return;
        endAt=Date.now();
        // A browser may wait for network ASR here. This is only an
        // acoustic edge, never a transcript or permission to reply.
        if (opts.onQuiet) try { opts.onQuiet(); } catch (_) {}
      };
      r.onresult=function (g) {
        if (r!==rec || closed)return;
        tries=0;
        for (var i=g.resultIndex;i<g.results.length && r===rec;i++) {
          var result=g.results[i], t=String(result[0]?.transcript||'');
          if (result.isFinal) {
            if (!stopped)say('listening');
            if (closed)return;
            t=cleanFinal(opts.sense?t:fixText(t),undefined,opts.sense);
            if (t)try { onFinal(t,{endAt:endAt||undefined,sttAt:Date.now(),confidence:result[0]?.confidence}); }catch (_) {}
            else if (onInterim)try { onInterim(''); }catch (_) {}
            endAt=0;
          } else if (!stopped && onInterim)try { onInterim(opts.sense?t:fixText(t)); }catch (_) {}
        }
      };
      r.onerror=function (g) {
        if (stopped || r!==rec)return;
        var code=g?.error||'unknown';
        if (code==='no-speech' || code==='aborted')return;
        if (FATAL.includes(code)) { end(localOnly && code==='language-not-supported'?'local-unavailable':code,true);return; }
        if (++tries>=3)end('network-repeat',true);
        else say('error',code,'',true);
      };
      r.onend=function () {
        if (r!==rec)return;
        clearTimeout(wd);detach(r);rec=null;
        if (stopped || !continuous) { end();return; }
        retry=setTimeout(start,tries?Math.min(2000,400*Math.pow(2,tries-1)):60);
      };
      function begin() {
        if (stopped || rec!==r)return;
        if (localOnly && r.processLocally!==true) {end('local-unavailable');return;}
        clearTimeout(wd);
        wd=setTimeout(function () { if (rec===r && !stopped)end('no-start',true); },4500);
        try { sessionForMic();r.start(); }catch (_) { end('no-start',true); }
      }
      if (!localOnly) { begin(); return; }
      // Never let a missing pack cause a network recognizer to start.
      // Checking the prototype before assigning avoids a silent expando.
      function unavailable() { if (!stopped && rec===r) end('local-unavailable'); }
      try {
        if (!('processLocally' in r) || typeof SR.available!=='function') { unavailable();return; }
        r.processLocally=true;
        if (r.processLocally!==true) { unavailable();return; }
        if ('quality' in r) r.quality='dictation';
        wd=setTimeout(unavailable,4500);
        Promise.resolve(SR.available({langs:[r.lang],processLocally:true,quality:'dictation'}))
          .then(function (s) { if (s==='available')begin();else unavailable(); }).catch(unavailable);
      } catch (_) { unavailable(); }
    }
    function finish() {
      if (stopped)return;
      stopped=true;
      clearTimeout(wd);clearTimeout(retry);
      if (!rec) { end();return; }
      // stop() allows one final transcript. abort() always discards it.
      wd=setTimeout(abort,2500);
      try { rec.stop(); }catch (_) { abort(); }
    }
    finish.abort=abort;
    start();
    return finish;
  }

  // ---------- 自動選擇：挑最好的方式；真的不能用就安靜地換另一種 ----------
  var SWITCHABLE = ['service-not-allowed', 'no-start', 'network-repeat', 'language-not-supported', 'unsupported', 'cloud-key', 'cloud-quota', 'cloud-fail'];
  function auto(onFinal, onInterim, continuous, opts) {
    opts = opts || {};
    var stamp=session,retry=0;
    var pack = opts.pack===true;
    var localOnly = opts.localOnly===true;
    var cloudOk = !pack && !localOnly && (HAS_REC || HAS_PCM) && configured() && mode() !== 'browser', brOk = HAS_SR && (localOnly || mode() !== 'cloud');
    var order = localOnly ? ['browser'] : use() ? ['cloud', 'browser'] : ['browser', 'cloud'];
    order = pack ? (HAS_PCM?['pack']:[]) : order.filter(function (k) { return k === 'cloud' ? cloudOk : brOk; });
    if (opts.sense) order=order.slice(0,1); // no mid-call provider hand-off
    var idx = 0, stopFn = null, stopped = false, reported = false;
    function report(code, raw) { if (reported || stopped || stamp!==session) return; reported = true; status('error', code, raw); if (opts.onError) try { opts.onError(code); } catch (e) { /* 略過 */ } }
    function run() {
      if (stopped || stamp!==session) return;
      var kind = order[idx];
      var st = function (state, err, raw, soft) {
        if (stamp!==session || stopped && state !== 'ended') return;
        if (state === 'error' && !soft) {
          if (SWITCHABLE.indexOf(err) >= 0 && idx + 1 < order.length && !stopped) { idx++; try { console.warn('[stt] ' + kind + ' → ' + order[idx] + '（' + err + '）'); } catch (e) { /* 略過 */ } retry=setTimeout(run, 0); return; }
          report(err, raw); return;
        }
        if (state === 'error') { try { document.dispatchEvent(new CustomEvent('yw-asr-status', { detail: { state: 'error', error: err, soft: true, engine: kind } })); } catch (e) { /* 略過 */ } return; }
        if (state === 'ended' && !stopped && order[idx] !== kind) return;   // 換手中：舊的那個結束不算結束
        try { document.dispatchEvent(new CustomEvent('yw-asr-status', { detail: { state: state, engine: kind } })); } catch (e) { /* 略過 */ }
        if (opts.onState) try { opts.onState(state, kind); } catch (e) { /* 略過 */ }
      };
      stopFn = (kind === 'browser' ? listenBrowser : listen)(onFinal, onInterim, continuous, { status: st, hints: opts.hints, pri: opts.pri, callEnd: opts.callEnd, onQuiet: opts.onQuiet, onOverlap: opts.onOverlap, sense:opts.sense, localOnly:localOnly, pack:pack });
    }
    if (!order.length)retry=setTimeout(function () { report(pack?'pack-support':localOnly?'local-unavailable':'unsupported'); },0);
    else run();
    var off=function () {
      if (stopped)return;
      stopped=true;clearTimeout(retry);
      try { if (stopFn)stopFn(); }catch (_) {}
    };
    off.abort=function () {
      clearTimeout(retry);
      if (!stopFn?.abort)return off();
      stopped=true;
      stopFn.abort();
    };
    return off;
  }

  // ---------- 舊的按住說話：錄完一段再辨識（拿不到 PCM、或外面還在用舊介面時） ----------
  function record(opts) {
    opts = opts || {};
    // 每筆錄音只持有一個麥克風使用權。取消、正常停止和失敗只歸還一次。
    var stamp=session,controller = new AbortController(), released = false, finishing = null;
    var untrack=lease(cancel);
    function release() {
      if (released) return;
      released = true; closeMic(stamp); status('ended');
    }
    var ready = openMic().then(function () {
      if (controller.signal.aborted) { release(); return null; }
      try { var rec = recorder(); status('listening'); return rec; }
      catch (e) { release(); throw e; }
    });
    ready.catch(untrack);
    function cancel() { controller.abort();finish().catch(function () {}); }
    function finish() {
      if (!finishing) finishing = ready.then(function (r) {
        if (!r) return '';
        var blob;
        try { blob = r.stop(); } finally { release(); }
        return blob.then(function (b) {
          if (controller.signal.aborted) return '';
          var h = null;
          try { h = typeof opts.hints === 'function' ? opts.hints() : opts.hints; } catch (e) { h = null; }
          return transcribe(b, { signal: controller.signal, hints: h, pri: opts.pri });
        });
      }).catch(function (err) {
        if (controller.signal.aborted)return '';
        throw err;
      }).finally(untrack);
      return finishing;
    }
    return {
      ready: ready, level: rms, stop: finish,
      cancel: cancel
    };
  }

  // ---------- 聊天語音的原聲 ----------
  // 錄一份壓縮過的（約 32kbps，最長 10 分鐘）。開不起來就回 null，不影響辨識
  function clipOf(src,own,onEnd) {
    var mt=mimeType(),r,chunks=[],cut=false,asked=false,discard=false,closed=false;
    var began=0,at=0,timer=0,watch=0,result,resolve;
    var ended=new Promise(function (ok) { resolve=ok; });
    function end(force) {
      if (closed)return;
      closed=true;cut=!!force || !asked;
      at=at || performance.now();
      clearTimeout(timer);clearTimeout(watch);
      if (r)r.onstop=r.onerror=r.ondataavailable=null;
      if (own)src.getTracks().forEach(function (track) { try { track.stop(); }catch (_) {} });
      resolve();
      if(onEnd)onEnd();
    }
    function halt() {
      if (asked || closed)return;
      asked=true;at=performance.now();
      watch=setTimeout(function () { end(true); },2500);
      try { if (r.state!=='inactive')r.stop(); }catch (_) { end(true); }
    }
    function stop() {
      halt();
      if (!result)result=ended.then(function () {
        if (discard)return null;
        var blob=new Blob(chunks,{type:(r.mimeType || mt || 'audio/webm').split(';')[0]});
        chunks=[];
        return blob.size>600 ? {blob:blob,secs:Math.max(0,at-began)/1000,cut:cut} : null;
      });
      return result;
    }
    try {
      r=new MediaRecorder(src,mt?{mimeType:mt,audioBitsPerSecond:32000}:{audioBitsPerSecond:32000});
      r.ondataavailable=function (e) { if (!discard && e.data?.size)chunks.push(e.data); };
      r.onstop=function () { end(false); };r.onerror=function () { end(true); };
      began=performance.now();
      r.start(1000);
    } catch (_) { end(true);return null; }
    if (!closed)timer=setTimeout(halt,600000);
    return {
      get alive() { return !closed && r.state==='recording'; },
      stop:stop,
      cancel:function () { discard=true;chunks=[];halt();end(true); }
    };
  }
  // 跟著辨識一起錄：等辨識那邊把麥克風開好就接上，不會多開一條。
  // iPhone 用同一條軌（複製出來的軌常常沒有聲音）；其他裝置用複製的，辨識中途停掉時還能繼續錄
  function tap() {
    var stamp=session,c=null,n=0,gone=false,release=lease(cancel);
    var t=setInterval(function () {
      if (gone || ++n>250 || stamp!==session) { cancel();return; }
      if (!stream || !stream.active)return;
      clearInterval(t);
      var s=stream,own=false;
      if (!IOS)try { s=stream.clone();own=true; }catch (_) { s=stream; }
      c=clipOf(s,own,release);
    },40);
    function cancel() { gone=true;release();clearInterval(t);if (c)c.cancel(); }
    return {
      get alive() { return !!c?.alive; },
      stop:function () {
        clearInterval(t);
        if (!c || gone || stamp!==session) { release();return Promise.resolve(null); }
        return c.stop().then(function (v) { return stamp===session && !gone?v:null; });
      },
      cancel:cancel
    };
  }
  function capture(opts) {
    var stamp=session,quiet=!!opts?.quiet,c=null,gone=false,freed=false,result;
    var release=lease(cancel);
    function free() {
      if (freed)return;
      freed=true;release();closeMic(stamp);
      if (!quiet && stamp===session)status('ended');
    }
    function cancel() { gone=true;release();if (c)c.cancel(); }
    var ready=openMic().then(function (s) {
      if (gone || stamp!==session) { free();return false; }
      c=clipOf(s,false,free);
      if (!c)throw new Error('錄音沒有開始');
      if (!quiet)status('listening');
      return true;
    });
    ready.catch(release);
    return {
      ready:ready,level:rms,
      get alive() { return !!c?.alive; },
      stop:function () {
        if (!result)result=ready.then(function () { return c?c.stop():null; },function () { return null; })
          .then(function (v) { return stamp===session && !gone?v:null; });
        return result;
      },
      cancel:cancel
    };
  }

  // ---------- 按住說話（聊天）：跟通話同一套斷句，邊說邊出字；放開只等最後一段 ----------
  // o：hints、pri（預設 1）、onText(段落陣列, '…'＝正在說)、onError(code)＝需要使用者處理、收音已經停了的錯誤（麥克風權限、金鑰…）。
  // A press has one completion promise, even when pointerup, touchend and
  // a closing sheet all arrive in the same frame.
  function dictate(o) {
    o=o||{};
    var stamp=session,parts=[],cur='',failed=false,fatal='',gone=false,kept=[],pri=o.pri===0||o.pri===2?o.pri:1;
    var ctrl=new AbortController(),finishing,skipRedo=false,finished=false;
    function emit() { if (!gone && o.onText)try { o.onText(parts.slice(),cur); }catch (_) {} }
    function report(state,err,raw,soft,canRetry) {
      if (gone)return;
      status(state,err,raw,soft);
      if (state!=='error')return;
      if (soft) {
        if (err==='interrupted')return;
        failed=true;
        if (!canRetry)skipRedo=err||'partial';
        return;
      }
      fatal=err||'unknown';
      if (o.onError)try { o.onError(fatal); }catch (_) {}
    }
    var fn=listen(function (t) {
      if (gone)return;
      parts.push(t);cur='';emit();
    },function (t) {
      var nx=t==='…'?'…':'';
      if (!gone && nx!==cur) { cur=nx;emit(); }
    },true,{status:report,hints:o.hints,pri:pri,keep:kept,soft:true});
    var release=lease(cancel);
    function oops(code,msg) {
      var er=new Error(msg||code);
      er.code=code;er.parts=parts.slice();
      return er;
    }
    function empty() { return {parts:[],redo:false,cancelled:true}; }
    function cancel() {
      if (finished || ctrl.signal.aborted)return;
      gone=true;release();
      parts.length=0;kept.length=0;
      ctrl.abort();
      fn.abort();
    }
    async function finish() {
      if (ctrl.signal.aborted)return empty();
      try {
        fn();
        await waitFor(fn.idle(),ctrl.signal,12000,function () { return oops('network','分段聽寫逾時'); });
        if (ctrl.signal.aborted)return empty();
        gone=true;
        if (fatal || skipRedo)throw oops(fatal||skipRedo);
        if (!failed)return {parts:parts.slice(),redo:false};
        var wav=fn.retryAudio();
        if (!wav)throw oops('partial');
        var text=cleanFinal(await waitFor(transcribe(wav,{signal:ctrl.signal,hints:o.hints,pri:pri,secs:kept.length*FR/16000}),
          ctrl.signal,20000,function () { return oops('cloud-fail','整段重新辨識逾時'); }));
        if (ctrl.signal.aborted)return empty();
        if (!text)throw oops('partial');
        return {parts:text?[text]:[],redo:true};
      } catch (e) {
        if (ctrl.signal.aborted)return empty();
        gone=true;
        // Stop unfinished segments as well as a possible full-clip retry.
        ctrl.abort();fn.abort();
        if (e?.parts)throw e;
        var m=String(e?.message||'');
        throw oops(/\b40[13]\b/.test(m)?'cloud-key':/\b(402|429)\b|quota|額度/i.test(m)?'cloud-quota':'cloud-fail',m);
      } finally { finished=true;release(); }
    }
    return {
      level:rms,
      audio:function () { return fn.audio?fn.audio():null; },
      get parts() { return stamp===session?parts.slice():[]; },
      stop:function () { if (!finishing)finishing=finish();return finishing; },
      cancel:cancel
    };
  }

  // ---------- 名字庫：每個入口都帶名字（角色名、她的稱呼、對話裡的專有名詞…）----------
  // 人物與對話都要對得上。五分鐘是壽命上限，來源編輯、撤回、
  // 換版本或改權限會即刻使舊詞失效，辨識不需要等待查詢。
  var HC = new Map();
  function dropHints(key) {
    var item=HC.get(key);
    if (!item)return;
    HC.delete(key);
    if(item.ctrl)item.ctrl.abort();
  }
  function hintsFor(id, extra, room) {
    id = id ? String(id) : '';
    var stamp=session, db=window.YWVecMemApp?.db?.raw;
    var key=JSON.stringify([id,room??null]);
    var path='/api/characters/'+encodeURIComponent(id)+'/asr-hints';
    if(room!=null)path+='?conversationId='+encodeURIComponent(room);
    function valid() {
      return stamp===session && window.YWIdn?.isCurrent?.()!==false && window.ywLock?.writable?.()!==false &&
        (!id || db && db===window.YWVecMemApp?.db?.raw);
    }
    function fresh(item) {
      return item && item.db===db && item.listRev===db.listRevision && item.voiceRev===db.asrRevision &&
        Date.now()<item.until;
    }
    function read() {
      var old=HC.get(key);
      if(fresh(old))return old.list;
      dropHints(key);
      while(HC.size>=24)dropHints(HC.keys().next().value);
      var ctrl=new AbortController();
      var entry={db:db,listRev:db.listRevision,voiceRev:db.asrRevision,ctrl:ctrl,until:Date.now()+300000,list:null};
      HC.set(key,entry);
      // Even a late response from the same character must match the room's
      // current permissions and generation. Never serve stale hints on error.
      (async function () {
        try {
          var j=await readJSON(path,ctrl,4000);
          if(valid() && HC.get(key)===entry && !ctrl.signal.aborted && fresh(entry) && Array.isArray(j?.hints))
            entry.list=j.hints.filter(function (s) {return typeof s==='string' && s.length<=24;}).slice(0,12);
        }catch (er) { /* 無提示仍可正常聽寫 */ }
        finally {
          entry.ctrl=null;
          if(!entry.list)entry.until=Date.now()+1500;
        }
      })();
      return null;
    }
    if(id && valid())read();
    return function () {
      if(!valid())return [];
      var list=id ? read() : [];
      if(!list)return [];
      var x;
      try {x=typeof extra==='function'?extra():extra;}catch(er){x=null;}
      return Array.isArray(x)?list.concat(x):list.slice();
    };
  }

  window.YWSTT = {
    pack:true,
    use: use,
    check: check,
    get mode() { return mode(); },
    setMode: function (m) { try { LS.setItem('yw_asr_mode', m === 'browser' || m === 'cloud' ? m : 'auto'); } catch (e) { /* 略過 */ } },
    get configured() { return configured(); },
    get stream() { return stream && stream.active ? stream : null; },
    get supported() { return HAS_REC; },
    get ios() { return IOS; },
    level: rms,
    get voice() { return live ? { on: live.on, emerging: live.emerging, ms: live.ms, quiet: live.quiet, pending: live.pending, ready: live.ready } : null; },
    auto: auto,
    listen: listen,
    listenBrowser: listenBrowser,
    playback: playback,
    get gate() { return { playback: playing, headset: headset(), raised: playing && !headset() }; },   // TA 說話時有沒有提高門檻（戴耳機就不提高）
    get engine() { return use() ? 'cloud' : (HAS_SR && mode() !== 'cloud' ? 'browser' : ((HAS_REC || HAS_PCM) && configured() && mode() !== 'browser' ? 'cloud' : '')); },
    get canListen() { return ((HAS_REC || HAS_PCM) && configured() && mode() !== 'browser') || (HAS_SR && mode() !== 'cloud'); },
    cleanFinal: cleanFinal,
    record: record,
    get canClip() { return HAS_REC && !!window.isSecureContext; },
    // 瀏覽器內建辨識的同時能不能錄音：手機上兩邊會搶麥克風，只在電腦版 Chrome／Edge 這樣做
    get clipBeside() { return HAS_REC && !IOS && !/Android|Mobile/i.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent); },
    tap: tap,
    capture: capture,
    dictate: dictate,
    hints: hintsFor,
    get headset() { return headset(); },
    setHeadset: setHeadset,
    checkHeadset: headCheck,
    transcribe: transcribe,
    toTW: toTW,
    hint: hint,
    errCode: errCode,
    get lastError() { return lastErr; },
    prepare: sessionForMic,
    permission: permission,
    get secure() { return !!window.isSecureContext; },
    get browserSR() { return HAS_SR; }
  };
  // 給打包過的舊 App（通話畫面）用的捷徑
  window.YWVoiceHint = hint;
})();
