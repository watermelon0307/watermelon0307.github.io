// 沒有模型時：用一句話挑一個現成的骨架，再照句子補欄位、頁面和長相。挑不到就照列出來的欄位做一個新的。
import { foldText } from '../../../core/find.mjs';
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { TEMPLATES, templateOf, withoutSamples } from '../templates/index.mjs';
import { nameIn, listed, mentioned, wantsPage, lookIn, same } from './words.mjs';
import { scratch, ownTables, mainTable, hasPage, hasComp } from './pages.mjs';
import { fieldChange, pageChange, searchChange, remindChange } from './edit.mjs';
import { applyOps } from './ops.mjs';

const grams = (s) => { const t = foldText(s).replace(/[^\p{L}\p{N}]/gu, ''), o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
/** 每個骨架跟這句話有多像，由高到低 */
export function rankTemplates(said) {
  const q = foldText(said), head = q.split(/[，。；！？\n]/)[0], g = grams(said);     // 第一句講的是要做什麼，後面多半是欄位
  return TEMPLATES.map((t, i) => { let n = 0; if (q.includes(foldText(t.name))) n += 6; t.words.split(/\s+/).forEach((w, k) => { const x = foldText(w); if (x.length > 1 && (/^[a-z0-9]+$/.test(x) ? new RegExp(`(^|[^a-z0-9])${x}([^a-z0-9]|$)`).test(q) : q.includes(x))) n += GENERIC.has(w) ? 0.6 : (head.includes(x) ? 1 : 0.6) * ((x.length > 2 ? 3 : 2) + (k < 2 ? 1.5 : 0)); }); let m = 0; for (const x of grams(t.name + t.desc)) if (g.has(x)) m++; return { t, score: n + Math.min(1.5, m * 0.5) - i * 0.001 }; }).sort((a, b) => b.score - a.score);
}
const ENOUGH = 2, GENERIC = new Set(['收藏', '紀錄', '記錄', '管理', '清單', '筆記', '整理', '工具', '系統', '日記', '分享', '生活', '健康', '資料', '遊戲', '內容']);
/** 「蒐集咖啡豆」「登山紀錄」→ 記的是什麼 */
const thingIn = (said) => { const m = said.match(/(?:收藏|蒐集|收集|管理|整理|記錄|紀錄|追蹤|盤點)(?:我的|我家的?|家裡的?|自己的|所有的?|每一?[天次個])?([^，。、！\s的和]{2,7})/) || said.match(/([^，。、！\s的我]{2,6})(?:收藏|紀錄|記錄|管理|清單|筆記)/); return m && !/每天|東西|資料|作品/.test(m[1]) ? m[1] : ''; };
const thingOf = (name) => (/相簿|照片/.test(name) ? '照片' : String(name || '').replace(/^.*的(?=.{2,})/, '').replace(/^(?:我的|個人)/, '')).replace(/(?:管理器|管理|紀錄本|紀錄|記錄|清單|收藏館|收藏|筆記本?|手帳|本子|本|簿|系統|工具|App|圖鑑|資料庫)$/i, '').trim();
const sameField = (t, f) => t.fields.some((x) => same(x.name, f.name) || (x.id === f.id && (f.type !== 'date' || /^(?:日期|日子|紀錄日期)$/.test(f.name) || /^日期$/.test(x.name))) || (['rating', 'image', 'tags'].includes(f.type) && x.type === f.type) || (f.type === 'longtext' && x.type === 'longtext' && /心得|備註|筆記/.test(f.name + x.name)) || (/進度/.test(f.name) && /進度|第幾|讀到|看到/.test(x.name)) || (x.name.length > 1 && f.name.endsWith(x.name)));
/** 一句話 → 草稿：{ said, name, base, spec, changes, template, by:'template'|'scratch', alts, look }。changes 每一件都能取消 */
export function composeDraft(said, { pick, look } = {}) {
  const text = String(said || '').trim(), ranked = rankTemplates(text), fields = listed(text), found = mentioned(text), all = [...fields, ...found.filter((f) => !fields.some((x) => x.name === f.name || x.id === f.id))];
  const best = text && ranked[0].score >= ENOUGH ? ranked[0] : null, fits = (t) => { const have = ownTables(t.make()); return all.filter((f) => have.some((x) => sameField(x, f) || same(x.titleName || '', f.name) || same(x.name, f.name))).length / all.length; };
  // 說了一串欄位、骨架卻大多沒有：照說的做一個新的，比硬湊好
  const own = pick === 'scratch' ? null : pick ? templateOf(pick) : best && !(all.length > 2 && best.score < 6 && fits(best.t) < 0.5) ? best.t : null, name = /[\p{L}\p{N}]/u.test(text) ? nameIn(text) : '', thing = thingIn(text) || thingOf(name), raw = own ? own.make() : scratch({ name: name || (thing ? thing + '紀錄' : ''), fields: /相簿|照片/.test(text) && !all.some((f) => f.type === 'image') ? [...all, { id: 'photo', name: '照片', type: 'image' }] : all, thing });
  let spec = normalizeApp(raw).spec; const from = spec.name; if (name && name !== from) spec = applyOps(spec, [{ op: 'app', value: { name } }]).spec; const base = spec, changes = [], add = (c) => { if (!c) return; changes.push({ id: 'c' + (changes.length + 1), ...c }); spec = applyOps(spec, c.ops).spec; };
  if (own) { const t = mainTable(spec); if (t) for (const f of all) { const now = ownTables(spec).find((x) => x.id === t.id); if (!sameField(now, f) && !ownTables(spec).some((x) => same(x.name, f.name)) && now.titleName !== f.name) add(fieldChange(spec, now, f)); } }
  for (const kind of wantsPage(text)) if (!hasPage(spec, kind)) add(pageChange(spec, kind, { title: kind === 'year' ? text.match(/年度[^，。、！\s]{0,4}(?:報告|回顧|總結|統計)/)?.[0] : undefined }));
  if (/搜尋|找得到|查詢/.test(text) && !hasComp(spec, 'search') && mainTable(spec)) add(searchChange(spec, mainTable(spec)));
  if (/提醒|通知/.test(text)) add(remindChange(spec, text));
  return { said: text, name: spec.name, base, spec, changes, template: own?.id || null, by: own ? 'template' : 'scratch', look: look || lookIn(text) || null, alts: ranked.filter((x) => x.score > 0.9 && x.t.id !== own?.id).slice(0, 5).map((x) => x.t.id) };
}
/** 草稿照目前的勾選算出最後的規格。look：主題代號；samples：要不要放範例；cut：拿掉的頁與欄位 */
export function buildDraft({ base, changes = [], look, name, icon, color, samples = false, cut = {} }) {
  let { spec, skipped } = applyOps(base, changes.filter((c) => !c.off).flatMap((c) => c.ops)); const more = [];
  for (const id of cut.pages || []) more.push({ op: 'dropPage', id }); for (const [table, ids] of Object.entries(cut.fields || {})) for (const id of ids) more.push({ op: 'dropField', table, id });
  if (look) more.push({ op: 'theme', value: { id: look } }); if ((name && name !== spec.name) || icon || color) more.push({ op: 'app', value: { ...(name ? { name } : null), ...(icon ? { icon } : null), ...(color ? { color } : null) } });
  const r = applyOps(spec, more); spec = r.spec; return { spec: samples ? spec : withoutSamples(spec), skipped: [...skipped, ...r.skipped] };
}
