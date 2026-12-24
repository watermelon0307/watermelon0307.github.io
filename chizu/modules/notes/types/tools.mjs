// 給芝芝與自動化用的：把筆記換成別種。
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
const noteTitle = (ref) => { const o = store.peek(ref); return o ? titleOf(o) : ref; };

export default [{
  name: 'convert_note', title: '換成別種筆記', desc: '把一則筆記換成另一種：block_document 普通、markdown、list 清單、mindmap 心智圖、sheet 資料表、lesson 課堂、meeting 會議、canvas 畫布、code 程式碼、sticky 便利貼、reading 閱讀、journal 手帳、creative 創作。原本的樣子會留著，換得回去', perm: 'update', dry: (a) => a.note === '這則筆記',
  params: { type: 'object', properties: { note: { type: 'string', description: '筆記的名稱或編號' }, type: { type: 'string', description: '種類的編號或名稱' } }, required: ['note', 'type'] }, brief: (a) => `把「${noteTitle(a.note)}」換成${a.type}`,
  async preview({ note: ref, type }) { const { findNote, typeOf, nameOf } = await import('../data.mjs'), n = findNote(ref); return { text: '原本的樣子會留著，換得回去。', changes: [{ title: nameOf(n), field: '種類', before: typeOf(n.type).name, after: type }] }; },
  // 「把錄音變成心智圖」說的是錄音，不是一則叫「錄音」的筆記
  async match(s, ctx) {
    const m = /^(?:請|幫我)*把[「『 ]*(.{1,40}?)[」』 ]*(?:換成|變成|轉成|改成)\s*(心智圖|心智導圖|清單|Markdown|markdown|資料表|課堂|會議|畫布|便利貼|程式碼|手帳|日記)(?:筆記)?$/.exec(s.trim()); if (!m) return null;
    const { noteArg, saysHere, whichNote } = await import('../which.mjs'), type = m[2], w = await whichNote(m[1], ctx); if (w.id) return { args: { note: w.id, type }, score: .84 }; if (/(?:錄音|影片|音檔|照片|圖片)$/.test(m[1])) return null;
    const got = (saysHere(m[1]) || /筆記/.test(m[1]) || w.near?.length) && await noteArg(m[1], 'note', ctx, '換'); return got ? { ...got, args: { ...got.args, type }, score: .82 } : null;
  },
  async run({ note: ref, type }) {
    const { findNote, TYPES, nameOf } = await import('../data.mjs'), n = findNote(ref), want = String(type).trim().toLowerCase().replace(/筆記$/, ''), t = TYPES.find((x) => x.id === want) || TYPES.find((x) => [x.name, x.full].some((s) => s.toLowerCase().includes(want) || want.includes(s.toLowerCase())));
    if (!t) throw new Error(`沒有「${type}」這一種筆記。可以用：${TYPES.map((x) => x.name).join('、')}。`);
    const { convertNote } = await import('./index.mjs'), done = await convertNote(n.id, t.id, { ask: false });
    return { message: `「${nameOf(done)}」換成${t.full}了，原本的樣子也留著`, data: { id: n.id, type: t.id }, ids: [n.id], open: '#/notes/' + n.id, undo: true };
  }
}];
