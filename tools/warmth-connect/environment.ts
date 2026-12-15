import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

export const example = fileURLToPath(new URL('./config.example.json', import.meta.url))
const repo = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))

export function privatePath(path: string) {
  const dir = realpathSync(path)
  if (dir === repo || dir.startsWith(repo + sep)) throw Error('請將憑證、資料庫與備份放在網站原始碼目錄之外')
  return dir
}
export function home() {
  const dir = resolve(process.env.WARMTH_HOME || join(homedir(), '.warmth-connect'))
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const stat = lstatSync(dir)
  if (!stat.isDirectory() || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0))
    throw Error('請使用僅個人可讀寫的專用目錄（0700）')
  return privatePath(dir)
}
export function initHome(dir = home()) {
  for (const file of ['gateway.env', 'config.json', 'gateway.sqlite']) {
    if (existsSync(join(dir, file))) throw Error('此目錄已有設定或資料，初始化已停止')
  }
  const create = (name: string, text: string) =>
    writeFileSync(join(dir, name), text, { flag: 'wx', mode: 0o600 })
  create(
    'gateway.env',
    'WARMTH_MASTER_KEY=' +
      randomBytes(32).toString('base64') +
      '\nWARMTH_TOKEN=' +
      randomBytes(32).toString('hex') +
      '\n',
  )
  create('config.json', readFileSync(example, 'utf8'))
}
export function loadHome(dir = home()) {
  const local = join(dir, 'gateway.env'),
    config = join(dir, 'config.json')
  if (existsSync(local)) {
    const st = lstatSync(local)
    if (!st.isFile() || (process.platform !== 'win32' && (st.mode & 0o077) !== 0))
      throw Error('請限制 gateway.env 權限為 0600')
    for (const [key, value] of Object.entries(parseEnv(readFileSync(local, 'utf8')))) {
      if (
        !/^[A-Za-z_][A-Za-z_0-9]*$/.test(key) ||
        ['NODE_OPTIONS', 'NODE_PATH', 'PATH', 'WARMTH_HOME', 'WARMTH_CONFIG'].includes(key)
      )
        throw Error('gateway.env 包含不支援的變數')
      process.env[key] ??= value
    }
  }
  const master = Buffer.from(process.env.WARMTH_MASTER_KEY || '', 'base64')
  if (master.length !== 32) throw Error('缺少有效的主密鑰。新安裝請先執行 npm run init')
  return {
    dir,
    master,
    file: join(dir, 'gateway.sqlite'),
    config: process.env.WARMTH_CONFIG || (existsSync(config) ? config : example),
  }
}
