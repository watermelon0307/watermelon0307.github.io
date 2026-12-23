// 行程裡的一個地方：看、加、改。地點只是文字：「地圖」是把這幾個字交給手機的地圖 App 去搜尋，這裡不取定位、也不嵌地圖。
import { h, icon, btn, iconBtn, chips, field, input, area, textBtn } from '../social/kit.mjs';
import { myMark } from './store.mjs';

export const KINDS = [['see', '景點', 'map-pin'], ['eat', '吃的', 'utensils'], ['shop', '買東西', 'shopping-bag'], ['stay', '住宿', 'bed'], ['move', '交通', 'train'], ['fun', '活動', 'ticket']];
export const glyphFor = (type) => KINDS.find((x) => x[0] === type)?.[2] || 'map-pin';
/** 從使用者寫的字猜一個交通圖示 */
export const wayIcon = (t) => (/走|步行|walk/i.test(t) ? 'footprints' : /公車|巴士|客運|bus/i.test(t) ? 'bus' : /飛機|航班|flight|[A-Z]{2}\d{2,4}/i.test(t) ? 'plane' : /船|渡輪|ferry/i.test(t) ? 'ship' : /單車|腳踏車|自行車|bike/i.test(t) ? 'bike' : /計程車|開車|租車|uber|taxi|機車/i.test(t) ? 'car' : /地鐵|捷運|電車|火車|高鐵|新幹線|鐵|線|JR|metro|train/i.test(t) ? 'train' : 'route');
/** 用手機的地圖 App 搜尋這幾個字 */
export function mapURL(text) {
  const q = encodeURIComponent(text), ua = navigator.userAgent; if (/iPhone|iPad|iPod|Macintosh/.test(ua)) return 'https://maps.apple.com/?q=' + q;
  return /Android/.test(ua) ? 'geo:0,0?q=' + q : 'https://www.google.com/maps/search/?api=1&query=' + q;
}
export const okURL = (u) => { try { const x = new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u); return x.protocol === 'https:' && x.hostname.includes('.') ? x.href : null; } catch { return null; } };
const stay = (m) => (m >= 60 ? Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : '') : m + ' 分鐘');

export function openStop(t, id) {
  const { app, s } = t; let off = () => {};
  const l = app.stage.sheet({ title: s.get(id)?.title || '', onClose: () => off(), body: (l) => {
    const x = s.get(id); if (!x) return h('p.so-lead', '這個行程已經刪除了'); const d = x.data, mine = myMark(x, 'like') != null; l.title?.(h('span', { 'data-no-hans': '' }, x.title));
    const act = (glyph, text, run, on) => h('button', { key: glyph, onclick: run, 'aria-pressed': on, class: on && 'on' }, icon(glyph, 21), h('span', text));
    return [h('p.tv-meta', [d.day ? t.label(d.day) : '口袋名單', d.t, d.mins && '停留 ' + stay(d.mins)].filter(Boolean).join('　')),
      d.how && h('p.tv-fact', { key: 'how' }, icon(wayIcon(d.how), 17), h('span', { 'data-no-hans': '' }, d.how)), d.addr && h('p.tv-fact', { key: 'addr' }, icon('map-pin', 17), h('span', { 'data-no-hans': '' }, d.addr)),
      x.body && h('p.tv-note', { key: 'note', 'data-no-hans': '' }, x.body),
      h('div.tv-acts', h('a', { key: 'map', href: mapURL(d.addr || x.title), target: '_blank', rel: 'noopener noreferrer' }, icon('map', 21), h('span', '地圖')), okURL(d.url || '') && h('a', { key: 'link', href: okURL(d.url), target: '_blank', rel: 'noopener noreferrer' }, icon('link', 21), h('span', '連結')),
        !t.lock && (d.day ? act(x.state ? 'circle-check' : 'check', '去過', () => s.save(id, { state: x.state ? '' : 'done' }).catch(t.fail), !!x.state) : act('heart', '想去', () => s.mark(id, 'like', mine ? null : true).catch(t.fail), mine)),
        !t.lock && act('move', d.day ? '移到' : '排進', async () => { l.close(); t.move(s.get(id)); }), !t.lock && act('pencil', '編輯', () => { l.close(); editStop(t, s.get(id)); }))];
  } });
  off = s.on(() => { if (l.open) l.redraw(); }); return l;
}

const LEN = [[30, '30 分'], [60, '1 小時'], [90, '1.5 小時'], [120, '2 小時'], [180, '3 小時']];
/** 新增（x＝null）或改一個地方。day：排在哪一天，null＝口袋名單 */
export async function editStop(t, x, day = x?.data.day ?? null) {
  const { app, s } = t, d = x?.data || {}, f = { title: x?.title || '', body: x?.body || '', t: d.t || '', mins: d.mins || null, type: d.type || 'see', how: d.how || '', addr: d.addr || '', url: d.url || '' }; let err = {}, full = !!(x && (d.how || d.addr || d.url || x.body || d.mins));
  const save = async (again) => {
    const title = f.title.replace(/\s+/g, ' ').trim(), url = f.url.trim() ? okURL(f.url.trim()) : ''; err = { title: title ? '' : '還沒寫名稱', url: url === null ? '連結不完整' : '' }; if (err.title || err.url) { l.redraw(); return; }
    const data = { t: f.t || null, mins: f.mins || null, type: f.type, how: f.how.trim() || null, addr: f.addr.trim() || null, url: url || null }, list = t.stops(day).filter((y) => y.id !== x?.id), patch = { title, body: f.body.trim() };
    // 有寫時間就排到對的位置；沒寫的放最後
    const place = () => { if (!f.t) return s.after(list); const i = list.findIndex((y) => y.data.t && y.data.t > f.t); return i < 0 ? s.after(list) : s.between(list[i - 1], list[i]); };
    if (x) { if (f.t && f.t !== d.t && day) patch.pos = place(); await s.save(x.id, { ...patch, data }); l.close(); return; }
    s.add('stop', { ...patch, parent: t.id, pos: place(), data: { ...data, day } }).catch(t.fail);
    if (!again) { l.close(); return; } Object.assign(f, { title: '', body: '', how: '', addr: '', url: '', t: '' }); l.redraw.now(); l.body.querySelector('input')?.focus(); app.toast('加好了');
  };
  const l = app.stage.sheet({ title: x ? '編輯行程' : day ? t.label(day) : '口袋名單', focus: !x, right: x && iconBtn('trash', '刪除', async () => { if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '刪除後可以馬上復原。', ok: '刪除', danger: true })) return; l.close(); try { await s.drop(x.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(t.fail) } }); } catch (e) { t.fail(e); } }), body: () => [
    field('名稱', input({ value: f.title, max: 60, placeholder: '清水寺', oninput: (v) => { f.title = v; if (err.title) { err = {}; l.redraw(); } }, onenter: () => app.run(() => save())() }), { error: err.title }),
    chips(KINDS.map(([k, label, glyph]) => [k, label, glyph]), f.type, (k) => { f.type = k; l.redraw(); }, { label: '類型', line: true }),
    day && h('div.tv-two', { key: 'time' }, field('時間', input({ type: 'time', value: f.t, onchange: (v) => { f.t = v; l.redraw(); } })), field('怎麼去', input({ value: f.how, max: 60, placeholder: '公車 206', oninput: (v) => { f.how = v; } }))),
    full ? [day && h('div.so-fld', { key: 'len' }, h('div.lb', '停留'), chips(LEN, f.mins, (v) => { f.mins = f.mins === v ? null : v; l.redraw(); }, { label: '停留多久', line: true, off: true })),
      field('地址', input({ value: f.addr, max: 200, placeholder: '輸入地址', oninput: (v) => { f.addr = v; } })), field('連結', input({ value: f.url, max: 500, type: 'url', placeholder: '官網、訂位', oninput: (v) => { f.url = v; if (err.url) { err = {}; l.redraw(); } } }), { error: err.url }), field('備註', area({ value: f.body, max: 1000, rows: 3, placeholder: '輸入備註', oninput: (v) => { f.body = v; } }))]
      : h('div.tv-more', { key: 'more' }, textBtn('地址・連結・備註', () => { full = true; l.redraw(); }))
  ], foot: x ? [btn('儲存', app.run(() => save()), { kind: 'main', block: true })] : [btn('再加一個', app.run(() => save(true))), btn('加入', app.run(() => save()), { kind: 'main' })] });
  await l.done;
}
