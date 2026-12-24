// 芝芝、自動化、收件箱叫得到的動作。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { toHex, colorsOf, colorsFromWords, nameOf } from '../../core/color.mjs';
import { readText, langsReady } from '../../ocr/index.mjs';
import { shots } from './data.mjs';

const pictures = (o) => {
  if (!o) return [];
  if (o.kind === 'media') return o.mediaType === 'image' && o.blobId ? [o.blobId] : [];
  const l = [...(o.files || []), ...(o.attachments || [])]
      .filter((f) => /^image\//.test(f.mime || ''))
      .map((f) => f.id),
    deep = (bs) => {
      for (const b of bs || []) {
        if (b.type === 'image' && b.blobId) l.push(b.blobId);
        deep(b.children);
      }
    };
  deep(o.blocks);
  return l;
};
/** 編號（檔案、圖片、收件、筆記、待辦）→ 圖片的檔案編號；沒給就用最近一張截圖 */
export function pictureOf(ref) {
  if (!ref) {
    const l = shots()[0];
    if (!l) throw new Error('還沒有截圖。先截一張，或說是哪一張圖。');
    return l.blobId;
  }
  if (String(ref).startsWith('blob_')) return ref;
  const o =
      store.peek(ref) ||
      store.all('media').find((m) => m.mediaType === 'image' && m.title === ref) ||
      shots().find((m) => titleOf(m).includes(ref)),
    l = pictures(o);
  if (!o) throw new Error(`找不到「${ref}」這張圖。`);
  if (!l.length) throw new Error(`「${titleOf(o)}」裡面沒有圖片。`);
  return l[0];
}
const lang = (l) =>
  ({ 'zh-Hant': 'chi_tra', zh: 'chi_tra', 'zh-Hans': 'chi_sim', en: 'eng', ja: 'jpn', ko: 'kor' })[l] || l;
export async function readImageText({ file, language, as = 'text' }, ctx = {}) {
  const id = pictureOf(file),
    main = lang(language),
    r = await readText(id, { signal: ctx.signal, ...(main && { langs: main === 'eng' ? ['eng'] : [main, 'eng'] }) });
  if (!r.text) return { message: '這張圖裡沒有讀到字。', data: { text: '' } };
  const { findTodos } = await import('./read.mjs'),
    found = await findTodos(r.text, r.lines),
    blob = await blobs.get(id),
    shot = { id, name: blob?.name || '圖片.png', mime: blob?.mime || 'image/png', size: blob?.size || 0 },
    how = r.by === 'ai' ? '用你接的模型讀的' : '在這台裝置上讀的';
  if (as === 'todo') {
    if (!found.length) throw new Error('圖裡沒有看到待辦或日期。可以改成存成筆記。');
    const made = store.tx('把圖裡的事排進去', () =>
      found.map((x) => store.create(x.kind, { ...x.data, attachments: [shot] }).id),
    );
    return {
      message: `加了 ${made.length} 件：${found.map((x) => x.data.title).join('、')}`,
      ids: made,
      data: { text: r.text },
      open:
        made.length > 1 || found[0].kind === 'event'
          ? found[0].kind === 'event'
            ? '#/calendar'
            : '#/tasks'
          : '#/tasks/' + made[0],
    };
  }
  if (as === 'note') {
    const { createNote } = await import('../notes/data.mjs'),
      n = await createNote({ text: r.text, files: [shot] });
    return { message: '存成筆記了', ids: [n.id], data: { text: r.text }, open: '#/notes/' + n.id };
  }
  return {
    message: `讀到 ${r.lines.length} 行字，${how}。\n${r.text.slice(0, 600)}`,
    data: {
      text: r.text,
      by: r.by,
      confidence: r.confidence,
      found: found.map((x) => ({ kind: x.kind, title: x.data.title, when: x.when })),
    },
  };
}
// 收件箱：截圖裡有待辦或日期就建議。語言資料還沒下載時不要自己偷偷下載好幾 MB，等使用者按過一次讀圖再說
const seen = new Map();
export async function suggest(item, text) {
  const pic = (item.files || []).find((f) => /^image\//.test(f.mime || ''));
  if (!pic || (text || '').trim().length > 40 || !(await langsReady()).length) return null;
  if (!seen.has(pic.id))
    seen.set(
      pic.id,
      (async () => {
        const r = await readText(pic.id, { mode: 'local' }),
          { findTodos } = await import('./todos.mjs');
        return r.confidence > 70 ? findTodos(r.text, r.lines) : [];
      })().catch(() => []),
    );
  const l = await seen.get(pic.id);
  if (!l.length) return null;
  const dated = l.some((x) => x.when);
  return {
    drafts: l.map(({ kind, data }) => ({ kind, data, ask: [] })), // 收件箱直接照這幾件拆開，名稱、日期都在
    args: { file: pic.id, as: 'todo' },
    score: dated ? 0.86 : 0.68,
    why: `圖裡寫著「${l[0].data.title}」`,
    brief: l.map((x) => [x.data.title, x.when].filter(Boolean).join('，')).join('；'),
  };
}
export async function compressImage({ file, format = 'webp', quality = 80, max_side = 0, max_kb = 0, pick }, ctx) {
  if (pick && !file) {
    const open = '#/capture/convert' + (max_kb ? `?kb=${max_kb}` : '');
    if (ctx?.said) (await import('../../core/router.mjs')).go(open);
    return { message: '選要壓小的圖片，可以一次很多張。圖不會離開這台裝置。', open };
  }
  const { squeeze, EXT } = await import('./convert.mjs'),
    { readImage, freeImage } = await import('../toolbox/logic/canvas.mjs'),
    { addShot } = await import('./data.mjs'),
    { sizeOf } = await import('./send.mjs'),
    id = pictureOf(file),
    b = await blobs.get(id);
  if (!b) throw new Error('這張圖不在這台裝置上。');
  const type = EXT[format];
  if (!type) throw new Error('格式只能是 webp、jpg 或 png。');
  const p = await readImage(new File([b.blob], b.name, { type: b.mime }));
  try {
    const r = await squeeze(p, {
        type,
        quality: Math.min(100, Math.max(10, quality)) / 100,
        max: max_side,
        kb: max_kb,
      }),
      o = await addShot(r.blob, { by: 'file', name: `${b.name.replace(/\.[^.]+$/, '')}-壓縮.${format}` });
    return {
      message: `${sizeOf(b.size)} 變成 ${sizeOf(r.blob.size)}（${r.w} × ${r.h}），另存一張，原圖還在。`,
      ids: [o.id],
      data: { before: b.size, after: r.blob.size, width: r.w, height: r.h },
      open: '#/files/' + o.id,
    };
  } finally {
    freeImage(p);
  }
}
export async function pickColor({ color, file, count = 5, palette }) {
  const { colorForms } = await import('../toolbox/items/color.mjs'),
    { palettes } = await import('./color.mjs'),
    said = color && (toHex(color) || colorsFromWords(color)[0]);
  let list = said ? [typeof said === 'string' ? said : said.hex] : [];
  if (color && !list.length) throw new Error(`看不懂「${color}」這個顏色。可以寫 #FFD66B 這樣的色碼。`);
  if (!list.length && file)
    list = (await colorsOf(await blobs.blob(pictureOf(file)), Math.min(8, Math.max(1, count)))).map((c) => c.hex);
  if (!list.length) return { message: '打開取色了。按「從螢幕」或「從圖片」來吸顏色。', open: '#/capture/color' };
  if (palette) {
    const { settings } = await import('../../core/settings.mjs'),
      { shortId } = await import('../../core/id.mjs'),
      { today } = await import('../../core/time.mjs'),
      old = palettes();
    settings.set('color.palettes', [{ id: shortId(8), name: palette, colors: list, at: today() }, ...old]);
    return {
      message: `存成色卡「${palette}」：${list.join('、')}`,
      data: { colors: list },
      open: '#/capture/color',
      undo: () => settings.set('color.palettes', old),
    };
  }
  return {
    message: list.map((h) => `${nameOf(h)} ${h.toUpperCase()}`).join('、'),
    data: {
      colors: list.map((h) => ({
        hex: h,
        name: nameOf(h),
        forms: Object.fromEntries(colorForms(h).map((f) => [f.name, f.value])),
      })),
    },
    open: '#/capture/color?c=' + list[0].slice(1),
  };
}
