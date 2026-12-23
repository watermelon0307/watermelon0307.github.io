// 互相安利：一封推薦信。寫給誰只有收到的人能回；「收下」要本人按，才會放進他自己的坑單。
import { h, icon, btn, empty, field, area, segmented, section, time } from '../social/kit.mjs';
import { den } from '../den/store.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { shelf, val, into } from './library-core.mjs';
import { actor, cover, mini, namer, pickWork, toDen, inDen, who } from './club-kit.mjs';

const TOLD = { take: '收下了', seen: '看過了', later: '這次先不要' };
const aimed = (app, x) => !x.data.to || x.data.to.includes(app.me);
/** 還沒回覆、寫給我的 */
export const forMe = (app, x) => x.author !== app.me && aimed(app, x) && !myMark(x, 'take');
const toName = (app, x) => (!x.data.to ? '大家' : x.data.to.length > 2 ? x.data.to.length + ' 位' : x.data.to.map(namer(app)).join('、'));

/** 一封信的樣子（清單、首頁、作品頁共用） */
export const pitchCard = (app, x) => { const mine = myMark(x, 'take')?.s; return h('button.lb-letter', { key: x.id, onclick: () => openPitch(app, x.id) },
  h('span.t', h('small', { 'data-no-hans': '' }, namer(app)(x.author), icon('arrow-right', 13), toName(app, x)), h('b.so-clip', { 'data-no-hans': '' }, x.title), h('span.so-clip2.w', { 'data-no-hans': '' }, x.body), mine && h('em', TOLD[mine])), h('span.stamp', { 'aria-hidden': 'true' }, cover(x, { mini: true }))); };

export function openPitches(app) {
  const s = app.store; let tab = null;
  return app.page((v) => {
    v.title('安利');
    v.draw(() => {
      const all = s.list('pitch').sort((a, b) => b.made - a.made), by = { me: all.filter((x) => x.author !== app.me && aimed(app, x)), out: all.filter((x) => x.author === app.me), all }; tab ??= by.me.length ? 'me' : by.out.length ? 'out' : 'all'; const list = by[tab];
      v.foot(locked(app) ? null : btn('寫推薦信', () => writePitch(app), { kind: 'main', icon: 'pencil', block: true }));
      return [lockBar(app), segmented([['me', '給我的'], ['out', '我寫的'], ...(app.room.direct ? [] : [['all', '全部']])], tab, (k) => { tab = k; v.redraw(); }, { name: 'lb-pitch', label: '安利', key: 'seg' }), list.length ? h('div.lb-letters', { key: tab }, list.slice(0, 80).map((x) => pitchCard(app, x))) : empty({ small: true, key: 'none', title: tab === 'out' ? '還沒推薦過作品' : '還沒有人推薦' })];
    });
  });
}

export function openPitch(app, id) {
  const s = app.store, name = namer(app); den.ready().catch(() => {});
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = actor(app, fail); v.title('');
    v.right(app.more(() => { const x = s.get(id); return x && !locked(app) && (x.author === app.me || app.lead) ? [x.author === app.me && { icon: 'pencil', label: '編輯', run: () => writePitch(app, x, x) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除這封推薦信？', text: '大家的回覆會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }] : []; }, { share: () => s.get(id) }));
    const reply = (k) => act(async () => { const x = s.get(id), old = myMark(x, 'take'); if (k === 'take' && !inDen(x.data.key)) await toDen(x, { state: 'want' }); await s.mark(id, 'take', { ...old, s: k }); if (k === 'take') app.toast('放進你的想看了'); });
    const say = async (k) => { const old = myMark(s.get(id), 'take'), t = await app.stage.ask({ title: k === 'seen' ? '回一句' : '回覆', value: old?.say || '', placeholder: '看完的感想', max: 200, multi: true }); if (t !== null) s.mark(id, 'take', { s: k, ...(t && { say: t }) }).catch(fail); };
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(null); return empty({ title: '這封信不在了' }); }
      const mine = myMark(x, 'take'), can = !locked(app) && x.author !== app.me && aimed(app, x), told = marks(x, 'take').sort((a, b) => b.at - a.at);
      v.foot(!can ? null : !mine ? [btn('先不要', reply('later'), { key: 'l', class: 'fit' }), btn('看過了', act(async () => { await s.mark(id, 'take', { s: 'seen' }); say('seen'); }), { key: 's', class: 'fit' }), btn('收下', reply('take'), { kind: 'main', icon: 'heart', key: 't' })] : mine.s === 'later' ? btn('改成收下', reply('take'), { block: true, key: 'b' }) : btn(mine.say ? '改回覆' : mine.s === 'take' ? '看完了，回一句' : '回一句', () => say('seen'), { kind: mine.say ? 'ghost' : 'main', block: true, key: 'r' }));
      return [lockBar(app), h('article.lb-paper', { key: 'paper' }, h('header', h('span', '給 ', h('b', { 'data-no-hans': '' }, toName(app, x))), h('span.stamp', cover(x))), h('h2', { 'data-no-hans': '' }, x.title), h('p', { 'data-no-hans': '' }, x.body), h('footer', h('b', { 'data-no-hans': '' }, name(x.author)), h('time', time.date(x.made)))),
        told.length ? section('回覆', { key: 'told' }, h('div.lb-told', told.map((m) => h('div', { key: m.p }, who(app, m.p, 34), h('span', h('small', { 'data-no-hans': '' }, name(m.p), h('i', TOLD[m.v?.s] || '')), m.v?.say && h('p', { 'data-no-hans': '' }, m.v.say)))))) : null];
    });
  });
}

/** 寫推薦信。w＝已經選好的作品；old＝在改的那一封；to＝先選好給誰 */
export async function writePitch(app, w, old, to) {
  const s = app.store, works = s.list('work'), S = shelf(works, app.room.people.map((p) => p.id)), others = app.room.others, f = { w: w ? { title: w.title, cat: w.data.cat || '', key: w.data.key } : null, body: old?.body || '', to: old ? old.data.to || [] : to ? [to] : app.room.direct ? others.map((p) => p.id) : [] };
  if (!others.length) { app.toast('這裡只有你'); return; }
  const choose = async () => { const r = await pickWork(app, { title: '安利哪一部', pool: S.solo.filter((x) => into(val(x, app.me)?.s)), poolName: '只有我看過' }); if (r) { f.w = r; return true; } return false; };
  if (!f.w && !await choose()) return;
  const known = () => { const x = works.find((q) => q.data.key === f.w.key); return x ? f.to.filter((p) => into(val(x, p)?.s)) : []; };
  const l = app.stage.sheet({ title: old ? '編輯推薦信' : '推薦信', body: () => [
    h('button.cb-work', { key: 'w', disabled: !!old, onclick: async () => { if (await choose()) l.redraw(); } }, mini(f.w), h('b', { 'data-no-hans': '' }, f.w.title), !old && icon('chevron-right', 18)),
    field('理由', area({ id: 'lb-why', value: f.body, max: 2000, rows: 5, placeholder: '為什麼一定要看', oninput: (t) => { f.body = t; foot(); } }), { key: 'b' }),
    !app.room.direct && h('div.so-fld', { key: 'to' }, h('div.lb', h('span', '給誰'), h('i', f.to.length ? f.to.length + ' 位' : '大家')), pickPeople(app.room, f.to, (t) => { f.to = t; l.redraw(); }, { people: others })),
    known().length > 0 && h('p.so-note', { key: 'k' }, known().map(namer(app)).slice(0, 3).join('、') + '已經看過')] });
  const foot = () => l.foot(btn(old ? '儲存' : '寄出', app.run(async () => {
    const patch = { title: f.w.title, body: f.body.trim(), data: { key: f.w.key, cat: f.w.cat || null, to: f.to.length ? f.to : null } };
    if (old) await s.save(old.id, patch); else { const x = await s.add('pitch', patch); app.toast('寄出了', { action: { label: '發到聊天', run: () => app.share(x).catch(oops(app)) } }); } l.close();
  }), { kind: 'main', block: true, disabled: !f.body.trim() })); foot();
}
