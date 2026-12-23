// 時光機給別的模組用的：
//   openHistory(物件 id)          打開「版本紀錄」抽屜（列出版本、差異、取名、還原、另存）
//   await pointBefore('匯入之前')  重要動作前留一個還原點；十分鐘內只留一次，失敗也不會擋住你
//   <Look o /> <Compare a b />    物件的唯讀樣子、兩個版本的差別
export { openHistory } from './drawer.mjs';
export { pointBefore, makePoint } from './points.mjs';
export { Look, Compare } from './look.mjs';
export { bringBack, saveCopy } from './past.mjs';
