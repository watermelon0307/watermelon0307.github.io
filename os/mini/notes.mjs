// 共享筆記：一本大家一起寫的活頁筆記。第一頁是目次，點進去是排好版的一頁；同一頁可以好幾個人同時寫。
//   page     一頁：title、body（Markdown）、parent（在哪一頁底下）、pos、data { icon, tone, cover, cy, pics }；標記 star（我的書籤）、at（正在寫哪裡）
//   spot     某一頁的某個小標，發到聊天用：parent＝頁，title＝小標，data { n:同名的第幾個 }
//   edition  留下來的一版：parent＝頁，data { b:全文的檔案, v:版本, at, by, n, auto }
// 分工：md 讀寫格式、merge 合併、session 存檔、look 排版、tree 順序、page 一頁、edit 編輯、past 版次、out 匯出。
import { css } from '../social/kit.mjs';

export default {
  async open(app, item) {
    const [{ contents }, { openPage }, { resume }] = await Promise.all([import('./notes/index.mjs'), import('./notes/page.mjs'), import('./notes/session.mjs'), css(import.meta.url, './notes.css')]);
    contents(app); resume(app).catch(() => {});
    if (!item) return;
    const x = app.store.get(item), page = x?.kind === 'page' ? x : x && app.store.get(x.parent);
    if (!page) { app.toast('這一頁已經被刪掉了'); return; }
    await openPage(app, page.id, x.kind === 'spot' ? { head: x.title, nth: x.data.n || 0 } : {});
  },
  brief(app) {
    const list = app.store.list('page').sort((a, b) => b.changed - a.changed), x = list[0];
    return x ? '最近寫的是「' + (x.title || '沒有標題的一頁') + '」' : '';
  }
};
