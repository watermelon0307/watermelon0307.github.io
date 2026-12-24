// 給芝芝與自動化用的：把筆記換成別種。
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
const noteTitle = (ref) => { const o = store.peek(ref); return o ? titleOf(o) : ref; };
const enums = (list, description) => ({ type: 'string', enum: list, description }), TINTS = ['cheese', 'caramel', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa', 'none'];
const SAID = { center: '置中', right: '靠右', left: '靠左', s: '小', normal: '一般大小', l: '大', xl: '特大', kai: '楷體', ming: '明體', mono: '等寬', body: '內文字體', cheese: '起司色', caramel: '焦糖色', taro: '芋頭色', matcha: '抹茶色', strawberry: '草莓色', sea: '海鹽色', cocoa: '可可色', none: '不上色' };
const lookSays = (a) => ['align', 'size', 'font', 'color', 'bg'].filter((k) => a[k]).map((k) => (k === 'bg' ? '底色' : '') + (SAID[a[k]] || a[k])).join('、'), partSays = (a) => (a.find ? `「${a.find}」` : a.part === 'heads' ? '標題' : '整則');
async function styled(a) {
  const [{ findNote, nameOf }, { styleBlocks }] = await Promise.all([import('../data.mjs'), import('./letters.mjs')]), n = findNote(a.note); if (n.sealed) throw new Error(`「${nameOf(n)}」上了鎖，先由你打開並拿掉鎖才能改。`);
  const r = styleBlocks(n.blocks || [], a); if (!r.count) throw new Error(a.find ? `「${nameOf(n)}」裡沒有「${a.find}」可以改，或已經是這個樣子了。` : a.part === 'heads' ? '這則筆記裡沒有標題段落可以改；最上面的筆記名稱固定靠左。' : '這則筆記已經是這個樣子了。');
  return { n, name: nameOf(n), ...r };
}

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
}, {
  name: 'style_note', title: '改筆記的文字樣式', icon: 'a-large-small', perm: 'update', desc: '改一則筆記裡文字的對齊、大小、字體、顏色。find 是要改的那幾個字（每一處都改）；不給就看 part：heads 是所有標題，all 是整則。只改樣式，不動文字',
  params: { type: 'object', properties: { note: { type: 'string', description: '筆記的名稱或編號' }, find: { type: 'string', description: '要改樣式的那幾個字' }, part: enums(['heads', 'all'], '改標題還是整則'), align: enums(['left', 'center', 'right'], '對齊；用在整段'), size: enums(['s', 'normal', 'l', 'xl'], '大小'), font: enums(['body', 'ming', 'kai', 'mono'], '內文、明體、楷體、等寬'), color: enums(TINTS, '文字顏色'), bg: enums(TINTS, '底色') }, required: ['note'] },
  brief: (a) => `把「${noteTitle(a.note)}」的${partSays(a)}改成${lookSays(a)}`,
  async preview(a) { const r = await styled(a); return { text: `會改 ${r.count} 段，文字不動。`, changes: [{ title: r.name, field: partSays(a), before: '現在的樣子', after: lookSays(a) }] }; },
  // 只管眼前打開的那一則；沒有打開筆記時「把標題置中」說的多半是簡報或版面，不搶
  async match(s) {
    const { openNote } = await import('../which.mjs'), id = openNote(), n = id && store.peek(id); if (!n || n.sealed) return null;
    const { readLook, hasText } = await import('./letters.mjs'), got = readLook(s, (t) => hasText(n.blocks || [], t)); return got ? { args: { note: id, ...got }, score: .935 } : null;
  },
  async run(a) {
    if (!['align', 'size', 'font', 'color', 'bg'].some((k) => a[k])) throw new Error('要改成什麼樣子？可以改對齊、大小、字體、文字顏色和底色。');
    const { n, name, blocks, count } = await styled(a), { snapshot } = await import('../../../core/versions.mjs'); await snapshot(n.id, '改文字樣式之前');
    store.update(n.id, { blocks }, { label: '改文字樣式' }); return { message: `「${name}」改了 ${count} 段，成了${lookSays(a)}`, data: { id: n.id, count }, ids: [n.id], open: '#/notes/' + n.id, undo: true };
  }
}];
