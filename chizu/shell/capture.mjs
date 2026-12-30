// 快速建立（＋）：整個芝芝的入口。上面一句話，下面是各功能登錄的格子（registry 的 quick）。
// 打了字：離線規則判斷這是待辦、日程還是別的，猜錯點一下就換。沒打字：點一格就開始。
import { html, rawHtml, useState, useEffect, useMemo, useRef, useLayoutEffect } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { normalizeInput as normalize } from '../core/ui/form.mjs';
export { pasteLines } from '../core/ui/form.mjs';
import { blobs, usePreviewImage } from '../core/blobs.mjs';
import { newId } from '../core/id.mjs';
import { quicks, quickList, defineQuick, captureList, tools } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { useDictation, canListen } from '../core/speech.mjs';
import { Icon, IconBtn, Btn, Kbd, Tile, sheet, toast, pickFiles, useFileDrop, cx, isPhone, isTouch, isMac, inApp, showKey } from '../core/ui.mjs';
import { Face } from '../core/ui/face.mjs';
import { ask, deliver } from './ai.mjs';
import { booting } from './state.mjs';
import { me } from '../core/account.mjs';

// 瀏覽器分頁裡 ⌘N 是開新視窗，網頁攔不到；加到主畫面或安裝之後才收得到
export const quickKeys = inApp ? ['mod+n', 'alt+n', 'mod+shift+n'] : ['alt+n', 'mod+n', 'mod+shift+n'];
let open = null;
// as：'auto' 或某一格的 id　date：從某一天的頁面打開時帶進來，句子裡沒說日期就用這天
export function openCapture({ text = '', as = 'auto', files = [], date, onDraft, list = false, signal } = {}) {
  if (signal?.aborted) return;
  if (open) return open;
  const controller = new AbortController();
  const active = { owner: me.peek().id, signal: controller.signal };
  // 從首頁或搜尋展開時，取消、修改與分批送出都回到原輸入列，不覆蓋「＋」正在寫的內容。
  const draft = onDraft || (v => settings.set('cap.draft', v || undefined));
  const initial = onDraft ? text : text || settings.peek('cap.draft', '');
  const note = as === 'note' && !!onDraft;
  const title = list ? '分行整理' : note ? '寫筆記' : '快速建立';
  const props = { text0: initial, as0: as, files0: files, date, draft, active, listMode: list, note, title };
  const layer = sheet(({ close }) => html`<${Capture} close=${close} ...${props} />`,
    { bare: true, cls: list ? 'is-cap is-lines' : 'is-cap', title, size: 'm', keepFocus: true });
  open = layer;
  const stop = () => { controller.abort(); layer.close(); };
  document.addEventListener('yw:owner-leaving', stop);
  signal?.addEventListener('abort', stop, { once: true });
  layer.done.then(() => {
    controller.abort();
    document.removeEventListener('yw:owner-leaving', stop);
    signal?.removeEventListener('abort', stop);
    if (open === layer) open = null;
  });
  return layer;
}
// 直接開始某一種，不先看面板（今日的快速鍵）
export const startQuick = (id, o = {}) => { const q = quicks.get(id); return q?.run ? q.run({ text: '', ...o }) : openCapture({ ...o, as: id }); };
defineQuick({ id: 'ai', title: '芝芝', icon: 'cat', order: -2, typed: true, files: true, verb: '交給芝芝', run: ({ text, files = [] }) => ask(text, { images: files.filter((f) => f.mime?.startsWith('image/')).map((f) => f.id) }) });

const first = (t) => t.split('\n')[0].trim().slice(0, 80), quickOf = (tool) => quickList().find((q) => q.tool === tool);
export const reviewTarget = plans => quickList().find(x => x.review && plans.some(p => x.review.tools.includes(p.tool.name)));

// 核對收支時仍可看見下一步。只使用本次輸入，不執行工具，也不預先建立其他項目。
function Later({ rows, lines, field, busy }) {
  const edit = n => {
    const input = field.current;
    if (!input || busy) return;
    // 依原順序比對，讓兩行相同的文字也能各自定位。textarea 已經把 CRLF 正規化。
    const value = input.value.replace(/[\u2028\u2029]/g, '\n');
    let end = 0;
    for (let i = 0; i <= n; i++) {
      const start = value.indexOf(lines[i], end);
      if (start < 0) return;
      end = start + lines[i].length;
    }
    input.focus();
    input.setSelectionRange(end - lines[n].length, end);
    input.scrollIntoView({ block:'nearest' });
  };
  return html`<details class="sh-cap-next" open=${rows.length <= 3}>
    <summary>接著整理 · ${rows.length} 項</summary>
    ${rows.map((p, i) => {
      const x = quickOf(p.tool.name) || p.tool;
      const title = first(p.args.title || p.args.text || p.text || lines[p.line]);
      return html`<button type="button" key=${i} disabled=${busy} title="編輯原文" onClick=${() => edit(p.line)}>
        <${Icon} n=${x.icon || 'magic-wand'} /><small>${x.title}</small>
        ${rawHtml`<span>${title}</span>`}<${Icon} n="pencil-simple" />
      </button>`;
    })}
  </details>`;
}

const empty = { at: null, plans: [] };
export function ResumeList({ text, resume }) {
  return html`<button type="button" class="sh-resume" onClick=${resume}>
    <${Icon} n="list-checks"/>繼續整理<span>${text.split('\n').filter(s => s.trim()).length} 行草稿</span>
    <${Icon} n="caret-right"/></button>`;
}
const clear = { picks: {}, omitted: [], partial: false };

function Preview({ file }) {
  const img = usePreviewImage(file);
  return html`<img ref=${img} alt="" />`;
}

function Capture({ close, text0, as0, files0, date, draft, active, listMode, note, title }) {
  const [text, setText] = useState(normalize(text0)), [as, setAs] = useState(as0);
  const [showTools, toggleTools] = useState(false);
  const [files, setFiles] = useState([]), [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState(null), [choices, choose] = useState(clear);
  const ta = useRef(), box = useRef(), working = useRef(false), originals = useRef(new Map());
  const valid = () => !active.signal.aborted && active.owner === me.peek().id;
  function set(v) {
    if (!valid() || working.current) return;
    const value = normalize(typeof v === 'function' ? v(text) : v);
    draft(value);
    setText(value);
  }
  const { mic, talk, cancelDictation } = useDictation('capture', t => set(text ? text + '\n' + t : t), e => toast(e.message, { tone: 'bad' }));
  const typed = !!text.trim() || files.length > 0, list = quickList();
  const sure = as !== 'auto' && (!files.length || quicks.get(as)?.files) ? as : null;
  const loading = booting.value;
  const unavailable = loading && as === 'auto' && !files.length && !list.some(x => x.review)
    || as !== 'auto' && !list.some(x => x.id === as)
    || !!files.length && !sure && !list.some(x => x.id === 'inbox');
  // 只有同一段原文、同一個工具的結果能啟用送出。選好時間後，舊的非同步回傳不再清掉選項。
  const current = useRef();
  // 已指定原文筆記時不用等其他工具。按下儲存後，背景載入完成也不能讓核對過的請求失效。
  const selected = quicks.get(sure);
  const plainReady = selected?.plain && (selected.run || tools.has(selected.tool));
  const rescan = working.current ? current.current?.rescan : loading && !plainReady;
  const req = useMemo(() => ({ text: text.trim(), as, files, rescan, unavailable }),
    [text, as, files, rescan, unavailable, settings.get('modules.off')]);
  const got = answer?.req === req ? answer.result : empty;
  const fresh = answer?.req === req;
  const at = sure || (typed ? got.at : null), q = quicks.get(at);
  const plans = typed && got.at === at && !q?.plain ? got.plans : [];
  const { picks, omitted, partial } = choices;
  const update = patch => { if (!working.current) choose(v => ({ ...v, ...patch })); };
  const missing = req.reader?.questionHint(plans, picks, omitted);
  const blocked = !!got.rest?.length && !partial;
  const waiting = unavailable || got.waiting;
  const multi = got.lines?.length > 1;
  const count = plans.filter(p => !omitted.includes(p.line)).length;
  const summary = !waiting && typed && got.at === at && got.preview?.();
  const label = blocked ? '先確認原文' : multi && !got.review && !count ? '選擇項目' : missing ? missing : q?.review ? '核對收支' : count > 1 ? `建立 ${count} 項` : q?.verb || '建立';
  const focus = () => {
    const el = ta.current;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(el.value.length, el.value.length);
  };
  useLayoutEffect(() => {
    if (!isTouch.peek() || text || as !== 'auto' || listMode) focus();
  }, []);
  useEffect(() => { if (files0.length) add(files0); }, []);
  useLayoutEffect(() => {
    const el = ta.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, innerHeight * (listMode ? 0.28 : 0.36)) + 'px';
    }
  }, [text, as]);
  const inspect = () => {
    if (!req.job) req.job = import('./capture-plan.mjs').then(m => {
      req.reader = m;
      return m.read(req.text, req.as, { date, files: req.files, signal: req.controller.signal });
    }).catch(e => ({ ...empty, waiting: true, reason: e.message || '無法辨識，請重新輸入。' }));
    return req.job;
  };
  useLayoutEffect(() => {
    const previous = current.current;
    current.current = req;
    choose(clear);
    if (!typed || unavailable) return;
    const controller = req.controller = new AbortController();
    const look = async () => {
      const result = await inspect();
      if (valid() && !controller.signal.aborted && current.current === req) setAnswer({ req, result });
    };
    const delay = previous && previous.text !== req.text ? 140 : 0;
    const timer = setTimeout(look, delay);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [req]);

  // 辨識只用檔名及類型，原檔留在此面板。關閉或移除附件不留下沒有歸屬的檔案。
  const add = list => {
    if (!valid() || working.current || !list.length) return;
    const rows = Array.from(list, file => {
      const id = newId('blob');
      originals.current.set(id, file);
      return { id, name: file.name, mime: file.type, size: file.size };
    });
    setFiles(prev => [...prev, ...rows]);
  };
  useFileDrop(box, d => {
    if (d.files.length) add(d.files);
    else if (d.text || d.url) set(t => (t ? t + '\n' : '') + (d.text || d.url));
  });
  const leave = then => { if (valid()) { draft('', true); close(); then?.(); } };
  const keep = remaining => {
    draft(remaining);
    setText(remaining);
    setAs('auto');
    setAnswer(null);
    choose(clear);
    box.current?.scrollIntoView({ block: 'start' });
  };

  const save = async () => {
    if (working.current || !valid() || !typed || unavailable || blocked || missing) return;
    if (plans.length && !count) return;
    cancelDictation();
    working.current = true;
    setBusy(true);
    try {
      const r = await inspect();
      if (!valid() || current.current !== req) return;
      const w = quicks.get(r.at);
      if (r.waiting || req.reader?.questionHint(r.plans, picks, omitted) || (!fresh && r.lines?.length > 1)) {
        setAnswer({ req, result: r });
        return;
      }
      if (r.review) {
        const saved = await r.review.open(r.excerpt || req.text, { date, ...active });
        if (!saved || !valid()) return;
        return r.remaining ? keep(r.remaining) : leave();
      }
      if (w?.id === 'ai') {
        const sent = await deliver(req.text, files.map(f => originals.current.get(f.id)), () => valid() && current.current === req);
        if (sent) leave();
        return;
      }
      if (!r.plans.length) {
        if (!w?.run) throw Error('請先選擇一個可用的工具。');
        return leave(() => w.run({ text: req.text, files, date }));
      }
      const { savePlans } = await import('./capture-save.mjs');
      if (!valid() || current.current !== req) return;
      let result;
      if (files.length) await blobs.addFiles(files.map(f => ({ ...f, blob: originals.current.get(f.id) })));
      try {
        if (!valid() || current.current !== req) return;
        result = await savePlans(r, picks, omitted, active);
      } finally {
        if (files.length && !result?.count) await blobs.remove(files.map(f => f.id));
      }
      if (!valid()) return;
      if (result.count) {
        if (result.remaining) keep(result.remaining);
        else leave(() => { if (w?.open && result.open) go(result.open); });
        toast(result.message, { undo: result.undo, icon: 'check-circle' });
      }
      if (result.error) throw result.error;
    } catch (e) {
      if (valid()) toast(e.message, { tone: 'bad' });
    } finally {
      working.current = false;
      if (valid()) setBusy(false);
    }
  };
  const pick = x => {
    if (working.current) return;
    cancelDictation();
    if (!typed && x.run) return leave(() => x.run({ text: '', date }));
    if (typed && !x.tool && x.id !== 'ai') return leave(() => x.run({ text: text.trim(), date }));
    toggleTools(false);
    setAs(as === x.id ? 'auto' : x.id);
    focus();
  };
  const key = e => {
    if (e.isComposing || e.keyCode === 229) return;
    const enter = !isTouch.peek() && !e.shiftKey && !listMode && !multi && !quicks.get(sure)?.plain;
    if (e.key === 'Enter' && ((isMac ? e.metaKey : e.ctrlKey) || enter)) {
      e.preventDefault();
      save();
    } else if (e.key === 'ArrowDown' && !typed) {
      const first = box.current.querySelector('.sh-q');
      if (first) { e.preventDefault(); first.focus(); }
    }
  };
  // 格子之間用方向鍵走，第一排往上回到輸入列
  const walk = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.children], i = l.indexOf(document.activeElement), top = l[0].offsetTop, row = l.filter((x) => x.offsetTop === top).length, j = i + (Math.abs(d) === 2 ? (d / 2) * row : d); if (j < 0 && d === -2) focus(); else l[Math.max(0, Math.min(l.length - 1, j))].focus(); };
  return html`<div class=${cx('sh-cap',listMode && 'is-list')} ref=${box}><header class="sh-cap-h"><h2>${title}</h2>${!isTouch.value && html`<${Kbd}>${showKey(quickKeys[0])}</${Kbd}>`}<span class="sp" />${(!isPhone.value || listMode || note) && html`<${IconBtn} n="x" label="關閉" size="s" onClick=${() => close()} />`}</header>
    <div class="sh-cap-body">
    <label class="sh-cap-in"><${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /><textarea ref=${ta} rows=${note ? 5 : listMode ? 3 : 1} readOnly=${busy} value=${text} placeholder=${mic === 'waiting' ? '準備聽寫…' : mic ? '我在聽…' : note ? '寫下想法，換行會保留' : (as !== 'auto' && quicks.get(as)?.hint) || (listMode ? '每行一件事，或貼上清單' : '直接告訴芝芝你想做什麼……')} aria-label="想做什麼" onKeyDown=${key} onInput=${(e) => { cancelDictation(); set(e.target.value); }} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />${canListen() && (!text || mic) && html`<${IconBtn} n="microphone" label=${mic === 'waiting' ? '取消聽寫' : mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${(e) => { e.preventDefault(); talk(); }} />`}</label>
    ${files.length > 0 && html`<div class="sh-cap-fs">${files.map((f) => html`<span key=${f.id}>${f.mime?.startsWith('image/') ? html`<${Preview} file=${originals.current.get(f.id)} />` : html`<${Icon} n="file" />`}<small>${f.name}</small><${IconBtn} n="x" size="s" disabled=${busy} label="移除" onClick=${() => { if (!working.current) { setFiles(l => l.filter(x => x.id !== f.id)); originals.current.delete(f.id); } }} /></span>`)}</div>`}
    ${files.length > 0 && html`<small class="cz-dim">關閉後只保留文字，附件需重新選取。</small>`}
    ${typed && !waiting && got.remaining && html`<small class="cz-dim" role="status">先核對收支，其他內容會留在這裡。</small>`}
    ${typed && (waiting || !fresh && loading) && html`<small class="cz-dim" role="status">
      ${loading ? '工具載入中，可先輸入或選擇工具。' : got.reason || '此工具無法使用，請選其他工具。'}</small>`}
    ${!!got.rest?.length && html`<div class="sh-cap-rest">
      <div role="status"><b>未辨識 ${got.rest.length} 行</b>
        ${rawHtml`<p>${got.rest.join('\n')}</p>`}
        <small>${partial ? '這些內容會留在輸入列。' : '可以修正原文，或先處理其他項目。'}</small>
      </div>
      <${Btn} size="s" icon=${partial ? 'undo-2' : 'list-checks'} disabled=${busy} onClick=${() => update({ partial: !partial })}>
        ${partial ? '回到全部' : `先整理已辨識的 ${got.count} 行`}
      </${Btn}>
    </div>`}
    ${summary && html`<div class="sh-plan"><${Tile} n=${q?.icon || 'wallet'} tone=${q?.tint || 'matcha'} size=${36} /><div><b>${summary.title}</b><small>${summary.detail}</small></div></div>`}
    ${!waiting && !summary && plans.length > 0 && html`<div class="sh-cap-p">
      ${multi && !got.review && html`<div class="sh-cap-count">
        <b aria-live="polite">已選 ${count} 項</b>
        <span>未選的會留在原稿</span>
        <button type="button" class="cz-link" disabled=${busy}
          onClick=${() => update({ omitted: omitted.length ? [] : [...new Set(plans.map(p => p.line))] })}>
          ${omitted.length ? '全選' : '全不選'}
        </button>
      </div>`}
      ${req.reader.previewPlans(plans, picks, { omitted }).map((p, i) => {
        const x = quickOf(p.tool.name) || p.tool, selected = !omitted.includes(p.line);
        const { args } = p;
        const title = args.title || args.text || p.text || first(text);
        const toggle = () => update({ omitted: selected ? [...omitted, p.line] : omitted.filter(l => l !== p.line) });
        return html`<div key=${i} class=${cx('sh-plan', !selected && 'is-skip')}>
          <${Tile} n=${x.icon || 'magic-wand'} tone=${x.tint || 'cheese'} size=${36} />
          <div>
            ${rawHtml`<b>${title}</b>`}
            <small>${[...new Set([x.title, ...(p.tool.brief?.(args) || '').split('・')])].filter(Boolean).join('・')}</small>
            <${req.reader.Overlap} text=${p.overlap}/>
            ${selected && (p.ask || []).map(k => html`<${req.reader.PlanQuestion} key=${k.field}
              q=${k} busy=${busy} value=${picks[i + k.field]}
              pick=${v => update({ picks: { ...picks, [i + k.field]: v } })} />`)}
          </div>
          ${multi && !got.review && (i === 0 || p.line !== plans[i - 1].line) && html`<label class="sh-plan-pick">
            <input type="checkbox" checked=${selected} disabled=${busy} aria-label=${'第 ' + (p.line + 1) + ' 行 ' + String(title).slice(0,50)}
              onChange=${toggle} />
          </label>`}
        </div>`;
      })}
    </div>`}
    ${!waiting && !!got.later?.length && html`<${Later} rows=${got.later} lines=${got.lines} field=${ta} busy=${busy} />`}
    ${note ? html`<small class="cz-dim">第一行作為標題，超過 60 字會保留完整內文。</small>` : !typed && listMode ? html`<div class="sh-cap-guide">
      <b>試試這樣分行</b><p>待辦 取包裹<br/>日程 15:00 開會<br/>午餐 120 元</p>
      <small>收支會先交給起司錢包核對。要保留整段文字，請用「筆記：」開頭。</small>
    </div>` : typed ? (!listMode || showTools) && html`<div class="sh-to" role="radiogroup" aria-label="放到哪裡">${list.filter((x) => !files.length || x.files).map((x) => html`<button type="button" role="radio" key=${x.id} aria-checked=${at === x.id} class=${cx(at === x.id && 'is-on')} disabled=${busy} onClick=${() => pick(x)}><${Icon} n=${x.icon} />${x.title}</button>`)}</div>`
      : html`<div class="sh-q-g" aria-busy=${loading} onKeyDown=${walk}>${list.filter((x) => !x.typed).map((x) => html`<button type="button" key=${x.id} class=${cx('sh-q', as === x.id && 'is-on')} aria-pressed=${x.run ? undefined : as === x.id} onClick=${() => pick(x)}><${Tile} n=${x.icon} tone=${x.tint} size=${50} /><span>${x.title}</span></button>`)}</div>`}
    </div>
    <footer>
      ${listMode && typed ? html`<${Btn} kind="plain" icon="squares-four" disabled=${busy} aria-expanded=${showTools}
        onClick=${() => toggleTools(!showTools)}>${showTools ? '收合工具' : '其他工具'}</${Btn}>`
        : html`<${IconBtn} n="image" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} />${isPhone.value && html`<${IconBtn} n="camera" label="拍照" onClick=${async () => add(await pickFiles({ accept: 'image/*', capture: 'environment' }))} />`}<${IconBtn} n="paperclip" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} />${captureList().map((c) => html`<${IconBtn} key=${c.id} n=${c.icon} label=${c.title} onClick=${async () => { const r = await c.run({ text, set, addFiles: add, close }); if (r?.close !== false && r) close(); }} />`)}`}
      <span class="sp" />${typed && html`<${Btn} kind="primary" busy=${busy} disabled=${!fresh || !!missing || waiting || blocked || !!plans.length && !count} onClick=${save} title=${isMac ? '⌘ Enter' : 'Ctrl + Enter'}>${label}</${Btn}>`}</footer></div>`;
}
