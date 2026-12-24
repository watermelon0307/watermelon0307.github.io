// 筆記的工具：芝芝、流程、快速記錄都從這裡動筆記。這份開機就載入，只放名稱與參數，真正做事在 tool-run.mjs。
const s = (title, more) => ({ type: 'string', title, ...more }), b = (title) => ({ type: 'boolean', title }), n = (title) => ({ type: 'integer', title }), list = (title, items = { type: 'string' }) => ({ type: 'array', title, items });
const obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const TYPE = s('筆記類型', { enum: ['block_document', 'markdown', 'ink', 'sticky', 'list', 'voice', 'image', 'video', 'code', 'mindmap', 'sheet', 'reading', 'journal', 'lesson', 'meeting', 'creative', 'canvas', 'smart'] });
const WHICH = { id: s('筆記編號或標題') }, MANY = { ...WHICH, ids: list('好幾則筆記的編號') };
const BODY = { title: s('標題，不給就用第一行'), markdown: s('內容，用 Markdown 寫'), type: TYPE, folder: s('放在哪個資料夾，例如「工作 / 會議」；不給就進靈感收件箱'), tags: list('標籤，不用寫 #'), color: s('筆記顏色，像 #FFD66B') };
const heavy = () => import('./tool-run.mjs');
// 一則筆記都沒有（which.mjs 的 NO_NOTE）：不用先問「要套用嗎」，直接說還沒有筆記
const noNote = (a) => [a.id, ...[].concat(a.ids || [])].includes('這則筆記');
const T = (name, title, perm, icon, desc, params, more) => ({
  name, title, perm, icon, desc, params, dry: noNote, ...more,
  run: async (a, ctx) => (await heavy()).run[name](a, ctx || {}),
  match: async (t, ctx) => (await heavy()).match[name]?.(t, ctx) || null,
  ...(['update', 'delete', 'share'].includes(perm) && { preview: async (a) => (await heavy()).preview[name]?.(a) ?? null })
});
const count = (a) => a.ids?.length || 1;

export default [
  T('create_note', '新增筆記', 'create', 'file-plus', '新增一則筆記。內容用 Markdown，[ ] 開頭會變成可以勾的項目，[[標題]] 會連到別的筆記。', obj({ ...BODY, text: s('純文字內容（不處理 Markdown）'), folderId: s('資料夾編號'), url: s('來源網址'), files: list('附件', { type: 'object' }), blocks: list('已經整理好的區塊', { type: 'object' }) })),
  T('create_batch_notes', '一次新增好幾則筆記', 'create', 'files', '一次新增好幾則筆記，每一則有自己的標題與內容。', obj({ items: list('每一則筆記', obj(BODY)) }, ['items']), { bulk: (a) => a.items?.length || 1 }),
  T('get_note', '讀一則筆記', 'read', 'file-text', '用編號或標題拿一則筆記的完整內容（Markdown）、標籤、位置與連結。上鎖的讀不到。', obj({ ...WHICH, blocks: b('要不要連每一塊的編號一起給（要改其中一塊時用）') }, ['id'])),
  T('update_note', '修改筆記', 'update', 'file-pen', '改筆記的標題、內容、標籤、資料夾、顏色或釘選。markdown 會整篇換掉；只想加東西用 append_block。', obj({ ...WHICH, title: s('新的標題'), markdown: s('新的完整內容'), tags: list('標籤整組換成這些'), add_tags: list('要加上的標籤'), remove_tags: list('要拿掉的標籤'), folder: s('移到哪個資料夾'), color: s('顏色'), icon: s('圖示名稱'), type: TYPE, pinned: b('釘選') }, ['id'])),
  T('append_block', '在筆記加一段', 'update', 'list-plus', '在一則筆記的最後面（或某一塊後面、最前面）加上內容，原本的不動。', obj({ ...WHICH, markdown: s('要加的內容'), after: s('接在哪一塊後面（區塊編號）'), at: s('放在哪裡', { enum: ['end', 'start'] }) }, ['id', 'markdown'])),
  T('update_block', '改筆記裡的一塊', 'update', 'pencil-line', '改筆記裡某一塊的內容，或把待辦打勾。區塊編號先用 get_note 拿。', obj({ ...WHICH, block: s('區塊編號'), markdown: s('新的內容'), checked: b('打勾') }, ['id', 'block'])),
  T('move_block', '移動筆記裡的一塊', 'update', 'move-vertical', '把一塊移到同一則裡別的位置，或移到另一則筆記的最後。', obj({ ...WHICH, block: s('區塊編號'), after: s('移到哪一塊後面'), before: s('移到哪一塊前面'), to: s('移到另一則筆記（編號或標題）') }, ['id', 'block'])),
  T('search_notes', '搜尋筆記', 'read', 'search', '用內容、標題、標籤或附件裡的文字找筆記，也可以限定資料夾、標籤、類型。', obj({ query: s('要找的字'), folder: s('只找這個資料夾'), tag: s('只找這個標籤'), type: TYPE, days: n('最近幾天改過的'), limit: n('最多幾則') })),
  T('link_notes', '連結兩則筆記', 'update', 'link', '把兩則筆記連起來，可以說明是什麼關係。', obj({ from: s('從哪一則（編號或標題）'), to: s('連到哪一則（編號或標題）'), rel: s('關係，例如 支持、延伸、來源') }, ['from', 'to'])),
  T('merge_notes', '合併筆記', 'update', 'git-merge', '把好幾則合成一則，每一段標出原本是哪一則。原本的預設移到垃圾桶。', obj({ ids: list('要合併的筆記（編號或標題）'), title: s('合併後的標題'), keep: b('原本的幾則留著') }, ['ids']), { bulk: count }),
  T('split_note', '拆分筆記', 'update', 'split', '把一則長筆記照標題拆成好幾則，或把指定的區塊拆出去，原處留下連結。', obj({ ...WHICH, level: n('照第幾層標題拆，1 到 6；不給就用最上層'), blocks: list('要拆出去的區塊編號'), title: s('拆出去的新標題') }, ['id'])),
  T('export_note', '匯出筆記', 'read', 'download', '把筆記存成檔案：Markdown、Word、PDF、網頁或 JSON。', obj({ ...MANY, format: s('格式', { enum: ['md', 'docx', 'pdf', 'html', 'json'] }) }, ['format'])),
  T('archive_note', '封存筆記', 'update', 'archive', '把筆記收進封存（平常看不到、搜尋預設略過），或拿出來。deep 會再壓縮收起來。', obj({ ...MANY, archived: b('false 是取消封存'), deep: b('深度封存') }), { bulk: count }),
  T('restore_version', '回到之前的版本', 'update', 'history', '列出一則筆記的舊版本，或回到其中一版。現在的內容會先留一份。', obj({ ...WHICH, version: n('第幾個版本：1 是最近的一份；不給就回到最近一份') }, ['id'])),
  T('delete_note', '刪除筆記', 'delete', 'trash-2', '把筆記移到垃圾桶，30 天內可以放回來。', obj(MANY), { bulk: count })
];
