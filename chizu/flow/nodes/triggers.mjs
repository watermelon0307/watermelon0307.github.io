// 二十五種觸發器：欄位、輸出、白話說明。時間類與資料變動類由引擎（flow/triggers.mjs）負責；
// 要自己聽或定時去看的（rss、github、mail、webhook、location、nfc、device、app.open、voice、hotkey）在 watch.mjs，用到才載入。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { modules, moduleList } from '../../core/registry.mjs';
import { fmtDuration, localTz, nowISO, toDate, WEEK } from '../../core/time.mjs';
import { describeCron, nextRuns } from '../../calc/cron.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { triggerType } from '../registry.mjs';
import { show, dayTitle, whenOf, clip } from './util.mjs';
import { hostOf } from './perms.mjs';
import { defineTrigger } from '../registry.mjs';

// 正在聽或定時去看的觸發器，目前順不順利：Map<流程 id, { ok, text, at, need }>。need 是要你按一下才能繼續的事
export const watching = signal(new Map());
export function report(flowId, patch) { const next = new Map(watching.peek()); if (patch) next.set(flowId, { ok: true, text: '', need: null, at: nowISO(), ...patch }); else next.delete(flowId); watching.value = next; }

// 監聽的程式要用到才載入；回傳的函式用來停止
const listen = (name) => (o) => {
  let stop = null, dead = false; const end = () => { if (dead) return; dead = true; stop?.(); report(o.flow.id, null); };
  o.signal?.addEventListener('abort', end, { once: true });
  import('./watch.mjs').then((m) => { if (!dead) stop = m[name]({ ...o, report: (p) => { if (!dead) report(o.flow.id, p); } }) || null; }).catch((e) => { console.error(e); if (!dead) report(o.flow.id, { ok: false, text: '監聽的程式沒有載入成功，重新整理再試一次。' }); });
  return end;
};
const trig = (d) => { const outputs = d.outputs || []; return defineTrigger({ sample: Object.fromEntries(outputs.map((o) => [o.id, o.sample ?? null])), describe: () => d.name, ...d, outputs }); };
const titleOf = (id, none) => (id ? store.peek(id)?.title?.trim() || '已經刪掉的項目' : none);
const inProject = (t, text) => (t.projectId ? `「${clip(titleOf(t.projectId), 14)}」${text}` : text);
const minutesBefore = (n) => (n >= 1440 && n % 1440 === 0 ? `${n / 1440 === 1 ? '前一天' : `前 ${n / 1440} 天`}` : `前 ${fmtDuration(n)}`);

// ---------- 範例 ----------
const AT = { id: 'at', name: '觸發的時間', type: 'datetime', sample: '2026-12-24T07:00:00+08:00' };
const NOTE = { id: 'note_sample', title: '新的遊戲開發企劃', text: '原創開放世界遊戲企劃。先做出能走的主城，再補燈光。', tags: ['遊戲開發', '創作'], folder: '創作', createdAt: '2026-12-24T09:30:00+08:00', updatedAt: '2026-12-24T09:30:00+08:00', url: '#/notes/note_sample' };
const TASK = { id: 'task_sample', title: '整理專案需求', due: '2026-12-24', dueTime: '18:00', priority: 'high', status: 'todo', project: '起司開發工作區', note: '', url: '#/tasks/task_sample' };
const EVENT = { id: 'event_sample', title: '專案週會', startAt: '2026-12-24T10:30:00+08:00', endAt: '2026-12-24T11:30:00+08:00', allDay: false, location: '線上會議', category: 'work', bring: ['筆電', '上週的紀錄'], url: '#/calendar/2026-12-24/event_sample' };

// ---------- 時間 ----------
trig({
  type: 'once', name: '指定日期時間', desc: '到了那個時間執行一次', icon: 'alarm-clock', keywords: '定時 一次 日期 時間',
  fields: [{ id: 'at', label: '日期與時間', type: 'datetime', required: true }],
  outputs: [AT],
  describe: (t) => { const w = whenOf(t.at); if (!w) return '還沒選時間'; return `${dayTitle(w.date)} ${w.time || '00:00'}${toDate(t.at) < new Date() ? '（已經過了）' : '，一次'}`; }
});
const DAYS = [1, 2, 3, 4, 5, 6, 7].map((v) => ({ v, label: '週' + WEEK[v % 7] }));
function daysText(days) { const d = [...new Set((days || []).map(Number))].sort((a, b) => a - b).join(''); return d === '12345' ? '每個平日' : d === '67' ? '每個週末' : d === '1234567' ? '每天' : d ? '每週' + [...d].map((x) => WEEK[x % 7]).join('、') : '每週（還沒選星期幾）'; }
trig({
  type: 'repeat', name: '固定重複', desc: '每天、每週或每月的固定時間', icon: 'repeat', keywords: '每天 每週 每月 平日 重複 定期',
  fields: [
    { id: 'every', label: '多久一次', type: 'select', default: 'day', required: true, options: [{ v: 'day', label: '每天' }, { v: 'week', label: '每週' }, { v: 'month', label: '每月' }] },
    { id: 'days', label: '星期幾', type: 'multi', default: [1, 2, 3, 4, 5], required: true, options: DAYS, when: (t) => t.every === 'week' },
    { id: 'monthDay', label: '幾號', type: 'select', default: 1, required: true, options: [...Array.from({ length: 31 }, (_, i) => ({ v: i + 1, label: `${i + 1} 日` })), { v: -1, label: '最後一天' }], hint: '那個月沒有這一天時，那個月就不執行；想要月底請選「最後一天」。', when: (t) => t.every === 'month' },
    { id: 'time', label: '幾點', type: 'time', default: '07:00', required: true },
    { id: 'interval', label: '隔幾次執行一次', type: 'number', default: 1, min: 1, max: 30, advanced: true, hint: '1 是每次都執行；2 是隔一次，例如隔週。' }
  ],
  outputs: [AT],
  describe: (t) => {
    const n = Math.max(1, Number(t.interval) || 1), time = t.time || '';
    if (t.every === 'week') { const days = daysText(t.days); return `${n > 1 ? `每 ${n} 週的${days === '每天' ? '每一天' : days.replace(/^每個?/, '')}` : days} ${time}`.trim(); }
    if (t.every === 'month') return `${n > 1 ? `每 ${n} 個月的` : '每月'}${Number(t.monthDay) === -1 ? '最後一天' : ` ${t.monthDay || 1} 日`} ${time}`.trim();
    return `${n > 1 ? `每 ${n} 天` : '每天'} ${time}`.trim();
  }
});
trig({
  type: 'schedule', name: 'Cron 排程', desc: '用排程文字寫出更細的時間', icon: 'calendar-clock', keywords: 'cron 排程 進階 定時',
  fields: [{ id: 'cron', label: '排程', type: 'cron', default: '0 7 * * *', required: true, hint: '依序是分、時、日、月、週。例如 0 7 * * 1-5 是每個平日 07:00。' }],
  outputs: [AT],
  describe: (t) => { if (!t.cron) return '還沒設定排程'; try { return describeCron(t.cron); } catch (e) { return `排程寫法有錯：${e.message}`; } },
  next: (t, { count = 3, tz = localTz() } = {}) => { try { return nextRuns(t.cron, { from: nowISO(), tz, count }); } catch { return []; } }
});

// ---------- 自己按、說、快捷鍵 ----------
trig({
  type: 'manual', name: '手動執行', desc: '需要的時候按一下', icon: 'pointer', keywords: '按鈕 手動 快捷',
  outputs: [AT, { id: 'text', name: '執行時填的文字', type: 'text', sample: '' }],
  describe: () => '你按的時候'
});
trig({
  type: 'voice', name: '語音口令', desc: '說出指定的一句話就執行', icon: 'mic', keywords: '語音 說話 口令 喚醒', perm: 'microphone.listen',
  fields: [{ id: 'phrase', label: '口令', type: 'text', required: true, placeholder: '芝芝，開始工作', hint: '芝芝開著、而且允許麥克風時才聽得到。說的話裡包含這句就會執行，三個字以上比較不會誤觸。' }],
  outputs: [{ id: 'text', name: '聽到的話', type: 'text', sample: '芝芝，開始工作' }, AT],
  describe: (t) => (t.phrase ? `說「${show(t.phrase)}」的時候` : '還沒設定口令'), watch: listen('voice')
});
trig({
  type: 'hotkey', name: '快捷鍵', desc: '按下組合鍵就執行', icon: 'keyboard', keywords: '鍵盤 組合鍵 快速鍵',
  fields: [{ id: 'keys', label: '按鍵', type: 'keys', required: true, hint: '在芝芝的畫面裡按才有用。瀏覽器自己用掉的（例如 Ctrl+T）不能設。' }],
  outputs: [{ id: 'text', name: '當時選取的文字', type: 'text', sample: '' }, AT],
  describe: (t) => (t.keys ? `按 ${keysText(t.keys)}` : '還沒設定按鍵'), watch: listen('hotkey')
});
export const keysText = (k) => String(k).split('+').map((x) => ({ mod: /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '') ? '⌘' : 'Ctrl', ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', space: '空白鍵', enter: 'Enter' }[x] || (x.length === 1 ? x.toUpperCase() : x))).join(' + ');

// ---------- 筆記、待辦、日程、檔案、資料 ----------
const noteTypes = () => [{ v: '', label: '任何一種' }, ...[...new Set(['block_document', ...store.all('note').map((n) => n.type).filter(Boolean)])].map((v) => ({ v, label: v === 'block_document' ? '普通筆記' : v }))];
const NOTE_OUT = [{ id: 'note', name: '筆記', type: 'json', sample: NOTE }, { id: 'noteId', name: '筆記編號', type: 'text', sample: NOTE.id }, { id: 'title', name: '標題', type: 'text', sample: NOTE.title }, { id: 'text', name: '內容', type: 'longtext', sample: NOTE.text }, AT];
trig({
  type: 'note.created', name: '新增筆記', desc: '新的筆記寫了內容、停筆一分鐘後', icon: 'notebook-pen', keywords: '筆記 新增 建立',
  fields: [{ id: 'folderId', label: '資料夾', type: 'folder', hint: '不選就是全部。' }, { id: 'tags', label: '有這些標籤', type: 'tags', hint: '有其中一個就算。' }, { id: 'noteType', label: '筆記種類', type: 'select', default: '', options: noteTypes, advanced: true }],
  outputs: NOTE_OUT,
  describe: (t) => `${t.folderId ? `在「${clip(titleOf(t.folderId), 14)}」` : ''}新增${t.tags?.length ? `有「${clip(t.tags.join('、'), 14)}」標籤的` : ''}筆記時`
});
trig({
  type: 'note.updated', name: '筆記更新', desc: '改了筆記、停下來一陣子之後', icon: 'file-pen', keywords: '筆記 修改 編輯 更新',
  fields: [{ id: 'noteId', label: '只看這一則', type: 'object', kinds: ['note'], hint: '不選就是資料夾裡的每一則。' }, { id: 'folderId', label: '資料夾', type: 'folder', when: (t) => !t.noteId }, { id: 'quietMinutes', label: '停筆多久才執行', type: 'duration', default: 5, hint: '寫到一半不會一直觸發。' }],
  outputs: NOTE_OUT,
  describe: (t) => `${t.noteId ? `「${clip(titleOf(t.noteId), 14)}」` : t.folderId ? `「${clip(titleOf(t.folderId), 14)}」裡的筆記` : '筆記'}改過、停筆 ${fmtDuration(Number(t.quietMinutes ?? 5) || 0)}後`
});
const TASK_OUT = [{ id: 'task', name: '待辦', type: 'json', sample: TASK }, { id: 'taskId', name: '待辦編號', type: 'text', sample: TASK.id }, { id: 'title', name: '標題', type: 'text', sample: TASK.title }, AT];
const PROJECT = { id: 'projectId', label: '只看這個專案', type: 'project', hint: '不選就是全部。' };
trig({ type: 'task.created', name: '新增待辦', desc: '有新的待辦時', icon: 'list-plus', keywords: '待辦 任務 新增', fields: [PROJECT], outputs: TASK_OUT, describe: (t) => inProject(t, '新增待辦時') });
trig({ type: 'task.done', name: '完成待辦', desc: '勾掉一件待辦時', icon: 'circle-check', keywords: '待辦 任務 完成 做完', fields: [PROJECT], outputs: TASK_OUT, describe: (t) => inProject(t, '完成待辦時') });
trig({
  type: 'task.due', name: '待辦到期', desc: '期限到了，或快到的時候', icon: 'clock-alert', keywords: '待辦 期限 到期 截止',
  fields: [{ id: 'beforeMinutes', label: '提早多久', type: 'duration', default: 1440, hint: '填 0 就是到期的時候。沒有寫幾點的待辦，用當天早上算。' }, PROJECT],
  outputs: TASK_OUT,
  describe: (t) => { const n = Number(t.beforeMinutes ?? 1440) || 0; return inProject(t, `待辦到期${n ? minutesBefore(n) : '時'}`); }
});
const EVENT_OUT = [{ id: 'event', name: '日程', type: 'json', sample: EVENT }, { id: 'eventId', name: '日程編號', type: 'text', sample: EVENT.id }, { id: 'title', name: '標題', type: 'text', sample: EVENT.title }, { id: 'startAt', name: '開始', type: 'datetime', sample: EVENT.startAt }, { id: 'endAt', name: '結束', type: 'datetime', sample: EVENT.endAt }, { id: 'location', name: '地點', type: 'text', sample: EVENT.location }, { id: 'bring', name: '要帶的東西', type: 'list', sample: EVENT.bring }, AT];
const EVENT_IN = [{ id: 'category', label: '分類', type: 'select', default: '', options: [{ v: '', label: '全部' }, ...CATEGORIES.map((c) => ({ v: c.id, label: c.name }))] }, { id: 'query', label: '標題有這些字', type: 'text', placeholder: '週會', hint: '不填就是全部。' }];
const whichEvent = (t) => `${t.query ? `標題有「${show(t.query)}」的` : ''}${t.category ? catName(t.category) + '類' : ''}日程`;
trig({ type: 'event.start', name: '日程開始', desc: '日程開始時，或開始前', icon: 'calendar-days', keywords: '日曆 行程 會議 開始 提醒', fields: [{ id: 'beforeMinutes', label: '提早多久', type: 'duration', default: 10, hint: '填 0 就是開始的那一刻。' }, ...EVENT_IN], outputs: EVENT_OUT, describe: (t) => { const n = Number(t.beforeMinutes ?? 10) || 0; return `${whichEvent(t)}開始${n ? minutesBefore(n) : '時'}`; } });
trig({ type: 'event.end', name: '日程結束', desc: '日程結束的時候', icon: 'calendar-check', keywords: '日曆 行程 會議 結束 課後', fields: EVENT_IN, outputs: EVENT_OUT, describe: (t) => `${whichEvent(t)}結束時` });
trig({ type: 'event.done', name: '日程標記完成', desc: '在日程上按「已經完成」時', icon: 'calendar-check-2', keywords: '日曆 行程 會議 完成 做完 打勾', fields: EVENT_IN, outputs: EVENT_OUT, describe: (t) => `${whichEvent(t)}標記完成時` });
export const FILE_TYPES = [{ v: 'image', label: '圖片' }, { v: 'audio', label: '聲音' }, { v: 'video', label: '影片' }, { v: 'pdf', label: 'PDF' }, { v: 'doc', label: '文件' }, { v: 'other', label: '其他' }];
trig({
  type: 'file.added', name: '新增檔案', desc: '存進新的檔案時', icon: 'file-plus', keywords: '檔案 上傳 圖片 附件 匯入',
  fields: [{ id: 'types', label: '檔案種類', type: 'multi', default: [], options: FILE_TYPES, hint: '不選就是全部。' }, { id: 'catchUp', label: '停用期間的也要處理', type: 'toggle', default: false, hint: '重新啟用時，把停用期間放進來的檔案一起補做。關著就從啟用那一刻算起。' }],
  outputs: [{ id: 'file', name: '檔案', type: 'file', sample: { id: 'blob_sample', name: '企劃書.pdf', mime: 'application/pdf', size: 482113 } }, { id: 'fileId', name: '檔案編號', type: 'text', sample: 'blob_sample' }, { id: 'name', name: '檔名', type: 'text', sample: '企劃書.pdf' }, { id: 'size', name: '大小（位元組）', type: 'number', sample: 482113 }, AT],
  describe: (t) => `新增${t.types?.length ? t.types.map((v) => FILE_TYPES.find((f) => f.v === v)?.label).filter(Boolean).join('、') : '檔案'}時`
});
const CHANGES = [{ v: 'any', label: '任何變動' }, { v: 'create', label: '新增' }, { v: 'update', label: '修改' }, { v: 'delete', label: '刪除' }];
export const fieldOptions = (collectionId, blank = '任何欄位') => [...(blank === null ? [] : [{ v: '', label: blank }]), { v: 'title', label: '標題' }, ...(store.peek(collectionId)?.fields || []).map((f) => ({ v: f.id, label: f.name }))];
trig({
  type: 'record.changed', name: '資料庫變動', desc: '資料庫裡有新增、修改或刪除時', icon: 'database', keywords: '資料庫 表格 欄位 變動 更新',
  fields: [{ id: 'collectionId', label: '資料庫', type: 'collection', required: true }, { id: 'on', label: '哪一種變動', type: 'select', default: 'any', options: CHANGES }, { id: 'field', label: '只看這個欄位', type: 'select', default: '', options: (t) => fieldOptions(t.collectionId), when: (t) => !!t.collectionId && ['any', 'update'].includes(t.on || 'any') }],
  outputs: [{ id: 'record', name: '那筆資料', type: 'json', sample: { id: 'record_sample', title: '森林木屋參考圖', 狀態: '還沒整理' } }, { id: 'recordId', name: '資料編號', type: 'text', sample: 'record_sample' }, { id: 'title', name: '標題', type: 'text', sample: '森林木屋參考圖' }, { id: 'change', name: '變動', type: 'text', sample: 'update' }, { id: 'before', name: '改之前', type: 'text', sample: '還沒整理' }, { id: 'after', name: '改之後', type: 'text', sample: '已整理' }, AT],
  describe: (t) => { const on = t.on || 'any', f = t.field && fieldOptions(t.collectionId).find((x) => x.v === t.field)?.label; return `「${clip(titleOf(t.collectionId, '還沒選資料庫'), 14)}」${f ? `的「${f}」改變時` : on === 'any' ? '有變動時' : `${CHANGES.find((c) => c.v === on)?.label || '變動'}資料時`}`; }
});

// ---------- 外部來源 ----------
const EVERY = (def, min) => ({ id: 'everyMinutes', label: '多久看一次', type: 'duration', default: def, min, advanced: true, hint: `最短 ${min} 分鐘。芝芝開著的時候才會去看。` });
trig({
  type: 'mail', name: '收到信', desc: '信箱裡有新的信時', icon: 'mail', keywords: '郵件 email gmail outlook 收信', perm: 'mail.read',
  fields: [{ id: 'connection', label: '信箱', type: 'connection', service: 'mail', required: true }, { id: 'query', label: '只看符合的信', type: 'text', placeholder: 'from:老師 subject:作業', hint: '寫寄件人、主旨或關鍵字；不填就是全部的新信。' }, EVERY(10, 5)],
  outputs: [{ id: 'mail', name: '信件', type: 'json', sample: { id: 'mail_sample', from: '小安 <an@example.com>', subject: '週四的會議資料', text: '附上這次要討論的內容。', at: '2026-12-24T08:12:00+08:00' } }, { id: 'subject', name: '主旨', type: 'text', sample: '週四的會議資料' }, { id: 'from', name: '寄件人', type: 'text', sample: '小安 <an@example.com>' }, { id: 'text', name: '內文', type: 'longtext', sample: '附上這次要討論的內容。' }, AT],
  describe: (t) => `收到${t.query ? `符合「${show(t.query)}」的` : ''}新信時`, watch: listen('mail')
});
trig({
  type: 'webhook', name: '收到外部資料', desc: '別的服務把資料送過來時', icon: 'webhook', keywords: 'webhook ntfy 外部 接收 推送 API', perm: 'webhook.receive',
  fields: [
    { id: 'topic', label: '主題名稱', type: 'text', required: true, placeholder: 'chizu-9f3k2m8q', hint: '別的服務把資料送到「伺服器／主題名稱」，芝芝開著時就收得到。知道名稱的人都能送，請用猜不到的字。' },
    { id: 'agree', label: '我知道內容會經過這台 ntfy 伺服器', type: 'toggle', required: true, hint: '網頁沒辦法自己收外部請求，所以借 ntfy 轉送。不要用它送密碼或私人資料；想完全自己掌握，可以自己架一台。' },
    { id: 'server', label: 'ntfy 伺服器', type: 'text', default: 'https://ntfy.sh', advanced: true, hint: '自己架的填自己的網址，要開放網頁連線。' }
  ],
  outputs: [{ id: 'data', name: '收到的資料', type: 'json', sample: { status: 'ok', value: 42 } }, { id: 'text', name: '收到的文字', type: 'longtext', sample: '{"status":"ok","value":42}' }, { id: 'title', name: '標題', type: 'text', sample: '感測器' }, AT],
  describe: (t) => (t.topic ? `有資料送到 ${hostOf(t.server || 'https://ntfy.sh')}/${clip(t.topic, 18)} 時` : '還沒設定主題名稱'), watch: listen('webhook'),
  // 給設定畫面用：把這個網址貼到別的服務
  address: (t) => (t.topic ? `${String(t.server || 'https://ntfy.sh').replace(/\/+$/, '')}/${encodeURIComponent(t.topic)}` : '')
});
trig({
  type: 'rss', name: 'RSS 更新', desc: '網站或頻道有新文章時', icon: 'rss', keywords: 'rss atom 部落格 新聞 播客 訂閱', perm: (t) => 'rss.read:' + hostOf(t.url),
  fields: [{ id: 'url', label: '訂閱網址', type: 'text', required: true, placeholder: 'https://example.com/feed.xml', hint: '對方要開放網頁直接讀取；不行的話選一個可以代為讀取的連線。' }, { id: 'connection', label: '透過連線讀取', type: 'connection', service: 'relay', advanced: true }, EVERY(60, 15)],
  outputs: [{ id: 'item', name: '文章', type: 'json', sample: { id: 'a1', title: '打光的三個小習慣', link: 'https://example.com/light', text: '先決定主光從哪裡來……', at: '2026-12-24T06:00:00+08:00' } }, { id: 'title', name: '標題', type: 'text', sample: '打光的三個小習慣' }, { id: 'link', name: '網址', type: 'text', sample: 'https://example.com/light' }, { id: 'text', name: '內容', type: 'longtext', sample: '先決定主光從哪裡來……' }, AT],
  describe: (t) => (t.url ? `${hostOf(t.url)} 有新文章時` : '還沒填訂閱網址'), watch: listen('rss')
});
export const GITHUB_EVENTS = [{ v: 'push', label: '推送' }, { v: 'issues', label: '議題' }, { v: 'pull_request', label: '合併請求' }, { v: 'release', label: '發布版本' }, { v: 'comment', label: '留言' }, { v: 'star', label: '收藏' }];
trig({
  type: 'github', name: 'GitHub 動態', desc: '專案有推送、議題或新版本時', icon: 'git-branch', keywords: 'github 推送 issue pr release 版本', perm: 'github.read',
  fields: [{ id: 'repo', label: '專案', type: 'text', required: true, placeholder: 'owner/name', hint: '貼專案網址也可以。公開專案不用連線。' }, { id: 'events', label: '看哪些動態', type: 'multi', default: ['push', 'issues', 'pull_request', 'release'], options: GITHUB_EVENTS }, { id: 'connection', label: '用這個連線', type: 'connection', service: 'github', hint: '私人專案才需要；有連線時也比較不會遇到次數限制。' }, EVERY(15, 5)],
  outputs: [{ id: 'event', name: '動態', type: 'json', sample: { id: '1', type: 'release', title: '發布 v1.2.0', text: '修正行事曆的時區', by: 'cheese', url: 'https://github.com/owner/name/releases/tag/v1.2.0', at: '2026-12-24T06:00:00+08:00' } }, { id: 'title', name: '標題', type: 'text', sample: '發布 v1.2.0' }, { id: 'text', name: '內容', type: 'longtext', sample: '修正行事曆的時區' }, { id: 'url', name: '網址', type: 'text', sample: 'https://github.com/owner/name/releases/tag/v1.2.0' }, { id: 'by', name: '誰', type: 'text', sample: 'cheese' }, AT],
  describe: (t) => (t.repo ? `${clip(repoOf(t.repo) || t.repo, 24)} 有${t.events?.length ? t.events.map((v) => GITHUB_EVENTS.find((e) => e.v === v)?.label).filter(Boolean).join('、') : '新動態'}時` : '還沒填專案'), watch: listen('github')
});
export const repoOf = (s) => /(?:github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(String(s || '').trim())?.[1] || null;

// ---------- 裝置與環境 ----------
/** 地點欄位 → { lat, lng, name }：地點物件、{ lat, lng }、'25.03,121.56' 都可以；沒有座標回 null */
export function pointOf(t = {}) {
  const p = t.place && typeof t.place === 'string' && store.peek(t.place) ? store.peek(t.place) : t.place && typeof t.place === 'object' ? t.place : t, m = typeof t.place === 'string' && /^\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(t.place);
  const lat = m ? +m[1] : Number(p.lat ?? NaN), lng = m ? +m[2] : Number(p.lng ?? p.lon ?? NaN); if (!Number.isFinite(lat) || !Number.isFinite(lng) || p.lat === '' || p.lng === '') return null; return { lat, lng, name: p.title || p.name || '' };
}
trig({
  type: 'location', name: '到達或離開', desc: '走到某個地方，或離開時', icon: 'map-pin', keywords: '位置 地點 gps 回家 公司 抵達', perm: 'location.read',
  fields: [
    { id: 'on', label: '什麼時候', type: 'select', default: 'arrive', options: [{ v: 'arrive', label: '到達時' }, { v: 'leave', label: '離開時' }] },
    { id: 'place', label: '地點', type: 'place', required: true, when: (t) => t.lat == null || t.lat === '' || t.lng == null || t.lng === '', hint: '選存過的地點，或用現在的位置。' },
    { id: 'lat', label: '緯度', type: 'number', advanced: true, when: (t) => !t.place }, { id: 'lng', label: '經度', type: 'number', advanced: true, when: (t) => !t.place },
    { id: 'radius', label: '多近算到（公尺）', type: 'number', default: 200, min: 50, max: 5000, hint: '室內定位常有誤差，建議 100 以上。' }
  ],
  outputs: [{ id: 'on', name: '到達或離開', type: 'text', sample: 'arrive' }, { id: 'place', name: '地點', type: 'text', sample: '家' }, { id: 'distance', name: '距離（公尺）', type: 'number', sample: 80 }, AT],
  describe: (t) => { const p = pointOf(t); return p ? `${t.on === 'leave' ? '離開' : '到達'}${p.name ? `「${clip(p.name, 14)}」` : `那個位置（${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}）`}時` : '還沒選地點'; }, watch: listen('location')
});
trig({
  type: 'nfc', name: 'NFC 標籤', desc: '手機靠近標籤時', icon: 'nfc', keywords: 'nfc 標籤 感應 貼紙', perm: 'nfc.read',
  fields: [{ id: 'serial', label: '標籤序號', type: 'text', hint: '不填就是任何標籤。只有 Android 的 Chrome 讀得到，芝芝要開著。' }],
  outputs: [{ id: 'serial', name: '標籤序號', type: 'text', sample: '04:a3:2b:9c' }, { id: 'text', name: '標籤裡的文字', type: 'text', sample: '書桌' }, AT],
  describe: (t) => (t.serial ? `靠近標籤 ${clip(t.serial, 14)} 時` : '靠近 NFC 標籤時'), watch: listen('nfc'),
  support: () => ('NDEFReader' in globalThis ? '' : '這個瀏覽器讀不到 NFC。目前只有 Android 上的 Chrome 可以。')
});
const DEVICE = [{ v: 'online', label: '連上網路' }, { v: 'offline', label: '網路斷掉' }, { v: 'charging', label: '開始充電' }, { v: 'battery', label: '電量偏低' }, { v: 'visible', label: '回到芝芝' }];
trig({
  type: 'device', name: '裝置狀態', desc: '連上網路、充電、電量偏低、回到芝芝', icon: 'smartphone', keywords: '網路 電量 充電 裝置 離線',
  fields: [{ id: 'what', label: '哪一種', type: 'select', default: 'online', options: DEVICE, required: true }, { id: 'below', label: '電量低於（%）', type: 'number', default: 20, min: 1, max: 99, when: (t) => t.what === 'battery' }],
  outputs: [{ id: 'what', name: '狀態', type: 'text', sample: 'online' }, { id: 'level', name: '電量（%）', type: 'number', sample: 76 }, AT],
  describe: (t) => (t.what === 'battery' ? `電量低於 ${t.below ?? 20}% 時` : `${DEVICE.find((d) => d.v === (t.what || 'online'))?.label || '裝置狀態改變'}時`), watch: listen('device'),
  support: (t) => (['charging', 'battery'].includes(t?.what) && !globalThis.navigator?.getBattery ? '這個瀏覽器不讓網頁看電量。Chrome 與 Edge 可以，Safari 與 Firefox 不行。' : '')
});
trig({
  type: 'app.open', name: '打開芝芝', desc: '打開芝芝，或打開某個功能時', icon: 'app-window', keywords: '開啟 啟動 進入 功能',
  fields: [{ id: 'moduleId', label: '打開哪裡', type: 'module', options: () => [{ v: '', label: '打開芝芝' }, ...moduleList().map((m) => ({ v: m.id, label: m.name }))], hint: '不選就是每次打開芝芝。' }],
  outputs: [{ id: 'moduleId', name: '功能代號', type: 'text', sample: 'today' }, { id: 'name', name: '功能名稱', type: 'text', sample: '今日' }, AT],
  describe: (t) => (t.moduleId ? `打開「${modules.get(t.moduleId)?.name || t.moduleId}」時` : '打開芝芝時'), watch: listen('appOpen')
});
const DONE = [{ v: 'any', label: '不管成功或失敗' }, { v: 'completed', label: '成功時' }, { v: 'failed', label: '失敗時' }];
trig({
  type: 'flow.done', name: '另一條流程做完', desc: '別的自動化跑完之後接著做', icon: 'workflow', keywords: '自動化 流程 接續 串接',
  fields: [{ id: 'flowId', label: '哪一條', type: 'flow', required: true }, { id: 'status', label: '什麼結果', type: 'select', default: 'completed', options: DONE }],
  outputs: [{ id: 'flowId', name: '流程編號', type: 'text', sample: 'flow_sample' }, { id: 'name', name: '流程名稱', type: 'text', sample: '每日晨間簡報' }, { id: 'status', name: '結果', type: 'text', sample: 'completed' }, { id: 'runId', name: '執行編號', type: 'text', sample: 'run_sample' }, { id: 'error', name: '錯誤訊息', type: 'text', sample: '' }, AT],
  describe: (t) => `「${clip(titleOf(t.flowId, '還沒選流程'), 14)}」${{ completed: '成功', failed: '失敗' }[t.status || 'completed'] || '做完'}時`
});
/** 任何觸發器的白話說明 */
export function describe(t = {}) { const d = triggerType(t.type); try { return d ? d.describe(t) : '還沒設定觸發方式'; } catch { return d?.name || '還沒設定觸發方式'; } }
/** 畫布上觸發器那張卡的一行摘要 */
export const triggerSummary = describe;
