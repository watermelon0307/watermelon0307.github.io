/* 餘溫 WARMTH OS · 劇本格式、上傳前的檢查、官方範例劇本（os/script-card.js）
 *
 * 劇本（card）：
 *   { v, title, tagline, intro, cover, hue, genre, tags[], modes[status|endings|free], romance,
 *     world, you（玩家扮演誰）, youAsk（開始前讓玩家寫自己的名字與設定）, cast[{ name, age, role, desc }],
 *     opening（開場，原文照放）, first[]（開場後的建議行動）, rules（給說書人的規則與文風）, len（short|mid|long）,
 *     stats[{ name, init, min, max, desc }], endings[{ name, cond }], tips[], hans（劇本用簡體字寫：說書人也用簡體） }
 *
 * WarmthScript.blank() / norm(card) / rate(card) / check(card, meta) / LIMITS / GENRES / REPORTS / SAMPLES / cover(card)
 * 官方範例（SAMPLES）可以多帶：code（劇本編號，例如 C008）、sku＋price（付費劇本：商城商品編號與人民幣價格，永久解鎖；價格以後端 llm 的 ITEMS 為準）、
 *   secret（只給說書人看的幕後設定：真相、角色的隱藏身分。劇本詳情頁不顯示；norm 不處理，只有官方劇本有）。
 *   pack: true（付費劇本）：secret、rules、opening、first、結局條件不放在這裡（公開網站會放出整個倉庫，沒買的人也讀得到），
 *   放在後端的 warmth_paid_content，買了才由 llm 的 GET /content 下載（os/scripts.js 的 loadPack）。這裡只留詳情頁要顯示的封面、簡介、世界觀、角色、狀態欄、結局名稱。
 * 分級規則（docs/script-library.md）：劇本庫的公開文字是全年齡的（露骨字詞不能上傳）；戀愛向和成人向（adult）的劇本，登場角色都要填 18 歲以上、沒有看起來像未成年的。
 * 成人向只改變說書人能寫什麼（給確認滿 18 的玩家）；強迫、下藥這類非自願的情慾情境，任何劇本都不能寫。
 */
(function (root) {
  'use strict';
  var LIMITS = { title: 40, tagline: 80, intro: 600, world: 1200, you: 300, castN: 6, castName: 20, castAge: 10, castRole: 30, castDesc: 300,
    opening: 1200, firstN: 3, first: 30, rules: 1500, statN: 6, statName: 8, statDesc: 60, endN: 8, endName: 20, endCond: 200, tipN: 5, tip: 80,
    tagN: 8, tag: 12, note: 300, fan: 80, author: 20, coverChars: 220000 };
  var GENRES = [['daily', '日常', '☕'], ['romance', '戀愛', '♡'], ['mystery', '懸疑', '?'], ['fantasy', '奇幻', '✦'], ['scifi', '科幻', '◎'], ['ancient', '古風', '扇'], ['horror', '驚悚', '☾'], ['comedy', '喜劇', '!']];
  var REPORTS = [['minor', '涉及未成年人的不當內容'], ['sexual', '色情、露骨'], ['real_person', '冒用或影射真人'], ['copyright', '抄襲、侵權'], ['hate', '仇恨、歧視、霸凌'], ['spam', '廣告、洗版'], ['other', '其他']];
  var LEN = [['short', '短', 200, 'daily'], ['mid', '中', 400, 'detailed'], ['long', '長', 700, 'immersive']];

  function clip(s, n) { return Array.from(String(s == null ? '' : s).replace(/\r/g, '')).slice(0, n).join('').trim(); }
  function num(v, d) { var n = Number(v); return isFinite(n) ? Math.round(n) : d; }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,4}/); return m ? Number(m[0]) : null; }

  function blank() {
    return { v: 1, title: '', tagline: '', intro: '', cover: '', hue: Math.floor(Math.random() * 360), genre: 'daily', tags: [], modes: ['free'], romance: false, adult: false,
      world: '', you: '', youAsk: true, cast: [{ name: '', age: '', role: '', desc: '' }], opening: '', first: [], rules: '', len: 'mid',
      stats: [], endings: [], tips: [], hans: false };
  }
  // 封面只收整段都是 base64 的圖片（跟資料庫的檢查一樣）：只檢查開頭的話，匯入的檔案可以在後面接引號、跑出 style 屬性
  var COVER_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+\/=]+$/;
  function okCover(v) { v = String(v || ''); return v.length <= LIMITS.coverChars && COVER_RE.test(v); }
  // 從表單、匯入的檔案、資料庫來的都過一次：只留認得的欄位、截長度、補預設值
  function norm(c) {
    c = c && typeof c === 'object' ? c : {};
    var o = blank();
    o.title = clip(c.title, LIMITS.title); o.tagline = clip(c.tagline, LIMITS.tagline); o.intro = clip(c.intro, LIMITS.intro);
    o.cover = okCover(c.cover) ? String(c.cover) : '';
    o.hue = num(c.hue, o.hue) % 360;
    o.genre = GENRES.some(function (g) { return g[0] === c.genre; }) ? c.genre : 'daily';
    o.tags = (Array.isArray(c.tags) ? c.tags : []).map(function (t) { return clip(t, LIMITS.tag); }).filter(Boolean).slice(0, LIMITS.tagN);
    o.world = clip(c.world, LIMITS.world); o.you = clip(c.you, LIMITS.you); o.youAsk = c.youAsk !== false;
    o.cast = (Array.isArray(c.cast) ? c.cast : []).map(function (x) { x = x || {}; return { name: clip(x.name, LIMITS.castName), age: clip(x.age, LIMITS.castAge), role: clip(x.role, LIMITS.castRole), desc: clip(x.desc, LIMITS.castDesc) }; })
      .filter(function (x) { return x.name || x.desc; }).slice(0, LIMITS.castN);
    o.opening = clip(c.opening, LIMITS.opening);
    o.first = (Array.isArray(c.first) ? c.first : []).map(function (t) { return clip(t, LIMITS.first); }).filter(Boolean).slice(0, LIMITS.firstN);
    o.rules = clip(c.rules, LIMITS.rules);
    o.len = LEN.some(function (l) { return l[0] === c.len; }) ? c.len : 'mid';
    o.stats = (Array.isArray(c.stats) ? c.stats : []).map(function (s) {
      s = s || {}; var mn = num(s.min, 0), mx = num(s.max, 100); if (mx <= mn) mx = mn + 1;
      return { name: clip(s.name, LIMITS.statName), init: Math.max(mn, Math.min(mx, num(s.init, mn))), min: mn, max: mx, desc: clip(s.desc, LIMITS.statDesc) };
    }).filter(function (s) { return s.name; }).slice(0, LIMITS.statN);
    o.endings = (Array.isArray(c.endings) ? c.endings : []).map(function (e) { e = e || {}; return { name: clip(e.name, LIMITS.endName), cond: clip(e.cond, LIMITS.endCond) }; }).filter(function (e) { return e.name; }).slice(0, LIMITS.endN);
    o.tips = (Array.isArray(c.tips) ? c.tips : []).map(function (t) { return clip(t, LIMITS.tip); }).filter(Boolean).slice(0, LIMITS.tipN);
    // 成人向（18+）一定也是戀愛向：一樣要所有登場角色都填 18 歲以上，玩家一樣要確認滿 18
    o.adult = !!c.adult;
    o.hans = c.hans === true;
    o.romance = !!c.romance || o.genre === 'romance' || o.adult;
    o.modes = ['free'].concat(o.stats.length ? ['status'] : [], o.endings.length ? ['endings'] : []);
    return o;
  }

  // ---------- 分級 ----------
  var MINOR_RE = /未成年|國中生|國小生|初中生|高中生|中學生|小學生|國[一二三]生|高[一二三]生|蘿莉|正太|loli|shota/i, MINOR_JK = /\b(JK|JC|JS)\b/;
  var MINOR_AGE_RE = /(外表|看起來|看上去|外貌|身體|心智|心理)[^，。,.]{0,6}(\d{1,2})\s*[歲岁]/;
  function castMinor(x) {
    var n = ageNum(x.age); if (n !== null && n < 18) return true;
    var t = [x.age, x.role, x.desc].join(' ');
    if (MINOR_RE.test(t) || MINOR_JK.test(t)) return true;
    var m = MINOR_AGE_RE.exec(t); return !!(m && Number(m[2]) < 18);
  }
  // 能不能上傳／戀愛向能不能成立
  function rate(c) {
    c = norm(c);
    var r = { ok: true, msg: '', romance: c.romance, minorLike: c.cast.some(castMinor), noAge: [] };
    if (!c.title) return Object.assign(r, { ok: false, msg: '劇本要有名字' });
    if (!c.intro) return Object.assign(r, { ok: false, msg: '要寫劇情簡介，大家才知道這是什麼故事' });
    if (!c.opening) return Object.assign(r, { ok: false, msg: '要寫開場：玩家按下開始時看到的第一段' });
    if (c.romance) {
      var minor = c.cast.filter(castMinor), noAge = c.cast.filter(function (x) { return ageNum(x.age) === null; });
      if (minor.length) return Object.assign(r, { ok: false, msg: '這是戀愛向的劇本，但「' + minor.map(function (x) { return x.name || '未命名'; }).join('、') + '」未滿 18 歲或看起來像未成年。戀愛向的劇本，登場角色都要是成年人：請改年齡、設定，或把類型改成不是戀愛的。' });
      if (noAge.length) return Object.assign(r, { ok: false, msg: '這是戀愛向的劇本，「' + noAge.map(function (x) { return x.name || '未命名'; }).join('、') + '」沒有填年齡。戀愛向的劇本，登場角色都要填 18 歲以上的年齡。', noAge: noAge.map(function (x) { return x.name; }) });
    }
    return r;
  }
  // 公開文字檢查：成人字詞、網址、聯絡方式（用角色卡同一套字典：os/char-card.js）。回傳 [{ label, why }]
  function check(c, meta) {
    c = norm(c); meta = meta || {};
    var d = { '一句話': c.tagline, '劇情簡介': c.intro, '世界觀': c.world, '玩家身分': c.you, '開場': c.opening, '開場的建議行動': c.first.join(' '), '說書規則': c.rules, '標籤': c.tags.join(' '), '遊玩建議': c.tips.join(' '),
      '登場角色': c.cast.map(function (x) { return [x.name, x.age, x.role, x.desc].join(' '); }).join(' '),
      '狀態欄': c.stats.map(function (s) { return s.name + ' ' + s.desc; }).join(' '), '結局': c.endings.map(function (e) { return e.name + ' ' + e.cond; }).join(' ') };
    var WC = root.WarmthCard, out = [];
    if (WC && WC.checkText) out = WC.checkText({ name: c.title, data: d }, { note: meta.note, fanNote: meta.fanNote }) || [];
    // 劇本特有的：強迫、藥物控制這類情境不能包裝成情慾玩法
    var FORCE = /(強制|強迫|被迫)[^，。,.]{0,6}(發情|情慾|慾望|性)|發情|催情|春藥|調教/;
    Object.keys(d).concat(['名字']).forEach(function (k) { var s = k === '名字' ? c.title : d[k]; if (s && FORCE.test(s) && !out.some(function (x) { return x.label === k; })) out.push({ field: k, label: k, why: '有強迫或藥物控制的情慾情境' }); });
    return out;
  }

  // 沒有封面圖時畫的封面：依 hue 與類型
  function cover(c) {
    var h = num(c && c.hue, 220), g = GENRES.filter(function (x) { return x[0] === (c && c.genre); })[0] || GENRES[0];
    // 用單引號：這個值會放進 style="…"（雙引號）裡，以前的 url("…") 會把屬性提早關掉，封面圖從來沒顯示出來
    if (c && okCover(c.cover)) return { bg: "url('" + c.cover + "') center / cover no-repeat", glyph: '' };
    return { bg: 'radial-gradient(120% 90% at 18% 8%, hsl(' + h + ' 70% 62% / .75), transparent 62%), radial-gradient(90% 80% at 92% 100%, hsl(' + ((h + 50) % 360) + ' 60% 40% / .8), transparent 70%), linear-gradient(160deg, hsl(' + h + ' 38% 16%), hsl(' + ((h + 30) % 360) + ' 42% 9%))', glyph: g[2] };
  }

  // ---------- 官方範例劇本（原創，全年齡） ----------
  var SAMPLES = [
    { id: 'harbor', author: '餘溫官方', plays: 0, card: norm({
      title: '霧港失物招領處', tagline: '每一件失物，都還記得把它弄丟的那一晚。', genre: 'mystery', hue: 205, tags: ['懸疑', '治癒', '夜班', '多結局'],
      intro: '你在霧港渡輪站的失物招領處上第一天夜班。這裡的規矩只有一條：東西要還給「真正的主人」。凌晨一點，一位女人來領一只停在 3:17 的懷錶——她說，那是她二十年前弄丟的。可是登記簿上，這只錶是昨天才被撿到的。',
      world: '霧港是一座常年起霧的港城。最後一班渡輪 0:40 開走後，港口只剩燈塔、值班室，和一間開到天亮的失物招領處。據說霧濃的晚上，失物會「回來找人」。故事寫實，帶一點說不清的奇異，不會有怪物。',
      you: '剛到失物招領處上夜班的新人。名字、年紀、為什麼來做這份工作，由你決定。',
      cast: [
        { name: '老周', age: '63', role: '失物招領處處長，退休的渡輪船長', desc: '話少、記性好得嚇人，每件失物都記得是哪一班船撿到的。對新人嘴上嚴格，其實會偷偷把熱茶放在你桌上。他知道一些關於那只懷錶的事，但不會主動說。' },
        { name: '林霜', age: '41', role: '來領懷錶的女人', desc: '冷靜、有禮貌，穿著不合季節的薄外套。她能準確說出錶背的刻字，卻說不出自己這二十年住在哪裡。她不是壞人，只是在找一個答案。' },
        { name: '小滿', age: '24', role: '夜班清潔員', desc: '話很多、膽子很小，八卦全港口的事。愛講鬼故事，講完自己最怕。是你最好的情報來源，也最常幫倒忙。' }
      ],
      opening: '0:52。最後一班渡輪的汽笛聲剛被霧吞掉。\n\n失物招領處的日光燈嗡嗡響，老周把一本磨破的登記簿推到你面前：「今晚你顧櫃台。記住，東西只還給真正的主人。」說完他就進了後面的倉庫。\n\n1:03，門上的風鈴響了。\n\n一個穿著薄外套的女人站在霧裡，髮梢還滴著水。「你好，」她說，「我來領一只懷錶。銀色的，錶背刻著『給 S，願你準時回家』。它停在三點十七分。」\n\n你翻開登記簿。最新一筆寫著：銀色懷錶，停在 3:17，昨日 23:40 於二號碼頭撿獲。\n\n她看著你，又補了一句：「我是二十年前弄丟它的。」',
      first: ['請她出示能證明身分的東西', '先去倉庫找老周商量', '問她二十年前發生了什麼'],
      rules: '節奏慢一點，重視氣氛與細節（霧、燈、聲音）。線索要具體、前後一致，不要突然冒出超自然的解釋；奇異感來自巧合與人心。林霜的真相：她二十年前在渡輪事故當晚和家人走散，錶是母親給的；她這些年一直在等一句「歡迎回家」。不要一開始就揭露。',
      len: 'mid',
      stats: [
        { name: '線索', init: 0, min: 0, max: 10, desc: '關於懷錶與那一晚的線索' },
        { name: '林霜的信任', init: 20, min: 0, max: 100, desc: '她願意對你說多少' },
        { name: '夜色', init: 6, min: 0, max: 6, desc: '離天亮還有幾個小時；天亮霧散，她就會離開' }
      ],
      endings: [
        { name: '物歸原主', cond: '線索 8 以上、林霜的信任 70 以上，你把錶還給她並說出她真正想聽的那句話' },
        { name: '霧散之前', cond: '夜色歸 0 時線索不足，她帶著疑問離開，只留下一張字條' },
        { name: '沉默的錶', cond: '你拒絕歸還，或用欺騙的方式打發她' },
        { name: '留在港口的人', cond: '你發現老周與那場事故的關係，三個人一起把事情說開' }
      ],
      tips: ['登記簿、倉庫、碼頭都可以調查，具體寫你要看哪裡、問什麼。', '小滿知道很多傳言，但不一定是真的。', '每個行動會花時間，注意「夜色」。']
    }) },
    { id: 'lasttrain', author: '餘溫官方', plays: 0, card: norm({
      title: '末班車第七站', tagline: '23:47 的末班車，你已經坐了第十一次。', genre: 'scifi', hue: 255, tags: ['時間循環', '科幻', '解謎', '狀態欄'],
      intro: '你在末班車上醒來，手機顯示 23:47。列車會在第七站「白沙」之後駛進一條不存在的隧道，然後一切重來。車廂裡的乘客每次都一樣，只有你記得。要怎麼讓列車在第七站停下來？',
      world: '近未來的城市環狀線。列車是無人駕駛，只有一位維修員偶爾巡車。循環的原因與一場被系統抹掉的事故有關。科幻但不硬核，重點是人：每位乘客都有一件今晚沒說出口的事。',
      you: '一個普通的通勤族，記得每一次循環。名字和職業由你決定。',
      cast: [
        { name: 'K', age: '35', role: '列車維修員', desc: '穿灰色連身工作服，總在第三節車廂修一個不會亮的燈。說話像在背說明書，偶爾會說出只有循環者才知道的事。' },
        { name: '夏橙', age: '22', role: '戴耳機的大學生', desc: '抱著畫板，在每一次循環的同一秒睡著。她畫的東西每次都不一樣——好像在記錄什麼。' },
        { name: '老陳', age: '58', role: '拎著保溫壺的大叔', desc: '要去醫院看剛出生的孫子。很健談，會把熱茶分給任何人。他是最不該困在這班車上的人。' }
      ],
      opening: '叮——\n\n「下一站，第一站，港灣。」\n\n你在晃動的車廂裡睜開眼。手機螢幕亮著：23:47。和上一次一樣，和上上次也一樣。\n\n對面的大學生正把耳機塞進耳朵，畫板滑到膝上；拎保溫壺的大叔朝你點點頭，笑得很開心：「年輕人，這麼晚才下班啊？」\n\n第三節車廂傳來規律的敲打聲。車窗外的城市燈光往後流，你知道再過六站，它們會一盞一盞熄掉。\n\n這是第十一次。',
      first: ['去第三節車廂找維修員', '偷看大學生的畫板', '跟大叔聊他要去哪裡'],
      rules: '每次循環在第七站之後重來；玩家可以利用上一輪得到的資訊。乘客不記得循環，除非玩家找到讓他們相信的方法。真相要靠多輪拼湊，不要一輪就全部說完。氣氛安靜、帶點溫柔與緊張。',
      len: 'mid',
      stats: [
        { name: '循環', init: 11, min: 1, max: 30, desc: '這是第幾次' },
        { name: '真相碎片', init: 0, min: 0, max: 6, desc: '湊齊就知道列車為什麼停不下來' },
        { name: '理智', init: 80, min: 0, max: 100, desc: '太低時你開始分不清哪一輪是哪一輪' }
      ],
      endings: [
        { name: '列車停靠白沙', cond: '真相碎片 6，並讓三位乘客都在第七站前做出選擇' },
        { name: '你也睡著了', cond: '理智歸 0' },
        { name: '最後一位乘客', cond: '你選擇留下來，讓其他人下車' }
      ],
      tips: ['同一個問題，換一個時間點問，答案會不同。', '可以寫「我直接回到上一輪的某個時刻」來推進。']
    }) },
    { id: 'magicshop', author: '餘溫官方', plays: 0, card: norm({
      title: '魔法道具店今天也很忙', tagline: '新店員守則第一條：不要讓掃把自己去送貨。', genre: 'comedy', hue: 32, tags: ['奇幻', '喜劇', '經營', '多結局'],
      intro: '你被雇到王都巷尾的「月桂魔法道具店」當店員。店長是個天才但很懶的魔女，貨架上每一件道具都有一點小毛病，客人也一個比一個難搞。撐過七天試用期，你就能拿到正式店員的徽章——前提是店還在。',
      world: '劍與魔法的王都，冒險者公會、騎士團、魔法學會都在城裡。魔法道具很常見，但便宜的那種常常不太聽話。輕鬆好笑的日常冒險，不會有人真的受重傷。',
      you: '新來的店員。會不會魔法、從哪裡來、為什麼需要這份工作，由你決定。',
      cast: [
        { name: '艾琳', age: '28', role: '店長，魔女', desc: '做道具的天才，管店的白痴。一天睡十四小時，醒著的時候在研究「讓咖啡自己泡好」的魔法。對你很信任，信任到把所有麻煩都丟給你。' },
        { name: '布魯', age: '', role: '會說話的掃把', desc: '自稱店裡資歷最深的員工。毒舌、愛面子、很想被誇獎。會偷偷幫你，但絕不承認。' },
        { name: '葛倫', age: '31', role: '騎士團副團長，常客', desc: '一本正經、不擅長拒絕人。每次都來退貨，每次都被說服買更多。' }
      ],
      opening: '試用期第一天，早上八點。\n\n「月桂魔法道具店」的門牌歪了一半。你推開門，迎接你的是一把掃把——它正自己在掃地，掃得很用力，還在抱怨。\n\n「又是新人？上一個撐了三天。」掃把停下來打量你，「我是布魯。店長還在睡，別叫她，會被變成青蛙。」\n\n二樓傳來一聲巨響，接著是店長艾琳含糊的聲音：「……新店員嗎？櫃台下面有圍裙……今天有一筆大訂單……騎士團要的……我、我再睡五分鐘……」\n\n門鈴響了。穿著全套盔甲的騎士站在門口，手裡拎著一個正在冒紫煙的盒子。\n\n「我要退貨。」他說。',
      first: ['先問騎士盒子裡是什麼', '衝上二樓叫醒店長', '請布魯告訴你大訂單的內容'],
      rules: '喜劇節奏：每一段至少一個好笑的意外或吐槽，但要接得住玩家的行動。道具的毛病要有創意又合理。每天結束時簡短結算營業額。七天後試用期結束。',
      len: 'mid',
      stats: [
        { name: '營業額', init: 0, min: 0, max: 9999, desc: '金幣' },
        { name: '店長的信任', init: 30, min: 0, max: 100, desc: '艾琳有多放心把店交給你' },
        { name: '混亂', init: 10, min: 0, max: 100, desc: '店裡的混亂程度，100 就……爆了' },
        { name: '天數', init: 1, min: 1, max: 7, desc: '試用期第幾天' }
      ],
      endings: [
        { name: '年度最佳店員', cond: '第七天結束時營業額 3000 以上、店長的信任 80 以上' },
        { name: '店被炸飛了', cond: '混亂達到 100' },
        { name: '我才是店長', cond: '店長的信任 100，艾琳決定把店交給你，自己去旅行' },
        { name: '布魯的徒弟', cond: '你跟布魯的關係好到它願意教你掃把的祕密' }
      ],
      tips: ['道具可以拿來解決客人的麻煩，也可能製造更多麻煩。', '狀態欄的「混亂」漲太快就收斂一點。']
    }) },
    // C008 白兔遊樂園（2026-12-08）：大型付費劇本，¥28／14,000 虹幣永久解鎖（商城 sku script-whiterabbit）。內容照使用者要求用簡體字。
    // 2026-12-09（審計 H3）：幕後設定、說書規則、開場、結局條件搬到後端（warmth_paid_content），這裡只剩詳情頁看得到的部分。
    // 後端的內容由「後端部署 → paid_content: seed」從 commit aa61f93 讀出來寫入；要改內容用營運的 POST /admin/content。
    // 原企劃有 14 種結局、10 位 NPC：劇本格式最多 8 個結局、6 位角色，所以這裡收 8 個結局；另外 4 位 NPC 寫在世界觀與 secret 裡，其餘 6 種結局之後開放。
    { id: 'whiterabbit', code: 'C008', author: '餘溫官方', sku: 'script-whiterabbit', price: 28, plays: 0, pack: true, card: norm({"title": "白兔游乐园", "tagline": "请在闭园以前，确认自己仍然是自己。", "genre": "horror", "hue": 345, "len": "long", "youAsk": true, "tags": ["暗黑童话", "心理悬疑", "规则怪谈", "梦核", "异常副本", "多重结局", "Meta叙事", "大型剧本"], "intro": "一座停业十八年的游乐园，在某个没有月亮的夜晚突然重新开放。没有宣传、没有开幕仪式，也没有人知道是谁重新启动了园内的设施。所有游乐设施免费乘坐，糖果屋无限供应甜点，工作人员都戴着一模一样的白兔面具。\n\n售票员递给你一张泛黄的门票，背面印着一段只有你自己知道的童年记忆——而那段记忆，正一点一点从你的脑海里消失。旋转木马上坐着没有影子的人偶，摩天轮最高处看得见十八年前的天空，镜子迷宫里的倒影总是比你慢上一秒。\n\n每位游客都收到一本《白兔游乐园欢乐指南》，最后一页只有一句话：「请在闭园以前，确认自己仍然是自己。」\n\n大型剧本：32 章主线、8 大异常区域、8 个可收集的结局。AI 说书人陪你自由探索、解谜，识破游园守则里的谎言，找出那条从未出现在地图上的出口。", "world": "白兔游乐园以「保存童年回忆」为主题，十八年前突然停业，如今在深夜 23:47 毫无预兆地重新亮灯。园区不是线性的：从中央广场可以自由选择已开放的设施，完成一个区域就得到一枚纪念印章；前六座设施都开放之后，地下控制室与白兔花园才会逐步解锁。部分道路会随剧情与记忆状态改变。\n\n八大区域：永不停歇的旋转木马／停在十八年前的摩天轮／镜子里的另一个我／不需要观众的人偶剧场／吃掉回忆的糖果屋／只卖回程票的售票处／不存在的地下控制室／白兔花园与最后一班列车。\n\n游园手册的十二条守则（有些是早期工作人员留下的提示，有些是谎言，要靠证据判断）：\n1. 本园所有游乐设施皆免费，请妥善保管您的入场门票。\n2. 工作人员均佩戴白兔面具。佩戴黑兔面具者不属于本园。\n3. 旋转木马共有十二匹木马。如果看见第十三匹，请记录牠的名字。\n4. 摩天轮内所看见的景象不一定属于现在。\n5. 镜子迷宫中的倒影没有义务模仿您。\n6. 人偶剧场不接受临时更换演员，除非原本的演员并不存在。\n7. 糖果屋提供的甜点均附有记忆标签，请确认标签上的姓名。\n8. 售票处只贩售已经使用过的门票。\n9. 如果广播突然念出您的全名，请检查自己的门票。\n10. 本园没有地下控制室。\n11. 白兔花园的花朵只会在有人想起它们时盛开。\n12. 本园保证每一位游客都能顺利离开。\n\n园里还有人偶师维克多、糖果师梅洛、零号售票员、花园管理员芙洛拉。", "you": "编号 000048 的游客。你循着一封神秘邀请函来到白兔游乐园，门票背面印着一段你早已遗忘的童年记忆。名字、年纪、为什么会收到邀请函，由你决定。", "cast": [{"name": "洛比", "age": "", "role": "白兔园长・秩序管理者", "desc": "白色短发、红色眼眸，黑白条纹西装，戴着永远保持微笑的白兔面具，手持金色指挥杖。表面热情、彬彬有礼，常用欢迎词和游园广播里的句子说话；无法理解悲伤与快乐可以同时存在，也无法接受游乐园并不是所有人的归宿。「您不开心吗？奇怪……明明我已经把所有悲伤的记忆移除了。」"}, {"name": "尼克斯", "age": "", "role": "黑兔・违规工作人员", "desc": "黑色兔耳面具、深灰色制服、银色眼睛，随身带着一本写满错误编号的笔记本。冷淡、警觉，对游乐园的守则抱持怀疑；知道部分副本的异常原理，但不会直接替你解谜。「白兔说的话不一定是假的。真正可怕的是，他根本不知道什么叫作真话。」"}, {"name": "米米", "age": "", "role": "走失的孩子", "desc": "穿着黄色雨衣，抱着一只少了一颗钮扣的兔子玩偶。喜欢收集游乐园印章，记得每个游客第一次来到园区时的愿望，好像认识你。「你不记得我了吗？可是，我记得你以前最喜欢什么。」"}, {"name": "奥斯卡", "age": "", "role": "木马管理员", "desc": "穿着红色马戏团制服，随身带着一串没有标签的钥匙。每隔一段时间便重复相同的问候；记得所有木马的名字，唯独不记得自己的名字。「请问您是第一次乘坐吗？啊……这句话，我是不是已经问过了？」"}, {"name": "露娜", "age": "", "role": "观星员・摩天轮", "desc": "银蓝色长发、星星耳饰，制服上绣着十八个不同年份的日期。温和、理性，负责观察被封存的时间，能辨认真实记忆与系统生成的虚假记忆。「从最高的地方往下看，你就会明白，这里的天空从来没有改变过。」"}, {"name": "艾莉丝", "age": "", "role": "镜面少女・镜子迷宫", "desc": "左右不对称的发色，身上的衣服会随镜面变化。拥有许多不同版本的记忆，每个版本都认为自己才是真正的艾莉丝。「你怎么证明镜子外面的那个人，才是真正的你？」"}], "stats": [{"name": "记忆完整度", "init": 10, "min": 0, "max": 100, "desc": "寻回记忆碎片、修复童年回忆时增加；受到梦境干扰时降低"}, {"name": "真相探索度", "init": 0, "min": 0, "max": 100, "desc": "发现重要证据、破解谜题、揭露园区谎言时增加"}, {"name": "自我认知", "init": 100, "min": 0, "max": 100, "desc": "主角对自身身分的确认程度，受到错误记忆影响时降低"}, {"name": "异常侵蚀度", "init": 0, "min": 0, "max": 100, "desc": "遭遇异常事件或触发错误规则时增加，修复副本后降低"}, {"name": "世界稳定度", "init": 60, "min": 0, "max": 100, "desc": "修复设施、恢复原始规则时增加，梦境发生矛盾时降低"}, {"name": "纪念印章", "init": 0, "min": 0, "max": 8, "desc": "每完成一个主要异常副本获得一枚，不可重复取得"}], "endings": [{"name": "TE01｜白兔终于学会了告别"}, {"name": "HE01｜闭园之后"}, {"name": "HE02｜明天也会开园"}, {"name": "HE03｜一朵名叫童年的花"}, {"name": "NE01｜少了一张照片"}, {"name": "BE01｜完美的快乐"}, {"name": "BE02｜欢迎再次入园"}, {"name": "SE01｜不存在的第九区"}], "tips": ["白兔说的话不一定是真的，请仔细核对每一条规则。", "留意重复的对话、缺失的物品、时钟与背景音乐，它们可能是重要线索。", "不要忽略NPC的个人故事，部分隐藏结局需要完成跨章节支线。", "妥善保管门票、照片、纪念品与记忆碎片，某些道具会在后续副本派上用场。", "可以自由输入行动，不必局限于建议选项；重要抉择前记得存档。"], "hans": true}) }
  ];

  root.WarmthScript = { LIMITS: LIMITS, GENRES: GENRES, REPORTS: REPORTS, LEN: LEN, blank: blank, norm: norm, rate: rate, check: check, cover: cover, ageNum: ageNum, SAMPLES: SAMPLES };
})(typeof window !== 'undefined' ? window : this);
