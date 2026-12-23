// 正在聽寫的這張紙。內容就是純文字（誰說的寫在段落開頭「小安：」），隨時存草稿，關掉再打開還在。
//   paper：{ text, multi 多人, digest, saved 已經存成哪則筆記 }　hearing：null 或 { at 插在第幾個字, tail 還在說的, who 現在是誰在說（使用者點的） }
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { stopSpeak } from '../../core/speech.mjs';
import { openEar } from './ear.mjs';
import { takeMic } from './mic.mjs';
import { append, clean, finish, setWho, splitWho } from './tidy.mjs';

const KEY = 'voice.draft', BLANK = { text: '', multi: false, digest: null, saved: null };
export const paper = signal(null), hearing = signal(null);
let ear = null, timer = 0, desk = null;                                           // desk：正在寫的位置 { before, after, end, at }
export async function openPaper() { if (!paper.peek()) { const d = await db.kvGet(KEY).catch(() => null); paper.value ||= { ...BLANK, ...d }; } return paper.peek(); }
export function change(p) { paper.value = { ...BLANK, ...paper.peek(), ...p }; clearTimeout(timer); timer = setTimeout(() => db.kvSet(KEY, paper.peek()).catch(() => {}), 300); }
/** 自己改字：整理過的重點就不準了，已存成筆記的也變回草稿 */
export const type = (text) => change({ text, digest: null, saved: null });
export const fresh = () => change({ ...BLANK, multi: paper.peek()?.multi });
const lastLine = (t) => t.slice(t.lastIndexOf('\n') + 1);

const rows = (t) => t.split('\n').length - 1, tell = (p) => { if (hearing.peek()) hearing.value = { ...hearing.peek(), ...p }; };
const opts = () => ({ tidy: settings.peek('voice.tidy', true), turn: paper.peek().multi });

/** 一句說完了，接到紙上。換人說就換一段，並寫上使用者點的名字 */
function add(seg) {
  const { who = '' } = hearing.peek() || {}, line = lastLine(desk.before), had = splitWho(line).who, gap = who && line && had !== who ? 99 : desk.end === null ? 3 : seg.t - desk.end; desk.before = append(desk.before, seg, gap, opts());
  if (who && !splitWho(lastLine(desk.before)).who) desk.before = setWho(desk.before, rows(desk.before), who); desk.end = seg.end; desk.at = performance.now();
}
const write = () => change({ text: desk.before + desk.after, digest: null, saved: null });
/** 開始聽。at 是游標位置，說的話會插在那裡；停下來想不會斷，直到 rest() */
export async function begin({ at, lang } = {}) {
  if (hearing.peek()) return; stopSpeak(); if (paper.peek()?.saved) fresh(); const all = paper.peek()?.text || '', cut = at ?? all.length, free = takeMic('dictate'); let used = 0; desk = { before: all.slice(0, cut), after: all.slice(cut), end: null, at: 0 }; hearing.value = { tail: '', who: '', at: cut };
  try {
    ear = await openEar({ who: 'voice', lang: lang || settings.peek('voice.lang', 'zh-TW'), onChange: ({ segs, draft }) => { const n = used; for (; used < segs.length; used++) add(segs[used]); if (used !== n) write(); tell({ tail: draft ? clean(draft, opts()) : '', at: desk.before.length }); } }); await ear.done;
  } finally { ear = null; free(); hearing.value = null; const t = finish(desk.before, opts()); if (t !== desk.before) { desk.before = t; write(); } desk = null; }
}
export const rest = () => ear?.stop();
/** 現在換誰說。點了就一直算他的，直到點別人；再點一次是「不確定」。剛說完、還沒標名字的那一段也算他的 */
export function sayWho(name) {
  const h = hearing.peek(); if (!h) return; const who = h.who === name ? '' : name; tell({ who }); const line = lastLine(desk.before);
  if (who && !h.tail && line && !splitWho(line).who && performance.now() - desk.at < 2500) { desk.before = setWho(desk.before, rows(desk.before), who); write(); tell({ at: desk.before.length }); }
}
