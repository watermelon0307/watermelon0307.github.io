// 其他 App 的匯出檔：幕布、flomo、Memos、行事曆、Google Keep、CSV，以及同一個網站裡的餘溫。
import { newBlock, tokensToInline } from '../../fmt/blocks.mjs';
import { Batch, IntakeError } from './batch.mjs';
import { addTable } from './table.mjs';

const decoder = new TextDecoder(), textOf = (d) => (typeof d === 'string' ? d : decoder.decode(d)), stem = (p) => p.split('/').pop().replace(/\.[^.]+$/, ''), iso = (ms) => (ms && Number.isFinite(+new Date(ms)) ? new Date(ms).toISOString() : undefined);
const plain = (text) => tokensToInline([{ t: 'text', text }]), lines = (s) => String(s || '').replace(/\r/g, '').split('\n'), para = (s) => lines(s).filter((l, i, a) => l.trim() || (i && a[i - 1].trim())).map((l) => newBlock('paragraph', { content: plain(l) }));
const firstLine = (s) => lines(s).map((l) => l.replace(/^[#>\-*\s]+/, '').replace(/(^|\s)#\S+/g, '$1').trim()).find(Boolean)?.slice(0, 40) || '', excerptOf = (blocks) => blocks.map((b) => (typeof b.content === 'string' ? b.content : '')).filter(Boolean).join(' ').slice(0, 90), when = (at, to = at) => ({ ...(iso(at) ? { createdAt: iso(at), updatedAt: iso(to) || iso(at) } : {}) });

export async function mubu(files) {
  const { parseXml, child, children } = await import('../../fmt/xml.mjs'), list = Object.entries(files).filter(([p]) => /\.(?:opml|xml)$/i.test(p)); if (!list.length) throw new IntakeError('這裡面沒有 OPML 檔', ['在幕布打開文件 → 右上角「…」→ 匯出 → 選 OPML', '好幾份可以一起選']);
  const { mdToBlocks } = await import('../../fmt/md.mjs'), b = new Batch('mubu', '幕布'), folderId = list.length > 1 ? b.folder() : null, strip = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  for (const [path, data] of list) {
    let doc; try { doc = parseXml(textOf(data)); } catch { throw new IntakeError(`「${path.split('/').pop()}」讀不懂`, ['確認匯出時選的是 OPML']); } const root = doc.tag === 'opml' ? doc : child(doc, 'opml'), body = child(root, 'body'); if (!body) throw new IntakeError(`「${path.split('/').pop()}」不是 OPML`, ['在幕布匯出時選 OPML']);
    const title = (child(child(root, 'head'), 'title')?.children || []).map((c) => c.text || '').join('').trim() || stem(path), out = [], one = (n, deep) => { const a = n.attrs || {}, text = strip(a.text || a.title || a._mubu_text).trim(), note = strip(a._note || a._mubu_note).trim(), pad = '\t'.repeat(deep), done = a._complete === 'true' || a.finish === 'true'; out.push(`${pad}- ${done ? '[x] ' : ''}${plain(text).replace(/\n/g, ' ')}`); if (note) for (const l of lines(note)) if (l.trim()) out.push(`${pad}\t- *${plain(l.trim())}*`); for (const c of children(n, 'outline')) one(c, deep + 1); };
    for (const n of children(body, 'outline')) one(n, 0); const got = mdToBlocks(out.join('\n')), blocks = Array.isArray(got) ? got : got.blocks; b.add('note', path, { title, blocks, folderId, excerpt: excerptOf(blocks) });
  }
  return b;
}
export async function flomo(files, times, list) {
  const { readFlomo, toNotes } = await import('../../connect/flomo-import.mjs'), file = list.find((f) => /\.(?:zip|html?)$/i.test(f.name)) || list[0], got = await readFlomo(file), b = new Batch('flomo', 'flomo'), folderId = b.folder(), notes = await toNotes(got, (blob, o) => b.file(blob, o.name));
  const seen = new Map(); got.memos.forEach((m, i) => { const n = notes[i], key = `${m.at ? +m.at : ''}:${m.text}`, k = (seen.get(key) || 0) + 1; seen.set(key, k); const blocks = [...n.blocks, ...n.files.map((f) => newBlock(f.type, f.type === 'audio' ? { blobId: f.blobId, title: f.name } : { blobId: f.blobId }))]; b.add('note', `${key}:${k}`, { title: n.title, tags: n.tags, folderId, blocks, excerpt: excerptOf(blocks), ...when(m.at && +m.at) }); }); return b;
}
async function memoNotes(b, memos) { const { mdToBlocks } = await import('../../fmt/md.mjs'), folderId = b.folder(); for (const m of memos) { const text = m.text ?? m.content ?? '', at = Date.parse(m.at || m.createTime || m.displayTime || '') || (m.createdTs ? m.createdTs * 1000 : 0), got = mdToBlocks(text), blocks = Array.isArray(got) ? got : got.blocks; if (!text.trim()) continue; b.add('note', String(m.id || m.name || m.uid || at + text), { title: firstLine(text) || 'memo', tags: m.tags || [...text.matchAll(/(?:^|\s)#([^\s#,，。]+)/g)].map((x) => x[1]), folderId, blocks, excerpt: excerptOf(blocks), pinned: !!m.pinned, ...when(at) }); } return b; }
export async function memos(files, times, list, { connId } = {}) {
  const b = new Batch('memos', 'Memos'); if (connId) { const { runAction } = await import('../../connect/index.mjs'); return memoNotes(b, (await runAction(connId, 'list_memos', { days: 0, limit: 5000 })).memos); }
  const all = Object.entries(files).filter(([p]) => /\.json$/i.test(p)).flatMap(([, d]) => { try { const j = JSON.parse(textOf(d)); return Array.isArray(j) ? j : j.memos || j.data || []; } catch { return []; } }).filter((m) => m && (m.content || m.text)); if (!all.length) throw new IntakeError('這裡面沒有 Memos 的內容', ['可以先到「應用連接」連上你的 Memos，再回來匯入']); return memoNotes(b, all);
}
export async function ics(files) {
  const { parseICS } = await import('../../cal/ics.mjs'), b = new Batch('ics', '行事曆'), list = Object.entries(files).filter(([p]) => /\.(?:ics|ical|ifb)$/i.test(p)); if (!list.length) throw new IntakeError('這裡面沒有行事曆檔', ['要選 .ics 檔', 'Google 日曆：設定 → 匯入與匯出 → 匯出，下載的 zip 直接選進來就好']);
  const add = (kind, o) => { const { id, ...rest } = o; b.add(kind, o.uid || `${o.title}:${o.startAt || o.due || ''}`, rest); }; for (const [, data] of list) { const got = parseICS(data); got.events.forEach((e) => add('event', e)); got.tasks.forEach((t) => add('task', t)); b.warnings.push(...got.warnings.map((w) => w.message)); } if (!b.objects.length) throw new IntakeError('這份行事曆是空的', ['確認匯出的是你平常在用的那一個行事曆']); return b;
}
export async function keep(files) {
  const list = Object.entries(files).filter(([p]) => /(?:^|\/)Keep\/[^/]+\.json$/i.test(p) || /\.json$/i.test(p)).map(([p, d]) => { try { return [p, JSON.parse(textOf(d))]; } catch { return null; } }).filter((x) => x && (x[1].textContent !== undefined || x[1].listContent || x[1].userEditedTimestampUsec)); if (!list.length) throw new IntakeError('這裡面沒有 Google Keep 的記事', ['到 takeout.google.com 只勾選 Keep，匯出', '下載的 zip 直接選進來，不用解開']);
  const b = new Batch('keep', 'Google Keep'), folderId = b.folder(); let binned = 0;
  for (const [path, n] of list) {
    if (n.isTrashed) { binned++; continue; } const dir = path.slice(0, path.lastIndexOf('/') + 1), blocks = [...(n.listContent || []).map((x) => newBlock('checkbox', { content: plain(x.text || ''), checked: !!x.isChecked })), ...(n.textContent ? para(n.textContent) : [])];
    for (const a of n.attachments || []) { const base = dir + a.filePath, name = Object.keys(files).find((k) => k === base) || Object.keys(files).find((k) => stem(k) === stem(base) && k.startsWith(dir) && !/\.(?:json|html)$/i.test(k)); if (name) blocks.push(newBlock(/^audio/.test(a.mimetype) ? 'audio' : 'image', { blobId: await b.file(files[name], a.filePath, a.mimetype) })); } for (const l of n.annotations || []) if (l.url) blocks.push(newBlock('paragraph', { content: `[${plain(l.title || l.url)}](${l.url})` }));
    const made = (n.createdTimestampUsec || n.userEditedTimestampUsec || 0) / 1000; b.add('note', `${n.createdTimestampUsec || path}`, { title: n.title || firstLine(n.textContent || n.listContent?.[0]?.text) || '記事', tags: (n.labels || []).map((l) => l.name), pinned: !!n.isPinned, archived: !!n.isArchived, folderId, blocks, excerpt: excerptOf(blocks), ...when(made, (n.userEditedTimestampUsec || 0) / 1000) });
  }
  if (binned) b.warnings.push(`${binned} 則在 Keep 的垃圾桶，沒有帶過來`); return b;
}
export async function csv(files) { const { decodeText } = await import('../../calc/csv.mjs'), list = Object.entries(files).filter(([p]) => /\.(?:csv|tsv|txt)$/i.test(p)); if (!list.length) throw new IntakeError('這裡面沒有 CSV 檔', ['Excel 檔可以到「資料庫」頁面直接匯入']); const b = new Batch('csv', '表格'); for (const [path, d] of list) await addTable(b, stem(path), stem(path), decodeText(d).text); return b; }

// ── 餘溫：同一個網站，按了才讀，只讀不改。上鎖、私密、已刪除的不碰 ──
const store = () => { try { return globalThis.localStorage; } catch { return null; } }, read = (k) => { try { return JSON.parse(store()?.getItem(k) || 'null'); } catch { return null; } };
export const hasWarmth = () => !!(store()?.getItem('warmth.notes') || store()?.getItem('warmth.diary'));
const dataFile = (url) => { const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(url || ''); return m ? new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }) : null; }, OTHER = { mus: '歌', video: '影片', voice: '錄音', file: '檔案', draw: '手繪', ledger: '記帳', mood: '心情' };
async function warmBlock(b, x, left) {
  const v = plain(x.v || ''); if (/^h[1-3]$/.test(x.t)) return [newBlock('heading', { content: v, level: +x.t[1] })]; if (x.t === 'todo') return [newBlock('checkbox', { content: v, checked: !!x.d })]; if (x.t === 'bul') return [newBlock('bullet', { content: v })]; if (x.t === 'num') return [newBlock('numbered', { content: v })]; if (x.t === 'quote') return [newBlock('quote', { content: v })]; if (x.t === 'div') return [newBlock('divider')];
  if (x.t === 'toggle') return [newBlock('toggle', { content: v }), ...para(x.body).map((p) => ({ ...p, indent: 1 }))]; if (x.t === 'table' && Array.isArray(x.rows)) return [newBlock('table', { rows: x.rows.map((r) => r.map((c) => plain(String(c ?? '')))) })]; if (x.t === 'link' && x.url) return [newBlock('paragraph', { content: `[${v || plain(x.url)}](${x.url})` })];
  if (x.t === 'img') { const f = dataFile(String(x.src || '').startsWith('img:') ? store().getItem('warmth.notes.img.' + x.src.slice(4)) : x.src); if (f) return [newBlock('image', { blobId: await b.file(f, '餘溫的照片'), caption: plain(x.cap || '') })]; }
  if (OTHER[x.t]) { left.set(OTHER[x.t], (left.get(OTHER[x.t]) || 0) + 1); return v ? [newBlock('paragraph', { content: v })] : []; } return v ? [newBlock('paragraph', { content: v })] : [];
}
export async function warmth() {
  const b = new Batch('warmth', '餘溫'), left = new Map(), db = read('warmth.notes'), diary = read('warmth.diary'); let shut = 0;
  if (db?.notes?.length) {
    const top = b.folder('餘溫筆記'), names = new Map((db.folders || []).map((f) => [f.id, f.name || f.t || f.title])), tags = new Map((db.tags || []).map((t) => (typeof t === 'object' ? [t.id, t.name || t.t] : [t, t])));
    for (const n of db.notes) { if (n.del) continue; if (n.lock || n.private || n.hidden || n.share?.priv) { shut++; continue; } const blocks = (await Promise.all((n.blocks || []).map((x) => warmBlock(b, x, left)))).flat(); if (!n.title && !blocks.length) continue; const name = names.get(n.folder); b.add('note', 'note:' + n.id, { title: n.title || firstLine(blocks.map((x) => x.content || '').join('\n')) || '未命名', blocks, tags: (n.tags || []).map((t) => tags.get(t) || t).filter((t) => typeof t === 'string'), pinned: !!n.pin, archived: !!n.arch, folderId: name ? b.folder(name, top, 'warm:' + n.folder) : top, excerpt: excerptOf(blocks), ...when(n.made || n.at, n.at) }); }
  }
  for (const k of diary?.books || []) {
    if (k.vault || k.priv || k.pin) { shut++; continue; } const blocks = []; for (const [i, p] of (k.pages || []).entries()) { const texts = (p.items || []).filter((x) => x.k === 'text' && !x.hide && String(x.t || '').trim()), photos = (p.items || []).filter((x) => x.k === 'photo'); if (!texts.length && !photos.length) continue; blocks.push(newBlock('heading', { content: `第 ${i + 1} 頁`, level: 2 }), ...texts.sort((a, c) => a.y - c.y).flatMap((x) => para(x.t))); for (const x of photos) { const f = dataFile(x.src || x.u); if (f) blocks.push(newBlock('image', { blobId: await b.file(f, '日記的照片') })); } }
    if (blocks.length) b.add('note', 'diary:' + k.id, { title: k.title || '日記', tags: ['日記'], blocks, folderId: b.folder('餘溫日記'), excerpt: excerptOf(blocks), ...when(k.created, k.opened) });
  }
  if (shut) b.warnings.push(`${shut} 個上鎖或私密的沒有帶過來`); for (const [name, n] of left) b.warnings.push(`${n} 個${name}區塊只帶了文字，原本的還在餘溫`); if (!b.objects.some((o) => o.kind === 'note')) throw new IntakeError('餘溫裡沒有可以帶過來的筆記或日記', shut ? [`有 ${shut} 個上鎖的，先在餘溫解鎖再試`] : ['要用同一個帳號打開餘溫寫過筆記，才找得到']); return b;
}
