/* 餘溫・桌遊俱樂部 — 遊戲庫目錄（os/bg-catalog.js）
 * 一般 <script>，要先載入 bg-registry.js（window.BG）。不另設全域：載入時呼叫一次 BG.catalog.define(LIST)。
 * Node 可以 require：module.exports = { LIST, CATEGORY_LOOK, define(BG) }（測試用）。
 *
 * 內容：使用者原文「遊戲庫分類」的九大類、每一款遊戲（原文照錄，共 31 款）＋原創工坊一項。
 * 狀態一律老實（ARCH g.1）：
 *   - 這裡只能寫 research（研究中）｜planned（尚未接入）｜building（製作中）｜prototype（原型）｜external（獨立頁面）。
 *   - 「可遊玩」不是這裡寫的：只有 BG.games 真的登錄、而且有牌桌畫面的遊戲才會變成可遊玩。
 *     所以五子棋、黑白棋的 id 用遊戲登錄的 id（gomoku、othello）：遊戲檔還沒載入時老實顯示「製作中」，載入後自動變成「可遊玩」。
 *   - 現有商業桌遊的名稱只當「類型參考」（原文就寫「UNO 類玩法」「阿瓦隆類玩法」），不用它們的商標、美術或規則書文字。
 * 狼人殺 → Werewolf.html#lobby（獨立頁面）；大富翁類棋盤 → Tycoon.html#board（獨立頁面）；傳情畫意 → DrawParty.html（App 名稱是「傳話遊戲」，使用者 2026-12-18 定的；目錄名稱照原文）；兔兔跳跳 → Hop.html（使用者 2026-12-19 要求放進來，原文 31 款以外的追加項）。只開頁面，不讀它們的秘密存檔。
 */
(function (root) {
  'use strict';

  // status：research 研究中｜planned 尚未接入｜building 製作中｜prototype 原型｜external 獨立頁面
  // seats／minutes 只有「已經有東西」的條目才寫（沒有引擎的不編人數與時長）
  var LIST = [
    // ── 卡牌 ──
    { id: 'card-shedding', category: 'card', name: 'UNO 類玩法', en: 'Shedding', status: 'external', href: 'CardClub.html',
      blurb: '虹色失序：顏色或數字對得上就出牌，功能牌改變方向與順序，剩一張要宣言，先出完的人贏。自訂房規、宣言動畫，和你的 AI 角色一起玩。',
      hint: '在虹色失序自己的頁面裡玩（原本的卡牌俱樂部，已搬進桌遊俱樂部）。' },
    { id: 'card-hanafuda', category: 'card', name: '花札', en: 'Hanafuda', status: 'planned',
      blurb: '十二個月份的花牌，配對收牌、湊成役。',
      hint: '需要專門的「役」計分器，還沒開始做。' },
    { id: 'card-rummy', category: 'card', name: '拉密', en: 'Rummy tiles', status: 'planned',
      blurb: '數字牌組成順子或同點，桌上的組合可以重新拆組。',
      hint: '需要專門的組合驗證器，還沒開始做。' },
    { id: 'card-letter', category: 'card', name: '情書類推理', en: 'One-card deduction', status: 'research',
      blurb: '手上只有一張牌，用每張牌的能力推理別人手上是什麼。',
      hint: '要用到隱藏手牌與回應時機，排在第二階段。' },
    { id: 'card-kitten', category: 'card', name: '爆炸貓類派對', en: 'Bomb-deck party', status: 'external', href: 'CatPanic.html',
      blurb: '失控貓咪：一直抽牌直到有人抽到失控貓咪；拆除、跳過、偷看、插手都是保命手段。和你的 AI 角色一起玩。',
      hint: '在失控貓咪自己的頁面裡玩（原本在卡牌俱樂部，已搬進桌遊俱樂部）。' },
    // ── 身份推理 ──
    { id: 'werewolf', category: 'deduction', name: '狼人殺', en: 'Werewolf', status: 'external', href: 'Werewolf.html#lobby',
      seats: [6, 12], minutes: [15, 40],
      blurb: '長夜之宴：狼人在夜裡行動，村民在白天推理、投票放逐。已經是一個完整的獨立 App。',
      hint: '在狼人殺自己的頁面裡玩；俱樂部只顯示公開的進度（板子、第幾天、階段）。' },
    { id: 'deduction-avalon', category: 'deduction', name: '阿瓦隆類玩法', en: 'Mission votes', status: 'external', href: 'EternalNight.html',
      seats: [5, 10], minutes: [20, 45],
      blurb: '永夜圓桌：晨曦與永夜兩個陣營，組隊遠征、全員投票、秘密交出任務牌，最後還有一次裁決。九種原創身份、3D 圓桌，和你的 AI 角色一起玩。',
      hint: '在永夜圓桌自己的頁面裡玩；有語言模型時 AI 用自己的話發言，沒有時用台詞庫，推理不受影響。' },
    { id: 'deduction-undercover', category: 'deduction', name: '誰是臥底', en: 'Undercover', status: 'external', href: 'Undercover.html',
      seats: [3, 16], minutes: [5, 25],
      blurb: '大家拿到相近的兩個詞，輪流描述，找出拿到不同詞的人。3D 圓桌、秘密發牌、六種模式，和你的 AI 角色一起玩。',
      hint: '在誰是臥底自己的頁面裡玩；有語言模型時 AI 用自己的話描述，沒有時用詞庫提示描述。' },
    { id: 'deduction-spy', category: 'deduction', name: '間諜猜詞', en: 'Spy words', status: 'planned',
      blurb: '間諜不知道答案，要從大家的問答裡猜出來，又不能被識破。',
      hint: '玩法細節還要再確認，暫時列在清單上。' },
    // ── 派對遊戲 ──
    { id: 'party-heart', category: 'party', name: '大心臟', en: 'Steady nerve', status: 'external', href: 'HeartPanic.html',
      seats: [2, 16], minutes: [5, 20],
      blurb: '大心臟 HEART PANIC：傳統撲克牌輪流翻牌喊數，喊到的數字翻出來、或兔子小丑鬼牌跳出來就搶拍，最後一個拍的人收走中央牌堆。可以加多副牌、誤拍處罰、空手過關與加碼房規，和你的 AI 角色一起比反應。',
      hint: '在大心臟自己的頁面裡玩；AI 只看得到桌上公開的牌。線上連線還沒開放。' },
    { id: 'party-draw', category: 'party', name: '傳情畫意', en: 'Draw relay', status: 'external', href: 'DrawParty.html',
      seats: [2, 16], minutes: [10, 40],
      blurb: '傳話遊戲 DRAW PARTY：寫一句話 → 下一個人畫出來 → 再下一個人看圖猜，一路傳下去，最後一起翻畫冊看變成什麼。十二種傳話玩法，還有你畫我猜；AI 角色會一筆一筆畫、會看圖猜。',
      hint: '在傳話遊戲自己的頁面裡玩；可以和 AI 角色在這台裝置上玩，或用房間碼和真人朋友聯機。' },
    { id: 'party-hop', category: 'party', name: '兔兔跳跳', en: 'Bunny hop', status: 'external', href: 'Hop.html',
      seats: [1, 8], minutes: [1, 15],
      blurb: '兔兔跳跳 HOP：3D 等距彈跳，按住蓄力、放開起跳，落在正中央連擊加分。經典、限時、夢境、關卡 300；雙人競速、2～8 人派對、接力與合作 30 關，和你的 AI 角色一起跳。',
      hint: '在兔兔跳跳自己的頁面裡玩；好友對戰用挑戰碼比幽靈，即時連線還沒開放。原文 31 款以外、使用者要求放進來的追加項。' },
    { id: 'party-words', category: 'party', name: '字詞聯想', en: 'Word links', status: 'planned',
      blurb: '用一個提示詞，讓隊友聯想到桌上的好幾個詞。',
      hint: '排在第三階段。' },
    { id: 'party-truth', category: 'party', name: '真假問答', en: 'True or false', status: 'planned',
      blurb: '說三件事，其中一件是假的；猜中的人得分。',
      hint: '需要題庫，還沒開始做。' },
    // ── 心理博弈 ──
    { id: 'bluff-tavern', category: 'bluff', name: '騙子酒館類虛擬卡牌', en: 'Liar tavern', status: 'external', href: 'LiarManor.html',
      seats: [2, 6], minutes: [5, 15],
      blurb: '謊言公館 LIAR’S MANOR：午夜的 3D 公館牌桌，太陽、月亮、星辰與萬用的幻象。每輪指定一種天體，蓋著打出 1～3 張並宣稱都是它；下一位可以接著出，或揭穿上一手。燭火熄滅就退場，最後留在桌上的人獲勝。',
      hint: '在謊言公館自己的頁面裡玩；AI 只看得到自己的手牌與桌上公開的資訊。信譽與淘汰都是遊戲內的，沒有任何懲罰或兌換。線上連線還沒開放。' },
    { id: 'bluff-dice', category: 'bluff', name: '虛張聲勢', en: 'Bluffing', status: 'planned',
      blurb: '藏在杯底的骰子，一路往上喊，喊破了就開杯。',
      hint: '玩法細節還要再確認。' },
    { id: 'bluff-identity', category: 'bluff', name: '秘密身份', en: 'Secret identity', status: 'planned',
      blurb: '每個人藏著一張身份牌，靠說服與欺瞞達成自己的目標。',
      hint: '玩法細節還要再確認。' },
    // ── 棋類 ──
    { id: 'chess-western', category: 'abstract', name: '西洋棋', en: 'Chess', status: 'external', href: 'ChessClub.html',
      seats: [1, 2], minutes: [5, 40],
      blurb: 'CHESS CLUB：3D 棋盤、完整規則（王車易位、吃過路兵、升變、三次重複、五十步、子力不足）。和 Lv.1～10 的 AI 或八種棋風的角色對弈，也能同一台裝置兩人輪流下；另有每日殘局、戰術謎題、開局教學與復盤。',
      hint: '在 CHESS CLUB 自己的頁面裡玩；合法走法全部由自己寫的引擎判斷，AI 等級的 Elo 是設計目標、還沒正式校準。線上對戰與段位競技還沒開放。' },
    { id: 'chess-xiangqi', category: 'abstract', name: '象棋', en: 'Xiangqi', status: 'external', href: 'XiangqiClub.html',
      seats: [1, 2], minutes: [10, 60],
      blurb: 'XIANGQI CLUB：3D 棋盤、完整規則（將軍、將死、困斃、將帥照面、長將長捉、循環）。和 Lv.1～10 的 AI 或八種棋風的角色對弈，也能同一台裝置兩人輪流下；另有殺法棋題、每日一題、十種開局教學、殘局練習、自由擺盤、棋譜研究與復盤。',
      hint: '在 XIANGQI CLUB 自己的頁面裡玩；合法走法全部由自己寫的引擎判斷，長將長捉採簡化判定，AI 等級是設計目標、還沒正式校準。線上對戰與排位競技還沒開放，古典排局還在校對。' },
    { id: 'chess-go', category: 'abstract', name: '圍棋', en: 'Go', status: 'planned',
      blurb: '提子、打劫、雙方虛手後數地。', hint: '在瀏覽器裡做不出很強的圍棋 AI，會先做弱一點的對手。' },
    { id: 'chess-shogi', category: 'abstract', name: '將棋', en: 'Shogi', status: 'planned',
      blurb: '吃來的棋子可以打回棋盤，走到敵陣可以升變。', hint: '排在第三階段。' },
    { id: 'gomoku', category: 'abstract', name: '五子棋', en: 'Gomoku', status: 'building',
      blurb: '十五路棋盤，黑白輪流落子，先連成五顆的人贏。', hint: '第一批接上規則引擎的遊戲。' },
    { id: 'othello', category: 'abstract', name: '黑白棋', en: 'Reversi', status: 'building',
      blurb: '夾住對方的棋子就翻成自己的顏色，最後棋子多的人贏。', hint: '第一批接上規則引擎的遊戲。' },
    // ── 劇情推理 ──
    { id: 'mystery-soup', category: 'mystery', name: '海龜湯', en: 'Lateral puzzle', status: 'research',
      blurb: '主持人只回答「是、不是、無關」，大家拼出故事的真相。',
      hint: '主持人要靠模型；沒有 AI 時不會假裝有。' },
    { id: 'mystery-script', category: 'mystery', name: '劇本殺', en: 'Murder script', status: 'research',
      blurb: '每人一份私人劇本與線索，最後投票指認兇手。', hint: '內容量很大，還在研究。' },
    { id: 'mystery-puzzle', category: 'mystery', name: '懸疑解謎', en: 'Mystery puzzle', status: 'planned',
      blurb: '一道接一道的謎題，線索會隨著進度解鎖。', hint: '排在第三階段。' },
    // ── 角色扮演 ──
    { id: 'rpg-trpg', category: 'rpg', name: 'TRPG', en: 'Tabletop RPG', status: 'external', href: 'TrpgClub.html',
      seats: [1, 6], minutes: [30, 120],
      blurb: 'AI 主持人說故事，檢定用引擎擲的骰子決定。跑團大廳：原創模組、角色卡、AI 隊友與六種主題。', hint: '線上組隊還沒開放；現在可以一個人跟 AI 隊友跑團。' },
    { id: 'rpg-world', category: 'rpg', name: '原創世界冒險', en: 'Original worlds', status: 'planned',
      blurb: '在自己寫的世界裡，和角色們一起冒險。', hint: '排在第三階段。' },
    { id: 'rpg-coop', category: 'rpg', name: '合作劇情', en: 'Co-op story', status: 'planned',
      blurb: '大家共享資源、一起做決定，把故事推到結局。', hint: '排在第三階段。' },
    // ── 經營競爭 ──
    { id: 'tycoon', category: 'economy', name: '餘溫大富翁', en: 'Property board', status: 'external', href: 'Tycoon.html#board',
      seats: [2, 8], minutes: [30, 90],
      blurb: '餘溫大富翁：薔薇夜宴、深海夢遊、新霓市三張世界地圖。買地、蓋房、解謎，也能搭列車穿越三界。',
      hint: '平面棋盤與 3D 城市共用進度。開局前可在大廳選擇顯示方式。' },
    { id: 'economy-city', category: 'economy', name: '城市開發', en: 'City building', status: 'research',
      blurb: '買地、蓋房、用卡牌改變整座城市：升級、天氣、節慶都是規則決定的。',
      hint: '想玩城市經營，先開「薔薇夜宴・城市夜話」（3D 牌桌可以玩）。城市開發自己的規則（分區、交通、人口）還在研究。' },
    { id: 'economy-trade', category: 'economy', name: '資源交易', en: 'Trading', status: 'planned',
      blurb: '用手上的資源和別人談條件、交換，湊出自己要的組合。', hint: '需要交易流程，排在第二階段。' },
    // ── 原創工坊 ──
    { id: 'workshop', category: 'workshop', name: '自訂規則、卡牌能力、棋盤地形與勝利條件', en: 'Your own game', status: 'external', href: 'BoardWorkshop.html',
      blurb: '在桌遊工坊裡設計自己的棋盤、卡牌與規則，做好的遊戲會出現在這裡。',
      hint: '桌遊工坊可以用了：從模板複製一份，改棋盤與卡牌、用節點接規則、在測試室讓 AI 對打，凍結之後就能回到這裡開桌。新增地塊、其他棋盤形狀還在研究。' }
  ];

  /** 九大類各自的視覺識別：陳列櫃上的物件（art）、一句話、在櫃子上的位置（shelf）與寬度（w）。圖在 bgc-art.js。 */
  var CATEGORY_LOOK = {
    card: { art: 'card', shelf: 0, w: 1.05, line: '一副攤開的牌', note: '出牌、抽牌、湊組合' },
    deduction: { art: 'deduction', shelf: 0, w: .92, line: '一張半臉面具', note: '藏起身份，找出說謊的人' },
    party: { art: 'party', shelf: 0, w: .9, line: '沙漏與速寫本', note: '人多熱鬧、規則輕巧' },
    bluff: { art: 'bluff', shelf: 0, w: .95, line: '骰盅與兩顆骰子', note: '虛張聲勢、看穿或被看穿' },
    abstract: { art: 'abstract', shelf: 1, w: 1.5, line: '棋盤上的騎士', note: '沒有運氣，只有下一步' },
    mystery: { art: 'mystery', shelf: 1, w: 1, line: '燭台與封蠟信', note: '線索一條一條拼起來' },
    rpg: { art: 'rpg', shelf: 2, w: .95, line: '二十面骰與地圖卷軸', note: '一起把故事說下去' },
    economy: { art: 'economy', shelf: 2, w: 1.15, line: '小洋樓與一疊籌碼', note: '買地、蓋房、做生意' },
    workshop: { art: 'workshop', shelf: 2, w: 1, line: '藍圖與圓規', note: '自己設計一款遊戲' }
  };

  function define(BG) {
    if (!BG || !BG.catalog || typeof BG.catalog.define !== 'function') return false;
    BG.catalog.define(LIST);
    return true;
  }
  define(root && root.BG);

  if (typeof module !== 'undefined' && module.exports) module.exports = { LIST: LIST, CATEGORY_LOOK: CATEGORY_LOOK, define: define };
  if (root && root.document) { root.BGClub = root.BGClub || {}; root.BGClub.CATEGORY_LOOK = CATEGORY_LOOK; }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
