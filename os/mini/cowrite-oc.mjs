// 設定角色：一張設定稿。圖在左、名字與基本資料在右，下面是色票、性格、外觀、故事、關係。
// 每一欄是 work.data 的一個鍵，兩個人同時改不同欄不會互相蓋掉；關係與小故事是 part，誰都能加、能改。
import { h, icon, iconBtn, btn, name, field, input, area, section, time } from '../social/kit.mjs';
import { putBlob, pickPhotos } from '../social/media.mjs';
import { parts, drawn, picView, picURL, okColor, side, mayLead } from './cowrite-kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { past, linkItems, dropItem } from './cowrite-story.mjs';
import { start, paperView } from './draw.mjs';
import { openDesk } from './draw-desk.mjs';
import { PAPERS } from './draw-model.mjs';

/** [鍵, 標籤, 短的（一行，放在名字旁邊）, 最多幾字] */
export const FIELDS = [['age', '年齡', true, 20], ['race', '種族', true, 20], ['tall', '身高', true, 20], ['born', '生日', true, 20], ['cv', '聲音', true, 30], ['world', '世界觀', true, 30], ['nature', '性格', false, 1200], ['wear', '外觀', false, 1200], ['like', '喜歡', true, 60], ['hate', '討厭', true, 60], ['story', '背景故事', false, 4000]];
const SHORT = FIELDS.filter((f) => f[2]), LONG = FIELDS.filter((f) => !f[2]), MAXP = 12;

export function openOc(app, id) {
  const W = () => app.store.get(id);
  app.page((v) => {
    const art = drawn(app, v), fail = oops(app, () => v.redraw()), can = () => !locked(app), of = (at) => parts(app, id).filter((p) => p.data.at === at); v.el.classList.add('cw-oc');
    v.right(app.more(() => { const w = W(); return [{ icon: 'download', label: '匯出', run: () => import('./cowrite-out.mjs').then((m) => m.exportOc(app, art, w, of('rel'), of('tale'))) }, { icon: 'library', label: '存進 OC 圖鑑', run: app.run(() => toDen(app, art, w, of('rel'), of('tale'))) }, { icon: 'aperture', label: '發 OC 動態', run: app.run(() => toMoment(app, art, w)) },
      { icon: 'history', label: '以前的版本', run: () => past(app, w, { can: can(), view: old, back: (x) => app.store.save(id, { title: x.title || '', data: { ...Object.fromEntries([...FIELDS.map((f) => f[0]), 'pal', 'pics'].map((k) => [k, x.data[k] ?? null])) } }) }) }, ...linkItems(app, w), mayLead(app, w) && dropItem(app, w, '關係與小故事會一起刪掉。')]; }, { share: W }));
    const old = (x) => { const w = W(), diff = FIELDS.filter((f) => (x.data[f[0]] || '') !== (w.data[f[0]] || '')); return h('div.cw-old', { 'data-no-hans': '' }, x.title !== w.title && h('p', '名字：' + (x.title || '（空白）')), diff.map((f) => h('p', f[1] + '：' + (x.data[f[0]] || '（空白）'))), !diff.length && x.title === w.title && h('p', '文字和現在一樣，改的是圖或色票。')); };
    const save = (patch) => app.store.save(id, patch).catch((e) => { fail(e); throw e; });
    const basics = () => { const w = W(), f = { title: w.title, ...Object.fromEntries(SHORT.map(([k]) => [k, w.data[k] || ''])) }, l = app.stage.sheet({ title: '基本資料', body: () => [field('名字', input({ value: f.title, max: 40, raw: true, placeholder: '輸入名字', oninput: (t) => { f.title = t; } }), { key: 'n' }), h('div.cw-two', SHORT.map(([k, t, , max]) => field(t, input({ value: f[k], max, raw: true, oninput: (x) => { f[k] = x; } }), { key: k })))],
      foot: () => btn('儲存', app.run(async () => { const data = {}; for (const [k] of SHORT) if (f[k].trim() !== (w.data[k] || '')) data[k] = f[k].trim() || null; await save({ ...(f.title.trim() !== w.title ? { title: f.title.trim() } : {}), data }); l.close(); }), { kind: 'main', block: true }) }); };
    const long = ([k, t, , max]) => { let x = W().data[k] || ''; const was = x, l = app.stage.sheet({ title: t, focus: true, body: () => area({ value: x, max, rows: 6, tall: 420, label: t, placeholder: { nature: '個性、口頭禪、習慣', wear: '髮型、服裝、配件', story: '從哪裡來、經歷過什麼' }[k], oninput: (y) => { x = y; } }), foot: () => btn('儲存', app.run(async () => { if (x.trim() !== was) await save({ data: { [k]: x.trim() || null } }); l.close(); }), { kind: 'main', block: true }) }); };
    const piece = (at, p) => { const f = { title: p?.title || '', body: p?.body || '' }, rel = at === 'rel', l = app.stage.sheet({ title: p ? '編輯' : rel ? '新增關係' : '新增小故事', focus: !p, body: () => [field(rel ? '對象' : '標題', input({ value: f.title, max: 40, raw: rel, placeholder: rel ? '名字' : '選填', oninput: (t) => { f.title = t; } }), { key: 't' }), field(rel ? '關係' : '內容', area({ value: f.body, max: rel ? 300 : 6000, rows: rel ? 2 : 6, tall: 360, placeholder: rel ? '青梅竹馬、宿敵…' : '某一天發生的事', oninput: (t) => { f.body = t; } }), { key: 'b' })],
      foot: () => [p && (p.author === app.me || app.lead) && btn('刪除', app.run(async () => { await app.store.drop(p.id); l.close(); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(p.id).catch(fail) } }); }), { kind: 'bad' }), btn('儲存', app.run(async () => { const title = f.title.trim(), body = f.body.trim(); if (rel ? !title : !body) { app.toast(rel ? '輸入對象的名字' : '還沒寫內容'); return; } await (p ? app.store.save(p.id, { title, body }) : app.store.add('part', { parent: id, title, body, data: { at }, pos: app.store.after(of(at)) })).catch((e) => { fail(e); throw e; }); l.close(); }), { kind: 'main' })] }); };
    const color = (c, i) => { const w = W(), f = { c: okColor(c?.c || '#5b9bc0'), n: c?.n || '' }, l = app.stage.sheet({ title: c ? '色票' : '新增色票', body: () => [field('顏色', h('input.cw-color', { type: 'color', value: f.c, oninput: (e) => { f.c = e.currentTarget.value; } }), { key: 'c' }), field('用在哪裡', input({ value: f.n, max: 8, placeholder: '頭髮、眼睛', oninput: (t) => { f.n = t; } }), { key: 'n' })],
      foot: () => [c && btn('刪除', app.run(async () => { await save({ data: { pal: w.data.pal.filter((_, k) => k !== i) } }); l.close(); }), { kind: 'bad' }), btn('儲存', app.run(async () => { const pal = [...(W().data.pal || [])], x = { c: f.c.toLowerCase(), ...(f.n.trim() ? { n: f.n.trim() } : {}) }; if (c) pal[i] = x; else pal.push(x); await save({ data: { pal } }); l.close(); }), { kind: 'main' })] }); };
    const addPic = app.run(async () => {
      if ((W().data.pics || []).length >= MAXP) { app.toast('設定圖最多 ' + MAXP + ' 張'); return; } const k = await app.stage.choose({ title: '設定圖', items: [{ id: 'new', icon: 'brush', title: '畫一張' }, { id: 'old', icon: 'images', title: '從畫板選' }, { id: 'photo', icon: 'image-plus', title: '從照片選' }] }); if (!k) return;
      const put = (x) => save({ data: { pics: [...(W().data.pics || []), ...x].slice(0, MAXP) } });
      if (k === 'photo') { const got = await pickPhotos({ max: MAXP - (W().data.pics || []).length, side: 1400 }); if (!got.length) return; const out = []; for (const p of got) out.push({ b: await putBlob(app.room.id, p.data), w: p.w, h: p.h }); await put(out); return; }
      const d = await side(app, 'draw'); if (k === 'new') { const c = await start(d, { size: PAPERS[1], title: W().title ? W().title + '設定圖' : '' }); if (c) await put([{ c }]); return; }
      const all = d.store.list('canvas', { where: (x) => x.data.w && x.data.thumb && !(W().data.pics || []).some((p) => p.c === x.id), sort: (a, b) => b.changed - a.changed }).slice(0, 60); if (!all.length) { app.toast('畫板上還沒有畫'); return; }
      const l = app.stage.sheet({ title: '從畫板選', body: () => h('div.cw-choose', all.map((x) => h('button', { key: x.id, onclick: () => l.close(x.id), 'aria-label': x.title || '沒有名字的畫' }, paperView(x)))) }), c = await l.done; if (c && typeof c === 'string') await put([{ c }]);
    });
    const see = async (pic, i) => { const w = W(), l = app.stage.sheet({ title: '設定圖', body: () => h('div.cw-see', picView(art, pic, true)), foot: () => [pic.c && btn('打開畫板', app.run(async () => { const d = await side(app, 'draw'); l.close(); if (d.store.get(pic.c)) openDesk(d, pic.c); else app.toast('這張畫已經不在了'); })), can() && i > 0 && btn('當封面', app.run(async () => { const p = [...w.data.pics]; p.splice(i, 1); await save({ data: { pics: [pic, ...p] } }); l.close(); })), can() && btn('移除', app.run(async () => { await save({ data: { pics: (W().data.pics || []).filter((x) => (x.b || x.c) !== (pic.b || pic.c)) } }); l.close(); }), { kind: 'bad' })] }); };

    v.draw(() => {
      const w = W(); if (!w) return h('p.so-wait', '這份設定已經刪掉了'); const D = w.data, pics = D.pics || [], ok = can(), have = SHORT.filter(([k]) => D[k]), rel = of('rel'), tale = of('tale'), lack = LONG.filter(([k]) => !D[k]); v.title('設定稿', { sub: time.ago(Math.max(w.changed, ...parts(app, id).map((p) => p.changed))) + '更新' });
      return [lockBar(app), h('div.cw-hero', { key: 'hero' },
        pics.length ? h('button.im', { key: 'im', onclick: () => see(pics[0], 0), 'aria-label': '看設定圖' }, picView(art, pics[0], true)) : ok ? h('button.im.no', { key: 'no', onclick: addPic }, icon('image-plus'), h('span', '設定圖')) : null,
        h(ok ? 'button.who' : 'div.who', { key: 'who', onclick: ok ? basics : undefined, 'aria-label': ok ? '編輯基本資料' : undefined }, h('h2', { 'data-no-hans': '' }, w.title || '未命名'), have.length ? h('dl', have.map(([k, t]) => h('div', { key: k }, h('dt', t), h('dd', { 'data-no-hans': '' }, D[k])))) : ok && h('span.cw-add', icon('plus'), '基本資料'))),
        pics.length > 1 && h('div.cw-strip', { key: 'strip' }, pics.slice(1).map((p, i) => h('button', { key: p.b || p.c, onclick: () => see(p, i + 1), 'aria-label': '看設定圖' }, picView(art, p))), ok && pics.length < MAXP && h('button.add', { key: 'add', onclick: addPic, 'aria-label': '新增設定圖' }, icon('plus'))),
        (D.pal?.length > 0 || ok) && section('色票', { key: 'pal' }, h('div.cw-pal', (D.pal || []).map((c, i) => h('button', { key: i, disabled: !ok, onclick: () => color(c, i), 'aria-label': (c.n || '') + ' ' + c.c }, h('i', { style: { background: okColor(c.c) } }), h('b.so-clip', c.n || ''), h('small', okColor(c.c).toUpperCase()))), ok && (D.pal || []).length < 16 && h('button.add', { key: 'add', onclick: () => color(), 'aria-label': '新增色票' }, h('i', icon('plus'))))),
        LONG.filter(([k]) => D[k]).map((f) => section(f[1], { key: f[0] }, h(ok ? 'button.cw-text' : 'div.cw-text', { onclick: ok ? () => long(f) : undefined, 'data-no-hans': '', 'aria-label': ok ? '編輯' + f[1] : undefined }, D[f[0]]))),
        ok && (lack.length > 0 || pics.length === 1) && h('div.cw-lack', { key: 'lack' }, lack.map((f) => btn(f[1], () => long(f), { icon: 'plus', small: true, key: f[0] })), pics.length === 1 && btn('設定圖', addPic, { icon: 'plus', small: true, key: 'pic' })),
        (rel.length > 0 || ok) && section('關係', { key: 'rel', more: ok && { label: '新增', onclick: () => piece('rel') } }, rel.length > 0 && h('div.so-card.cw-rel', rel.map((p) => h(ok ? 'button' : 'div', { key: p.id, onclick: ok ? () => piece('rel', p) : undefined }, name(p.title), h('span', { 'data-no-hans': '' }, p.body))))),
        (tale.length > 0 || ok) && section('小故事', { key: 'tale', more: ok && { label: '新增', onclick: () => piece('tale') } }, tale.map((p) => h(ok ? 'button.cw-tale' : 'div.cw-tale', { key: p.id, onclick: ok ? () => piece('tale', p) : undefined }, p.title && h('h3', { 'data-no-hans': '' }, p.title), h('p', { 'data-no-hans': '' }, p.body), h('small', name(p.author === app.me ? '我' : app.room.nameOf(p.author)), '・', time.ago(p.made)))))];
    });
  });
}

const face = async (art, w) => { const p = w.data.pics?.[0]; if (!p) return null; const b = await (await fetch(await picURL(art, p))).blob(); return b; };
/** 存進我自己的 OC 圖鑑（次元小窩）；存過的更新同一份 */
async function toDen(app, art, w, rel, tale) {
  const [{ den }, O] = await Promise.all([import('../den/store.mjs'), import('../den/ocs.mjs')]); await den.ready(); const src = 'cowrite:' + w.id, was = O.ocs().find((o) => o.src === src), D = w.data;
  if (was && !(await app.stage.confirm({ title: '更新圖鑑裡的「' + was.name + '」？', text: '舊的內容會留在版本紀錄。', ok: '更新' }))) return;
  const b = await face(art, w).catch(() => null), { shrink } = await import('../social/media.mjs'), cover = b ? await den.saveImage((await shrink(b, { side: 1200, bytes: 380000 })).data) : was?.cover || '';
  const extra = tale.map((p) => (p.title ? p.title + '\n' : '') + p.body).join('\n\n'), story = [D.story, extra].filter(Boolean).join('\n\n');
  await O.saveOc({ ...O.blank(), ...(was || {}), name: w.title || '未命名', cover, age: D.age || '', race: D.race || '', world: D.world || '', nature: D.nature || '', like: D.like || '', hate: D.hate || '', wear: D.wear || '', story: story.slice(0, 6000), rel: rel.slice(0, 24).map((p) => ({ n: p.title.slice(0, 30), k: p.body.replace(/\s+/g, ' ').slice(0, 30) })), src });
  app.toast(was ? '圖鑑已更新' : '已存進 OC 圖鑑');
}
async function toMoment(app, art, w) {
  const { go } = await import('../social/go.mjs'), b = await face(art, w).catch(() => null), D = w.data, lines = [['年齡', D.age], ['種族', D.race], ['世界觀', D.world], ['喜歡', D.like], ['討厭', D.hate], ['個性', D.nature]].filter((x) => x[1]).slice(0, 6).map(([k, t]) => [k, t.replace(/\s+/g, ' ').slice(0, 60)]);
  await go(app.stage, 'compose', { type: 'oc', data: { name: (w.title || '').slice(0, 30), lines: lines.length ? lines : [['年齡', ''], ['個性', '']] }, ...(b ? { photos: [new File([b], 'oc.jpg', { type: b.type })] } : {}) });
}

