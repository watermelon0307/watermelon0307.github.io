// 同步與維護：51～60，另有官方的「起司保險箱」
import { template, n, daily, weekly, monthly, iff, write, part, parts, save, tell, openNote, V, DAY } from './kit.mjs';

const QUIET = '順利時不會吵你，失敗才通知。芝芝要開著才會跑；關著時錯過的，下次打開會問你要不要補。';
const backup = (name, target, what, more) => n('backup', 'backup.run', name, { target, ...(what && { what }), incremental: true, ...more });

export const SYNC = [
  template({
    id: 'cheese-safe', title: '起司保險箱', sub: '自動備份資料', desc: '每天晚上先在這台裝置存一份快照，再把改過的內容備份到你選的地方。', about: QUIET, group: 'sync', icon: 'shield-check', official: true, vars: [V.target(), V.time('23:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [n('snapshot', 'snapshot.create', '存一份快照', { label: `每日備份 ${DAY}` }), backup('備份改過的內容', v.target)].map((x, i) => (i ? { ...x, dependsOn: ['snapshot'] } : x)) })
  }),
  template({ id: 'webdav-backup', no: 51, title: 'WebDAV 備份', sub: '自動增量備份', desc: '每天把改過的內容送到你的 WebDAV 空間，其他人看不到。', about: QUIET, group: 'sync', icon: 'cloud-upload', vars: [V.link('webdav', '用哪個 WebDAV'), V.time('23:00')], steps: (v) => ({ trigger: daily(v.time), nodes: [backup('備份到 WebDAV', v.link)] }) }),
  template({
    id: 'obsidian-sync', no: 52, title: 'Obsidian 同步', sub: '同步 Markdown 目錄', desc: '每天把改過的筆記寫成 Markdown，放進你的 Obsidian 資料夾。', about: '方向是芝芝到 Obsidian，同名的檔案會更新。要把 Obsidian 的筆記帶進芝芝，用「匯入」。', group: 'sync', icon: 'folder', vars: [V.link('obsidian', '用哪個 Obsidian'), { id: 'dir', label: '放在哪個資料夾', type: 'text', default: '芝芝', required: true }, V.time('22:30')],
    steps: (v) => ({ mode: 'approval', trigger: daily(v.time), nodes: [
      n('notes', 'notes.search', '找今天改過的筆記', { days: 1, limit: 200, detail: 'full' }), n('check', 'logic.if', '如果有改過', iff('{{notes.count}}', 'gt', 0), 'notes'), n('each', 'logic.foreach', '每一則', { list: '{{notes.notes}}', max: 200 }, 'check:true'),
      n('write', 'service.obsidian.write_note', '寫進 Obsidian', { connection: v.link, path: `${v.dir}/{{item.title}}.md`, content: '{{item.text}}' }, [], { parent: 'each' })
    ] })
  }),
  template({
    id: 'flomo', no: 53, title: 'Flomo 採集', sub: '靈感和 flomo 接起來', desc: '在芝芝寫下靈感時，自動送一份到 flomo。', about: 'flomo 沒有開放讀取，所以沒辦法自動把那邊的靈感抓過來。換成做得到的方向：芝芝寫的送過去。flomo 裡原本的內容，請用它的匯出檔到「匯入」一次搬進來。', group: 'sync', icon: 'feather', vars: [V.link('flomo', '用哪個 flomo'), V.tag('靈感', '哪個標籤的筆記要送')],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created', tags: [v.tag] }, nodes: [n('send', 'service.flomo.send_memo', '送到 flomo', { connection: v.link, content: '{{trigger.title}}\n{{trigger.text}}', tags: [v.tag] })] })
  }),
  template({
    id: 'memos-sync', no: 54, title: 'Memos 同步', sub: '同步備忘錄資料', desc: '每天把 Memos 裡新寫的備忘收進芝芝，存成筆記，不會重複。', group: 'sync', icon: 'notebook-text', vars: [V.link('memos', '用哪個 Memos'), V.folder(), V.time('22:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('memos', 'service.memos.list_memos', '讀取新的備忘', { connection: v.link, days: 1, limit: 100 }), n('check', 'logic.if', '如果有新的', iff('{{memos.count}}', 'gt', 0), 'memos'), n('each', 'logic.foreach', '每一則', { list: '{{memos.memos}}', max: 100 }, 'check:true'),
      n('note', 'note.create', '存成筆記', { content: '{{item.text}}', tags: ['Memos'], ...(v.folder && { folderId: v.folder }) }, [], { parent: 'each' }), n('notify', 'notification.send', '通知我', tell('Memos 收進來了', '{{each.count}} 則新備忘', '#/notes'), 'each')
    ] })
  }),
  template({
    id: 'file-check', no: 55, title: '附件校驗', sub: '檢查附件完整性', desc: '每週檢查筆記用到的附件是不是都還在，有不見的就告訴你是哪些。', group: 'sync', icon: 'file-check', vars: [V.day(7), V.time('09:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('report', 'storage.report', '檢查附件', {}), n('check', 'logic.if', '如果有不見的', iff('{{report.missing}}', 'filled'), 'report'), n('note', 'note.create', '列出不見的附件', save(`附件檢查 ${DAY}`, '這些附件找不到檔案，可以從備份找回來：\n{{report.missing | list}}'), 'check:true'),
      n('notify', 'notification.send', '通知我', tell('有 {{report.missing | count}} 個附件不見了', '點開看是哪幾個', openNote()), 'note')
    ] })
  }),
  template({ id: 'local-snapshot', no: 56, title: '本地快照', sub: '保存工作區歷史版本', desc: '每天在這台裝置存一份快照，改壞了可以回到前一天。', about: '最多留最近 20 份，存在這台裝置上。要換裝置或怕裝置壞掉，請搭配「起司保險箱」。', group: 'sync', icon: 'history', vars: [V.time('22:30')], steps: (v) => ({ trigger: daily(v.time), nodes: [n('snapshot', 'snapshot.create', '存一份快照', { label: `每日快照 ${DAY}` })] }) }),
  template({ id: 'git-backup', no: 57, title: 'Git 備份', sub: '備份文字資料版本', desc: '每天把筆記和待辦這些文字資料送到 GitHub，每次修改都留著紀錄。', about: `建議用私人專案。${QUIET}`, group: 'sync', icon: 'git-branch', vars: [V.link('github', '用哪個 GitHub'), V.time('23:15')], steps: (v) => ({ trigger: daily(v.time), nodes: [backup('備份到 GitHub', v.link, ['notes', 'tasks', 'events', 'data', 'flows'])] }) }),
  template({ id: 'nas-backup', no: 58, title: 'NAS 備份', sub: '備份至私有儲存', desc: '每週把全部資料和附件備份到家裡的 NAS。', about: `NAS 要先打開 WebDAV，並允許芝芝的網址連線，步驟寫在「應用連接」的 WebDAV。${QUIET}`, group: 'sync', icon: 'server', vars: [V.link('webdav', '用哪個 NAS（WebDAV）'), V.day(7), V.time('03:00')], steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [backup('備份到 NAS', v.link)] }) }),
  template({
    id: 'conflicts', no: 59, title: '同步衝突檢查', sub: '提供衝突解決方案', desc: '找出標題一樣但內容不同的筆記，建議留哪一份、怎麼合併。', about: '兩台裝置同時改同一則筆記時，常會留下兩份。這裡只提建議，由你決定。', group: 'sync', icon: 'split', vars: [V.time('08:30')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('notes', 'notes.search', '讀取最近改過的筆記', { days: 7, limit: 300, detail: 'full' }), n('same', 'data.dedupe', '找標題一樣的', { list: '{{notes.notes}}', by: 'title', like: false }, 'notes'), n('check', 'logic.if', '如果有兩份', iff('{{same.removed}}', 'filled'), 'same'),
      n('advice', 'ai.generate', '寫合併建議', write('這些筆記有兩份標題一樣、內容不同。逐一說明差在哪裡、建議留哪一份、要把哪一段搬過去。', '{{same.removed | json}}'), 'check:true'), n('note', 'note.create', '存成筆記', save(`同步衝突 ${DAY}`, '{{advice.text}}'), 'advice'), n('notify', 'notification.send', '通知我', tell('有 {{same.removed | count}} 則筆記出現兩份', '點開看怎麼合併', openNote()), 'note')
    ] })
  }),
  template({
    id: 'storage-report', no: 60, title: '儲存空間報告', sub: '整理檔案容量及分類', desc: '每個月整理哪一類檔案最佔空間，還有哪些已經沒用到。', group: 'sync', icon: 'hard-drive', vars: [{ id: 'day', label: '每月幾號', type: 'number', default: 1, min: 1, max: 28 }, V.time('09:00')],
    steps: (v) => ({ trigger: monthly(v.day, v.time), nodes: [
      n('report', 'storage.report', '整理空間用量', {}), n('note', 'note.create', '存成筆記', save(`儲存空間報告 ${DAY}`, '{{report.text}}\n\n## 沒有用到的檔案\n{{report.unused | list}}'), 'report'), n('notify', 'notification.send', '通知我', tell('儲存空間用了 {{report.percent}}%', '{{report.unused | count}} 個檔案沒有用到，可以清掉', openNote()), 'note')
    ] })
  })
];
