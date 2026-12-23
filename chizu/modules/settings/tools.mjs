// 芝芝用的：打開某一節設定、改一項設定（只有白名單上的，改之前先給你看）
import { go } from '../../core/router.mjs';
import { sections, findSettings, hashOf, atOf } from './sections.mjs';
import { PREFS, prefOf, nowOf, writePref } from './prefs.mjs';

const find = ({ key, value }) => { const p = prefOf(key); if (!p) throw new Error(`「${key}」不能用說的改。可以改的有：${PREFS.map((x) => x.name).join('、')}`); return { p, old: nowOf(p), next: p.read(value, nowOf(p)) }; };
const T = '(\\d{1,2}[:：]\\d{2})', RULES = [
  [new RegExp(`(?:安靜時段|勿擾|免打擾).*?${T}\\s*(?:-|–|~|～|到|至)\\s*${T}`), (m) => ['remind.quiet', `${m[1]}-${m[2]}`]], [new RegExp(`(?:工作時間|上班時間|可以排事情的時間).*?${T}\\s*(?:-|–|~|～|到|至)\\s*${T}`), (m) => ['cal.hours', `${m[1]}-${m[2]}`]],
  [/一(?:週|周|個?星期|個?禮拜).{0,4}從(?:週|周|星期|禮拜)([一六日天])開始/, (m) => ['week.first', { 一: 1, 六: 6 }[m[1]] || 7]], [/(?:行程|會議|日程).{0,4}(?:之間|中間).{0,4}留(?:個)?\s*(\d{1,3})\s*分鐘/, (m) => ['cal.buffer', +m[1]]],
  [/垃圾桶.{0,6}(?:放|留|保留|改成)\s*(7|14|30|90)\s*天/, (m) => ['trash.days', +m[1]]], [/^(?:以後)?(?:請)?(?:你)?叫我(?!做|去|起)([^\s，。,.]{1,12})(?:吧|就好)?$/, (m) => ['me.name', m[1]]]
];
export const settingTools = [
  { name: 'open_settings', title: '打開設定', icon: 'settings', perm: 'read', keywords: '設定 偏好 選項 在哪裡改', desc: '打開設定頁的某一節或某一項。section 是節的 id，也可以用 query 說要找什麼',
    params: { type: 'object', properties: { section: { type: 'string', description: 'account、look、nav、keys、time、remind、voice、privacy、data、able、about，或其他功能自己的節' }, query: { type: 'string', description: '要找的設定，例如「安靜時段」' } } }, brief: (a) => `打開設定${a.query ? `：${a.query}` : ''}`,
    match: (t) => { const s = t.trim(); if (/^(?:打開|開啟|去|到)?設定(?:頁)?$/.test(s)) return { args: {}, score: 0.9 }; const m = /^(?:打開|開啟|去|到|帶我去|怎麼(?:改|設定?|調))(.{1,16}?)(?:的?設定)?$/.exec(s) || /^(.{1,16}?)(?:在哪(?:裡|兒)?(?:改|設定?|調)|的?設定在哪)/.exec(s), hit = m && findSettings(m[1], 1)[0]; return hit && (/設定|怎麼|在哪/.test(s) || hit.score > 2) ? { args: { query: m[1] }, score: /設定|怎麼|在哪/.test(s) ? 0.88 : 0.6 } : null; },
    run({ section, query }) { const s = section && sections().find((x) => x.id === section || x.title === section), hit = !s && findSettings(query || section || '', 1)[0]; if (!s && !hit && (section || query)) throw new Error(`設定裡找不到「${query || section}」`); const hash = s ? hashOf(s.id) : hit ? hashOf(hit.s.id, atOf(hit.item)) : '#/settings'; go(hash); return { message: s || hit ? `打開「${(s || hit.s).title}」了${hit?.item ? `，在找的是「${hit.item.title}」` : ''}。` : '打開設定了。', open: hash }; } },
  { name: 'set_setting', title: '改一項設定', icon: 'sliders-horizontal', perm: 'update', keywords: '設定 改 開關 調整 偏好', desc: `改一項設定。能改的：\n${PREFS.map((p) => `${p.key}：${p.name}，${p.hint}`).join('\n')}`,
    params: { type: 'object', properties: { key: { type: 'string', enum: PREFS.map((p) => p.key) }, value: { description: '新的值，格式見說明' } }, required: ['key', 'value'] }, brief: ({ key, value }) => { const p = prefOf(key); try { return `${p.name}改成${p.say(p.read(value, nowOf(p)))}`; } catch { return `改「${p?.name || key}」`; } },
    preview: (a) => { const { p, old, next } = find(a); return [{ title: p.name, before: p.say(old), after: p.say(next === undefined ? p.def : next) }]; },
    match: (t) => { const s = t.trim(); for (const [re, make] of RULES) { const m = re.exec(s); if (m) { const [key, value] = make(m); return { args: { key, value }, score: 0.92 }; } } const m = /^(?:請|幫我)?(?:把)?(打開|開啟|關掉|關閉|不要)?(.{2,10}?)(打開|開啟|關掉|關閉)?$/.exec(s), way = m && (m[1] || m[3]), p = way && PREFS.find((x) => x.words && new RegExp(`^(?:${x.words})$`).test(m[2])); return p ? { args: { key: p.key, value: !/關|不要/.test(way) }, score: 0.9 } : null; },
    run(a) { const { p, old, next } = find(a); writePref(p, next); const say = p.say(next === undefined ? p.def : next); return { message: `「${p.name}」改成${say}了。`, open: hashOf(p.at, p.item || undefined), data: { key: p.key, value: next ?? null }, undo: () => writePref(p, old === p.def ? undefined : old) }; } }
];
