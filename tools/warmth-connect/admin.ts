import { DatabaseSync, backup } from 'node:sqlite'
import { existsSync, mkdtempSync, chmodSync, linkSync, rmSync, lstatSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { home, loadHome, initHome, privatePath } from './environment.ts'
import { workspace, openDatabase } from './store.ts'

function validate(sql: DatabaseSync) {
  if (sql.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
    throw Error('SQLite 完整性檢查失敗')
  const v = Number(sql.prepare('PRAGMA user_version').get()?.user_version)
  if (!(v >= 1 && v <= 4)) throw Error('無法識別的資料庫版本')
  if (!sql.prepare("SELECT 1 FROM workflow_settings WHERE id='key-check'").get())
    throw Error('找不到工作區金鑰驗證記錄')
}
// Copy a consistent snapshot, including committed WAL entries. Work in an
// isolated private directory and link atomically, never overwrite a target.
export async function snapshot(source: string, destination: string, master: Buffer, restore = false) {
  if (!source || !destination || existsSync(destination)) throw Error('請指定不存在的目標檔案')
  if (!lstatSync(source).isFile()) throw Error('請選取本機的 SQLite 檔案')
  if (restore && ['-wal', '-shm', '-journal'].some((s) => existsSync(destination + s)))
    throw Error('目標目錄仍有資料庫暫存檔')
  const parent = privatePath(dirname(resolve(destination)))
  const temp = mkdtempSync(join(parent, '.warmth-backup-'))
  const path = join(temp, 'data.sqlite')
  try {
    const src = new DatabaseSync(source, { readOnly: true })
    try {
      validate(src)
      await backup(src, path)
    } finally {
      src.close()
    }
    chmodSync(path, 0o600)
    const sql = openDatabase(path)
    try {
      validate(sql)
      const owners = sql.prepare("SELECT owner FROM workflow_settings WHERE id='key-check'").all()
      for (const { owner } of owners) {
        // Opening a workspace authenticates its key-check against owner+id.
        const db = workspace(sql, String(owner), master)
        if (!restore) continue
        // Restoration must never re-issue an action forgotten by the snapshot.
        db.change('settings', 'stop', () => ({ on: true }))
        for (const run of db.active())
          db.change('runs', run.id, (old) => ({
            ...old,
            status: 'Cancelled',
            updated: Date.now(),
            error: '從備份還原，請先核對外部動作',
            history: [...old.history, { action: 'restore.cancel', at: Date.now() }],
          }))
        for (const s of db.list('schedules'))
          db.change('schedules', s.id, (old) => ({ ...old, on: false, pending: undefined }))
        for (const row of db.list('devices')) db.change('devices', row.id, () => undefined)
        for (const { id } of sql.prepare('SELECT id FROM credential_refs WHERE owner=?').all(owner))
          db.change('vault', String(id), () => undefined)
        db.audit('restore', 'operator')
      }
      if (restore) sql.exec('DELETE FROM worker_lease; VACUUM;')
      sql.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;')
      validate(sql)
    } finally {
      sql.close()
    }
    linkSync(path, destination)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
if (import.meta.main) {
  process.umask(0o077)
  const [command, path] = process.argv.slice(2)
  if (command === 'init') {
    const dir = home()
    initHome(dir)
    console.log('已建立私人主機設定於 ' + dir + '。請離線保管 gateway.env，再執行 npm start。')
  } else {
    if (!['backup', 'restore'].includes(command) || !path)
      throw Error('用法為 npm run backup 或 npm run restore 加上 -- 檔案路徑')
    const { master, file } = loadHome()
    if (command === 'backup') await snapshot(file, path, master)
    else await snapshot(path, file, master, true)
    console.log(
      command === 'backup'
        ? '備份通過完整性檢查。請分開保管主密鑰和設定檔。'
        : '還原完成。所有排程已停用，進行中的任務已取消，裝置與 OAuth 須重新授權。',
    )
  }
}
