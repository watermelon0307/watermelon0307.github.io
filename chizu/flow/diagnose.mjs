// 看懂錯誤：把一次沒做完的執行翻成「發生什麼、為什麼、可以怎麼修」。
// 每一種錯都有代號（節點丟出來的 code、連線的 ConnectError、HTTP 狀態），這裡只決定怎麼說、按鈕帶去哪裡。
import { store } from '../core/store.mjs';
import { resumeRun } from './runner.mjs';
import { nodeType } from './registry.mjs';
import { isGranted } from './engine/run.mjs';
import { connection } from '../connect/connections.mjs';

const link = (label, open) => ({ label, open });
// 代號 → [標題後半, 為什麼, 步驟]。拿得到的東西：run、n（那一步）、e（錯誤）、edit（打開那一步的網址）
const HOW = {
  permission: ({ e, edit }) => ['沒有權限', '這一步要做的事還沒有經過你允許，所以沒有動手。', [{ text: '看過要允許什麼，再重新執行', action: link('看權限', edit) }], e],
  denied: () => ['被權限設定擋下', '你在權限設定裡關掉了這類動作。', [{ text: '想讓它做，到權限頁改成「可以」或「先問我」', action: link('打開權限', '#/flow/perms') }]],
  input: ({ e, edit }) => ['缺少內容', e.message, [{ text: '打開這一步，補上缺的欄位', action: link('去填', edit) }, { text: '如果用的是前面步驟的結果，看看那一步有沒有真的產生內容' }]],
  expr: ({ e, edit }) => ['變數或算式有錯', e.message, [{ text: '打開這一步，重新選一次變數', action: link('去修改', edit) }]],
  empty: ({ e }) => ['沒有可以處理的內容', e.message, [{ text: '前面的步驟這次沒有拿到東西。常常會這樣的話，在前面加一個「如果」，沒有內容就跳過' }]],
  notfound: ({ e, edit }) => ['找不到指定的東西', e.message, [{ text: '重新選一次', action: link('去選', edit) }]],
  missing: ({ e, edit }) => ['需要的功能不在', e.message, [{ text: '重新選一次，或換成別的步驟', action: link('打開這一步', edit) }, { text: '如果是商店裝的功能，看看是不是關掉了', action: link('打開商店', '#/store') }]],
  timeout: ({ run, n, edit }) => ['花太久了', run.status === 'timed_out' ? `整條流程超過 ${run.flow.limits.timeoutSeconds} 秒的上限。` : '這一步等了很久都沒有結果，可能是對方很慢，或網路不穩。', [{ text: '先再試一次，常常就好了' }, { text: n ? '還是不行，就把這一步的時間上限調長一點' : '還是不行，就把流程的時間上限調長一點', action: link('調整時間', edit) }]],
  budget: ({ e }) => ['到了費用上限', e.message, [{ text: '看看花在哪裡，需要的話調高上限', action: link('費用與預算', '#/flow/budget') }, { text: '不想花虹幣，把 AI 步驟改成「離線整理」' }]],
  quota: ({ e }) => ['額度用完了', e.message || '這個模型的額度用完了。', [{ text: '換一個模型，或等額度恢復', action: link('選模型', '#/flow/models') }]],
  none: ({ e }) => ['沒有可以用的模型', e.message || '還沒有設定 AI 模型。', [{ text: '選一個模型，或改用離線整理', action: link('選模型', '#/flow/models') }]],
  auth: ({ e, conn }) => ['登入憑證沒有通過', conn ? `「${conn.name}」拒絕了現在的登入憑證，可能過期或被改掉了。` : e.message, [{ text: conn ? '重新登入這個連線' : '檢查這一步用的憑證', action: conn ? link('重新登入', '#/flow/connect/' + conn.service) : link('打開憑證', '#/flow/keys') }]],
  forbidden: ({ conn }) => ['對方不准做這件事', `${conn ? `「${conn.name}」` : '對方'}認得你，但這個帳號沒有做這件事的權限。`, [{ text: '到對方的設定裡，把需要的權限打開，再重新連一次', action: link('看連線', '#/flow/connect' + (conn ? '/' + conn.service : '')) }]],
  net: () => ['連不上', '送出請求的時候沒有網路，或對方暫時連不上。', [{ text: '確認有網路，再試一次' }]],
  cors: ({ e }) => ['對方沒有開放網頁連線', e.message || '這個網址不讓網頁直接讀取。', [{ text: '改用連線，或設定自己的轉接', action: link('應用連接', '#/flow/connect') }]],
  busy: () => ['對方現在太忙', '請求太密集，對方要我們晚一點再來。', [{ text: '等幾分鐘再試；常常發生就把執行間隔拉長' }]],
  server: ({ e }) => ['對方出了問題', e.message || '對方的伺服器回報錯誤，不是你的設定有問題。', [{ text: '等一下再試一次' }]],
  code: ({ e, edit }) => ['程式出錯', e.message, [{ text: '打開程式看那一行', action: link('看程式', edit) }]],
  format: ({ e, edit }) => ['格式不對', e.message, [{ text: '檢查這一步收到的內容', action: link('打開這一步', edit) }]],
  subflow: ({ e }) => ['另一條流程沒有成功', e.message, [{ text: '先看那條流程出了什麼問題', action: link('看執行紀錄', '#/flow/runs') }]],
  approval_timeout: ({ e }) => ['沒有等到你確認', e.message, [{ text: '重新執行，會再問你一次' }, { text: '常常來不及看，就把等待時間拉長' }]],
  closed: ({ e }) => ['芝芝中途被關掉', e.message, [{ text: '自動化要芝芝開著才跑得完；打開之後可以從這裡接著做' }]],
  stopped: ({ e }) => ['流程自己停下來', e.message, []]
};
HOW.offline = HOW.unreachable = HOW.net; HOW.model = HOW.limit = HOW.none; HOW.setup = HOW.unsupported = HOW.missing; HOW.url = HOW.bad = HOW.input; HOW.tool = HOW.server; HOW.rate = HOW.busy;
const BY_STATUS = (s) => (s === 401 ? 'auth' : s === 403 ? 'forbidden' : s === 404 || s === 410 ? 'notfound' : s === 408 || s === 504 ? 'timeout' : s === 429 ? 'busy' : s >= 500 ? 'server' : null);

/** 一次執行 → { title, why, node, name, steps:[{ text, action:{ label, open } | { label, run } }], canResume, unsure, code, detail } */
export function diagnose(run) {
  const key = run.error?.node || Object.keys(run.nodes || {}).find((k) => run.nodes[k].status === 'failed') || null, id = key?.split('.').pop(), n = run.flow?.nodes?.find((x) => x.id === id) || null, state = key ? run.nodes?.[key] : null, e = { message: '這次執行沒有完成。', ...run.error, ...state?.error }, done = Object.values(run.nodes || {}).filter((x) => x.status === 'done').length;
  const code = HOW[e.code] ? e.code : BY_STATUS(e.status) || (nodeType(n?.type) || !n ? null : 'missing'), edit = run.flowId && store.has(run.flowId) ? `#/flow/edit/${run.flowId}${n ? `?node=${n.id}` : ''}` : '#/flow/list', conn = n?.params?.connection ? connection(n.params.connection) : null, name = n?.name || '';
  const [what, why, steps] = code ? HOW[code]({ run, n, e, edit, conn }) : ['沒有成功', e.message, (e.steps || []).map((text) => ({ text }))], unsure = Object.values(run.nodes || {}).some((x) => x.unknown || x.status === 'unknown'), canResume = ['failed', 'timed_out', 'partial', 'cancelled'].includes(run.status);
  const all = [...steps.filter(Boolean)]; if (e.steps?.length && code && !steps.some((s) => s.action)) for (const text of e.steps) all.push({ text });
  if (code === 'permission' && e.perms?.every?.((p) => isGranted(store.peek(run.flowId)?.granted || [], p))) all.length = 0;
  if (unsure) all.unshift({ text: `先到對方那邊看「${name}」有沒有真的送出去。有的話就不用重做這一步，免得送兩次` });
  if (canResume) all.push({ text: done ? `修好之後接著跑，做好的 ${done} 步不會重做` : '修好之後重新執行', action: { label: done ? '從這裡接著跑' : '重新執行', run: () => resumeRun(run.id, { from: 'failed', confirmUnknown: unsure }) } });
  return { title: name ? `「${name}」${what}` : `這次執行${what}`, why, node: key, name, steps: all, canResume, unsure, code: code || e.code || 'unknown', status: e.status || 0, detail: e.detail || '' };
}
