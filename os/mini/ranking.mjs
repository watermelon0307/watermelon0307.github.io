// 年度榜單：一起訂獎項、提名、各自投票。票在開票之前誰都看不到（放在別人的裝置拿不到的地方），
// 截止之後由伺服器算好名次（supabase/migrations/20270332），一個信封一個信封拆，最後印成一張海報。
import { css } from '../social/kit.mjs';
import { Poll } from './ranking/poll.mjs';
import { home, progress } from './ranking/home.mjs';
import { openAward, openYear } from './ranking/year.mjs';
import { openBallot } from './ranking/ballot.mjs';

export default {
  async open(app, item) {
    await css(import.meta.url, './ranking.css'); app.poll = new Poll(app); app.poll.watch(); app.on(() => app.poll.stop()); home(app); if (!item) return;
    const s = app.store, x = s.get(item), aw = x?.kind === 'nominee' ? s.get(x.parent) : x?.kind === 'award' ? x : null, y = x?.kind === 'year' ? x : s.get((aw || x)?.parent);
    if (y?.kind !== 'year') { app.toast('這份榜單已經收掉了。'); return; }
    openYear(app, y.id); if (aw) (app.poll.closed(y) ? openAward : openBallot)(app, y.id, aw.id);
  },
  brief(app) {
    const y = app.store.list('year', { sort: (a, b) => b.made - a.made })[0]; if (!y) return ''; const poll = app.poll || new Poll(app); if (poll.closed(y)) return y.title + '開票了';
    const { all, mine } = progress({ ...app, me: app.me, store: app.store, poll }, y); return y.title + (all > mine ? `，還有 ${all - mine} 項沒投` : all ? '，你都投完了' : '，等大家提名');
  }
};
