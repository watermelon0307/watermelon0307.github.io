// 隔離的執行環境：跑使用者自己寫的程式（自訂程式節點、App 產生器、外掛、自訂節點都用這一份）。
//
//   const r = await runSandboxed('return input.list.length', { input: { list: [1, 2] }, timeout: 5000 });
//   r → { ok:true, value:2, logs:[], ms }　或　{ ok:false, error:{ message, line, column, kind }, logs, ms }（不會丟錯）
//
// code 是函式的內容：可以用 await、return，看得到 input、api、console。api 給的函式在裡面變成 await api.名稱(參數)。
const FRAME = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'">`;
const HEAD = 'self.__main = async (input, api, console) => {\n', TAIL = '\n};';

export async function runSandboxed(code, { input = null, timeout = 10000, memoryNote = '', api = {} } = {}) {
  void memoryNote; const t0 = performance.now(), { src, port, close } = await openFrame();
  void src;
  return new Promise((ok) => {
    const logs = [], end = (r) => { clearTimeout(timer); close(); ok({ logs, ms: Math.round(performance.now() - t0), ...r }); };
    const timer = setTimeout(() => end({ ok: false, error: { message: `程式跑超過 ${Math.round(timeout / 1000)} 秒還沒結束，已經停下來。檢查有沒有停不下來的迴圈。`, line: null, kind: 'timeout' } }), timeout);
    port.onmessage = async ({ data: m }) => {
      if (m.t === 'log') { if (logs.length < 500) logs.push({ level: m.level, text: m.text }); } else if (m.t === 'done') end({ ok: true, value: m.value }); else if (m.t === 'error') end({ ok: false, error: m.error });
      else if (m.t === 'call') { let r; try { if (!Object.prototype.hasOwnProperty.call(api, m.name)) throw new Error(`沒有 api.${m.name} 這個功能`); r = { value: await api[m.name](...m.args) }; } catch (e) { r = { error: e.message }; } port.postMessage({ t: 'reply', id: m.id, ...r }); }
    };
    port.postMessage({ t: 'run', code: HEAD + code + TAIL, input, names: Object.keys(api) });
  });
}
function openFrame() {
  const boot = `const work=${worker.toString()};addEventListener('message',(e)=>{const p=e.ports[0];p.onmessage=({data:m})=>{const w=new Worker(URL.createObjectURL(new Blob([m.code+'\\n;('+work+')();'],{type:'text/javascript'})));w.onmessage=(x)=>p.postMessage(x.data);w.onerror=(x)=>{x.preventDefault();p.postMessage({t:'error',error:{message:x.message,line:x.lineno?x.lineno-1:null,column:x.colno||null,kind:'syntax'}})};w.postMessage(m);p.onmessage=(x)=>w.postMessage(x.data)}},{once:true});parent.postMessage('cz-sandbox','*')`;
  return new Promise((ok, no) => {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.hidden = true; f.srcdoc = FRAME + '<script>' + boot + '<' + '/script>';
    const timer = setTimeout(() => { stop(); f.remove(); no(new Error('隔離環境沒有打開，請重新整理再試一次。')); }, 5000), hear = (e) => { if (e.source !== f.contentWindow) return; stop(); const c = new MessageChannel(); f.contentWindow.postMessage(1, '*', [c.port2]); ok({ port: c.port1, close: () => { c.port1.close(); f.remove(); } }); }, stop = () => { clearTimeout(timer); removeEventListener('message', hear); };
    addEventListener('message', hear); document.body.append(f);
  });
}
function worker() {
  const wait = new Map(); let n = 0; const text = (v) => (typeof v === 'string' ? v : v instanceof Error ? v.message : (() => { try { return JSON.stringify(v, null, 1) ?? String(v); } catch { return String(v); } })());
  const log = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map((level) => [level, (...a) => postMessage({ t: 'log', level, text: a.map(text).join(' ').slice(0, 5000) })]));
  self.onmessage = async ({ data: m }) => {
    if (m.t === 'reply') { const w = wait.get(m.id); wait.delete(m.id); if (w) m.error ? w[1](new Error(m.error)) : w[0](m.value); return; }
    const api = Object.fromEntries(m.names.map((name) => [name, (...args) => new Promise((a, b) => { wait.set(++n, [a, b]); postMessage({ t: 'call', id: n, name, args }); })]));
    try { const value = await self.__main(m.input, api, log); try { postMessage({ t: 'done', value }); } catch { postMessage({ t: 'done', value: JSON.parse(JSON.stringify(value ?? null)) }); } } catch (e) { const at = /blob:[^\s)]*?:(\d+):(\d+)/.exec(e?.stack || ''); postMessage({ t: 'error', error: { message: String(e?.message ?? e), line: at ? at[1] - 1 : null, column: at ? +at[2] : null, kind: 'runtime', name: e?.name } }); }
  };
}
