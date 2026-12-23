// 一份坑單的設定：名稱、說明、封面、自訂欄位、評分方式、誰看得到、分享碼、傳到聊天、刪除、檢舉。
// 公開權限一律由伺服器判斷（20270409 的 __den_see）；連不上的時候不能改，免得以為改了其實沒有。
import { h, icon, iconBtn, btn, row, list as rowsBox, section, field, input, chips, switchRow, empty, copy, css } from '../social/kit.mjs';
import { minor } from '../social/net.mjs';
import { pickFriends, shareCard } from '../social/share.mjs';
import { pickPhotos } from '../social/media.mjs';
import { den } from './store.mjs';
import { kindOf, FIELD_TYPES, UNITS, unitOf } from './kinds.mjs';
import { thing, toneOf, TONES } from './covers.mjs';
import { seeName } from './list.mjs';
await css(import.meta.url, './den.css');

const RATE = [['five', '五顆星'], ['ten', '十分'], ['off', '不評分']];
export function openListSet(stage, { id }) {
  return stage.push((v) => {
    const set = stage.run((p) => den.putList({ id, ...p }));
    v.title('坑單設定');
    v.draw(() => {
      const l = den.list(id); if (!l) return empty({ title: '這份坑單已經刪掉了' });
      return [
        h('button.dn-cover', { key: 'c', onclick: () => openCover(stage, { id }), 'aria-label': '換封面' }, thing(l.kind, { tone: toneOf(l), n: l.n, img: l.cover?.img, size: 118 }), h('span.dn-plank')),
        rowsBox(row({ title: '名稱', value: l.title, onclick: async () => { const t = await stage.ask({ title: '坑單名稱', value: l.title, max: 40, allowEmpty: false }); if (t) set({ title: t }); } }),
          row({ title: '說明', value: l.note || '未填', onclick: async () => { const t = await stage.ask({ title: '說明', value: l.note, max: 300, multi: true, placeholder: '介紹這份坑單' }); if (t != null) set({ note: t }); } }),
          row({ title: '封面', value: l.cover?.img ? '自己的圖' : TONES[toneOf(l)][1], onclick: () => openCover(stage, { id }) })),
        section('', rowsBox(row({ title: '自訂欄位', value: l.fields.length ? l.fields.length + ' 個' : '未設定', onclick: () => openFields(stage, { id }) }),
          row({ title: '評分方式', value: RATE.find((r) => r[0] === l.rate)?.[1], onclick: async () => { const r = await stage.choose({ title: '評分方式', value: l.rate, items: RATE.map(([k, t]) => ({ id: k, title: t })) }); if (r) set({ rate: r }); } }),
          row({ title: '進度', value: unitOf(l) || '不記錄', onclick: async () => { let r = await stage.choose({ title: '進度單位', value: unitOf(l) || '-', items: [...new Set([...UNITS, ...(unitOf(l) ? [unitOf(l)] : [])])].map((u) => ({ id: u, title: u })).concat({ id: '+', title: '自己寫' }, { id: '-', title: '不記錄' }) }); if (r === '+') r = (await stage.ask({ title: '進度單位', max: 4, placeholder: '例如公里', allowEmpty: false }))?.trim(); if (r) set({ view: { ...den.list(id).view, unit: r } }); } }),
          row({ title: '誰看得到', value: seeName(l), onclick: () => openSee(stage, { id }) }))),
        l.hidden ? h('p.so-note.dn-warn', l.hidden === 'report' ? '這份坑單被多人檢舉，目前只有你看得到。' : '名稱或說明有不能公開的字，目前只有你看得到。') : null,
        section('', rowsBox(row({ title: '匯入', onclick: () => import('./io.mjs').then((m) => m.openImport(stage, { list: id })) }), row({ title: '匯出', value: 'JSON・CSV', onclick: () => import('./io.mjs').then((m) => m.exportList(stage, den.list(id))) }))),
        section('', rowsBox(row({ title: '刪除坑單', bad: true, onclick: async () => { if (await removeList(stage, l)) v.close(); } })))
      ];
    });
    v.on(den.on(() => v.redraw()));
  });
}
export async function removeList(stage, l) {
  const K = kindOf(l.kind); if (l.n && !(await stage.confirm({ title: '刪除「' + l.title + '」', text: '裡面 ' + l.n + ' ' + K.unit + '的評分、短評和紀錄會一起刪掉，其他裝置也會同步刪除。分享碼立刻失效。', ok: '刪除', danger: true }))) return false;
  const undo = await den.dropList(l.id); stage.toast('刪掉「' + l.title + '」', { action: { label: '復原', run: stage.run(undo) } }); return true;
}

function openCover(stage, { id }) {
  const s = stage.sheet({ title: '封面', body: () => { const l = den.list(id); return [
    h('div.dn-cover', { style: { width: '100%' } }, thing(l.kind, { tone: toneOf(l), n: l.n, img: l.cover?.img, size: 118 }), h('span.dn-plank')),
    h('div.dn-tones', { role: 'radiogroup', 'aria-label': '顏色' }, TONES.map(([c, t], i) => h('button', { key: i, role: 'radio', 'aria-checked': String(!l.cover?.img && toneOf(l) === i), 'aria-label': t, style: { '--c': c }, onclick: () => den.putList({ id, cover: { tone: i } }).then(() => s.redraw()) })))
  ]; }, foot: () => [btn(den.list(id).cover?.img ? '拿掉圖片' : '用自己的圖', stage.run(async () => {
    const l = den.list(id); if (l.cover?.img) { await den.putList({ id, cover: { tone: toneOf(l) } }); s.close(); return; }
    const [p] = await pickPhotos({ multi: false, side: 720, bytes: 260000 }); if (p) { await den.putList({ id, cover: { tone: toneOf(l), img: await den.saveImage(p.data) } }); s.close(); }
  }), { icon: 'image' }), btn('完成', () => s.close(), { kind: 'main' })] });
}

// ---------- 自訂欄位 ----------
function openFields(stage, { id }) {
  return stage.push((v) => {
    const l = () => den.list(id), save = stage.run(async (fields) => { await den.putList({ id, fields }); v.redraw(); }), typeName = (t) => FIELD_TYPES.find((x) => x[0] === t)?.[1] || '文字';
    v.title('自訂欄位'); v.right(iconBtn('plus', '新增欄位', () => edit(-1)));
    const edit = async (i) => {
      const old = l().fields[i], f = { name: '', type: 'text', options: [], ...old }; let own = '', err = '';
      const s = stage.sheet({ title: old ? '修改欄位' : '新增欄位', focus: !old, body: () => [field('名稱', input({ value: f.name, max: 12, placeholder: '例如觀看平台', oninput: (t) => { f.name = t; if (err) { err = ''; s.redraw(); } } }), { error: err }),
        field('種類', chips(FIELD_TYPES, f.type, (t) => { if (old && t !== f.type) { stage.toast('已經有內容的欄位不能換種類，請新增一個。'); return; } f.type = t; s.redraw(); })),
        f.type === 'choice' ? field('選項', h('div', f.options.length ? h('div.so-chips', { style: { marginBottom: '12px' } }, f.options.map((t) => h('button.so-chip.on', { key: t, onclick: () => { f.options = f.options.filter((x) => x !== t); s.redraw(); }, 'aria-label': '拿掉 ' + t }, t, icon('x', 13)))) : null, h('div.dn-opt', input({ key: 'own', value: own, max: 20, placeholder: '輸入選項', label: '選項', oninput: (t) => { own = t; }, onenter: () => put() }), btn('加入', () => put(), {})))) : null],
        foot: () => [old && btn('刪除', () => s.close('drop'), { kind: 'bad' }), btn('儲存', () => { put(); if (!f.name.trim()) err = '還沒填名稱。'; else if (l().fields.some((x, k) => k !== i && x.name === f.name.trim())) err = '已經有這個欄位了。'; else if (f.type === 'choice' && !f.options.length) err = '至少加一個選項。'; if (err) s.redraw(); else s.close('ok'); }, { kind: 'main' })] });
      const put = () => { const t = own.trim(); own = ''; if (t && !f.options.includes(t) && f.options.length < 20) f.options = [...f.options, t]; const el = s.body.querySelector('.dn-opt input'); if (el) el.value = ''; s.redraw(); };
      const r = await s.done, all = [...l().fields];
      if (r === 'drop') { const used = den.items(id).filter((x) => x.f[old.id] != null).length; if (used && !(await stage.confirm({ title: '刪除「' + old.name + '」', text: used + ' ' + kindOf(l().kind).unit + '填過這一欄，刪除後看不到內容。', ok: '刪除', danger: true }))) return; save(all.filter((_, k) => k !== i)); }
      if (r === 'ok') { const x = { id: old?.id || 'u' + Date.now().toString(36).slice(-7) + Math.floor(Math.random() * 36).toString(36), name: f.name.trim(), type: f.type, ...(f.type === 'choice' ? { options: f.options } : {}) }; if (old) all[i] = x; else all.push(x); save(all); }
    };
    const move = (i, d) => { const all = [...l().fields], [x] = all.splice(i, 1); all.splice(i + d, 0, x); save(all); };
    v.draw(() => { const all = l()?.fields || []; return all.length ? rowsBox(all.map((f, i) => row({ key: f.id, tag2: true, title: h('button.dn-link', { onclick: () => edit(i) }, f.name), value: typeName(f.type), end: h('span.dn-ud', iconBtn('arrow-up', '往上移', () => move(i, -1), { disabled: !i }), iconBtn('arrow-down', '往下移', () => move(i, 1), { disabled: i === all.length - 1 })) }))) : empty({ icon: 'list', title: '還沒有欄位', action: { label: '新增欄位', onclick: () => edit(-1) } }); });
  });
}

// ---------- 誰看得到 ----------
const SEE = [['me', '僅自己'], ['friends', '好友'], ['picked', '指定好友'], ['public', '公開']];
export function openSee(stage, { id }) {
  return stage.push((v) => {
    v.title('誰看得到'); den.sync();
    const run = (o) => stage.run(async () => { await den.share(id, o); v.redraw(); })();
    const choose = async (k) => { if (k !== 'picked') return run({ see: k }); const l = den.list(id), ids = await pickFriends(stage, { title: '給誰看', value: l.see_ids, ok: '確定' }); if (ids?.length) run({ see: 'picked', ids }); };
    v.draw(() => {
      const l = den.list(id); if (!l) return empty({ title: '這份坑單已經刪掉了' });
      if (!den.signedIn || den.state === 'local') return empty({ icon: 'cloud-off', title: den.signedIn ? '還不能公開' : '先登入帳號', text: den.signedIn ? '伺服器更新後就能用，坑單先存在這台裝置。' : '現在只存在這台裝置，別人看不到。', action: den.signedIn ? { label: '再試一次', onclick: () => den.sync().then(() => v.redraw()) } : { label: '帳號與登入', onclick: () => window.WOS?.go?.('Account') } });
      const show = (k, on) => run({ reveal: on ? [...l.reveal, k] : l.reveal.filter((x) => x !== k) }), F = l.fields, cut = new Set(l.priv), pin = (k, on) => den.putList({ id, priv: on ? l.priv.filter((x) => x !== k) : [...l.priv, k] }).then(() => v.redraw());
      return [
        rowsBox(SEE.filter(([k]) => k !== 'public' || !minor()).map(([k, t]) => row({ key: k, title: t, sub: k === 'picked' && l.see === 'picked' ? l.see_ids.length + ' 位' : '', checked: l.see === k, onclick: () => choose(k) }))),
        l.hidden ? h('p.so-note.dn-warn', { key: 'h' }, l.hidden === 'report' ? '這份坑單被多人檢舉，目前只有你看得到。' : '名稱或說明有不能公開的字，目前只有你看得到。') : null,
        l.see !== 'me' || l.code ? section('一起給看', { note: '待確認和標了「不公開」的不會給任何人看。' }, rowsBox(l.rate !== 'off' ? switchRow({ title: '評分', on: l.reveal.includes('score'), onchange: (b) => show('score', b) }) : null, switchRow({ title: '短評', on: l.reveal.includes('note'), onchange: (b) => show('note', b) }), F.map((f) => switchRow({ key: f.id, title: f.name, on: !cut.has('f.' + f.id), onchange: (b) => pin('f.' + f.id, b) })))) : null,
        minor() ? null : section('分享碼', { key: 'code', note: '拿到分享碼的人都能看，包含評分和短評。' }, l.code ? rowsBox(row({ title: h('span.dn-code', { 'data-no-hans': '' }, l.code.slice(0, 5) + ' ' + l.code.slice(5)), end: iconBtn('copy', '複製分享碼', async () => stage.toast((await copy(l.code)) ? '已複製' : '沒有複製成功，長按選取。')) }), row({ title: '換一組', sub: '舊的立刻失效', onclick: () => run({ code: 'new' }) }), row({ title: '收回分享碼', bad: true, onclick: () => run({ code: 'off' }) })) : rowsBox(row({ icon: 'ticket', title: '產生分享碼', onclick: () => run({ code: 'new' }) })))
      ];
    });
    v.on(den.on(() => v.redraw()));
  });
}

// ---------- 傳到聊天、檢舉 ----------
export async function sendList(stage, l, code) {
  if (l.mine) {
    if (!den.signedIn) { stage.toast('先登入 WARMTH 帳號，才能傳給別人。'); return; }
    if (l.see === 'me' && !l.code) {
      const to = await stage.choose({ title: '先決定給誰看', items: [{ id: 'friends', title: '好友都能看' }, minor() ? null : { id: 'code', title: '有分享碼的人', sub: '含評分和短評' }] }); if (!to) return;
      try { l = await den.share(l.id, to === 'code' ? { code: 'new' } : { see: 'friends' }); } catch (e) { stage.fail(e); return; }
    }
    if (den.state !== 'ok') await den.sync();
  }
  await shareCard(stage, { t: 'list', id: l.id, ...(l.mine ? (l.see === 'me' ? { code: l.code } : {}) : code ? { code } : {}) }, '[坑單] ' + l.title);
}
export async function reportList(stage, l, code) {
  const r = await stage.choose({ title: '檢舉坑單', items: ['騷擾', '詐騙', '不當內容', '兒少安全', '侵權', '其他'].map((t) => ({ id: t, title: t })) }); if (!r) return;
  const note = r === '其他' ? await stage.ask({ title: '說明原因', max: 300, multi: true, ok: '送出' }) : ''; if (note == null) return;
  try { await den.report(l.id, r, note, code); stage.toast('已送出檢舉'); } catch (e) { stage.fail(e); }
}
