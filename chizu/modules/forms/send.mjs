// 傳出去的那一份：只帶填的人需要的東西，不帶回覆、不帶鑰匙。連結把題目壓在 # 後面，檔案把照片一起包進去。
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { FORM, pack } from './fill/pack.mjs';
import { formTitle } from './model.mjs';

export const LINK_MAX = 7000;                                                      // 再長有些聊天 App 會把網址截斷
const imagesIn = (f) => [f.look?.coverBlob, ...(f.questions || []).flatMap((q) => [q.img, ...(q.options || []).map((o) => o.img)])].filter(Boolean);
export const hasImages = (f) => imagesIn(f).length > 0;
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
/** 要傳出去的定義。撤掉只有自己需要看的：狀態、收件的設定（只留對方送得到的地址和公鑰） */
export function outForm(f) {
  const b = f.back || {}, back = b.way === 'ntfy' ? { way: 'ntfy', url: b.url, topic: b.topic, pub: b.pub } : b.way === 'mail' && b.email ? { way: 'mail', email: b.email } : { way: 'code' };
  return tidy({ id: f.id, title: formTitle(f), desc: f.desc, mode: f.mode, look: tidy(f.look || {}), questions: f.questions.map((q) => tidy({ ...q, options: q.options?.map(tidy) })), rules: f.rules, thanks: tidy(f.thanks || {}), numbered: f.numbered, sendText: f.sendText, until: f.until, again: f.again === false ? undefined : f.again, from: f.from || settings.peek('me.name', '') || undefined, back });
}
async function small(id, side = 1400) {
  const b = await blobs.blob(id); if (!b) return ''; const bmp = await createImageBitmap(b).catch(() => null); if (!bmp) return ''; const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext('2d'); if (b.type !== 'image/png') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL(b.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82);
}
/** 連結。有照片或太長就回 { why }，畫面會請使用者改用檔案 */
export async function linkOf(f) {
  if (hasImages(f)) return { why: '這份表單有照片，連結裝不下，請用檔案。' }; const url = new URL('./fill/', import.meta.url).href + '#' + (await pack(FORM, outForm(f)));
  return url.length > LINK_MAX ? { why: '題目比較多，連結太長會被截斷，請用檔案。', length: url.length } : { url, length: url.length };
}
export async function htmlOf(f) {
  const out = outForm(f), pic = async (id, side) => (id ? await small(id, side) : undefined); if (out.look.coverBlob) out.look = { ...out.look, coverBlob: await pic(out.look.coverBlob, 1800) };
  for (const q of out.questions) { if (q.img) q.img = await pic(q.img); for (const o of q.options || []) if (o.img) o.img = await pic(o.img, 700); }
  const { singleFile } = await import('./bundle.mjs'); return singleFile(out);
}
export const fileOf = async (f) => new File([await htmlOf(f)], formTitle(f).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 50) + '.html', { type: 'text/html' });
