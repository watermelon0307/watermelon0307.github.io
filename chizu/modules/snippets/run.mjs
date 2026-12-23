// 跑一段程式。JavaScript 在隔離的沙盒裡執行；網頁只畫出版面，裡面的程式不會執行；JSON 檢查格式。
export const HOW = { js: '執行', html: '看畫面', css: '看畫面', json: '檢查格式' };
export const isPage = (lang) => lang === 'html' || lang === 'css';
const DEMO = '<h1>標題</h1><p>一段文字，<a href="#">一個連結</a>。</p><p class="demo">這一段的 class 是 demo。</p><button>按鈕</button><ul><li>第一項</li><li>第二項</li></ul><div class="card"><h2>卡片</h2><p>class 是 card。</p></div>';
/** 只有樣式的時候，配一段平常的網頁給它套 */
export const pageOf = (lang, code) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">${lang === 'css' ? `<style>body{font-family:system-ui,sans-serif;margin:20px;line-height:1.6}</style><style>${code.replace(/<\/style/gi, '')}</style>${DEMO}` : code}`;
export const hasScript = (code) => /<script\b|\son\w+\s*=/i.test(code);
export async function runCode(code, lang, { signal, input } = {}) {
  if (isPage(lang)) return { kind: 'page', src: pageOf(lang, code), script: lang === 'html' && hasScript(code) };
  if (lang === 'json') { const { readJson } = await import('../../calc/data.mjs'), r = readJson(code); return { kind: 'say', ok: r.ok, text: r.ok ? '格式正確' : `第 ${r.line} 行第 ${r.column} 個字附近：${r.error?.text || r.error?.message || r.error}` }; }
  if (lang === 'js') { const { runSandboxed } = await import('../../core/sandbox.mjs'); return { kind: 'run', ...(await runSandboxed(code, { timeout: 10000, signal, input: input ?? null })) }; }
  return { kind: 'say', ok: false, text: '這種語言沒辦法在瀏覽器裡執行。' };
}
export const showValue = (v) => (typeof v === 'string' ? v : v === undefined ? '' : JSON.stringify(v, null, 2));
