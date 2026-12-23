// 看懂錯誤：把一次沒成功的執行翻成「發生什麼、為什麼、按哪裡修」。只看錯誤代號（engine/errors.mjs），不去比對訊息的字。
import { settings } from '../core/settings.mjs';
import { store } from '../core/store.mjs';
import { fmtDuration, fmtRelDay, dateOf, timeOf } from '../core/time.mjs';
import { nodeType } from './registry.mjs';
import { LIMITS } from './model.mjs';
import { toYuan } from './cost.mjs';
import { resumeRun } from './runner.mjs';
import { kindOf } from './engine/errors.mjs';
import { parseKey } from './engine/graph.mjs';

const CAN = new Set(['failed', 'timed_out', 'partial', 'cancelled', 'rolled_back']);
/** 對方是誰、這次在做什麼：錯誤說明才不會只說「請求失敗」 */
const JOBS = [[/^backup\./, '備份服務', '這次備份'], [/^mail\./, '信箱', '這封信'], [/^(ai|image\.describe|audio\.transcribe)/, 'AI 服務', '這一步'], [/^rss\./, '訂閱來源', '這次讀取'], [/^weather\./, '天氣服務', '這次查詢'], [/^mcp\./, 'MCP 服務', '這個動作'], [/^http\./, '對方的網站', '這次連線']];
function about(node, e) {
  const conn = connectionOf(node, e), [, who, job] = JOBS.find(([re]) => re.test(node?.type || '')) || [null, '對方', '這一步'];
  return { conn, name: conn?.name || e.service || e.host || '', who: /^(backup|mail|ai|image|audio)/.test(node?.type || '') || !conn ? who : `「${conn.name}」`, job };
}
function connectionOf(node, e) { const p = node?.params || {}, id = e.connection || p.connection || (typeof p.target === 'string' && p.target.startsWith('conn_') ? p.target : null); return id ? (settings.peek('connect.list', []) || []).find((c) => c.id === id) || null : null; }

// ---------- 能按的動作 ----------
const open = (label, path) => ({ label, open: path }), run = (label, fn) => ({ label, run: fn });
const step = (text, action) => (action ? { text, action } : { text });
const toNode = (c, label = '打開這一步') => (c.flow && c.node ? open(label, `#/flow/edit/${c.flow.id}?node=${encodeURIComponent(c.node.id)}`) : null);
const toConn = (c, label = '更新連線') => open(label, c.conn ? `#/flow/connect/${c.conn.id}` : '#/flow/connect');
const copyStep = (c) => { const text = typeof c.e.copy === 'string' ? c.e.copy : c.e.copy?.text; return text ? step('把這段設定貼到伺服器，允許網頁連線', run('複製設定', () => navigator.clipboard.writeText(text))) : null; };
const raise = (c, key) => { const now = Number(c.flow?.limits?.[key] ?? LIMITS[key]), next = now * 2; return run(`改成 ${key === 'timeoutSeconds' ? longer(next) : `${next.toLocaleString('en-US')} 虹幣`}`, () => store.update(c.flow.id, { limits: { ...store.peek(c.flow.id)?.limits, [key]: next } }, { label: '調高上限' })); };
const longer = (s) => (s < 60 ? `${s} 秒` : fmtDuration(Math.round(s / 60)));
const allow = (c) => run('允許', () => store.update(c.flow.id, { granted: [...new Set([...(store.peek(c.flow.id)?.granted || []), ...c.e.perms])] }, { label: `允許「${c.flow.title}」的權限` }));
const official = (c) => /^(ai|image\.describe|audio\.transcribe)/.test(c.node?.type || '');

// ---------- 每一種錯誤：(c) → { why, steps }。c：{ e 錯誤, node, flow, run, conn, who, job, name } ----------
const GUIDE = {
  offline: () => ({ why: '那時候這台裝置沒有網路，資料送不出去。', steps: [step('連上網路之後，再接著跑')] }),
  unreachable: (c) => ({ why: `連不到${c.who}，${c.job}還沒有完成。網址打錯、對方沒有開著，或對方不允許網頁直接連線，看起來都會是這樣。`, steps: [step('先用瀏覽器打開對方的網址，看看有沒有反應'), step('檢查網址有沒有打錯、少了 https', c.conn ? toConn(c, '看連線設定') : toNode(c)), step('對方正常卻還是連不到，多半是沒有開放網頁連線，可以改用中繼', open('看連線方式', '#/flow/connect')), copyStep(c)] }),
  cors: (c) => ({ why: `${c.who}有回應，但沒有允許從網頁連線（瀏覽器擋下來了，稱為 CORS），所以讀不到內容。`, steps: [copyStep(c) || step('到對方的設定，把芝芝的網址加進允許的來源'), step('沒辦法改對方的設定時，改用中繼來連', open('看連線方式', '#/flow/connect'))] }),
  mixed: (c) => ({ why: `${c.who}的網址是 http，芝芝是 https 網頁，瀏覽器不允許這樣連。`, steps: [step('把網址改成 https 開頭的', c.conn ? toConn(c) : toNode(c)), step('對方只有 http 時，用中繼或反向代理加上 https')] }),
  timeout: (c) => (c.run.status === 'timed_out'
    ? { why: `整條流程跑了 ${longer(c.flow?.limits?.timeoutSeconds ?? LIMITS.timeoutSeconds)}還沒有做完，到了設定的上限，停在「${c.node?.name || '這一步'}」。`, steps: [c.flow && step('這條流程本來就要跑比較久時，把時間上限調高', raise(c, 'timeoutSeconds')), step('看看是不是某一步特別慢，或迴圈跑太多次', open('看每一步花多久', `#/flow/run/${c.run.id}`))] }
    : { why: `等了一陣子，${c.who}都沒有回應，${c.job}還沒有完成。`, steps: [step('通常等一下再試就好'), step('常常這樣的話，把這一步的時間上限調長，或減少一次處理的份量', toNode(c)), step('在「出錯時」設定自動重試')] }),
  auth: (c) => ({ why: `${c.who}拒絕了目前的登入憑證，${c.job}還沒有完成。`, steps: official(c)
    ? [step('檢查模型的金鑰：重新複製一次，前後不要有空白', open('看模型設定', '#/flow/models')), step('金鑰可能過期或被撤銷，到那個服務重新產生一組'), step('先改用別的模型跑這一步', toNode(c))]
    : [step(`檢查${c.name ? `「${c.name}」` : ''}的帳號與授權：密碼改過、應用程式密碼被撤銷，都會這樣`, toConn(c)), step('檢查伺服器設定：網址、資料夾，還有這個帳號能不能寫入'), step('確認憑證還在有效期限內，過期就重新產生一組')] }),
  expired: (c) => ({ why: `${c.who}的授權過期了，${c.job}還沒有完成。`, steps: [step('重新登入授權一次', toConn(c, '重新連接'))] }),
  login: () => ({ why: '官方芝芝要先登入帳號才能用，現在是登出的狀態。', steps: [step('登入帳號', open('去登入', '#/settings/account')), step('或改用自己的模型', open('看模型設定', '#/flow/models'))] }),
  forbidden: (c) => ({ why: `登入成功了，但${c.who}不讓這個帳號做這件事，${c.job}還沒有完成。`, steps: [step(`到${c.name || '對方'}看這組金鑰勾了哪些權限，補上需要的`), step('也檢查這個帳號能不能存取你選的位置', c.conn ? toConn(c, '看連線設定') : toNode(c)), step('補上權限之後不用重新連接，直接接著跑')] }),
  notfound: (c) => ({ why: c.e.status ? `在${c.who}找不到要的東西（404），可能搬走、改名或刪掉了。` : c.e.message, steps: [step('檢查名稱、路徑或選的項目還在不在', toNode(c)), step('不小心刪掉的話，可以從垃圾桶放回來', open('看垃圾桶', '#/trash'))] }),
  model: (c) => ({ why: `這一步選的模型現在不能用：${c.e.message}`, steps: [step('換一個模型', toNode(c)), step('看看有哪些模型可以用', open('看模型', '#/flow/models'))] }),
  rate: (c) => ({ why: `${c.who}說太頻繁了${c.e.retryAfter ? `，要等 ${longer(c.e.retryAfter)}才能再試` : ''}。已經自動重試過，還是一樣。`, steps: [step(c.e.retryAfter ? `等 ${longer(c.e.retryAfter)}之後，再接著跑` : '過幾分鐘再接著跑'), step('把執行間隔拉長，或減少迴圈的筆數', toNode(c)), step('在「出錯時」把重試的間隔調長一點')] }),
  server: (c) => ({ why: `${c.who}的伺服器現在有狀況${c.e.status ? `（${c.e.status}）` : ''}，不是你的設定有問題。`, steps: [step('等幾分鐘再接著跑'), step('常常這樣的話，在「出錯時」設定重試或備援', toNode(c))] }),
  format: (c) => ({ why: `${c.who}回來的內容不是預期的格式，讀不懂。${/[\u4e00-\u9fff]/.test(c.e.message) ? c.e.message : ''}`, steps: [step('打開執行面板，看看這一步收到的內容', open('看收到什麼', `#/flow/run/${c.run.id}`)), step('把「內容格式」改成文字，再用「整理資料」取出要的部分', toNode(c))] }),
  empty: (c) => ({ why: `${c.who}回了空的內容。`, steps: [step('再試一次通常就好'), step('還是空的話，換一個模型或把內容縮短', toNode(c))] }),
  bad: (c) => ({ why: `${c.who}不接受這次送出的內容${c.e.status ? `（${c.e.status}）` : ''}：${c.e.message}`, steps: [step('對照原始訊息，檢查這一步的欄位', toNode(c, '檢查欄位'))] }),
  conflict: (c) => ({ why: `${c.e.message}`, steps: [step('先看一下對方那邊現在的內容，再接著跑')] }),
  setup: (c) => ({ why: `這一步還沒有設定好：${c.e.message}`, steps: [step('把缺的設定補上', c.conn || c.e.connection ? toConn(c, '看連線') : toNode(c, '去設定'))] }),
  missing: (c) => (c.e.type || !nodeType(c.node?.type) ? { why: c.e.message, steps: [step('到應用中心看看是不是關掉了，或重新整理再試', open('看應用中心', '#/apps')), step('不需要這一步的話，可以停用或刪掉它', toNode(c))] } : { why: `這一步要用的東西不見了：${c.e.message}`, steps: [step('重新選一個連線', toNode(c, '重新選')), step('或把連線加回來', open('看連線', '#/flow/connect'))] }),
  none: () => ({ why: '還沒有可以用的模型，所以這一步沒辦法做。', steps: [step('登入使用官方芝芝，或填自己的金鑰、連到這台電腦的模型', open('設定模型', '#/flow/models')), step('這一步也可以改用不需要模型的「重點摘要（離線）」')] }),
  permission: (c) => ({ why: `這條流程還沒有允許這個權限，所以停下來，沒有自己加上去。${c.e.message}`, steps: [c.flow && c.e.perms?.length ? step('確定要讓它做這件事的話，按允許', allow(c)) : null, step('看看這條流程允許了哪些', open('看權限', '#/flow/perms')), step('不想給的話，把這一步停用或換掉', toNode(c))] }),
  ruled: (c) => ({ why: `${c.e.message}前面做好的都留著。`, steps: [step('要讓它做的話，到「權限」把這一類改回「先問我」或「直接做」', open('打開權限', '#/flow/perms')), step('改好之後回來按「接著跑」'), step('不想給的話，把這一步停用或換掉', toNode(c))] }),
  denied: (c) => (c.conn ? { why: `${c.e.message.replace(/。$/, '')}，所以這一步沒有做，也沒有自己打開。`, steps: [step(`要讓它做的話，到「${c.conn.name}」把這一項打開`, toConn(c, '打開權限')), step('不想給的話，換一個連線，或停用這一步', toNode(c))] } : { why: c.e.message, steps: [step('改成你想要的樣子再執行', toNode(c)), step('不想每次都問的話，調整工具的權限', open('看工具權限', '#/flow/perms'))] }),
  input: (c) => ({ why: c.e.message, steps: [step(c.e.field ? '補上這個欄位' : '檢查這一步的設定，和前一步交過來的內容', toNode(c, '去設定'))] }),
  expr: (c) => ({ why: `${c.e.message}${c.e.ref && !c.e.message.includes(c.e.ref) ? `（用在 {{${c.e.ref}}}）` : ''}`, steps: [step(c.e.ref ? `重新選一次「${c.e.ref}」這個變數` : '檢查算式', toNode(c, '改這一步')), step('不確定有哪些變數可以用時，在編輯器打開變數清單')] }),
  invalid: (c) => ({ why: c.e.message, steps: [step('照說明改好設定', toNode(c, '去設定'))] }),
  url: (c) => ({ why: `網址有問題：${c.e.message}`, steps: [step('檢查網址', c.conn ? toConn(c) : toNode(c))] }),
  unsupported: (c) => ({ why: `這個瀏覽器做不到：${c.e.message}`, steps: [step('換一個瀏覽器或裝置再試'), step('或把這一步換成別的做法', toNode(c))] }),
  refusal: (c) => ({ why: `模型不願意處理這個內容：${c.e.message}`, steps: [step('把提示詞說得更清楚，或換一個模型', toNode(c))] }),
  localonly: () => ({ why: '你設定了「只用這台裝置的模型」，這一步選的模型要連到外面，所以沒有送出去。', steps: [step('換成這台裝置上的模型，或調整設定', open('看模型設定', '#/flow/models'))] }),
  budget: (c) => ({ why: c.e.message, steps: [c.flow && step('覺得值得的話，把上限調高', raise(c, c.e.cap === 'day' ? 'maxCostPerDay' : c.e.cap === 'month' ? 'maxCostPerMonth' : 'maxCostRainbowCoins')), step('把花費高的步驟換成自己的模型或離線的做法，就不用虹幣', toNode(c)), step('看看錢花在哪裡', open('看費用', '#/flow/budget'))] }),
  quota: (c) => (official(c) ? { why: `額度用完了：${c.e.message}`, steps: [step('補充虹幣，或明天再試'), step('先改用自己的模型', toNode(c))] } : { why: `${c.who}的空間或用量滿了，${c.job}還沒有完成。`, steps: [step('清出空間，或換一個地方存', c.conn ? toConn(c, '看連線') : toNode(c)), step('只處理有變動的部分，檔案會小很多')] }),
  code: (c) => ({ why: `你寫的程式${c.e.line ? `在第 ${c.e.line} 行` : ''}出錯了：${c.e.message.replace(/^程式沒有跑完：/, '')}`, steps: [step(c.e.line ? `打開程式，看第 ${c.e.line} 行` : '打開程式檢查', toNode(c, '看程式')), step('用「試跑這一步」拿真的資料試，console.log 的內容會寫在紀錄裡')] }),
  storage: () => ({ why: '這台裝置給芝芝的空間滿了，結果存不進去。', steps: [step('清掉不需要的檔案，或清空垃圾桶', open('看空間', '#/files')), step('把執行紀錄保留的天數改短', open('自動化設定', '#/flow/settings'))] }),
  limit: (c) => ({ why: c.e.message, steps: [step(c.e.loop ? '把其中一條流程改成不再執行回來' : '減少筆數，或把流程拆成兩條', toNode(c))] }),
  emergency: () => ({ why: '緊急停止開著，對外的動作都先停住了，所以這一步沒有執行。', steps: [step('確認沒問題之後，解除緊急停止', open('看 MCP', '#/flow/mcp'))] }),
  ended: (c) => ({ why: `流程自己設定在這裡停下來：${c.e.message}`, steps: [step('不是你要的話，調整前面的條件', toNode(c))] }),
  unknown: (c) => ({ why: `做到「${c.node?.name || '這一步'}」時中斷了，不確定對方有沒有收到。為了避免重複送出，沒有自動重做。`, steps: [step(`先去${c.name || '對方'}那邊看一下有沒有收到`), step('再回來告訴我有沒有送出', open('回答', `#/flow/run/${c.run.id}`))] }),
  stopped: (c) => ({ why: c.run.status === 'cancelled' ? '這次執行是被停下來的，不是失敗。' : c.e.message, steps: [] }),
  tool: (c) => ({ why: c.e.message, steps: [step('檢查這一步的設定', toNode(c))] }),
  internal: (c) => ({ why: c.e.message, steps: [step('重新整理芝芝再試一次', run('重新整理', () => location.reload())), step('還是一樣的話，把執行紀錄匯出來回報', open('看紀錄', `#/flow/run/${c.run.id}`))] })
};

/**
 * 一次沒成功的執行 → { title, why, node, steps, canResume, code, kind }
 * steps：[{ text, action }]，action 是 { label, open:'#/…' } 或 { label, run() }。node 是出錯那一步的 key。
 */
export function diagnose(record) {
  const nodes = record.nodes || {}, bad = Object.keys(nodes).filter((k) => nodes[k].status === 'failed' || nodes[k].status === 'unknown'), key = [record.error?.node, ...bad].find((k) => k && nodes[k]) || record.error?.node || null;
  const inner = key ? parseKey(key) : null, node = inner ? record.flow?.nodes?.find((n) => n.id === inner.id) || null : null, now = store.peek(record.flowId), e = { message: '這次執行沒有完成。', ...record.error, ...nodes[key]?.error };
  const state = nodes[key], unsure = state?.status === 'unknown' || (e.unsure && record.status !== 'timed_out'), code = unsure ? 'unknown' : e.code || (e.status ? String(e.status) : 'internal'), canResume = CAN.has(record.status);
  const c = { e, node, run: record, flow: now && !now.deletedAt ? now : null, ...about(node, e) }, guide = (GUIDE[code] || GUIDE[{ network: 'unreachable', auth: 'auth', notfound: 'notfound', rate: 'rate', server: 'server' }[kindOf(code)]] || GUIDE.tool)(c), own = (e.steps || []).map((text) => step(text));
  const round = inner?.path.length ? `（第 ${inner.path.map((p) => p.index + 1).join('-')} 輪）` : '', steps = [...guide.steps, ...own.filter((s) => !guide.steps.some((g) => g?.text === s.text)).slice(0, 2)].filter(Boolean);
  if (canResume) steps.push(step(node ? `修好之後，從「${node.name}」重新開始，前面做完的不會重做` : '修好之後，再執行一次', run('從這一步重新執行', () => resumeRun(record.id, { from: 'failed' }))));
  const others = bad.length - (nodes[key] ? 1 : 0), when = state?.startedAt ? `${fmtRelDay(dateOf(state.startedAt))} ${timeOf(state.startedAt)}` : '';
  return { title: node ? `「${node.name}」${round}${unsure ? '不確定有沒有送出' : '沒有成功'}` : record.status === 'cancelled' ? '這次執行被停下來了' : '這次執行沒有成功', why: `${guide.why}${others > 0 ? `另外還有 ${others} 步也沒有成功。` : ''}`, node: key, steps, canResume, code, kind: unsure ? 'unknown' : kindOf(code), when, ...(e.status ? { status: e.status } : {}), ...(e.detail ? { detail: e.detail } : {}), ...(code === 'budget' ? { yuan: toYuan(record.cost || 0) } : {}) };
}
