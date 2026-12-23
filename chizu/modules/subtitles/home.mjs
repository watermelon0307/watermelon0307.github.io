// 字幕組首頁：接著做上次那一支，或拿一支影片、一個字幕檔、一張圖片開始。
import { html, useRef } from '../../core/lib.mjs';
import { Btn, Empty, Icon, Img, Options, Page, menu, objectMenu, pickFiles, sheet, toast, useFileDrop, usePress, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane, go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { ACCEPT, isMedia } from '../media/engine/probe.mjs';
import { addFile, bare, library } from '../media/data.mjs';
import { clock } from '../media/logic.mjs';
import { Cover } from '../media/player.mjs';
import { addTrack, hasTr, isPicture, projects } from './model.mjs';
import { parseSubs, readSubFile, spread } from './formats.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SUBS = '.srt,.vtt,.ass,.ssa,.lrc,.sbv,.ttml,.txt';
/** 丟什麼進來都接：影片、字幕檔、圖片。影片和字幕檔一起放就直接配好 → 要去的那一頁。不能做字幕的會丟錯 */
export async function take(files) {
  const list = [...files],
    video = list.find((f) => isMedia(f)),
    sub = list.find((f) => /\.(srt|vtt|ass|ssa|lrc|sbv|ttml|txt)$/i.test(f.name)),
    pic = list.find((f) => f.type.startsWith('image/'));
  let cues = null;
  if (sub) {
    cues = parseSubs(await readSubFile(sub), { name: sub.name });
    if (!cues.items.length) throw new Error(`「${sub.name}」裡面沒有讀到字幕。`);
  }
  if (video) {
    const r = await addFile(video);
    if (cues) addTrack(r.id, cues.timed ? cues.items : spread(cues.items, store.peek(r.id).duration || cues.items.length * 3), { from: sub.name });
    return '#/subtitles/' + r.id;
  }
  if (cues) {
    const items = cues.timed ? cues.items : spread(cues.items, cues.items.length * 3),
      o = store.create('media', { title: bare(sub.name), mediaType: 'subs', duration: items.at(-1).end + 2 }, { label: '匯入字幕檔' });
    addTrack(o.id, items, { from: sub.name });
    return '#/subtitles/' + o.id;
  }
  if (pic) return '#/subtitles/image/' + (await addPicture(pic));
  throw new Error('這種檔案不能做字幕。可以放影片、錄音、字幕檔或圖片。');
}
async function addPicture(pic) {
  const size = await createImageBitmap(pic)
    .then((b) => {
      const s = { w: b.width, h: b.height };
      b.close();
      return s;
    })
    .catch(() => null);
  if (!size) throw new Error('這張圖片打不開。換成 JPG 或 PNG 再試。');
  const o = store.create(
    'media',
    { title: bare(pic.name) || '圖片', mediaType: 'image', blobId: await blobs.put(pic, { name: pic.name }), ...size, boxes: [] },
    { label: '加入圖片' }
  );
  return o.id;
}
export async function open(files) {
  if (!files.length) return;
  try {
    go(await take(files));
  } catch (e) {
    toast(e.message, { tone: 'bad', ms: 6000 });
  }
}
const pick = (accept, multiple) => pickFiles({ accept, multiple }).then(open),
  WAYS = [
    { v: 'file', label: '影片檔案', icon: 'file-video', run: () => pick(ACCEPT + ',' + SUBS, true) },
    { v: 'lib', label: '影音庫裡的', icon: 'video', run: () => fromLibrary() },
    { v: 'sub', label: '字幕檔', icon: 'file-text', run: () => pick(SUBS) },
    { v: 'pic', label: '圖片', icon: 'image', run: () => pick('image/*') }
  ];
function fromLibrary() {
  const l = library();
  if (!l.length) return pick(ACCEPT, true);
  sheet(
    ({ close }) =>
      html`<div class="mda-near">${l.slice(0, 200).map(
        (o) =>
          html`<button key=${o.id} type="button" onClick=${() => {
            close();
            go('#/subtitles/' + o.id);
          }}><${Cover} o=${o} /><span><b>${o.title}</b><small>${[clock(o.duration), o.transcript?.length && '有逐字稿'].filter(Boolean).join('　')}</small></span></button>`
      )}</div>`,
    { title: '從影音庫選', size: 'l' }
  );
}
const start = (e) =>
  menu(
    e.currentTarget,
    WAYS.map((w) => ({ label: w.label, icon: w.icon, run: w.run }))
  );

export default function Home() {
  const list = projects(),
    box = useRef(),
    pane = usePane();
  useFileDrop(box, ({ files }) => files.length && open(files));
  return html`<${Page} title="字幕組" class="sbt-home" actions=${list.length > 0 && html`<${Btn} kind="primary" icon="plus" onClick=${start}>做字幕</${Btn}>`}><div ref=${box} class="mda-drop">${!list.length ? html`<div class="sbt-first"><${Empty} icon="captions" title="替影片加上字幕" text="調時間、翻譯、換樣式，做好可以存成字幕檔或燒進影片。" /><${Options} cols=${pane.size === 'narrow' ? 2 : 4} label="從什麼開始" options=${WAYS} onChange=${(v) => WAYS.find((w) => w.v === v).run()} /></div>` : html`<ul class="sbt-list">${list.map((o) => html`<${Item} key=${o.id} o=${o} />`)}</ul>`}</div></${Page}>`;
}
function Item({ o }) {
  const press = usePress((e) => menu(e, objectMenu(o))),
    t = o.subtitles?.[0],
    n = t?.items.length || 0,
    done = t ? t.items.filter((x) => x.tr).length : 0,
    line = t?.items[Math.floor(n / 2)],
    text = isPicture(o)
      ? [`圖片，${o.boxes?.length || 0} 塊文字`, o.boxes?.some((b) => b.tr) && '翻好了']
      : [`${n} 句`, hasTr(t) && (done >= n ? '雙語' : `翻了 ${done} 句`), o.mediaType === 'subs' && '只有字幕'];
  return html`<li><a href=${(isPicture(o) ? '#/subtitles/image/' : '#/subtitles/') + o.id} ...${press}><span class="sbt-pic">${isPicture(o) ? html`<${Img} id=${o.blobId} alt="" />` : o.mediaType === 'subs' ? html`<${Icon} n="captions" />` : html`<${Cover} o=${o} />`}${!isPicture(o) && line && html`<em>${(line.tr || line.text).split('\n')[0]}</em>`}</span><span class="sbt-what"><b>${o.title}</b><small>${text.filter(Boolean).join('・')}</small></span><time>${fmtAgo(o.updatedAt)}</time></a></li>`;
}
