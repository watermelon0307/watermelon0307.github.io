// ANGEL MINI：聊天室可以打開的小程式清單。每個小程式一個檔案，用到才載入。
//
// name 顯示的名字 · icon 圖示（os/social/icons.mjs）· tone 色（t0–t7）· group 分類 · sub 一句話說明
// only：'direct' 只在兩個人的聊天、'group' 只在群組；不寫＝都可以
// kinds：每種內容在聊天卡片上怎麼稱呼
// local：內容只在這台裝置，伺服器沒有這一種資料（不同步、不能發到聊天）
// also：抽屜裡多幾格 [[名字, 圖示, 色, 交給 open 的 item, 放哪一類], …]，同一個小程式的另一個入口；沒寫哪一類就跟在它後面
//
// 每個檔案 export default { open(app, item) {…}, brief(app) {…} }：
//   open  打開時畫第一頁；item 是從聊天卡片點進來的那一個（可能是 null）
//   brief 抽屜裡那一行小字，例如「下一個：星期六 14:00 開會」（可以不寫）
const A = (name, icon, tone, group, sub, kinds, load, more) => ({ name, icon, tone, group, sub, kinds, load, ...more });
export const GROUPS = [['life', '生活'], ['memory', '回憶'], ['play', '一起玩'], ['fandom', '同好'], ['room', '群組']];
export const APPS = {
  calendar: A('共同日程', 'calendar', 't0', 'life', '說好的事，誰會到', { event: '活動' }, () => import('./calendar.mjs')),
  todo: A('共同待辦', 'list-checks', 't2', 'life', '分工與期限', { list: '清單', task: '待辦' }, () => import('./todo.mjs')),
  notes: A('共享筆記', 'notebook', 't1', 'life', '筆記・Wiki・FAQ', { page: '筆記' }, () => import('./notes.mjs')),
  table: A('共享資料庫', 'table', 't6', 'life', '自己定欄位的表格', { sheet: '表格', row: '一列' }, () => import('./table.mjs')),
  board: A('參考板', 'pin', 't5', 'life', '貼照片、連結、便利貼', { board: '參考板', pin: '一張' }, () => import('./board.mjs'), { also: [['便利貼', 'sticky-note', 't1', 'notes']] }),
  project: A('專案管理', 'kanban', 't4', 'life', '看板、進度和文件', { project: '專案', card: '工作', log: '進度' }, () => import('./project.mjs')),
  files: A('檔案庫', 'folder', 't7', 'life', '共用檔案與版本', { folder: '資料夾', file: '檔案' }, () => import('./files.mjs')),
  study: A('一起學習', 'graduation', 't2', 'life', '番茄鐘、單字、題庫', { room: '自習室', deck: '單字卡', quiz: '題目', plan: '學習計畫' }, () => import('./study.mjs')),
  flow: A('自動化', 'workflow', 't7', 'life', '到時間就提醒', { rule: '規則' }, () => import('./flow.mjs')),
  forge: A('自訂小程式', 'wand', 't4', 'life', '做這裡專用的工具', { app: '小程式' }, () => import('./forge.mjs')),
  widget: A('共同小組件', 'smartphone', 't0', 'life', '日程與寵物放上主畫面', {}, () => import('./widget.mjs'), { local: true }),

  memory: A('共同記憶', 'heart-handshake', 't3', 'memory', '大家簽名才收錄', { memory: '記憶' }, () => import('./memory.mjs')),
  diary: A('共同日記', 'book-open', 't1', 'memory', '交換日記・一起寫', { book: '日記本', entry: '日記', note: '回覆' }, () => import('./diary.mjs')),
  album: A('共同相冊', 'images', 't0', 'memory', '照片・截圖・留言', { album: '相冊', photo: '照片' }, () => import('./album.mjs')),
  capsule: A('時間膠囊', 'hourglass', 't4', 'memory', '寫給以後的信', { capsule: '信' }, () => import('./capsule.mjs')),
  wish: A('願望牆', 'star', 't1', 'memory', '想一起做的事', { wish: '願望' }, () => import('./wish.mjs')),
  travel: A('旅行手帳', 'luggage', 't6', 'memory', '行程、花費、照片', { trip: '旅行', stop: '景點', cost: '花費', photo: '照片' }, () => import('./travel.mjs')),
  clips: A('共享收藏夾', 'bookmark', 't7', 'memory', '網站・句子・圖片', { clip: '收藏' }, () => import('./clips.mjs')),
  collage: A('回憶拼貼', 'layers', 't5', 'memory', '照片拼成一頁', { collage: '拼貼' }, () => import('./collage.mjs')),
  weekly: A('共同週報', 'newspaper', 't2', 'memory', '一起過的這一週', { week: '週報' }, () => import('./weekly.mjs')),
  yearbook: A('回憶冊', 'book-marked', 't3', 'memory', '同意後做成一本', { book: '回憶冊' }, () => import('./yearbook.mjs')),

  trail: A('好友足跡', 'footprints', 't6', 'memory', '一起完成的事', { step: '足跡' }, () => import('./trail.mjs')),

  pet: A('共同寵物', 'paw', 't5', 'play', '一起養育像素寵物', { pet: '寵物' }, () => import('./pet.mjs')),
  farm: A('像素農場', 'sprout', 't2', 'play', '播種・澆水・收成', { farm: '農場' }, () => import('./farm.mjs')),
  nest: A('共享空間', 'sofa', 't1', 'play', '裝飾專屬好友房間', { room: '房間' }, () => import('./nest.mjs')),
  tacit: A('默契問答', 'heart', 't3', 'play', '各自作答，寫完一起看', { round: '一輪問答' }, () => import('./tacit.mjs')),
  host: A('AI 主持人', 'drama', 't4', 'play', '海龜湯・猜詞・話題', { game: '一局' }, () => import('./host-game.mjs')),
  music: A('一起聽', 'headphones', 't0', 'play', '同一首歌，同一秒', { deck: '音樂台', track: '歌' }, () => import('./music.mjs')),
  cinema: A('一起看', 'clapperboard', 't7', 'play', '同步播放與彈幕', { show: '放映' }, () => import('./cinema.mjs')),
  draw: A('共同畫板', 'brush', 't5', 'play', '同一張紙，同時畫', { canvas: '畫' }, () => import('./draw.mjs')),
  cowrite: A('共同創作', 'feather', 't6', 'play', '小說、設定集與 OC', { work: '作品', part: '一段' }, () => import('./cowrite.mjs'), { also: [['同人創作室', 'palette', 't5', 'studio', 'fandom']] }),
  live: A('直播間', 'radio', 't3', 'play', '分享畫面給大家看', { live: '直播' }, () => import('./live.mjs')),
  arcade: A('小遊戲', 'gamepad', 't2', 'play', '一起玩，成績並排', { round: '一局', score: '成績', paper: '交換問卷' }, () => import('./arcade.mjs'), { also: [['猜番', 'lightbulb', 't6', 'guess', 'fandom'], ['交換問卷', 'mail', 't3', 'asks', 'fandom']] }),

  library: A('共同坑單', 'library', 't4', 'fandom', '誰看過、誰想看', { work: '作品', pitch: '安利', plan: '一起補', say: '一句話', scene: '名場面' }, () => import('./library.mjs')),
  watch: A('觀影清單', 'film', 't7', 'fandom', '想看、在看、看完', { film: '片子' }, () => import('./watch.mjs')),
  books: A('閱讀清單', 'book', 't1', 'fandom', '進度、畫線、短評', { book: '書', note: '書摘' }, () => import('./books.mjs')),
  swap: A('交換片單', 'repeat', 't2', 'fandom', '各交一份，一起打開', { round: '一次交換', pick: '片單', note: '感想' }, () => import('./swap.mjs')),
  talk: A('作品討論室', 'messages', 't0', 'fandom', '依進度看，不怕劇透', { topic: '討論', post: '發言', ep: '集數標題' }, () => import('./talk.mjs')),
  ranking: A('年度榜單', 'trophy', 't1', 'fandom', '各自投票，一起揭曉', { year: '榜單', pick: '提名' }, () => import('./ranking.mjs')),

  works: A('工坊', 'wand', 't4', 'room', '放作品與自己做的小工具', { work: '作品', say: '留言' }, () => import('./works.mjs'), { only: 'group' }),
  poll: A('投票', 'vote', 't0', 'room', '記名、匿名、限時', { poll: '投票' }, () => import('./poll.mjs'), { also: [['每週觀影會', 'popcorn', 't2', 'club', 'fandom']] }),
  faq: A('問答區', 'circle-help', 't6', 'room', '提問、回答、選解答', { ask: '問題', reply: '回答' }, () => import('./faq.mjs'))
};
export const kindName = (app, kind) => APPS[app]?.kinds?.[kind] || APPS[app]?.name || '內容';
