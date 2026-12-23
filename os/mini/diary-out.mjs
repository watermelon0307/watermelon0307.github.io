// 日記帶出去：整本匯出成一份網頁（照片包在裡面，離線也打得開、可以列印），或把一天的兩頁存成一張圖。
// 只有我看得到的：對方寫好、我還沒寫的那一頁不會在裡面。
import { h, icon, time, name } from '../social/kit.mjs';
import { blobURL, save, readData } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { SKY, MOOD } from './diary-write.mjs';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nick = (app, id) => (id === app.me ? app.room.me?.nickname || '我' : app.room.nameOf(id));
const file = (t) => t.replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 40) || '日記';
const pages = (app, b) => app.store.list('entry', { parent: b.id }).filter((e) => !e.sealed).sort((x, y) => (x.slot.slice(0, 10) < y.slot.slice(0, 10) ? -1 : x.slot.slice(0, 10) > y.slot.slice(0, 10) ? 1 : x.made - y.made));

export async function exportBook(app, b) {
  const list = pages(app, b), days = [...new Set(list.map((e) => e.slot.slice(0, 10)))]; if (!list.length) { app.toast('還沒有可以匯出的頁'); return; }
  const pics = new Map(); let lost = 0;
  for (const e of list) for (const id of e.data.pics || []) try { pics.set(id, await readData(await (await fetch(await blobURL(id))).blob())); } catch { lost++; }
  const one = (e) => `<article><header><b>${esc(nick(app, e.author))}</b><span>${[SKY[e.data.sky]?.[1], MOOD[e.data.mood]].filter(Boolean).map(esc).join('・')}</span></header>${(e.data.pics || []).map((id) => (pics.has(id) ? `<img src="${pics.get(id)}" alt="">` : '')).join('')}<p>${esc(e.body)}</p>${app.store.list('note', { parent: e.id }).map((n) => `<aside>${esc(n.body)}<i>${esc(nick(app, n.author))}</i></aside>`).join('')}</article>`;
  const html = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.title)}</title><style>
body{margin:0;background:#f3f4f3;color:#2b3138;font:16px/2 "Songti TC","Noto Serif TC","Source Han Serif TC",Georgia,serif}main{max-width:880px;margin:0 auto;padding:12vh 28px 16vh}h1{font-size:34px;letter-spacing:.08em;margin:0}h1+p{margin:.4em 0 10vh;color:#66707a}
section{padding:36px 0;border-top:1px solid #d5d9dc;break-inside:avoid}h2{margin:0 0 20px;font-size:15px;font-weight:500;color:#66707a}h2 b{font:400 44px/1 Georgia,serif;color:#2b3138;margin-right:12px}.two{display:grid;grid-template-columns:1fr 1fr;gap:0 48px}article{min-width:0}article+article{margin-top:28px}.two article+article{margin:0}
header{display:flex;justify-content:space-between;font-size:14px;color:#66707a}header b{color:#2b3138}article p{margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}img{display:block;width:100%;margin-top:10px}aside{margin-top:14px;padding-left:14px;border-left:1px solid #aab3ba;font-size:14px}aside i{font-style:normal;color:#66707a;margin-left:10px}
@media(max-width:600px){.two{grid-template-columns:1fr;gap:28px}}@media print{body{background:#fff}main{padding:0}}</style><main><h1>${esc(b.title)}</h1><p>${days.length} 天・${list.length} 頁</p>${days.map((k) => { const on = list.filter((e) => e.slot.startsWith(k)); return `<section><h2><b>${+k.slice(8)}</b>${esc(time.fullDate(time.fromKey(k)))} ${time.weekday(time.fromKey(k))}</h2><div class="${b.data.mode === 'swap' && on.length === 2 ? 'two' : ''}">${on.map(one).join('')}</div></section>`; }).join('')}</main></html>`;
  await save(html, file(b.title) + '.html', 'text/html'); app.toast(lost ? '已匯出，' + lost + ' 張照片讀不到' : '已匯出');
}

/** 這一天的兩頁並排，整段都在（不會被截斷） */
export async function picture(app, b, day) {
  const on = pages(app, b).filter((e) => e.slot.startsWith(day)).sort((x, y) => (x.author === app.me) - (y.author === app.me)), d = time.fromKey(day);
  const src = new Map(); for (const e of on) for (const id of (e.data.pics || []).slice(0, 1)) src.set(e.id, await blobURL(id).catch(() => null));
  const el = h('div.di-print', { 'aria-hidden': 'true' }, h('header', h('b.mk-num', String(+day.slice(8))), h('span', time.fullDate(d), h('small', time.weekday(d))), h('em', { 'data-no-hans': '' }, b.title)),
    h('div', { class: on.length > 1 && 'two' }, on.map((e) => h('article', h('h4', name(nick(app, e.author)), h('span', SKY[e.data.sky] && icon(SKY[e.data.sky][0]), MOOD[e.data.mood])), src.get(e.id) && h('img', { src: src.get(e.id) }), h('p', { 'data-no-hans': '' }, e.body)))));
  app.stage.root.append(el);
  try { await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))); await save(await snap(el, { scale: 3 }), file(b.title) + ' ' + day + '.png', 'image/png'); app.toast('已存成圖片'); } finally { el.remove(); }
}
