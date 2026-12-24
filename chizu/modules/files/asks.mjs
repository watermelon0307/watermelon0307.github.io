// 聽懂一句話：在說哪些檔案、要加標籤還是改名、要不要看圖。只管認字，真的做事在 tool-run.mjs。
import { store } from '../../core/store.mjs';
import { blobIdsIn } from '../../core/blobs.mjs';
import { foldText } from '../../core/find.mjs';
import { addDays, addMonths, dateOf, startOfWeek, today } from '../../core/time.mjs';
import { route } from '../../core/router.mjs';
import { place } from '../../ai/context.mjs';
import { typeOf } from './types.mjs';
import { labelNamed } from './labels.mjs';

// 「找上個月的照片」這種話裡，最後那個詞說的是哪一種檔案
const WORD = [[/照片|圖片|相片|截圖|快照|圖檔|插圖|圖$/, 'image'], [/影片|錄影/, 'video'], [/錄音檔?|音檔|音樂檔?/, 'audio'], [/pdf/i, 'pdf'], [/word 檔?|文件檔/i, 'doc'], [/excel 檔?|試算表檔?|csv/i, 'sheet'], [/簡報檔?|ppt/i, 'slide'], [/壓縮檔|zip/i, 'archive'], [/設計檔|psd/i, 'design'], [/3d 模型檔?|模型檔/i, 'model'], [/字型檔/, 'font'], [/檔案|附件/, '']];
const SOME = '照片|圖片|相片|圖檔|影片檔?|錄音檔|音檔|pdf|word ?檔|excel ?檔|試算表檔|簡報檔|壓縮檔|zip ?檔?|設計檔|psd|模型檔|字型檔|檔案|附件', NOUN = `(${SOME})`, WIDE = `(螢幕截圖|截圖|螢幕快照|插圖|${SOME}|圖)`;
const typeIn = (w) => WORD.find(([re]) => re.test(w))?.[1] || '';
const LEAD = /^(?:請|麻煩|可以|能不能|能|你|芝芝|幫我|幫忙|再|順便)+/, TAIL = /(?:好嗎|好不好|可以嗎|嗎|一下|吧|喔|啦|謝謝)$/;
const clean = (t) => t.trim().replace(/[。．.！!？?～~\s]+$/, '').replace(LEAD, '').replace(TAIL, '').trim(), bare = (s) => s.trim().replace(/^[「『"“'\s]+|[」』"”'\s]+$/g, '');
const several = (s) => s.split(/[、,，]|\s*(?:和|跟|還有)\s*(?=[「『"“])/).map(bare).filter(Boolean);

// 說得出整個檔名：「打開 report.pdf」「合約.docx 在哪」。副檔名是名字的一部分，不能拆成「report.」和 pdf。網址不算
const FILE_NAME = /^(打開|開啟|找出|找一下|找|搜尋|查|看看|看一下|看|列出)?\s*[「『"“]?([^「『"“”」』，。;；:：/]{1,80}?\.(?:pdf|docx?|xlsx?|pptx?|csv|tsv|txt|rtf|md|epub|jpe?g|png|gif|webp|avif|hei[cf]|bmp|svg|psd|mp3|m4a|wav|ogg|flac|mp4|mov|mkv|webm|zip|rar|7z|srt|vtt|ass|ttf|otf|woff2?|glb|stl))[」』"”]?\s*(?:這個檔案?|這份文件|這張照片)?\s*(在哪裡?|放在?哪裡?|在哪兒)?$/i;
const named = (t) => { const m = FILE_NAME.exec(t); return m && (m[1] || m[3]) && !/^www\./i.test(m[2].trim()) ? { args: { query: bare(m[2]), ...(/^(?:打開|開啟|看)/.test(m[1] || '') && { show: true }) }, score: 0.96 } : null; };
const CAME = '(?:下載|存|加入?|放|拍|錄|上傳|匯入|收到|傳來)(?:進來|下來|到)?';

export function findAsk(text, ctx) {
  const t = clean(text), name = named(t); if (name) return name; const now = ctx?.now ? dateOf(ctx.now) : today(), had = new RegExp(`^(?:找出|找|列出|看|有)?(?:哪些)?(.{2,6}?)的\\s*${NOUN}(?:有哪些|有什麼|在哪(?:裡|兒)?)?$`, 'i').exec(t) || new RegExp(`^(?:哪些|有哪些)${NOUN}(?:是|還)?(.{2,6}?)的?$`, 'i').exec(t), l = had && [had[1], had[2]].map((x) => labelNamed(x)).find(Boolean);
  if (l) { const kind = typeIn([had[1], had[2]].find((x) => typeIn(x) || /檔案|附件/.test(x)) || ''); return { args: { [l.f]: l.v, ...(kind && { type: kind }) }, score: 0.9 }; }
  const said = text.trim().replace(/[。？?！!]+$/, ''), m = new RegExp(`^(?:請|幫我|芝芝)*(?:找|搜尋|查|列出|打開)(?:一下|出)?(?:我的|所有的?|全部的?)?(.{0,24}?)(?:的)?\\s*${NOUN}(?:在哪(?:裡|兒)?)?$`, 'i').exec(said)
    || new RegExp(`^(?:我)?((?:今天|昨天|這兩天|最近|這個月|本月|上個月|今年|[這上]一?(?:週|周|星期|禮拜))(?:我)?${CAME})的\\s*${NOUN}(?:有哪些|在哪裡?)?$`, 'i').exec(said); if (!m) return null;   // 「上個月下載的 pdf」沒說找，也是在找
  let q = m[1].trim(); const day = during(q, now); if (day) q = day.rest.replace(new RegExp(`^(?:我)?(?:${CAME})?的?|的$`, 'g'), '').trim(); q = q.replace(/^(?:有|叫|名字有|關於|跟|和)/, '').replace(/(?:有關|相關)$/, '').trim(); return { args: { ...(q && { query: q }), ...(typeIn(m[2]) && { type: typeIn(m[2]) }), ...(day && { from: day.from, ...(day.to !== now && { to: day.to }) }) }, score: q || day || typeIn(m[2]) ? 0.8 : 0.5 };
}

// ── 哪些檔案 ──
const HERE = /^(?:我)?(?:正在看的?|打開的?|現在)?(?:這|那)(?:一)?(個|張|份|支|段|些|幾個|幾張|幾份|兩張|兩個|三張)?$/, EVERY = /所有的?|全部的?|每一?(?:個|張|份|支)|整個檔案櫃的?/, NEW = /(?:剛剛|剛才|剛)(?:匯入|放進來|放進|加進來|加入|加|上傳|存|下載|拍|丟進來)的?|最近一次(?:匯入|放進來|加入)的?/;
const OTHER = /[，,。；]|要買|買|洗|寄|傳給|印|待辦|任務|筆記|行程|日記/, MAP = /(?:地|心智|流程|架構|甘特|關係|設計|藍|製|意|試|企|版|截)圖$/, ASK = (type) => ({ field: 'files', text: type === 'image' ? '哪一張？寫檔名就可以，或先打開那張圖再說一次。' : '哪幾個檔案？寫檔名就可以，或先打開那個檔案再說一次。', apply: (a, v) => ({ ...a, files: several(String(v)) }) });
// 改東西要改對範圍，日期算到剛剛好那幾天
function during(q, now) {
  const w = startOfWeek(now), m = now.slice(0, 8) + '01', l = [[/今天/, now, now], [/昨天/, addDays(now, -1), addDays(now, -1)], [/這兩天/, addDays(now, -1), now], [/這(?:一)?(?:週|周|星期|禮拜)/, w, now], [/上(?:一)?(?:週|周|星期|禮拜)/, addDays(w, -7), addDays(w, -1)], [/這個月|本月/, m, now], [/上個月/, addMonths(m, -1), addDays(m, -1)], [/今年/, now.slice(0, 4) + '-01-01', now], [/最近/, addDays(now, -7), now]].find(([re]) => re.test(q));
  return l && { from: l[1], to: l[2], rest: q.replace(l[0], '') };
}
/** 畫面上正打開的那一個，再來是上一句話做出來的 */
function onScreen(type, ctx, many) {
  const out = []; for (const id of [...(place.peek()?.ids || []), ...(ctx?.last || [])]) { const o = store.peek(id); if (!o || o.deletedAt) continue; if (o.kind === 'media' && o.blobId && (!type || typeOf(o.fileName || o.title || '', o.mime) === type)) out.push(id); else if (o.kind === 'record' && type === 'image') out.push(...[...blobIdsIn([o.more?.files, o.props])].slice(0, 1)); }
  return [...new Set(out)].slice(0, many ? 50 : 1);
}
/** 一段話說的是哪些檔案 → { args, ask? }；不是在說檔案就回 null */
export function whichFiles(text, ctx, every = false) {
  let s = text.trim(); const name = /^[「『"“]?([^「『"“”」』]+\.[a-z0-9]{2,5})[」』"”]?(?:這個檔案|這張照片)?$/i.exec(s) || /^[「『"“]([^」』"”]+)[」』"”]的?(?:這|那)?(?:個|張|份|支)?(?:檔案|照片|圖片|圖檔|檔|圖)$/i.exec(s); if (name) return { args: { files: [bare(name[1])] } };
  const tail = /(?:都|全部|全都|通通|統統)$/.exec(s); if (tail) { every = true; s = s.slice(0, tail.index); } const m = new RegExp(`^(.*?)(?:的)?\\s*${WIDE}$`, 'i').exec(s); if (!m || (m[2] === '圖' && MAP.test(s))) return null;
  const type = typeIn(m[2]), args = type ? { type } : {}, here = HERE.exec(m[1].trim()); let q = m[1].trim(); if (/截圖|快照/.test(m[2])) args.shots = true;
  if (here) { const ids = onScreen(type, ctx, /些|幾|兩|三/.test(here[1] || '')); return ids.length ? { args: { files: ids } } : { args, ask: [ASK(type)] }; }
  if (EVERY.test(q)) { every = true; q = q.replace(EVERY, ''); } if (NEW.test(q)) { args.newest = true; q = q.replace(NEW, ''); } const day = during(q, ctx?.now ? dateOf(ctx.now) : today()); if (day) { args.from = day.from; if (day.to !== day.from || day.to < today()) args.to = day.to; q = day.rest; }
  q = q.trim(); const box = /^(.{1,20}?)(?:這個)?資料夾(?:裡面?|內|中)?的?$/.exec(q); if (box) { args.folder = bare(box[1]); q = ''; } q = q.replace(/^(?:我的|我|放|加|拍|存)?的?|(?:加|拍|存)?的$/g, '').trim();
  if (q) { if (q.length > 14 || OTHER.test(q)) return null; args.query = labelNamed(q)?.v || bare(q); }
  if (Object.keys(args).some((k) => k !== 'type')) return { args }; if (every) return { args: { ...args, every: true } };
  const ids = onScreen(type, ctx); return ids.length ? { args: { files: ids } } : type ? { args } : { args, ask: [ASK(type)] };
}
const give = (w, more, score = 0.9) => w && { args: { ...w.args, ...more }, score, ...(w.ask && { ask: w.ask }) };

/** 「把合約標成已完成」：沒說是檔案，但檔案櫃裡有叫這個名字的。名字一模一樣才直接用，只是像就問 */
function calledSo(name, more) {
  const n = foldText(bare(name)), base = (o) => foldText(String(o.fileName || o.title || '').replace(/\.[a-z0-9]{2,5}$/i, '')); if (n.length < 2 || n.length > 40) return null; const l = store.all('media').filter((o) => o.blobId && (base(o).includes(n) || foldText(o.title || '').includes(n))), own = l.filter((o) => base(o) === n);
  if (own.length === 1) return { args: { files: [own[0].id], ...more }, score: 0.9 }; return l.length ? { args: more, score: 0.85, ask: [{ field: 'files', text: '說的是哪一個檔案？', options: l.slice(0, 5).map((o) => ({ label: o.fileName || o.title, value: o.id })), apply: (a, v) => ({ ...a, files: [].concat(v) }) }] } : null;
}

// ── 標籤、用途、狀態 ──
const ALL = '(都|全部|全都|通通|統統)?';
export function tagAsk(text, ctx) {
  const t = clean(text), at = (m) => whichFiles(m[1], ctx, !!m[2]); let m;
  if ((m = new RegExp(`^(?:把|將|幫|替|給)(.+?)${ALL}(?:加上?|貼上?|打上?|標上?|補上?)(?:一些|一個|幾個|個)?標籤$`).exec(t))) { const w = at(m); return w && { args: w.args, score: 0.9, ask: [...(w.ask || []), { field: 'add', text: '要加什麼標籤？', apply: (a, v) => ({ ...a, add: several(String(v)) }) }] }; }
  if ((m = new RegExp(`^(?:把|將|幫|替|給)(.+?)${ALL}(?:加上?|貼上?|打上?|標上?|補上?)(?:一個|個)?標籤[：:\\s]*(.+)$`).exec(t)) || (m = new RegExp(`^(?:把|將|幫|替|給)(.+?)${ALL}(?:加上?|貼上?|打上?|標上?|補上?)(?:一個|個)?(.+?)的?標籤$`).exec(t))) return give(at(m), { add: several(m[3]) });
  if ((m = new RegExp(`^(?:把|將)(.+?)的?(用途|狀態)${ALL}(?:改成|改為|設成|設為|標成|標為|換成)(.+)$`).exec(t))) { const f = m[2] === '用途' ? 'use' : 'state', v = bare(m[4]); return give(whichFiles(m[1], ctx, !!m[3]), { [f]: labelNamed(v, f)?.v || v }); }
  if ((m = new RegExp(`^(?:把|將)(.+?)的(.+?)標籤${ALL}(?:拿掉|刪掉|移除|去掉|刪除)$`).exec(t))) return give(whichFiles(m[1], ctx, !!m[3]), { remove: several(m[2]) });
  if (!(m = new RegExp(`^(?:把|將)(.+?)${ALL}(標|設|歸|列|改|當)(?:記|註)?(?:成|為)(.+)$`).exec(t))) return null;
  const v = bare(m[4].replace(/的?(?:標籤|狀態|用途)$/, '')), l = labelNamed(v); if (l) return give(at(m), { [l.f]: l.v }) || calledSo(m[1], { [l.f]: l.v }); if (m[3] !== '標' || /色$|最愛|星號|星標|重要/.test(v)) return null; return give(at(m), { add: several(v) }, 0.8);
}

// ── 開資料夾 ──
const OPEN = '(?:新增|建立|新建|創建|建|開|加|做|弄)(?:一個|個)?(?:新的?)?', SIDE = '(筆記本?|檔案櫃|檔案|照片|圖片|文件)', CALLED = '(?:叫做?|名叫|名字(?:叫|是)|名稱(?:叫|是)|取名叫?|[：:，,\\s])';
/** 「新增一個資料夾叫合約」「建立筆記資料夾：旅行」：說了筆記或檔案就建在那裡，沒說就問 */
export function folderAsk(text) {
  const t = clean(text), m = new RegExp(`^(?:在${SIDE}(?:裡面?|那邊|上)?)?${OPEN}${SIDE}?(?:用)?的?資料夾${CALLED}*(.{1,30})?$`).exec(t) || new RegExp(`^(?:在${SIDE}(?:裡面?|那邊|上)?)?${OPEN}${SIDE}?(?:叫做?|名叫)?\\s*[「『]?([^「」『』]{1,30}?)[」』]?\\s*的?資料夾$`).exec(t); if (!m) return null;
  const side = m[1] || m[2] || '', where = /筆記/.test(side) ? 'notes' : side ? 'files' : '', name = bare(m[3] || '').replace(/^(?:叫做?|名叫)/, '').trim();
  return { args: { ...(name && { name }), ...(where && { where }) }, score: 0.94, ask: [!name && { field: 'name', text: '資料夾要叫什麼？' }, !where && { field: 'where', text: '放在哪一邊？', options: [{ label: '筆記', value: 'notes' }, { label: '檔案櫃', value: 'files' }] }].filter(Boolean) };
}

// ── 改名 ──
/** 「海邊 1、2、3」「旅行 01」「海邊加編號」→ { pattern, digits?, start? } */
function patternOf(raw, one) {
  const s = bare(raw.replace(/(?:這樣|的樣子|以此類推|依此類推|依序(?:往下|排下去)?|往下排|等等|…+|\.{2,})+$/, '').replace(/[、,，\s]+$/, '')), num = (base, n) => ({ pattern: `${base}{編號}`, digits: n.length, ...(+n !== 1 && { start: +n }) });
  let m = /^(.*?)(\d+)(?:\s*[、,，]\s*\D{0,20}\d+)+$/.exec(s); if (m) return num(m[1], m[2]); if (one || /\{.+?\}/.test(s)) return { pattern: s };
  const base = (b) => (/^(?:拍攝|拍照)(?:日期|時間)$/.test(b) ? '{拍攝日期}' : /^日期$/.test(b) ? '{日期}' : b.trim());
  if ((m = /^(.*?)(?:\s*(?:加上?|\+|和|跟|、)\s*)?(?:編號|序號|流水號|數字)$/.exec(s))) return { pattern: `${base(m[1])} {編號}`.trim() };
  if ((m = /^(.*?)(\d{1,4})\s*(?:開始|起|(?:到|至|[-~～])\s*\d+)?$/.exec(s)) && (!/^(?:19|20)\d\d$/.test(m[2]) || /(?:開始|起)$/.test(s))) return num(m[1], m[2]);
  return { pattern: `${base(s)} {編號}` };
}
// 正在看檔案櫃時說「批次改名」，指的就是這裡的檔案；在別的地方說，是工具箱那一個
const inFiles = () => route.peek().id === 'files';
export function renameAsk(text, ctx) {
  const t = clean(text), IN = '(?:檔名|檔案名稱|檔案名字)'; let m;
  if ((m = new RegExp(`^(?:把|將)(?:所有|全部)?(?:(.+?)的?)?${IN}(?:裡面?|中|上)(?:的|有)?(.+?)${ALL}(?:換成|改成|取代成|變成|換為|改為)(.+)$`).exec(t)) || (m = new RegExp(`^(?:把|將)(?:所有|全部)?(?:(.+?)的?)?${IN}(?:裡面?|中|上)(?:的|有)?(.+?)${ALL}(?:拿掉|刪掉|去掉|移除|刪除)$`).exec(t))) { const find = bare(m[2]), w = m[1] ? whichFiles(m[1], ctx, true) : { args: { query: find } }; return give(w, { find, replace: bare(m[4] || '') }); }
  if ((m = new RegExp(`^(?:把|將|幫|替|給)(.*?)(?:的)?(檔名|檔案名稱|檔案名字|名字|名稱)?${ALL}(?:批次|一次|依序|照順序)?(改名(?:字)?[成為叫]|重新命名[成為]|命名[成為]|更名[成為]|改[成為叫])(.+)$`).exec(t))) {
    // 「把照片改成黑白」不是在改名，要說到檔名、名字才算
    if (/^改[成為叫]/.test(m[4]) && !m[2]) return null; const w = whichFiles(m[1] || '檔案', ctx, !!m[3]); return give(w, w && patternOf(m[5], w.args.files?.length === 1));
  }
  // 只說要改名，沒說改成什麼：一個檔案就問新名字，一批就打開批次改名的畫面
  if (!(m = /^(?:把|將|幫|替|給)?(.*?)(?:的)?(?:都|全部)?(?:批次|一次)?(改名字?|重新命名|改檔名|換檔名|改個檔名|改個名字?|更名)$/.exec(t)) || (!m[1] && !/檔/.test(m[2]) && !(inFiles() && /批次|一次|都|全部/.test(t)))) return null;
  const w = m[1] ? whichFiles(m[1], ctx, true) : { args: {} }; if (!w) return null; if (w.args.files || w.ask) return { args: w.args, score: 0.9, ask: [...(w.ask || []), { field: 'pattern', text: '要改成什麼名字？' }] }; return { args: w.args, score: 0.88 };
}

// ── 看圖 ──
const WHAT = '(?:裡面?|上面?|中)?(?:有(?:什麼|些什麼|哪些東西)(?:東西)?|是什麼|是在做什麼|在做什麼|(?:拍|畫|照)(?:了|的是)?什麼)', KEEP = '(?:[，,\\s]*(?:並|並且|然後|順便|再)?(?:幫我)?(?:把描述|把內容)?記(?:下來|錄下來|起來|錄))?', PICS = /(?:照片|圖片|相片|圖檔|插圖|截圖|圖)(?:都|全部)?$|\.(?:jpe?g|png|gif|webp|avif|hei[cf]|bmp)[」』"”]?$/i;
/** 要芝芝看圖、寫描述。沒說哪一張就是正在看的那一張 */
export function seeAsk(text, ctx) {
  const t = clean(text), m = new RegExp(`^(?:看看|看一下|看懂|看|說說|描述一下|描述|辨識一下|辨識|認一下)(.+?)(?:${WHAT})?${KEEP}$`).exec(t) || new RegExp(`^(.+?)${WHAT}${KEEP}$`).exec(t) || /^(?:幫|替|給|把)(.+?)(?:寫|加上?|補上?|產生|做)(?:一段|一個|個|上)?(?:圖片|內容)?(?:描述|替代文字)$/.exec(t); if (/^(?:請|叫)?(?:芝芝)?看(?:一下)?圖$/.test(t)) return give(whichFiles('這張圖', ctx), {}, 0.94);
  if (!m || !PICS.test(m[1].trim())) return null; const bareWord = /^(?:照片|圖片|圖|相片)$/.test(m[1].trim()), w = whichFiles(bareWord ? `這張${m[1].trim()}` : m[1], ctx); return w && give(w, {}, 0.94);
}
