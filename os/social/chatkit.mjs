// 聊天那幾頁（搜尋、收藏、書籤、訊息串、聊天記錄、定時）共用的：回到聊天裡的某一則、種類的名字、訊息裡的圖、轉發。
import { h, icon, css, time } from './kit.mjs';
import { rpc, uuid, uid } from './net.mjs';
import { vault } from './media.mjs';
import { pickRooms, sendCard, sendText } from './share.mjs';
import { registerMenu } from '../context-menu.js';

export const style = () => css(import.meta.url, './chat.css');

/** 種類 → [名字, 圖示]；跟伺服器分的一樣（warmth_link__sort） */
export const SORTS = { text: ['文字', 'text-quote'], image: ['圖片', 'image'], video: ['影片', 'film'], file: ['檔案', 'file'], link: ['連結', 'link'], voice: ['語音', 'mic'], card: ['卡片', 'layers'] };
/** 書籤的六種顏色 */
export const INKS = ['茜', '琥珀', '松葉', '湖水', '靛青', '藤紫'];

export const bytes = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.0', '') + ' MB');
/** 副檔名，畫在檔案的標籤上：最多四個字 */
export const ext = (file) => (/\.([a-z0-9]{1,5})$/i.exec(file || '')?.[1] || '檔案').toUpperCase().slice(0, 4);
export const host = (text) => /https?:\/\/(?:www\.)?([^\s/?#]+)/i.exec(text || '')?.[1] || '';
export const link = (text) => /https?:\/\/[^\s<>"「」（）]+/i.exec(text || '')?.[0] || '';
/** 內建大表情的代號 → 字；不是內建的回空字串 */
export function sticker(id) {
  const m = /^u([0-9a-f]{2,6}(?:-[0-9a-f]{2,6}){0,7})$/i.exec(String(id || '')); if (!m) return '';
  try { return String.fromCodePoint(...m[1].split('-').map((x) => parseInt(x, 16))); } catch { return ''; }
}
/** 今天就只寫時間；別天寫日期 */
export const when = (t) => (time.dayGap(t) === 0 ? time.clock(t) : time.stamp(t));

/** 長按、右鍵、鍵盤的選單鍵都會叫 fn(那個節點)：h('li', { ...hold((el) => stage.menu(el, […])) }, …) */
export const hold = (fn) => ({ data: { hold: '' }, ref: (el) => { el.__hold = fn; } });
registerMenu('[data-hold]', (el) => el.__hold && { present: () => el.__hold(el) });

// ---------- 內文 ----------
let kit = null;
/** 訊息的內文照聊天室的排版畫；排版的檔案載不到就是一般的字。say(文字) → 節點 */
export const prose = () => (kit ||= import('../link/rich/view.mjs').then(async (m) => { await m.ready(); return { say: (t, o) => m.rich(t, o), plain: m.plain }; }).catch(() => { kit = null; return { say: (t) => h('p.ch-p', t), plain: (t, n = 200) => String(t || '').slice(0, n) }; }));
/** 找到的字標出來。words 是空白分開的詞，大小寫不分 */
export function glow(text, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length); if (!words.length) return text;
  const low = String(text).toLowerCase(), out = []; if (low.length !== String(text).length) return text;   // 少數文字轉小寫會變長，位置對不上就不標
  let i = 0, from = 0;
  while (i < low.length) { const w = words.find((x) => low.startsWith(x, i)); if (!w) { i++; continue; } if (i > from) out.push(text.slice(from, i)); out.push(h('mark', text.slice(i, i + w.length))); i += w.length; from = i; }
  if (from < text.length) out.push(text.slice(from)); return out;
}

// ---------- 訊息、收藏、聊天記錄裡的圖 ----------
const memo = new Map();
const unpack = (data) => { const [head, body] = data.split(','), bin = atob(body), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: /^data:([^;,]+)/.exec(head)?.[1] || '' }); };
/** 拿過的留在這台裝置，下次不用再下載；同時最多留 60 張的網址 */
function picture(key, load) {
  const hit = memo.get(key); if (hit) { memo.delete(key); memo.set(key, hit); return hit; }
  const p = (async () => {
    const old = await vault.get('blob', key); if (old?.b) return URL.createObjectURL(old.b);
    const data = await load(); if (!/^data:/.test(data || '')) throw new Error('沒有圖');
    const b = unpack(data); vault.set('blob', key, { b, at: Date.now() }).then(() => vault.trim('blob', 400)); return URL.createObjectURL(b);
  })();
  memo.set(key, p); p.catch(() => memo.delete(key));
  if (memo.size > 60) { const [k, old] = memo.entries().next().value; memo.delete(k); old.then((u) => setTimeout(() => URL.revokeObjectURL(u), 30000), () => {}); }
  return p;
}
/** m：{ id, kind, meta }。圖片訊息的圖不在清單裡，看得到那一格才去拿 */
export const messagePic = (m) => (m.meta?.img ? Promise.resolve(m.meta.img) : picture('msg:' + m.id, async () => {
  if (m.kind !== 'asset') return (await rpc('manage', { p_id: m.id, p_action: 'get' })).meta?.img;
  const a = await rpc('asset', { p_id: m.id }); return 'data:' + (a.mime || 'image/jpeg') + ';base64,' + String(a.data || '').replace(/\s/g, '');
}));
export const favPic = (id) => picture('fav:' + id, async () => (await rpc('fav_file', { p_id: id })).data);
export const bundlePic = (id, n, via = []) => picture('bun:' + id + ':' + n, async () => (await rpc('bundle_pic', { p_id: id, p_n: n, p_via: via })).data);
/** 撤回了：這台裝置上的那一張也不留 */
export const forget = (id) => { memo.delete('msg:' + id); vault.del('blob', 'msg:' + id); };

// ---------- 回到聊天 ----------
const JUMP = 'warmth.link.jump';
/** 回到聊天室裡的那一則。已經在那個聊天室就直接跳過去；不在的話先記下要去哪，聊天頁打開之後自己拿（takeJump） */
export function toMessage(room, id) {
  const X = window.WarmthLinkExt; if (X?.jump && X.S.chat?.id === room) { X.over.close(); X.jump(id); return; }
  try { sessionStorage.setItem(JUMP, JSON.stringify({ u: uid(), room, id, t: Date.now() })); } catch { /* 記不下來：至少打開聊天室 */ }   // lint-ok 只有編號，用過就刪
  if (X) { X.over.close(); X.openRoom(room); } else window.WOS.go('Link.html#room=' + room);
}
export function takeJump(room) {
  try { const j = JSON.parse(sessionStorage.getItem(JUMP) || 'null'); if (j?.room !== room) return 0; sessionStorage.removeItem(JUMP); return j.u === uid() && Date.now() - j.t < 60000 ? Number(j.id) || 0 : 0; } catch { return 0; }   // lint-ok 同上
}

// ---------- 轉發 ----------
const reached = (to) => (to.length > 1 ? to.length + ' 個聊天' : '「' + to[0].name + '」');
/** 傳給挑好的聊天室：one(聊天室, 固定的編號) 各傳一次，有附話就跟在後面。回傳傳到幾個 */
async function hand(stage, to, one, say = (n) => '傳給' + reached(to.slice(0, n)) + '了') {
  let last = null; const ok = [];
  for (const r of to) { try { await one(r, uuid()); ok.push(r); if (to.note) await sendText(r.id, to.note); } catch (e) { last = e; } }
  if (last) { if (ok.length) stage.toast('有 ' + (to.length - ok.length) + ' 個聊天沒有傳到'); else stage.fail(last); } else stage.toast(say(ok.length));
  return ok.length;
}
/** 合併轉發：先做成一份不會變的聊天記錄，再把卡片傳過去 */
export async function forwardMerged(stage, room, ids) {
  const to = await pickRooms(stage, { title: '合併轉發給', note: true }); if (!to) return 0;
  const c = await rpc('bundle_new', { p_id: uuid(), p_room: room, p_ids: ids });
  return hand(stage, to, (r, key) => sendCard(r.id, { t: 'bundle', id: c.id }, '', key));
}
/** 逐條轉發：一則一則照順序傳。紅包、活動這些帶不走，會說跳過幾則 */
export async function forwardEach(stage, ids) {
  const to = await pickRooms(stage, { title: '轉發給', note: true }); if (!to) return 0; let skip = 0;
  return hand(stage, to, async (r, key) => { skip = Math.max(skip, (await rpc('forward', { p_ids: ids, p_room: r.id, p_key: key })).skipped); }, () => (skip ? '傳過去了，有 ' + skip + ' 則不能轉發' : '傳給' + reached(to) + '了'));
}
/** 把收藏傳到聊天室：用留下來的那一份 */
export async function forwardFav(stage, id) {
  const to = await pickRooms(stage, { title: '傳給', note: true }); if (!to) return 0;
  return hand(stage, to, (r, key) => rpc('fav_send', { p_id: id, p_room: r.id, p_client_id: key }));
}

/** 一則訊息縮成一行（書籤、提醒、搜尋都用）：圖片、檔案前面放小圖示，不寫「[圖片]」 */
export function gist(kind, text, o = {}) {
  const [, tag, rest] = /^\[([^\]]{1,6})\]\s*(.*)$/s.exec(text || '') || [], glyph = { 圖片: 'image', 影片: 'film', 檔案: 'file', 語音: 'mic', 音訊: 'music', 表情: 'smile', GIF: 'film', 聊天記錄: 'messages', 紅包: 'wallet', 轉帳: 'coins' }[tag];
  if (kind === 'text' || kind === 'bot' || !tag) return o.query ? glow(text || '', o.query) : text || '';
  return [icon(glyph || 'layers', 15), ' ', rest ? (o.query ? glow(rest, o.query) : rest) : tag];
}
