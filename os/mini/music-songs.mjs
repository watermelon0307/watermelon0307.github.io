// 站內原創曲、歌詞時間軸、接下來的順序。純資料與計算，不碰畫面。
// 原創曲用電台那九首的譜（os/air/music.mjs），在這台裝置上現做成聲音，不用下載；一首 48 秒的曲子放兩遍，96 秒。
import { trackNames } from '../air/music.mjs';
import { marks } from './store.mjs';

export const ORIGINALS = [['orbit', '夜裡飄著的合成音'], ['paper', '輕快的撥弦'], ['signal', '海邊的長音'], ['rain', '雨天的小調'], ['sunrise', '清晨的節拍'], ['pool', '水面的迴音'], ['kite', '風大的午後'], ['midnight', '老唱機的搖擺'], ['garden', '睡前的和聲']].map(([key, mood]) => ({ key, mood, title: trackNames[key] }));
export const LONG = 96;
let one = null;
/** 原創曲的聲音 → blob 網址。只留最近一首 */
export async function originalURL(key) {
  if (one?.key === key) return one.url;
  const { makePcm, wavFormat } = await import('../air/wav.mjs'), pcm = await makePcm(key, { compact: false });
  if (one) { const old = one.url; setTimeout(() => URL.revokeObjectURL(old), 20000); }
  one = { key, url: URL.createObjectURL(new Blob([wavFormat(false).header(LONG * 1000), pcm, pcm], { type: 'audio/wav' })) }; return one.url;
}

/** 歌詞：有 [分:秒] 就跟著走，沒有就是一整篇。→ { timed, lines: [{ t, text }] } */
export function lyrics(text) {
  const out = []; let timed = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)], words = raw.replace(/\[[^\]]*\]/g, '').trim();
    if (tags.length) { timed = true; for (const m of tags) out.push({ t: +m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0), text: words }); } else if (words) out.push({ t: null, text: words });
  }
  if (!timed) return { timed, lines: out };
  return { timed, lines: out.filter((x) => x.t != null).sort((a, b) => a.t - b.t) };
}
export const lineAt = (l, pos) => { let i = -1; for (let k = 0; k < l.lines.length && l.lines[k].t <= pos + .15; k++) i = k; return i; };

/** 接下來的順序：還沒放過的照 順序／票數／輪流，後面接放過的。規則跟伺服器的 warmth_link__stage_next 一樣 */
export function order(tracks, cur, how) {
  const wait = tracks.filter((x) => x.state !== 'done' && x.id !== cur), base = (a, b) => a.pos - b.pos || a.made - b.made || (a.id < b.id ? -1 : 1);
  if (how === 'vote') { const n = new Map(wait.map((x) => [x.id, marks(x, 'like').length])); return wait.sort((a, b) => n.get(b.id) - n.get(a.id) || base(a, b)); }
  if (how === 'turn') { const seat = new Map(), turn = new Map(); for (const x of tracks.filter((q) => q.state !== 'done').sort(base)) { const k = (seat.get(x.author) || 0) + 1; seat.set(x.author, k); turn.set(x.id, k); } for (const x of wait) if (!turn.has(x.id)) turn.set(x.id, 1); return wait.sort((a, b) => turn.get(a.id) - turn.get(b.id) || base(a, b)); }
  return wait.sort(base);
}
export const heard = (tracks, cur) => tracks.filter((x) => x.state === 'done' && x.id !== cur).sort((a, b) => (b.data.last || 0) - (a.data.last || 0));
export const ORDER = [['list', '順序'], ['vote', '票數'], ['turn', '輪流']];
