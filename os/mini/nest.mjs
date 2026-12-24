// 共享空間：一起佈置的房間。畫家具的在 nest/ 的 iso、goods、seat⋯⋯，排成一張圖的在 scene，頁面在 pages 和 edit。
import { css } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { roomPage, roomsPage, newPage, roomsOf } from './nest/pages.mjs';
import { news } from './nest/tell.mjs';

export default {
  /** 直接回到上次待的那一間；一間都沒有就先挑房型 */
  async open(app, item) {
    await css(import.meta.url, './nest.css'); await Promise.all([prefs.get('nest:light'), prefs.get('nest:quiet'), prefs.get('nest:tab'), prefs.get('nest:last:' + app.room.id)]);
    const x = item && app.store.get(item), l = roomsOf(app), id = (x?.kind === 'visit' ? x.parent : x?.kind === 'room' ? x.id : null) || l.find((r) => r.id === prefs.peek('nest:last:' + app.room.id))?.id || l.at(-1)?.id;
    if (item && !x) { app.toast('那間房間已經收掉了'); return roomsPage(app); } return id ? roomPage(app, id, x?.data.o) : newPage(app, true);
  },
  brief(app) { const l = roomsOf(app).sort((a, b) => b.changed - a.changed), x = l[0]; return x ? (l.length > 1 ? l.length + ' 間，' : '') + (news(app, x.data).replace(/。$/, '') || '最近在「' + x.title + '」') : ''; }
};
