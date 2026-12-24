// 默契問答：各寫各的，兩邊都寫完才一起打開。題目在 tacit/sets，規則在 tacit/play，頁面在 tacit/pages。
import { css, time } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { homePage, roundPage, bookPage } from './tacit/pages.mjs';
import { pending, dayId, status } from './tacit/play.mjs';

export default {
  /** item 是某一回合就直接翻到那一回合（還沒寫的話，那一頁會請我先寫） */
  async open(app, item) {
    await css(import.meta.url, './tacit.css'); const x = item && app.store.get(item); await Promise.all([prefs.get('tacit:n'), ...app.store.list('round').filter((r) => !status(app, r).mine).slice(0, 12).map((r) => prefs.get('draft:tacit:' + r.id.slice(0, 13)))]);
    homePage(app); const r = x?.kind === 'answer' ? app.store.get(x.parent) : x; if (r?.kind === 'round') roundPage(app, r.id); else if (r?.kind === 'book') bookPage(app, 'own', r.id); else if (item) app.toast('那一回已經刪掉了');
  },
  brief(app) { const l = pending(app).filter(({ s }) => !s.mine && s.a.size), d = app.store.get(dayId(app.room.id, time.dayKey())), s = d && status(app, d); return l.length ? '「' + l[0].r.title + '」換你寫' : s && !s.mine && s.a.size ? '今天這題換你寫' : ''; }
};
