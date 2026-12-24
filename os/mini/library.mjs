// 共同坑單：每個人自願從自己的坑單挑作品放進來，隨時收回。這裡是首頁；其他頁面：
//   library-share 挑要分享的 · library-pages 作品清單與一部作品 · library-venn 比對 · library-pitch 互相安利 · library-plan 一起補番與紀念冊 · library-core 算法
// 分享、收回一律走 warmth_link_club_share；作品本身不屬於誰，最後一個人收回就整筆消失。
import { h, icon, btn, section, list, row, name, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { den } from '../den/store.mjs';
import { spine } from '../den/covers.mjs';
import { locked, lockBar } from './parts.mjs';
import { shelf, gems, drift, val, askAI, SHOWS } from './library-core.mjs';
import { cover, denItems, namer, who } from './club-kit.mjs';
import { venn, openPair } from './library-venn.mjs';
import { openList, openWork, openReverse } from './library-pages.mjs';
import { openShare } from './library-share.mjs';
import { pitchCard, openPitch, openPitches, writePitch, forMe } from './library-pitch.mjs';
import { planCard, openPlan, makePlan, openMemory, memoryBook } from './library-plan.mjs';
await css(import.meta.url, './library.css');

export default {
  async open(app, item) {
    home(app); const id = item?.id || item, x = id && app.store.get(id);
    if (x) { const up = x.parent && app.store.get(x.parent), to = up || x; ({ work: openWork, pitch: openPitch, plan: (a, i) => (to.state === 'done' ? openMemory : openPlan)(a, i) })[to.kind]?.(app, to.id); } else if (id) app.toast('這個已經不在了');
    tidy(app).catch(() => {});
  },
  brief(app) { const n = app.store.list('work').length; return n ? n + ' 部作品' : ''; }
};

/** 我的坑單改過了（看到第幾集、換了狀態、刪掉），分享出去的那一份跟著改 */
async function tidy(app) {
  const s = app.store; if (locked(app) || !s.list('work').some((w) => val(w, app.me))) return;
  await den.ready(); await den.sync(); if (den.state !== 'ok') return;   // 還沒跟雲端對過，就不知道是真的刪了還是還沒下載
  const all = denItems(); if (!all.length) return; const d = drift(s.list('work'), app.me, all); if (!d.put.length && !d.off.length) return;
  for (let i = 0; i < d.put.length || i === 0; i += 300) await rpc('club_share', { p_room: app.room.id, p_put: d.put.slice(i, i + 300), p_off: i ? [] : d.off }); await s.sync();
}

function home(app) {
  const s = app.store, direct = app.room.direct;
  app.page((v) => {
    v.title('共同坑單', { sub: app.room.title });
    v.right(app.more(() => [!locked(app) && { icon: 'library', label: '我分享的', run: () => openShare(app) }, locked(app) && s.list('work').some((w) => val(w, app.me)) && { icon: 'undo', label: '收回我分享的', run: () => openShare(app) }]));
    const all = (title, ids, o) => openList(app, { title, ids: ids.map((w) => w.id), ...o });
    v.draw(() => {
      const works = s.list('work'), S = shelf(works, app.room.people.map((p) => p.id)), lock = locked(app), mine = works.some((w) => val(w, app.me)), you = direct ? app.room.info.peer?.id || app.room.others[0]?.id : null;
      const plans = s.list('plan', { where: (x) => x.state !== 'done' }).sort((a, b) => b.changed - a.changed), done = s.list('plan', { state: 'done' }).sort((a, b) => (b.data.done || '').localeCompare(a.data.done || '')), letters = s.list('pitch').filter((x) => forMe(app, x)), pitches = s.list('pitch').length;
      v.foot(lock ? null : !mine ? btn('挑作品分享', () => openShare(app), { kind: 'main', icon: 'plus', key: 'share' }) : [btn('安利', () => writePitch(app), { icon: 'send', key: 'pitch' }), btn('一起補', () => makePlan(app), { kind: 'main', icon: 'plus', key: 'plan' })]);
      const rev = mine ? gems(works, app.me, S.sharers.filter((p) => p !== app.me)) : 0, both = S.both.length ? S.both : S.most, want = S.want.length ? S.want : S.wants;
      return [lockBar(app),
        direct ? venn(app, { a: app.me, b: you, works, onpick: (k, l) => all({ left: '只有我', both: '都入坑', right: '只有' + app.room.nameOf(you) }[k], l, k === 'both' ? {} : { act: k === 'left' ? 'pitch' : '' }) }) : crowd(app, S, both, all),
        !mine && h('p.lb-rule', { key: 'rule' }, icon('lock', 15), '只放你挑的，隨時可收回'),
        direct && S.both.length + S.solo.length > 0 && S.sharers.length > 1 && h('button.lb-go', { key: 'pair', onclick: () => openPair(app, app.me, you) }, '看比對', icon('chevron-right', 15)),
        direct && mine && !S.sharers.includes(you) && !lock && h('button.lb-go', { key: 'ask', onclick: app.run(() => app.share(null, '一起放坑單')) }, '請對方也放', icon('chevron-right', 15)),
        letters.length ? section('給你的安利', { key: 'letters' }, letters.slice(0, 3).map((x) => pitchCard(app, x))) : null,
        plans.length ? section('正在補', { key: 'plans' }, plans.slice(0, 4).map((x) => planCard(app, x))) : null,
        want.length ? section(S.want.length ? '都想看' : '最多人想看', { key: 'want', more: want.length > 3 ? { label: '全部 ' + want.length, onclick: () => all('都想看', want) } : null }, h('div.lb-faces', want.slice(0, 12).map((w) => h('button', { key: w.id, onclick: () => openWork(app, w.id) }, cover(w), h('b.so-clip', { 'data-no-hans': '' }, w.title))))) : null,
        S.cold.length ? cold(app, S, all) : null,
        done.length ? section('紀念冊', { key: 'done' }, h('div.lb-books', done.map((x) => memoryBook(app, x)))) : null,
        works.length || pitches ? section('', { key: 'more' }, list(works.length ? row({ key: 'all', title: '全部作品', value: String(S.all.length), onclick: () => all('全部作品', S.all, { find: true }) }) : null, !direct && S.sharers.some((p) => p !== app.me) ? row({ key: 'pair', title: '坑單比對', sub: '挑一個人比', onclick: app.run(() => pickPair(app, S)) }) : null, rev ? row({ key: 'rev', title: '反向安利', sub: direct ? '對方還沒碰過的' : '別人還沒碰過的', value: rev + ' 部', onclick: () => openReverse(app) }) : null, pitches ? row({ key: 'pitch', title: '安利', value: String(pitches), onclick: () => openPitches(app) }) : null, !lock && S.sharers.length > 1 ? row({ key: 'club', title: '每週觀影會', sub: '投票選一部一起看', onclick: () => app.open('poll', { club: [...new Set([...S.want, ...S.wants])].filter(SHOWS).slice(0, 6).map((w) => w.title) }) }) : null, !lock && app.host.chat?.say && works.length ? row({ key: 'ai', title: '和 AI 聊坑單', sub: '推薦・聊作品・出題', value: aiHere(app), onclick: app.run(() => talkAI(app, S)) }) : null, mine ? row({ key: 'mine', title: '我分享的', value: works.filter((w) => val(w, app.me)).length + ' 部', onclick: () => openShare(app) }) : null)) : null];
    });
  });
}

/** 聊天室裡的 AI（多人共享的那一位）：挑一件事，把大家的坑單寫成一段話放進聊天的輸入框。按送出的是使用者自己，AI 只讀得到送出去的字 */
const ais = (app) => app.room.info.guests || [], aiHere = (app) => { const l = ais(app); return l.length > 1 ? l.length + ' 位' : l.length ? name(l[0].name) : '邀請'; };
async function talkAI(app, S) {
  const l = ais(app), chat = app.host.chat; if (!l.length) return chat.invite();
  const i = l.length > 1 ? await app.stage.choose({ title: '問哪一位', items: l.map((g, n) => ({ id: String(n), title: g.name, sub: g.mine ? '你帶來的' : '由 ' + app.room.nameOf(g.owner) + ' 帶來' })) }) : '0', who = l[i]; if (!who) return;
  const kind = await app.stage.choose({ title: '和 AI 聊坑單', text: chat.paused?.() ? '全員同意後，AI 才會回' : null, items: [{ id: 'next', icon: 'sparkles', title: '推薦下一部' }, { id: 'talk', icon: 'message-circle', title: '聊聊作品' }, { id: 'quiz', icon: 'lightbulb', title: '出題猜番' }] });
  if (kind) chat.say(askAI(kind, S, who.name));
}

/** 群組的比對：先挑一個人（只有一個人分享就直接打開）。書架下面的頭像也可以點 */
async function pickPair(app, S) {
  const l = S.sharers.filter((p) => p !== app.me), to = l.length > 1 ? await app.stage.choose({ title: '和誰比', items: l.map((p) => ({ id: p, lead: who(app, p, 38), title: app.room.nameOf(p) })) }) : l[0]; if (to) openPair(app, app.me, to);
}

/** 群組的首頁：大家都入坑的站在書架上，底下是分享的人 */
function crowd(app, S, both, all) {
  const books = both.slice(0, 9);
  return h('div.lb-crowd', { key: 'crowd' }, S.sharers.length ? [h('button.head', { key: 'h', disabled: !both.length, onclick: () => all(S.both.length ? '都入坑' : '最多人入坑', both) }, h('b', String(both.length)), h('span', S.both.length || S.sharers.length < 2 ? '大家都入坑' : '最多人入坑')),
    h('div.plank', { key: 'p', 'aria-hidden': 'true' }, books.length ? books.map((w) => spine({ id: w.id, title: w.title, cat: w.data.cat }, { h: 128 })) : h('p', S.sharers.length < 2 ? '再一個人分享就能比' : '還沒有都入坑的')),
    h('div.folks', { key: 'f' }, S.sharers.map((p) => h('button', { key: p, disabled: p === app.me, 'aria-label': '和' + app.room.nameOf(p) + '比對', onclick: () => openPair(app, app.me, p) }, who(app, p, 38), h('small.so-clip', { 'data-no-hans': '' }, namer(app)(p)))))]
    : h('div.none', h('div.plank', { 'aria-hidden': 'true' }, [52, 78, 64].map((x, i) => h('i', { key: i, style: { height: x + 'px' } }))), h('h2', '先放幾部看過的')));
}
/** 冷門作品俱樂部：不到兩成的人看過；五個人以內就是只有一個人看過 */
const cold = (app, S, all) => h('section.lb-cold', { key: 'cold' }, h('button.h', { onclick: () => all('冷門作品俱樂部', S.cold, { act: 'pitch' }) }, h('h2', '冷門作品俱樂部'), h('span', S.sharers.length > 5 ? '不到兩成的人看過' : '只有一個人看過'), icon('chevron-right', 16)),
  h('div.row', S.cold.slice(0, 6).map((w) => h('button', { key: w.id, onclick: () => openWork(app, w.id) }, h('b.so-clip2', { 'data-no-hans': '' }, w.title)))));
