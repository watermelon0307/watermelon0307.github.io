// 群組備份：把自己看得到的東西存成一個 zip（網頁版可以直接打開，另附 JSON）。整理全在這台裝置上做，不經過別的地方。
// 一定要成立的事：
// · 只有伺服器願意給我的：看不到的頻道、封鎖的人、清空過的聊天記錄、撤回的訊息都不會出現。
// · 檔案裡的人只有暱稱，沒有帳號編號、電話、Email。
// · 隨時能停；停了不留下半個檔案。
import { h, icon, btn, list, row, section, switchRow, segmented, progress, name, time } from './kit.mjs';
import { rpc } from './net.mjs';
import { save, mediaURL, blobURL } from './media.mjs';
import { bind } from './group.mjs';
import { Pack, safe } from './pack.mjs';
import { APPS, kindName } from '../mini/apps.mjs';

const RANGE = [['30', '30 天', 30], ['365', '一年', 365], ['all', '全部', 0]], MAX = 200 * 1048576, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), stamp = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'), bytes = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'video/webm': 'webm', 'text/plain': 'txt' };
const KIND = { image: '圖片', sticker: '貼圖', voice: '語音', asset: '檔案', redpacket: '紅包', transfer: '轉帳', activity: '一起玩', card: '卡片' }, UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** 一頁網頁：沒有任何程式、不連外部 */
export const html = (title, body, back = '') => `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>
body{margin:0 auto;max-width:720px;padding:40px 22px 80px;font:16px/1.75 system-ui,"PingFang TC","Noto Sans TC",sans-serif;color:#26313f;background:#f4f6f9}h1{font:700 30px/1.3 "Noto Serif TC","Songti TC",serif;margin:0 0 6px}h2{font:700 19px/1.4 "Noto Serif TC","Songti TC",serif;margin:44px 0 12px}h3{margin:0;font-size:16px}a{color:#3f6e9e}
.by,time{color:#6d7887;font-size:13px}article{padding:16px 0;border-top:1px solid #dde3ea}.m{display:grid;grid-template-columns:7em 1fr;grid-template-rows:auto 1fr;gap:0 14px;padding:7px 0}.m b{font-size:14px;overflow-wrap:anywhere}.m time{grid-column:1}.m div{grid-row:1/3;grid-column:2}p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}img{max-width:min(100%,320px);border-radius:12px;display:block;margin:6px 0}.s{text-align:center;color:#6d7887;font-size:13px;padding:8px 0}ul{padding:0;list-style:none}li{padding:9px 0;border-top:1px solid #dde3ea}q{display:block;color:#6d7887;font-size:13px;quotes:none}
@media(prefers-color-scheme:dark){body{color:#dfe5ee;background:#10151d}a{color:#8fb6de}article,li{border-color:#28313d}}</style>${back ? `<p><a href="${back}">返回目錄</a></p>` : ''}${body}</html>`;
const link = (path) => path.split('/').map(encodeURIComponent).join('/');

/** 真的去整理。o：{ days, talk, pics, news, mini }；step(字, 0–1)；stop() 回 true 就停 */
export async function build(G, o, step, stop) {
  const z = new Pack(), since = o.days ? Date.now() - o.days * 864e5 : 0, who = Object.fromEntries((G.members || []).map((m) => [m.id, m.nick || m.nickname])), out = { group: G.name, saved: new Date().toISOString(), range: o.days ? o.days + ' 天' : '全部' }, toc = [], miss = { n: 0 }, sum = { talk: 0, pics: 0 };
  const halt = () => { if (stop()) throw Object.assign(new Error('已取消'), { quiet: true, stopped: true }); };
  const ask = async (fn, args) => { for (let n = 0; ; n++) { halt(); try { const r = await rpc(fn, args); halt(); return r; } catch (e) { if (e.stopped || n >= 8 || !['LINK_RATE', 'NET'].includes(e.code)) throw e; for (let i = 0; i < (e.code === 'NET' ? 4 : 20); i++) { await wait(500); halt(); } } } };
  const pic = async (get, folder, title) => { if (!o.pics) return null; if (z.size > MAX) { miss.n++; return null; } try { const { data, mime, u = bytes(data) } = await get(); sum.pics++; return z.add(folder + '/' + safe(title).replace(/\.[a-z0-9]{1,5}$/i, '') + '.' + (EXT[mime] || /\.([a-z0-9]{1,5})$/i.exec(title || '')?.[1] || 'bin'), u); } catch (e) { if (e.stopped || e.code === 'NET') throw e; miss.n++; return null; } };
  const file = async (get, id) => { halt(); const b = await (await fetch(await get(id))).blob(); return { mime: b.type, u: new Uint8Array(await b.arrayBuffer()) }; };
  const dataURL = (s) => { const m = /^data:([^;,]+)[^,]*;base64,(.+)$/s.exec(s || ''); return m && { mime: m[1], data: m[2] }; };
  const show = (p) => (p ? /\.(jpe?g|png|webp|gif)$/i.test(p) ? `<img src="../${link(p)}" alt="" loading="lazy">` : `<a href="../${link(p)}">${esc(p.split('/').pop())}</a>` : '');
  const uses = (d) => { const got = []; const dig = (x, k) => { if (typeof x === 'string') { if (UUID.test(x) && /^(pics?|photos?|cover|blob|file|img)$/.test(k)) got.push(x); } else if (Array.isArray(x)) x.forEach((y) => dig(y, k)); else if (x && typeof x === 'object') for (const [a, b] of Object.entries(x)) dig(b, a); }; dig(d, ''); return [...new Set(got)]; };
  const clean = (x) => (typeof x === 'string' ? (UUID.test(x) ? who[x] || undefined : x) : Array.isArray(x) ? x.map(clean).filter((y) => y !== undefined) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [who[k] || (UUID.test(k) ? '' : k), clean(v)]).filter(([k, v]) => k && v !== undefined)) : x);
  const rooms = [{ id: G.id, name: '大廳', chan: 'text' }, ...(G.chans || [])], jobs = (o.news ? 1 : 0) + (o.talk ? rooms.filter((r) => r.chan === 'text' || r.chan === 'forum').length : 0) + (o.mini ? 1 : 0); let done = 0;

  if (o.news) {
    step('公告', done / jobs); const all = []; let r, before = null;
    do { r = await ask('notices', { p_room: G.id, p_before: before }); all.push(...r.items); before = r.items.at(-1)?.at; } while (r.more && before && new Date(before) >= since);
    const keep = all.filter((x) => new Date(x.at) >= since || x.top); out.notices = keep.map((x) => ({ title: x.title, body: x.body, author: x.name, at: x.at }));
    if (keep.length) { z.add('網頁/公告.html', html('公告', '<h1>公告</h1>' + keep.map((x) => `<article><h3>${esc(x.title)}</h3><time>${esc(x.name)} ${stamp(x.at)}</time><p>${esc(x.body)}</p></article>`).join(''), '../打開我.html')); toc.push(['公告', '公告', keep.length + ' 則']); } done++;
  }
  if (o.talk) for (const R of rooms) {
    if (R.chan === 'text') {
      const all = []; let before = null, r; step(R.name, done / jobs);
      do { r = await ask('messages', { p_room: R.id, p_before: before, p_limit: 100 }); all.unshift(...r.messages); before = r.messages[0]?.id; step(R.name + '・' + all.length + ' 則', (done + 1 - 1 / (1 + all.length / 400)) / jobs); } while (r.more && before && new Date(r.messages[0].at) >= since);
      const keep = all.filter((m) => !m.recalled && new Date(m.at) >= since && (m.kind !== 'system' || !m.meta?.recall)), rows = []; let day = '', body = '';
      for (const m of keep) {
        halt(); const a = m.kind === 'bot' ? 'AI・' + (m.meta?.name || '') : m.kind === 'system' ? '' : who[m.sender] || m.meta?.who || '已離開的成員', meta = m.meta || {}; let att = null;
        if (m.kind === 'image' && meta.img) att = await pic(async () => dataURL(meta.img), '圖片/' + safe(R.name), stamp(m.at).replace(/:/g, '') + '.jpg');
        else if (m.kind === 'asset') att = await pic(async () => { const x = await ask('asset', { p_id: m.id }); return { mime: x.mime, data: x.data.replace(/\s/g, '') }; }, '圖片/' + safe(R.name), meta.name || '檔案');
        const text = m.body || (m.kind === 'asset' ? meta.name || KIND.asset : m.kind === 'activity' || m.kind === 'card' ? meta.title || meta.card?.title || KIND[m.kind] : m.kind === 'sticker' ? meta.name || KIND.sticker : KIND[m.kind] || '');
        rows.push({ id: m.id, at: m.at, ...(a && { author: a }), kind: m.kind, text, ...(att && { file: att }), ...(m.reply && { reply: m.reply }), ...(m.edited && { edited: true }) });
        const d = stamp(m.at).slice(0, 10); if (d !== day) body += `<h2>${day = d}</h2>`;
        body += m.kind === 'system' ? `<div class="s">${esc(m.body)}</div>` : `<div class="m"><b>${esc(a)}</b><time>${stamp(m.at).slice(11)}</time><div>${m.reply ? `<q>回覆 ${esc((rows.find((x) => x.id === m.reply)?.text || '先前的訊息').slice(0, 60))}</q>` : ''}${att && m.kind === 'image' && !m.body ? '' : `<p>${esc(text)}</p>`}${show(att)}</div></div>`;
        if (o.pics && att) step(R.name + '・圖片 ' + sum.pics, (done + .9) / jobs);
      }
      (out.channels ||= []).push({ name: R.name, messages: rows }); sum.talk += rows.length;
      if (rows.length) toc.push([R.name, z.add('網頁/' + safe(R.name) + '.html', html(R.name, `<h1>${esc(R.name)}</h1>` + body, '../打開我.html')).slice(3, -5), rows.length + ' 則']); done++;
    } else if (R.chan === 'forum') {
      const all = []; let before = null, r; step(R.name, done / jobs);
      do { r = await ask('forum', { p_room: R.id, p_before: before }); all.push(...r.items.filter((x) => !all.some((y) => y.id === x.id))); before = r.items.filter((x) => !x.top).at(-1)?.last_at || null; } while (r.more && before);
      const rows = []; let body = '';
      for (const [i, t] of all.entries()) {
        const first = await ask('forum_get', { p_id: t.id }), T = first.topic, re = [...first.replies.items]; if (new Date(T.last_at || T.at) < since) continue; for (let x = first.replies; x.more; re.push(...x.items)) x = (await ask('forum_get', { p_id: t.id, p_after: re.at(-1).at })).replies;
        const photos = async (ids) => { const got = []; for (const id of ids || []) { const f = await pic(() => file(mediaURL, id), '圖片/' + safe(R.name), T.title); if (f) got.push(f); } return got; };
        const top = await photos(T.photos), says = []; for (const x of re) says.push({ at: x.at, author: x.name, text: x.body, files: await photos(x.photos) });
        rows.push({ title: T.title, tag: T.tag, author: T.name, at: T.at, text: T.body, files: top, replies: says }); body += `<article><h3>${esc(T.title)}</h3><time>${esc(T.name)} ${stamp(T.at)}</time><p>${esc(T.body)}</p>${top.map(show).join('')}${says.map((x) => `<div class="m"><b>${esc(x.author)}</b><time>${stamp(x.at).slice(5)}</time><div><p>${esc(x.text)}</p>${x.files.map(show).join('')}</div></div>`).join('')}</article>`; step(R.name + '・' + (i + 1) + ' 篇', (done + (i + 1) / all.length) / jobs);
      }
      (out.forums ||= []).push({ name: R.name, topics: rows }); if (rows.length) toc.push([R.name, z.add('網頁/' + safe(R.name) + '.html', html(R.name, `<h1>${esc(R.name)}</h1>` + body, '../打開我.html')).slice(3, -5), rows.length + ' 篇']); done++;
    }
  }
  if (o.mini) {
    step('小程式', done / jobs); const all = new Map(); let r, from = 0;
    do { r = await ask('mini', { p_room: G.id, p_app: null, p_since: from }); for (const x of r.items) if (!x.gone) all.set(x.id, x); from = r.rev; step('小程式・' + all.size + ' 項', (done + .4) / jobs); } while (r.more);
    const by = Map.groupBy ? Map.groupBy(all.values(), (x) => x.app) : [...all.values()].reduce((m, x) => m.set(x.app, [...(m.get(x.app) || []), x]), new Map()); out.apps = {};
    for (const [k, items] of by) {
      const label = APPS[k]?.name || k, rows = []; let body = '';
      for (const x of items) { halt(); const files = []; for (const id of o.pics ? uses(x.data) : []) { const f = await pic(() => file(blobURL, id), '圖片/' + safe(label), x.title || label); if (f) files.push(f); }
        const it = { kind: kindName(k, x.kind), title: x.title || '', text: x.body || '', author: who[x.author] || '已離開的成員', at: x.made, ...(x.due && { due: x.due }), ...(x.state && { state: x.state }), ...(x.data && Object.keys(x.data).length && { data: clean(x.data) }), ...(files.length && { files }) }; rows.push(it);
        body += `<article><h3>${esc(it.title || it.kind)}</h3><time>${esc(it.kind)}　${esc(it.author)} ${stamp(it.at)}</time>${it.text ? `<p>${esc(it.text)}</p>` : ''}${files.map(show).join('')}</article>`; }
      out.apps[label] = rows; toc.push([label, z.add('網頁/' + safe(label) + '.html', html(label, `<h1>${esc(label)}</h1>` + body, '../打開我.html')).slice(3, -5), rows.length + ' 項']);
    } done++;
  }
  halt(); if (!toc.length) return null;
  z.add('資料.json', JSON.stringify(out, null, 2)); z.add('打開我.html', html(G.name, `<h1>${esc(G.name)}</h1><p class="by">${stamp(Date.now())} 備份，${esc(out.range)}</p><ul>${toc.map(([t, f, n]) => `<li><a href="${link('網頁/' + f + '.html')}">${esc(t)}</a> <span class="by">${esc(n)}</span></li>`).join('')}</ul>`));
  step('', 1); return { blob: z.blob(), size: z.size, miss: miss.n, ...sum, file: safe(G.name) + ' ' + stamp(Date.now()).slice(0, 10) + '.zip' };
}

export function openBackup(stage, { room }) {
  const o = { days: 30, talk: true, news: true, mini: true, pics: false }; let run = null, got = null;
  return stage.push((v) => {
    v.title('備份'); const stop = () => { if (run) run.off = true; run = null; v.ask = null; v.redraw(); };
    const start = async () => {
      const my = run = { text: '準備中', at: 0 }; v.ask = async () => { if (!(await stage.confirm({ title: '停止備份', text: '還沒整理完，離開就不會有檔案。', ok: '停止', danger: true }))) return false; stop(); return true; }; v.redraw();
      try { const r = await build(B.G, o, (text, at) => { my.text = text; my.at = Math.max(my.at, at); if (run === my) v.redraw(); }, () => my.off || !v.alive); if (run !== my) return; got = r; if (!r) stage.toast('這段時間沒有內容'); }
      catch (e) { if (!e.stopped) stage.fail(e); } finally { if (run === my) { run = null; v.ask = null; v.redraw(); } }
    };
    const B = bind(v, stage, room, (G) => {
      if (run) { v.foot(btn('停止', stop, { block: true })); return h('div.gb-run', { role: 'status' }, h('b', Math.round(run.at * 100), h('small', '%')), progress(run.at, 1, { label: '備份進度' }), h('p', name(run.text))); }
      if (got) { v.foot(btn('重新備份', () => { got = null; v.redraw(); }), btn('儲存', async () => { await save(got.blob, got.file, 'application/zip'); }, { kind: 'main', icon: 'download' }));
        return h('div.gb-done', icon('archive', 34), h('h2', { 'data-no-hans': '' }, got.file.replace(/\.zip$/, '')), h('p', [got.talk && got.talk + ' 則訊息', got.pics && got.pics + ' 個檔案', mb(got.size)].filter(Boolean).join('・')), got.miss > 0 && h('p.warn', got.miss + ' 個檔案沒有放進來，已刪除或超過 200 MB'), h('small', '檔案沒有加密，請自己收好。')); }
      const none = !(o.talk || o.news || o.mini), flip = (k) => (on) => { o[k] = on; v.redraw(); };
      v.foot(btn('開始', start, { kind: 'main', block: true, disabled: none }));
      return [section('範圍', segmented(RANGE.map(([k, l]) => [k, l]), String(o.days || 'all'), (k) => { o.days = RANGE.find((x) => x[0] === k)[2]; v.redraw(); }, { label: '範圍' })),
        section('內容', { note: '只包含你看得到的內容。成員只留暱稱，不含電話與 Email；撤回的訊息不會出現。' }, list([['talk', '聊天記錄', (G.chans || []).some((c) => c.chan === 'forum') ? '含論壇' : ''], ['news', '公告'], ['mini', '小程式'], ['pics', '圖片與檔案', '檔案會變大']].map(([k, title, sub]) => switchRow({ title, sub, on: o[k], onchange: flip(k) }))))];
    }, ['room']);
  });
}
