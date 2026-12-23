// 隔離的執行環境：跑使用者（或模型）寫的程式。自訂程式節點、App 產生器、外掛、自訂節點都用這一份。
//
//   const r = await runSandboxed('return input.list.length', { input: { list: [1, 2] }, timeout: 5000 });
//   成功 { ok:true, value:2, logs:[{ level, text }], ms }
//   失敗 { ok:false, error:{ message, text, line, column, kind }, logs, ms }　（不會丟錯，一定有回傳）
//
// code        函式的內容：可以用 await、return，看得到 input、api、console
// input       帶進去的資料（會複製一份，裡面改了不影響外面）
// timeout     程式自己最多跑幾毫秒；等 api 回覆的時間不算
// api         { 名稱: (...參數) => 結果 }，裡面用 await api.名稱(...) 呼叫。參數是外來的，這些函式要自己檢查
// memoryNote  記憶體不夠時，接在說明後面的建議（例如「一次處理少一點」）
// signal      中止訊號：停下來時馬上把裡面的程式砍掉
// error.kind  syntax 寫法錯｜runtime 執行時出錯｜timeout 跑太久｜memory 記憶體不夠｜stopped 被停下來｜unsupported 這個瀏覽器做不到
// error.text 是白話，可以直接給人看；message 是瀏覽器原本的訊息（多半是英文）；line、column 對應到 code 的第幾行、第幾個字
//
// 怎麼隔離的：sandbox="allow-scripts" 的 iframe（來源是空的，碰不到本站的儲存空間、登入狀態和頁面），再加上
// 不准連線的 CSP；程式跑在 iframe 裡的 Worker，停不下來的迴圈可以直接砍掉。
// iframe 會連外面那一頁的 CSP 一起遵守，所以 BOOT 的雜湊要寫在每個入口頁（index.html、app/*.html）的 script-src；
// 改了 BOOT，flow-engine-sandbox 的測試會告訴你新的雜湊。

export const BOOT = `addEventListener('message',(e)=>{const p=e.ports[0];let w=null;p.onmessage=({data:m})=>{if(w)return w.postMessage(m);try{w=new Worker(URL.createObjectURL(new Blob([m.source],{type:'text/javascript'})));w.onmessage=(x)=>p.postMessage(x.data);w.onerror=(x)=>{x.preventDefault();p.postMessage({t:'crash',message:x.message,line:x.lineno,column:x.colno})};w.postMessage(m.first)}catch(x){p.postMessage({t:'none',message:String(x&&x.message||x)})}}},{once:true});parent.postMessage('cz-sandbox','*')`;
const CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'";
const PAGE = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>${BOOT}</` + 'script>';
const HEAD = 'self.__main = async (input, api, console) => {\n', TAIL = '\n};\n';            // HEAD 佔一行，回報行數時要扣掉
const OURS = new Set(['timeout', 'stopped', 'unsupported', 'memory']);                 // 這幾種瀏覽器沒有給有用的訊息，直接用我們寫的
const OPEN_MS = 15000, MAX_LOGS = 500, MAX_CALLS = 2000;

export async function runSandboxed(code, { input = null, timeout = 10000, memoryNote = '', api = {}, signal } = {}) {
  const t0 = performance.now(), logs = [], rows = String(code).split('\n').length, spent = () => Math.round(performance.now() - t0);
  const fail = (kind, message, more = {}) => { const text = sayWhy(kind, message, more, { timeout, memoryNote }); return { ok: false, error: { message: OURS.has(kind) ? text : message, text, line: null, column: null, ...more, kind }, logs, ms: spent() }; };
  if (signal?.aborted) return fail('stopped', 'aborted'); let frame; try { frame = await openFrame(); } catch (e) { return fail('unsupported', e.message); }
  return new Promise((ok) => {
    let up = false, calls = 0; const clock = stopwatch(timeout, () => end(fail('timeout', 'timeout')));
    const stop = () => end(fail('stopped', 'aborted')), end = (r) => { clock.stop(); signal?.removeEventListener('abort', stop); frame.close(); ok(r); };
    signal?.addEventListener('abort', stop, { once: true });
    const place = (line, column) => ({ line: line > 1 ? Math.min(line - 1, rows) : null, column: column || null });
    const on = {
      up: () => { up = true; }, log: (m) => { if (logs.length < MAX_LOGS) logs.push({ level: m.level, text: m.text }); else if (logs.length === MAX_LOGS) logs.push({ level: 'warn', text: `紀錄太多，後面的不記了（最多 ${MAX_LOGS} 行）` }); },
      done: (m) => end({ ok: true, value: m.value, logs, ms: spent() }),
      error: (m) => end(fail(isMemory(m) ? 'memory' : 'runtime', m.message, { ...place(m.line, m.column), name: m.name })),
      crash: (m) => end(fail(isMemory(m) ? 'memory' : up ? 'runtime' : 'syntax', clean(m.message), place(m.line, m.column))),
      none: (m) => end(fail('unsupported', m.message)),
      call: async (m) => {
        let reply; if (++calls > MAX_CALLS) return end(fail('runtime', 'too many api calls')); clock.hold();
        try { if (!Object.prototype.hasOwnProperty.call(api, m.name)) throw new Error(`沒有 api.${m.name} 這個功能`); reply = { value: await api[m.name](...(m.args || [])) }; } catch (e) { reply = { error: String(e?.message || e) }; }
        clock.go(); frame.send({ t: 'reply', id: m.id, ...reply });
      }
    };
    frame.port.onmessage = ({ data }) => { if (data && Object.prototype.hasOwnProperty.call(on, data.t)) on[data.t](data); };
    clock.go(); frame.send({ source: `${HEAD}${code}${TAIL}(${inside.toString()})();`, first: { t: 'run', input: copyable(input), names: Object.keys(api) } });
  });
}

const clean = (m) => String(m || '').replace(/^Uncaught\s+/, ''), isMemory = (m) => /allocation failed|out of memory|invalid (?:array|string) length|array size/i.test(m.message || '');
const secs = (n) => (n < 1000 ? `${n} 毫秒` : `${Math.round(n / 1000)} 秒`);
function sayWhy(kind, message, { line } = {}, { timeout, memoryNote }) {
  const at = line ? `第 ${line} 行` : '', m = clean(message).replace(/^\w*Error: /, ''), name = /^(\S+) is not defined/.exec(m)?.[1] || /Can't find variable: (\S+)/.exec(m)?.[1];
  if (kind === 'timeout') return `跑超過 ${secs(timeout)}還沒有結束，已經停下來。檢查有沒有停不下來的迴圈。`;
  if (kind === 'stopped') return '已經停止。'; if (kind === 'unsupported') return '這個瀏覽器沒辦法在隔離的環境裡執行程式。請更新瀏覽器，或換一個再試。';
  if (kind === 'memory') return `${at}用掉太多記憶體，已經停下來。${memoryNote}`;
  if (kind === 'syntax') return `${at}的寫法有錯，瀏覽器看不懂：${/unexpected end|missing [)}\]]/i.test(m) ? '少了括號或引號' : m}。`;
  if (/fetch|XMLHttpRequest|WebSocket|importScripts|NetworkError|Failed to load/i.test(m)) return `${at}想連上網路，這裡面不能連。要抓資料，請用外面的「呼叫網址」。`;
  if (/localStorage|indexedDB|document|window|parent/.test(name || '')) return `${at}用到了 ${name}，這裡面碰不到頁面和儲存空間。`;
  return name ? `${at}用到了不存在的名稱：${name}。` : /undefined|null/.test(m) && /propert|evaluating|reading/i.test(m) ? `${at}要讀的東西是空的。可以先檢查有沒有資料，或用 ?. 來讀。` : `${at ? at + '：' : ''}${m}`;
}
// 計時：等外面的 api 回覆時先停錶
function stopwatch(limit, onEnd) {
  let left = limit, since = 0, timer = 0, held = 0;
  return { go() { held = Math.max(0, held - 1); if (held || timer) return; since = performance.now(); timer = setTimeout(onEnd, Math.max(1, left)); }, hold() { if (!held++ && timer) { clearTimeout(timer); timer = 0; left -= performance.now() - since; } }, stop() { clearTimeout(timer); timer = 1; } };
}
// 函式、訊號這些複製不過去的，換成一般資料
function copyable(v) { try { return structuredClone(v); } catch { try { return JSON.parse(JSON.stringify(v ?? null)); } catch { return null; } } }

export function openFrame() {
  return new Promise((ok, no) => {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.hidden = true; f.srcdoc = PAGE;
    const done = () => { clearTimeout(timer); removeEventListener('message', hear); }, timer = setTimeout(() => { done(); f.remove(); no(new Error('sandbox did not open')); }, OPEN_MS);
    const hear = (e) => {
      if (e.source !== f.contentWindow || e.data !== 'cz-sandbox') return; done(); const c = new MessageChannel(); f.contentWindow.postMessage(1, '*', [c.port2]);
      ok({ port: c.port1, send: (m) => { try { c.port1.postMessage(m); } catch { c.port1.postMessage({ ...m, value: copyable(m.value) }); } }, close: () => { c.port1.close(); f.remove(); } });
    };
    addEventListener('message', hear); (document.body || document.documentElement).append(f);
  });
}

// 在 Worker 裡面跑的部分（只用得到它自己寫的東西，會被轉成文字送進去）
function inside() {
  const main = self.__main, send = self.postMessage.bind(self), wait = new Map(); let n = 0; delete self.__main;
  const text = (v) => { if (typeof v === 'string') return v; if (v instanceof Error) return `${v.name}: ${v.message}`; if (typeof v === 'function') return `[函式 ${v.name || '沒有名稱'}]`; try { return JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? `${x}n` : x), 1) ?? String(v); } catch { return String(v); } };
  const say = (level) => (...a) => send({ t: 'log', level, text: a.map(text).join(' ').slice(0, 5000) }), console = { log: say('log'), info: say('info'), warn: say('warn'), error: say('error'), debug: say('debug'), table: say('log') };
  const where = (e) => { const at = /blob:[^\s)]*?:(\d+):(\d+)/.exec(e?.stack || ''); return { line: at ? +at[1] : e?.line || null, column: at ? +at[2] : e?.column || null }; };
  self.onmessage = async ({ data: m }) => {
    if (m.t === 'reply') { const w = wait.get(m.id); wait.delete(m.id); if (w) { if (m.error) w[1](new Error(m.error)); else w[0](m.value); } return; }
    const api = Object.fromEntries(m.names.map((name) => [name, (...args) => new Promise((a, b) => { wait.set(++n, [a, b]); try { send({ t: 'call', id: n, name, args }); } catch { send({ t: 'call', id: n, name, args: JSON.parse(JSON.stringify(args)) }); } })]));
    try { const value = await main(m.input, api, console); try { send({ t: 'done', value }); } catch { send({ t: 'done', value: JSON.parse(JSON.stringify(value ?? null)) }); } } catch (e) { send({ t: 'error', message: String(e?.message ?? e), name: e?.name, ...where(e) }); }
  };
  send({ t: 'up' });
}
