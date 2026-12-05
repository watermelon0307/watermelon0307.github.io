// 讓 index.html（打包好的單一檔）在舊 iPhone／iPad（iOS 15、16）也能跑：
//   node tools/compat/ios-compat.mjs index.html [更多檔案…]
// 1) 每一段內嵌 <script> 用 esbuild 轉成 Safari 15 看得懂的語法（例如 three.js 的 class static { } 區塊，iOS 16.4 以前是語法錯誤）；
//    正規表示式的「後顧」esbuild 會改寫成 new RegExp(...)，交給 2) 處理。
// 2) 把 ios-shim.js 放進 <head> 最前面：不支援後顧的瀏覽器上，建立失敗的 RegExp 改用拿掉後顧的版本。
// 也可以直接給 .js 檔（例如 index.app.js、vendor/three/three.min.js），整檔轉換。
// 需要 esbuild：npm i --no-save esbuild（或設 ESBUILD=esbuild 執行檔路徑）。轉兩次結果一樣，可以重跑。
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const here = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(process.env.ESBUILD_FROM || path.join(process.cwd(), 'noop.js'));
const esbuild = require('esbuild');
const TARGET = 'safari15';
const SHIM = fs.readFileSync(path.join(here, 'ios-shim.js'), 'utf8').trim();
const MARK = 'data-yw-compat="ios"';

function tx(code, module) {
  return esbuild.transformSync(code, { loader: 'js', target: TARGET, format: module ? 'esm' : undefined, charset: 'utf8', legalComments: 'inline', logLevel: 'silent' }).code;
}
const isJsType = (a) => { const m = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(a); return !m || /^(text\/javascript|application\/javascript|module)$/i.test(m[1]); };

for (const f of process.argv.slice(2)) {
  let s = fs.readFileSync(f, 'utf8'), n = 0;
  if (f.endsWith('.js')) {
    fs.writeFileSync(f, tx(s, false)); console.log(f, '轉換完成'); continue;
  }
  s = s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (all, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs) || attrs.includes(MARK) || !isJsType(attrs) || !body.trim()) return all;
    const out = tx(body, /type\s*=\s*["']?module/i.test(attrs));
    if (out.includes('</script')) throw new Error('轉換後出現 </script，停止');
    n++;
    return '<script' + attrs + '>' + out + '</script>';
  });
  const tag = '<script ' + MARK + '>' + SHIM + '</script>';
  if (s.includes(MARK)) s = s.replace(new RegExp('<script ' + MARK + '>[\\s\\S]*?</script>'), () => tag);
  else s = s.replace(/<head([^>]*)>/i, (h) => h + '\n' + tag);
  if (!s.includes(MARK)) throw new Error(f + ' 找不到 <head>');
  fs.writeFileSync(f, s);
  console.log(f, '轉了', n, '段內嵌 script，已放相容墊片');
}
