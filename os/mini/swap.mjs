// 交換片單：一個傳遞袋來回傳。各寫一份給對方，兩份都到了才一起拆；拆開之後一樣一樣看，看完蓋章。
// 誰寫給誰由伺服器抽，也由伺服器寫上去（supabase/migrations/20270332）。
import { css } from '../social/kit.mjs';
import { look, theme, todo } from './swap/deal.mjs';
import { home, watchDue } from './swap/home.mjs';
import { openRound } from './swap/round.mjs';

export default {
  async open(app, item) {
    await css(import.meta.url, './swap.css'); watchDue(app); home(app); if (!item) return;
    const x = app.store.get(item), r = x?.kind === 'pick' ? app.store.get(x.parent) : x;
    if (r) openRound(app, r.id); else app.toast('這一輪已經收掉了。');
  },
  brief(app) {
    const all = app.store.list('round', { sort: (a, b) => b.made - a.made }), now = all.find((r) => ['write', 'join', 'late'].includes(look(app, r).step)), left = todo(app).length;
    return now ? (look(app, now).step === 'join' ? '正在報名：' : '等你寫：') + theme(app, now) : left ? `還有 ${left} 樣沒動` : all.length ? `交換過 ${all.length} 次` : '';
  }
};
