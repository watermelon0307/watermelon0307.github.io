// 一件東西是什麼、什麼時候的、什麼顏色、裡面有什麼、跟誰有關：拿來對照一句話裡的條件。算一次就記著，改過會重算。
import { kindInfo } from '../registry.mjs';
import { store } from '../store.mjs';
import { dateOf, today } from '../time.mjs';
import { fold } from '../../text/hans.mjs';
import { aboutOf } from '../../modules/files/about.mjs';
import { docOf, fileNamesOf, filesOf } from './gather.mjs';
import { COLORS } from './sense.mjs';
import { tintsOf } from './tint.mjs';

const KIND = { sticky: ['sticky', 'note'], deck: ['card'], wall: ['canvas'], board: ['canvas'], talk: ['chat'], maildraft: ['mail'], letter: ['mail'], expense: ['receipt'], quotation: ['doc'], clip: ['link'], bookmark: ['link'], tabset: ['link'], textbook: ['book', 'pdf'], paper: ['pdf', 'file'], jbook: ['book'], thought: ['idea'], calcsheet: ['sheet'], dataset: ['sheet'], collection: ['sheet'], photoalbum: ['image'], story: ['note'], prompt: ['note'], memo: ['note'] };
const EXT = [['image', 'jpe?g|png|gif|webp|avif|hei[cf]|svg|bmp|tiff?|psd|procreate'], ['audio', 'mp3|m4a|wav|ogg|opus|flac|aac'], ['video', 'mp4|mov|webm|mkv|avi|m4v'], ['model', 'glb|gltf|obj|fbx|stl|blend|vrm|pmx|pmd|3mf|dae|usdz'], ['pdf', 'pdf'], ['doc', 'docx?|odt|rtf|pages'], ['sheet', 'xlsx?|csv|ods|numbers'], ['slide', 'pptx?|odp|key'], ['font', 'ttf|otf|woff2?'], ['book', 'epub|mobi|azw3'], ['code', 'm?js|ts|jsx|tsx|py|java|c|cpp|cs|go|rs|html|css|json|sh']].map(([id, re]) => [id, new RegExp(`^(?:${re})$`, 'i')]);
const TYPE = [['mindmap', /mind/], ['sheet', /sheet|table|database/], ['slide', /slide|deck|presentation/], ['ink', /ink|hand/], ['canvas', /canvas|whiteboard/], ['meeting', /meeting/], ['code', /code/], ['journal', /journal|diary|daily/], ['recipe', /recipe/], ['audio', /audio|voice/], ['idea', /idea|inspir/], ['model', /model|3d/], ['link', /^link$|web|bookmark/], ['image', /^image$|photo/], ['file', /^file$/]];
const HAS = { table: 'table', dataview: 'table', database: 'table', chart: 'chart', diagram: 'chart', mindmap: 'mindmap', image: 'image', gallery: 'image', checkbox: 'list', todo: 'list', code: 'code', terminal: 'code', json: 'code', audio: 'audio', video: 'video', math: 'math', ink: 'ink', file: 'file', pdf: 'file', embed: 'link', bookmark: 'link', link: 'link' };
const TONE = { cheese: 'yellow', caramel: 'brown', taro: 'purple', matcha: 'green', strawberry: 'pink', sea: 'blue', cocoa: 'brown', cream: 'cream', red: 'red', gray: 'gray', purple: 'purple', blue: 'blue', green: 'green', yellow: 'yellow', orange: 'orange', pink: 'pink' };

const extIn = (name) => /\.([a-z0-9]{1,8})$/i.exec(name || '')?.[1] || '', extOf = (o) => extIn(o.fileName || o.name || o.title);
function kindsOf(o) {
  const out = new Set([o.kind, ...(KIND[o.kind] || [])]), ext = extOf(o), type = String(o.assetType || o.mediaType || o.type || o.format || '').toLowerCase();
  if (o.kind === 'media' || o.kind === 'asset' || o.blobId || o.fileName) { out.add('file'); if (['image', 'audio', 'video'].includes(o.mediaType)) out.add(o.mediaType); for (const [id, re] of EXT) if (re.test(ext)) out.add(id); }
  if (o.kind === 'record') for (const n of fileNamesOf(o)) { out.add('file'); const e = extIn(n); for (const [id, re] of EXT) if (re.test(e)) out.add(id); }
  if (type && o.kind !== 'media') for (const [id, re] of TYPE) if (re.test(type)) out.add(id);
  if (o.kind === 'inbox' && o.files?.length) out.add('file');
  return out;
}
const kidsOf = (b) => [...(Array.isArray(b.children) ? b.children : []), ...(Array.isArray(b.columns) ? b.columns.flatMap((c) => (Array.isArray(c) ? c : c?.blocks || [])) : [])];
function hasOf(o) {
  const out = new Set(), see = (list, deep = 0) => { for (const b of list || []) { if (!b || typeof b !== 'object') continue; if (HAS[b.type]) out.add(HAS[b.type]); if (/https?:\/\//.test(b.content || '') || b.url) out.add('link'); if (deep < 6) see(kidsOf(b), deep + 1); } };
  if (Array.isArray(o.blocks)) see(o.blocks);
  if (o.checklist?.length) out.add('list'); if (o.reminders?.length) out.add('remind'); if (o.attachments?.length || o.files?.length || fileNamesOf(o).length) out.add('file'); if (o.url) out.add('link');
  if (o.kind === 'media') out.add(o.mediaType); if (o.elements?.some?.((e) => e?.type === 'ink' || e?.strokes)) out.add('ink');
  return out;
}
function colorsOf(o) {
  const out = new Set(), add = (s) => s.forEach((x) => out.add(x)), one = (v) => { if (TONE[v]) out.add(TONE[v]); else if (/^#/.test(v || '')) add(tintsOf([v])); };
  one(o.color); if (o.kind === 'sticky' || o.kind === 'journal') one(o.style); for (const k of ['pal', 'palette', 'colors']) if (Array.isArray(o[k])) add(tintsOf(o[k].map((x) => x?.hex || x)));
  if (o.kind !== 'note') for (const id of filesOf(o).slice(0, 6)) add(tintsOf(aboutOf(id).tint));
  return out;
}
const hourOf = (v) => (typeof v === 'string' && v.length > 10 ? new Date(v).getHours() : null);
function timesOf(o) {
  let when = null; try { when = kindInfo(o.kind).when?.(o); } catch { /* 日期壞掉就當沒有 */ }
  return [...new Set([o.createdAt, o.updatedAt, o.takenAt, o.startAt, o.date, o.doneAt, when].filter((v) => typeof v === 'string' || typeof v === 'number'))].map((v) => [dateOf(v), hourOf(v)]).filter((x) => x[0]);
}
const nameOfPerson = (p) => (typeof p === 'string' ? store.peek(p)?.title || p : p?.name || store.peek(p?.personId)?.title || '');
const whoOf = (o) => fold([o.assignee, ...(o.participants || []), ...(o.people || []), o.from, o.author, ...(o.links || []).map((l) => (store.peek(l?.to)?.kind === 'person' ? l.to : ''))].filter(Boolean).map(nameOfPerson).join('\n'));

const memo = new WeakMap();
/** 用到哪一項才算哪一項 */
export function factsOf(o) {
  let f = memo.get(o); if (f) return f;
  const make = { kinds: kindsOf, has: hasOf, colors: colorsOf, times: timesOf, who: whoOf, words: (x) => fold(`${x.title || ''}\n${(x.tags || []).join('\n')}\n${x.excerpt || x.content || x.note || ''}`.slice(0, 3000)), all: (x) => fold(docOf(x).text.slice(0, 30000)) }; f = { o };
  for (const k of Object.keys(make)) Object.defineProperty(f, k, { configurable: true, get() { const v = make[k](o); Object.defineProperty(f, k, { value: v }); return v; } });
  memo.set(o, f); return f;
}
export const forget = (o) => { if (o) memo.delete(o); };

const inRange = ([d, h], c) => { if (c.hours) { if (h === null) return false; const next = h < 5 && c.hours[1] > 24; if (next) { const p = new Date(d + 'T00:00'); p.setDate(p.getDate() - 1); d = dateOf(p); h += 24; } if (h < c.hours[0] || h >= c.hours[1]) return false; } return (!c.from || d >= c.from) && (!c.to || d <= c.to); };
const TINT_WORDS = Object.fromEntries(COLORS.map((c) => [c.id, fold(c.src).split('|')]));
const open = (o) => !['done', 'cancelled'].includes(o.status);
const STATE = { open: (o) => 'status' in o && open(o), done: (o) => o.status === 'done', late: (o) => !!o.due && o.due < today() && open(o), pinned: (o) => !!o.pinned, archived: (o) => !!o.archived, important: (o) => ['critical', 'high'].includes(o.priority) || !!o.pinned || !!o.starred };
/** 這個條件符不符合。deep：連內文都看（一筆一筆翻全文比較慢，只對已經找到的用） */
export function meets(f, c, deep = false) {
  if (c.type === 'time') return f.times.some((x) => inRange(x, c));
  if (c.type === 'kind') return f.kinds.has(c.value);
  if (c.type === 'has') return f.has.has(c.value) || (c.value === 'image' && f.kinds.has('image'));
  if (c.type === 'state') return !!STATE[c.value]?.(f.o);
  if (c.type === 'who') { const n = fold(c.value); return f.who.includes(n) || f.words.includes(n) || (deep && f.all.includes(n)); }
  if (c.type === 'color') return f.colors.has(c.value) || TINT_WORDS[c.value].some((w) => f.words.includes(w) || (deep && f.all.includes(w + '色')));
  return true;
}
/** 差在哪裡，一句話 */
export function differs(f, c) {
  // 要的也在同一個月，只說「12 月的」看不出差在哪，連日期一起說
  if (c.type === 'time') { const d = f.times.at(0)?.[0]; if (!d) return '時間不同'; const day = [c.from, c.to].some((x) => x?.slice(0, 7) === d.slice(0, 7)) ? ` ${+d.slice(8, 10)} 日` : ''; return `${+d.slice(0, 4) === new Date().getFullYear() ? '' : +d.slice(0, 4) + ' 年 '}${+d.slice(5, 7)} 月${day}的`; }
  const l = /^[A-Za-z0-9]/.test(c.label) ? ' ' + c.label : c.label; return c.type === 'kind' ? `不是${l}` : c.type === 'has' ? `沒${l}` : c.type === 'color' ? `看不出${l}` : c.type === 'who' ? `沒提到${l}` : `不是「${c.label}」`;
}
