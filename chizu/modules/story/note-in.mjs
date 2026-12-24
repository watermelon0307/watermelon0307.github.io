// 筆記變分鏡：分鏡表一列一格；劇本照「場次、△ 動作、名字、台詞」拆；都不是就一段一格。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { toast } from '../../core/ui.mjs';
import { eachBlock } from '../notes/data.mjs';
import { castFor, create, newShot } from './data.mjs';
import { MOVES, SIZES } from './camera.mjs';
import { readLines } from './model.mjs';
import { scriptShots, secs } from './script-in.mjs';

// 粗體、連結這些記號不進分鏡，只留字
const words = (s) => String(s ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1').replace(/(\*\*|__|~~|==|`)/g, '').replace(/<br\s*\/?>/gi, '\n').trim();
const SCENE = /^(?:第\s*[\d一二三四五六七八九十百]+\s*[場幕景]|場景?\s*[\d一二三四五六七八九十]+|S(?:cene)?\s*\d+|INT\.|EXT\.|[內外]景)/i;
// 「第 1 場　內景．咖啡店　日」→「內景．咖啡店　日」
const place = (t) => t.replace(/^(?:第\s*[\d一二三四五六七八九十百]+\s*[場幕景]|場景?\s*[\d一二三四五六七八九十]+|S(?:cene)?\s*\d+)[\s　.:：、-]*/i, '').trim() || t;
const COLS = [['no', /^(?:#|鏡|鏡號|格|編號|no\.?|順序)$/i], ['sec', /^(?:秒|秒數|時間|長度|時長)/], ['scene', /^(?:場|場次|場景|地點)/], ['cam', /鏡位|景別|運鏡|鏡頭|攝影/], ['line', /對白|台詞|旁白|對話/], ['sound', /聲音|音效|音樂|配樂/], ['act', /畫面|內容|動作|描述|發生/]];
const SIZE = [['大遠景', /大遠/], ['大特寫', /大特/], ['遠景', /遠/], ['全景', /全景|全身/], ['近景', /近景|近|胸/], ['特寫', /特寫|特/], ['中景', /中/]], MOVE = [['推近', /推/], ['拉遠', /拉/], ['左搖', /左搖|搖左/], ['右搖', /右搖|搖右|搖/], ['跟拍', /跟/], ['上移', /上移|升/], ['下移', /下移|降/], ['手持', /手持/]];
const oneOf = (list, all, t) => all.find((x) => t.includes(x)) || list.find(([, re]) => re.test(t))?.[0];
/** 「遠／中／近／特寫，推／拉／搖」是模板裡讓人圈的選項，還沒圈就當沒寫 */
const camera = (t) => (/[／/].+[／/]/.test(t) ? {} : { ...(oneOf(SIZE, SIZES, t) && { size: oneOf(SIZE, SIZES, t) }), ...(oneOf(MOVE, MOVES, t) && { move: oneOf(MOVE, MOVES, t) }) });
const spoken = (t, cast) => {
  const m = /^(?:音效|音樂|BGM|SE)[：:]\s*(.+)$/i.exec(t); if (m) return { sound: m[1] }; const [l] = readLines(t, cast); if (l?.who) return { who: l.who, line: l.text };
  const n = /^([^：:（(「，。！？\s]{1,10})(?:[（(][^）)]*[）)])?\s*[：:]\s*(.+)$/s.exec(t); return n ? { who: n[1] === '旁白' ? '' : n[1], line: n[2] } : { line: t.replace(/^「([\s\S]+)」$/, '$1') };
};

/** 一張表 → 鏡頭；看不出是分鏡表回 null */
export function tableShots(rows, cast = [], scene = '') {
  const head = (rows?.[0] || []).map(words), cols = head.map((h) => COLS.find(([, re]) => re.test(h))?.[0]); if (!cols.includes('act') || !cols.some((c) => ['cam', 'line', 'sound', 'sec'].includes(c))) return null;
  const out = []; for (const row of rows.slice(1)) {
    const d = { scene }; row.forEach((x, i) => {
      const t = words(x), k = cols[i]; if (!t || !k || k === 'no') return; if (k === 'act') d.act = [d.act, t].filter(Boolean).join('、'); else if (k === 'scene') d.scene = scene = t; else if (k === 'sec') { const n = parseFloat(t.replace(/[^\d.]/g, '')); if (n > 0) d.sec = Math.min(600, Math.max(0.5, n)); }
      else if (k === 'cam') Object.assign(d, camera(t)); else if (k === 'sound') d.sound = t; else { const s = spoken(t, cast); if (s.sound) d.sound = [d.sound, s.sound].filter(Boolean).join('、'); else Object.assign(d, s); }
    });
    if (d.act || d.line || d.sound) out.push(newShot({ ...d, ...(!d.sec && { sec: Math.max(secs(d.line || ''), secs(d.act || '', 2)) }) }));
  }
  return out;
}

const LISTS = ['bullet', 'numbered', 'checkbox', 'quote'], TEXT = ['paragraph', 'toggle', ...LISTS];
const flat = (blocks) => { const out = []; eachBlock(blocks, (b) => out.push(b)); return out; };
/** 「**甲**」自己一行、下面是語氣和台詞 → 「甲（語氣）：台詞」 */
function talk(raw) {
  const rows = String(raw || '').split('\n').map((r) => r.trim()).filter(Boolean), m = rows.length > 1 && /^(?:\*\*|__)([^*_：:]{1,12})(?:\*\*|__)$/.exec(rows[0]); if (!m) return rows.map(words).filter(Boolean);
  const mood = /^[（(]([^）)]+)[）)]$/.exec(rows[1])?.[1], say = rows.slice(mood ? 2 : 1).map(words).join(''); return say ? [`${m[1]}${mood ? `（${mood}）` : ''}：${say}`] : [];
}
/** 純函式：筆記的區塊 → 鏡頭 */
export function blockShots(blocks, cast = []) {
  const list = flat(blocks), out = []; let scene = ''; const tables = list.filter((b) => b.type === 'table').map((b) => [b, tableShots(b.rows, cast)]).filter(([, s]) => s);
  if (tables.length) { for (const b of list) { if (b.type === 'heading') scene = place(words(b.content)); else if (tables.some(([t]) => t === b)) out.push(...tableShots(b.rows, cast, tables.length > 1 ? scene : '')); } return out; }
  // 有場次的劇本：場次底下才是戲，「這一場」「檢查」那種整理用的小節跳過
  const play = list.some((b) => (b.type === 'heading' && SCENE.test(words(b.content))) || /^\s*[△▲]/.test(b.content || '')), rows = []; let on = !list.some((b) => b.type === 'heading' && SCENE.test(words(b.content)));
  for (const b of list) {
    const t = words(b.content); if (b.type === 'heading') { const yes = SCENE.test(t); if (play) on = yes || (on && !rows.length); if (t && (yes || !play)) rows.push(`【${place(t).replace(/[【】]/g, '')}】`); continue; }
    if (on && t && TEXT.includes(b.type) && !(play && LISTS.includes(b.type))) rows.push(...talk(b.content));
  }
  return scriptShots(rows.join('\n'), cast);
}
/** 筆記 → 新的分鏡。讀不出東西就說一聲，不留一份空的 */
export async function shotsFromNote(id, { workId = null, title } = {}) {
  const n = store.peek(id); if (!n || n.kind !== 'note' || n.deletedAt) throw new Error('找不到這則筆記。'); if (n.sealed) throw new Error('這則筆記上了鎖，先打開才讀得到內容。');
  const shots = blockShots(n.blocks, castFor({ workId })); if (!shots.length) throw new Error('這則筆記還沒有可以拆成分鏡的內容。寫幾行劇本，或在分鏡表填上畫面。');
  const name = titleOf(n); return create('shots', { title: title || (/分鏡/.test(name) ? name : `${name} 分鏡`), workId, shots, fromNote: id });
}
/** 筆記的選單、「從筆記拿」用：做好就打開 */
export async function openFromNote(id, pane) { try { const o = await shotsFromNote(id); toast(`拆成 ${o.shots.length} 格`, { undo: true }); pane.go('#/story/b/' + o.id); return o; } catch (e) { toast(e.message, { tone: 'warn' }); return null; } }
