// 一整個資料夾的 Markdown：Notion 匯出、Obsidian、Logseq、一般 Markdown。都用 fmt/obsidian.mjs 的轉換，轉不過來的保留原文。
import { calTz } from '../../core/agenda.mjs';
import { Batch, IntakeError } from './batch.mjs';
import { addTable } from './table.mjs';
import { newBlock, LIST_TYPES } from '../../fmt/blocks.mjs';

const decoder = new TextDecoder(), textOf = (d) => (typeof d === 'string' ? d : decoder.decode(d)), isMd = (p) => /\.(?:md|markdown)$/i.test(p), HEAD = 4096;
/** files 裡的 Blob（資料夾選進來的附件）只拿開頭給轉換器看格式，內容留著原檔 */
async function vault(batch, files, times, { top, keyOf = (p) => p, keepVault = false } = {}) {
  const { vaultToObjects, linkResolver } = await import('../../fmt/obsidian.mjs'), slim = {}; for (const [k, v] of Object.entries(files)) slim[k] = v instanceof Blob ? new Uint8Array(await v.slice(0, HEAD).arrayBuffer()) : v;
  const got = vaultToObjects(slim, { times, tz: calTz() }), find = linkResolver(got); got.notes.forEach((n) => liftMedia(n, find)); const ids = new Map(), topId = top ? batch.folder(top) : null; for (const f of got.folders) ids.set(f.id, batch.id('folder', keyOf(f.vault.path))); for (const n of got.notes) ids.set(n.id, batch.id('note', keyOf(n.vault.path)));
  for (const a of got.attachments) { const raw = files[a.path] ?? Object.entries(files).find(([k]) => k.endsWith('/' + a.path))?.[1]; ids.set(a.id, await batch.file(raw ?? a.bytes, a.name, a.mime)); }
  batch.adopt([...got.folders.map(({ vault: _, ...f }) => ({ ...f, parentId: f.parentId || topId })), ...got.notes.map(({ vault: v, ...n }) => ({ ...n, folderId: n.folderId || topId, ...(keepVault || v.text ? { vault: { ...v, path: top ? `${top}/${v.path}` : v.path } } : {}) }))], ids); for (const { vault: { own, extra, path }, ...e } of got.events) batch.objects.push({ ...e, id: own ? e.id : batch.id('event', keyOf(path)), source: batch.from, ...(extra ? { vault: { extra } } : {}) });   // 有寫編號的就是原本那一件，不會多一份
  batch.warnings.push(...got.warnings.map((w) => `${w.path.split('/').pop()}：${w.message}`)); const loose = got.attachments.filter((a) => !got.notes.some((n) => JSON.stringify(n).includes(a.id))).length; if (loose) batch.warnings.push(`${loose} 個檔案沒有被任何筆記用到，沒有帶過來`); return got;
}
// 夾在一行字中間的圖片、錄音：芝芝裡要自己一塊才看得到，所以拿出來接在那一行後面
const INLINE = /!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)|!\[\[([^\]|#]+)[^\]]*\]\]/g, mediaType = (m) => (/^(image|audio|video)\//.exec(m || '')?.[1] || 'file'), decoded = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
function liftMedia(n, find) {
  n.blocks = n.blocks.flatMap((b) => {
    if (typeof b.content !== 'string' || !b.content.includes('![') || b.type === 'code') return [b]; const found = [], text = b.content.replace(INLINE, (all, alt, url, wiki) => { const name = wiki || decoded(url), a = /^[a-z][a-z0-9+.-]*:/i.test(name) ? null : find(name, n) || find(name.split('/').pop(), n); if (!a?.mime) return all; const type = mediaType(a.mime); found.push(newBlock(type, { blobId: a.id, ...(type === 'image' ? { caption: alt || '' } : type === 'file' ? { name: a.name, size: a.size, mime: a.mime } : { title: alt || a.name }) })); return ''; }).replace(/ {2,}/g, ' ').trim();
    return found.length ? [...(text ? [{ ...b, content: text }] : []), ...found.map((f) => ({ ...f, indent: (b.indent || 0) + (text && LIST_TYPES.has(b.type) ? 1 : 0) }))] : [b];
  });
}
const none = (files) => !Object.keys(files).some(isMd);

export async function obsidian(files, times) { if (none(files)) throw new IntakeError('這個資料夾裡沒有 Markdown 筆記', ['選 Obsidian 筆記庫最外面那一層資料夾']); const b = new Batch('obsidian', 'Obsidian'); await vault(b, files, times, { top: 'Obsidian', keepVault: true }); return b; }
export async function markdown(files, times) { if (none(files)) throw new IntakeError('這裡面沒有 Markdown 檔案', ['檔名結尾要是 .md']); const b = new Batch('markdown', 'Markdown'); await vault(b, files, times, { top: Object.keys(files).filter(isMd).length > 1 ? '匯入的筆記' : null }); return b; }

// ── Notion：檔名後面有 32 碼編號。拿掉才讀得懂，但同一層可能有兩頁同名，要分得開；資料庫是 CSV，變成真的資料庫 ──
const HEX = /[ _]+([0-9a-f]{32})(?=(?:_all)?(?:\.[A-Za-z0-9]+)?(?:$|\/))/g, PROP = /^[^\s:：][^:：\n]{0,40}: .*$/;
export async function notion(files, times) {
  if (none(files) && !Object.keys(files).some((k) => /\.csv$/i.test(k))) throw new IntakeError('這個壓縮檔裡沒有 Markdown', ['在 Notion 匯出時，格式選「Markdown 和 CSV」', '選成 PDF 或 HTML 的話，重新匯出一次']);
  const b = new Batch('notion', 'Notion'), clean = new Map(), taken = new Set(), tail = new Map(), keys = new Map(), out = {}, when = {}, tables = [];
  // 同名的加上數字；資料夾和它的頁面用同一個編號，所以會加到一樣的數字
  const seg = (part, dir) => part.replace(/[ _]+([0-9a-f]{32})((?:_all)?(?:\.[A-Za-z0-9]+)?)$/, (_, hex, ext) => { if (!tail.has(hex)) { const base = `${dir}/${part.slice(0, part.length - _.length)}`.toLowerCase(); let k = 1; while (taken.has(`${base}#${k}`)) k++; taken.add(`${base}#${k}`); tail.set(hex, k > 1 ? ` ${k}` : ''); } return tail.get(hex) + ext; });
  for (const path of Object.keys(files).sort()) { const parts = []; for (const s of path.split('/')) parts.push(seg(s, parts.join('/'))); clean.set(path, parts.join('/')); }
  for (const [path, name] of clean) {
    if (/\.csv$/i.test(path)) { if (/_all\.csv$/i.test(path) || !files[path.replace(/\.csv$/i, '_all.csv')]) tables.push([path, name.replace(/(?:_all)?\.csv$/i, '')]); continue; }
    const hex = [...path.matchAll(HEX)].at(-1)?.[1]; if (hex && path.replace(/\.[^./]+$/, '').endsWith(hex)) keys.set(name, hex); out[name] = isMd(path) ? textOf(files[path]).replace(/(?:%20|[ _])+([0-9a-f]{32})(?=(?:_all)?(?:\.[A-Za-z0-9]+)?[)#\/])/g, (_, h) => encodeURIComponent(tail.get(h) || '')) : files[path]; when[name] = times[path];
  }
  // 資料庫的每一列也會有一頁：上面是屬性，下面沒有內文的就不用另外放一則筆記
  const rows = new Map(tables.map(([, name]) => [name + '/', []])); for (const [name, data] of Object.entries(out)) { if (typeof data !== 'string') continue; const home = [...rows.keys()].find((d) => name.startsWith(d) && !name.slice(d.length).includes('/')); if (!home) continue; const lines = data.split('\n'), i = lines.findIndex((l, k) => k > 0 && l.trim() && !PROP.test(l)); if (i < 0) delete out[name]; else { const head = lines[0]; out[name] = `${head}\n\n${lines.slice(i).join('\n')}`; rows.get(home).push(name); } }
  if (Object.keys(out).length) await vault(b, out, when, { top: 'Notion', keyOf: (p) => keys.get(p) || keys.get(p + '.md') || p }); else b.folder('Notion');
  const at = new Map(b.objects.filter((o) => o.kind === 'note').map((o) => [o.id, o])); for (const [path, name] of tables) { const pages = new Map((rows.get(name + '/') || []).map((n) => [n.split('/').pop().replace(/\.md$/i, ''), at.get(b.id('note', keys.get(n) || n))])); await addTable(b, 'csv:' + ([...path.matchAll(HEX)].at(-1)?.[1] || name), name.split('/').pop(), textOf(files[path] instanceof Blob ? new Uint8Array(await files[path].arrayBuffer()) : files[path]), { link: (title) => pages.get(title.replace(/[\\/:*?"<>|]/g, ' ').trim()) || pages.get(title) }); }
  return b;
}

// ── Logseq：大綱式，內容都在「- 」後面，屬性寫成 key:: value ──
const JOURNAL = /(?:^|\/)journals\/(\d{4})[_-](\d{2})[_-](\d{2})\.md$/i, DROP = /^\s*(?:- )?(?:id|collapsed|logseq\.[\w.-]+|background-color|heading|ls-type|hl-[\w-]+)::\s*.*$/i, DONE = /^(\s*- )(?:DONE)\s+/, OPEN = /^(\s*- )(?:TODO|DOING|NOW|LATER|WAITING|IN-PROGRESS)\s+/, DEAD = /^(\s*- )(?:CANCELED|CANCELLED)\s+(.*)$/;
export function logseqMd(src, blocks = new Map()) {
  const lines = src.replace(/\r/g, '').split('\n'), head = {}, out = []; let i = 0, log = false;
  for (; i < lines.length; i++) { const m = /^(?:- )?([\w\u3040-\u9fff.-]+)::\s*(.*)$/.exec(lines[i]); if (m) { if (!DROP.test(lines[i])) head[m[1].toLowerCase()] = m[2].trim(); } else if (lines[i].trim()) break; }
  for (const raw of lines.slice(i)) {
    if (/^\s*:LOGBOOK:/.test(raw)) { log = true; continue; } if (log) { if (/^\s*:END:/.test(raw)) log = false; continue; } if (DROP.test(raw)) { if (/^\s*- /.test(raw)) continue; continue; }
    let l = raw.replace(DONE, '$1[x] ').replace(OPEN, '$1[ ] ').replace(DEAD, '$1[x] ~~$2~~').replace(/^(\s*)(SCHEDULED|DEADLINE): <([^>]+)>/, (_, s, k, d) => `${s}${k === 'DEADLINE' ? '期限' : '安排在'}：${d}`).replace(/^(\s*(?:- )?)([\w\u3040-\u9fff.-]+)::\s+(.*)$/, '$1$2：$3');
    l = l.replace(/\{\{embed\s+\[\[([^\]]+)\]\]\s*\}\}/g, '![[$1]]').replace(/(?:\{\{embed\s+)?\(\(([0-9a-f-]{36})\)\)(?:\s*\}\})?/g, (_, id) => blocks.get(id) ?? _).replace(/\{\{(?!embed)[^}]*\}\}/g, (s) => '`' + s + '`'); out.push(l);
  }
  return { text: out.join('\n').replace(/^\n+|\n+$/g, '') + '\n', head };
}
export async function logseq(files, times) {
  const mine = Object.keys(files).filter((p) => /(?:^|\/)(?:pages|journals)\/[^/]+\.md$/i.test(p)); if (!mine.length) throw new IntakeError('這不是 Logseq 的資料夾', ['選有 pages 和 journals 兩個資料夾的那一層', '檔案是 .org 的話，先在 Logseq 改成 Markdown 再匯出']);
  const b = new Batch('logseq', 'Logseq'), out = {}, when = {}, root = mine[0].replace(/(?:pages|journals)\/[^/]+$/i, ''), blocks = new Map(), titles = {};
  for (const p of mine) { let last = ''; for (const l of textOf(files[p]).split('\n')) { const id = /^\s*(?:- )?id::\s*([0-9a-f-]{36})/.exec(l); if (id) blocks.set(id[1], last); else if (l.trim()) last = l.replace(/^\s*(?:- )?(?:(?:TODO|DOING|DONE|NOW|LATER|WAITING)\s+)?/, '').trim(); } }
  for (const p of Object.keys(files)) {
    if (!p.startsWith(root) || /(?:^|\/)(?:logseq|\.git|whiteboards|draws)\//i.test(p)) continue; const rel = p.slice(root.length); if (!mine.includes(p)) { out[rel] = files[p]; when[rel] = times[p]; continue; }
    const { text, head } = logseqMd(textOf(files[p]), blocks), j = JOURNAL.exec(p), name = j ? `日誌/${j[1]}-${j[2]}-${j[3]}.md` : decodeURIComponentSafe(rel.replace(/^pages\//i, '')).replace(/___/g, '/'), tags = (head.tags || '').split(/[,，]\s*/).map((t) => t.replace(/[[\]#]/g, '').trim()).filter(Boolean), alias = (head.alias || '').split(/[,，]\s*/).map((t) => t.replace(/[[\]]/g, '').trim()).filter(Boolean);
    const extra = Object.entries(head).filter(([k]) => !['tags', 'alias', 'title', 'icon'].includes(k)), yaml = [tags.length && `tags: ${JSON.stringify(tags)}`, alias.length && `aliases: ${JSON.stringify(alias)}`, j && `date: ${j[1]}-${j[2]}-${j[3]}`, ...extra.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`)].filter(Boolean);
    const path = head.title && !j ? name.replace(/[^/]+$/, head.title.replace(/[\\/:*?"<>|#^[\]]/g, ' ').trim() + '.md') : name; if (!text.trim() && !yaml.length) continue; out[path] = (yaml.length ? `---\n${yaml.join('\n')}\n---\n` : '') + text.replace(/\]\(\.\.\/assets\//g, '](assets/'); when[path] = times[p]; titles[path] = rel;
  }
  await vault(b, out, when, { top: 'Logseq', keyOf: (p) => titles[p] || p }); return b;
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
