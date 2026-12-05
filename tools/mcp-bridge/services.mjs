#!/usr/bin/env node
// 一次把幾台 stdio 的 MCP Server 用 bridge.mjs 包起來（每台一個埠），讓萬物互聯（MCP 工作台）連得到。
//
//   node tools/mcp-bridge/services.mjs meituan bili --token 自己取一組字
//   node tools/mcp-bridge/services.mjs --list
//
// 對方的程式碼不在餘溫的倉庫裡：你要自己 clone 到電腦上，再用環境變數告訴這支程式在哪裡。
// 憑證（Cookie、登入狀態）也只放在你自己的環境變數或對方程式自己的檔案裡，不寫進 git。
// 一步一步的說明：docs/mcp-services.md
//
// 環境變數
//   WARMTH_BRIDGE_TOKEN   橋接器的 token（也可以用 --token）。萬物互聯裡那台 Server 的 Bearer Token 填同一組
//   WARMTH_PYTHON         要用哪個 python（預設 python3；建議用那台 Server 自己的虛擬環境）
//   WARMTH_MEITUAN_DIR    你 clone 的 LewisChen1219/Meituan-Mcp-Server-WIP 資料夾
//   WARMTH_BILI_DIR       你 clone 的 L-Chris/bilibili-mcp 資料夾
//   sessdata / bili_jct / buvid3   （選填）B 站 Cookie，L-Chris 那台發評論才需要；原樣傳給它

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BRIDGE = join(HERE, 'bridge.mjs');

export const SERVICES = {
  meituan: {
    name: '美團外賣（H5 自動化，社群／非官方）',
    repo: 'https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP',
    port: 8791, dirEnv: 'WARMTH_MEITUAN_DIR', entry: 'server.py',
    need: ['auth_meituan.json（先跑 save_auth_meituan.py 手動登入）'],
    check: (dir) => existsSync(join(dir, 'auth_meituan.json')) ? '' : '還沒有 auth_meituan.json：先在那個資料夾跑 python save_auth_meituan.py 登入一次'
  },
  bili: {
    name: 'bilibili（L-Chris，社群／非官方）',
    repo: 'https://github.com/L-Chris/bilibili-mcp',
    port: 8792, dirEnv: 'WARMTH_BILI_DIR', entry: 'server.py',
    need: ['選填：sessdata、bili_jct、buvid3（發評論才需要）'],
    check: () => ''
  }
};

// 把命令列整理成要啟動的服務（可以單獨測試，不會啟動任何東西）
export function plan(argv, env) {
  const names = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--token');
  const ti = argv.indexOf('--token');
  const token = ti >= 0 ? argv[ti + 1] || '' : env.WARMTH_BRIDGE_TOKEN || '';
  const py = env.WARMTH_PYTHON || 'python3';
  const out = [], errors = [];
  if (!names.length) errors.push('要指定服務：' + Object.keys(SERVICES).join('、'));
  for (const n of names) {
    const s = SERVICES[n];
    if (!s) { errors.push('不認得「' + n + '」，可用的有：' + Object.keys(SERVICES).join('、')); continue; }
    const dir = env[s.dirEnv];
    if (!dir) { errors.push(n + '：先設定 ' + s.dirEnv + '（你 clone ' + s.repo + ' 的資料夾）'); continue; }
    const abs = resolve(dir);
    if (!existsSync(join(abs, s.entry))) { errors.push(n + '：' + abs + ' 裡找不到 ' + s.entry); continue; }
    const warn = s.check(abs);
    const args = [BRIDGE, '--port', String(s.port)];
    if (token) args.push('--token', token);
    args.push('--', py, join(abs, s.entry));
    out.push({ key: n, name: s.name, port: s.port, cwd: abs, args, warn, url: 'http://localhost:' + s.port + '/mcp' });
  }
  if (!token) errors.push('沒有 token：用 --token 或 WARMTH_BRIDGE_TOKEN 設一組（萬物互聯裡那台 Server 的 Bearer Token 填同一組）');
  return { list: out, errors, token: !!token };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--list')) {
    for (const [k, s] of Object.entries(SERVICES)) console.log(`${k.padEnd(8)} ${s.name}\n         埠 ${s.port} · ${s.dirEnv} · ${s.repo}\n         需要：${s.need.join('、')}`);
    return;
  }
  const p = plan(argv, process.env);
  if (p.errors.length) { p.errors.forEach((e) => console.error('✗ ' + e)); process.exit(2); }
  for (const s of p.list) {
    if (s.warn) console.error('! ' + s.key + '：' + s.warn);
    const child = spawn(process.execPath, s.args, { cwd: s.cwd, stdio: ['ignore', 'inherit', 'inherit'], env: process.env });
    child.on('exit', (code) => console.error(`${s.key} 結束了（${code}）`));
    console.log(`✓ ${s.name}\n  萬物互聯 → MCP Server → 新增：Streamable HTTP · 瀏覽器直連 · ${s.url} · Bearer Token 填你的 token`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
