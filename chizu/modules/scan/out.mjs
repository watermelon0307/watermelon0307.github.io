// 掃好之後：PDF、圖片、筆記、收件箱、收據箱、名片夾。
import { html, useState, useRef } from '../../core/lib.mjs';
import { Btn, Icon, Toggle, Row, List, Progress, sheet, toast, download, isPhone } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { zip } from '../../fmt/zip.mjs';
import { toInbox, askNote, sizeOf, canShare, usable } from '../capture/send.mjs';
import { readAll, waitAll, textOf } from './data.mjs';
import { scanPDF } from './pdf.mjs';

const clean = (s) =>
  String(s || '掃描')
    .replace(/[\\/:*?"<>|\n]+/g, '.')
    .slice(0, 80);
export const doneFiles = (o) =>
  (o.pages || [])
    .filter((p) => p.out)
    .map((p, i) => ({
      id: p.out,
      name: `${clean(o.title)}${o.pages.length > 1 ? `-${i + 1}` : ''}.jpg`,
      mime: 'image/jpeg',
      size: 0,
    }));
const load = async (id) => {
  const b = await blobs.blob(id);
  if (!b) throw new Error('有一頁的圖不在這台裝置上。在原本的裝置同步一次再試。');
  return b;
};
/** 做成 PDF → File。search：先把字讀出來疊進去 */
export async function pdfOf(id, { search = false, onStep, signal } = {}) {
  await waitAll();
  if (search) await readAll(id, { onStep, signal });
  const o = store.peek(id),
    list = (o.pages || []).filter((p) => p.out);
  if (!list.length) throw new Error('還沒有任何一頁。先拍一張。');
  const pages = [];
  for (const p of list)
    pages.push({
      jpeg: new Uint8Array(await (await load(p.out)).arrayBuffer()),
      w: p.ow,
      h: p.oh,
      look: p.look,
      lines: search ? p.lines || [] : [],
    });
  return new File([scanPDF(pages, { title: o.title })], clean(o.title) + '.pdf', { type: 'application/pdf' });
}
/** 收進檔案櫃 → { id, open } */
export async function keepPDF(id, opts) {
  const f = await pdfOf(id, opts),
    { takeFile } = await import('../files/intake.mjs'),
    r = await takeFile(f, { keep: true });
  return { id: r.ids[0], open: r.open };
}
export async function toReceipt(id) {
  const o = store.peek(id),
    { addReceipt } = await import('../receipts/data.mjs'),
    files = [];
  for (const f of doneFiles(o)) files.push(new File([await load(f.id)], f.name, { type: 'image/jpeg' }));
  const r = await addReceipt(files, { source: { kind: 'scan', id } });
  store.update(id, { sent: { ...o.sent, receipt: r.id } }, { undo: false });
  toast('放進收據箱了', { action: { label: '去核對', run: () => go('#/receipts/' + r.id) } });
  return r;
}
export async function toCard(id) {
  const o = store.peek(id);
  const { openScan } = await import('../contacts/scan.mjs');
  openScan(new File([await load(doneFiles(o)[0].id)], '名片.jpg', { type: 'image/jpeg' }));
  store.update(id, { sent: { ...o.sent, card: true } }, { undo: false });
}

function Out({ id, close }) {
  const o = store.get(id),
    n = (o?.pages || []).length,
    [search, setSearch] = useState(settings.peek('scan.search', true)),
    [busy, setBusy] = useState(''),
    [step, setStep] = useState(null),
    stop = useRef(null),
    files = () => doneFiles(store.peek(id)),
    text = () => textOf(store.peek(id));
  const run = (name, fn, stay) => async (e) => {
      const at = e.currentTarget;
      setBusy(name);
      stop.current = new AbortController();
      try {
        const r = await fn(at);
        if (!stay && r !== null) close();
      } catch (x) {
        if (x.name !== 'AbortError') toast(x.message, { tone: 'bad' });
      } finally {
        setBusy('');
        setStep(null);
      }
    },
    opts = () => ({ search, signal: stop.current.signal, onStep: (v, say) => setStep([v, say]) });
  const pdf = async () => {
      const f = await pdfOf(id, opts());
      download(f, f.name, f.type);
      toast(`存成 PDF 了（${sizeOf(f.size)}）`);
    },
    images = async () => {
      await waitAll();
      const l = files();
      if (!l.length) throw new Error('還沒有任何一頁。先拍一張。');
      if (l.length === 1) return download(await load(l[0].id), l[0].name, 'image/jpeg');
      const all = {};
      for (const f of l) all[f.name] = new Uint8Array(await (await load(f.id)).arrayBuffer());
      download(zip(all), clean(o.title) + '.zip', 'application/zip');
    };
  const share = async () => {
      const f = await pdfOf(id, opts());
      if (!navigator.canShare?.({ files: [f] })) return download(f, f.name, f.type);
      try {
        await navigator.share({ files: [f], title: o.title });
      } catch (e) {
        if (e.name !== 'AbortError') throw new Error('分享面板打不開，改用存成 PDF。');
      }
    },
    keep = async () => {
      const r = await keepPDF(id, opts());
      toast('放進檔案了', { action: { label: '去看', run: () => go(r.open) } });
    };
  const note = (at) => askNote(at, files(), { title: titleOf(o), text: text() }),
    acts = [
      ['img', '圖片', 'image', images],
      ['note', '放進筆記', 'note', note, true],
      ['inbox', '收件箱', 'tray', () => toInbox(files(), { title: titleOf(o), text: text() })],
      ['keep', '檔案', 'folder', keep],
      ['receipt', '收據箱', 'receipt', () => toReceipt(id)],
      canShare() ? ['share', '分享', 'share-2', share] : ['card', '名片夾', 'contact', () => toCard(id)],
    ].filter(([k]) =>
      usable({ note: 'notes', inbox: 'inbox', keep: 'files', receipt: 'receipts', card: 'contacts' }[k]),
    );
  return html`<div class="cp-send"><${List}><${Row} icon="scan-text" title="PDF 裡的字可以搜尋" sub="第一次會慢一點，要先讀過每一頁" end=${html`<${Toggle} on=${search} label="PDF 裡的字可以搜尋" onChange=${(
    v,
  ) => {
    setSearch(v);
    settings.set('scan.search', v);
  }} />`} /></${List}>
    ${step && html`<div><p class="cp-say">${step[1]}</p><${Progress} value=${step[0]} label="讀圖進度" /></div>`}<${Btn} kind="primary" size="l" block icon="file-down" busy=${busy === 'pdf'} disabled=${!!busy && busy !== 'pdf'} onClick=${run('pdf', pdf)}>存成 PDF</${Btn}>${step && html`<${Btn} kind="plain" block onClick=${() => stop.current?.abort()}>停止</${Btn}>`}
    <div class="cz-opts" style=${{ '--cols': 3 }}>${acts.map(([k, name, icon, fn, stay]) => html`<button type="button" key=${k} disabled=${!!busy} onClick=${run(k, fn, stay)}><${Icon} n=${icon} /><span>${name}</span></button>`)}</div>${canShare() && n === 1 && usable('contacts') && html`<${List}><${Row} icon="contact" title="放進名片夾" onClick=${run('card', () => toCard(id))} /></${List}>`}</div>`;
}
export const openOut = (id) =>
  sheet(({ close }) => html`<${Out} id=${id} close=${close} />`, {
    title: '拿去用',
    sub: `${titleOf(store.peek(id))}・${store.peek(id).pages.length} 頁`,
    size: 's',
    side: !isPhone.peek(),
  });
