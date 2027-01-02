/* 餘溫 WARMTH OS · 角色搜尋（ANGEL.NET 角色中心）· 資料層
 *
 * 把三個來源的角色整理成同一種「索引卡」：
 *   官方角色與二創角色（GET /api/officials）、你自己做的角色（GET /api/characters 裡 kind 是 custom／memorial）、
 *   社群角色（Supabase，char-lib.js 的 WarmthCharLib.list；沒開通就沒有，絕不放假資料）。
 * 每張索引卡都有：基本資料、性格標籤（作者寫的／系統從設定推測的分開標）、世界觀、與你的關係、劇情類型、聊天風格、
 * 互動行為、人格雷達（理性／幽默／同理／黏人／直率，0–100）、MBTI（作者寫的；沒寫就標「推測」）、完整度。
 *
 * 推測只用角色自己的設定文字與數值，不是心理測驗；畫面上一律標「系統推測」，跟作者確認的設定分開。
 * 這支檔案只有純函式（沒有 DOM），node 也能直接 require 來測（tools/hub-test）。
 *
 *   YWHubData.TAGS / TAG_CATS / WORLDS / RELS / STORIES / STYLES / TRAITS / DIMS / SPECIES / JOBS   分類樹
 *   YWHubData.norm(text)            正規化：簡體→繁體（常用字）、全形→半形、小寫、去空白
 *   YWHubData.fromOfficial(o) / fromMine(ch, conv) / fromCommunity(row)   → 索引卡
 *   YWHubData.tagInfo(k)           → { k, cat, syn }
 */
(function (root) {
  'use strict';

  // ---------- 簡體 → 繁體（搜尋常用字；不在表裡的字照原樣） ----------
  var S2T_PAIRS = '温溫娇嬌恋戀爱愛学學医醫师師乐樂队隊长長关關么麼们們会會说說话話气氣声聲欢歡样樣头頭发髮银銀猫貓龙龍灵靈侠俠剑劍宫宮将將军軍战戰游遊戏戲动動画畫书書设設计計业業员員总總监監级級职職场場园園敌敵竞競争爭对對亲親档檔仆僕认認识識网網邻鄰属屬时時间間机機赛賽废廢现現风風东東侦偵悬懸惊驚愈癒剧劇团團体體开開篇篇叙敘绪緒论論讨討语語音音赖賴独獨际際无無内內热熱懒懶洁潔虑慮稳穩静靜泼潑观觀众眾视視听聽贴貼宠寵护護罗羅欧歐韩韓国國华華湾灣门門阀閥贵貴杀殺狱獄厨廚摄攝骑騎恶惡兽獸鱼魚岁歲龄齡宝寶贝貝结結婚婚马馬挚摯份份类類别別种種双雙镜鏡红紅蓝藍绿綠个個帅帥软軟实實这這那那么麼还還没沒为為与與着著过過里裡后後点點面麵钟鐘丽麗梦夢怀懷忆憶记記忧憂伤傷愿願弃棄强強坚堅冲衝谁誰会會该該让讓认認觉覺选選择擇适適闹鬧笔筆练練级級边邊远遠近近难難简簡单單严嚴肃肅调調皮皮懂懂乖乖装裝萌萌傲傲腹腹黑黑病病三三吃吃货貨饭飯阳陽闪閃粘黏腻膩娱娛鸟鳥钢鋼琴琴弹彈唱唱嘴嘴毒毒舌舌冷冷淡淡';
  var S2T = {};
  for (var i = 0; i + 1 < S2T_PAIRS.length; i += 2) { var a = S2T_PAIRS.charAt(i), b = S2T_PAIRS.charAt(i + 1); if (a !== b) S2T[a] = b; }
  // 只比對表內的單一漢字，不為每個未轉換的字元建立新字串。
  var simpleChars = new RegExp('[' + Object.keys(S2T).join('') + ']', 'g');
  function traditional(ch) { return S2T[ch]; }
  function norm(t) {
    var s = String(t == null ? '' : t).replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).toLowerCase();
    return s.replace(simpleChars, traditional).replace(/\s+/g, ' ').trim();
  }
  function clip(t, n) { var a = Array.from(String(t == null ? '' : t).trim()); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }
  function uniq(a) { var o = [], seen = {}; (a || []).forEach(function (x) { x = String(x == null ? '' : x).trim(); if (x && !seen[x]) { seen[x] = 1; o.push(x); } }); return o; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,4}/); return m ? Number(m[0]) : null; }

  // ---------- 性格標籤（3.2 性格標籤資料庫：十二個大分類） ----------
  // syn：同義詞（也收簡體、英文、日文）；dim：從人格數值推測（{ d: 維度, min／max }）
  var TAG_CATS = [
    ['outer', '外在性格'], ['heart', '情感性格'], ['bond', '相處模式'], ['say', '表達方式'], ['social', '社交模式'], ['mind', '思考方式'],
    ['special', '特殊人格'], ['contrast', '反差特徵'], ['life', '生活習慣'], ['mood', '情緒特徵'], ['type', '系別與氣質'], ['age', '年齡氣質']
  ];
  var TAGS = [
    { k: '高冷', cat: 'outer', syn: ['冷淡', '高嶺之花', '冰山', '冷冰冰', 'cool'] },
    { k: '活潑', cat: 'outer', syn: ['活力', '元氣', '有活力', '熱鬧'] },
    { k: '開朗', cat: 'outer', syn: ['爽朗', '陽光', '樂天', '開心果', 'cheerful'] },
    { k: '沉穩', cat: 'outer', syn: ['穩重', '冷靜', '成熟', '可靠', '靠譜'] },
    { k: '慵懶', cat: 'outer', syn: ['懶散', '懶洋洋', '散漫', '隨性', '懶'] },
    { k: '溫柔', cat: 'heart', syn: ['溫和', '體貼', '溫潤', '溫暖', '柔和', 'gentle', '優しい'], dim: { d: 'empathy', min: 86 } },
    { k: '敏感', cat: 'heart', syn: ['細膩', '纖細', '容易受傷', '玻璃心', '敏銳'] },
    { k: '深情', cat: 'heart', syn: ['專一', '痴情', '長情', '念舊'] },
    { k: '冷漠', cat: 'heart', syn: ['疏離', '冷血', '不在乎'] },
    { k: '黏人', cat: 'bond', syn: ['愛撒嬌', '撒嬌', '黏', '黏黏', 'clingy'], dim: { d: 'clingy', min: 72 } },
    { k: '獨立', cat: 'bond', syn: ['獨來獨往', '獨行', '一個人', '自由'], dim: { d: 'clingy', max: 18 } },
    { k: '依賴', cat: 'bond', syn: ['依靠', '需要你'] },
    { k: '主動', cat: 'bond', syn: ['主動找', '主動聊天', '主動關心', '熱情'] },
    { k: '照顧型', cat: 'bond', syn: ['照顧', '餵食', '大哥哥', '大姐姐', '條列式關心', '關心', '保護', '守護', '護短'] },
    { k: '直球', cat: 'say', syn: ['直接', '坦率', '豪爽', '直率', '有話直說'], dim: { d: 'candor', min: 90 } },
    { k: '口是心非', cat: 'say', syn: ['口嫌體正直', '嘴硬', '嘴上嫌', '嘴上嫌棄', '刀子嘴', '嫌棄'] },
    { k: '含蓄', cat: 'say', syn: ['內斂', '不擅表達', '說不出口', '藏在行動裡', '默默'], dim: { d: 'candor', max: 30 } },
    { k: '毒舌', cat: 'say', syn: ['嘴利', '嘴毒', '吐槽', '損人', '刻薄'] },
    { k: '話癆', cat: 'say', syn: ['話多', '健談', '話很多', '碎碎念'] },
    { k: '寡言', cat: 'say', syn: ['話少', '沉默', '安靜', '只回一個字', '少話', '句號'] },
    { k: '社恐', cat: 'social', syn: ['怕生', '緊張', '害羞', '內向', 'shy'] },
    { k: '社牛', cat: 'social', syn: ['自來熟', '交際', '人緣好', '社交達人'] },
    { k: '慢熱', cat: 'social', syn: ['慢熟', '熟了以後', '熟了才'] },
    { k: '理性', cat: 'mind', syn: ['邏輯', '精準', '理智', '冷靜分析', 'rational'], dim: { d: 'rational', min: 88 } },
    { k: '感性', cat: 'mind', syn: ['浪漫', '感情豐富', '多愁善感'] },
    { k: '衝動', cat: 'mind', syn: ['急性子', '莽撞', '熱血'] },
    { k: '謹慎', cat: 'mind', syn: ['規矩', '一絲不苟', '小心', '規矩派', '完美主義'] },
    { k: '推理狂', cat: 'mind', syn: ['推理', '偵探', '解謎', '邏輯推理'] },
    { k: '腹黑', cat: 'special', syn: ['笑面虎', '扮豬吃老虎', '心機', '黑化'] },
    { k: '傲嬌', cat: 'special', syn: ['tsundere', 'ツンデレ', '口嫌'] },
    { k: '病嬌', cat: 'special', syn: ['yandere', 'ヤンデレ', '佔有慾', '偏執'] },
    { k: '三無', cat: 'special', syn: ['面癱', '無表情', '無口'] },
    { k: '天然呆', cat: 'special', syn: ['天然', '呆萌', '呆呆', '笨拙', '傻白甜'] },
    { k: '外冷內熱', cat: 'contrast', syn: ['冷面熱心', '外冷', '面冷心熱'] },
    { k: '外熱內冷', cat: 'contrast', syn: ['表面熱情', '笑得最大聲'] },
    { k: '反差萌', cat: 'contrast', syn: ['反差', 'gap萌'] },
    { k: '工作狂', cat: 'life', syn: ['加班', '熬夜工作', '拚命'] },
    { k: '潔癖', cat: 'life', syn: ['愛乾淨', '細節有潔癖'] },
    { k: '夜貓子', cat: 'life', syn: ['夜行性', '深夜', '熬夜', '失眠'] },
    { k: '美食家', cat: 'life', syn: ['料理', '吃貨', '白飯', '麵包', '甜點', '做飯'] },
    { k: '藝術家氣質', cat: 'life', syn: ['畫畫', '插畫', '攝影', '音樂', '審美'] },
    { k: '焦慮型', cat: 'mood', syn: ['焦慮', '怕被丟下', '不安', '沒有安全感', '焦慮型依戀', '患得患失'] },
    { k: '穩定型', cat: 'mood', syn: ['情緒穩定', '情緒很穩', '安全感'] },
    { k: '情緒化', cat: 'mood', syn: ['情緒起伏', '愛哭', '暴躁'] },
    { k: '幽默', cat: 'mood', syn: ['冷笑話', '搞笑', '好笑', '風趣', '冷幽默', 'funny'], dim: { d: 'humor', min: 86 } },
    { k: '犬系', cat: 'type', syn: ['忠犬', '狗狗', '小狗', '大狗狗', '汪'] },
    { k: '貓系', cat: 'type', syn: ['貓咪', '像貓'] },
    { k: '書呆子', cat: 'type', syn: ['書卷氣', '學者', '研究狂', '書蟲'] },
    { k: '紈褲', cat: 'type', syn: ['公子哥', '紈褲子弟', '世子'] },
    { k: '大叔', cat: 'age', syn: ['大叔', '叔叔', '成熟男人'] },
    { k: '御姐', cat: 'age', syn: ['姐姐', '大姐姐', '御姊'] },
    { k: '少年感', cat: 'age', syn: ['少年', '少年氣', '男孩'] },
    { k: '學長姐', cat: 'age', syn: ['學長', '學姊', '學姐', '前輩'] }
  ];
  var TAG_BY = {};
  TAGS.forEach(function (t) { TAG_BY[t.k] = t; });
  function tagInfo(k) { return TAG_BY[k] || { k: k, cat: 'other', syn: [] }; }

  // ---------- 世界觀（3.4） ----------
  var WORLDS = [
    { k: 'urban', zh: '現代都市', c: '#9FC4FF', kw: ['都市', '城市', '現代', '台北', '新霓市', '咖啡店', '便利商店'] },
    { k: 'campus', zh: '校園', c: '#B9E3FF', kw: ['校園', '學生會', '同校', '學長', '學姊', '學弟', '學妹', '社團', '大學', '高中', '戲劇社', '美術生', '學園', '學生'] },
    { k: 'office', zh: '職場世界', c: '#A8C8F0', kw: ['職場', '總監', '主管', '集團', '董事會', '事務所', '公司', '上司', '同事', '品牌案'] },
    { k: 'idol', zh: '娛樂圈', c: '#F6B8D0', kw: ['娛樂圈', '偶像', '樂團', '主唱', '演員', '名伶', '明星', '舞台', '歌手', '駐店'] },
    { k: 'rich', zh: '豪門世家', c: '#E8D3A2', kw: ['豪門', '世家', '王府', '世子', '財閥', '繼承人'] },
    { k: 'ancient', zh: '古風', c: '#E3C69A', kw: ['古風', '古代', '雲京', '雲州', '書院', '太醫', '將軍', '江湖', '王府', '修士'] },
    { k: 'xianxia', zh: '仙俠神話', c: '#F0D9A8', kw: ['仙俠', '修仙', '修士', '山神', '神明', '九尾', '白狐', '神社', '仙人'] },
    { k: 'fantasy', zh: '西方奇幻', c: '#C7B3F5', kw: ['奇幻', '精靈', '龍', '魔法', '魔物', '失物之館', '夢貘', '異世界'] },
    { k: 'scifi', zh: '科幻未來', c: '#7FE3E0', kw: ['科幻', '未來', '軌道站', '太空', '時間探員', '2189', '宇宙'] },
    { k: 'ai', zh: 'AI 未來世界', c: '#8EE3F0', kw: ['仿生人', 'ai', '機器人', '人工智慧', '程式', '裝置裡'] },
    { k: 'cyber', zh: '賽博朋克', c: '#8FA8FF', kw: ['賽博', '義肢', '神經', '霓虹', '駭客'] },
    { k: 'steam', zh: '蒸汽龐克', c: '#D9B38C', kw: ['蒸汽', '齒輪', '飛艇'] },
    { k: 'doom', zh: '末日生存', c: '#C9A0A0', kw: ['末日', '廢土', '倖存', '喪屍', '災變'] },
    { k: 'weird', zh: '怪談都市', c: '#B7A6D9', kw: ['怪談', '都市傳說', '靈異', '黃昏才開', '只在黃昏'] },
    { k: 'cthulhu', zh: '克蘇魯', c: '#8F9FB8', kw: ['克蘇魯', '舊日', '深潛'] },
    { k: 'game', zh: '虛擬遊戲世界', c: '#9FE3C2', kw: ['遊戲世界', '虛擬世界', '第四面牆', 'empty box', '世界管理員', '劇本'] },
    { k: 'detective', zh: '偵探推理', c: '#C2C9E0', kw: ['偵探', '推理', '謎題', '案件'] },
    { k: 'abo', zh: 'ABO 世界觀', c: '#E0B8E8', kw: ['abo', 'alpha', 'omega'] },
    { k: 'sentinel', zh: '哨兵嚮導', c: '#B8D8E8', kw: ['哨兵', '嚮導'] },
    { k: 'infinite', zh: '無限流', c: '#C8C8F0', kw: ['無限流', '副本', '主神空間'] },
    { k: 'other', zh: '架空世界', c: '#D5DCEB', kw: ['架空'] }
  ];
  var WORLD_BY = {}; WORLDS.forEach(function (w) { WORLD_BY[w.k] = w; });
  var CAT_WORLD = { urban: 'urban', ancient: 'ancient', fantasy: 'fantasy', scifi: 'scifi' };

  // ---------- 與你的關係（3.3）；romance：戀愛向，要 18+ ----------
  var RELS = [
    { k: 'stranger', zh: '陌生人', kw: ['陌生'] },
    { k: 'first', zh: '初次見面', kw: ['第一次', '遇見', '撿到', '撿起', '問你', '躲雨', '迷路', '那天', '那晚', '某夜', '不小心'] },
    { k: 'friend', zh: '朋友', kw: ['朋友', '好友'] },
    { k: 'bestie', zh: '摯友', kw: ['摯友', '死黨', '閨蜜', '最好的朋友'] },
    { k: 'childhood', zh: '青梅竹馬', kw: ['青梅竹馬', '竹馬', '從小一起'] },
    { k: 'classmate', zh: '同學', kw: ['同學', '同校', '學長', '學姊', '學姐', '學弟', '學妹', '同班'] },
    { k: 'colleague', zh: '同事', kw: ['同事', '一起跑', '合作', '工作夥伴', '同一個團隊'] },
    { k: 'boss', zh: '上司與下屬', kw: ['上司', '下屬', '老闆是你', '主管'] },
    { k: 'teacher', zh: '師生', kw: ['老師', '教室', '山長', '師父', '徒弟', '筆談', '料理教室', '上課'] },
    { k: 'neighbor', zh: '鄰居', kw: ['樓上', '樓下', '隔壁', '鄰居', '附近', '同一棟'] },
    { k: 'shop', zh: '店員與客人', kw: ['打工', '店員', '老闆', '常點', '常去', '客人', '櫃檯'] },
    { k: 'online', zh: '網友', kw: ['傳錯', '留言', '私訊', '網路', '@', '號碼', '門號'] },
    { k: 'rival', zh: '宿敵', kw: ['宿敵', '死對頭'] },
    { k: 'competitor', zh: '競爭對手', kw: ['競爭', '對手'] },
    { k: 'partner', zh: '搭檔', kw: ['搭檔', '夥伴', '戰友'] },
    { k: 'master', zh: '主僕', kw: ['主僕', '主人', '僕人', '管家'] },
    { k: 'family', zh: '家人', kw: ['家人', '女兒', '兒子', '爸', '媽', '親人', '親情'] },
    { k: 'sibling', zh: '兄弟姊妹', kw: ['你哥', '你姊', '你姐', '你妹', '你弟', '你的哥哥', '你的姊姊', '你的姐姐', '你的妹妹', '你的弟弟', '兄弟姊妹', '乾哥', '乾妹'] },
    { k: 'crush', zh: '暗戀對象', kw: ['暗戀', '喜歡你很久'], romance: true },
    { k: 'ex', zh: '前任', kw: ['前任', '前男友', '前女友'], romance: true },
    { k: 'lover', zh: '戀人', kw: ['戀人', '男友', '女友', '男朋友', '女朋友', '交往', '情侶', '伴侶'], romance: true },
    { k: 'married', zh: '婚姻關係', kw: ['老公', '老婆', '夫妻', '結婚', '婚姻'], romance: true }
  ];
  var REL_BY = {}; RELS.forEach(function (r) { REL_BY[r.k] = r; });

  // ---------- 劇情類型（3.5） ----------
  var STORIES = [
    { k: 'daily', zh: '日常生活' }, { k: 'romance', zh: '戀愛故事', romance: true }, { k: 'campus', zh: '校園故事' }, { k: 'mystery', zh: '懸疑推理' },
    { k: 'thriller', zh: '心理驚悚' }, { k: 'horror', zh: '恐怖冒險' }, { k: 'survival', zh: '生存挑戰' }, { k: 'adventure', zh: '奇幻冒險' },
    { k: 'comedy', zh: '喜劇搞笑' }, { k: 'healing', zh: '治癒故事' }, { k: 'tragedy', zh: '悲劇故事' }, { k: 'ensemble', zh: '群像劇情' },
    { k: 'multi', zh: '多結局劇情' }, { k: 'open', zh: '開放式世界' }, { k: 'sandbox', zh: '沙盒互動' }
  ];
  // ---------- 聊天風格（3.6） ----------
  var STYLES = [
    { k: 'daily', zh: '日常聊天', d: '自然簡短' }, { k: 'long', zh: '長篇沉浸', d: '詳細描寫' }, { k: 'novel', zh: '小說敘事', d: '場景與動作' },
    { k: 'plot', zh: '劇情互動', d: '有事件推進' }, { k: 'care', zh: '情緒陪伴', d: '重視情緒回應' }, { k: 'fun', zh: '幽默吐槽', d: '有趣、活潑' },
    { k: 'logic', zh: '理性討論', d: '重視邏輯' }, { k: 'rp', zh: '角色扮演', d: '持續維持角色' }, { k: 'group', zh: '多人對話', d: '多角色互動' },
    { k: 'voice', zh: '語音聊天', d: '有自己的聲音' }
  ];
  // ---------- 互動行為（3.7）：每一項是幾個可以搜尋的特徵 ----------
  var TRAITS = [
    { k: 'active', zh: '主動程度', v: [['high', '主動找話題'], ['mid', '有來有往'], ['low', '被動回應']] },
    { k: 'freq', zh: '訊息頻率', v: [['high', '高頻'], ['mid', '適中'], ['low', '低頻']] },
    { k: 'love', zh: '愛意表達', v: [['direct', '直球'], ['subtle', '含蓄'], ['act', '行動派']] },
    { k: 'care', zh: '關心方式', v: [['ask', '主動問候'], ['quiet', '默默照顧']] },
    { k: 'habit', zh: '聊天習慣', v: [['share', '愛分享'], ['ask', '愛提問'], ['tease', '愛吐槽']] },
    { k: 'emo', zh: '情緒表達', v: [['out', '外顯'], ['in', '內斂'], ['gap', '反差']] },
    { k: 'talk', zh: '對話能力', v: [['catch', '擅長接話'], ['story', '擅長講故事']] },
    { k: 'soc', zh: '社交能力', v: [['good', '善於交際'], ['slow', '慢熱'], ['shy', '社恐']] }
  ];
  // ---------- 人格雷達的五個維度（角色設定裡本來就有的數值） ----------
  var DIMS = [
    { k: 'rational', zh: '理性', lo: '感性', d: '想事情靠邏輯還是感覺' },
    { k: 'humor', zh: '幽默', lo: '認真', d: '愛不愛開玩笑' },
    { k: 'empathy', zh: '同理', lo: '冷淡', d: '多在意你的感受' },
    { k: 'clingy', zh: '黏人', lo: '獨立', d: '多想跟你待在一起' },
    { k: 'candor', zh: '直率', lo: '含蓄', d: '心裡話說不說出口' }
  ];
  // ---------- 基本資料（3.1） ----------
  var SPECIES = [
    { k: 'human', zh: '人類', kw: [] },
    { k: 'elf', zh: '精靈', kw: ['精靈'] },
    { k: 'vamp', zh: '吸血鬼', kw: ['吸血鬼'] },
    { k: 'ai', zh: 'AI／仿生人', kw: ['仿生人', '機器人', 'ai', '人工智慧', '程式'] },
    { k: 'beast', zh: '獸人／妖', kw: ['獸人', '九尾', '白狐', '妖', '夢貘', '鯨魚娘', '狐'] },
    { k: 'god', zh: '神明', kw: ['山神', '神明', '神祇'] },
    { k: 'dragon', zh: '龍', kw: ['火龍', '龍族', '龍'] },
    { k: 'ghost', zh: '幽靈／非人', kw: ['幽靈', '鬼魂', '失物', '東西」'] },
    { k: 'cultivator', zh: '修士', kw: ['修士', '修仙'] }
  ];
  var JOBS = [
    { k: 'student', zh: '學生', kw: ['學生', '大學生', '美術生', '學生會', '社團', '同校'] },
    { k: 'doctor', zh: '醫生／醫護', kw: ['醫生', '醫師', '太醫', '護理', '急診'] },
    { k: 'police', zh: '警察／探員', kw: ['警察', '刑警', '探員', '偵探'] },
    { k: 'teacher', zh: '教師／學者', kw: ['老師', '教授', '副教授', '山長', '研究員', '學者'] },
    { k: 'idol', zh: '偶像／音樂人', kw: ['偶像', '主唱', '樂團', '歌手', '鋼琴', '樂隊', '名伶', '青衣'] },
    { k: 'artist', zh: '藝術／設計', kw: ['插畫', '畫家', '設計', '創意總監', '建築師', '攝影', '美術'] },
    { k: 'engineer', zh: '工程／科技', kw: ['工程師', '維修', '程式', '技師', '機器人學'] },
    { k: 'food', zh: '料理／餐飲', kw: ['料理', '麵包', '咖啡', '廚師', '酒坊', '甜點'] },
    { k: 'boss', zh: '管理者／老闆', kw: ['總監', '老闆', '主管', '館長', '負責人', '會長', '集團'] },
    { k: 'noble', zh: '貴族／世家', kw: ['世子', '王府', '貴族', '少爺', '千金'] },
    { k: 'warrior', zh: '武人／軍人', kw: ['將軍', '女將', '劍', '江湖', '軍'] },
    { k: 'science', zh: '研究／科學', kw: ['天文', '研究', '保育', '科學', '領航員'] },
    { k: 'free', zh: '自由業', kw: ['自由', '接案', '獨立', '自己開'] }
  ];
  var GENDERS = [['男', '男'], ['女', '女'], ['非二元', '非二元'], ['無性別', '無性別'], ['other', '自訂']];
  var AGES = [['teen', '少年（未滿 18）'], ['young', '青年（18–25）'], ['adult', '成年（26–40）'], ['elder', '年長（40 以上）'], ['ageless', '不老（幾百歲以上）']];
  var ZODIAC = ['牡羊', '金牛', '雙子', '巨蟹', '獅子', '處女', '天秤', '天蠍', '射手', '摩羯', '水瓶', '雙魚'];
  var MBTIS = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];

  // ---------- 推導 ----------
  function hay(c) {
    return norm([c.name, (c.aliases || []).join(' '), c.tagline, c.occupation, c.persona, c.background, c.appearance, c.relationText, (c.authorTags || []).join(' '), c.contrast, (c.preferences || []).join(' '), c.workName].join(' '));
  }
  // 「身分」欄位：職業、作者標籤、一句話介紹、與你的關係、作品名（世界觀、種族只看這些，背景故事裡提到的過去不算）
  function idText(c) { return norm([c.occupation, (c.authorTags || []).join(' '), c.contrast, c.tagline, c.relationText, c.workName, c.district].join(' ')); }
  // 找關鍵字：前面緊接著「不、沒、別、不是、並不、從不」的不算；英文字要整個字
  var NEG = /(不是|並不|從不|一點也不|不會|不|沒有|沒|別|非)$/;
  // 只編譯內建詞表。不快取角色資料、作者標籤或搜尋字串。
  // 保留原字詞給標籤解釋，英文比對仍限完整單字。
  function keyword(word) {
    var key = norm(word);
    return { raw: word, key: key, ascii: /^[a-z0-9 ]+$/.test(key)
      ? new RegExp('(^|[^a-z0-9])' + key + '([^a-z0-9]|$)') : null };
  }
  var TAG_WORDS = TAGS.map(function (t) { return [t.k].concat(t.syn).map(keyword); });
  function compile(rows) { return rows.map(function (row) { return row.kw.map(keyword); }); }
  var WORLD_WORDS = compile(WORLDS), REL_WORDS = compile(RELS);
  var SPECIES_WORDS = compile(SPECIES), JOB_WORDS = compile(JOBS);
  function hit(h, word) {
    var kw = word.key;
    if (!kw) return false;
    if (word.ascii) return word.ascii.test(h);
    var at = h.indexOf(kw);
    while (at >= 0) { if (!NEG.test(h.slice(Math.max(0, at - 4), at))) return true; at = h.indexOf(kw, at + 1); }
    return false;
  }
  function hasAny(h, words) {
    for (var i = 0; i < words.length; i++) if (hit(h, words[i])) return true;
    return false;
  }
  // 系統推測的標籤：作者寫的不算在內；標籤欄、反差、一句話介紹裡出現算 3 分，職業 2 分，人設內文每出現一次 1 分（最多 2），人格數值 2 分。2 分以上才算，最多 6 個
  function deriveTags(c) {
    var why = {}, sc = [], strong = norm([(c.authorTags || []).join(' '), c.contrast, c.tagline].join(' ')), job = norm(c.occupation || ''), body = norm(c.persona || '');
    var own = {}; (c.authorTags || []).forEach(function (t) { own[norm(t)] = 1; });
    TAGS.forEach(function (t, idx) {
      var words = TAG_WORDS[idx], p = 0, w = '';
      if (own[words[0].key]) return;   // 作者自己寫過
      words.forEach(function (x) {
        if (hit(strong, x)) { p += 3; w = w || x.raw; }
        else if (hit(job, x)) { p += 2; w = w || x.raw; }
        else if (hit(body, x)) { p += 1; w = w || x.raw; }
      });
      p = Math.min(p, 4);
      if (t.dim && c.dims) {
        var v = c.dims[t.dim.d];
        if (typeof v === 'number' && ((t.dim.min != null && v >= t.dim.min) || (t.dim.max != null && v <= t.dim.max))) { p += 2; w = w || DIM_ZH[t.dim.d] + ' ' + v; }
      }
      if (p >= 2) sc.push([t.k, p, idx, w]);
    });
    sc.sort(function (a, b) { return b[1] - a[1] || a[2] - b[2]; });
    var out = sc.slice(0, 6).map(function (x) { why[x[0]] = x[3]; return x[0]; });
    return { tags: out, why: why };
  }
  var DIM_ZH = {}; DIMS.forEach(function (d) { DIM_ZH[d.k] = d.zh; });
  function deriveWorlds(h, base) {
    var o = [];
    if (base && WORLD_BY[base]) o.push(base);
    WORLDS.forEach(function (w, i) { if (w.k !== base && hasAny(h, WORLD_WORDS[i])) o.push(w.k); });
    if (!o.length) o.push('urban');
    return uniq(o);
  }
  function deriveRel(c) {
    var t = norm(c.relationText || ''), o = [];
    if (c.family) o.push('family');
    RELS.forEach(function (r, i) { if (hasAny(t, REL_WORDS[i])) o.push(r.k); });
    if (!o.length && t) o.push('first');
    if (!o.length) o.push('stranger');
    return uniq(o);
  }
  function deriveSpecies(h) {
    var o = [];
    SPECIES.forEach(function (s, i) { if (hasAny(h, SPECIES_WORDS[i])) o.push(s.k); });
    return o.length ? o : ['human'];
  }
  function deriveJobs(c) {
    var h = norm([c.occupation, (c.authorTags || []).join(' '), c.tagline].join(' ')), o = [];
    JOBS.forEach(function (j, i) { if (hasAny(h, JOB_WORDS[i])) o.push(j.k); });
    return o;
  }
  function ageBand(c) {
    var n = ageNum(c.age), t = String(c.age || '');
    // 年齡只取指定欄位，人物小傳會提到百里胖胖、郎千秋等其他人。
    if (n == null) return /[百千萬万].*[歲岁年]|不老|永生/.test(t) ? 'ageless' : '';
    if (n >= 150) return 'ageless';
    if (n < 18) return 'teen';
    if (n <= 25) return 'young';
    if (n <= 40) return 'adult';
    return 'elder';
  }
  // 公開圖鑑與 App 共用。時期說明只供閱讀，不回填當前年齡或改動分級。
  function fanAge(id, age, note) {
    if (id === 'official_daki' && String(age) === '13') return '人類時期 13 歲';
    if (!age) return note || '';
    return String(age) + (/[歲岁]/.test(age) ? '' : ' 歲');
  }
  function deriveStories(c, h) {
    var o = [], d = c.dims || {};
    var W = c.worlds || [];
    if (W.indexOf('urban') >= 0 || W.indexOf('office') >= 0) o.push('daily');
    if (W.indexOf('campus') >= 0) o.push('campus');
    if (/推理|謎|失物|偵探|案/.test(h)) o.push('mystery');
    if (/怪談|惡夢|噩夢|靈異/.test(h)) o.push('horror');
    if (/末日|生存|倖存/.test(h)) o.push('survival');
    if (W.indexOf('fantasy') >= 0 || W.indexOf('xianxia') >= 0 || W.indexOf('scifi') >= 0 || W.indexOf('game') >= 0) o.push('adventure');
    if ((d.humor || 0) >= 82 || /冷笑話|搞笑|笑到/.test(h)) o.push('comedy');
    if (/麵包|料理|植物|貓|溫柔|陪|治癒|熱可可|暖暖包/.test(h) || (d.empathy || 0) >= 85) o.push('healing');
    if (/過世|去世|遺憾|再也|失去/.test(h)) o.push('tragedy');
    if ((c.circle || []).length >= 2 || c.seriesSize >= 3) o.push('ensemble');
    if (W.indexOf('game') >= 0) o.push('multi');
    if (c.romanceStart) o.push('romance');
    if (!o.length) o.push('daily');
    return uniq(o);
  }
  function deriveStyles(c) {
    var d = c.dims || {}, o = [], len = c.speechLen || '';
    o.push(len === 'long' || len === 'detailed' ? 'long' : 'daily');
    if (/novel|story|immersive/.test(len)) o.push('novel');
    if ((d.empathy || 0) >= 80) o.push('care');
    if ((d.humor || 0) >= 75) o.push('fun');
    if ((d.rational || 0) >= 82) o.push('logic');
    var W = c.worlds || [];
    if (W.some(function (w) { return /ancient|xianxia|fantasy|scifi|game|cyber|doom|weird/.test(w); })) o.push('rp');
    if ((c.circle || []).length || c.seriesSize >= 2) o.push('group');
    if (c.voice) o.push('voice');
    if (c.stage || /劇情|事件|章/.test(c.background || '')) o.push('plot');
    return uniq(o);
  }
  function deriveTraits(c, h) {
    var d = c.dims || {}, tg = (c.tags || []).concat(c.authorTags || []), o = {};
    var has = function (k) { return tg.indexOf(k) >= 0; };
    var act = typeof c.activeness === 'number' ? c.activeness : Math.round((d.clingy || 40) * 0.6 + (d.humor || 50) * 0.2 + (d.candor || 50) * 0.2);
    o.active = has('寡言') || has('社恐') || act < 38 ? 'low' : act >= 58 || has('主動') || has('社牛') || has('話癆') ? 'high' : 'mid';
    o.freq = o.active === 'high' && (d.clingy || 0) >= 60 ? 'high' : o.active === 'low' ? 'low' : 'mid';
    o.love = (d.candor || 0) >= 80 || has('直球') ? 'direct' : has('外冷內熱') || has('含蓄') || /默默|行動|藏在/.test(h) ? 'act' : (d.candor || 50) <= 45 ? 'subtle' : 'direct';
    o.care = (d.empathy || 0) >= 70 && (d.clingy || 0) >= 50 ? 'ask' : 'quiet';
    o.habit = has('毒舌') || has('口是心非') ? 'tease' : /攝影|畫|照片|分享|日常|明信片/.test(h) ? 'share' : has('推理狂') || /好奇|問/.test(h) ? 'ask' : (d.humor || 0) >= 75 ? 'tease' : 'share';
    o.emo = c.contrast || has('外冷內熱') || has('反差萌') ? 'gap' : (d.candor || 0) >= 75 ? 'out' : 'in';
    o.talk = (d.humor || 0) >= 70 || has('話癆') ? 'catch' : 'story';
    o.soc = has('社恐') ? 'shy' : has('慢熱') || has('寡言') ? 'slow' : has('社牛') || (d.humor || 0) >= 80 ? 'good' : 'slow';
    return o;
  }
  // MBTI：作者寫了就用；沒寫就從人格數值與標籤推測（畫面標「系統推測」）
  function findMbti(t) { var m = /\b([IE][NS][TF][JP])\b/i.exec(String(t || '').toUpperCase()); return m ? m[1].toUpperCase() : ''; }
  function guessMbti(c) { return guessFromText(c, hay(c)); }
  function guessFromText(c, h) {
    var d = c.dims || {}, tg = (c.tags || []).concat(c.authorTags || []);
    var has = function (k) { return tg.indexOf(k) >= 0; };
    var e = (d.humor || 50) * 0.35 + (d.candor || 50) * 0.3 + (d.clingy || 40) * 0.35 + (has('話癆') || has('社牛') || has('開朗') ? 18 : 0) - (has('寡言') || has('社恐') || has('慢熱') ? 18 : 0);
    var n = 50 + (/畫|藝術|音樂|天文|神|精靈|推理|詩|夢|靈感|哲|浪漫|即興/.test(h) ? 15 : 0) - (/料理|麵包|工程|維修|醫|攀岩|保育|實際|務實|規矩/.test(h) ? 15 : 0);
    var t = (d.rational || 50) - (d.empathy || 50) * 0.85 + 8;
    var j = (has('謹慎') || has('潔癖') || /精準|一絲不苟|規矩|完美/.test(h) ? 20 : 0) - (has('慵懶') || has('天然呆') || /即興|散漫|隨性|浪漫/.test(h) ? 20 : 0) + ((d.rational || 50) - 60) * 0.4;
    return (e >= 50 ? 'E' : 'I') + (n >= 50 ? 'N' : 'S') + (t >= 0 ? 'T' : 'F') + (j >= 0 ? 'J' : 'P');
  }
  function zodiacOf(bd) {
    var m = /(\d{1,2})[\/\-月.](\d{1,2})/.exec(String(bd || '')); if (!m) return '';
    var mo = +m[1], da = +m[2], st = [[1, 20, '水瓶'], [2, 19, '雙魚'], [3, 21, '牡羊'], [4, 20, '金牛'], [5, 21, '雙子'], [6, 21, '巨蟹'], [7, 23, '獅子'], [8, 23, '處女'], [9, 23, '天秤'], [10, 23, '天蠍'], [11, 22, '射手'], [12, 22, '摩羯']], z = '摩羯';
    if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) return '';
    st.forEach(function (x) { if (mo > x[0] || (mo === x[0] && da >= x[1])) z = x[2]; });
    return z;
  }
  // 人設完整度（0–100）：資料寫得越完整，越能聊出 TA 的樣子
  function completeness(c) {
    var p = 0;
    if (c.avatar) p += 8;
    if (c.tagline) p += 6;
    p += Math.min(16, Array.from(c.persona || '').length / 8);
    p += Math.min(14, Array.from(c.background || '').length / 10);
    if (c.appearance) p += 6;
    if (c.opening) p += 8;
    if ((c.preferences || []).length) p += 6;
    if ((c.catchphrases || []).length) p += 8;
    if ((c.authorTags || []).length) p += 8;
    if (c.dims && Object.keys(c.dims).length) p += 6;
    if (c.relationText) p += 6;
    if ((c.circle || []).length) p += 4;
    if (c.contrast) p += 4;
    return Math.max(0, Math.min(100, Math.round(p)));
  }
  // 發布前的品質檢查（9.3）：只看設定本身，不做審核決定
  function quality(c) {
    var out = [], tg = (c.tags || []).concat(c.authorTags || []);
    var has = function (k) { return tg.indexOf(k) >= 0; };
    if (!c.tagline && !c.persona) out.push(['bad', '還沒有人設簡介：別人不知道 TA 是誰']);
    else if (Array.from(c.persona || '').length < 30) out.push(['warn', '人設很短（不到 30 字），聊起來容易不像 TA']);
    if (!c.opening) out.push(['warn', '沒有開場白：認識 TA 時要由對方先開口']);
    else if (Array.from(c.opening).length < 6) out.push(['warn', '開場白太短，對方不好接話']);
    if (!(c.catchphrases || []).length) out.push(['tip', '加幾句口頭禪，語氣會更穩定']);
    if (!c.background) out.push(['tip', '沒有背景故事']);
    if (!(c.neverDo || []).length && c.src === 'mine') out.push(['tip', '沒有「絕對不做的事」：可以防止 TA 說出不像自己的話（OOC）']);
    [['高冷', '話癆'], ['寡言', '話癆'], ['社恐', '社牛'], ['獨立', '黏人'], ['直球', '含蓄'], ['理性', '衝動']].forEach(function (p) {
      if (has(p[0]) && has(p[1])) out.push(['warn', '「' + p[0] + '」和「' + p[1] + '」同時出現：如果是反差，建議在「反差」寫清楚']);
    });
    if (c.age != null && ageNum(c.age) != null && ageNum(c.age) < 18 && c.romanceStart) out.push(['bad', '角色未滿 18 歲，不能設定戀愛向的關係']);
    if (!c.avatar) out.push(['tip', '沒有頭像：搜尋結果裡比較不容易被點開']);
    return out;
  }

  // ---------- 三個來源 → 索引卡 ----------
  function dimsOf(p) {
    if (!p || typeof p !== 'object') return null;
    var o = {}, n = 0;
    DIMS.forEach(function (d) { var v = +p[d.k]; if (isFinite(v)) { o[d.k] = Math.max(0, Math.min(100, Math.round(v))); n++; } });
    return n ? o : null;
  }
  function finish(c) {
    c.tags = []; c.tagWhy = {};
    var dt = deriveTags(c); c.tags = dt.tags; c.tagWhy = dt.why;
    var identity = idText(c), text = hay(c);
    c.worlds = deriveWorlds(identity, c.worldBase);
    c.rels = deriveRel(c);
    c.romanceStart = c.rels.some(function (r) { return REL_BY[r] && REL_BY[r].romance; });
    c.species = deriveSpecies(identity);
    c.jobs = deriveJobs(c);
    c.ageBand = ageBand(c);
    c.stories = deriveStories(c, text);
    c.styles = deriveStyles(c);
    c.traits = deriveTraits(c, text);
    // 二創角色不寫 MBTI（使用者要求）：不顯示、不推測，篩 MBTI 時也不會出現
    var mb = c.src === 'fan' ? '' : c.mbti || findMbti([c.persona, (c.authorTags || []).join(' ')].join(' '));
    c.mbtiOwn = !!mb; c.mbti = c.src === 'fan' ? '' : mb || guessFromText(c, text);
    c.zodiac = c.zodiac || zodiacOf(c.birthday);
    c.complete = completeness(c);
    c.allTags = uniq((c.authorTags || []).concat(c.tags));
    c.text = norm([c.name, (c.aliases || []).join(' '), c.tagline, c.occupation, c.persona, c.background, c.appearance, c.relationText, c.allTags.join(' '), c.contrast, (c.preferences || []).join(' '), (c.catchphrases || []).join(' '), c.workName, c.creator && c.creator.name, c.nation, c.district].join(' '));
    c.nameN = norm([c.name, (c.aliases || []).join(' '), c.roman || ''].join(' '));
    if (c.editionTitle) {
      var title = norm(c.editionTitle);
      var subtitle = title.split(' ').pop();
      c.editionKeys = [norm(c.edition), title.replace(/\s+/g, '')];
      if (subtitle.length >= 3) c.editionKeys.push(subtitle);
      c.nameN += ' ' + title + ' ' + c.editionKeys.join(' ');
    }
    return c;
  }
  function av(a) { a = String(a || ''); return a.charAt(0) === '/' ? '..' + a : a; }
  function fromOfficial(o) {
    var fan = !!o.fan, src = o.source || null;
    var c = {
      id: 'off:' + o.id, rid: o.id, chId: o.charId || o.id, src: fan ? 'fan' : 'official', kind: fan ? (src && src.type) || 'other' : 'original',
      name: o.name, aliases: o.aliases || [], avatar: av(o.avatar), tagline: o.tagline || '', occupation: o.occupation || '', age: o.age || '', gender: o.gender || '',
      ageNote: fan && o.showcase && o.showcase.ageNote || '',
      edition: fan && o.showcase && o.showcase.edition || '',
      editionTitle: fan && o.showcase && o.showcase.editionTitle || '',
      animeBook: fan && o.showcase && o.showcase.animeBook || '',
      nation: o.nation || '', district: o.district || '', birthday: o.birthday || '', zodiac: String(o.zodiac || '').replace(/座$/, ''), mbti: findMbti(o.mbti),
      persona: o.persona || '', background: o.background || '', appearance: o.appearance || '', relationText: o.relation || '', family: !!o.family,
      authorTags: (o.tags && o.tags.core) || [], contrast: (o.tags && o.tags.contrast) || '', preferences: Array.isArray(o.likes) ? o.likes : [], dislikes: o.dislikes || [],
      catchphrases: (o.speech && o.speech.catchphrases) || [], speechLen: (o.speech && o.speech.length) || '', opening: o.opening || '',
      dims: dimsOf(o.personality), circle: (o.circle || []).map(function (p) { return { name: p.name, role: p.role || '' }; }), voice: !!(o.voiceSamples && o.voiceSamples.length), stage: o.stage || null,
      worldBase: fan ? (o.showcase && o.showcase.world || '') : CAT_WORLD[o.cat] || 'urban', cat: o.cat || 'urban',
      workName: fan && src ? src.work || '' : '', workType: fan && src ? src.type || '' : '', fanNote: o.note || '',
      creator: { id: fan ? 'fan:' + (src && src.work || '') : 'official', name: fan ? ((src && src.work) || '未註明出處') : '餘溫官方', verified: !fan, kind: fan ? 'fan' : 'official' },
      added: !!o.added, adds: null, likes: null, updated: '', version: 1
    };
    return finish(c);
  }
  function fromMine(ch, conv) {
    var d = ch.data || {};
    var c = {
      id: 'me:' + ch.id, rid: ch.id, src: 'mine', kind: ch.kind === 'memorial' ? 'memorial' : 'original',
      name: ch.name, aliases: [], avatar: av(ch.avatar), tagline: d.tagline || '', occupation: d.occupation || '', age: d.age || '', gender: d.gender || '',
      nation: d.nationality || '', district: d.district || '', birthday: d.birthday || '',
      persona: d.persona || '', background: d.background || '', appearance: d.appearance || '', relationText: d.relation || '', family: !!d.familyLock,
      authorTags: (d.tags && d.tags.core) || [], contrast: (d.tags && d.tags.contrast) || '', preferences: Array.isArray(d.likes) ? d.likes : [], dislikes: d.dislikes || [],
      catchphrases: (d.speech && d.speech.catchphrases) || [], speechLen: (d.speech && d.speech.length) || '', opening: d.opening || '',
      dims: dimsOf(d.personality), circle: (d.circle || []).map(function (p) { return { name: p.name, role: p.role || '' }; }), voice: !!(d.voice && (d.voice.provider || d.voice.language)),
      activeness: typeof d.activeness === 'number' ? d.activeness : undefined, neverDo: d.neverDo || [], secrets: (d.secrets || []).map(function (s) { return s && s.text ? s.text : String(s || ''); }).filter(Boolean),
      worldBase: '', cat: '', workName: '', creator: { id: 'me', name: '你', verified: false, kind: 'me' },
      added: true, convId: conv || '', adds: null, likes: null, updated: ch.updated_at || ch.updatedAt || '', version: 1
    };
    return finish(c);
  }
  var COMM_CAT = { urban: 'urban', ancient: 'ancient', fantasy: 'fantasy', scifi: 'scifi' };
  function fromCommunity(r) {
    var card = r.card || {}, d = card.data || {};
    var tags = Array.isArray(r.tags) ? r.tags : (d.tags && d.tags.core) || [];
    var c = {
      id: 'cm:' + r.id, rid: r.id, src: 'community', kind: r.fan ? 'fan' : 'original',
      name: r.name, aliases: [], avatar: r.avatar || '', tagline: r.intro || d.tagline || '', occupation: r.occupation || d.occupation || '', age: r.age == null ? '' : String(r.age), gender: r.gender || d.gender || '',
      persona: d.persona || r.intro || '', background: d.background || '', appearance: d.appearance || '', relationText: d.relation || '', family: !!r.family,
      authorTags: tags, contrast: (d.tags && d.tags.contrast) || '', preferences: Array.isArray(d.likes) ? d.likes : [], dislikes: d.dislikes || [],
      catchphrases: (d.speech && d.speech.catchphrases) || [], speechLen: (d.speech && d.speech.length) || '', opening: d.opening || '',
      dims: dimsOf(d.personality), circle: [], voice: false,
      worldBase: COMM_CAT[r.category] || 'urban', cat: r.category || 'urban', workName: r.fan ? (r.fan_note || '') : '', fanNote: r.fan_note || '',
      creator: { id: 'cm:' + (r.author_name || '匿名'), name: r.author_name || '匿名作者', verified: false, kind: 'community' },
      added: false, adds: num(r.adds, 0), likes: num(r.likes, 0), updated: r.approved_at || r.created_at || '', version: r.version || 1, romanceFlag: !!r.romance, row: r
    };
    return finish(c);
  }

  root.YWHubData = {
    v: 1, norm: norm, clip: clip, uniq: uniq, ageNum: ageNum, fanAge: fanAge,
    TAGS: TAGS, TAG_CATS: TAG_CATS, WORLDS: WORLDS, WORLD_BY: WORLD_BY, RELS: RELS, REL_BY: REL_BY, STORIES: STORIES, STYLES: STYLES, TRAITS: TRAITS, DIMS: DIMS,
    SPECIES: SPECIES, JOBS: JOBS, GENDERS: GENDERS, AGES: AGES, ZODIAC: ZODIAC, MBTIS: MBTIS,
    tagInfo: tagInfo, fromOfficial: fromOfficial, fromMine: fromMine, fromCommunity: fromCommunity, finish: finish, quality: quality, guessMbti: guessMbti, completeness: completeness
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YWHubData;
})(typeof window !== 'undefined' ? window : globalThis);
