// 工作室各頁共用：流程圖示、狀態、時間的寫法、開關與執行（先檢查、先問權限）、流程的選單。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { today, dateOf, timeOf, fmtRelDay, toDate, WEEK } from '../../core/time.mjs';
import { Btn, Icon, Tile, dialog, confirm, prompt, toast, menu, cx, download, copyText, loadCSS } from '../../core/ui.mjs';
import { stateInfo, MODES, validate, neededPermissions, permOf, triggerType, describeTrigger, nextRuns, runFlow, setEnabled, listRuns, runsSig, toJSON, bumpVersion, normalize, onScreen } from '../../flow/index.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { start } from './live.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);

// ---------- 流程的樣子 ----------
// 分類（第一個標籤）決定圖示底色，同一類永遠同一色；沒分類的用中性底
const KNOWN = { 生活管理: 'cheese', 資料同步: 'sea', 知識管理: 'matcha', 影音創作: 'strawberry', 學習計畫: 'taro', 開發: 'gray', 工作: 'sea', 學習: 'taro', 創作: 'strawberry', 資料: 'sea', 生活: 'cheese' };
const TONES = ['matcha', 'sea', 'taro', 'strawberry', 'caramel', 'cocoa', 'cheese'];
const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);
export const groupName = (flow) => flow?.tags?.[0] || '';
export const toneOf = (flow) => { const g = groupName(flow); return g ? KNOWN[g] || TONES[hash(g) % TONES.length] : null; };
export const flowIcon = (flow) => flow?.icon || triggerType(flow?.trigger?.type)?.icon || 'workflow';
export const FlowIcon = ({ flow, size = 40 }) => html`<${Tile} n=${flowIcon(flow)} tone=${toneOf(flow)} size=${size} />`;
export const modeInfo = (id) => MODES.find((m) => m.id === id) || MODES[1];
export const flows = () => store.all('flow', { archived: false });
export const flowOf = (run) => store.peek(run.flowId) || run.flow || { title: run.name, trigger: run.trigger, nodes: [] };

// 舊紀錄、別人給的檔案不一定每個欄位都有；要排順序、畫圖之前先補齊
const filled = new WeakMap();
export function whole(flow) { if (!flow || filled.has(flow)) return filled.get(flow) || flow; const f = normalize(flow); filled.set(flow, f); return f; }
// 狀態：圖示加文字，不只靠顏色
export const State = ({ s, label, class: c }) => { const i = stateInfo(s); return html`<span class=${cx('fs-st t-' + i.tone, 's-' + i.id, c)}><${Icon} n=${i.icon} />${label ?? i.name}</span>`; };

// ---------- 時間的寫法 ----------
export function fmtMs(ms) {
  if (ms == null) return '';
  const s = ms / 1000;
  if (s < 10) return `${s < 0.1 ? '0.1' : s.toFixed(1)} 秒`;
  if (s < 60) return `${Math.round(s)} 秒`;
  const m = Math.floor(s / 60), rest = Math.round(s % 60);
  return m < 60 ? `${m} 分${rest ? ` ${rest} 秒` : '鐘'}` : `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}`;
}
export const clock = (iso) => { const d = toDate(iso); return d ? [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':') : ''; };
export const dayAt = (iso) => (dateOf(iso) === today() ? timeOf(iso) : `${fmtRelDay(iso)} ${timeOf(iso)}`);
export const dayTitle = (date) => { const d = toDate(date), rel = fmtRelDay(date), full = `${d.getMonth() + 1}月${d.getDate()}日・星期${WEEK[d.getDay()]}`; return /^(今天|昨天|前天)$/.test(rel) ? [rel, full] : [full, '']; };
export const coinText = (n) => `${Math.round(n || 0).toLocaleString('zh-TW')} 虹幣`;
export const yuan = (n) => { const y = (n || 0) / 500; return `¥${y >= 100 ? Math.round(y).toLocaleString('zh-TW') : y >= 1 || y === 0 ? y.toFixed(2).replace(/\.?0+$/, '') : y.toFixed(3).replace(/0+$/, '')}`; };

// ---------- 什麼時候會跑 ----------
export const triggerText = (flow) => { try { return describeTrigger(flow.trigger); } catch { return triggerType(flow.trigger?.type)?.name || '手動'; } };
const cache = new Map();                                                           // 算下次時間不便宜，同一分鐘內同一條流程只算一次
export function upcoming(flow, count = 1) {
  const key = `${flow.id}|${flow.version}|${flow.updatedAt}|${count}|${Math.floor(Date.now() / 60000)}`;
  if (cache.has(key)) return cache.get(key);
  let list = []; try { list = nextRuns(flow, { count }) || []; } catch { /* 觸發器還沒設定完 */ }
  if (cache.size > 400) cache.clear();
  cache.set(key, list); return list;
}
export function nextText(flow) {
  if (!flow.enabled) return flow.executionMode === 'manual' || flow.trigger.type === 'manual' ? '需要時按一下' : '已暫停';
  if (flow.trigger.type === 'manual') return '需要時按一下';
  const at = upcoming(flow)[0];
  return at ? dayAt(at) : triggerType(flow.trigger.type)?.outputs?.length || !flow.trigger.cron ? '等待觸發' : '不會再執行';
}

// ---------- 開關與執行 ----------
// 還沒允許的權限：一次列出是哪幾步要用、會做到什麼程度
export function missingPerms(raw) {
  const flow = whole(raw);
  return neededPermissions(flow).filter((p) => !(flow.granted || []).includes(p)).map((id) => ({ ...permInfo(id), steps: flow.nodes.filter((n) => !n.off && permOf(n).includes(id)).map((n) => n.name) }));
}
const RISK = { read: 0, create: 1, update: 2, share: 3, external: 3, delete: 4 };
const PermAsk = ({ flow, list, close, ok }) => html`<div class="fs-perm"><p>${`「${flow.title}」會用到下面這些。只在這條流程裡有效，之後可以在「權限」收回。`}</p>
  <ul>${list.slice().sort((a, b) => RISK[b.level] - RISK[a.level]).map((p) => html`<li key=${p.id}><${Icon} n=${p.icon} /><span><b>${p.name}</b><small>${p.desc}${p.steps.length ? `（${p.steps.join('、')}）` : ''}</small></span><em class=${cx('fs-lv', RISK[p.level] > 2 && 'is-out')}>${p.levelName}</em></li>`)}</ul>
  <footer><${Btn} onClick=${() => close(false)}>先不要</${Btn}><${Btn} kind="primary" onClick=${() => close(true)}>${ok}</${Btn}></footer></div>`;
export async function askPerms(flow, ok = '允許') {
  const list = missingPerms(flow); if (!list.length) return true;
  const yes = await dialog(({ close }) => html`<${PermAsk} flow=${flow} list=${list} close=${close} ok=${ok} />`, { title: '需要你的允許', icon: 'shield-check' }).done;
  if (!yes) return false;
  store.update(flow.id, { granted: [...new Set([...(flow.granted || []), ...list.map((p) => p.id)])], permissions: neededPermissions(whole(flow)) }, { label: `允許「${flow.title}」的權限` });
  return true;
}
// 程式自己的錯誤是英文，也幫不上忙：記到主控台，畫面說人話
const oops = (e, action) => { const inner = e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError; if (inner) console.error(e); toast(inner ? '出了點問題，沒有開始執行。重新整理頁面再試一次，還是不行就到編輯器看看這條流程。' : e.message || String(e), { tone: 'bad', action }); };
// 有設定沒填完就不能跑：說出第一個問題，並帶去修
function firstError(raw, pane) {
  const flow = whole(raw), bad = validate(flow).find((x) => x.level === 'error'); if (!bad) return false;
  const where = flow.nodes.find((n) => n.id === bad.node)?.name;
  oops({ message: `${where ? `「${where}」` : ''}${bad.text}` }, { label: '去設定', run: () => pane.go(`#/flow/edit/${flow.id}${bad.node ? '?node=' + bad.node : ''}`) });
  return true;
}
export async function turn(flow, on, pane) {
  try {
    await start();
    if (on && (firstError(flow, pane) || !(await askPerms(flow, '允許並啟用')))) return false;
    await setEnabled(flow.id, on);
    const at = on && upcoming(store.peek(flow.id))[0];
    toast(on ? `已啟用「${flow.title}」${at ? `，下次 ${dayAt(at)}` : ''}` : `已暫停「${flow.title}」`, { tone: on ? 'ok' : undefined, icon: on ? undefined : 'pause' });
    return true;
  } catch (e) { oops(e); return false; }
}
// mode：live 真的做；draft 預覽，不動到任何資料。open：開始後打開執行面板
// 紀錄裡的觸發內容太長會截短。拿截短的重跑，等於把殘缺的內容寫進筆記，所以先找完整的那一份
const isCut = (v) => /…（共 [\d,]+ 字）|…還有 \d+ 筆|（內容太大，沒有存進紀錄）|•••/.test(JSON.stringify(v ?? null));
async function sameData(run) {
  const { type, data } = run.trigger || {}; if (!type || /^(manual|schedule|once|cron|interval)/.test(type)) return undefined;   // 按下去的、到點的：用現在的時間
  const kept = await import('../../flow/engine/keep.mjs').then((m) => m.readOuts(run.id)).then((l) => l.get('$trigger')?.out).catch(() => null);
  if (!kept && isCut(data)) throw new Error('那次觸發的內容太長，紀錄裡只留了一部分，不能照原樣重跑。請回到原本的地方再觸發一次。');
  return kept || data || undefined;
}
/** like：照這一次的觸發內容再跑一遍 */
export async function launch(flow, pane, { mode = 'live', open = true, data, like } = {}) {
  try {
    await start();
    if (firstError(flow, pane)) return null;
    if (mode === 'live' && !(await askPerms(flow, '允許並執行'))) return null;
    const r = await runFlow(flow.id, { mode, source: 'manual', data: like ? await sameData(like) : data });
    if (open) pane.go('#/flow/run/' + r.id);
    return r;
  } catch (e) { oops(e); return null; }
}

// ---------- 流程的選單 ----------
export const fileName = (flow) => `${(flow.title || '自動化').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 60) || '自動化'}.flow.json`;
export const saveFile = (flow) => download(JSON.stringify(toJSON(flow), null, 2), fileName(flow), 'application/json');
export function copyFlow(flow) {
  const { id, createdAt, updatedAt, lastRun, sample, pinned, rev, ...rest } = structuredClone(flow);
  return store.create('flow', { ...rest, title: `${flow.title}（副本）`, enabled: false, granted: [], version: '1.0.0', lastRun: null }, { label: `複製「${flow.title}」` });
}
export async function dropFlows(list) {
  const one = list.length === 1, on = list.filter((f) => f.enabled).length;
  if (!(await confirm({ title: one ? `刪除「${list[0].title}」？` : `刪除 ${list.length} 條流程？`, text: `會移到垃圾桶，30 天內可以放回來${on ? '；放回來之後要重新啟用' : ''}。執行紀錄會留著。`, ok: '刪除', danger: true, icon: 'trash-2' }))) return false;
  for (const f of list) if (f.enabled) await setEnabled(f.id, false).catch(() => {});
  store.remove(list.map((f) => f.id), { label: one ? `刪除「${list[0].title}」` : `刪除 ${list.length} 條流程` });
  toast(one ? `「${list[0].title}」已移到垃圾桶` : `${list.length} 條流程已移到垃圾桶`, { undo: true });
  return true;
}
export const quickIds = () => settings.get('flow.quick.list', null);
/** 快捷面板放哪幾顆：自己排過就照自己的；沒排過先放手動的，再照建立的順序。位置要固定，不能按一下就換位子 */
export function quickFlows() {
  const all = flows(), ids = quickIds(), hand = (f) => +(f.trigger?.type === 'manual' || f.executionMode === 'manual');
  if (ids) return ids.map((id) => all.find((f) => f.id === id)).filter(Boolean);
  return all.slice().sort((a, b) => hand(b) - hand(a) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id))).slice(0, 6);
}
export function setQuick(id, on) {
  const cur = settings.peek('flow.quick.list', null) || quickFlows().map((f) => f.id); settings.set('flow.quick.list', on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id));
  toast(on ? '已放進快捷面板' : '已從快捷面板拿掉', on ? { action: { label: '看看', run: () => go('#/flow/quick') } } : {});
}
export const flowMenu = (flow, pane) => [
  { label: '立即執行', icon: 'play', run: () => launch(flow, pane) },
  { label: '執行預覽', icon: 'eye', hint: '不會動到任何資料', run: () => launch(flow, pane, { mode: 'draft' }) }, '-',
  { label: '編輯', icon: 'workflow', run: () => pane.go('#/flow/edit/' + flow.id) },
  { label: '執行紀錄', icon: 'history', run: () => pane.go('#/flow/runs?flow=' + flow.id) },
  { label: '版本歷史', icon: 'git-branch', run: () => pane.go('#/flow/versions/' + flow.id) },
  { label: '分享', icon: 'share-2', run: () => pane.go('#/flow/share/' + flow.id) }, '-',
  { label: '改名', icon: 'pencil', run: async () => { const n = await prompt({ title: '改名', value: flow.title }); if (n?.trim()) store.update(flow.id, { title: n.trim() }, { label: '改名' }); } },
  quickFlows().some((f) => f.id === flow.id) ? { label: '從快捷面板拿掉', icon: 'pin', run: () => setQuick(flow.id, false) } : { label: '放進快捷面板', icon: 'pin', run: () => setQuick(flow.id, true) },
  { label: '複製一份', icon: 'copy', run: () => { const n = copyFlow(flow); toast(`已複製成「${n.title}」，先停用著`, { undo: true }); } },
  { label: '刪除', icon: 'trash-2', danger: true, run: () => dropFlows([flow]) }
];
export const openMenu = (e, flow, pane) => menu(e, flowMenu(flow, pane), { title: flow.title });

// ---------- 執行紀錄 ----------
export const SOURCES = { schedule: ['排程', 'calendar-clock'], event: ['事件', 'zap'], manual: ['手動', 'pointer'], retry: ['重試', 'rotate-cw'], ai: ['芝芝', 'sparkles'], subflow: ['其他流程', 'workflow'] };
// 讀紀錄：有新的執行就自己重讀；讀的時候保留上一次的畫面
export function useRuns(query, deps = []) {
  const n = runsSig.value, [s, set] = useState({ list: null, error: null });
  useEffect(() => { let live = true; Promise.resolve().then(() => listRuns(query)).then((list) => live && set({ list, error: null }), (error) => live && set((o) => ({ ...o, error }))); return () => { live = false; }; }, [n, ...deps]);
  return [s.list, s.error];
}
// 執行中每一步都會存一次紀錄；要重算整頁的地方用這個，最多每 0.8 秒動一次
export function useSoon(ms = 800) {
  const n = runsSig.value, [v, set] = useState(n), at = useRef(0);
  useEffect(() => { if (n === v) return; const wait = Math.max(0, ms - (Date.now() - at.current)), t = setTimeout(() => { at.current = Date.now(); set(runsSig.peek()); }, wait); return () => clearTimeout(t); }, [n, v]);
  return v;
}
export const useLater = (fn, deps) => { const [v, set] = useState(null); useEffect(() => { let live = true; Promise.resolve().then(fn).then((x) => live && set(x), (e) => { console.warn(e); }); return () => { live = false; }; }, deps); return v; };
/** 這幾次執行的進度正擺在畫面上：引擎就不用再跳提示蓋住它 */
export const useOnScreen = (ids) => useEffect(() => { const offs = ids.filter(Boolean).map(onScreen); return () => offs.forEach((off) => off()); }, [ids.join()]);
export const nextVersion = (flow) => bumpVersion(flow.version, 'patch');
export { copyText };
