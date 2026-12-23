// 圖裡的字：讀出來可以改、可以複製；裡面的待辦、日期和 QR 直接變成能用的東西。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import {
  Btn,
  IconBtn,
  Area,
  List,
  Row,
  Progress,
  Section,
  Empty,
  sheet,
  menu,
  toast,
  copyText, loadCSS,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { fmtRelDay, fmtRange, dateOf } from '../../core/time.mjs';
import { readText, canAsk, mainLang, LANGS } from '../../ocr/index.mjs';
import { readCodes } from '../../ocr/codes.mjs';
import { fileOf, toNote, toInbox } from './send.mjs';
import { unwrap } from './unwrap.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 公告最後的「有問題請寄信到…」是聯絡方式，不是要做的事
const CONTACT = /^\s*(?:[如若]果?)?(?:您|你|大家)?有(?:任何|其他)?(?:問題|疑問|疑慮|问题|疑问)/;

// 通知的截圖每一則上面都有 App 的名字，留著會被當成日程的標題
const APPS =
  /^\s*(?:行事曆|日曆|訊息|提醒事項|郵件|信箱|備忘錄|時鐘|LINE|Messenger|Instagram|Gmail|WhatsApp|Telegram|Discord|Calendar|Messages|Reminders|Mail)\s*$/i;
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s),
  onlyAddress = (s) => /^[\w.@:/+-]+\.[a-z]{2,}\S*$/i.test(s.trim());
/** 文字裡的待辦與日程 → [{ kind, data, when }]，可以直接 store.create(kind, data)。lines：readText 給的每一行，有位置才知道哪裡是折行 */
export async function findTodos(raw, lines) {
  if (!raw?.trim()) return [];
  const text = unwrap(raw, lines)
      .split('\n')
      .filter((l) => !CONTACT.test(l) && !APPS.test(l))
      .join('\n')
      .replace(/[請请][於于](?=\s*[\d今明後下本週周星禮])/g, '請在'),
    heading = text.split('\n').find(hasWords)?.trim().slice(0, 40) || '';
  const [{ extractTasks, extractEvents }, { nlContext }, { fromDraft }] = await Promise.all([
      import('../../text/index.mjs'),
      import('../../ai/rules.mjs'),
      import('../../core/agenda.mjs'),
    ]),
    ctx = nlContext(),
    key = (s) => String(s).replace(/\s|[，。、：:]/g, '');
  const events = (await extractEvents(text, ctx))
      .map((d) => fromDraft(hasWords(d.title || '') ? d : { ...d, title: heading }))
      .filter((x) => x.data.title),
    tasks = extractTasks(text, ctx)
      .filter((t) => t.confidence >= 0.6 && t.title.length > 1 && !onlyAddress(t.title))
      .map((t) => ({
        kind: 'task',
        data: { title: t.title, due: t.due || null, dueTime: t.dueTime || null, priority: t.priority || 'normal' },
      })),
    out = [];
  for (const x of [...events, ...tasks])
    if (
      !out.some((y) => key(y.data.title).includes(key(x.data.title)) || key(x.data.title).includes(key(y.data.title)))
    )
      out.push({ ...x, when: whenOf(x) });
  return out.slice(0, 12);
}
const whenOf = ({ kind, data: d }) =>
  kind === 'event'
    ? `${fmtRelDay(dateOf(d.startAt))} ${d.allDay ? '整天' : fmtRange(d.startAt, d.endAt)}`
    : d.due
      ? `${fmtRelDay(d.due)}${d.dueTime ? ` ${d.dueTime} ` : ''}以前`
      : d.start
        ? fmtRelDay(d.start)
        : '';
export const isLink = (t) => /^https?:\/\/\S+$/i.test(t);

export function Found({ x, o }) {
  const [id, setId] = useState(null),
    add = () => {
      const n = store.create(
        x.kind,
        { ...x.data, ...(o && { attachments: [fileOf(o)] }) },
        { label: x.kind === 'event' ? '排進日曆' : '新增待辦' },
      );
      setId(n.id);
      toast(x.kind === 'event' ? '排進日曆了' : '加進待辦了', { undo: true });
    };
  return html`<${Row} icon=${x.kind === 'event' ? 'calendar-blank' : 'check-circle'} title=${x.data.title} sub=${x.when} end=${id ? html`<${Btn} size="s" kind="plain" onClick=${() => go(x.kind === 'event' ? '#/calendar' : '#/tasks/' + id)}>打開</${Btn}>` : html`<${Btn} size="s" onClick=${add}>${x.kind === 'event' ? '排進去' : '加待辦'}</${Btn}>`} />`;
}
export function Code({ c }) {
  const link = isLink(c.text),
    keep = () => toInbox([], { text: link ? '' : c.text, title: 'QR' }).catch((e) => toast(e.message, { tone: 'bad' })),
    save = () =>
      link
        ? store.create(
            'inbox',
            { title: '', content: c.text, url: c.text, type: 'link', from: 'capture' },
            { label: '收進收件箱' },
          ) && toast('收進收件箱了')
        : keep();
  return html`<${Row} icon="qr-code" title=${c.text} sub=${c.format === 'qr_code' ? 'QR 裡的內容' : '商品條碼'} end=${html`${link && html`<a class="cz-btn is-soft sz-s" href=${c.text} target="_blank" rel="noopener noreferrer">打開</a>`}<${IconBtn} n="copy" size="s" label="複製" onClick=${async () => {
    await copyText(c.text);
    toast('複製了');
  }} /><${IconBtn} n="tray" size="s" label="收進收件箱" onClick=${save} />`} />`;
}
/** 讀一張圖並顯示結果。o：檔案櫃的圖片物件；source：直接給的圖（還沒存） */
export function Reader({ o, source, close }) {
  const [s, set] = useState({ step: 0, say: '準備中' }),
    [text, setText] = useState(''),
    [todos, setTodos] = useState([]),
    [codes, setCodes] = useState([]),
    [model, setModel] = useState(false),
    stop = useRef(null),
    img = source || o?.blobId;
  const show = async (r) => {
    set({ r });
    setText(r.text);
    const l = await findTodos(r.text, r.lines).catch(() => []);
    setTodos(l);
    if (o && r.text)
      store.update(
        o.id,
        { shot: { ...store.peek(o.id).shot, text: r.text, by: r.by, todo: l[0]?.data.title || '' } },
        { undo: false },
      );
  };
  const run = async (mode = 'auto', langs) => {
    stop.current?.abort();
    const c = (stop.current = new AbortController());
    set({ step: 0, say: '準備中' });
    try {
      const r = await readText(img, {
        mode,
        langs,
        signal: c.signal,
        onProgress: (step, say) => c === stop.current && set({ step, say }),
      });
      if (c === stop.current) await show(r);
    } catch (e) {
      if (c === stop.current) set({ bad: e.name === 'AbortError' ? '停下來了' : e.message });
    }
  };
  useEffect(() => {
    canAsk().then(setModel);
    readCodes(img).then(setCodes, () => {});
    if (o?.shot?.text && !o.shot.stale) show({ text: o.shot.text, by: o.shot.by || 'local' });
    else run();
    return () => stop.current?.abort();
  }, [o?.id]);
  const again = (e) =>
    menu(
      e,
      [
        ...LANGS.map((l) => ({
          label: l.name,
          checked: l.id === mainLang(),
          run: () => {
            settings.set('ocr.lang', l.id);
            run('local', l.id === 'eng' ? ['eng'] : [l.id, 'eng']);
          },
        })),
        '-',
        model && { label: '請我接的模型讀', icon: 'sparkles', run: () => run('ai') },
        {
          label: '讀圖的設定',
          icon: 'settings-2',
          run: () => import('../../ocr/setup.mjs').then((m) => m.openReadSetup()),
        },
      ],
      { title: '圖裡主要是什麼字' },
    );
  const found = html`${codes.length > 0 && html`<${List}>${codes.map((c, i) => html`<${Code} key=${i} c=${c} />`)}</${List}>`}`;
  if (!s.r && !s.bad)
    return html`<div class="cp-read"><p class="cp-say">${s.say}</p><${Progress} value=${s.step} label="讀圖進度" /><${Btn} kind="plain" onClick=${() => stop.current?.abort()}>停止</${Btn}>${found}</div>`;
  if (s.bad)
    return html`<div class="cp-read">${found}<${Empty} small icon="scan-text" title=${s.bad} action=${html`<${Btn} onClick=${() => run()}>再讀一次</${Btn}>`} /></div>`;
  return html`<div class="cp-read">${found}${text || s.r.text ? html`<${Area} value=${text} onInput=${setText} rows=${4} aria-label="讀到的字" />` : html`<${Empty} small icon="scan-text" title="這張圖裡沒有讀到字" text="換一種語言，或裁到只剩文字的地方再試。" />`}
    <div class="cp-row"><small>${s.r.by === 'ai' ? '你接的模型讀的' : '在這台裝置上讀的'}</small><i class="cp-gap" /><${Btn} size="s" kind="plain" icon="languages" onClick=${again}>換語言重讀</${Btn}></div>
    ${
      text &&
      html`<${Btn} kind="primary" size="l" block icon="copy" onClick=${async () => {
        await copyText(text);
        toast('複製好了');
      }}>複製文字</${Btn}><div class="cp-row is-even"><${Btn} icon="note" onClick=${() =>
        toNote(o ? [fileOf(o)] : [], { title: '', text }).then(
          () => close?.(),
          (e) => toast(e.message, { tone: 'bad' }),
        )}>放進筆記</${Btn}><${Btn} icon="translate" onClick=${async () => {
        close?.();
        (await import('../translate/state.mjs')).openText({ text });
      }}>翻譯</${Btn}></div>`
    }
    ${todos.length > 0 && html`<${Section} title="圖裡提到的事"><${List}>${todos.map((x, i) => html`<${Found} key=${i} x=${x} o=${o} />`)}</${List}></${Section}>`}</div>`;
}
export const openRead = (o, { side, source } = {}) =>
  sheet(({ close }) => html`<${Reader} o=${o} source=${source} close=${close} />`, {
    title: '圖裡的字',
    side,
    size: 'm',
  });
