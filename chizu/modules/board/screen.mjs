// 一塊參考板的畫面：整格都是圖。工具閒著幾秒就自己退開，動一下滑鼠、點一下空白處就回來。
import { html, effect, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Btn, Guard, menu, useDrop, cx, hasLayer, inField, isTouch, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { BoardSession, DARK } from './session.mjs';
import { STEPS } from './adjust.mjs';
import { fromBlob, boards, opened } from './data.mjs';
import { askFiles, askUrl, pasteNow, readData, take } from './io.mjs';
import { TopBar, BottomBar } from './bars.mjs';
import { Panel } from './panels.mjs';
import { Loupe } from './loupe.mjs';
import { Measure } from './measure.mjs';
import { boardMenu, pictureMenu, blankMenu } from './menus.mjs';
import { tuneMark } from './marking.mjs';
import { pageKeys } from '../../canvas/page.mjs';

const REST = 2600, EDGE = { top: 60, bottom: 84, left: 12, right: 12 };

/** 色階簡化用的濾鏡：先變成明暗，再切成幾階。數字和匯出時的算式一樣 */
const Filters = () => html`<svg class="rb-defs" aria-hidden="true">${STEPS.filter(Boolean).map((n) => {
  const table = Array.from({ length: n }, (_, i) => (i / (n - 1)).toFixed(4)).join(' ');
  return html`<filter key=${n} id=${'rb-steps-' + n} color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1">
    <feColorMatrix values=".2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 0 0 0 1 0" />
    <feComponentTransfer>${['feFuncR', 'feFuncG', 'feFuncB'].map((f) => html`<${f} type="discrete" tableValues=${table} />`)}</feComponentTransfer>
  </filter>`;
})}</svg>`;

/** 空的板子：一件事，把圖放進來 */
function First({ s, pane }) {
  if (s.count.value || s.busy.value) return null;
  const others = boards().length;
  return html`<div class="rb-first rb-ui">
    <h2>${isTouch.value ? '放第一張圖' : '把圖拖進來'}</h2>
    <${Btn} kind="primary" size="l" icon="image-plus" onClick=${() => askFiles(s)}>選圖片</${Btn}>
    <div><${Btn} kind="plain" icon="clipboard-paste" onClick=${() => pasteNow(s)}>貼上</${Btn}><${Btn} kind="plain" icon="link" onClick=${() => askUrl(s)}>圖片網址</${Btn}></div>
    ${others > 0 && html`<a href="#/board/all" onClick=${(e) => { e.preventDefault(); pane.go('#/board/all'); }}>打開其他板子</a>`}
  </div>`;
}
function Busy({ s }) { return s.busy.value ? html`<p class="rb-busy" role="status">${s.busy.value}</p>` : null; }

/** 沒在做事時把工具收起來；選著圖、開著面板、拿著筆的時候留著 */
function useQuiet(s, wrap) {
  useEffect(() => {
    if (!s) return undefined;
    const el = wrap.current;
    let timer = 0, press = null;
    const chosen = () => s.sel.peek().ids.length + s.sel.peek().edges.length > 0;
    const working = () => !s.count.peek() || chosen() || s.panel.peek() || s.mode.peek() || s.trial.peek() || s.tool.peek().name !== 'select' || hasLayer() || (!('calm' in el.dataset) && el.querySelector('.rb-ui:focus-within')) || (!isTouch.peek() && el.querySelector('.rb-ui:hover'));
    const hide = () => { clearTimeout(timer); s.quiet.value = true; };
    const rest = () => { clearTimeout(timer); timer = setTimeout(() => (working() ? rest() : hide()), REST); };
    const show = () => { s.quiet.value = false; rest(); };
    const down = (e) => {
      press = null; el.dataset.calm = '';
      if (!e.target.closest('.rb-ui')) tuneMark(s);
      if (e.pointerType === 'touch' && !e.target.closest('.rb-ui') && !working()) press = { x: e.clientX, y: e.clientY, at: performance.now() };
    };
    const move = (e) => {
      if (e.pointerType !== 'touch') show();
      else if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) { press = null; hide(); }
    };
    const up = (e) => {
      const quick = press && performance.now() - press.at < 350; press = null;
      if (quick && !s.pictureAt(s.surface.clientToWorld(e.clientX, e.clientY))) (s.quiet.peek() ? show : hide)();
    };
    // 不是用鍵盤走過來的焦點就還給板子：快捷鍵才接得上，工具也才退得開（按完按鈕、關掉選單之後都會走到這裡）
    const back = () => setTimeout(() => {
      const now = document.activeElement;
      if (s.surface && 'calm' in el.dataset && !hasLayer() && (now === document.body || (now.matches('button') && now.closest('.rb-ui') && el.contains(now)))) s.surface.el.focus({ preventScroll: true });
    });
    // 焦點要等上面那一拍才回到板子（畫面正在重畫時會再晚一點）；這中間按的單鍵快捷鍵落在剛按過的按鈕上，一樣算板子的
    const key = (e) => { const at = e.target; if (s.surface && 'calm' in el.dataset && !hasLayer() && at.matches?.('button') && at.closest('.rb-ui') && el.contains(at)) s.key(e); };
    const all = [['click', back], ['focusin', back], ['pointerdown', down], ['pointermove', move], ['pointerup', up], ['focusin', show], ['keydown', key]];
    all.forEach(([k, f]) => el.addEventListener(k, f, true));
    const stop = effect(() => { if (s.sel.value.ids.length || s.panel.value || !s.count.value) show(); });
    show();
    return () => { stop(); clearTimeout(timer); all.forEach(([k, f]) => el.removeEventListener(k, f, true)); };
  }, [s]);
}

/** 一打開就能按快捷鍵。這時不要亮焦點框，等真的用鍵盤走動（Tab）再亮 */
function useFocus(s, wrap) {
  useEffect(() => {
    if (!s) return undefined;
    const el = wrap.current, tab = (e) => { if (e.key === 'Tab') delete el.dataset.calm; };
    el.dataset.calm = '';
    if (!isTouch.peek() && !hasLayer()) s.surface.el.focus({ preventScroll: true });
    addEventListener('keydown', tab, true);
    return () => removeEventListener('keydown', tab, true);
  }, [s]);
}

/** 焦點不在畫布上時按貼上，也要放得進來 */
function usePaste(s, wrap) {
  useEffect(() => {
    if (!s) return undefined;
    const paste = (e) => {
      const here = document.activeElement;
      if (e.defaultPrevented || inField(e.target) || hasLayer() || (here !== document.body && !wrap.current.contains(here))) return;
      const got = readData(e.clipboardData);
      if (got.files.length || got.text || got.html) { e.preventDefault(); take(s, got); }
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [s]);
}

/** 從圖庫、收件箱、檔案拖進來：用同一份原檔。沒有圖的東西就放它的名字 */
async function takeObjects(s, ids, at) {
  const nodes = [];
  for (const o of ids.map((id) => store.peek(id)).filter((x) => x && !x.deletedAt)) {
    for (const id of blobIdsIn(o)) if (/^image\//.test((await blobs.get(id))?.mime || '')) nodes.push(await fromBlob(id, { title: titleOf(o), from: o.url || o.source?.url }));
  }
  if (nodes.length) s.putPictures(nodes, at);
  else if (ids.length === 1) s.putText(titleOf(store.peek(ids[0])), at);
  else toast('這裡面沒有圖片', { tone: 'warn' });
}

export function Screen({ id, at, start, onBorn }) {
  const pane = usePane(), small = pane.size === 'narrow', wrap = useRef(), host = useRef(), [s, set] = useState(null);
  const board = store.get(s?.id.value || id), quiet = s?.quiet.value;

  useLayoutEffect(() => {
    const now = new BoardSession(id);
    now.mount(host.current, {
      insets: EDGE, page: pageKeys(host.current),
      onContext: (e) => {
        if (now.trial.peek()) return;
        const some = e.ids?.length || e.edges?.length;
        menu({ x: e.clientX, y: e.clientY }, some ? pictureMenu(now) : blankMenu(now, { x: e.x, y: e.y }));
      }
    });
    const stop = effect(() => { if (now.id.value && now.id.value !== id) onBorn(now.id.value); });
    set(now);
    opened.value = window.__board = now;                      // window 上那個給測試用
    return () => { stop(); set(null); if (opened.peek() === now) opened.value = null; now.destroy(); };
  }, []);

  useBare(small && pane.id === 'main');
  useFocus(s, wrap);
  useQuiet(s, wrap);
  usePaste(s, wrap);
  usePlace({ title: board ? titleOf(board) : '參考板', ids: board ? [board.id] : [], text: () => (board?.doc?.nodes || []).map((n) => n.data?.alt || n.data?.text).filter(Boolean).slice(0, 60).join('\n') });
  useDrop(wrap, { accept: (d) => !!s && d?.type === 'object', onDrop: (d, p) => takeObjects(s, d.ids || [], s.surface.clientToWorld(p.clientX, p.clientY)) });
  useEffect(() => { if (s && at && s.surface.node(at)) { s.surface.select([at]); s.focus(at); } }, [s, at]);
  useEffect(() => { if (s && start === 'practice') { import('./play.mjs').then((m) => m.practice(s)); pane.go('#/board' + (id ? '/' + id : ''), { replace: true }); } }, [s, start]);

  const back = board?.back || s?.back;
  useEffect(() => { s?.surface.setOptions({ theme: { ...DARK, '--cv-paper': back } }); }, [s, back]);
  return html`<div class=${cx('rb', small && 'is-small', quiet && 'is-quiet', board?.gray && 'is-gray')} style=${{ ...DARK, '--rb-back': back }} ref=${wrap}>
    <${Filters} />
    <div class="rb-host" ref=${host} />
    ${s && html`<${Guard}>
      <${First} s=${s} pane=${pane} />
      ${s.panel.value === 'measure' && html`<${Measure} s=${s} />`}
      ${s.panel.value === 'loupe' && html`<${Loupe} s=${s} />`}
      <${TopBar} s=${s} board=${board} pane=${pane} small=${small} onMore=${() => boardMenu(s, pane)} />
      <${Panel} s=${s} small=${small} />
      <${BottomBar} s=${s} small=${small} />
      <${Busy} s=${s} />
    </${Guard}>`}
  </div>`;
}
