// ANGEL MINI：聊天室可以打開的小程式清單。每個小程式一個檔案，用到才載入。
//
// name 顯示的名字 · icon 圖示（os/social/icons.mjs）· tone 色（t0–t7）· group 分類 · sub 一句話說明
// only：'direct' 只在兩個人的聊天、'group' 只在群組；不寫＝都可以
// kinds：每種內容在聊天卡片上怎麼稱呼
//
// 每個檔案 export default { open(app, item) {…}, brief(app) {…} }：
//   open  打開時畫第一頁；item 是從聊天卡片點進來的那一個（可能是 null）
//   brief 抽屜裡那一行小字，例如「下一個：星期六 14:00 開會」（可以不寫）
const A = (name, icon, tone, group, sub, kinds, load, more) => ({ name, icon, tone, group, sub, kinds, load, ...more });
export const GROUPS = [['life', '生活'], ['memory', '回憶'], ['play', '一起玩'], ['fandom', '同好'], ['room', '群組']];
export const APPS = {
  calendar: A('共同日程', 'calendar', 't0', 'life', '說好的事，誰會到', { event: '活動' }, () => import('./calendar.mjs')),
  todo: A('共同待辦', 'list-checks', 't2', 'life', '一起列、分給誰、什麼時候要好', { list: '清單', task: '待辦' }, () => import('./todo.mjs')),
  notes: A('共享筆記', 'notebook', 't1', 'life', '一起寫的筆記、百科與常見問題', { page: '筆記' }, () => import('./notes.mjs')),
  table: A('共享資料庫', 'table', 't6', 'life', '自己定欄位的表格', { sheet: '表格', row: '一列' }, () => import('./table.mjs')),
  board: A('參考板', 'sticky-note', 't5', 'life', '照片、連結、便利貼貼在同一面牆', { board: '參考板', pin: '一張' }, () => import('./board.mjs')),
  project: A('專案管理', 'kanban', 't4', 'life', '看板、進度、文件和負責的人', { project: '專案', card: '工作', log: '進度' }, () => import('./project.mjs')),
  files: A('檔案庫', 'folder', 't7', 'life', '大家放的檔案，照資料夾整理', { folder: '資料夾', file: '檔案' }, () => import('./files.mjs')),
  study: A('一起學習', 'graduation', 't2', 'life', '番茄鐘、單字卡、互相出題', { room: '自習室', deck: '單字卡', quiz: '測驗' }, () => import('./study.mjs')),
  flow: A('自動化', 'workflow', 't7', 'life', '到時間提醒、有人加入就歡迎', { rule: '規則' }, () => import('./flow.mjs')),
  forge: A('自訂小程式', 'wand', 't4', 'life', '描述想要的工具，做一個只給這裡用的', { app: '小程式' }, () => import('./forge.mjs')),

  memory: A('共同記憶', 'heart-handshake', 't3', 'memory', '大家都同意才留下的事', { memory: '記憶' }, () => import('./memory.mjs')),
  diary: A('交換日記', 'book-open', 't1', 'memory', '輪流寫，或兩邊都寫好才打開', { book: '日記本', entry: '日記' }, () => import('./diary.mjs')),
  album: A('共同相冊', 'images', 't0', 'memory', '一起放照片，留言在照片下面', { album: '相冊', photo: '照片' }, () => import('./album.mjs')),
  capsule: A('時間膠囊', 'hourglass', 't4', 'memory', '寫給以後，到那天才打開', { capsule: '時間膠囊' }, () => import('./capsule.mjs')),
  wish: A('願望牆', 'star', 't1', 'memory', '想一起做的事，做到了就蓋章', { wish: '願望' }, () => import('./wish.mjs')),
  travel: A('旅行手帳', 'luggage', 't6', 'memory', '行程、景點、照片和花費', { trip: '旅行', stop: '景點', cost: '花費', photo: '照片' }, () => import('./travel.mjs')),
  clips: A('共享收藏夾', 'bookmark', 't7', 'memory', '連結、句子、圖片，存給彼此看', { clip: '收藏' }, () => import('./clips.mjs')),
  collage: A('回憶拼貼', 'layers', 't5', 'memory', '把照片和字排成一張紙', { collage: '拼貼' }, () => import('./collage.mjs')),
  weekly: A('共同週報', 'newspaper', 't2', 'memory', '這一週一起做了什麼', { week: '週報' }, () => import('./weekly.mjs')),
  yearbook: A('回憶冊', 'book-marked', 't3', 'memory', '大家都同意之後做成一本', { book: '回憶冊' }, () => import('./yearbook.mjs')),

  trail: A('好友足跡', 'footprints', 't6', 'memory', '一起做過的事，自己留下腳印', { step: '足跡' }, () => import('./trail.mjs')),

  pet: A('共同寵物', 'paw', 't5', 'play', '一起養，誰有空誰照顧', { pet: '寵物' }, () => import('./pet.mjs')),
  farm: A('像素農場', 'sprout', 't2', 'play', '一塊田、一起種，不在的時候也會長', { farm: '農場' }, () => import('./farm.mjs')),
  nest: A('共享空間', 'sofa', 't1', 'play', '擺家具、掛照片，來過會留下腳印', { room: '房間' }, () => import('./nest.mjs')),
  tacit: A('默契問答', 'heart', 't3', 'play', '各自作答，都寫完才看得到對方的', { round: '一輪問答' }, () => import('./tacit.mjs')),
  host: A('AI 主持人', 'drama', 't4', 'play', '海龜湯・猜詞・話題', { game: '一局' }, () => import('./host-game.mjs')),
  music: A('一起聽', 'headphones', 't0', 'play', '同一首歌、同一個進度', { deck: '音樂台', track: '歌' }, () => import('./music.mjs')),
  cinema: A('一起看', 'clapperboard', 't7', 'play', '同步播放，彈幕留在時間點上', { show: '放映' }, () => import('./cinema.mjs')),
  draw: A('共同畫板', 'brush', 't5', 'play', '同一張紙，同時畫', { canvas: '畫' }, () => import('./draw.mjs')),
  cowrite: A('共同創作', 'feather', 't6', 'play', '接力小說、設定集、一起養 OC', { work: '作品', part: '一段' }, () => import('./cowrite.mjs')),
  live: A('直播間', 'radio', 't3', 'play', '分享畫面給群裡的人看', { live: '直播' }, () => import('./live.mjs')),
  arcade: A('小遊戲', 'gamepad', 't2', 'play', '猜番、賓果、成分鑑定、百題問答', { round: '一局', score: '成績' }, () => import('./arcade.mjs')),

  library: A('共同坑單', 'library', 't4', 'fandom', '誰看過、誰想看、一起補', { work: '作品', pitch: '安利' }, () => import('./library.mjs')),
  watch: A('觀影清單', 'film', 't7', 'fandom', '想看的電影和影集，看完各自打分', { film: '片子' }, () => import('./watch.mjs')),
  books: A('閱讀清單', 'book', 't1', 'fandom', '一起讀，記錄頁數和畫線', { book: '書' }, () => import('./books.mjs')),
  swap: A('交換片單', 'repeat', 't2', 'fandom', '互相出一份，兩邊都交了才打開', { round: '一次交換' }, () => import('./swap.mjs')),
  talk: A('作品討論室', 'messages', 't0', 'fandom', '看到哪裡就看到哪裡的討論，不怕被雷', { topic: '討論', post: '發言' }, () => import('./talk.mjs')),
  ranking: A('年度榜單', 'trophy', 't1', 'fandom', '各自投，截止後一起揭曉', { year: '榜單' }, () => import('./ranking.mjs')),

  works: A('工坊', 'wand', 't4', 'room', '放作品與自己做的小工具', { work: '作品', say: '留言' }, () => import('./works.mjs'), { only: 'group' }),
  poll: A('投票', 'vote', 't0', 'room', '記名、匿名、限時', { poll: '投票' }, () => import('./poll.mjs')),
  faq: A('問答區', 'circle-help', 't6', 'room', '提問、回答、選出最有用的那一個', { ask: '問題', reply: '回答' }, () => import('./faq.mjs'))
};
export const kindName = (app, kind) => APPS[app]?.kinds?.[kind] || APPS[app]?.name || '內容';
