// 外掛執行環境的這一半：開一個隔離的框，把外掛的程式放進去，之後都用訊息往來。當掉、卡住、亂送訊息時只關掉那一個，芝芝不受影響。
//
//   const s = openSession({ name, code, config, api, onLog, onDown });
//   const view = await s.open('widget', 'week', { size, cfg }, { paint(tree), error(err), cfg(patch), update(patch) });
//   view.event(名稱, 值)　view.set({ size })　view.tick()　view.fresh()　view.close()　view.every　view.watch
//   await s.call('exporter', 'opml', [note])　s.close()
//
// api(op, args) 由 api.mjs 給，每一次都檢查權限。錯誤都是 ExtError：message 是白話，line 是程式第幾行。
import { openFrame } from '../core/sandbox.mjs';
import { inside } from './inside.mjs';

const HEAD = 'self.__ext = async (chizu, ui, console) => { "use strict";\n', TAIL = '\n};\n';   // HEAD 佔一行，回報行數時要扣掉
const BEAT = 2500, STUCK = 5000, FLOOD = 4000;

export class ExtError extends Error { constructor(message, { line = null, column = null, kind = 'runtime', detail = '' } = {}) { super(message); this.name = 'ExtError'; Object.assign(this, { line, column, kind, detail }); } }

const clean = (m) => String(m || '').replace(/^Uncaught\s+/, '').replace(/^(?:\w*Error): /, '');
function sayWhy(kind, message, line) {
  const at = line ? `第 ${line} 行` : '', m = clean(message), missing = /^(\S+) is not defined/.exec(m)?.[1] || /Can't find variable: (\S+)/.exec(m)?.[1];
  if (kind === 'syntax') return `${at}的寫法有錯：${/unexpected end|missing [)}\]]/i.test(m) ? '少了括號或引號' : /import|export/.test(m) ? '這裡不能用 import 和 export，全部寫在同一個檔案' : m}`;
  if (/^(?:document|window|localStorage|indexedDB|parent|alert)$/.test(missing || '')) return `${at}用到 ${missing}，外掛碰不到頁面和儲存空間。要存東西用 chizu.store`;
  if (/^(?:fetch|XMLHttpRequest|WebSocket)$/.test(missing || '') || /NetworkError|Failed to fetch|Content Security Policy|importScripts/i.test(m)) return `${at}想自己連網路。要連外請用 chizu.net，並在說明書寫上網站`;
  if (missing) return `${at}用到不存在的名稱：${missing}`; if (/undefined|null/.test(m) && /propert|evaluating|reading/i.test(m)) return `${at}要讀的東西是空的（${m}）`; return at ? `${at}：${m}` : m;
}

export function openSession({ name = '這個外掛', code, config = {}, app = {}, api, onLog = () => {}, onDown = () => {} }) {
  const rows = code.split('\n').length, wait = new Map(), views = new Map();
  let frame = null, boot = null, started = null, down = null, seq = 0, beat = 0, asked = 0, burst = 0, burstAt = 0;
  const lineOf = (m) => (m.line > 1 ? Math.min(m.line - 1, rows) : null), errorOf = (m, kind = 'runtime') => { const line = lineOf(m); return new ExtError(sayWhy(kind, m.error ?? m.message, line), { line, column: m.column || null, kind, detail: clean(m.error ?? m.message) }); };

  function stop(err, crashed) {
    if (down) return; down = err; clearInterval(beat); frame?.close(); boot?.no(err); for (const w of wait.values()) w.no(err); wait.clear();
    const list = [...views.values()]; views.clear(); for (const v of list) v.error?.(err); if (crashed) onDown(err);
  }
  // 每隔一下敲一次門：沒有回應就是卡在停不下來的迴圈（等網路的不算，那時還會回應）
  function knock() {
    if (document.hidden) { asked = 0; return; } const now = performance.now();
    if (asked && now - asked > STUCK) stop(new ExtError(`${name}跑太久沒有回應，已經停下來。可能有停不下來的迴圈。`, { kind: 'stuck' }), true); else if (!asked) { asked = now; frame.send({ t: 'ping' }); }
  }
  async function answer(m) {
    let reply; try { const v = views.get(m.args?.[0]), own = m.op === 'me.cfg' ? v?.cfg : m.op === 'me.update' ? v?.update : null; reply = { value: m.op.startsWith('me.') ? await own?.(...m.args.slice(1)) ?? null : await api(m.op, m.args || []) }; } catch (e) { reply = { error: String(e?.message || e) }; }
    if (!down) frame.send({ t: 'reply', id: m.id, ...reply });
  }
  const HEAR = {
    pong: () => { asked = 0; }, up: (m) => { boot.ok(m.parts); boot = null; }, fail: (m) => stop(errorOf(m), true), crash: (m) => stop(errorOf(m, boot ? 'syntax' : 'runtime'), true),
    none: () => stop(new ExtError('這個瀏覽器沒辦法在隔離的環境裡執行外掛。請更新瀏覽器再試。', { kind: 'unsupported' })), log: (m) => onLog({ level: m.level, text: m.text, line: lineOf(m) }), ask: answer,
    paint: (m) => views.get(m.inst)?.paint?.(m.tree), done: (m) => { const w = wait.get(m.id); wait.delete(m.id); if (w) { if (m.error !== undefined) w.no(errorOf(m)); else w.ok(m.value); } }
  };
  function hear({ data: m }) {
    if (down || !m || !Object.prototype.hasOwnProperty.call(HEAR, m.t)) return; const now = performance.now(); if (now - burstAt > 1000) { burstAt = now; burst = 0; }
    if (++burst > FLOOD) return stop(new ExtError(`${name}一直送出大量訊息，已經停下來。`, { kind: 'flood' }), true); HEAR[m.t](m);
  }
  const start = () => (started ||= (async () => {
    try { frame = await openFrame(); } catch { const e = new ExtError('隔離的執行環境打不開，重新整理再試一次。', { kind: 'unsupported' }); stop(e); throw e; }
    if (down) { frame.close(); throw down; }
    return new Promise((ok, no) => { boot = { ok, no }; frame.port.onmessage = hear; frame.send({ source: `${HEAD}${code}${TAIL}(${inside.toString()})();`, first: { t: 'start', config, app } }); beat = setInterval(knock, BEAT); });
  })());
  async function act(what, more) { if (down) throw down; await start(); if (down) throw down; return new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no }); frame.send({ t: 'do', id, act: what, ...more }); }); }

  return {
    start, get down() { return down; }, get busy() { return views.size > 0 || wait.size > 0; }, close: () => stop(new ExtError('已經關掉了', { kind: 'closed' })),
    call: (kind, part, args = []) => act('call', { kind, part, args }), ask: (kind, part, fn, args = []) => act('ask', { kind, part, name: fn, args }), config: (value) => (started ? act('config', { value }) : Promise.resolve()),
    async open(kind, part, props, hooks) {
      const inst = 'v' + ++seq; views.set(inst, hooks); let info; try { info = await act('open', { inst, kind, part, props }); } catch (e) { views.delete(inst); throw e; }
      const to = (what) => (more) => act(what, { inst, ...more }); return { every: info.every, watch: info.watch, event: (n, value) => to('event')({ name: n, value }), set: (p) => to('set')({ props: p }), tick: to('tick'), fresh: to('fresh'), close: () => { if (views.delete(inst) && !down) to('drop')().catch(() => {}); } };
    }
  };
}
