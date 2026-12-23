// 記一筆：打開就能按數字。也能在文字格裡打一句話，一次記好幾筆。改一筆用的是同一個面板。
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { addDays, dateOf, fmtRelDay, today } from '../../core/time.mjs';
import { Btn, Icon, IconBtn, Img, Input, cx, hasLayer, inField, menu, pickDate, pickFiles, toast, useTalk } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import {
  accountChoices,
  accountIcon,
  accountName,
  accountOf,
  base,
  cats,
  change,
  iconOf,
  lastUsed,
  learner,
  myCats,
  nameOf,
  record,
  recordAll,
  remember,
  say
} from './data.mjs';
import { catIcon, guessCategory } from './cats.mjs';
import { isSum, money, nameOf as curName, num, press, showSum, work } from './money.mjs';
import { openMore } from './more.mjs';
import { openSplit, planOf, shareOut, splitText } from './split-form.mjs';

const KEYS = ['7', '8', '9', '÷', 'back', '4', '5', '6', '×', 'clear', '1', '2', '3', '−', 'ok', '.', '0', '00', '+'],
  SAY = { '÷': '除以', '×': '乘', '−': '減', '+': '加', back: '刪掉一個字', clear: '全部清掉', '.': '小數點' };
const TYPES = [
  { v: 'out', label: '支出' },
  { v: 'in', label: '收入' },
  { v: 'transfer', label: '轉帳' }
];
const blank = (type = 'out') => {
  const u = lastUsed();
  return {
    type,
    expr: '',
    title: '',
    category: null,
    date: today(),
    account: type === 'transfer' ? u.from || 'bank' : u[type] || null,
    toAccount: type === 'transfer' ? u.to || 'cash' : null,
    currency: base(),
    shop: '',
    note: '',
    tags: [],
    projectId: null,
    split: null,
    files: [],
    rate: null
  };
};
const fromEntry = (e) => ({
  ...blank(e.type || 'out'),
  ...Object.fromEntries(['title', 'category', 'account', 'toAccount', 'currency', 'shop', 'note', 'projectId', 'rate', 'person', 'dir'].map((k) => [k, e[k] ?? null])),
  title: e.title || '',
  shop: e.shop || '',
  note: typeof e.note === 'string' ? e.note : '',
  type: e.type || 'out',
  expr: String(e.split?.total ?? e.amount ?? ''),
  date: dateOf(e.date),
  tags: e.tags || [],
  split: planOf(e),
  picked: true
});

/** 按鍵盤也能記：沒有在打字、沒有開著別的視窗時才接 */
function useKeys(on, run) {
  const r = useRef(run);
  r.current = run;
  useEffect(() => {
    if (!on) return;
    const h = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented || inField(e.target) || hasLayer()) return;
      const k = { '/': '÷', '*': '×', x: '×', '-': '−', Backspace: 'back', Delete: 'clear', Enter: 'ok' }[e.key] || (/^[\d.+]$/.test(e.key) ? e.key : null);
      if (!k || (k === 'ok' && !e.target.closest?.('.lg-pad') && e.target !== document.body)) return;
      e.preventDefault();
      r.current(k);
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [on]);
}

/** 手機看得到的高度差很多（瀏覽器工具列、安全區、字放大）：放不下就一級一級縮，分類收成一排，數字鍵盤一定看得到 */
function useFit(ref, dep) {
  const fit = (from) => {
    const e = ref.current;
    if (!e) return;
    for (let n = from; n <= 4; n++) {
      e.dataset.fit = n;
      if (e.scrollHeight <= e.clientHeight + 1) return;
    }
  };
  useLayoutEffect(() => fit(+ref.current.dataset.fit || 0), dep);
  useEffect(() => {
    const o = new ResizeObserver(() => fit(0));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
}

const dayMenu = (anchor, value, set) =>
  menu(anchor, [
    ...[0, -1, -2].map((n) => {
      const d = addDays(today(), n);
      return { label: ['今天', '昨天', '前天'][-n], hint: d.slice(5).replace('-', '/'), checked: d === value, run: () => set(d) };
    }),
    '-',
    {
      label: '選別天',
      icon: 'calendar-days',
      run: async () => {
        const d = await pickDate(anchor, value, { clear: false, quick: false });
        if (d) set(d);
      }
    }
  ]);
const accountMenu = (anchor, value, set, none) =>
  menu(
    anchor,
    [
      ...accountChoices().map((a) => ({ label: a.title, icon: a.icon, checked: a.id === value, run: () => set(a.id) })),
      ...(none ? ['-', { label: '不分帳戶', checked: !value, run: () => set(null) }] : [])
    ],
    { title: '用哪個帳戶' }
  );

function Cats({ type, value, onPick }) {
  const mine = myCats(),
    all = useMemo(() => cats(type), [type, mine]),
    few = all.length <= 10 ? all : all.slice(0, 9),
    hit =
      value && !few.some((c) => c.name === value) ? [...few.slice(0, 8), all.find((c) => c.name === value) || { name: value, icon: catIcon(value, type, mine) }] : few;
  const more = (e) =>
    menu(
      e.currentTarget,
      all.map((c) => ({ label: c.name, icon: c.icon, checked: c.name === value, run: () => onPick(c.name) })),
      { title: '全部分類' }
    );
  return html`<div class="lg-cats" role="radiogroup" aria-label="分類">${hit.map((c) => html`<button type="button" key=${c.name} role="radio" aria-checked=${c.name === value} class=${cx('lg-cat', c.name === value && 'is-on')} onClick=${() => onPick(c.name)}><${Icon} n=${c.icon} size=${22} /><span>${c.name}</span></button>`)}${all.length > 10 && html`<button type="button" class="lg-cat is-more" onClick=${more}><${Icon} n="dots-three" size=${22} /><span>更多</span></button>`}</div>`;
}
function Move({ d, set }) {
  const side = (k, label) => {
    const v = d[k],
      a = accountOf(v);
    return html`<button type="button" class="lg-side" onClick=${(e) => accountMenu(e.currentTarget, v, (x) => set({ [k]: x }))}><small>${label}</small><span><${Icon} n=${a ? accountIcon(a) : accountChoices().find((c) => c.id === v)?.icon || 'wallet'} size=${20} /><b>${accountName(v) || '選帳戶'}</b></span></button>`;
  };
  return html`<div class="lg-move">${side('account', '從')}<${IconBtn} n="arrow-left-right" label="對調" onClick=${() => set({ account: d.toAccount, toAccount: d.account })} />${side('toAccount', '到')}</div>`;
}
/** 收支切換做成一排字：上面已經有一排分頁，不要兩排長得一樣 */
const Types = ({ value, onChange }) =>
  html`<div class="lg-types" role="radiogroup" aria-label="收支">${TYPES.map((t) => html`<button type="button" key=${t.v} role="radio" aria-checked=${t.v === value} class=${cx(t.v === value && 'is-on')} onClick=${() => onChange(t.v)}>${t.label}</button>`)}</div>`;
/** 一句話拆出來的幾筆，記下之前先看一眼 */
function Said({ items, onFix }) {
  return html`<ul class="lg-said">${items.map((i, k) => html`<li key=${k}><button type="button" class="lg-said-c" aria-label=${`${i.category || '轉帳'}，換分類`} disabled=${!/^(?:out|in)$/.test(i.type)} onClick=${(e) => menu(e.currentTarget, cats(i.type).map((c) => ({ label: c.name, icon: c.icon, checked: c.name === i.category, run: () => onFix(k, { category: c.name }) })), { title: '分類' })}><${Icon} n=${iconOf(i)} size=${20} /></button><span><b>${i.title}</b><small>${[/^(?:out|in)$/.test(i.type) && i.category !== i.title && i.category, i.date !== today() && fmtRelDay(i.date), i.split && splitText(i), i.account && accountName(i.account)].filter(Boolean).join('・')}</small></span><em>${i.type === 'in' ? '+' : ''}${i.currency === base() ? num(i.amount) : money(i.amount, i.currency)}</em><${IconBtn} n="x" size="s" label=${`不要${i.title}`} onClick=${() => onFix(k, { off: true })} /></li>`)}</ul>`;
}

/** 邊看圖邊填：讀到金額就幫忙填上，使用者已經打的不動 */
async function readPhoto(files, d, put, step) {
  step('正在讀收據…');
  try {
    const { readReceipt } = await import('../receipts/read.mjs'),
      x = await readReceipt(files[0].id, { onStep: () => {} });
    if (x.by === 'none' || !x.total) {
      step(x.why || '收據附上了，金額自己填一下');
      return;
    }
    const now = d();
    put({
      ...(!now.expr && { expr: String(x.total), currency: x.currency || now.currency }),
      ...(!now.title && x.shop && { title: x.shop }),
      ...(!now.shop && x.shop && { shop: x.shop }),
      ...(x.date && x.date <= today() && now.date === today() && { date: x.date }),
      ...(x.items?.length && { items: x.items })
    });
    step(`讀到${x.shop ? ` ${x.shop}` : ''} ${money(x.total, x.currency)}`);
  } catch {
    step('收據附上了，金額自己填一下');
  }
}

export function Pad({ entry, onDone, keys = true }) {
  const pane = usePane(),
    [d, setD] = useState(() => (entry ? fromEntry(entry) : blank())),
    [fixes, setFixes] = useState({}),
    [saved, setSaved] = useState(null),
    [note, setNote] = useState(''),
    [shake, setShake] = useState(0),
    live = useRef(d),
    root = useRef();
  live.current = d;
  const set = (p) => setD((o) => ({ ...o, ...p })),
    total = work(d.expr),
    settle = d.type === 'settle',
    plain = /^(?:out|in)$/.test(d.type);
  const heard = useMemo(() => (!entry && !d.expr && /\d|[百千萬十]/.test(d.title) ? say(d.title).items : []), [d.title, !d.expr]),
    items = heard.map((i, k) => ({ ...i, ...fixes[k] })),
    list = items.filter((i) => !i.off),
    many = list.length > 0;
  const guess = useMemo(
      () => (plain && !d.picked && d.title && !many ? learner()(d.title, d.type) || guessCategory(d.title, d.type, myCats()) : null),
      [d.title, d.type, d.picked, many]
    ),
    category = d.category || guess;
  useEffect(() => {
    if (!note || note.endsWith('…')) return;
    const t = setTimeout(() => setNote(''), 6000);
    return () => clearTimeout(t);
  }, [note]);
  const write = (title) => {
      set({ title });
      setFixes({});
      setSaved(null);
    },
    talk = useTalk({ value: d.title, set: write, who: 'ledger', sep: '、' });
  const type = (v) => {
    const u = lastUsed();
    setSaved(null);
    set({
      type: v,
      category: null,
      picked: false,
      split: null,
      ...(v === 'transfer'
        ? { account: d.account || u.from || 'bank', toAccount: u.to || 'cash' }
        : { account: u[v] || (d.type === 'transfer' ? null : d.account), toAccount: null })
    });
  };
  const done = (ids, text, icon) => {
    setSaved({ ids, text, icon, tx: store.lastTx });
    setFixes({});
  };
  function save() {
    try {
      if (many) {
        const all = list.map((i) => ({ ...i, account: i.account || (i.type === 'out' ? d.account : null) })),
          l = all.length === 1 ? [record(all[0])] : recordAll(all);
        done(
          l.map((e) => e.id),
          l.length > 1 ? `${l.length} 筆` : `${nameOf(l[0])} ${money(l[0].amount, l[0].currency)}`,
          'check'
        );
        set({ title: '' });
        return;
      }
      if (!(total > 0)) {
        setShake((n) => n + 1);
        return;
      }
      const { files, picked: _, expr: _e, ...rest } = d,
        body = { ...rest, title: d.title.trim(), category, ...shareOut(d.split, total, d.currency) };
      if (entry) {
        change(entry.id, { ...entry, ...body, split: body.split || null });
        if (files.length) import('./data.mjs').then((m) => m.keepPhoto(store.peek(entry.id), files));
        toast('改好了', { undo: true, icon: 'check' });
        onDone?.();
        return;
      }
      const e = record(body, { files });
      remember(d);
      done([e.id], [(rest.title.trim() || category || !plain) && nameOf(e), money(e.amount, e.currency)].filter(Boolean).join(' '), iconOf(e));
      setNote('');
      setD((o) => ({ ...blank(o.type), date: o.date, account: o.account, toAccount: o.toAccount, projectId: o.projectId, currency: o.currency, rate: o.rate }));
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  }
  const now = useRef();
  now.current = save;
  /** 還在聽的話先等最後一句，畫面更新過再存 */
  const go = async () => {
    if (talk.on) {
      await talk.done();
      await new Promise((r) => setTimeout(r));
    }
    now.current();
  };
  const hit = (k) => {
    if (k === 'ok') return go();
    if (many) return;
    if (saved) setSaved(null);
    setD((o) => ({ ...o, expr: press(o.expr, k) }));
  };
  useKeys(keys, hit);
  useFit(root, [d.type, many, saved, note]);
  const photo = async (capture) => {
    const [f] = await pickFiles({ accept: 'image/*', ...(capture && { capture: 'environment' }) });
    if (!f) return;
    const file = { id: await blobs.put(f, { name: f.name || '收據.jpg' }), name: f.name || '收據.jpg', mime: f.type || 'image/jpeg', size: f.size };
    set({ files: [file] });
    if (!entry) readPhoto([file], () => live.current, set, setNote);
  };
  const paper = entry?.receipt && store.get(entry.receipt),
    seen = paper && !paper.deletedAt,
    chosen = d.account && accountName(d.account),
    extra = [d.shop && d.shop !== d.title && d.shop, ...(d.tags || []).map((t) => '#' + t), d.projectId && store.get(d.projectId)?.title, d.note && '有備註'].filter(
      Boolean
    );

  return html`<div ref=${root} class=${cx('lg-pad', many && 'is-said', entry && 'is-edit')}>
    <div class="lg-top">${settle ? html`<b class="lg-settle">${d.dir === 'in' ? `${d.person}給我` : `我給${d.person}`}</b>` : html`<${Types} value=${d.type} onChange=${type} />`}<${Btn} size="s" kind="plain" icon="calendar-days" onClick=${(e) => dayMenu(e.currentTarget, d.date, (date) => set({ date }))}>${fmtRelDay(d.date)}</${Btn}></div>
    <div class="lg-amt" key=${'s' + shake} data-shake=${shake ? '' : undefined}>
      <p class="lg-line" role="status">${saved ? html`<button type="button" class="lg-just" onClick=${() => pane.go(saved.ids.length === 1 ? '#/ledger/' + saved.ids[0] : '#/ledger/month')}><${Icon} n="check" size=${16} /><span>剛記下 ${saved.text}</span></button><button type="button" class="lg-undo" onClick=${() => { store.undoStep(saved.tx); setSaved(null); }}>復原</button>` : note ? html`<span class="lg-note">${note}</span>` : isSum(d.expr) ? html`<span class="lg-sum">${showSum(d.expr)}</span>` : d.split && total ? html`<span class="lg-sum">${splitText({ ...shareOut(d.split, total, d.currency), currency: d.currency })}</span>` : null}</p>
      ${!many && html`<output class=${cx('lg-big', !d.expr && 'is-zero')} style=${{ '--n': Math.max(1, num(total || 0).length) }}><b>${d.expr ? (isSum(d.expr) ? num(total || 0) : showSum(d.expr)) : '0'}</b><button type="button" class="lg-cur" onClick=${() => openMore(d, set, { focus: 'currency' })}>${d.currency === 'TWD' ? '元' : curName(d.currency)}</button></output>`}
    </div>
    ${!settle && html`<${Input} class="lg-text" value=${d.title} clear placeholder=${entry ? '名稱' : '寫名稱，或「午餐 120」'} aria-label="名稱，或一句話記好幾筆" enterkeyhint="done" onInput=${write} onEnter=${go} end=${talk.can && (!d.title || talk.on) && html`<${IconBtn} n="microphone" label=${talk.on ? '說完了' : '用說的'} on=${talk.on || undefined} onClick=${talk.toggle} />`} />`}
    ${many ? html`<${Said} items=${items.map((i) => i)} onFix=${(k, p) => setFixes((o) => ({ ...o, [k]: { ...o[k], ...p } }))} /><${Btn} kind="primary" size="l" block class="lg-go" onClick=${go}>記下${list.length > 1 ? ` ${list.length} 筆` : ''}</${Btn}>` : html`
      <div class="lg-mid">${d.type === 'transfer' ? html`<${Move} d=${d} set=${set} />` : plain ? html`<${Cats} key=${d.type} type=${d.type} value=${category} onPick=${(c) => set({ category: c === d.category ? null : c, picked: true })} />` : null}</div>
      <div class="lg-tools">${d.type !== 'transfer' && html`<${Btn} size="s" icon=${chosen ? accountIcon(accountOf(d.account)) : 'wallet'} class=${chosen ? 'is-set' : ''} onClick=${(e) => accountMenu(e.currentTarget, d.account, (account) => set({ account }), true)}>${chosen || '帳戶'}</${Btn}>`}
        ${plain && (seen ? html`<${Btn} size="s" class="is-set" icon="receipt" onClick=${() => pane.go('#/receipts/' + entry.receipt)}>看收據</${Btn}>` : html`<${Btn} size="s" class=${d.files.length ? 'is-set' : ''} icon=${d.files.length ? undefined : 'camera'} onClick=${(e) => menu(e.currentTarget, [{ label: '拍一張', icon: 'camera', run: () => photo(true) }, { label: '選圖片', icon: 'image', run: () => photo() }, ...(d.files.length ? ['-', { label: '拿掉', icon: 'x', run: () => set({ files: [] }) }] : [])])}>${d.files.length ? html`<${Img} id=${d.files[0].id} class="lg-thumb" />` : ''}收據</${Btn}>`)}
        ${d.type === 'out' && html`<${Btn} size="s" icon="users" class=${d.split ? 'is-set' : ''} onClick=${async () => { const s = await openSplit(d.split, total || 0, d.currency); if (s !== undefined) set({ split: s }); }}>${d.split ? `${d.split.people.length + 1} 人分` : '分帳'}</${Btn}>`}
        ${!settle && html`<${Btn} size="s" icon=${extra.length ? 'tag' : 'dots-three'} class=${extra.length ? 'is-set' : ''} onClick=${() => openMore(d, set)}>${extra.length ? extra.slice(0, 2).join('、') : '更多'}</${Btn}>`}</div>
      <div class="lg-keys">${KEYS.map((k) => html`<button type="button" key=${k} class=${cx('lg-key', /[÷×−+]/.test(k) && 'is-op', k === 'ok' && 'is-ok', /back|clear/.test(k) && 'is-fn')} aria-label=${SAY[k]} onPointerDown=${(e) => e.preventDefault()} onClick=${() => hit(k)}>${k === 'back' ? html`<${Icon} n="delete" size=${22} />` : k === 'clear' ? 'C' : k === 'ok' ? (entry ? '存好' : '記下') : k}</button>`)}</div>`}
  </div>`;
}
