// 沒有模型時：用一句話挑一個現成的骨架，再照句子補欄位、頁面和長相。挑不到就照列出來的欄位做一個新的。
import { deviceIn, withoutDevice, forDevice } from './device.mjs';
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { templateOf, withoutSamples } from '../templates/index.mjs';
import { nameIn, listed, mentioned, wantsPage, lookIn } from './words.mjs';
import { rankTemplates, enough } from './rank.mjs';
import { coveredBy, unique } from './alike.mjs';
import { scratch, ownTables, mainTable, hasPage, hasComp } from './pages.mjs';
import { fieldChange, pageChange, searchChange, remindChange } from './edit.mjs';
import { applyOps } from './ops.mjs';

export { rankTemplates };

/** 「蒐集咖啡豆」「登山紀錄」→ 記的是什麼 */
const thingIn = (said) => { const m = said.match(/(?:收藏|蒐集|收集|管理|整理|記錄|紀錄|追蹤|盤點)(?:我的|我家的?|家裡的?|自己的|所有的?|每一?[天次個])?([^，。、！\s的和]{2,7})/) || said.match(/([^，。、！\s的我]{2,6})(?:收藏|紀錄|記錄|管理|清單|筆記)/); return m && !/每天|東西|資料|作品/.test(m[1]) ? m[1] : ''; };
const thingOf = (name) => (/相簿|照片/.test(name) ? '照片' : String(name || '').replace(/^.*的(?=.{2,})/, '').replace(/^(?:我的|個人)/, '')).replace(/(?:管理器|管理|紀錄本|紀錄|記錄|清單|收藏館|收藏|筆記本?|手帳|本子|本|簿|系統|工具|App|圖鑑|資料庫)$/i, '').trim();
/** 一句話 → 草稿：{ said, name, base, spec, changes, template, by:'template'|'scratch', alts, look }。changes 每一件都能取消 */
function draftFrom(said, { pick, look } = {}) {
  const text = String(said || '').trim(), ranked = rankTemplates(text), fields = listed(text), found = mentioned(text), all = unique([...fields, ...found.filter((f) => !fields.some((x) => x.id && x.id === f.id))]);
  const best = text && enough(ranked[0]) ? ranked[0] : null, extra = (spec, have) => { const t = mainTable(spec), taken = new Set(); return t ? all.filter((f) => !coveredBy(ownTables(spec), t, f, { have, taken })) : []; }, lacks = (t) => extra(normalizeApp(t.make()).spec, t.have).length / all.length;
  // 說了一串欄位、骨架卻大多沒有：照說的做一個新的，比硬湊好
  const thin = best && !best.named && best.hits < 3 && all.length > 2, own = pick === 'scratch' ? null : pick ? templateOf(pick) : best && !(thin && lacks(best.t) > 0.5) ? best.t : null, name = /[\p{L}\p{N}]/u.test(text) ? nameIn(text) : '', thing = thingIn(text) || thingOf(name), raw = own ? own.make() : scratch({ name: name || (thing ? thing + '紀錄' : ''), fields: /相簿|照片/.test(text) && !all.some((f) => f.type === 'image') ? [...all, { id: 'photo', name: '照片', type: 'image' }] : all, thing });
  let spec = normalizeApp(raw).spec; const from = spec.name; if (name && name !== from) spec = applyOps(spec, [{ op: 'app', value: { name } }]).spec; const base = spec, changes = [], add = (c) => { if (!c) return; changes.push({ id: 'c' + (changes.length + 1), ...c }); spec = applyOps(spec, c.ops).spec; };
  if (own) for (const f of extra(spec, own.have)) add(fieldChange(spec, mainTable(spec), f));
  for (const kind of wantsPage(text)) if (!hasPage(spec, kind)) add(pageChange(spec, kind, { title: kind === 'year' ? text.match(/年度[^，。、！\s]{0,4}(?:報告|回顧|總結|統計)/)?.[0] : undefined }));
  if (/搜尋|找得到|查詢/.test(text) && !hasComp(spec, 'search') && mainTable(spec)) add(searchChange(spec, mainTable(spec)));
  // 沒說什麼時候、骨架自己又會提醒的（生日前一天、到期前三天），不用再多一個每天提醒
  if (/提醒|通知/.test(text) && !(spec.automations.length && !/每[天日週周月個]|[點時]|早上|中午|下午|晚上|睡前/.test(text))) add(remindChange(spec, text));
  return { said: text, name: spec.name, base, spec, changes, template: own?.id || null, by: own ? 'template' : 'scratch', look: look || lookIn(text) || null, alts: ranked.filter((x) => x.score > 0.9 && x.t.id !== own?.id).slice(0, 5).map((x) => x.t.id) };
}
/** 草稿照目前的勾選算出最後的規格。look：主題代號；samples：要不要放範例；cut：拿掉的頁與欄位 */
function build({ base, changes = [], look, name, icon, color, samples = false, cut = {} }) {
  let { spec, skipped } = applyOps(base, changes.filter((c) => !c.off).flatMap((c) => c.ops)); const more = [];
  for (const id of cut.pages || []) more.push({ op: 'dropPage', id }); for (const [table, ids] of Object.entries(cut.fields || {})) for (const id of ids) more.push({ op: 'dropField', table, id });
  if (look) more.push({ op: 'theme', value: { id: look } }); if ((name && name !== spec.name) || icon || color) more.push({ op: 'app', value: { ...(name ? { name } : null), ...(icon ? { icon } : null), ...(color ? { color } : null) } });
  const r = applyOps(spec, more); spec = r.spec; return { spec: samples ? spec : withoutSamples(spec), skipped: [...skipped, ...r.skipped] };
}

/** 一句話 → 草稿。說了「電腦用的」就先照電腦排，那幾個字不算內容 */
export const composeDraft = (said, { device, ...how } = {}) => ({ ...draftFrom(withoutDevice(said), how), device: device && device !== 'all' ? device : deviceIn(said) });
/** 草稿 → 規格 */
export const buildDraft = (d) => { const r = build(d); return { ...r, spec: forDevice(r.spec, d.device) }; };
