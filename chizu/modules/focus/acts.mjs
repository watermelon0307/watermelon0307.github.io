// 專注的類型：決定島民在做什麼、在哪裡做，也是統計的分類。
import { store } from '../../core/store.mjs';

export const ACT = {
  read: { name: '閱讀', icon: 'book-open', color: '#8FA9CF', pose: 'read', isle: 'study', cat: 'study', doing: '在圖書館看書', props: [['library', -0.42, -0.02], ['books', 0.2, 0.42], ['lamp', 0.62, 0.02]] },
  study: { name: '學習', icon: 'graduation-cap', color: '#A9CC8E', pose: 'write', isle: 'study', cat: 'study', doing: '在書桌前寫字', props: [['desk', -0.38, 0.1], ['library', 0.5, -0.1], ['books', -0.02, 0.5]] },
  work: { name: '工作', icon: 'briefcase', color: '#D9AE78', pose: 'build', isle: 'dawn', cat: 'work', doing: '在蓋房子', props: [['wood', -0.1, 0.5], ['well', 0.62, 0.1]] },
  draw: { name: '繪畫', icon: 'palette', color: '#F0B7A8', pose: 'paint', isle: 'muse', cat: 'create', doing: '在庭院畫畫', props: [['studio', -0.48, -0.08], ['easel', 0.34, 0.22], ['flowers', 0.02, 0.52]] },
  write: { name: '寫作', icon: 'feather', color: '#C6A0B8', pose: 'write', isle: 'fluff', cat: 'create', doing: '在咖啡館寫稿', props: [['cafe', -0.44, -0.04], ['table', 0.46, 0.2]] },
  music: { name: '音樂', icon: 'music', color: '#F2C879', pose: 'music', isle: 'muse', cat: 'create', doing: '在練習演奏', props: [['piano', -0.42, 0.06], ['garland', 0.42, -0.06], ['flowers', 0.6, 0.3]] },
  code: { name: '程式', icon: 'code', color: '#8FC4C0', pose: 'code', isle: 'moon', cat: 'work', doing: '在科技工作室寫程式', props: [['lab', -0.42, -0.04], ['lamp', 0.5, 0.04]] },
  other: { name: '其他', icon: 'circle-dashed', color: '#C9BFAE', pose: 'sweep', isle: 'dawn', cat: null, doing: '在忙自己的事', props: [['cabin', -0.44, -0.06], ['mailbox', 0.2, 0.2], ['flowers', 0.5, 0.2]] }
};
export const ACT_IDS = Object.keys(ACT);
export const REST = { name: '休息', isle: 'fluff', doing: '在野餐', props: [['hammock', -0.42, 0.06], ['picnic', 0.2, 0.36], ['tree', 0.62, -0.1]] };

// 沒選類型時，從名稱和待辦的分類猜一個；猜不到就是其他，隨時可以改
const HINT = [['read', /閱讀|讀書|看書|小說|繪本|論文|\bread|読書|読む|독서|책 읽|읽기/i], ['music', /音樂|練琴|鋼琴|吉他|唱歌|作曲|編曲|樂器|\bmusic|piano|guitar|音楽|ピアノ|ギター|演奏|음악|피아노|기타 연습|연주/i], ['draw', /畫|插圖|素描|上色|草稿圖|\bdraw|paint|sketch|絵を|お絵かき|イラスト|그림|그리기/i], ['write', /寫作|寫稿|文章|日記|小說稿|部落格|企劃文案|\bwriting|essay|執筆|日記|글쓰기|원고|일기/i], ['code', /程式|寫扣|debug|除錯|網站|\bcode|coding|\bapp\b|プログラ|コーディング|코딩|프로그래밍/i], ['study', /學|背|單字|考|複習|作業|日文|英文|韓文|數學|物理|化學|歷史|課|題|\bstudy|homework|exam|勉強|復習|宿題|공부|복습|숙제|\bstudy|homework|exam|review/i], ['work', /工作|會議|報告|簡報|企劃|信件|客戶|報表|\bwork|report|meeting|email|仕事|会議|資料|レポート|업무|회의|보고서|\bwork|report|meeting/i]];
const FROM = { study: 'study', work: 'work', create: 'draw' };
export const guess = (title = '', category) => HINT.find(([, re]) => re.test(title))?.[0] || FROM[category] || 'other';
/** 一筆紀錄算哪一類 */
export function actOf(s) { if (ACT[s.act]) return s.act; const t = s.taskId && store.peek(s.taskId); return guess(s.title || t?.title || '', s.category || t?.category); }

// 十二種開始的方式。run 是要先做點別的（選、排、進房間），其他直接帶著設定開始
export const MODES = [
  { id: 'classic', name: '經典番茄鐘', icon: 'timer', desc: '專注 25 分，休息 5 分', set: { minutes: 25, restMin: 5 } },
  { id: 'custom', name: '自訂番茄鐘', icon: 'sliders-horizontal', desc: '專注與休息自己決定', ask: 'custom' },
  { id: 'up', name: '正向計時', icon: 'watch', desc: '不限時間，做多久記多久', set: { minutes: 0 } },
  { id: 'once', name: '倒數計時', icon: 'hourglass', desc: '設一次長度，做完就好', set: { once: true } },
  { id: 'loop', name: '循環專注', icon: 'repeat', desc: '專注與休息自動切換', ask: 'loop' },
  { id: 'task', name: '任務專注', icon: 'list-checks', desc: '綁一件待辦或一個習慣', ask: 'task' },
  { id: 'deep', name: '沉浸模式', icon: 'eye-off', desc: '全螢幕，不顯示時間', set: { deep: true } },
  { id: 'flow', name: '心流模式', icon: 'infinity', desc: '時間到了繼續往上數', set: { flow: true } },
  { id: 'steps', name: '多階段專注', icon: 'list-ordered', desc: '不同任務依序計時', go: '#/focus/plan' },
  { id: 'together', name: '共同專注', icon: 'users', desc: '和朋友同一個時間表', go: '#/focus/hall' },
  { id: 'coach', name: 'AI 自習室', icon: 'sparkle', desc: '把大任務拆成幾段', go: '#/focus/plan?ai=1' },
  { id: 'free', name: '自由休息', icon: 'coffee', desc: '隨時停下來，獎勵不變', set: { minutes: 0, free: true } }
];
export const modeOf = (id) => MODES.find((m) => m.id === id) || MODES[0];
