// 給芝芝與自動化用的分享工具。
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';

const WAYS = ['text', 'image', 'qr', 'site'];
// 「把番茄鐘的做法做成圖片分享」「分享番茄鐘的做法成一張圖」。照片、影片、表格要做成圖片是別的功能
const FORM = '(?:分享)?(圖片|長圖|一?張圖片?|圖卡|QR ?code|QR|網站|網頁)', SAY = new RegExp(`^(?:請|幫我|麻煩|可以)*(?:把|將)?[「『《 ]*(.{1,40}?)[」』》 ]*(?:做成|變成|存成|轉成|弄成|輸出成)\\s*${FORM}(?:來|去|並|再|拿去|好)*(?:分享|傳|發|貼|給(?:別人|大家|朋友|同學|同事).{0,4})?(?:出去|出來|給(?:別人|大家|朋友|同學|同事))?(?:看)?$`, 'i'), SHARE = new RegExp(`^(?:請|幫我|麻煩|可以)*(?:分享|傳)[「『《 ]*(.{1,40}?)[」』》 ]*(?:做成|變成|成|用)\\s*${FORM}$`, 'i');
// 否定句不是要分享：「不要把會議記錄做成圖片」「會議記錄先不要做成圖片」。只看開頭和動詞前面，筆記名稱裡本來就有「不要」的不擋
const NO = /^(?:先)?(?:不要|不用|不必|不想|別)(?:再)?(?:把|將)|(?:不要|不用|不必|不想|不能|還沒|先別|^別)$/;
const NOT_NOTE = /影片|錄音|錄影|照片|相片|圖片|截圖|簡報|試算表|表格|資料庫|日程|行程|課表|日曆|字幕|網址|連結|畫布|支出|收入|花費|便利貼|這段(?:話|文字)/;
export default [{
  name: 'share_note', title: '分享筆記', perm: 'share', desc: '把一則筆記做成可以給別人的樣子：text 回傳 Markdown 文字、image 打開做圖片的畫面、qr 打開做 QR 的畫面、site 打開做網站的畫面。不會產生雲端網址；上鎖的不能分享',
  params: { type: 'object', properties: { note: { type: 'string', description: '筆記的名稱或編號' }, as: { type: 'string', enum: WAYS } }, required: ['note'] }, brief: (a) => { const n = store.peek(a.note); return `分享「${n ? titleOf(n) : a.note}」`; },
  match: (s) => { const m = SAY.exec(s.trim()) || SHARE.exec(s.trim()), what = m?.[1].replace(/(?:的)?(?:這|那)(?:一)?[則篇份張頁](?:筆記)?$/, ''); return m && !NO.test(m[1].trim()) && !NOT_NOTE.test(what) ? { args: { note: what || m[1], as: /網站|網頁/.test(m[2]) ? 'site' : /圖/.test(m[2]) ? 'image' : 'qr' }, score: /分享|給別人|給大家|給朋友/.test(s) ? .9 : .8 } : null; },
  async run({ note, as = 'text' }) {
    const { findNote, nameOf, wordsOf } = await import('../data.mjs'), n = findNote(note), { checkShare } = await import('./check.mjs'); if (n.sealed) throw new Error(`「${nameOf(n)}」上了鎖，先由你打開並拿掉鎖才能分享。`);
    if (as === 'site') return { message: '在這一頁選好樣子就能產生網站', open: '#/notes/share/site' + (n.folderId ? '?folder=' + n.folderId : '') };
    if (as !== 'text') { const { openShare } = await import('./index.mjs'); await openShare([n.id], as); return { message: as === 'image' ? '選一個版型，再存下來' : 'QR 做好了，可以存成圖片', ids: [n.id] }; }
    // 交出去的文字先把密碼、證件號碼遮起來，並說明遮了哪些
    const { ready, wordsFor } = await import('./pack.mjs'), found = checkShare([n], wordsOf).found, text = wordsFor(await ready(n.id, { mask: true }));
    return { message: found.length ? `裡面的${[...new Set(found.map((f) => f.kind))].join('、')}先遮起來了` : '這是可以貼給別人的版本', data: { text, masked: found.length }, ids: [n.id] };
  }
}];
