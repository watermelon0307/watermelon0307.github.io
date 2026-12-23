// 字體庫的動作：收進來、登記給整個芝芝用、套用、還原
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { setLook } from '../../core/theme.mjs';
import { FONTS, ensureFont, userFonts } from '../../core/fonts.mjs';
import { pickFiles, toast } from '../../core/ui.mjs';
import { readFont } from './sfnt.mjs';
import { coverOf, drawnHas } from './glyphs.mjs';

const BACK = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif";
const hash = (s) => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
export const faceName = (family) => 'cz-u' + hash(family);
export const idOf = (family) => 'user:' + hash(family);
const weightOf = (f) => { const w = f.axes?.find((a) => a.tag === 'wght'); return w ? `${w.min} ${w.max}` : String(f.weight || 400); };

/** 把同一家族的檔案放在一起；內建的字體也排進來 */
export function families() {
  const map = new Map(); for (const f of store.all('font')) { const k = String(f.family || f.title || '沒有名字的字體'); if (!map.has(k)) map.set(k, []); map.get(k).push(f); }
  const own = [...map].map(([family, files]) => { files.sort((a, b) => a.weight - b.weight || a.italic - b.italic); const vf = files.find((f) => f.axes?.length); return { id: idOf(family), family, name: files[0].title, files, own: true, fav: files.some((f) => f.pinned), axes: vf?.axes || [], weights: [...new Set(files.map((f) => f.weight))], stack: `'${faceName(family)}', ${BACK}` }; });
  return [...own.sort((a, b) => b.fav - a.fav || a.name.localeCompare(b.name, 'zh-Hant')), ...FONTS.map((f) => ({ id: f.id, family: f.id, name: f.name, desc: f.desc, own: false, files: [], axes: [], weights: f.one ? [400] : [400, 500, 600], stack: f.stack || `'Inter', ${BACK}` }))];
}
const loaded = new Map();
/** 真的把字體檔讀進瀏覽器。內建的走原本的樣式表 */
export function loadFamily(f) {
  if (!f.own) return ensureFont(f.id);
  return Promise.all(f.files.map((o) => { if (!loaded.has(o.file)) loaded.set(o.file, (async () => { const b = await blobs.blob(o.file); if (!b) throw new Error(`「${o.title}」的檔案不見了，請再放一次`); const face = new FontFace(faceName(f.family), await b.arrayBuffer(), { weight: weightOf(o), style: o.italic ? 'italic' : 'normal' }); await face.load(); document.fonts.add(face); })().catch((e) => { loaded.delete(o.file); throw e; })); return loaded.get(o.file); }));
}
const known = new Map();
/** 這套字體有沒有某個字：(字碼) => 真假 */
export async function hasOf(f) { if (!f.own) return () => true; const o = f.files[0]; if (!known.has(o.file)) { const buf = await (await blobs.blob(o.file)).arrayBuffer(), r = readFont(buf); if (r.glyphs) known.set(o.file, (cp) => r.glyphs.has(cp)); else { await loadFamily(f); known.set(o.file, drawnHas(faceName(f.family))); } } return known.get(o.file); }

const plainName = (n) => n.replace(/\.(ttf|otf|ttc|woff2?|TTF|OTF)$/, '').replace(/[-_](Regular|Bold|Light|Medium|Thin|Black|SemiBold|ExtraBold|VF|Variable.*)$/i, '').replaceAll('_', ' ');
const WORD = [[/thin|hairline/i, 100], [/extra ?light/i, 200], [/light/i, 300], [/medium/i, 500], [/semi ?bold|demi/i, 600], [/extra ?bold|heavy/i, 800], [/black/i, 900], [/bold/i, 700]];
export async function addFile(file) {
  if (file.size > 60e6) throw new Error('這個檔案太大了，超過 60 MB'); const buf = await file.arrayBuffer(), r = readFont(buf), family = r.family || plainName(file.name), style = r.style || 'Regular', weight = r.weight || WORD.find(([re]) => re.test(file.name))?.[1] || 400;
  const face = new FontFace('cz-try', buf); try { await face.load(); } catch { throw new Error(`瀏覽器讀不懂「${file.name}」，檔案可能壞掉了`); }
  const same = store.all('font').find((o) => o.family === family && o.style === style && o.weight === weight); if (same) throw new Error(`「${family} ${style}」已經在字體庫裡了`);
  let has = r.glyphs && ((cp) => r.glyphs.has(cp)); if (!has) { document.fonts.add(face); has = drawnHas('cz-try'); }
  const covers = coverOf(has); document.fonts.delete(face);
  const o = store.create('font', { title: family, family, familyEn: r.familyEn || '', style, weight, italic: !!r.italic, axes: r.axes || [], count: r.glyphs?.count || null, covers, fsType: r.fsType || 0, license: r.license || r.copyright || '', licenseUrl: r.licenseUrl || '', designer: r.designer || '', version: r.version || '', size: file.size, file: await blobs.put(file, { name: file.name }) }, { label: '放進字體庫' }); register(); return o;
}
export async function addFiles(files) { let ok = 0, last; const bad = []; for (const f of files) try { last = await addFile(f); ok++; } catch (e) { bad.push(e.message); } if (ok) toast(ok > 1 ? `放進 ${ok} 個字體檔` : `「${last.title}」放進來了`, { undo: ok === 1, tone: 'ok' }); if (bad.length) toast(bad[0] + (bad.length > 1 ? `，另外還有 ${bad.length - 1} 個沒放進來` : ''), { tone: 'bad' }); return last; }
export async function pickAndAdd() { return addFiles(await pickFiles({ accept: '.ttf,.otf,.ttc,.woff,.woff2,font/*', multiple: true })); }

/** 讓「外觀」那邊也選得到使用者的字體 */
export function register() { userFonts.value = families().filter((f) => f.own).map((f) => ({ id: f.id, name: f.name, stack: f.stack, one: f.weights.length < 2 && !f.axes.some((a) => a.tag === 'wght') })); }
export const usingUI = (f) => settings.get('theme.font', 'noto') === f.id;
export const usingHand = (f) => settings.get('fonts.hand', null) === f.id;
export async function applyUI(f) { await loadFamily(f); register(); setLook({ font: f.id }); }
export async function applyHand(f) { if (f) await loadFamily(f); settings.set('fonts.hand', f ? f.id : undefined); document.documentElement.style[f ? 'setProperty' : 'removeProperty']('--f-hand', f ? f.stack : undefined); }
/** 開機：登記名字，正在用的那幾套載進來 */
export async function boot() { register(); const all = families(), ui = all.find((f) => f.id === settings.peek('theme.font', '')), hand = all.find((f) => f.id === settings.peek('fonts.hand', '')); try { if (ui?.own) await loadFamily(ui); if (hand) await applyHand(hand); } catch { /* 檔案不在這台裝置上：先用預設字體 */ } }
