// Run only on a trusted administrator's computer. No npm install is needed.
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { fields, validate } from './testflight-settings.mjs';

const repo = 'watermelon0307/watermelon0307.github.io';
const repoId = 1473780674;
const settings = 'https://github.com/' + repo + '/settings/secrets/actions';
const api = ['api', '--hostname', 'github.com', 'repos/' + repo];
const labels = ['Team ID', 'Key ID', 'Issuer ID'];

function github(args, input = '') {
  const env = { ...process.env, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' };
  delete env.GH_DEBUG;
  delete env.DEBUG;
  const result = spawnSync('gh', args, { input, env, encoding: 'utf8', timeout: 30000, stdio: 'pipe' });
  if (result.status !== 0 || result.error) throw new Error('gh');
  return result.stdout;
}

// Read names only. Refuse a different repository, including a name later reused.
function existing(gh) {
  const target = JSON.parse(gh(api));
  if (target.id !== repoId || target.full_name !== repo) throw new Error('repo');
  const names = gh(['api', '--hostname', 'github.com', api[3] + '/actions/secrets?per_page=100',
    '--paginate', '--jq', '.secrets[].name']).trim().split(/\s+/);
  return fields.filter(name => names.includes(name));
}

function readKey(path) {
  const file = lstatSync(path);
  if (!file.isFile() || file.size < 1 || file.size > 32768 || !/\.p8$/i.test(path)) throw new Error('p8');
  return readFileSync(path, 'utf8');
}

export async function setup({ mode, ask, log = console.log, gh = github, read = readKey }) {
  if (!['--check', '--setup'].includes(mode)) {
    log('只檢查名稱用 --check，在管理員電腦首次寫入用 --setup。');
    return 2;
  }
  log('GitHub Actions · ' + repo);
  log(settings);
  let found;
  try {
    found = existing(gh);
  } catch {
    log('無法確認倉庫或讀取 Secrets 名稱。請確認已安裝官方 GitHub CLI、登入 github.com 並有管理此倉庫 Secrets 的權限。');
    return 1;
  }
  if (found.length === fields.length) {
    log('四項名稱已存在。未讀取內容、未驗證 Apple 授權、未更改設定。');
    return 0;
  }
  const missing = fields.filter(name => !found.includes(name));
  log('缺少 ' + missing.join('、'));
  if (mode === '--check') return 1;
  if (found.length) {
    log('已有部分設定。為避免混用不同團隊或金鑰，請在上方 GitHub 頁面核對並補齊。');
    return 1;
  }
  if (!ask) {
    log('請在管理員電腦的互動式終端機操作。');
    return 1;
  }
  log('這會將四項資料存入上述公開倉庫的 Actions Secrets。請先確認有寫入權的成員與可執行的工作流程都可信。');
  log('輸入內容會隱藏。請輸入本機檔案路徑，勿在此處貼上金鑰內容、密碼或驗證碼。按 Ctrl+C 可取消。');
  let path = (await ask('團隊 API 金鑰檔 AuthKey_XXXXXXXXXX.p8 的完整路徑')).trim();
  if (/^(['"]).*\1$/.test(path)) path = path.slice(1, -1);
  if (process.platform !== 'win32') path = path.replaceAll('\\ ', ' ');
  if (path.startsWith('~/')) path = join(homedir(), path.slice(2));
  let raw;
  try {
    raw = read(path);
  } catch {
    log('無法開啟本機 .p8 檔，未寫入。');
    return 1;
  }
  const keyId = /^AuthKey_([0-9A-Z]{10})\.p8$/.exec(basename(path))?.[1];
  if (keyId) log('已從檔名讀取 Key ID。');
  const values = {
    APPLE_TEAM_ID: (await ask(labels[0])).trim(),
    ASC_KEY_ID: keyId || (await ask(labels[1])).trim(),
    ASC_ISSUER_ID: (await ask(labels[2])).trim(),
    ASC_KEY_P8_BASE64: raw
  };
  const { invalid, pem } = validate(values);
  if (invalid.length) {
    log('格式不符，未寫入。請核對 ' + invalid.join('、'));
    return 1;
  }
  values.ASC_KEY_P8_BASE64 = Buffer.from(pem).toString('base64');
  if (await ask('格式檢查完成。確認已取得團隊授權且要存到上述倉庫，請輸入 SET') !== 'SET') {
    log('已取消，未寫入。');
    return 1;
  }
  try {
    for (let i = 0; i < fields.length; i++) {
      // Recheck after the prompts and before each write. Store the key last.
      const current = existing(gh);
      if (current.length !== i || current.some((name, k) => name !== fields[k])) throw new Error('changed');
      const name = fields[i];
      gh(['secret', 'set', name, '--repo', 'github.com/' + repo, '--app', 'actions'], values[name]);
      log('已寫入 ' + name);
    }
    if (existing(gh).length !== fields.length) throw new Error('verify');
  } catch {
    log('寫入或核對時中止。可能有部分已儲存，請用 --check 核對並在 GitHub 補齊。');
    return 1;
  }
  log('四項名稱已確認。沒有建置或送出 App，實際簽署與上傳時才會核對 Apple 授權。');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let rl;
  try {
    const mode = process.argv.length === 3 ? process.argv[2] : '';
    const interactive = mode === '--setup' && process.stdin.isTTY && process.stdout.isTTY && !process.env.CI;
    const ask = interactive ? async question => {
      if (!rl) {
        const muted = new Writable({ write(_data, _enc, done) { done(); } });
        rl = createInterface({ input: process.stdin, output: muted, terminal: true, historySize: 0 });
        rl.on('SIGINT', () => rl.close());
      }
      process.stdout.write(question + '  ');
      try { return await rl.question(''); } finally { process.stdout.write('\n'); }
    } : null;
    process.exitCode = await setup({ mode, ask });
  } catch {
    console.error('設定已停止，請至 GitHub 確認目前狀態。');
    process.exitCode = 1;
  } finally {
    rl?.close();
  }
}
