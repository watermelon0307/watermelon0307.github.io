// 常見目標的起步方案：都先從小的開始，一次最多三件。沒接 AI 時管家用這份。
import { readHabit, guessIcon } from './data.mjs';
import { guessIsle } from './world.mjs';

export const D = { type: 'daily' }, W = (times) => ({ type: 'weekly', times }), N = (n) => ({ type: 'every', n });
const PLANS = [
  { re: /早起|早睡|睡|熬夜|作息/, say: '先把晚上收好，早上就會容易一點。', list: [{ title: '睡前三十分鐘放下手機', quit: true, reminders: ['22:30'] }, { title: '關燈躺好', cue: '刷完牙', reminders: ['23:00'] }, { title: '起床後拉開窗簾', cue: '起床' }] },
  { re: /運動|瘦|體力|健身|跑步|變壯/, say: '一週三次就很夠，不想動的日子只走一小段。', list: [{ title: '出門走走', target: 15, unit: '分鐘', how: 'timer', tiny: '走到樓下' }, { title: '運動', schedule: W(3), tiny: '伸展兩分鐘' }, { title: '伸展', cue: '洗完澡' }] },
  { re: /日文|日語|英文|英語|韓文|韓語|語言|外文|單字|檢定/, say: '每天一點點，比週末一次讀完記得牢。', list: [{ title: '背單字', target: 10, unit: '個', tiny: '看一個單字' }, { title: '聽一段外語', target: 10, unit: '分鐘', how: 'timer', cue: '通勤時' }, { title: '開口念一段', schedule: W(3) }] },
  { re: /閱讀|看書|讀書|書/, say: '書放在看得到的地方，先讀一頁就好。', list: [{ title: '看書', target: 15, unit: '分鐘', how: 'timer', tiny: '讀一頁' }, { title: '記下一句喜歡的話', schedule: W(3), cue: '看完書' }] },
  { re: /考試|功課|念書|唸書|複習|作業|學測|指考/, say: '固定的時間比較長的時間重要。', list: [{ title: '複習今天學的', target: 25, unit: '分鐘', how: 'timer', reminders: ['20:00'], tiny: '翻開筆記' }, { title: '準備好明天要用的東西', cue: '念完書' }] },
  { re: /喝水|水腫|健康|養生|吃得/, say: '先把水喝夠，再慢慢加別的。', list: [{ title: '喝水', target: 6, unit: '杯' }, { title: '吃一份蔬菜', cue: '晚餐時' }, { title: '曬曬太陽', schedule: W(4) }] },
  { re: /整理|打掃|收納|房間|家務|斷捨離/, say: '一次只收一個角落。', list: [{ title: '桌面歸位', cue: '睡前', tiny: '收一樣東西' }, { title: '丟掉一樣用不到的', schedule: W(3) }, { title: '整理房間', schedule: { type: 'weekdays', days: [6] } }] },
  { re: /畫|寫作|創作|小說|音樂|琴|吉他|作品/, say: '每天碰一下就好，不用每天有成品。', list: [{ title: '畫一小張', re: /畫/, target: 15, unit: '分鐘', how: 'timer', tiny: '畫一條線' }, { title: '寫三行', re: /寫|小說|創作|作品/, tiny: '寫一句' }, { title: '練琴', re: /琴|吉他|音樂/, target: 15, unit: '分鐘', how: 'timer', tiny: '彈一個音階' }] },
  { re: /手機|滑|社群|拖延|遊戲|含糖|飲料|宵夜|抽菸|菸|熬/, say: '先挑一個時段守住，沒守住也只是記下來。', list: [{ title: '吃飯時不滑手機', re: /手機|滑|社群/, quit: true }, { title: '睡前不滑手機', re: /手機|滑|社群/, quit: true, reminders: ['22:30'] }, { title: '先做五分鐘再說', re: /拖延/, target: 5, unit: '分鐘', how: 'timer' }, { title: '今天沒喝含糖飲料', re: /含糖|飲料/, quit: true }, { title: '晚上十點後不吃宵夜', re: /宵夜/, quit: true }, { title: '今天沒抽菸', re: /菸/, quit: true }] },
  { re: /放鬆|壓力|焦慮|心情|情緒|冥想|累/, say: '先留幾分鐘給自己。', list: [{ title: '閉眼深呼吸', target: 3, unit: '分鐘', how: 'timer', tiny: '吸一口氣' }, { title: '寫一件今天的好事', cue: '睡前' }, { title: '出門曬太陽', schedule: W(3) }] },
  { re: /貓|狗|寵物|兔|毛孩/, say: '固定的時間陪牠，牠會記得。', list: [{ title: '陪牠玩', target: 15, unit: '分鐘', how: 'timer' }, { title: '幫牠梳毛', schedule: N(3) }, { title: '換乾淨的水' }] },
  { re: /植物|盆栽|花/, say: '看一眼土，乾了再澆。', list: [{ title: '看看植物的土', schedule: N(3) }, { title: '幫植物轉個方向', schedule: { type: 'weekdays', days: [7] } }] }, { re: /存錢|省錢|記帳|理財/, say: '先知道錢去哪了。', list: [{ title: '記今天的帳', reminders: ['21:30'], tiny: '記一筆' }, { title: '看一次這週的花費', schedule: { type: 'weekdays', days: [7] } }] }
];
export const full = (x) => ({ target: 1, unit: '次', schedule: D, reminders: [], cue: '', ...x, re: undefined, isle: guessIsle(x.title), icon: guessIcon(x.title) });
/** 沒有 AI 時的計畫：找得到方案就用方案，找不到就把那句話變成一個小習慣 */
export function planFor(text) {
  const t = String(text || '').trim(), p = PLANS.find((x) => x.re.test(t)); if (p) { const l = p.list.filter((x) => !x.re || x.re.test(t)); return { say: p.say, list: (l.length ? l : p.list).slice(0, 3).map(full) }; }
  const r = readHabit(t.replace(/^(我)?(想要?|希望|打算)/, '')); return { say: '先從一件小事開始，穩了再加。', list: r.title ? [full({ ...r, tiny: '只做兩分鐘' })] : [] };
}
