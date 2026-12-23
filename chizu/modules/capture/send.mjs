// 圖弄好之後要拿去哪裡：複製、下載、筆記、收件箱、待辦、釘在上面、分享。掃描儀也用這裡的動作。
import { html, useState } from '../../core/lib.mjs';
import {
  Btn,
  Icon,
  Img,
  List,
  Row,
  sheet,
  menu,
  toast,
  prompt,
  download,
  pickObject,
  isPhone, loadCSS,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go } from '../../core/router.mjs';
import { runTool, titleOf, modules, isOn } from '../../core/registry.mjs';
import { toCanvas, canvasBlob } from '../../ocr/image.mjs';
import { fileNameOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const fileOf = (o) => ({
  id: o.blobId,
  name: o.fileName || fileNameOf(o),
  mime: o.mime || 'image/png',
  size: o.size || 0,
});
const bytes = async (o) => {
  const b = await blobs.blob(o.blobId);
  if (!b) throw new Error('這張圖不在這台裝置上。在原本的裝置同步一次再試。');
  return b;
};
const open = (hash) => ({ label: '打開', run: () => go(hash) });
/** 那個功能有開才放按鈕。沒寫是哪個功能就一定可以用 */
export const usable = (id) => !id || (modules.has(id) && isOn(id));

/** 複製圖片。Safari 要在按下的當下就交出去，所以把還沒做好的圖（Promise）直接給它 */
export async function copyImage(source) {
  const png = Promise.resolve(source).then(async (b) =>
    b.type === 'image/png' ? b : canvasBlob((await toCanvas(b)).canvas, 'image/png'),
  );
  if (typeof ClipboardItem !== 'function' || !navigator.clipboard?.write)
    throw new Error('這個瀏覽器不讓網頁複製圖片，改用下載。');
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  } catch (e) {
    await png;
    throw new Error('複製不了圖片。先點一下頁面再試，或改用下載。');
  }
}
export const copyShot = async (o) => {
  await copyImage(bytes(o));
  toast('圖片複製好了，去貼上吧');
};
export const saveShot = async (o) => download(await bytes(o), fileNameOf(o));
export const canShare = () => {
  try {
    return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};
export async function shareShot(o) {
  const b = await bytes(o);
  try {
    await navigator.share({ files: [new File([b], fileNameOf(o), { type: b.type })], title: o.title });
  } catch (e) {
    if (e.name !== 'AbortError') throw new Error('分享面板打不開，改用下載。');
  }
}

/** 放進筆記：note 有給就接在最後面，沒給就開一則新的 */
export async function toNote(files, { note, title, text = '', blocks } = {}) {
  const N = await import('../notes/data.mjs'),
    list = [].concat(files);
  if (!note) {
    const n = await N.createNote(blocks ? { title, blocks } : { title, text, files: list });
    toast('放進新的筆記了', { action: open('#/notes/' + n.id) });
    return n;
  }
  const add = blocks || [...list.map(N.fileBlock), ...(text ? text.split('\n').map(N.paragraph) : [])];
  store.update(note.id, N.noteFields({ blocks: [...(await N.blocksOf(note)), ...add] }), { label: '放進筆記' });
  toast(`放進「${titleOf(note)}」了`, { undo: true, action: open('#/notes/' + note.id) });
  return note;
}
export const askNote = (at, files, more) =>
  menu(
    at,
    [
      { label: '新的筆記', icon: 'plus', run: () => toNote(files, more) },
      ...store
        .all('note', { archived: false })
        .filter((n) => !n.sealed && !n.packed && !n.secret)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 4)
        .map((n) => ({ label: titleOf(n), icon: 'note', run: () => toNote(files, { ...more, note: n }) })),
      '-',
      {
        label: '找別的筆記',
        icon: 'search',
        run: async () => {
          const n = await pickObject(at, { kinds: ['note'], title: '放進哪一則' });
          if (n) await toNote(files, { ...more, note: n });
        },
      },
    ],
    { title: '放進哪裡' },
  );
export async function toInbox(files, { text = '', title = '' } = {}) {
  const r = await runTool('add_inbox', { title, text, files: [].concat(files) });
  toast('收進收件箱了', { action: open(r.open || '#/inbox') });
  return r;
}
/** 一句話變成待辦或日程，圖當附件。看得懂時間就排上去 */
export async function toTask(files, { guess = '' } = {}) {
  const say = await prompt({ title: '要做什麼', value: guess, placeholder: '例如：星期五前回覆這張圖', ok: '加進去' });
  if (!say?.trim()) return null;
  const [{ parseSchedule }, { nlContext }, { fromDraft }] = await Promise.all([
      import('../../nl/index.mjs'),
      import('../../ai/rules.mjs'),
      import('../../core/agenda.mjs'),
    ]),
    d = parseSchedule(say, nlContext()),
    x = d.items?.[0] ? fromDraft(d.items[0]) : { kind: 'task', data: {} };
  const o = store.create(
    x.kind,
    { ...x.data, title: x.data.title || say.trim(), attachments: [].concat(files) },
    { label: x.kind === 'event' ? '排進日曆' : '新增待辦' },
  );
  toast(x.kind === 'event' ? '排進日曆了' : '加進待辦了', {
    undo: true,
    action: open(x.kind === 'event' ? '#/calendar' : '#/tasks/' + o.id),
  });
  return o;
}

function Send({ o, close }) {
  const [busy, setBusy] = useState(''),
    run = (id, fn, stay) => async (e) => {
      const at = e.currentTarget;
      setBusy(id);
      try {
        const r = await fn(at);
        if (!stay && r !== null) close(id);
      } catch (x) {
        toast(x.message, { tone: 'bad' });
      } finally {
        setBusy('');
      }
    },
    file = fileOf(o);
  const acts = [
    ['save', '下載', 'download', () => saveShot(o)],
    ['note', '放進筆記', 'note', (at) => askNote(at, file, { title: o.title }), true],
    ['inbox', '收件箱', 'tray', () => toInbox(file, { title: o.title })],
    ['task', '變成待辦', 'check-circle', () => toTask(file, { guess: o.shot?.todo || '' })],
    ['pin', '釘在上面', 'pin', async () => (await import('./pins.mjs')).pinShot(o)],
    canShare()
      ? ['share', '分享', 'share-2', () => shareShot(o)]
      : [
          'board',
          '參考板',
          'images-square',
          () =>
            runTool('add_reference', { ids: [o.id] }).then((r) =>
              toast(r.message || '放上參考板了', { action: r.open && open(r.open) }),
            ),
        ],
  ].filter(([id]) => usable({ note: 'notes', inbox: 'inbox', task: 'tasks', board: 'board' }[id]));
  return html`<div class="cp-send"><figure><${Img} id=${o.blobId} alt=${o.title} /></figure><${Btn} kind="primary" size="l" block icon="copy" busy=${busy === 'copy'} onClick=${run('copy', () => copyShot(o))}>複製圖片</${Btn}>
    <div class="cz-opts" style=${{ '--cols': 3 }}>${acts.map(([id, name, icon, fn, stay]) => html`<button type="button" key=${id} disabled=${!!busy} onClick=${run(id, fn, stay)}><${Icon} n=${icon} /><span>${name}</span></button>`)}</div>
    <${List}><${Row} icon="shrink" title="壓小一點、換格式" meta=${sizeOf(o.size)} onClick=${() => {
      close();
      go('#/capture/convert?id=' + o.id);
    }} />${
      usable('files') &&
      html`<${Row} icon="folder" title="在檔案裡看" onClick=${() => {
        close();
        go('#/files/' + o.id);
      }} />`
    }</${List}></div>`;
}
export const sizeOf = (n) =>
  !n ? '' : n < 1024 * 1000 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const openSend = (o) =>
  sheet(({ close }) => html`<${Send} o=${o} close=${close} />`, {
    title: '做好了',
    sub: `${o.width} × ${o.height}`,
    size: 's',
    side: !isPhone.peek(),
  });
