/* 雲端語音辨識（ElevenLabs Scribe／OpenAI）：瀏覽器的語音辨識在 iPhone 上常常收不到（尤其通話時麥克風被音量監測搶走），
   所以有設定金鑰時改成「錄音 → 送去辨識 → 回傳文字」。
   - YWSTT.use()：要不要用雲端（設定 yw_asr_mode：auto｜browser｜cloud；auto＝iPhone、沒有瀏覽器辨識、主畫面 App 模式時用雲端）
   - YWSTT.listen(onFinal, onInterim, continuous)：通話用，自己判斷一句話講完（停頓約 0.9 秒）就送出；回傳停止函式
   - YWSTT.record()：按住說話用，{ stop() → Promise<文字>, cancel() }
   - 同一條麥克風串流給通話的音量監測用（YWSTT.stream），不會開第二個麥克風
   - 繁體：雲端回簡體時轉成台灣常用的繁體字
   狀態用 yw-asr-status 事件通知（跟瀏覽器辨識一樣：listening／speaking／ended／error）。 */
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
  var avail = null, availAt = 0;

  function mode() { var m = ''; try { m = LS.getItem('yw_asr_mode') || ''; } catch (e) { m = ''; } return m === 'browser' || m === 'cloud' ? m : 'auto'; }
  function lang() { var v = ''; try { v = LS.getItem('yw_asr_lang') || ''; } catch (e) { v = ''; } return v || 'zh-TW'; }
  function check(force) {
    if (!force && avail && Date.now() - availAt < 60000) return Promise.resolve(avail);
    return fetch('/api/stt').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      avail = j && (j.elevenlabs || j.openai) ? j : { elevenlabs: false, openai: false };
      availAt = Date.now();
      return avail;
    }).catch(function () { return avail || { elevenlabs: false, openai: false }; });
  }
  var configured = function () { return !!(avail && (avail.elevenlabs || avail.openai)); };
  function use() {
    if (!HAS_REC) return false;
    var m = mode();
    if (m === 'browser') return false;
    if (m === 'cloud') return configured();
    return configured() && (IOS || !HAS_SR || STANDALONE);
  }
  // 開機後問一次後端有沒有金鑰（後端在這個頁面裡，剛開機時可能還沒好，晚一點再問）
  setTimeout(function () { check(true); }, 2500);
  setTimeout(function () { check(true); }, 9000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(false); });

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
  function status(st, err, raw) {
    if (err) lastErr = { code: err, raw: raw || '', at: Date.now() };
    try { document.dispatchEvent(new CustomEvent('yw-asr-status', { detail: err ? { state: st, error: err, raw: raw || '' } : { state: st } })); } catch (e) { /* 略過 */ }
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
    var how = IOS ? '到 iPhone「設定 → Safari → 麥克風」選「允許」，或點網址列左邊的「大小」→ 網站設定 → 麥克風。'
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
        return { title: '麥克風暫時開不了', body: '系統的音訊模式還沒切換過來。請再按一次麥克風；還是不行的話，到「設定 → App 配樂」先把配樂關掉再試。' };
      case 'no-start':
        return { title: '瀏覽器的語音辨識沒有回應', body: (IOS ? '請確認 iPhone「設定 → 一般 → 鍵盤 → 啟用聽寫」已開啟。' : '這個瀏覽器可能沒有提供語音辨識（例如 Firefox、Brave）。') + '可以改用打字，或在「設定 → 語音」改用雲端辨識（需要 ElevenLabs 或 OpenAI 金鑰）。' };
      case 'network': case 'network-repeat':
        return { title: '語音辨識連不上', body: '瀏覽器內建的辨識需要網路（Chrome 會送到 Google）。請檢查網路，或在「設定 → 語音」改用雲端辨識。' };
      case 'language-not-supported':
        return { title: '不支援這個辨識語言', body: '請在「設定 → 語音」換一個辨識語言。' };
      case 'unsupported':
        return { title: '這個瀏覽器不能語音辨識', body: '可以改用打字；Chrome、Edge、Safari 都支援語音辨識。' };
      default:
        return { title: '語音辨識發生問題', body: '請再試一次。如果一直失敗，可以到「設定 → 語音 → 測試麥克風」檢查。' + (lastErr && lastErr.raw && Date.now() - lastErr.at < 15000 ? '（' + lastErr.raw + '）' : '') };
    }
  }
  // iPhone／iPad：頁面的音訊模式（navigator.audioSession.type）如果是 playback（App 配樂為了在靜音模式出聲會這樣設），
  // 系統會直接拒絕開麥克風（InvalidStateError）。開麥克風前先讓出來；收音時系統會自己切成 play-and-record。
  function sessionForMic() {
    try { var O = window.WarmthOST; if (O && O.micPrep) O.micPrep(); } catch (e) { /* 略過 */ }
    try { var a = navigator.audioSession; if (a && a.type && a.type !== 'auto' && a.type !== 'play-and-record') a.type = 'auto'; } catch (e) { /* 略過 */ }
  }
  function askMic() {
    sessionForMic();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  }
  function openMic() {
    users++;
    if (stream && stream.active) return Promise.resolve(stream);
    return askMic().catch(function (e) {
      if (!e || e.name !== 'InvalidStateError') throw e;
      return new Promise(function (res) { setTimeout(res, 320); }).then(askMic);   // 音訊模式剛切換：等一下再試一次
    }).then(function (s) {
      stream = s;
      try { Object.defineProperty(s, '__ywstt', { value: true }); } catch (e) { /* 略過 */ }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          if (!actx || actx.state === 'closed') actx = new AC();
          if (actx.state !== 'running') actx.resume().catch(function () {});
          srcNode = actx.createMediaStreamSource(s); an = actx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
          buf = new Float32Array(an.fftSize); srcNode.connect(an);   // 不接到喇叭，避免回音
        }
      } catch (e) { an = null; }
      return s;
    }, function (e) { users = Math.max(0, users - 1); throw e; });
  }
  function closeMic() {
    users = Math.max(0, users - 1);
    if (users) return;
    try { if (srcNode) srcNode.disconnect(); } catch (e) { /* 略過 */ }
    srcNode = null; an = null; buf = null;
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
    var chunks = [];
    r.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var done = new Promise(function (res) { r.onstop = function () { res(new Blob(chunks, { type: (r.mimeType || mt || 'audio/webm').split(';')[0] })); }; });
    r.start(400);
    return { r: r, done: done, t0: performance.now(), stop: function () { try { if (r.state !== 'inactive') r.stop(); } catch (e) { /* 略過 */ } return done; } };
  }
  function transcribe(blob) {
    if (!blob || blob.size < 1500) return Promise.resolve('');
    var ext = /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    var fd = new FormData();
    fd.append('file', new File([blob], 'voice.' + ext, { type: blob.type || 'audio/webm' }));
    fd.append('lang', lang());
    var pv = ''; try { pv = LS.getItem('yw_asr_provider') || ''; } catch (e) { pv = ''; }
    if (pv) fd.append('provider', pv);
    return fetch('/api/stt', { method: 'POST', body: fd }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } if (!r.ok) throw new Error((j && j.error) || '辨識失敗（' + r.status + '）'); return fixText(j && j.text); });
    });
  }

  // ---------- 通話：一直聽，一句話講完就送去辨識 ----------
  function listen(onFinal, onInterim, continuous) {
    var stopped = false, cur = null, speaking = false, voiceMs = 0, quietMs = 0, noise = 0.008, timer = 0, last = 0, pending = 0;
    function finish(rec, keep) {
      pending++;
      rec.stop().then(transcribe).then(function (t) {
        pending--;
        if (t && !/^[。，,.!?！？\s]*$/.test(t)) { try { onFinal(t); } catch (e) { /* 略過 */ } }
        else if (onInterim) try { onInterim(''); } catch (e) { /* 略過 */ }
        if (stopped && !pending) status('ended');
      }, function (e) {
        pending--;
        status('error', 'network');
        try { console.warn('[stt]', e && e.message); } catch (er) { /* 略過 */ }
        if (stopped && !pending) status('ended');
      });
      if (keep && !stopped) cur = recorder();
    }
    function tick() {
      if (stopped) return;
      var now = performance.now(), dt = last ? Math.min(200, now - last) : 50; last = now;
      var v = rms(), loud = v > Math.max(0.014, noise * 3.2);
      if (!speaking) noise = Math.min(0.05, noise * 0.96 + v * 0.04);
      if (loud) { voiceMs += dt; quietMs = 0; } else { quietMs += dt; if (!speaking) voiceMs = Math.max(0, voiceMs - dt * 0.5); }
      if (!speaking && voiceMs > 160) { speaking = true; status('speaking'); if (onInterim) try { onInterim('…'); } catch (e) { /* 略過 */ } }
      var len = cur ? now - cur.t0 : 0;
      if (speaking && (quietMs > 900 || len > 28000)) {
        speaking = false; voiceMs = 0; quietMs = 0;
        status('listening');
        finish(cur, continuous);
        if (!continuous) { stop(true); return; }
      } else if (!speaking && cur && len > 5000) {   // 一直沒說話：丟掉重錄，送出去的錄音前面才不會一大段安靜
        cur.stop(); cur = recorder();
      }
      timer = setTimeout(tick, 50);
    }
    function stop(internal) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      if (!internal && cur && speaking) finish(cur, false); else if (cur && !internal) cur.stop();
      cur = null;
      closeMic();
      if (!pending) status('ended');
    }
    status('listening');
    openMic().then(function () {
      if (stopped) { closeMic(); return; }
      cur = recorder();
      tick();
    }, function (e) { status('error', errCode(e), rawOf(e)); stopped = true; });
    return function () { stop(false); };
  }

  // ---------- 按住說話：錄完一段再辨識 ----------
  function record() {
    var rec = null, gone = false, ready = openMic().then(function () { if (gone) { closeMic(); return null; } rec = recorder(); status('listening'); return rec; });
    return {
      ready: ready,
      level: function () { return rms(); },
      stop: function () {
        return ready.then(function (r) {
          if (!r) return '';
          return r.stop().then(function (b) { closeMic(); status('ended'); return transcribe(b); });
        });
      },
      cancel: function () { gone = true; ready.then(function (r) { if (r) { r.stop(); closeMic(); status('ended'); } }, function () {}); }
    };
  }

  window.YWSTT = {
    use: use,
    check: check,
    get mode() { return mode(); },
    setMode: function (m) { try { LS.setItem('yw_asr_mode', m === 'browser' || m === 'cloud' ? m : 'auto'); } catch (e) { /* 略過 */ } },
    get configured() { return configured(); },
    get stream() { return stream && stream.active ? stream : null; },
    get supported() { return HAS_REC; },
    get ios() { return IOS; },
    level: rms,
    listen: listen,
    record: record,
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
