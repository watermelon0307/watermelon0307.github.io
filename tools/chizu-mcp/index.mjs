#!/usr/bin/env node
// 讓電腦上的程式用芝芝：MCP、終端機、腳本都走這一支。需要 Node 20 以上，不用安裝任何套件。說明看同資料夾的 README.md。
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHub, remoteHub } from './hub.mjs';
import { serveMcp } from './mcp.mjs';

const HELP = `用法：node index.mjs <指令>

  mcp               給支援 MCP 的程式啟動用（標準輸入輸出）。加 --all 會把每個工具都列出來
  serve             自己開著，給終端機和腳本用
  pair              顯示配對的數字，到芝芝的「開發者中心 › 連接」輸入
  status            看有沒有連上
  tools [關鍵字]     找工具
  call <工具> [JSON] 使用工具，例如 call create_task '{"title":"買牛奶"}'
  list <種類>        列出內容，例如 list task
  get <編號>         讀一則內容
  token             顯示 HTTP 用的 Token
  forget            忘掉配對過的瀏覽器，換新的 Token

  --port 47821      換連接埠　--origin https://…　多允許一個芝芝的網址　--config <檔案>　設定檔放哪裡`;
const argv = process.argv.slice(2), opt = {}, words = []; for (let i = 0; i < argv.length; i++) { if (argv[i] === '--all') opt.all = true; else if (/^--(port|origin|config)$/.test(argv[i])) opt[argv[i].slice(2)] = argv[++i]; else words.push(argv[i]); }
const file = opt.config || process.env.CHIZU_MCP_CONFIG || join(homedir(), '.chizu-mcp.json'), fresh = () => randomBytes(24).toString('hex');
function load() { let c = {}; try { c = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw new Error(`設定檔讀不出來：${file}`); } return { port: 47821, token: fresh(), peers: [], origins: ['https://watermelon0307.github.io'], ...c }; }
/** 裡面有鑰匙，只有自己讀得到 */
function save(c) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(c, null, 1), { mode: 0o600 }); try { chmodSync(file, 0o600); } catch { /* Windows 沒有這種權限 */ } }
const conf = load(), before = JSON.stringify(conf); if (opt.port) { const p = +opt.port; if (!Number.isInteger(p) || p < 0 || (p > 0 && p < 1024) || p > 65535) { console.error('連接埠是 1024 到 65535 的數字'); process.exit(1); } conf.port = p; } if (opt.origin && !conf.origins.includes(new URL(opt.origin).origin)) conf.origins.push(new URL(opt.origin).origin); save(conf); void before;

const err = (t) => process.stderr.write(t + '\n'), print = (v) => console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
/** 連接埠空著就自己當中間站；已經有人開了就請它幫忙 */
async function hubHere() { const hub = createHub({ conf, save, say: err }); try { await hub.listen(); return { hub, own: true }; } catch (e) { if (e.code !== 'EADDRINUSE') throw e; return { hub: remoteHub(conf), own: false }; } }
const [cmd = 'help', a, b] = words, remote = remoteHub(conf);
const RUN = {
  help: () => print(HELP), token: () => print(conf.token), forget: () => { save({ ...conf, peers: [], token: fresh() }); print('忘掉了。開著的 serve 和 MCP 用戶端要重新啟動。'); },
  async mcp() { const { hub, own } = await hubHere(); err(own ? `中間站開在 127.0.0.1:${conf.port}` : '用已經開著的中間站'); await serveMcp(hub, { all: opt.all }); await hub.close(); process.exit(0); },
  async serve() { const { hub, own } = await hubHere(); if (!own) return print(`已經有一個開在 127.0.0.1:${conf.port} 了。`); print(`開好了：127.0.0.1:${conf.port}。按 Ctrl+C 結束。`); if (!conf.peers.length) print(`配對的數字：${hub.newCode()}（五分鐘內有效）。到芝芝的「開發者中心 › 連接」輸入。`); process.on('SIGINT', () => process.exit(0)); },
  async pair() { print(`配對的數字：${await remote.newCode()}（五分鐘內有效）\n到芝芝的「開發者中心 › 連接 › 電腦上的程式」輸入，連接埠是 ${conf.port}。`); },
  async status() { const s = await remote.status(); print(s.connected ? '芝芝連上了。' : s.paired ? '配對過，現在沒有連上。打開芝芝的分頁就會接上。' : '還沒有配對，執行 pair 看數字。'); },
  async tools() { const l = await remote.call('tools.list', { q: a || '' }); print(l.map((t) => `${t.name.padEnd(28)} ${t.title}`).join('\n') || '沒有找到'); },
  async call() { if (!a) throw new Error('要寫工具名稱，用 tools 找'); let args = {}; if (b) { try { args = JSON.parse(b); } catch { throw new Error('參數要是 JSON，例如 \'{"title":"買牛奶"}\''); } } print(await remote.call('tools.call', { name: a, args })); },
  async list() { print(await remote.call('data.list', { kind: a || 'task', limit: 100 })); }, async get() { print(await remote.call('data.get', { id: a })); }
};
if (!Object.prototype.hasOwnProperty.call(RUN, cmd)) { print(HELP); process.exit(1); }
try { await RUN[cmd](); } catch (e) { err(e.message); process.exitCode = 1; }
