// 一起學習：自習室、單字卡、互相出題，在同一張書桌上。
//   study/desk.mjs 書桌（主頁）   study/room.mjs 坐下、開始、記時間   study/clock.mjs 鐘怎麼算   study/beat.mjs 每秒與換段
//   study/book.mjs 桌上那本書     study/focus.mjs 專注畫面           study/record.mjs 讀書紀錄
//   study/cards.mjs 單字卡        study/drill.mjs 背                 study/recall.mjs 什麼時候再看一次、貼上怎麼看懂
//   study/quiz.mjs 考卷           study/quizmake.mjs 出題             study/pen.mjs 手寫的筆劃
// 資料：room 一張桌子（標記 here＝座位）、log 每人每月一列、deck 一疊、word 一張（標記 know＝我記得多少）、quiz 考卷、sheet 答案卷。
// 伺服器那一半在 20270331_warmth_link_flow.sql：對答案、一次放很多張、換段的通知。
import { css } from '../social/kit.mjs';
import { read, week, minutes } from './study/clock.mjs';
import { dayKey } from '../social/time.mjs';

export default {
  async open(app, item) { const [{ desk }] = await Promise.all([import('./study/desk.mjs'), css(import.meta.url, './study.css')]); desk(app, item); },
  brief(app) {
    const s = app.store, x = s.list('room')[0], r = x && read(x.data, s.now());
    if (r) { const n = x.marks.filter((m) => m.k === 'here' && m.v?.s === x.data.s).length; return n ? n + ' 個人正在讀' : ''; }
    const day = dayKey(s.now()), sum = minutes(s.list('log'), app.me, week(day)).reduce((a, b) => a + b, 0); return sum ? '這個禮拜讀了 ' + (sum < 60 ? sum + ' 分鐘' : Math.floor(sum / 60) + ' 小時' + (sum % 60 ? ' ' + sum % 60 + ' 分' : '')) : '';
  }
};
