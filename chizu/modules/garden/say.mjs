// 花園聽得懂的話：澆水、今天要澆誰、施肥換盆、新來一盆。
import { onePlant, plants } from './data.mjs';
import { speciesOf } from './species.mjs';

const tidy = (s) => String(s || '').replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').replace(/^(?:我的|那盆|這盆|一?盆|新的?)/, '').trim();
export function water(t) {
  const s = t.trim(); if (/哪|誰|什麼|[嗎？?]/.test(s) || !/澆|喝水/.test(s)) return null;
  if (/(?:植物|花園|花|盆栽|都|全部).{0,4}澆(?:水|好|完|過)|^(?:幫)?(?:植物|花|盆栽)澆水/.test(s)) return plants.all().length ? { args: {}, score: 0.92 } : null;
  const m = /^(?:我)?(?:剛剛?|今天|昨天)?(?:幫|給|把)?(.{1,14}?)(?:已經)?(?:澆(?:了|過|好|完)?(?:了)?水?|澆水)(?:了)?$/.exec(s) || /^(?:我)?(?:剛剛?|今天|昨天)?(?:澆|幫)(?:了|過)?(.{1,14}?)(?:的水|澆水)?(?:了)?$/.exec(s), p = m && onePlant(tidy(m[1])); return p ? { args: { name: p.title }, score: 0.94 } : null;
}
export function todayPlants(t) { const s = t.trim(); if (/(?:哪些|什麼|誰|哪幾?盆|哪一?盆).{0,6}(?:要|該)?(?:澆|喝水)|(?:今天|現在).{0,4}(?:要|該|需要).{0,4}澆(?:水|花|誰|什麼)/.test(s)) return { args: {}, score: 0.93 }; const m = /^(.{1,12}?)(?:多久|幾天|什麼時候|要不要|該不該|需要).{0,4}澆/.exec(s), p = m && onePlant(tidy(m[1])); return p ? { args: { name: p.title }, score: 0.9 } : null; }
export function log(t) {
  const s = t.trim(), k = /施肥|上肥/.test(s) ? 'feed' : /換盆/.test(s) ? 'repot' : /修剪|剪枝/.test(s) ? 'prune' : /長蟲|有蟲|黃葉|葉子(?:變)?黃|爛根|生病/.test(s) ? 'sick' : null; if (!k || /[嗎？?]|怎麼|如何|什麼/.test(s)) return null;
  const p = plants.all().find((x) => s.includes(x.title)) || plants.all().find((x) => x.species && s.includes(x.species)); return p ? { args: { name: p.title, kind: k, ...(k === 'sick' && { note: s }) }, score: 0.9 } : null;
}
export function add(t) {
  const m = /^(?:我)?(?:剛剛?|今天)?(?:買了?|新增|加|種了?|帶回|收到|養了?)(?:了)?(?:一?[盆株棵個])(.{2,16}?)(?:[，,\s]*放(?:在|到)(.{2,10}))?$/.exec(t.trim().replace(/[。！!]$/, '')); if (!m) return null; const name = tidy(m[1]), known = speciesOf(name);
  return known || /植物|盆栽|樹|花|草|多肉/.test(name) ? { args: { name, ...(known && { species: known.name }), ...(m[2] && { place: m[2].replace(/(?:裡|上)$/, '') }) }, score: known ? 0.9 : 0.72 } : null;
}
