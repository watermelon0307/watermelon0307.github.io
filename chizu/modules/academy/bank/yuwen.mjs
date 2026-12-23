// 《餘溫》語伴學院（/os/academy/*.json）的題庫與單字：兩邊共用同一份檔案，不複製一份進來。
// 那邊的作答紀錄存在它自己的資料庫，這裡不讀也不寫；只借題目、單字與文法說明。
const cache = new Map();
const LV = { ja: (lv) => lv, ko: (lv) => String(lv), en: (lv) => ({ A2: 'A2', B1: null, B2: null, C1: null })[lv] ?? lv };
export async function pack(lang) {
  if (!cache.has(lang)) cache.set(lang, fetch(new URL(`../../../../os/academy/${lang}.json`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('讀不到餘溫的題庫'); return r.json(); }).catch((e) => { cache.delete(lang); throw e; }));
  return cache.get(lang);
}
const SKILL = { vocab: 'vocab', vocab2: 'vocab', grammar: 'grammar', reading: 'reading' };

/** 換成這裡的題目格式。餘溫的題目 a 是正確選項的位置，選項已經打散過 */
export function convert(data, lang) {
  const reads = new Map((data.extra?.reading || []).map((r) => [r.id, r]));
  return (data.q || []).flatMap((q) => {
    const skill = SKILL[q.c]; if (!skill || !Array.isArray(q.o) || q.o.length < 3 || !(q.a in q.o)) return [];
    const r = q.rd ? reads.get(q.rd) : null, text = q.ps || r?.ps, zh = q.tr || (skill === 'grammar' ? '' : '');
    return [{ id: 'yw.' + q.id, lang, level: String(q.lv), skill, type: 'choice', q: q.q.replaceAll('___', '( )'), options: q.o, answer: q.a, explain: q.e || '', ...(zh ? { zh } : {}), ...(text ? { group: 'yw.' + (q.rd || q.id), passage: { title: r?.t || q.t || '', text, zh: q.pz || r?.pz || '' } } : {}), from: 'yuwen' }];
  });
}
export async function extra({ lang, level, skills }) {
  const lv = LV[lang]?.(level); if (!lv) return [];
  return convert(await pack(lang), lang).filter((q) => q.level === lv && skills.includes(q.skill));
}

const dicts = new Map();
/** 單字表：[{ w 寫法, r 讀音, p 詞性, m 意思, lv 級數, ex 例句, exz 例句中譯 }]，離線斷詞與生字表都查這裡 */
export async function words(lang) {
  if (!dicts.has(lang)) { const d = await pack(lang); dicts.set(lang, (d.vocab || []).map((v) => ({ w: v.w, r: v.r || '', p: v.p || '', m: v.m || '', lv: String(v.lv), ex: (v.ex || '').replace(/[[\]]/g, ''), exz: v.exz || '' }))); }
  return dicts.get(lang);
}
