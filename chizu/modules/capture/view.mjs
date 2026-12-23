// 截圖與辨識：先拿到一張圖（截畫面、貼上、選圖、拍照），再到標註畫面處理。下面是最近的截圖。
import { html, useRef, useEffect } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  IconBtn,
  Icon,
  Img,
  Empty,
  Kbd,
  List,
  Row,
  menu,
  sheet,
  toast,
  usePress,
  useFileDrop,
  useMore,
  showKey,
  isTouch,
  cx,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Lazy } from '../calc/parts.mjs';
import { shots, canGrab, imagesIn } from './data.mjs';
import { shoot, paste, choose, camera, later, takeImages, counting } from './acts.mjs';

const PAGES = {
  edit: () => import('./editor.mjs'),
  long: () => import('./long.mjs'),
  record: () => import('./record.mjs'),
  convert: () => import('./convert.mjs'),
  color: () => import('./color.mjs'),
};
const MORE = [
  ['record', '錄畫面', 'video', true],
  ['long', '接長截圖', 'gallery-vertical'],
  ['convert', '壓縮轉檔', 'shrink'],
  ['color', '取色', 'pipette'],
];
export const KEYS = [
  ['截畫面', ['f1', 'alt+1']],
  ['錄畫面', ['f2', 'alt+2']],
  ['把剛複製的圖釘在上面', ['f3', 'alt+3']],
  ['浮在上面的便利貼', ['f4', 'alt+4']],
  ['讀出一張圖裡的字', ['mod+o', 'alt+o']],
  ['打開參考板', ['mod+shift+r', 'alt+r']],
  ['貼上截圖（在這一頁）', ['mod+v']],
];
const openKeys = () =>
  sheet(
    () =>
      html`<div class="cp-keys"><${List}>${KEYS.map(([name, keys]) => html`<${Row} key=${name} title=${name} end=${html`<span class="cp-kbds">${keys.map((k) => html`<${Kbd} key=${k}>${showKey(k)}</${Kbd}>`)}</span>`} />`)}</${List}><p class="cp-hint">瀏覽器規定截畫面前要先由你選視窗，也不能在別的程式裡按快捷鍵。F 開頭的按不動時，用右邊那一組。</p></div>`,
    { title: '快捷鍵', size: 's' },
  );

function Shot({ o }) {
  const pane = usePane(),
    press = usePress((at) =>
      menu(
        at,
        [
          { label: '標註', icon: 'pencil', run: () => pane.go('#/capture/edit/' + o.id) },
          {
            label: '讀出圖裡的字',
            icon: 'scan-text',
            run: async () => (await import('./read.mjs')).openRead(o, { side: pane.size === 'wide' }),
          },
          { label: '拿去用', icon: 'share-2', run: async () => (await import('./send.mjs')).openSend(o) },
          { label: '釘在上面', icon: 'pin', run: async () => (await import('./pins.mjs')).pinShot(o) },
          '-',
          {
            label: '刪掉',
            icon: 'trash-2',
            danger: true,
            run: () => {
              store.remove(o.id);
              toast('移到垃圾桶了', { undo: true });
            },
          },
        ],
        { title: titleOf(o) },
      ),
    );
  return html`<a class="cp-shot" href=${'#/capture/edit/' + o.id} ...${press}><span><${Img} id=${o.blobId} alt="" /></span><b>${titleOf(o)}</b><small>${fmtAgo(o.createdAt)}</small></a>`;
}
function Home({ query }) {
  const pane = usePane(),
    box = useRef(),
    list = shots(),
    [n, mark] = useMore(list.length, 40),
    grab = canGrab(),
    left = counting.value;
  useFileDrop(box, ({ files }) => files.length && takeImages(files));
  useEffect(() => {
    const h = (e) => {
      if (e.defaultPrevented || /TEXTAREA|INPUT/.test(e.target?.tagName) || e.target?.isContentEditable) return;
      const l = imagesIn(e.clipboardData);
      if (l.length) {
        e.preventDefault();
        takeImages(l, 'paste');
      }
    };
    addEventListener('paste', h);
    return () => removeEventListener('paste', h);
  }, []);
  const ways = [
    grab && ['shot', '截畫面', 'monitor', () => shoot()],
    !grab && ['camera', '拍照', 'camera', camera],
    ['file', '選圖片', 'image', choose],
    ['paste', '貼上', 'clipboard-paste', paste],
  ].filter(Boolean);
  return html`<${Page} title="截圖與辨識" actions=${html`${grab && html`<${IconBtn} n="timer" label="等幾秒再截" onClick=${(e) => later(e)} />`}${!isTouch.value && html`<${IconBtn} n="keyboard" label="快捷鍵" onClick=${openKeys} />`}`}><div class="cp-home" ref=${box}>
    ${query.do === 'grab' && grab && html`<div class="cp-ask"><p>按一下，再選要截的視窗或分頁。</p><${Btn} kind="primary" icon="monitor" onClick=${() => shoot()}>截畫面</${Btn}></div>`}
    <div class="cp-ways">${ways.map(([id, name, icon, run], i) => html`<button type="button" key=${id} class=${i ? '' : 'is-main'} onClick=${run}><${Icon} n=${icon} /><b>${id === 'shot' && left ? `${left}…` : name}</b></button>`)}</div>
    <nav class="cp-more" aria-label="其他工具">${MORE.filter((m) => grab || !m[3]).map(([id, name, icon]) => html`<a key=${id} href=${'#/capture/' + id}><${Icon} n=${icon} />${name}</a>`)}<a href="#/scan"><${Icon} n="scan" />掃描文件</a><a href="#/board"><${Icon} n="images-square" />參考板</a></nav>
    ${list.length ? html`<h2 class="cp-h">最近</h2><div class="cp-grid">${list.slice(0, n).map((o) => html`<${Shot} key=${o.id} o=${o} />`)}</div>${mark}` : html`<${Empty} art=${html`<${Chizu} state="idle" size=${96} />`} title="還沒有截圖" text=${isTouch.value ? '先用裝置自己的截圖，再回來貼上或選圖。' : '圖片拖進來，或按 Ctrl+V 貼上也可以。'} />`}</div></${Page}>`;
}
export default function Capture({ path, query }) {
  const [page, id] = path;
  return PAGES[page]
    ? html`<${Lazy} key=${page} id=${'cp-' + page} load=${PAGES[page]} shot=${id} query=${query} />`
    : html`<${Home} query=${query} />`;
}
