// 授權（純函式）：每一種可不可以商用、要不要標示作者、能不能改。寫的是一般情況，真正的條件以作者寫的為準。
// commercial：true 可以、false 不行、null 要看原文
export const LICENSES = [
  { id: 'own', name: '自己做的', commercial: true, credit: false, edit: true, say: '你就是作者，想怎麼用都可以。' }, { id: 'cc0', name: 'CC0', commercial: true, credit: false, edit: true, say: '作者放棄權利，可以商用、修改，不用標示。', url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.zh-hant' },
  { id: 'by', name: 'CC BY', commercial: true, credit: true, edit: true, say: '可以商用和修改，一定要標示作者。', url: 'https://creativecommons.org/licenses/by/4.0/deed.zh-hant' }, { id: 'by-sa', name: 'CC BY-SA', commercial: true, credit: true, edit: true, share: true, say: '可以商用，要標示作者；改過的東西也要用同樣的授權公開。', url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant' },
  { id: 'by-nd', name: 'CC BY-ND', commercial: true, credit: true, edit: false, say: '可以商用，要標示作者，但不能修改。', url: 'https://creativecommons.org/licenses/by-nd/4.0/deed.zh-hant' }, { id: 'by-nc', name: 'CC BY-NC', commercial: false, credit: true, edit: true, say: '不能商用，要標示作者。', url: 'https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hant' },
  { id: 'by-nc-sa', name: 'CC BY-NC-SA', commercial: false, credit: true, edit: true, share: true, say: '不能商用，要標示作者；改過的也要用同樣的授權。', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hant' }, { id: 'by-nc-nd', name: 'CC BY-NC-ND', commercial: false, credit: true, edit: false, say: '不能商用、不能修改，要標示作者。', url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/deed.zh-hant' },
  { id: 'ofl', name: 'OFL 字體', commercial: true, credit: false, edit: true, say: '可以商用、放進作品裡；字體檔案本身不能單獨拿去賣。', url: 'https://openfontlicense.org/' }, { id: 'mit', name: 'MIT／Apache', commercial: true, credit: true, edit: true, say: '可以商用，作品裡要附上授權文字。' },
  { id: 'paid', name: '買的', commercial: null, credit: false, edit: true, say: '照購買時的條款。把訂單或條款存進筆記，之後才找得到。' }, { id: 'hire', name: '委託繪製', commercial: null, credit: true, edit: null, say: '照當初談好的範圍。能不能印、能不能改，看委託紀錄。' }, { id: 'personal', name: '只限個人用', commercial: false, credit: null, edit: null, say: '自己練習、當桌布可以，不能放進要公開或賣的作品。' },
  { id: 'unknown', name: '不確定', commercial: null, credit: null, edit: null, say: '還不知道。用之前先找到作者寫的條件。' }
];
export const licenseOf = (id) => LICENSES.find((l) => l.id === id) || null;
/** 這個素材現在的狀況：自己寫的優先，沒寫就照授權 */
export function rightsOf(a) { const l = licenseOf(a.license); return { license: l, commercial: a.commercial === 'yes' ? true : a.commercial === 'no' ? false : l?.commercial ?? null, credit: a.needCredit ?? l?.credit ?? null }; }
/** 缺什麼：空陣列代表齊了 */
export function lacking(a) {
  const r = rightsOf(a), out = []; if (!r.license) out.push('沒寫授權'); else if (r.license.id === 'unknown') out.push('授權不確定'); if (r.license && !['own', 'unknown'].includes(r.license.id)) { if (!a.author) out.push('沒寫作者'); if (!a.source && r.license.id !== 'hire') out.push('沒寫來源'); } if (['paid', 'hire'].includes(r.license?.id) && r.commercial === null) out.push('沒寫能不能商用'); return out;
}
/** 用在要賣的作品裡會不會有問題 */
export const riskOf = (a) => { const r = rightsOf(a); return r.commercial === false ? '不能商用' : lacking(a)[0] || ''; };
export function creditLine(a) { if (a.creditText) return a.creditText; const r = rightsOf(a), l = r.license; return `「${a.title}」${a.author ? `　${a.author}` : ''}${l && l.id !== 'own' ? `，${l.name}` : ''}${a.source && /^https?:/.test(a.source) ? `，${a.source}` : ''}`; }
/** 作品最後那一頁的標示名單：照種類分組 */
export function credits(list, kinds, { all = false } = {}) { const need = list.filter((a) => all || rightsOf(a).credit), groups = kinds.map((k) => [k.name, need.filter((a) => (a.kind || 'other') === k.id)]).filter(([, l]) => l.length); return groups.map(([name, l]) => `${name}\n${l.map((a) => '　' + creditLine(a)).join('\n')}`).join('\n\n'); }
