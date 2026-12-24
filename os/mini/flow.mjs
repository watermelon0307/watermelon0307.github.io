// 自動化：「當…就…」的規則，畫成一條音樂盒的紙帶。
//   flow/list.mjs 主頁與紀錄   flow/edit.mjs 寫一條規則   flow/tape.mjs 紙帶   flow/rules.mjs 資料（這裡的規則＋群組機器人的）
//   flow/words.mjs 規則念起來是什麼   flow/when.mjs 接下來是什麼時候（跟資料庫同一套算法）
// 資料：rule { data:{ on, do } }，state 空的＝在跑、off＝停著；run 是伺服器自己寫的紀錄。真的動手的是資料庫（20270331_warmth_link_flow.sql）：
// 每分鐘看一次，同一條規則的同一次只會做一次；這台主機沒有排程的話，有人打開這裡就把到時間的補做。
import { css } from '../social/kit.mjs';
import * as time from '../social/time.mjs';

export default {
  async open(app, item) { const [{ home }] = await Promise.all([import('./flow/list.mjs'), css(import.meta.url, './flow.css')]); home(app, item); },
  brief(app) {
    const l = app.store.list('rule').filter((x) => x.state === ''), next = Math.min(...l.map((x) => x.due || Infinity)); if (!l.length) return '';
    return app.config.off ? '全部先停著' : next < Infinity ? '下一次 ' + time.at(next) : l.length + ' 條規則等著';
  }
};
