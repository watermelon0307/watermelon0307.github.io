#!/usr/bin/env node
/* 静态素材采集的入口：一行指令重拍全部。
 *
 *   node run.js                 # 确认本机网站 → （没有黄金 profile 就）种示范资料 → 逐组重拍 → 拼总览图
 *   node run.js --seed          # 强制重种示范资料再拍
 *   node run.js themes system   # 只拍这几组（组名见下面 ALL，或 capture.js／capture-more.js 的 G.*）
 *   node run.js --list          # 列出所有组
 *
 * 需要：仓库根目录的本机网站 http://127.0.0.1:8765（没开的话这里会自己开一个 python3 -m http.server，跑完关掉）、
 *       预装的 Playwright／Chromium、ffmpeg（拼总览图与相机页的假镜头）。
 * 产物：tools/intro-video/public/cap/{stills,layout,cutouts}/ 与 public/cap/stills.json（每拍一张就更新一次）。
 * 细节见同目录的 README.md。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');
const { GOLDEN, SITE, BASE } = require('./boot');

const ALL = ['home', 'chat', 'music', 'skins', 'call', 'create', 'people', 'life', 'life2', 'play', 'system', 'themes', 'lock', 'mini'];
const argv = process.argv.slice(2);
const flags = argv.filter((a) => a.startsWith('--')), groups = argv.filter((a) => !a.startsWith('--'));
if (flags.includes('--list')) { console.log(ALL.join(' ') + ' sheets'); process.exit(0); }

const ping = () => new Promise((res) => { const r = http.get(BASE + '/index.html', (m) => { m.resume(); res(m.statusCode === 200); }); r.on('error', () => res(false)); r.setTimeout(2500, () => { r.destroy(); res(false); }); });
const node = (file, args = []) => spawnSync(process.execPath, [path.join(__dirname, file), ...args], { stdio: 'inherit', cwd: __dirname }).status;

(async () => {
  let server = null;
  if (!(await ping())) {
    console.log('本机网站没开，先开一个：python3 -m http.server 8765（' + SITE + '）');
    server = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: SITE, stdio: 'ignore' });
    for (let i = 0; i < 20 && !(await ping()); i++) await new Promise((r) => setTimeout(r, 500));
    if (!(await ping())) { console.error('开不起来本机网站'); process.exit(1); }
  }
  let code = 0;
  try {
    if (flags.includes('--seed') || !fs.existsSync(path.join(GOLDEN, 'cap-seed.json'))) {
      console.log('== 种示范资料（seed.js）==');
      if (node('seed.js') !== 0) throw new Error('seed.js 失败');
    }
    const list = groups.length ? groups : ALL;
    console.log('== 重拍：' + list.join(' ') + ' ==');
    code = node('capture.js', list) || 0;
    if (!groups.length || groups.includes('sheets')) node('capture.js', ['sheets']);
  } catch (e) { console.error(String(e)); code = 1; }
  if (server) server.kill();
  process.exit(code);
})();
