// 佈置小窩：門口、擺什麼與順序、誰看得到、正在聽、公告。備份在 nest-backup.mjs，主題在主題工作室（anima-studio.js）。
import { h, icon, btn, row, list, section, field, input, area, toggle, empty, waiting, broken, css } from '../social/kit.mjs';
import { me, minor } from '../social/net.mjs';
import { sortable } from '../social/group-kit.mjs';
import { den } from './store.mjs';
import { art, photo } from './made.mjs';
import { room, setPart, setSee, arrange, seeName, ALWAYS_MINE, SEE, signedIn } from './room.mjs';
await css(import.meta.url, './nest.css');

/** 右上角的選單 */
export function menu(stage, at) {
  const app = window.AnimaNest;
  stage.menu(at, [{ icon: 'door-open', label: '佈置門口', run: () => editDoor(stage) }, { icon: 'list-checks', label: '擺放', run: () => openArrange(stage) }, app && { icon: 'palette', label: '主題', run: () => app.studio() }, app?.themed && { icon: 'refresh', label: '換回預設的樣子', run: () => app.plain() },
    { icon: 'users', label: '同好', run: () => import('./mates.mjs').then((m) => m.openMates(stage)) }, app && { icon: 'archive', label: '備份', run: () => import('./nest-backup.mjs').then((m) => m.openBackup(stage)) }]);
}

// ---------- 門口 ----------
export function editDoor(stage) {
  return stage.push((v) => {
    const r = room(), x = r.door, d = { name: x.name || me()?.nickname || '', handle: x.handle || '', note: x.note || '', sign: x.sign || '', mbti: x.mbti || '', tags: (x.tags || []).join('、'), face: x.face || '', sky: x.sky || '', birth: r.birth?.x.d || '', bshow: !!r.birth && !r.birth.hide }; let dirty = false;
    v.title('佈置門口'); const set = (k) => (t) => { d[k] = t; dirty = true; };
    v.guard(async () => (dirty ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    const pickInto = (k, o) => async (e) => {
      const clear = () => { d[k] = ''; dirty = true; v.redraw(); }, take = async () => { const id = await art(stage, o); if (id) { d[k] = id; dirty = true; v.redraw(); } };
      if (d[k]) stage.menu(e.currentTarget, [{ icon: 'image', label: '換一張', run: () => take().catch((x2) => stage.fail(x2)) }, { icon: 'undo', label: k === 'face' ? '用帳號頭像' : '用現在的天色', run: clear }]); else await take();
    };
    v.draw(() => [
      h('div.so-card', { key: 'pics' }, h('div.nt-pick', h('button.av', { onclick: stage.run(pickInto('face', { title: '相框', side: 720, bytes: 180000 })), 'aria-label': '換相框裡的照片' }, d.face && photo(d.face), h('span.lb', icon('image', 14), '相框')), h('button.sk', { onclick: stage.run(pickInto('sky', { title: '窗外', side: 1280, bytes: 340000 })), 'aria-label': '換窗外的風景' }, d.sky && photo(d.sky), h('span.lb', icon('image', 14), '窗外')))),
      field('名字', input({ value: d.name, max: 24, placeholder: '輸入名字', oninput: set('name') })),
      field('今天的一句', input({ value: d.note, max: 60, placeholder: '貼在窗邊的一句話', oninput: set('note') })),
      field('簽名', area({ value: d.sign, max: 120, rows: 2, placeholder: '寫在名字下面', oninput: set('sign') })),
      field('帳號', input({ value: d.handle, max: 30, placeholder: '社群帳號', oninput: set('handle') })),
      field('MBTI', input({ value: d.mbti, max: 12, oninput: set('mbti') })),
      field('標籤', input({ value: d.tags, max: 120, placeholder: '用頓號分開', oninput: set('tags') })),
      field('生日', input({ type: 'date', value: d.birth, oninput: set('birth') }))
    ]);
    v.foot(btn('儲存', stage.run(async () => {
      await setPart('door', { name: d.name.trim(), handle: d.handle.trim().replace(/^@+/, ''), note: d.note.trim(), sign: d.sign.trim(), mbti: d.mbti.trim(), tags: d.tags.split(/[、,，]+/).map((t) => t.trim().slice(0, 16)).filter(Boolean).slice(0, 12), face: d.face, sky: d.sky }); if (d.birth !== (r.birth?.x.d || '')) await setPart('birth', { d: d.birth }); dirty = false; v.close();
    }), { kind: 'main' }));
  });
}
export async function editMusic(stage) {
  const p = room().by.get('music')?.x || {}, d = { a: p.a || '', b: p.b || '' };
  const s = stage.sheet({ title: '正在聽', focus: true, body: () => [field('歌名', input({ value: d.a, max: 60, placeholder: '輸入歌名', oninput: (t) => { d.a = t; } })), field('演出者', input({ value: d.b, max: 60, placeholder: '輸入演出者', oninput: (t) => { d.b = t; } }))],
    foot: (l) => btn('儲存', stage.run(async () => { await setPart('music', { a: d.a.trim(), b: d.b.trim() }); l.close(); }), { kind: 'main', block: true }) });
  return s.done;
}
export async function editNotice(stage) {
  const t = await stage.ask({ title: '公告', value: room().by.get('notice')?.x.text || '', multi: true, max: 300, placeholder: '交換、代購、最近不在，都可以寫' }); if (t != null) await setPart('notice', { text: t }).catch((e) => stage.fail(e));
}

// ---------- 擺什麼、順序 ----------
export function openArrange(stage) {
  return stage.push((v) => {
    v.title('擺放');
    v.draw(() => h('div.so-list.nt-rows', { role: 'group', key: 'sort', ref: sortable('.so-row', (ids) => arrange(ids).catch((e) => stage.fail(e))) }, room().parts.map((p) => h('div.so-row', { key: p.t, class: p.off && 'off', 'data-id': p.t }, h('span.so-tile', icon(p.icon)), h('span.so-row-x', h('b', p.name)), toggle(!p.off, (on) => setPart(p.t, { off: !on }), '擺出' + p.name), h('button.grab', { 'data-grip': '1', 'aria-label': '移動' + p.name }, icon('grip-vertical', 20))))));
    v.on(den.on(() => v.redraw()));
  });
}

// ---------- 誰看得到 ----------
/** 這一樣東西放在哪一份坑單：給別人看要那一份也打開 */
const source = (p) => (p.from === 'main' ? den.main() : p.from ? den.lists({ kind: p.from })[0] : null);
const RANK = { me: 0, picked: 1, friends: 2, public: 3 };
export function openSee(stage) {
  return stage.push((v) => {
    let ready = false, err = null; v.title('誰看得到');
    const load = () => den.ready().then(() => den.sync()).then(() => { ready = true; }, (e) => { err = e; }).then(() => v.alive && v.redraw());
    v.draw(() => {
      if (!ready) return err ? broken(err, load) : waiting(); const r = room(), open = r.see !== 'me';
      const say = (p) => { const l = source(p); if (p.from && !l) return '還沒有'; if (l && RANK[l.see] < RANK[r.see]) return seeName(l.see); return ''; };
      if (!signedIn()) return empty({ icon: 'lock', title: '現在只有你看得到', action: { label: '登入帳號', onclick: () => window.WOS?.go?.('Account') } });
      if (den.state === 'local') return empty({ icon: 'cloud-off', title: '還不能給別人看', text: '伺服器更新後就能用，小窩先存在這台裝置。', action: { label: '再試一次', onclick: () => den.sync().then(() => v.redraw()) } });
      return [h('div.so-list', { key: 'who' }, SEE.filter(([k]) => k !== 'public' || !minor()).map(([k, t]) => row({ key: k, title: t, checked: r.see === k, chevron: false, onclick: stage.run(async () => { if (r.see === k) return; await setSee(k); v.redraw(); }) }))),
        r.list?.hidden && h('p.so-note.nt-foot', { key: 'h' }, r.list.hidden === 'report' ? '這間小窩被多人檢舉，目前只有你看得到。' : '門口或公告有不能公開的字，目前只有你看得到。'),
        open && section('進來看得到', { key: 'what' }, list(r.parts.filter((p) => !p.off && !ALWAYS_MINE.includes(p.t)).map((p) => { const l = source(p), low = !p.hide && l && RANK[l.see] < RANK[r.see]; return row({ key: p.t, icon: p.icon, title: p.name, sub: p.hide ? '' : say(p), end: toggle(!p.hide && !low, async (on) => {
          if (on && l && RANK[l.see] < RANK[r.see]) { const ok = await stage.confirm({ title: '一起打開「' + l.title + '」？', text: '「' + l.title + '」現在是' + seeName(l.see) + '。打開之後，' + (r.see === 'public' ? '所有人' : '好友') + '也能看到整份內容。', ok: '打開' }); if (!ok) throw Object.assign(new Error('CANCEL'), { code: 'CANCEL' }); await den.share(l.id, { see: r.see }); }
          await setPart(p.t, { hide: !on }); v.redraw();
        }, '給別人看' + p.name) }); }))),
        h('p.so-note.nt-foot', { key: 'n' }, '同好筆記、花費與委託紀錄不會給任何人看。')];
    });
    v.on(den.on(() => v.redraw())); load();
  });
}
