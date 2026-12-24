// 作品討論室：看到哪裡，聊到哪裡。一部作品是一本還沒裁開的書，每個人把書籤夾在自己看到的那一話；
// 後面寫了什麼，伺服器不會送到還沒看到那裡的裝置（supabase/migrations/20270332），所以不會被雷。
import { css } from '../social/kit.mjs';
import { marks } from './store.mjs';
import { Feed } from './talk/feed.mjs';
import { Seen } from './talk/seen.mjs';
import { shelf } from './talk/shelf.mjs';
import { openTopic } from './talk/topic.mjs';
import { at } from './talk/words.mjs';

export default {
  async open(app, item) {
    await css(import.meta.url, './talk.css');
    app.feed = await new Feed(app).load(); app.on(() => app.feed.stop()); app.seen = new Seen(app); shelf(app);
    if (!item) return; const x = app.store.get(item), t = x?.kind === 'post' ? app.feed.topicOf(x) : x;
    if (!t) { app.toast('這一則已經不在了。'); return; }
    if (x === t) { openTopic(app, t.id); return; }
    const u = app.feed.unit(x); if (app.feed.can(x, t)) openTopic(app, t.id, { u, id: x.id }); else { openTopic(app, t.id); app.toast(`這則寫的是${at(t, u)}，看到那裡就打得開。`); }
  },
  brief(app) {
    const s = app.store, me = app.me, all = s.list('topic'); if (!all.length) return '';
    const t = all.sort((a, b) => b.changed - a.changed)[0], u = marks(t, 'pass').find((m) => m.p === me)?.v?.u || 0;
    return all.length > 1 ? `${all.length} 本，最近是《${t.title}》` : u ? `《${t.title}》看到${at(t, u)}` : `《${t.title}》`;
  }
};
