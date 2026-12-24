// 一句話 → 骨架、名字、欄位（沒有模型的時候）。每一條都是真的有人會這樣說的話。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import '../../chizu/core/kinds.mjs';
import { TEMPLATES } from '../../chizu/modules/genesis/templates/index.mjs';
import { rankTemplates, enough } from '../../chizu/modules/genesis/generate/rank.mjs';
import { composeDraft, buildDraft } from '../../chizu/modules/genesis/generate/compose.mjs';
import { nameIn, guessField, listed } from '../../chizu/modules/genesis/generate/words.mjs';
import { sameSense } from '../../chizu/modules/genesis/generate/alike.mjs';
import { mainTable, ownTables } from '../../chizu/modules/genesis/generate/pages.mjs';
import { validateApp } from '../../chizu/genesis/validate.mjs';

after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));                                   // 有些模組會一直等著，測完就結束

const hit = (said) => { const [b] = rankTemplates(said); return enough(b) ? b.t.id : null; };
const owners = new Map(); for (const t of TEMPLATES) for (const w of t.words.split(/\s+/)) owners.set(w, [...(owners.get(w) || []), t.id]);

test('每一個骨架關鍵字單獨說、放進常用的句型，都叫得到有它的骨架', () => {
  const says = { X: (w) => w, 'X App': (w) => `我想做一個${w} App`, 'X工具': (w) => `我想做一個${w}工具`, 'X系統': (w) => `幫我做一套${w}系統`, 'X網站': (w) => `做一個${w}網站`, 'X管理器': (w) => `${w}管理器`, '記錄X': (w) => `幫我記錄${w}`, '可以嗎': (w) => `可以幫我做一個${w}的 App 嗎？` };
  const bad = []; for (const [how, say] of Object.entries(says)) for (const [w, ids] of owners) { const got = hit(say(w)); if (!ids.includes(got)) bad.push(`${how}：${w} → ${got || '沒有'}（${ids}）`); }
  assert.ok(owners.size > 480, `關鍵字少了：${owners.size}`); assert.deepEqual(bad, []);
});

test('只沾到一兩個字、講的是別件事，就不亂套骨架', () => {
  for (const s of `健身房器材維修單|記錄我家貓咪的體重和看醫生|幫我記錄貓咪體重|綠色的記事本|書桌|生日派對邀請名單|電影院工讀排班|停車費分攤|車子保養紀錄|手工皂配方|鄰居借東西登記|班級座位表|球隊出賽名單|水電抄表|小孩的聯絡簿|公文收發登記|房客繳租紀錄|釣魚紀錄|狗狗散步紀錄|花店員工排班|歌仔戲劇團演出|書法練字|畫展志工排班|日光燈更換紀錄|郵票收藏|票選班長|咖啡豆收藏，記產地、烘焙度、風味、價格`.split('|')) assert.equal(hit(s), null, `${s} → ${hit(s)}`);
});

test('常聽到的說法叫得到對的骨架', () => {
  const want = { '我想做一個重訓 App': 'workout', 日誌: 'diary', 食材: 'recipes', 單字: 'nihongo', 生日: 'countdown', 露營: 'trip', '我看過的書': 'reading', '幫我追蹤每天喝水': 'habits', '記錄每天花多少錢': 'ledger', 旅行日記: 'trip', 寶寶日記: 'diary', 手機遊戲收藏: 'pokedex', 幫我記錄遊戲: 'pokedex', '遊戲 App': 'arcade', 書店庫存: 'stock', 音樂節行程: 'trip', 家庭會議紀錄: 'meeting', 社區團購訂單系統: 'orders', 我最近開始健身想做一個訓練紀錄App: 'workout', 購物清單: 'groceries', 形象網站: 'portfolio', 客戶的生日提醒: 'countdown', 說明書: 'wiki', '嗨，我想要一個讓全家一起用的買菜清單，謝謝': 'groceries' };
  for (const [s, id] of Object.entries(want)) assert.equal(hit(s), id, s);
});

test('規格裡提到的應用名稱全部對得到骨架', () => {
  const want = { 記帳: 'ledger', 購物: 'groceries', 收納: 'storage', 生活日誌: 'diary', 背單字: 'nihongo', 題庫: 'quizbank', 課表: 'timetable', 錯題本: 'mistakes', 'OC 管理': 'oc', 人物關係: 'oc', 世界觀: 'lore', GDD: 'gdd', 任務系統: 'quests', 道具圖鑑: 'pokedex', 動漫: 'anime', 電影: 'tickets', 書籍: 'reading', 音樂: 'vinyl', 庫存: 'stock', 訂單: 'orders', CRM: 'crm', 報價: 'quote', 部落格: 'blog', 作品集: 'portfolio', 知識網站: 'wiki', 日程: 'planner', 習慣: 'habits', 年度計畫: 'yearplan', 翻譯: 'translate', 摘要: 'digest', 研究: 'research', 寫作: 'writer', 儀表板: 'dashboard', 統計: 'dashboard', 圖表: 'dashboard', 解謎: ['arcade', 'riddle'], 拼圖: 'arcade', 益智小遊戲: 'arcade', 專案管理: 'project', 會議: 'meeting', 任務分配: 'project', 參考板: 'moodboard', 色卡: 'palette', 素材管理: 'moodboard', 'API 工具': 'apitest', 測試面板: 'apitest', 日誌: 'diary', 吉祥物: 'pet', 房間: 'pet', 休閒互動: 'arcade', 動漫收藏館: 'anime', 'OC 管理器': 'oc', 日文學習: 'nihongo', 遊戲策劃: 'gdd', 個人手帳: 'planner', 生活記帳: 'ledger', 分鏡工坊: 'storyboard', 世界觀資料庫: 'lore' };
  for (const [s, id] of Object.entries(want)) for (const say of [s, `我想做一個${s} App`, `幫我做${s}`]) assert.ok([].concat(id).includes(hit(say)), `${say} → ${hit(say)}，要 ${id}`);
});

test('名字只留要做的東西，不留「幫我做一個」「可以嗎」', () => {
  const same = `我想做一個記帳 App|我想要做一個記帳 App|我要做一個記帳 App|我要建立一個記帳 App|我要設計一個記帳 App|我想要設計一個記帳 App|幫我做一個記帳 App|請幫我做一個記帳 App|可以幫我做一個記帳的 App 嗎|可不可以幫我做一個記帳的 App|能不能做一個記帳 App|能幫我做個記帳 App 嗎？|做一個記帳 App|做個記帳 App 吧|我想做個記帳的小程式|來一個記帳 App|給我一個記帳 App|我需要一個記帳 App|我想要一個記帳 App|想要一個記帳的 App|有沒有辦法做一個記帳 App|芝芝，幫我做一個記帳 App|芝芝幫我做一個記帳 App|麻煩幫我做一個記帳 App，謝謝|拜託做一個記帳 App|可以做一個記帳 App 給我嗎|想請你做一個記帳 App|我想請芝芝幫忙做一個記帳 App|幫我弄一個記帳 App|幫我寫一個記帳程式|幫我寫個記帳程式|幫我生成一個記帳 App|生成記帳 App|建立記帳 App|新增一個記帳 App|開發一個記帳 App|製作一個記帳 App|打造一個屬於我的記帳 App|打造我專屬的記帳 App|做一個我自己用的記帳 App|做一個簡單的記帳 App|做一個可愛的記帳 App|做一個很簡單的記帳 App|做一個好看又好用的記帳 App|有沒有記帳 App|想做記帳 App|我想記帳|記帳|記帳 App|記帳用的 App|一個記帳 App|幫我做一款記帳 App|幫我做一套記帳軟體|嗨，可以做一個記帳 App 嗎|你好，我想做一個記帳的應用|我最近想做一個記帳 App|我們想做一個記帳 App|希望有一個記帳 App|先做一個記帳 App|幫我搭建一個記帳應用`.split('|');
  assert.ok(same.length >= 60, String(same.length)); for (const s of same) assert.equal(nameIn(s), '記帳', s);
  const more = { '做一個 OC 管理器': 'OC 管理器', '我想要做一個 OC 管理器，能記錄角色': 'OC 管理器', '我要建立一個 OC 管理器': 'OC 管理器', 做一個動漫收藏館: '動漫收藏館', 做個人網站: '個人網站', 做一個個人網站: '個人網站', 做一個人物關係圖: '人物關係圖', '做一個一個人的旅行紀錄': '一個人的旅行紀錄', '做一個給小孩玩的猜謎遊戲': '猜謎遊戲', '我想做一個叫「小錢包」的記帳 App': '小錢包', '做一個記帳 App，名字叫小錢包': '小錢包', '做一個名叫小錢包的記帳 App': '小錢包', '做一個叫小錢包的 App': '小錢包', 我想做菜: '做菜', 幫我做寫作工具: '寫作工具', '咖啡豆收藏，記產地、烘焙度': '咖啡豆收藏' };
  for (const [s, n] of Object.entries(more)) assert.equal(nameIn(s), n, s);
  for (const s of ['我想做一個能記錄每天喝水的 App', '幫我記錄重訓', '可以記下每天看了什麼、花了多少錢、心情怎麼樣的地方', '提醒我每天喝水']) assert.equal(nameIn(s), '', s);
});

const fieldsOf = (d) => { const { spec } = buildDraft(d), t = mainTable(spec); return { spec, t, names: [t.titleName, ...t.fields.map((f) => f.name)] }; };
const twins = (t) => { const l = [{ name: t.titleName }, ...t.fields]; return l.flatMap((a, i) => l.slice(i + 1).filter((b) => sameSense(a.name, b.name, t)).map((b) => `${a.name}＝${b.name}`)); };

test('意思一樣的欄位只留一個：姓名就是名字、性格就是個性、人物關係就是認識的人', () => {
  const d = composeDraft('我要做一個 OC 管理器，能記錄角色姓名、生日、性格、立繪、世界觀及人物關係。'), { t, names } = fieldsOf(d);
  assert.equal(d.template, 'oc'); assert.equal(d.name, 'OC 管理器'); assert.deepEqual(d.changes.map((c) => c.title), []); assert.deepEqual(twins(t), []);
  for (const n of ['名字', '生日', '個性', '頭像', '立繪及差分', '世界觀', '認識的人', '標籤', '語音素材', '3D 模型']) assert.ok(names.includes(n), n);
  for (const [a, b, yes] of [['角色姓名', '名字', true], ['書名', '名稱', true], ['負責的人', '誰做', true], ['出現的地點', '在哪裡找到', true], ['收集到了沒', '收集到了', true], ['作品評分', '喜好度', true], ['公司名稱', '公司', false], ['難度', '評分', false], ['生日', '日期', false], ['頭像', '立繪', false], ['座位', '地點', false]]) assert.equal(sameSense(a, b, { name: '角色', titleName: '名字', fields: [] }), yes, `${a}／${b}`);
});

test('首頁的八個靈感做出來剛剛好：沒有多一欄怪欄位，也沒有兩個一樣的', () => {
  const ideas = { '動漫收藏館，記錄看過的作品、評分、進度和標籤': 'anime', 'OC 管理器，放角色的設定、立繪、關係和故事': 'oc', '日文學習 App，背單字、看例句，記得哪些還不熟': 'nihongo', '個人記帳，記每天的花費和分類，看這個月花到哪裡': 'ledger', '遊戲圖鑑，記怪物、道具、出現的地點和收集到了沒': 'pokedex', '虛擬桌寵，可以餵牠、陪牠玩，看牠的心情': 'pet', '專案管理，看板、期限、負責的人和進度': 'project', '個人網站，放自我介紹、作品和文章': 'portfolio' };
  for (const [s, id] of Object.entries(ideas)) { const d = composeDraft(s); assert.equal(d.template, id, s); assert.deepEqual(d.changes.map((c) => c.title), [], s); for (const t of ownTables(d.base)) assert.deepEqual(twins(t), [], `${s}：${t.name}`); }
});

test('骨架真的沒有的欄位還是會加；說法不同但有兩種圖時兩種都留', () => {
  const add = (s) => composeDraft(s).changes.map((c) => c.title.match(/多一欄「(.+)」/)?.[1]).filter(Boolean);
  assert.deepEqual(add('動漫收藏館，記錄作品、評分、作者'), ['作者']); assert.deepEqual(add('讀書紀錄，記書名、作者、出版社、評分、購買日期'), ['出版社', '購買日期']); assert.deepEqual(add('旅行手冊，記行程、住宿、行李'), []);
  const d = composeDraft('模型收藏，記照片、包裝圖、品牌、比例、價格'), n = fieldsOf(d).names; for (const x of ['照片', '包裝圖', '品牌', '比例', '價格']) assert.ok(n.includes(x), `${x}：${n}`);
});

test('聲音、影片、3D 模型是放檔案的欄位，只收那一種，做出來能直接聽、直接看', () => {
  for (const n of ['語音', '錄音', '音檔', '語音素材', '角色配音']) { const f = guessField(n); assert.equal(f.type, 'file', n); assert.equal(f.accept, 'audio/*', n); }
  for (const n of ['3D 模型', '模型', '三維模型', '3D']) { const f = guessField(n); assert.equal(f.type, 'file', n); assert.match(f.accept, /\.glb.*\.obj/, n); } for (const n of ['影片', '短片', '宣傳影片']) assert.equal(guessField(n).accept, 'video/*', n);
  const { spec, t } = fieldsOf(composeDraft('舞台道具資料，記尺寸、語音、影片、3D 模型')), one = JSON.stringify(spec.pages.find((p) => p.of === t.id)); for (const type of ['audio', 'video', 'model3d']) assert.ok(one.includes(`"type":"${type}"`), type); assert.deepEqual(validateApp(spec).filter((x) => x.level === 'error'), []);
  const row = Object.fromEntries(listed('分鏡表，記鏡號、畫面、景別、運鏡、秒數、台詞、音效').map((f) => [f.name, f.type])); assert.equal(row.畫面, 'image'); assert.equal(row.秒數, 'number'); assert.equal(row.景別, 'select'); assert.equal(row.運鏡, 'select');
});
test('給哪裡用：說了電腦用的就先照電腦排，名字不帶那幾個字；說的是內容就不算', () => {
  const at = (s, o) => { const d = composeDraft(s, o), x = buildDraft(d).spec; return [d.device, x.name, x.nav.type, x.device || null]; };
  assert.deepEqual(at('做一個手機用的記帳 App'), ['phone', '記帳', 'bottom', 'phone']); assert.deepEqual(at('電腦版的專案管理'), ['desktop', '專案管理', 'side', 'desktop']); assert.equal(at('我想做一個在 iPad 上用的手帳')[0], 'tablet'); assert.equal(at('給平板用的讀書筆記')[1], '讀書筆記');
  for (const s of ['手機殼收藏', '手機用量紀錄', '電腦版本管理', '電腦零件收藏', '手機和電腦都能用的記帳']) assert.equal(at(s)[0], null, s); assert.deepEqual(at('記帳', { device: 'desktop' }).slice(2), ['side', 'desktop'], '畫面上選的'); assert.equal(at('記帳', { device: 'all' })[3], null); assert.equal(at('手機用的記帳', { device: 'desktop' })[0], 'desktop', '畫面上選的優先');
});
test('簡繁對照表載好之後（瀏覽器裡是後來才載的），關鍵字和同義的欄位一樣對得到', async () => {
  const all = TEMPLATES.flatMap((t) => t.words.split(/\s+/).filter(Boolean)), read = () => all.map((w) => rankTemplates(`我想做一個${w} App`)[0]?.t.id || ''), before = read(), [{ warmFind, foldText }, { sameSense }] = await Promise.all([import('../../chizu/core/find.mjs'), import('../../chizu/modules/genesis/generate/alike.mjs')]), t = { name: '帳目', fields: [] };
  assert.ok(sameSense('花費', '金額', t)); await warmFind(); assert.notEqual(foldText('費'), '費', '對照表真的載進來了'); assert.ok(sameSense('花費', '金額', t)); assert.deepEqual(composeDraft('記帳，記每天的花費和分類').changes, []); const after = read(); assert.deepEqual(all.filter((w, i) => before[i] !== after[i]), []);
});
