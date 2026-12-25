// 工具的實作：芝芝、自動化、語音叫得到，畫面自己也用同一份。
import { allThemes, themeOf, themeNow, themeNamed, look, setLook, pickTheme, pickStyle, STYLES, resetLook, defineTheme, LOOK } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { themeFrom, colorsFromWords, toHex, nameOf, toLch } from '../../core/color.mjs';
import { complete } from '../../ai/agent.mjs';
import { mend } from './check.mjs';

const ROUND = { sharp: 6, normal: 14, soft: 22 };
const SAY = { style: Object.fromEntries(STYLES.map((s) => [s.id, `「${s.name}」風格`])), density: { compact: '緊湊', cozy: '舒適', loose: '寬鬆' }, contrast: { true: '高對比開', false: '高對比關' }, mode: { light: '白天', dark: '夜晚', auto: '跟著系統' }, glass: { true: '毛玻璃開', false: '毛玻璃關' }, round: { sharp: '方角', normal: '標準圓角', soft: '更圓' }, font: { noto: '思源黑體', system: '系統字', round: '粉圓', hand: '芫荽手寫', serif: '明體' }, icons: { line: '線條圖示', tint: '淡彩圖示' }, live: { none: '背景不動', flow: '流動漸層', stars: '星點', fall: '飄落', wave: '海浪' }, paper: { none: '素色', grid: '方格', dots: '點點', lines: '橫線', wash: '漸層底', fiber: '紙張底' } };
export const byName = (n) => { const s = String(n || '').replace(/起司$|主題$/, '').trim(); return s ? themeNamed(s) : null; };
const words = (a) => [a.theme && `「${byName(a.theme)?.name || a.theme}」主題`, ...['style', 'mode', 'glass', 'round', 'density', 'contrast', 'font', 'icons', 'live', 'paper'].filter((k) => a[k] !== undefined).map((k) => SAY[k][a[k]]), a.scale && `文字 ${Math.round(a.scale * 15)}px`].filter(Boolean).join('、');
export function previewLook(a) { return a.reset ? '外觀全部恢復成預設（自己做的主題會留著）' : `現在：${themeOf(themeNow.value).name}\n換成：${words(a)}`; }
export async function changeLook(a) {
  if (a.reset) { await resetLook(); return { message: '外觀已恢復預設', open: '#/themes' }; }
  const before = Object.fromEntries(Object.keys(LOOK).map((k) => [k, settings.peek(k)])), t = a.theme ? byName(a.theme) : null; if (a.theme && !t) throw new Error(`沒有「${a.theme}」這套主題。可以選：${allThemes().map((x) => x.name).join('、')}`);
  const o = {}; for (const k of ['mode', 'glass', 'density', 'contrast', 'font', 'icons', 'live', 'paper', 'scale']) if (a[k] !== undefined) o[k] = a[k]; if (a.round) o.r = ROUND[a.round]; if (!t && !a.style && !Object.keys(o).length) throw new Error('要換什麼呢？例如「換成抹茶主題」「開深色」「字大一點」。');
  const back = a.style ? await pickStyle(a.style) : null; if (Object.keys(o).length) await setLook(o); if (t) await pickTheme(t.id);
  return { message: '已換成' + words({ ...a, theme: t?.name }), data: { theme: themeOf(t?.id || look('id')).name, ...o }, undo: () => { back?.(); for (const [k, v] of Object.entries(before)) settings.set(k, v); } };
}

// ---------- 自己做的主題 ----------
export const mine = () => settings.get('theme.mine', []);
export function saveTheme(t, { use = true } = {}) { const x = { ...t, id: t.id && t.id !== 'draft' ? t.id : 'my_' + shortId() }; settings.set('theme.mine', (l = []) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [...l, x])); defineTheme(x); if (use) pickTheme(x.id); return x; }
const SYS = `你是介面配色師。依使用者描述的感覺，配一套好看、耐看、字看得清楚的介面主題。輸出 JSON：{"name":"2–6 個字的中文名稱","desc":"一句 12 字以內的說明","paper":"頁面底色，很淺","cream":"次層底色，比頁面深一點點","main":"主色，用在按鈕與選取，明度中高、不刺眼","rind":"主色的深色版本，用在外框與焦點","ink":"文字顏色，很深，帶一點點主題的色相","night":"夜晚模式的底色，接近黑，帶一點點色相"}。顏色一律 #rrggbb。不要用純黑純白，不要螢光色。`;
// 一段描述 → 主題。有模型就請芝芝配，沒有就用詞找顏色；兩條路最後都會檢查對比
export async function themeFromWords(text, { signal } = {}) {
  let by = 'ai', r = null; try { r = await complete({ use: 'write', json: true, system: SYS, prompt: `感覺：${text}`, signal }); } catch (e) { if (e.code !== 'none' && e.code !== 'format') throw e; }
  const k = r && Object.fromEntries(['paper', 'cream', 'main', 'rind', 'ink', 'night'].map((x) => [x, toHex(r[x])])); if (k && Object.values(k).every(Boolean)) return { theme: mend({ id: 'draft', name: String(r.name || text).slice(0, 12), desc: String(r.desc || '').slice(0, 20), k }), by };
  by = 'rules'; const w = colorsFromWords(text); return { theme: w.base ? mend({ id: 'draft', name: text.slice(0, 12), desc: '', k: mixWords(w) }) : null, by };
}
// 說了兩種東西（雨天的咖啡店）：主色用最後說的，紙和夜晚的底偏向先說的
const mixWords = ({ base, also, soft }) => { const a = themeFrom(base, { soft }), b = also && also !== base ? themeFrom(also, { soft: soft * 1.3 }) : a; return { ...a, paper: b.paper, cream: b.cream, night: b.night }; };
export async function makeTheme({ name, color, feel }) {
  const c = toHex(color); let t = null, by = 'rules'; if (c) t = mend({ id: 'draft', name: name || nameOf(c) + '色', desc: '', k: themeFrom(c) }); else if (feel) ({ theme: t, by } = await themeFromWords(feel)); if (!t) throw new Error('我需要一個顏色或一種感覺，例如「#8FB8A8」或「海邊的傍晚」。');
  const saved = saveTheme({ ...t, name: name || t.name }, { use: false }); await pickTheme(saved.id); return { message: `做好「${saved.name}」並換上了${by === 'rules' && !c ? '（沒有連上模型，用詞找的顏色）' : ''}`, data: { id: saved.id, name: saved.name, colors: saved.k }, open: '#/themes' };
}
export const hueOf = (h) => toLch(h)[2];

// ---------- 匯出、匯入 ----------
export function packLook({ theme = themeNow.peek(), withLook = true } = {}) {
  const t = allThemes().find((x) => x.id === theme), own = mine().some((x) => x.id === theme), skip = ['theme.id', 'theme.night', 'theme.wall', 'theme.css', 'theme.css.on', 'theme.mode', 'theme.vars'];
  return { chizu: 'look', v: 1, name: t.name, theme: own || !settings.peek('theme.id') ? { id: t.id, name: t.name, desc: t.desc, k: t.k, vars: t.vars } : { id: t.id, name: t.name }, ...(withLook && { look: Object.fromEntries(Object.keys(LOOK).filter((k) => !skip.includes(k) && settings.peek(k) !== undefined).map((k) => [k.slice(6), settings.peek(k)])), vars: settings.peek('theme.vars'), css: settings.peek('theme.css') || undefined }) };
}
// 別人給的 CSS 不能連到外面的網站：那會讓對方知道你什麼時候打開、甚至猜到你打了什麼
export const OUTSIDE = /@import\b[^;]*;?|(?:-webkit-)?(?:image-set|cross-fade|url)\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/gi;
export const cleanCSS = (css) => css.replace(OUTSIDE, (m) => (/^url\(\s*["']?data:/i.test(m) ? m : '/* 已移除外部連結 */ none'));
export const goesOutside = (css) => [...String(css || '').matchAll(OUTSIDE)].some((m) => !/^url\(\s*["']?data:/i.test(m[0]));
export function readPack(text) {
  let j; try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('讀不懂這個檔案。要選從主題工坊匯出的 .json。'); } if (j?.chizu !== 'look' || !j.theme) throw new Error('這不是芝芝的外觀檔。');
  const L = { ...j.look }; if (L.round) { L.r = ROUND[L.round]; delete L.round; } if ('dense' in L) { L.density = L.dense ? 'compact' : 'cozy'; delete L.dense; }   // 舊版匯出的寫法
  const k = j.theme.k && Object.fromEntries(['paper', 'cream', 'main', 'rind', 'ink', 'night'].map((x) => [x, toHex(j.theme.k[x]) || themeFrom('#ffd66b')[x]])), safeVars = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([n, x]) => /^--[\w-]+$/.test(n) && typeof x !== 'object' && !/url\(|image-set\(|[;{}]/i.test(String(x)))) : undefined);
  const vars = j.theme.vars && (j.theme.vars.light || j.theme.vars.dark ? { light: safeVars(j.theme.vars.light), dark: safeVars(j.theme.vars.dark) } : safeVars(j.theme.vars));
  return { name: String(j.name || j.theme.name || '匯入的主題').slice(0, 20), theme: k ? { name: String(j.theme.name || j.name || '匯入的主題').slice(0, 20), desc: String(j.theme.desc || '').slice(0, 30), k, vars } : null, builtin: k ? null : allThemes().find((t) => t.id === j.theme.id) || null, look: Object.fromEntries(Object.entries(L).filter(([n, v]) => 'theme.' + n in LOOK && (n === 'r' ? Number.isFinite(v) : typeof v === typeof LOOK['theme.' + n]))), vars: safeVars(j.vars), css: typeof j.css === 'string' ? j.css : '' };
}
export async function applyPack(p, { css = false } = {}) { let id = p.builtin?.id; if (p.theme) id = saveTheme(p.theme, { use: false }).id; const o = { ...p.look }; if (p.vars && Object.keys(p.vars).length) o.vars = p.vars; if (css && p.css) o.css = cleanCSS(p.css); if (Object.keys(o).length) await setLook(o); if (id) await pickTheme(id); return id; }
