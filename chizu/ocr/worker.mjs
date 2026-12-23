// 讀圖的背景工作：核心與語言資料都只載在這裡，畫面不會卡；閒置一陣子由外面整個關掉，把記憶體還回去。
import { Reader, Stopped } from './engine.mjs';
import { coreName, take, model } from './stock.mjs';

const stopped = new Set(),
  say = (id, step, text) => postMessage({ id, step, text });
let reader = null,
  line = Promise.resolve();
// 核心會把除錯訊息寫到主控台（認到空白的一行也會），對使用者沒有意義
const quiet = async (fn) => {
  const { error, warn, log } = console;
  console.error = console.warn = console.log = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { error, warn, log });
  }
};

async function ready(id, langs) {
  const need = langs.filter((l) => !reader?.loaded.has(l)),
    steps = need.length + (reader ? 0 : 1);
  let at = 0;
  const on = (name) => (k) => say(id, (at + k) / steps, name);
  if (!reader) {
    const name = coreName(),
      [mod, wasmBinary] = await Promise.all([
        import(`../vendor/tesseract/${name}.mjs`),
        take(name + '.wasm', { onStep: on('準備辨識工具') }),
      ]);
    const core = await mod.default({ wasmBinary, TesseractProgress() {}, print() {}, printErr() {} });
    reader = new Reader(core, (l) => model(l));
    at++;
  }
  for (const l of need) {
    const data = await model(l, { onStep: on('準備文字資料') });
    reader.M.FS.writeFile(`/${l}.traineddata`, data);
    reader.loaded.add(l);
    at++;
  }
}
async function read({ id, gray, langs }) {
  const halt = () => stopped.has(id);
  if (halt()) throw new Stopped();
  let first = 0.02;
  await ready(id, langs);
  if (halt()) throw new Stopped();
  say(id, first, '找字在哪裡');
  return reader.read(gray, {
    langs,
    stopped: halt,
    breathe: () => new Promise((r) => setTimeout(r)),
    onStep: (k, text) => say(id, first + (1 - first) * k, text),
  });
}
onmessage = ({ data: m }) => {
  if (m.type === 'stop') return stopped.add(m.id);
  line = line
    .then(() => quiet(() => read(m)))
    .then(
      (result) => postMessage({ id: m.id, result }),
      (e) => postMessage({ id: m.id, error: { name: e.name, message: e.message || String(e), code: e.code } }),
    )
    .then(() => {
      stopped.delete(m.id);
    });
};
