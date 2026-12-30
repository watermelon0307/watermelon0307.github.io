/* 餘溫 WARMTH · 讓角色說話更自然（window.YWSay）——送去合成之前，把台詞整理成「念得出來、念得對」的樣子

   為什麼需要
   台詞是寫給人看的：數字、時間、百分比、金額、電話、網址、顏文字、～、——、Markdown 都照原樣寫在裡面。
   ・雲端聲音：通話預設用的 ElevenLabs 低延遲模型（flash）不做文字整理，「3:30」「15%」「2024年」常常用英文念、或念成一個大數字；
     其他模型也會把「2個」念成「二個」、年份念成「兩千零二十四年」、電話念成「九億一千兩百萬……」。
   ・系統朗讀：各家內建聲音的規則不一樣，有的會把「～」「XD」「:)」「#」照字念出來；挑聲音也只拿「第一個中文聲音」，
     常常挑到最機械的那個、男角色配女聲再硬把音調壓低，或把國語台詞交給粵語聲音唸。
   這裡統一處理，後端（index.html 的 /api/tts，經 YWTurn.forTts）和每個畫面的系統朗讀都用同一份。

   YWSay.norm(text, { lang })   回傳整理好的字（只整理中文台詞；有假名、韓文的照原文，只拿掉網址、Markdown、顏文字）。
                                整理過的再整理一次結果一樣，後端和畫面重複呼叫沒關係。方括號的英文語氣標記、MiniMax 的 (laughs)、<#0.5#> 原樣留著。
   YWSay.cut(text, max)          太長要截斷時，截在句子結束的地方（不在半句話中間切斷）。
   YWSay.pick(voices, lang, o)   從這台裝置的系統聲音裡挑最自然的：同一種中文（台灣國語／大陸普通話／粵語）優先，
                                增強版、高品質、Natural 的優先，老式機械聲音與玩具聲音墊底；o.gender（'m'／'f'）有的話挑同性別的。
   YWSay.fit(u, { who, voices }) 系統朗讀開口前呼叫：整理 u.text；u.voice 還沒指定（角色沒選裝置聲音）就替它挑一個；
                                挑到跟角色同性別的聲音時，把原本為了「女聲裝男聲」壓低的音調收回一些。
   數字的念法：年份一個字一個字（二零二四年）、電話與驗證碼一個字一個字、金額與數量念成數目、量詞前的 2 念「兩」、
   時間念「三點半」「十五點三十分」、百分比念「百分之十五」、範圍念「三到五」、溫度念「零下五度」。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.YWSay) root.YWSay = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  var VERSION = '1.0.0';

  // ---------- 繁／簡 ----------
  var HANT_ONLY = '們這說會為來時對還後沒過麼樣點裡國學頭當開見長現話動問門東車體歡愛聽讓覺經關無給應該從發電氣邊嗎聲幾種錢兩萬億號歲實際幫認識謝難題買賣書總較陽陰間層讀寫寶貝夢誰個';
  var HANS_ONLY = '们这说会为来时对还没过样点国学头开见长现话动问门东车体欢爱听让觉经关无给应该从发电气边吗声几种钱两万亿号岁实际帮认识谢难题买卖书总较阳阴间层读写宝贝梦谁个';
  function count(s, set) { var n = 0; for (var i = 0; i < s.length; i++) if (set.indexOf(s.charAt(i)) >= 0) n++; return n; }
  /** 這段字是簡體嗎（看不出來時照語言：zh-CN／zh-SG／zh-Hans 算簡體） */
  function isHans(text, lang) {
    var s = String(text || ''), a = count(s, HANS_ONLY), b = count(s, HANT_ONLY);
    if (a !== b) return a > b;
    return /^zh[-_](?:CN|SG|Hans)/i.test(String(lang || ''));
  }
  var HANT = { two: '兩', dot: '點', wan: '萬', yi: '億', hao: '號', fu: '負', below: '零下', pct: '百分之', ppm: '千分之', fen: '分之', to: '到', ratio: '比',
    plus: '加', minus: '減', times: '乘', div: '除以', eq: '等於', above: '以上', yuan: '元', usd: '美元', eur: '歐元', gbp: '英鎊', hkd: '港幣', krw: '韓元', jpy: '日圓',
    km: '公里', kmh: '公里每小時', kg: '公斤', cm: '公分', mm: '毫米', ml: '毫升', kcal: '大卡', hr: '小時', min: '分鐘', sec: '秒', deg: '度', f: '華氏',
    ban: '半', fenz: '分', miao: '秒', or: '或', and: '和', link: '連結', haha: '哈哈', hahaha: '哈哈哈', mon: '月', yr: '年' };
  var HANS = { two: '两', dot: '点', wan: '万', yi: '亿', hao: '号', fu: '负', below: '零下', pct: '百分之', ppm: '千分之', fen: '分之', to: '到', ratio: '比',
    plus: '加', minus: '减', times: '乘', div: '除以', eq: '等于', above: '以上', yuan: '元', usd: '美元', eur: '欧元', gbp: '英镑', hkd: '港币', krw: '韩元', jpy: '日元',
    km: '公里', kmh: '公里每小时', kg: '公斤', cm: '厘米', mm: '毫米', ml: '毫升', kcal: '大卡', hr: '小时', min: '分钟', sec: '秒', deg: '度', f: '华氏',
    ban: '半', fenz: '分', miao: '秒', or: '或', and: '和', link: '链接', haha: '哈哈', hahaha: '哈哈哈', mon: '月', yr: '年' };

  // ---------- 這段是不是中文台詞 ----------
  var RX_HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
  // 假名（顏文字常用的ノ、つ、ヽ、ゞ、ツ、・、長音記號先拿掉再看）
  var RX_KANA = /[\u3041-\u3096\u30a1-\u30fa]/;
  var RX_HANGUL = /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/;
  function isZh(text, lang) {
    var s = String(text || ''), l = String(lang || '').toLowerCase();
    if (/^(?:ja|ko)\b/.test(l)) return false;           // 設成日文、韓文的角色：一律照原文
    return RX_HAN.test(s) && !RX_KANA.test(s.replace(/[ノつヽゞツ・\u30fc]/g, '')) && !RX_HANGUL.test(s);
  }

  // ---------- 數字 ----------
  var DIG = '零一二三四五六七八九';
  /** 一個字一個字念：0912 → 零九一二（yao：大陸念電話時 1 念「幺」） */
  function digits(str, yao) {
    var out = '', s = String(str);
    for (var i = 0; i < s.length; i++) { var c = s.charAt(i); if (c >= '0' && c <= '9') out += c === '1' && yao ? '幺' : DIG.charAt(+c); }
    return out;
  }
  function sec4(n, w) {   // 1–9999
    var s = String(n), L = s.length, out = '', zero = false;
    for (var i = 0; i < L; i++) {
      var d = +s.charAt(i), pos = L - 1 - i;
      if (!d) { if (out) zero = true; continue; }
      if (zero) { out += '零'; zero = false; }
      out += (d === 2 && pos >= 2 ? w.two : DIG.charAt(d)) + ['', '十', '百', '千'][pos];
    }
    return out;
  }
  /** 數目：12000 → 一萬兩千、105 → 一百零五、15 → 十五（太長的一個字一個字念） */
  function cardinal(str, w) {
    str = String(str).replace(/^0+(?=\d)/, '');
    if (str === '0') return '零';
    if (str.length > 16) return digits(str);
    var units = ['', w.wan, w.yi, '兆'], groups = [], out = '', pend = false;
    for (var e = str.length; e > 0; e -= 4) groups.unshift(+str.slice(Math.max(0, e - 4), e));
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i], u = units[groups.length - 1 - i];
      if (!g) { if (out) pend = true; continue; }
      if (out && (pend || g < 1000)) out += '零';
      pend = false;
      out += (g === 2 && u ? w.two : sec4(g, w)) + u;
    }
    return /^一十/.test(out) ? out.slice(1) : out;
  }
  /** 有小數的數：3.14 → 三點一四 */
  function num(str, w) {
    str = String(str).replace(/,/g, '');
    var m = /^(\d*)\.(\d+)$/.exec(str);
    if (m) return cardinal(m[1] || '0', w) + w.dot + digits(m[2]);
    return cardinal(str, w);
  }
  // 量詞：前面的 2 念「兩」（兩個、兩點、兩萬），其他的念「二」（二月、二號、二樓、第二）
  var RX_MW = /^\s?(?:個|个|位|隻|只|條|条|張|张|件|次|回|趟|遍|天|週|周|晚|夜|歲|岁|年(?!級|级|代)|小時|小时|鐘頭|钟头|分鐘|分钟|分(?!之)|秒|刻|點|点|倍|杯|碗|瓶|罐|盒|包|袋|箱|本|冊|册|台|臺|部|輛|辆|架|間|间|家|種|种|份|塊|块|元|圓|毛|角|斤|公斤|公克|克|公里|公尺|公分|米|人|名|口|頓|顿|場|场|局|句|首|雙|双|對|对|集|篇|頁|页|層|层|匹|顆|颗|粒|片|根|支|枝|把|封|套|樣|样|下|輪|轮|組|组|成|步|段|節|节|堂|期|季|千|百|萬|万|億|亿|星期|禮拜|礼拜|款|項|项|美元|歐元|欧元|英鎊|英镑|港幣|港币|韓元|韩元|日圓|日元|大卡|毫升|毫米|厘米)/;
  function two(str, before, after, w) {   // 單獨一個 2：看前後決定「兩」或「二」
    if (str !== '2') return num(str, w);
    if (/[第初週周期拜]$/.test(before)) return '二';
    return RX_MW.test(after) ? w.two : '二';
  }

  var D = '\\d+(?:\\.\\d+)?';   // 一個數（可以有小數）
  function rx(src, f) { return new RegExp(src, f || 'g'); }
  // 前後不能緊貼數字或英文字（iPhone15、MP3、B2B 這種代號照原樣）
  var NB = '(^|[^\\dA-Za-z.,])';

  function numbers(s, w, o) {
    var yao = !!o.yao;
    // 千分位：1,200 → 1200
    s = s.replace(/\d{1,3}(?:,\d{3})+(?![\d,])/g, function (m) { return m.replace(/,/g, ''); });
    // 金額：NT$300、$2、US$5.99、¥300、€50、300 USD
    s = s.replace(rx('(NT\\$|NTD\\s?|US\\$|USD\\s?|HK\\$|HKD\\s?|RMB\\s?|CNY\\s?|[$＄￥¥€£₩])\\s?(' + D + ')'), function (m, c, n) {
      var u = /US|USD/.test(c) ? w.usd : /HK/.test(c) ? w.hkd : c === '€' ? w.eur : c === '£' ? w.gbp : c === '₩' ? w.krw : w.yuan;
      return n + u;
    });
    s = s.replace(rx('(' + D + ')\\s?(NTD|TWD|USD|RMB|CNY|HKD|EUR|GBP|KRW|JPY)(?![A-Za-z])'), function (m, n, c) {
      return n + (({ USD: w.usd, HKD: w.hkd, EUR: w.eur, GBP: w.gbp, KRW: w.krw, JPY: w.jpy })[c] || w.yuan);
    });
    // 完整日期：2024/3/5、2024-03-05、2024.3.5 → 二零二四年三月五號
    s = s.replace(rx(NB + '(\\d{4})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{1,2})(?![\\d\\/\\-.])'), function (m, p, y, mo, d) {
      if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return m;
      return p + digits(y) + w.yr + cardinal(mo, w) + w.mon + cardinal(d, w) + w.hao;
    });
    // 時間：3:30 → 三點半、15:05 → 十五點零五分；3:2（冒號後不是兩位數）→ 三比二
    s = s.replace(rx('(^|[^\\d:：.])(\\d{1,2})[:：](\\d{2})(?:[:：](\\d{2}))?(?![\\d:：])'), function (m, p, h, mi, se) {
      var H = +h, M = +mi;
      if (H > 24 || M > 59 || (se && +se > 59)) return m;
      var t = (H === 2 ? w.two : cardinal(String(H), w)) + w.dot;
      if (M === 0 && !(se && +se)) return p + t;
      if (M === 30 && H <= 12 && !(se && +se)) return p + t + w.ban;
      t += (M < 10 ? '零' : '') + cardinal(String(M), w) + w.fenz;
      if (se && +se) t += cardinal(String(+se), w) + w.miao;
      return p + t;
    });
    s = s.replace(rx('(^|[^\\d.])(\\d+)\\s?[:：]\\s?(\\d+)(?![\\d.])'), function (m, p, a, b) { return p + cardinal(a, w) + w.ratio + cardinal(b, w); });
    // 電話：國際碼、台灣手機與市話、大陸手機、三段以上用「-」隔開的號碼 → 一個字一個字念，段與段之間停一下
    var tel = function (groups) { return groups.map(function (g) { return digits(g, yao); }).join('，'); };
    s = s.replace(/\+(\d{1,3})[\s-]?(\d{1,4})((?:[\s-]?\d{2,4}){2,4})(?!\d)/g, function (m, cc, a, rest) {
      return w.plus + tel([cc, a].concat(rest.trim().split(/[\s-]+/)));
    });
    s = s.replace(/(^|[^\d-])(\d{2,4}(?:[ -]\d{2,4}){2,4})(?![\d-])/g, function (m, p, g) {
      var parts = g.split(/[ -]/);
      if (parts.join('').length < 7) return m;
      return p + tel(parts);
    });
    s = s.replace(/(^|[^\d.])(09\d{2})(\d{3})(\d{3})(?![\d.])/g, function (m, p, a, b, c) { return p + tel([a, b, c]); });
    s = s.replace(/(^|[^\d.])(1[3-9]\d)(\d{4})(\d{4})(?![\d.])/g, function (m, p, a, b, c) { return p + tel([a, b, c]); });
    s = s.replace(/(^|[^\d.])(0\d{1,2})-(\d{3,4})-?(\d{4})(?![\d.])/g, function (m, p, a, b, c) { return p + tel([a, b, c]); });
    s = s.replace(/(^|[^\d.\-])(\d{4})-(\d{4})(?![\d.\-])/g, function (m, p, a, b, off, all) {   // 2345-6789（兩邊都是整百的、後面接「年」的當範圍：1000-2000、2024-2025年）
      if ((/00$/.test(a) && /00$/.test(b)) || /^\s?年/.test(all.slice(off + m.length))) return m;
      return p + tel([a, b]);
    });
    // 百分比：15% → 百分之十五、10-20% → 百分之十到二十、-5% → 負百分之五
    var pct = function (n) { return w.pct + (n === '100' ? '百' : num(n, w)); };
    s = s.replace(rx('(' + D + ')\\s?[-~～〜到至]\\s?(' + D + ')\\s?[%％]'), function (m, a, b) { return pct(a) + w.to + (b === '100' ? '百' : num(b, w)); });
    s = s.replace(rx('(^|[^\\dA-Za-z])[-−](' + D + ')\\s?[%％]'), function (m, p, a) { return p + w.fu + pct(a); });
    s = s.replace(rx('(' + D + ')\\s?[%％]'), function (m, a) { return pct(a); });
    s = s.replace(rx('(' + D + ')\\s?‰'), function (m, a) { return w.ppm + num(a, w); });
    // 溫度：-5°C → 零下五度、25℃ → 二十五度
    s = s.replace(rx('(^|[^\\dA-Za-z])[-−](' + D + ')\\s?(?:°\\s?[Cc]|℃|度)'), function (m, p, a) { return p + w.below + num(a, w) + w.deg; });
    s = s.replace(rx('(' + D + ')\\s?(?:°\\s?[Ff]|℉)'), function (m, a) { return w.f + num(a, w) + w.deg; });
    s = s.replace(rx('(' + D + ')\\s?(?:°\\s?[Cc]|℃|°)'), function (m, a) { return num(a, w) + w.deg; });
    // 算式：1+1=2、5-3=2 → 一加一等於二、五減三等於二
    s = s.replace(/\d[\d.\s]*(?:[+＋\-−×xX*÷\/][\s]*\d[\d.\s]*)+[=＝]\s*-?\d[\d.]*/g, function (m) {
      return m.replace(/\s+/g, '').replace(/[+＋]/g, w.plus).replace(/[\-−]/g, w.minus).replace(/[×xX*]/g, w.times).replace(/[÷\/]/g, w.div).replace(/[=＝]/g, w.eq);
    });
    s = s.replace(/(\d)\s?[+＋]\s?(?=\d)/g, '$1' + w.plus);
    s = s.replace(/(\d)\s?[=＝]\s?(?=\d)/g, '$1' + w.eq);
    // 範圍：3-5、3～5 → 三到五（2-3個 → 兩到三個；年份：2024-2025年 → 二零二四到二零二五年）
    s = s.replace(rx('(^|[^\\dA-Za-z.\\-])(' + D + ')\\s?[-~～〜—–]\\s?(' + D + ')(?![\\d.])'), function (m, p, a, b, off, all) {
      var after = all.slice(off + m.length);
      if (/^\d{4}$/.test(a) && /^\d{4}$/.test(b) && /^\s?年/.test(after) && +a >= 1000 && +a < 2200) return p + digits(a) + w.to + digits(b);
      var right = b === '2' ? two(b, '', after, w) : num(b, w);
      var left = a === '2' ? (RX_MW.test(after) ? w.two : '二') : num(a, w);
      return p + left + w.to + right;
    });
    // 24/7 → 全天候
    s = s.replace(/(^|[^\d.\/])24\s?\/\s?7(?![\d\/])/g, '$1全天候');
    // 3/5 → 三月五號（日期）；約 1/3、1/2 的 → 三分之一、二分之一（分數）
    s = s.replace(/(^|[^\d\/.])(\d{1,3})\/(\d{1,3})(?![\d\/.])/g, function (m, p, a, b, off, all) {
      var before = all.slice(Math.max(0, off - 3), off + p.length), after = all.slice(off + m.length);
      var frac = /(?:約|约|大約|大约|超過|超过|佔|占|只有|剩|不到|近|將近|将近|多於|多于|少於|少于)$/.test(before) || /^\s?(?:的|左右|以上|以下)/.test(after);
      if (!frac && +a >= 1 && +a <= 12 && +b >= 1 && +b <= 31) return p + cardinal(a, w) + w.mon + cardinal(b, w) + w.hao;
      return +b ? p + cardinal(b, w) + w.fen + cardinal(a, w) : m;
    });
    // 85折 → 八五折、9折 → 九折；520、1314（告白的數字）→ 五二零、一三一四；2x → 兩倍
    s = s.replace(/(^|[^\d.])(\d{1,2})(?=\s?折)/g, function (m, p, n) { return p + digits(n); });
    s = s.replace(/(^|[^\d.])(520|521|1314|5201314)(?![\d.])(?!\s?(?:元|塊|块|人|個|个|次|天|公里|分))/g, function (m, p, n) { return p + digits(n); });
    s = s.replace(rx('(^|[^\\dA-Za-z.])(' + D + ')\\s?[xX×](?![A-Za-z\\d])'), function (m, p, n) { return p + (n === '2' ? w.two : num(n, w)) + '倍'; });
    // 18+、1000+ → 十八以上、一千以上
    s = s.replace(/(\d)\s?[+＋](?![\d+＋])/g, '$1' + w.above);
    // 單位：5km、3kg、170cm、2h、30min
    s = s.replace(rx('(' + D + ')\\s?(km\\/h|kph|km|kg|cm|mm|ml|mL|kcal|hrs?|h|mins?|secs?)(?![A-Za-z])'), function (m, n, u) {
      var k = { 'km/h': 'kmh', kph: 'kmh', km: 'km', kg: 'kg', cm: 'cm', mm: 'mm', ml: 'ml', mL: 'ml', kcal: 'kcal', hr: 'hr', hrs: 'hr', h: 'hr', min: 'min', mins: 'min', sec: 'sec', secs: 'sec' }[u];
      return (n === '2' ? w.two : num(n, w)) + w[k];
    });
    // 4K、5G、3D、256GB、1080P → 四K、五G、三D、兩百五十六GB、一零八零P
    s = s.replace(/(^|[^\dA-Za-z.])(\d+(?:\.\d+)?)(GB|MB|TB|KB|G|D|K|P|p)(?![A-Za-z\d])/g, function (m, p, n, u) {
      if (/^[Pp]$/.test(u)) return /^\d{3,4}$/.test(n) ? p + digits(n) + 'P' : m;
      return p + num(n, w) + u;
    });
    // 驗證碼、編號、帳號、房號後面的數字：一個字一個字念
    s = s.replace(/(驗證碼|验证码|密碼|密码|號碼|号码|編號|编号|代碼|代码|帳號|账号|單號|单号|分機|分机|房號|房号|學號|学号|工號|工号|郵遞區號|邮编|訂單|订单)(\s*(?:是|為|为|[:：#])?\s*)(\d{3,})/g, function (m, k, sep, n) { return k + sep.replace(/[:：#]/g, '') + digits(n, yao); });
    s = s.replace(/(^|[^A-Za-z])(ID|id|PIN|pin|No\.?)(\s*[:：#]?\s*)(\d{3,})/g, function (m, p, k, sep, n) { return p + k + ' ' + digits(n, yao); });
    s = s.replace(/(^|[^\d.])(\d{3,4})(?=\s?(?:號房|号房|室|房))/g, function (m, p, n) { return p + digits(n, yao); });
    // 年份：2024年 → 二零二四年；1990年代 → 一九九零年代；90後、00後 → 九零後、零零後（「2000年前」這種年數照數目念）
    s = s.replace(/(^|[^\d.])(\d{4})(?=\s?年)/g, function (m, p, y, off, all) {
      var after = all.slice(off + m.length).replace(/^\s?年/, '');
      if (+y < 1100 || +y >= 2200 || +y % 1000 === 0 || /^(?:前|後|后|來|来|間|间|多|左右|以來|以来|的時間|的时间|之久)/.test(after)) return m;
      return p + digits(y);
    });
    s = s.replace(/(^|[^\d.])([0-9]0)(?=[後后](?![面來来天頭头續续悔]))/g, function (m, p, y) { return p + digits(y); });
    // 剩下的數：0 開頭的、7 位以上又不是數量的 → 一個字一個字念；其他念成數目（量詞前的 2 念「兩」）
    s = s.replace(/(^|[^\d.])([-−]?)(\d+(?:\.\d+)*)(?![\d])/g, function (m, p, neg, n, off, all) {
      var before = all.slice(0, off + p.length), after = all.slice(off + m.length);
      if (/[A-Za-z]$/.test(before) && !neg) return m;                    // 緊貼英文的代號（iPhone15、MP3）
      if (/^[A-Za-z]/.test(after)) return m;
      var sign = neg && !/[\dA-Za-z)）]\s*$/.test(before) ? w.fu : neg;
      if (/^\d+(?:\.\d+){2,}$/.test(n)) return p + sign + n.split('.').map(function (x) { return cardinal(x, w); }).join(w.dot);   // 版本號
      if (/^0\d/.test(n)) return p + sign + digits(n, yao);
      if (/^\d{7,}$/.test(n) && !RX_MW.test(after) && !/^\s?(?:元|塊|块|萬|万|億|亿)/.test(after)) return p + sign + digits(n, yao);
      if (n.indexOf('.') >= 0) return p + sign + num(n, w);
      return p + sign + (n === '2' ? two(n, before.slice(-2), after, w) : cardinal(n, w));
    });
    return s;
  }

  // ---------- 標點、符號、顏文字 ----------
  var RX_URL = /(?:https?:\/\/|www\.)[^\s，。！？、；：「」『』（）()<>]+/gi;
  // :) :-( :D ;P =) ^_^ ^^ T_T >_< -_- o_O orz <3 XD QAQ UwU
  var RX_EMO = /(^|[^A-Za-z0-9])(?:[:;=][\-^o']?[)(\]\[DPpOo|\/\\*]+|\^[_\-.oO~ω▽]?\^+|[Tt][_\-.^][Tt]|[><][_\-.ω▽]?[<>]|[\-=][_.][\-=]|[oO][_.][oO]|[Oo]rz|OTZ|otz|<\/?3+|[xX][dD]+|(Q|T|O|U|q|t|o|u)[AaWwVv]\2)(?=$|[^A-Za-z0-9])/g;
  var RX_FACE = /[ヽﾉノつ٩۶ʕʔ┐┌╯╰⊂⊃✧ﾟ°▽△▼ωДд∀´｀◕≧≦✿❀□︵┻┳━‿⁄﹏ꈍᴗ˘˙♪♫♬♩♡♥☆★❤✨〃]+/g;
  var RX_EMOJI;
  try { RX_EMOJI = new RegExp('[\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}\\u{1F3FB}-\\u{1F3FF}]', 'gu'); }
  catch (e) { RX_EMOJI = /[\u2600-\u27bf\ufe0f\u200d]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g; }

  function markdown(s) {
    return s.replace(/```[\s\S]*?```/g, ' ')                                                    // 程式碼區塊不念
      .replace(/\*\*([^*\n]{1,120})\*\*/g, '$1').replace(/__([^_\n]{1,120})__/g, '$1')    // **粗體**
      .replace(/\*[^*\n]{1,40}\*/g, ' ').replace(/【[^【】\n]{0,20}】/g, ' ')              // *動作*、【小聲】是舞台指示，不念（跟朗讀前的清理一樣）
      .replace(/`([^`\n]{1,80})`/g, '$1')
      .replace(/(^|\n)[ \t]*#{1,6}[ \t]+/g, '$1')                                         // 標題
      .replace(/(^|\n)[ \t]*>[ \t]?/g, '$1')                                              // 引用
      .replace(/(^|\n)[ \t]*(?:[-*+•][ \t]+)/g, '$1')                                     // 項目符號
      .replace(/(^|\n)[ \t]*(\d{1,2})[.)][ \t]+/g, '$1$2、')                              // 1. → 1、
      .replace(/(^|\n)[ \t]*[-=_*]{3,}[ \t]*(?=\n|$)/g, '$1');                             // 分隔線
  }
  // 很長、一路沒有標點的句子：在連接詞前面補一個逗號（聲音才會換氣，不會一口氣唸到底）
  var CONJ = /(?:但是|可是|不過|不过|所以|因為|因为|而且|然後|然后|如果|雖然|虽然|其實|其实|結果|结果|只是|還是|还是|或者|於是|于是|因此|甚至|並且|并且|而是|就算|即使|只要|除非|否則|否则|不然|直到|尤其|比如|例如)/g;
  var LONG = 18;
  function breathe(s) {
    return s.replace(/[^，。！？；：、…,.!?;:\n「」『』]+/g, function (seg) {
      return split(seg);
    });
    function split(seg) {
      if ((seg.match(/[\u3400-\u9fff]/g) || []).length <= LONG) return seg;
      var best = -1, mid = seg.length / 2, m;
      CONJ.lastIndex = 0;
      while ((m = CONJ.exec(seg))) {
        if (m.index < 8 || seg.length - m.index < 6) continue;
        if (best < 0 || Math.abs(m.index - mid) < Math.abs(best - mid)) best = m.index;
      }
      if (best < 0) return seg;
      return split(seg.slice(0, best)) + '，' + split(seg.slice(best));
    }
  }
  function punct(s, w) {
    var CJK = '[\\u3400-\\u9fff\\uf900-\\ufaff」』）]';
    // 半形標點貼著中文：換成全形（念起來會停頓；英文句子裡的照舊）
    s = s.replace(rx('(' + CJK + ')\\s*,\\s*'), '$1，').replace(/\s*,\s*(?=[\u3400-\u9fff])/g, '，')
      .replace(rx('(' + CJK + ')\\s*!+'), '$1！').replace(rx('(' + CJK + ')\\s*\\?+'), '$1？')
      .replace(rx('(' + CJK + ')\\s*;'), '$1；').replace(rx('(' + CJK + ')\\s*:(?!\\d)'), '$1：')
      .replace(rx('(' + CJK + ')\\.(?![\\d.])'), '$1。');
    // 刪節號：... 。。。 、、、 …… → ……
    s = s.replace(/(?:\.{3,}|。{2,}|、{3,}|[…⋯]+)/g, '……');
    // 破折號：句中 → 逗號；句尾（話沒說完）→ ……
    s = s.replace(/(?:——+|—|─{2,}|--+|―+)\s*(?=$|[\n」』）)])/g, '……').replace(/(?:——+|—|─{2,}|--+|―+)/g, '，');
    // ～：句尾或標點前 → 拿掉；句中 → 逗號（數字之間的已經變成「到」）
    s = s.replace(/\s*[~～〜]+\s*(?=$|[\n，。！？、；：…,.!?;:」』）)])/g, '').replace(/\s*[~～〜]+\s*/g, '，');
    // 斜線、直線、&：你/妳 → 你或妳；A & B → A和B
    s = s.replace(/([\u3400-\u9fff])\s*\/\s*(?=[\u3400-\u9fff])/g, '$1' + w.or).replace(/\s*[|｜]\s*/g, '，')
      .replace(/([\u3400-\u9fff])\s*[&＆]\s*(?=[\u3400-\u9fff])/g, '$1' + w.and);
    // @某人、#標籤：記號不念
    s = s.replace(/[@＠#＃](?=[\u3400-\u9fff\w])/g, '').replace(/[＊*^_＾]+/g, ' ');
    // 中文字之間的空白（聊天常拿空白當停頓，拿掉顏文字後也會留下空白）→ 逗號：不然聲音會直接黏著念過去
    s = s.replace(/([\u3400-\u9fff\uf900-\ufaff」』）])[ \t\u3000]+(?=[\u3400-\u9fff\uf900-\ufaff「『（])/g, '$1，');
    // 重複的標點：！！！→！、？？？→？、?! → ？！
    s = s.replace(/[！!]{2,}/g, '！').replace(/[？?]{2,}/g, '？').replace(/[！？!?]*(?:[！!][？?]|[？?][！!])[！？!?]*/g, '？！')
      .replace(/[，,、]{2,}/g, '，').replace(/([，、；：])\s*([。！？…])/g, '$2').replace(/([。！？])\s*[，、；。]+/g, '$1');
    // 同一個字連打很多次：哈哈哈哈哈哈 → 哈哈哈哈
    s = s.replace(/([\u3400-\u9fff])\1{4,}/g, '$1$1$1$1');
    return s;
  }

  // 方括號的英文語氣標記、MiniMax 的 (laughs)、<#0.5#> 停頓：先收起來，整理完再放回去（不要被當成顏文字或數字改掉）
  var RX_KEEP = /<#[\d.]+#>|\[[A-Za-z][A-Za-z ,.'’\-]{0,48}\]|\((?:laughs|chuckle|coughs|clear-throat|groans|breath|pant|inhale|exhale|gasps|sniffs|sighs|snorts|burps|lip-smacking|humming|hissing|emm|sneezes)\)/gi;

  /** norm(text, { lang?, hans?, yao? })：給聲音唸的字 */
  function norm(text, o) {
    o = o || {};
    var s = String(text == null ? '' : text);
    if (!s.trim()) return '';
    var box = [];
    s = s.replace(/\[([^\[\]\n]{1,80})\]\((?:https?:\/\/|www\.)[^)\s]+\)/g, '$1');   // [字](網址) → 字（要在收起標記之前）
    s = s.replace(RX_KEEP, function (m) { box.push(m); return String.fromCharCode(0xE000 + box.length - 1); });   // 用私用區的字代替（裡面不能有數字）
    var zh = isZh(s, o.lang), hans = o.hans != null ? !!o.hans : isHans(s, o.lang), w = hans ? HANS : HANT;
    s = markdown(s.replace(/\r\n?/g, '\n'));
    s = s.replace(RX_URL, zh ? w.link : 'link');
    s = s.replace(/(^|[^A-Za-z])(?:lol|LOL|Lol|lmao|LMAO|rofl|ROFL)(?=$|[^A-Za-z])/g, '$1' + w.haha)
      .replace(/(^|[^A-Za-z])[hH]{3,}(?=$|[^A-Za-z])/g, '$1' + w.hahaha);
    s = s.replace(RX_EMO, '$1').replace(/(^|\s)[:;]3(?=\s|$)/g, '$1').replace(RX_EMOJI, '');
    if (zh) {
      var yao = o.yao != null ? !!o.yao : (hans && !/^zh[-_](?:TW|HK|MO|Hant)/i.test(String(o.lang || '')));
      s = numbers(s, w, { yao: yao });
      s = s.replace(RX_FACE, '').replace(/[（(]\s*[）)]/g, '');
      // 數字轉完之後的範圍：三月~五月、十點-十二點、週一~週五 → 三月到五月、十點到十二點、週一到週五
      s = s.replace(/((?:週|周|星期|禮拜|礼拜)?[零一二三四五六七八九十百千萬万億亿兩两日天][點点分月號号日歲岁年天個个半]?)\s*[~～〜\-–]\s*(?=(?:週|周|星期|禮拜|礼拜)?[零一二三四五六七八九十兩两日天])/g, '$1' + w.to);
      s = punct(s, w);
      // 換行：前面沒有標點就補一個句號（不然兩行會黏成一句）
      s = s.replace(/([^\s，。！？、；：…,.!?;:\n])[ \t]*\n+\s*/g, '$1。').replace(/\s*\n+\s*/g, '');
      s = breathe(s);
      s = s.replace(/[ \t]*([，。！？、；：…」』）])[ \t]*/g, '$1').replace(/([「『（])[ \t]+/g, '$1');
    } else {
      s = s.replace(/([!?.])\1{2,}/g, '$1').replace(/\s*\n+\s*/g, ' ');
    }
    s = s.replace(/[ \t　]{2,}/g, ' ').replace(/^[\s，、。；：,.;:！!？?]+/, '').trim();
    return box.length ? s.replace(/[\uE000-\uE0FF]/g, function (m) { return box[m.charCodeAt(0) - 0xE000] || ''; }) : s;
  }

  /** 太長要截斷時，截在句子結束的地方：先找句號問號，沒有再找逗號，都沒有才硬切 */
  function cut(text, max) {
    var s = String(text == null ? '' : text);
    max = max || 600;
    // A Unicode code point spans at most two UTF-16 units. On a long
    // text, never allocate an array for the entire remaining chapter.
    if (s.length <= max || (s.length <= max * 2 && Array.from && Array.from(s).length <= max)) return s;
    var head = s.slice(0, max), i = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'), head.lastIndexOf('…'), head.lastIndexOf('\n'),
      head.search(/[.!?](?=\s[^.!?]*$)/));
    if (i < max * 0.5) i = Math.max(i, head.lastIndexOf('，'), head.lastIndexOf('；'), head.lastIndexOf('、'));
    if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1);
    return i >= max * 0.3 ? head.slice(0, i + 1) : head;
  }

  // ---------- 系統朗讀：挑聲音 ----------
  function tagOf(lang) {   // 'zh-TW' → { base:'zh', reg:'TW', yue:false }
    var l = String(lang || '').replace(/_/g, '-'), low = l.toLowerCase(), p = low.split('-');
    var base = p[0] === 'cmn' ? 'zh' : p[0] === 'yue' ? 'zh' : p[0];
    var reg = '';
    for (var i = 1; i < p.length; i++) { if (/^[a-z]{2}$/.test(p[i])) reg = p[i].toUpperCase(); else if (p[i] === 'hant' && !reg) reg = 'TW'; else if (p[i] === 'hans' && !reg) reg = 'CN'; }
    var yue = p[0] === 'yue' || /yue|cantonese|粵|粤/.test(low) || (base === 'zh' && (reg === 'HK' || reg === 'MO'));
    return { base: base, reg: reg, yue: yue };
  }
  var NOVELTY = /^(?:albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred|junior|kathy|ralph)\b/i;
  var MALE = /\b(?:li-?mu|han|kangkang|zhiwei|danny|yunjhe|yunxi|yunjian|yunyang|yunxia|yunfeng|yunhao|yunze|yunye|yunyi|wanlung|aasing)\b|(?:^|[^e])male\b|男/i;
  var FEMALE = /\b(?:tingting|ting-ting|meijia|mei-jia|sinji|sin-ji|yu-?shu|lili|lilian|shasha|lanlan|panpan|huihui|yaoyao|hanhan|yating|tracy|hsiaochen|hsiaoyu|xiaoxiao|xiaoyi|xiaobei|xiaoni|xiaochen|xiaohan|xiaomeng|xiaomo|xiaoqiu|xiaorui|xiaoshuang|xiaoxuan|xiaoyan|xiaoyou|xiaozhen|hiugaai|hiumaan)\b|female|女/i;
  function voiceGender(v) {
    var n = String((v && v.name) || '') + ' ' + String((v && v.voiceURI) || '');
    if (FEMALE.test(n)) return 'f';
    if (MALE.test(n)) return 'm';
    return '';
  }
  /** 角色的性別：'m'／'f'／''（看 data.gender，和唱歌那邊同一套） */
  function genderOf(who) {
    if (!who) return '';
    if (who === 'm' || who === 'f') return who;
    var d = who.data || who, g = String(typeof who === 'string' ? who : d.gender || who.gender || '').trim();   // 也收直接給的「男」「女」
    if (/^(?:f|female|woman|girl)\b|女/i.test(g)) return 'f';
    if (/^(?:m|male|man|boy)\b|男/i.test(g)) return 'm';
    return '';
  }
  function score(v, want, o) {
    var t = tagOf(v.lang), s = 0;
    if (t.base !== want.base) return -1e9;
    if (want.base === 'zh') {
      if (t.yue !== want.yue) s += 5;                   // 國語台詞交給粵語聲音（或反過來）：只有沒得選時才用
      else if (t.reg && t.reg === want.reg) s += 100;
      else s += 60;                                     // 台灣國語／大陸普通話互換
    } else s += t.reg && t.reg === want.reg ? 100 : 70;
    var n = (String(v.name || '') + ' ' + String(v.voiceURI || '')).toLowerCase();
    if (/premium|優化|优化|高品質|高品质/.test(n)) s += 30;
    else if (/enhanced|增強|增强|加強|加强/.test(n)) s += 24;
    if (/natural|neural|自然/.test(n)) s += 28;
    if (/siri/.test(n)) s += 14;
    if (/compact|eloquence/.test(n) || NOVELTY.test(String(v.name || ''))) s -= 40;
    if (/microsoft/.test(n) && !/natural|online/.test(n)) s -= 6;   // Windows 舊式桌面聲音（Hanhan、Huihui…）比較機械
    if (/google/.test(n)) s -= 8;   // Chrome 的線上聲音：長一點的句子常常唸到一半停掉，有別的選擇就不用
    var g = voiceGender(v);
    if (o.gender && g) s += g === o.gender ? 30 : -12;
    if (v['default']) s += 2;
    return s;
  }
  /** 想要的語言：沒寫地區的中文看字是繁體還是簡體 */
  function wantOf(lang, text) {
    var t = tagOf(lang || 'zh-TW');
    if (t.base === 'zh' && !t.reg && !t.yue) t.reg = isHans(text, lang) ? 'CN' : 'TW';
    return t;
  }
  /** pick(voices, lang, { gender?, text? }) → 最好的聲音或 null（沒有同語言的就 null，交給瀏覽器預設） */
  function pick(voices, lang, o) {
    o = o || {};
    var list = voices || [], want = wantOf(lang, o.text), best = null, bs = -1e9;
    for (var i = 0; i < list.length; i++) {
      var v = list[i]; if (!v) continue;
      var sc = score(v, want, { gender: genderOf(o.gender || o.who) });
      if (sc > bs) { bs = sc; best = v; }
    }
    return bs > -1e8 ? best : null;
  }
  function listOf(o, u) {
    if (o.voices && o.voices.length) return o.voices;
    try { var w = o.win || (typeof window !== 'undefined' ? window : null), S = w && w.speechSynthesis; return (S && S.getVoices && S.getVoices()) || []; } catch (e) { return []; }
  }
  /** fit(u, { who?, voices?, win?, pick? })：系統朗讀開口前呼叫（u 是 SpeechSynthesisUtterance） */
  function fit(u, o) {
    o = o || {};
    if (!u || u.volume === 0) return u;
    try {
      if (typeof u.text === 'string') { var t = norm(u.text, { lang: u.lang }); if (t && t !== u.text) u.text = t; }   // 整句清完沒字：照原樣（空的一句有的平台不回報唸完）
      if (o.pick === false || u.voice) return u;
      var v = pick(listOf(o, u), u.lang || 'zh-TW', { who: o.who, text: u.text });
      if (!v) return u;
      u.voice = v;
      if (!u.lang) u.lang = v.lang;
      // 挑到跟角色同性別的聲音：原本為了「用女聲扮男聲」壓低（或反過來拉高）的音調收回大半，不然會低得不自然
      var cg = genderOf(o.who), vg = voiceGender(v), p = +u.pitch || 1;
      if (cg && vg === cg && ((cg === 'm' && p < 1) || (cg === 'f' && p > 1))) u.pitch = Math.round((1 + (p - 1) * 0.35) * 100) / 100;
    } catch (e) { /* 略過：照原本的設定唸 */ }
    return u;
  }

  return { version: VERSION, norm: norm, cut: cut, pick: pick, fit: fit, isZh: isZh, isHans: isHans, gender: genderOf, voiceGender: voiceGender,
    _test: { cardinal: function (n, h) { return cardinal(String(n), h ? HANS : HANT); }, digits: digits, tagOf: tagOf } };
});
