// 編輯器的狀態：流程、改動與復原、選到什麼、開了哪些面板、看著哪一次執行。每個面板都拿同一個 session，不各自存一份。
import { signal, computed, effect, batch } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { newId } from '../../../core/id.mjs';
import { toast } from '../../../core/ui.mjs';
import {
  TRIGGER, normalize, validate, neededPermissions, addNode, removeNodes, duplicateNodes, setNode, isContainer, nodeType, triggerType, defaultsOf, connect, disconnect, depStr, parseDep,
  live, listRuns, getRun, runsSig, testNode, saveVersion, whyNot, fromJSON, rewriteRefs, freeId, stateInfo, followSteps
} from '../../../flow/index.mjs';
import { settle, seated, arranged, tailOf, moveHome, mainPort, NOTE } from './doc.mjs';
import { statesOf } from '../node-card.mjs';
import { ended } from '../live.mjs';

// 復原只管流程的內容：開關、允許過的權限、執行紀錄、版本號不會跟著倒退
const KEEP = new Set(['id', 'kind', 'createdAt', 'updatedAt', 'deletedAt', 'enabled', 'granted', 'lastRun', 'version', 'pinned', 'archived']);
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] === undefined ? null : o[k]]));
const MERGE_MS = 1600, HISTORY = 200;

export function createSession(id) {
  // ---------- 流程 ----------
  let seen = new WeakMap();                                                          // 沒改到的節點沿用同一份，畫面才知道哪些不用重畫
  const flow = computed(() => {
    const raw = store.get(id); if (!raw || raw.kind !== 'flow') return null; const f = normalize(raw), from = new Map((raw.nodes || []).filter(Boolean).map((n) => [n.id, n]));
    f.nodes = f.nodes.map((n) => { const r = from.get(n.id), old = r && seen.get(r); if (old && String(old.dependsOn) === String(n.dependsOn) && old.parent === n.parent) return old; if (r) seen.set(r, n); seen.set(n, n); return n; }); return f;
  });
  const past = signal([]), future = signal([]), touched = signal(false);
  const write = (patch, label) => store.update(id, patch, { undo: false, label });
  /** fn(流程) → 新流程。merge：連續打字算同一步。place:false 不動其他節點的位置 */
  function edit(label, fn, { merge = null, place = true } = {}) {
    const before = flow.peek(); if (!before) return false; let after = fn(before); if (!after || after === before) return false; if (place) after = settle(before, after);
    const need = neededPermissions(after); if (String(need) !== String(before.permissions)) after = { ...after, permissions: need }; after = followSteps(after);   // 沒有人挑過執行方式的：步驟換了就重新看
    const keys = Object.keys(after).filter((k) => !KEEP.has(k) && after[k] !== before[k]); if (!keys.length) return false;
    const step = { label, before: pick(before, keys), after: pick(after, keys), merge, at: Date.now() }, last = past.peek().at(-1);
    batch(() => {
      if (merge && last?.merge === merge && step.at - last.at < MERGE_MS && !future.peek().length) past.value = [...past.peek().slice(0, -1), { ...last, after: { ...last.after, ...step.after }, before: { ...step.before, ...last.before }, at: step.at }];
      else past.value = [...past.peek(), step].slice(-HISTORY);
      future.value = []; touched.value = true; write(step.after, label);
    });
    return true;
  }
  function travel(from, to, side) {
    const list = from.peek(), step = list.at(-1); if (!step) { toast(side === 'before' ? '沒有可以復原的了' : '沒有可以重做的了'); return; }
    batch(() => { from.value = list.slice(0, -1); to.value = [...to.peek(), { ...step, merge: null }]; write(step[side], step.label); touched.value = true; });
    const f = flow.peek(), alive = new Set([TRIGGER, ...f.nodes.map((n) => n.id), ...f.notes.map((n) => n.id)]); sel.value = sel.peek().filter((x) => alive.has(x));
  }
  const undo = () => travel(past, future, 'before'), redo = () => travel(future, past, 'after');

  // ---------- 選取與面板 ----------
  const sel = signal([]), line = signal(null), side = signal(settings.peek('flow.edit.side', true)), tab = signal('props'), dock = signal(false), lib = signal(null), sheet = signal(null), field = signal(null), hand = signal(false), pin = signal(false), ui = { small: false };
  const node = (x) => (x === TRIGGER ? TRIGGER : flow.peek()?.nodes.find((n) => n.id === x) || null);
  const one = computed(() => { const list = sel.value, f = flow.value; return f && list.length === 1 && (list[0] === TRIGGER || f.nodes.some((n) => n.id === list[0])) ? list[0] : null; });
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const choose = (ids, { open = false } = {}) => batch(() => { if (!same(ids, sel.peek())) sel.value = ids; if (ids.length) line.value = null; if (open && ids.length) { tab.value = 'props'; if (ui.small) sheet.value = 'props'; else setSide(true); } });
  const setSide = (on) => { side.value = on; settings.set('flow.edit.side', on); };
  const looks = new Set();                                                           // 「帶我去看」：畫布移鏡頭、步驟清單捲過去
  const show = (x, { open = true, at = null } = {}) => { if (!x) return; choose([x], { open }); field.value = at ? { id: x, field: at, t: Date.now() } : null; for (const fn of looks) fn(x); };

  // ---------- 改流程的動作（畫布、步驟清單、鍵盤都用同一套） ----------
  const quietly = (fn) => { try { return fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
  /** where：{ edge } 插進一條線｜{ after, port } 接在某一步後面｜{ before } 放在某一步前面｜{ parent } 迴圈裡的最後｜{ x, y } 指定位置 */
  function add(type, where = {}, { name, params, open = true } = {}) {
    let made = null; const { x = null, y = null } = where;
    quietly(() => edit(`加入「${name || nodeType(type)?.name || type}」`, (f) => {
      const common = { params, name, x, y }; let r;
      if (where.edge) r = intoEdge(f, type, where.edge, common);
      else if (where.before) r = addNode(f, type, { before: where.before, ...common });
      else if (where.after && where.after !== TRIGGER) r = addNode(f, type, { after: where.after, port: where.port || mainPort(f.nodes.find((n) => n.id === where.after)), insert: where.insert !== false, ...common });
      else if (where.after) r = addNode(f, type, { after: TRIGGER, insert: where.insert !== false, ...common });
      else { const home = where.parent || null, tail = tailOf(f, home); r = tail ? addNode(f, type, { after: tail.id, port: mainPort(tail), insert: false, ...common }) : addNode(f, type, { parent: home, ...common }); }
      made = r.id; return r.flow;
    }, { place: x === null }));
    if (made) { recent(type); choose([made], { open }); for (const fn of looks) fn(made, { fresh: true }); }
    return made;
  }
  function intoEdge(f, type, e, common) {
    const start = e.from === TRIGGER || e.port === 'body', r = addNode(f, type, { ...(start ? { parent: e.port === 'body' ? e.from : null } : { after: e.from, port: e.port, insert: false }), ...common }), me = depStr(r.id, mainPort(r.flow.nodes.find((n) => n.id === r.id)));
    const dep = e.id.slice(0, -e.to.length - 1), nodes = r.flow.nodes.map((n) => (n.id !== e.to ? n : { ...n, dependsOn: start ? [me] : n.dependsOn.map((d) => (d === dep ? me : d)) }));
    return { id: r.id, flow: { ...r.flow, nodes } };
  }
  const recent = (type) => settings.set('flow.edit.recent', [type, ...settings.peek('flow.edit.recent', []).filter((t) => t !== type)].slice(0, 8));
  const names = (ids) => { const f = flow.peek(), list = f.nodes.filter((n) => ids.includes(n.id)); return list.length === 1 ? `「${list[0].name}」` : `${ids.length} 個`; };
  function remove(ids = sel.peek()) {
    if (ids.includes(TRIGGER)) { toast('觸發器是起點，不能刪除；想換一種，點它一下就能改。'); ids = ids.filter((x) => x !== TRIGGER); }
    if (!ids.length) return; const f = flow.peek(), inside = f.nodes.filter((n) => ids.includes(n.id) && isContainer(n)).reduce((k, n) => k + f.nodes.filter((x) => x.parent === n.id && !ids.includes(x.id)).length, 0);
    const label = `刪除${names(ids)}`; edit(label, (x) => ({ ...removeNodes(x, ids), notes: x.notes.filter((n) => !ids.includes(n.id)), groups: (x.groups || []).filter((g) => !ids.includes(g.id)) })); choose([]);
    toast(`已${label}${inside ? `，連同裡面的 ${inside} 步` : ''}`, { action: { label: '復原', run: undo } });
  }
  function duplicate(ids = sel.peek()) { let made = []; const list = ids.filter((x) => x !== TRIGGER); if (!list.length) return; edit(`複製${names(list)}`, (f) => { const r = duplicateNodes(f, list), tops = new Set(list); made = [...r.map].filter(([a]) => tops.has(a)).map(([, b]) => b); const back = new Map([...r.map].map(([a, b]) => [b, a])); return { ...r.flow, nodes: r.flow.nodes.map((n) => { const src = back.get(n.id) && f.nodes.find((x) => x.id === back.get(n.id)); return src && !n.dependsOn.length && src.dependsOn.length ? { ...n, dependsOn: src.dependsOn.slice() } : n; }) }; }); choose(made); return made; }
  const toggleOff = (ids = sel.peek()) => { const f = flow.peek(), list = f.nodes.filter((n) => ids.includes(n.id)), off = list.some((n) => !n.off); if (list.length) edit(off ? `停用${names(ids)}` : `啟用${names(ids)}`, (x) => ({ ...x, nodes: x.nodes.map((n) => (ids.includes(n.id) ? { ...n, off } : n)) })); };
  const set = (x, patch, label = '修改設定', merge = null) => edit(label, (f) => setNode(f, x, typeof patch === 'function' ? patch(x === TRIGGER ? f.trigger : f.nodes.find((n) => n.id === x)) : patch), { merge });
  const setParam = (x, key, value, label) => set(x, x === TRIGGER ? { [key]: value } : (n) => ({ params: { ...n.params, [key]: value } }), label || '修改設定', `${x}.${key}`);
  const setTrigger = (type) => { const d = triggerType(type); if (!d) return; edit(`觸發方式改成「${d.name}」`, (f) => ({ ...f, trigger: { ...defaultsOf(d), type, x: f.trigger.x, y: f.trigger.y, group: f.trigger.group, guard: f.trigger.guard } })); };
  const link = (from, port, to) => quietly(() => { const why = whyNot(flow.peek(), from, port, to); if (why) throw new Error(why); return edit('接線', (f) => connect(f, from, port, to)); });
  const unlink = (e) => { if (e.from === TRIGGER || e.port === 'body') { toast('沒有接在別人後面的步驟，一律從起點開始。想改順序，把線接到別的步驟就好。'); return; } edit('拿掉連線', (f) => disconnect(f, e.from, e.port, e.to)); };
  const move = (ids, home) => edit(home ? '移進迴圈' : '移出迴圈', (f) => moveHome(f, ids, home));
  const addNote = (at) => { const n = { id: newId('n'), x: Math.round(at.x - NOTE.w / 2), y: Math.round(at.y - NOTE.h / 2), ...NOTE, text: '' }; edit('加便條', (f) => ({ ...f, notes: [...f.notes, n] })); return n.id; };
  /** 貼上別的地方複製來的流程檔內容：整條接在最後面，代號重複的自動改 */
  function pasteFlow(text) {
    const { flow: other, warnings } = fromJSON(text); let made = [];
    edit(`貼上「${other.title}」的步驟`, (f) => {
      const map = new Map(), used = { nodes: [...f.nodes] }; for (const n of other.nodes) { const to = freeId(used, n.type); map.set(n.id, to); used.nodes.push({ id: to }); }
      const tail = tailOf(f), nodes = other.nodes.map((n) => { const r = rewriteRefs(n, map), dependsOn = n.dependsOn.map((d) => { const p = parseDep(d); return depStr(map.get(p.id), p.port); }); return { ...r, id: map.get(n.id), parent: map.get(n.parent) || null, dependsOn: dependsOn.length || n.parent || !tail ? dependsOn : [depStr(tail.id, mainPort(tail))], x: null, y: null }; });
      made = nodes.filter((n) => !n.parent).map((n) => n.id); return { ...f, nodes: [...f.nodes, ...nodes], variables: [...f.variables, ...other.variables.filter((v) => !f.variables.some((x) => x.name === v.name))] };
    });
    choose(made); toast(`已貼上 ${other.nodes.length} 步${warnings.length ? `。${warnings[0]}` : ''}`, { tone: warnings.length ? 'warn' : undefined, action: { label: '復原', run: undo } });
  }
  const tidy = () => { if (!edit('自動排列', (f) => { const g = arranged(f); return g.nodes.every((n, i) => n.x === f.nodes[i].x && n.y === f.nodes[i].y) ? f : g; }, { place: false })) toast('已經排好了'); };

  // ---------- 檢查 ----------
  const issues = signal([]); let wait = 0;
  const check = () => { const f = flow.peek(); if (f) { try { issues.value = validate(f).map((x, i) => ({ ...x, key: `${x.node}|${x.text}|${i}` })); } catch (e) { console.error('檢查流程時出錯', e); issues.value = []; } } };
  const issueOf = computed(() => { const m = new Map(); for (const x of issues.value) if (x.node && (!m.has(x.node) || (x.level === 'error' && m.get(x.node).level !== 'error'))) m.set(x.node, x); return m; });

  // ---------- 執行 ----------
  const runId = signal(null), kept = signal(null), runs = signal([]), tests = signal(new Map());
  const run = computed(() => { const s = runId.value && live.value.get(runId.value); return s ? s.value : kept.value && kept.value.id === runId.value ? kept.value : null; });
  const states = computed(() => (run.value ? statesOf(run.value) : {}));
  const active = computed(() => !!run.value && !ended(run.value));
  /** 這一步最近一次的結果：剛剛單獨測的優先，再來是現在看著的那次執行 */
  const resultOf = (x) => { const t = tests.value.get(x), r = states.value[x]; return t && (!r || !run.value || Date.parse(t.at) >= (Date.parse(run.value.startedAt) || 0)) ? t : r?.status && r.status !== 'idle' ? { ...r, runId: run.value.id } : t || null; };
  const watch = (x) => { runId.value = x; if (x && !live.peek().has(x)) getRun(x).then((r) => { if (runId.peek() === x) kept.value = r; }, () => {}); };
  const reload = () => listRuns({ flowId: id, limit: 30 }).then((l) => { runs.value = l.filter((r) => r.mode !== 'test'); }, () => {});
  async function test(x) {
    const n = node(x); if (!n) return null; if (n !== TRIGGER) tests.value = new Map(tests.peek()).set(x, { ...tests.peek().get(x), status: 'running' });
    try {
      const r = await testNode(flow.peek(), x, {}), s = statesOf(r)[x]; const got = { ...(s || { status: 'failed', error: r.error }), at: r.startedAt, test: true, log: r.log }; tests.value = new Map(tests.peek()).set(x, got); return got;
    } catch (e) { const got = { status: 'failed', error: { message: e.message }, at: new Date().toISOString(), test: true }; tests.value = new Map(tests.peek()).set(x, got); return got; }
  }

  const off = [
    effect(() => { flow.value; clearTimeout(wait); wait = setTimeout(check, 140); }),
    // 別處開始跑這條流程時，自動跟過去看
    effect(() => { for (const [rid, s] of live.value) { const r = s.peek(); if (r.flowId === id && r.mode !== 'test' && !ended(r) && runId.peek() !== rid) { batch(() => { runId.value = rid; dock.value = true; }); } } }),
    effect(() => { runsSig.value; clearTimeout(reload.t); reload.t = setTimeout(reload, 200); }),
    effect(() => { const r = run.value; if (r && ended(r)) kept.value = r; })
  ];
  const f0 = flow.peek(); if (f0) { const f = seated(f0); if (f !== f0) store.update(id, { nodes: f.nodes, trigger: f.trigger }, { undo: false, keepTime: true, label: '排好位置' }); }
  check(); reload();

  const session = {
    id, flow, edit, undo, redo, past, future, touched, sel, line, one, node, choose, show, looks, field, side, setSide, tab, dock, lib, sheet, hand, pin, ui, issues, issueOf, check,
    add, remove, duplicate, toggleOff, set, setParam, setTrigger, link, unlink, move, addNote, pasteFlow, tidy, recent, canvas: null,
    runId, run, runs, states, active, watch, tests, resultOf, test, reload, stateInfo,
    async keepVersion(note = '') { const v = await saveVersion(id, note); touched.value = false; return v; },
    dispose() { clearTimeout(wait); clearTimeout(reload.t); off.forEach((fn) => fn()); if (touched.peek() && store.peek(id)) saveVersion(id).catch(() => {}); }
  };
  return session;
}
