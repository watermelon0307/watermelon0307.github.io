export const games = [
  [
    "猜歌大作戰",
    "SONG QUIZ",
    "1–8",
    "5–10",
    "#d4b2ff",
    "聽一段原創音樂，從四個歌名裡找出答案。",
  ],
  [
    "盲配音之夜",
    "DUB NIGHT",
    "2–8",
    "10–15",
    "#ffaabd",
    "看著畫面各自錄音，等到首映再聽大家的演出。",
  ],
  [
    "聲音模仿",
    "MIMIC",
    "1–8",
    "5–10",
    "#79edff",
    "聽完提示音，錄下你的模仿，票選最傳神的演出。",
  ],
  [
    "聲音猜謎",
    "SOUND QUIZ",
    "1–8",
    "5–10",
    "#ffcf76",
    "聽聽周遭熟悉的音效，猜猜它來自哪裡。",
  ],
  [
    "聲音傳話筒",
    "RELAY",
    "3–8",
    "5–10",
    "#91caff",
    "只聽上一棒的錄音，用自己的聲音把訊息傳下去。",
  ],
  [
    "即興劇場",
    "IMPROV",
    "2–8",
    "10–15",
    "#ffacf1",
    "抽取角色和情境，錄下你的即興小劇場。",
  ],
];
export const tracks = [
  "雨夜列車",
  "星空來信",
  "無人島日記",
  "夏日放映室",
  "霓虹快線",
  "午夜爵士館",
  "英雄遠征",
  "竹林深處",
  "放克電台",
  "馬戲團圓舞曲",
  "貓咪叫聲",
  "單車鈴聲",
  "蒸汽火車",
  "小狗吠叫",
  "雷雨聲",
  "雷射光束",
];
export const scripts = [
  [
    "動畫片場",
    "太空船長",
    "導航機器人",
    "等等！這裡怎麼有兩個月亮？",
    "報告船長，我們好像走錯星球了！",
  ],
  [
    "荒謬新聞台",
    "主播",
    "現場記者",
    "插播快訊！天空下起了布丁雨。",
    "我已經準備好湯匙了！",
  ],
  [
    "動物紀錄片",
    "旁白",
    "小貓",
    "這位獵人正在靠近獵物。",
    "是誰動了我的小魚乾？",
  ],
  [
    "廣告配音王",
    "店長",
    "客人",
    "這款鬧鐘讓你每天都能自然醒。",
    "因為它根本不會響嗎？",
  ],
  ["遊戲 NPC", "勇者", "守衛", "開門吧！我找到寶藏了！", "通關密語是什麼？"],
  [
    "異世界劇場",
    "魔法師",
    "飛龍",
    "這是我最後一個願望。",
    "想好了嗎？只能許一次喔！",
  ],
  ["音效片場", "風聲", "雷聲", "用聲音演出狂風。", "接著模仿打雷的聲音。"],
  [
    "反差配音",
    "害羞的船長",
    "暴躁的機器人",
    "能不能麻煩你讓我們降落？",
    "請先繫好安全帶！",
  ],
];
export const colors = ["#b7a1ff", "#a9d8ff", "#ffb4bd", "#ffdc88", "#a4ffd3"];
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem("vox:" + key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem("vox:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export type Custom = {
  title: string;
  questions?: { q: string; choices: string[] }[];
  plan?: number[];
  script?: string[];
  timing?: number;
};
export type Config = {
  game: number;
  count: number;
  mode: string;
  scene: number;
  plan: number[];
  limit: number;
  custom?: Custom;
};
export const base: Config = {
  game: 0,
  count: 10,
  mode: "經典模式",
  scene: 0,
  plan: [],
  limit: 8,
};
export type Player = {
  id: string;
  name: string;
  score: number;
  ready: boolean;
  lives: number;
  gain?: number;
  role: number;
  clip?: string;
  vote?: string;
  answer?: number;
};
export type Room = Config & {
  code: string;
  host: string;
  players: Player[];
  phase: string;
  index: number;
  round: number;
  question: number;
  options: number[];
  reveal: boolean;
  paused: boolean;
  serial: number;
  allowJoin?: boolean;
  local?: boolean;
  hosted?: boolean;
};
