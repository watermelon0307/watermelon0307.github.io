// Build the public receiver from the same clock, scores, captions and
// decoder used in ANGEL.NET. Do not include the app or its storage.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=file=>readFile(new URL(file,root),'utf8');
const sources=await Promise.all(['music','letters','original','dial-plan','dial-engine','dial']
  .map(name=>read('os/air/'+name+'.mjs')));
sources[2]=sources[2].replace(/\/\/ WebKit can reject[^]*?(?=export async function originalBytes)/,'');
const code=sources.join('\n').replace(/^import [^\n]+\n/gm,'');
const css=await read('os/air/dial.css');
assert(!/<\/script|^import |\/api\/|localStorage|indexedDB/im.test(code)&&!/<\/style/i.test(css));
const html=`<!doctype html>
<!-- Generated with node tools/air-test/dial-build.mjs --write -->
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#143d44">
<meta name="description" content="兩條按時間輪播的原創頻道。免登入，用裝置時鐘收聽晴雨音樂台或潮線故事台，支援回聽、字幕和定時停止。">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>時刻電台 · ANGEL FM · 餘溫</title>
<style>
body{margin:0;background:#e9efe7;color:#183f42;font-family:system-ui,-apple-system,"PingFang TC",sans-serif}
main{max-width:530px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 12px max(26px,env(safe-area-inset-bottom))}
main>header,main>nav{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin:0 4px 13px}
main>header b{letter-spacing:.12em;font-size:13px}
main>header h1{font-size:18px;margin:0;letter-spacing:.08em}
main>nav{margin:16px 3px}
main>nav a{display:flex;align-items:center;justify-content:center;min-height:46px;color:inherit;font-weight:550;font-size:14px;text-underline-offset:4px}
@media(prefers-color-scheme:dark){body{background:#0d2028;color:#edf5f1}}
${css}</style>
</head>
<body>
<main>
<header><b>餘溫　WARMTH</b><h1>時刻電台</h1></header>
<div id="receiver"><p>請使用支援 JavaScript 和 Web Audio 的瀏覽器，或開啟下方的原創音樂和故事。</p></div>
<nav aria-label="更多節目"><a href="angel-fm.html">自排歌單</a><a href="angel-fm-tide.html">三集連播</a><a href="angel-fm-guide.html#dial">收聽指南</a></nav>
</main>
<script type="module">
${code}
mountDial(document.getElementById('receiver'),{
  base:new URL('../os/air/',location.href),hash:location.hash,route:true
});
</script>
</body>
</html>
`;
const dest='docs/angel-fm-dial.html';
if(process.argv.includes('--write'))await writeFile(new URL(dest,root),html);
else assert.equal(await read(dest)===html,true,'run node tools/air-test/dial-build.mjs --write');
console.log('ANGEL FM clock channels',Buffer.byteLength(html),'bytes');
