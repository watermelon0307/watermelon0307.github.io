// Portable copy of the same player. Keep it independent of user sessions,
// service workers and network access. The personal library stays in the app.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const music=await read('os/air/music.mjs');
const css=await read('os/air/album.css');
const local=s=>s.replace(/^import [^\n]+\n/gm,'');
// Keep the single-track encoder and bounded PCM preview. Episode scripts
// use a separate writer and are not included in the standalone album.
const source=local(await read('os/air/wav.mjs'));
assert(source.includes('// Preview the exact PCM file.'));
const wav=source.split('// All 48 s cues')[0]+source.slice(source.indexOf('// Preview the exact PCM file.'));
assert(wav.includes('async function renderTrack(')&&!wav.includes('function renderWav('));
// Only the validated packet codec is needed offline. No file-service
// endpoint, virtual filesystem, or user identity is embedded in the page.
const codec=local(await read('os/air/program-file.mjs')).split('export function filename(')[0]
  .replaceAll('export ','').replace(",base='/api/core/files'",'');
assert(codec.includes('function validPacket(')&&codec.includes('const serialize=')&&!codec.includes('/api/'));
const selection=local(await read('os/air/album-list.mjs'))+'\n'+local(await read('os/air/mixdown.mjs'));
const album=wav+'\nconst {validPacket,serialize}=(()=>{\n'+codec+'\nreturn {validPacket,serialize};})();\n'+
  selection+'\n'+local(await read('os/air/album.mjs')).replace('export {makeWav};','');
assert(!/^import /m.test(album+music));
assert(!/<\/script/i.test(album+music)&&!/<\/style/i.test(css));
const html=`<!doctype html>
<!-- Generated with node tools/air-test/album-build.mjs --write -->
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#143d44">
  <meta name="description" content="餘溫 ANGEL FM《晴雨之間》九首原創曲。瀏覽器直接播放，支援離線、自排歌單、收藏、定時停止及 WAV 匯出。">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
  <title>晴雨之間 · ANGEL FM 原創電台</title>
  <style>
  body{margin:0;background:#edf1e8;color:#1e4544;font-family:-apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;}
  main{max-width:530px;margin:0 auto;padding:max(14px,env(safe-area-inset-top)) 12px max(32px,env(safe-area-inset-bottom))}
  .af-brandline{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 6px 14px;font-size:13px}
  .af-brandline b{letter-spacing:.1em;font-size:13px}
  .af-tail{text-align:center;font-size:13px}
  @media(prefers-color-scheme:dark){body{background:#0c2026;color:#e9efec;}}
${css}  </style>
</head>
<body>
<main>
  <div class="af-brandline"><b>餘溫　WARMTH</b><span>原創電台　/　第一輯</span></div>
  <div id="station"><h1>晴雨之間</h1><p>請用支援 JavaScript 和 Web Audio 的瀏覽器打開。按播放才會有聲音。</p></div>
  <p class="af-tail">網頁內即時合成　·　免登入　·　可離線開啟</p>
</main>
<script type="module">
${music}
${album}
mountAlbum(document.getElementById('station'),{shared:location.hash});
</script>
</body>
</html>
`;
const path='docs/angel-fm.html';
if(process.argv.includes('--write'))await writeFile(new URL(path,root),html);
else assert.equal((await read(path))===html,true,'run node tools/air-test/album-build.mjs --write');
console.log('Offline ANGEL FM',Buffer.byteLength(html),'bytes');
