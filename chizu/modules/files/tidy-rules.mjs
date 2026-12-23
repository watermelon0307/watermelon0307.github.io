// 整理的建議：照檔名、內容、在哪裡用、拍攝日期，猜每個檔案該放哪個資料夾，並說得出為什麼。純函式，猜不到就不猜。
import { splitName } from './types.mjs';

// 詞要夠明確才算數；內容（text）只看前面一段，免得長文件裡剛好出現一次就被歸錯
const TOPIC = [
  ['發票與收據', /發票|收據|收執聯|統一編號|\breceipt\b|\binvoice\b/i, /統一編號[\s\S]{0,300}(總計|合計|金額)|電子發票|收執聯/], ['合約與報價', /合約|契約|報價|委託書|授權書|\bcontract\b|\bquotation\b/i, /立(?:合約|契約)書人|甲方[\s\S]{0,400}乙方|報價單/], ['帳單與稅務', /帳單|對帳單|繳費|扣繳|報稅|綜所稅|\bstatement\b/i, /繳款期限|應繳(?:金額|總額)|扣繳憑單/],
  ['證件', /身分證|身份證|健保卡|護照|駕照|戶口|戶籍|簽證|\bpassport\b/i, null], ['履歷', /履歷|自傳|作品集|\bresume\b|\bcv\b|portfolio/i, /(?:工作經歷|學歷)[\s\S]{0,400}(?:專長|技能|自傳)/], ['會議', /會議(?:紀錄|記錄)?|議程|\bminutes\b|\bagenda\b/i, /會議紀錄|與會(?:者|人員)|決議事項/],
  ['課業', /作業|講義|課本|考古題|筆記本|期中|期末|報告|\bhomework\b|\blecture\b|\bsyllabus\b/i, /課程大綱|參考文獻|指導教授/], ['旅行', /機票|訂房|訂票|行程表|登機證|車票|\bboarding\b|\bitinerary\b/i, /登機證|訂房(?:確認|編號)|航班/], ['字幕', /\.(srt|vtt|ass|ssa|lrc)$/i, null], ['設定稿', /設定稿|設定集|角色設定|立繪|三視圖|表情差分|\bcharacter sheet\b/i, null], ['備份', /備份|\bbackup\b|還原點/i, null], ['安裝檔', /\.(dmg|exe|pkg|msi|deb|apk)$/i, null], ['截圖', /螢幕擷取|螢幕快照|螢幕截圖|截圖|截屏|\bscreen ?shot\b/i, null]
];
const BY_TYPE = { video: '影片', audio: '聲音', design: '設計檔', book: '電子書', model: '3D 模型', font: '字型', archive: '壓縮檔' };
const plain = (s) => s.toLowerCase().normalize('NFKC');
/** 檔名去掉日期、編號、「複製」之後剩下的字，用來看是不是同一批 */
export const stem = (name) => plain(splitName(name)[0]).replace(/(?:複製|副本|copy|final|完成|定稿|修改?版?|第?\d+版?|v\d+|[ivx]+$)/g, ' ').replace(/[\d_\-–—.,()（）[\]【】「」~]+/g, ' ').replace(/\s+/g, ' ').trim();
const CAMERA = /^(img|dsc|dscf|dscn|pxl|vid|mov|image|photo|未命名|貼上的圖片|貼上的檔案|untitled|截圖|scan|掃描|下載|download|file|檔案|文件|doc)$/;
const useful = (s) => s.length >= 2 && !CAMERA.test(s) && !/^[a-f\s]{0,12}$/.test(s);
// 兩個檔名有多像：中文看連續兩個字，英文看單字
const bits = (s) => new Set([...(s.match(/[a-z]{3,}/g) || []), ...(s.match(/[\u3400-\u9fff]+/g) || []).flatMap((w) => Array.from({ length: Math.max(0, w.length - 1) }, (_, i) => w.slice(i, i + 2)))]);
const alike = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.min(a.size, b.size) * (n >= 2 || Math.min(a.size, b.size) === 1 ? 1 : 0.5); };
const month = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? null : `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`; };

/**
 * files：要整理的 [{ id, name, type, taken, text, projects:[專案名稱] }]；rows：全部檔案（含 boxes）；boxes：現有資料夾 [{ id, title, rule }]
 * → [{ id, folder（資料夾名稱）, why }]，看不出來的不列
 */
export function suggest(files, { rows = [], boxes = [] } = {}) {
  const real = boxes.filter((b) => !b.rule), inside = real.map((b) => ({ b, names: rows.filter((r) => r.boxes?.includes(b.id)).map((r) => ({ name: r.name, bits: bits(stem(r.name)) })) }));
  const groups = new Map(); for (const f of files) { const s = stem(f.name); if (useful(s)) groups.set(s, (groups.get(s) || 0) + 1); }
  const out = []; for (const f of files) {
    const s = stem(f.name), mine = bits(s); let best = null; if (useful(s)) for (const { b, names } of inside) for (const n of names) { const k = alike(mine, n.bits); if (k >= 0.7 && (!best || k > best.k)) best = { k, b, n }; }
    if (best) { out.push({ id: f.id, folder: best.b.title, why: `名字和裡面的「${best.n.name}」很像` }); continue; }
    const titled = real.find((b) => b.title.length >= 2 && plain(f.name).includes(plain(b.title))); if (titled) { out.push({ id: f.id, folder: titled.title, why: `檔名裡有「${titled.title}」` }); continue; }
    if (f.projects?.length) { out.push({ id: f.id, folder: f.projects[0], why: `專案「${f.projects[0]}」在用` }); continue; }
    const byName = TOPIC.find(([, re]) => re.test(f.name)); if (byName) { const hit = byName[1].exec(f.name)[0]; out.push({ id: f.id, folder: byName[0], why: hit[0] === '.' ? `是 ${hit.slice(1).toUpperCase()} 檔` : `檔名裡有「${hit}」` }); continue; }
    const head = (f.text || '').slice(0, 4000), byText = head && TOPIC.find(([, , re]) => re?.test(head)); if (byText) { out.push({ id: f.id, folder: byText[0], why: `內容看起來是${byText[0].split('與')[0]}` }); continue; }
    if (useful(s) && groups.get(s) >= 3) { const title = splitName(f.name)[0].replace(/[\s_\-(（]*(?:第?\d+版?|v\d+)?[)）]?\s*$/i, '').trim() || s; out.push({ id: f.id, folder: titleOfGroup(files, s, title), why: `有 ${groups.get(s)} 個名字是同一批` }); continue; }
    if (f.type === 'image' && f.taken && month(f.taken)) { out.push({ id: f.id, folder: `照片 ${month(f.taken)}`, why: `${month(f.taken)}拍的` }); continue; }
    if (BY_TYPE[f.type]) out.push({ id: f.id, folder: BY_TYPE[f.type], why: `是${/^\w/.test(BY_TYPE[f.type]) ? ' ' : ''}${BY_TYPE[f.type]}` });
  }
  return out;
}
// 同一批要用同一個資料夾名稱：拿第一個檔案的寫法當代表
function titleOfGroup(files, s, title) { const first = files.find((f) => stem(f.name) === s); return first ? splitName(first.name)[0].replace(/[\s_\-(（]*(?:第?\d+版?|v\d+)?[)）]?\s*$/i, '').trim() || title : title; }
/** 芝芝回的分法 → 只留看得懂、真的有這個檔案的 */
export const readPlan = (raw, files) => (Array.isArray(raw) ? raw : raw?.files || raw?.items || []).map((x) => ({ f: files[Number(x?.i ?? x?.id) - 1], folder: String(x?.folder || '').trim().slice(0, 40), why: String(x?.why || '').trim().slice(0, 80) })).filter((x) => x.f && x.folder).map((x) => ({ id: x.f.id, folder: x.folder, why: x.why || '看檔名和內容判斷' }));
