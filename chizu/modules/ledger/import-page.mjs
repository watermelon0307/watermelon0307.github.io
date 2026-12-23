// 匯入與匯出。匯入：選檔案 → 看欄位對不對 → 看一眼 → 匯入（一次復原得回來）。同一份再匯入一次不會變兩份。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import { Btn, Card, Field, List, Note, Row, Section, Seg, Select, Toggle, download, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { base, budgetOf, ensureAccount, entries, keepPhoto, setBudget } from './data.mjs';
import { money, num } from './money.mjs';
import { FIELDS, compare, exportRows, guessMap, readRows, withKeys } from './table.mjs';
import { readWarmth, warmthPhotos } from './warmth.mjs';
import { catIcon } from './cats.mjs';
import { monthKey } from './sums.mjs';

// 網路銀行下載的 .xls 有很多其實是網頁：列數最多的那張表就是明細
function webTable(text) {
  const tables = [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('table')].map((t) => [...t.rows].map((r) => [...r.cells].map((c) => c.textContent.trim())));
  if (!tables.length) throw new Error('這份檔案裡沒有表格，另存成 CSV 或 .xlsx 再試一次');
  return tables.sort((a, b) => b.length - a.length)[0];
}
async function rowsOf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.size > 30e6) throw new Error('檔案太大了（超過 30 MB），先分成幾個月再匯入');
  if (/\.xlsx$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const { fromXLSX, Book } = await import('../../calc/sheet.mjs'),
      book = new Book(await fromXLSX(bytes), { now: new Date() }),
      s = book.sheets[0],
      b = s.bounds();
    return Array.from({ length: b.r2 + 1 }, (_, r) => Array.from({ length: b.c2 + 1 }, (_, c) => String(s.display(r, c) ?? '')));
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('這是舊的 .xls 格式，先用 Excel 另存成 .xlsx 或 CSV');
  const { decodeText, parseDelimited } = await import('../../calc/csv.mjs'),
    { text } = decodeText(bytes);
  if (/^\s*<(?:!doctype|html|head|meta|body|table|style)/i.test(text)) return webTable(text);
  return parseDelimited(bytes, {}).rows.map((r) => r.map((c) => String(c ?? '')));
}
/** 把勾選的寫進來。帳戶、專案照名字找，沒有就建立 */
export function bring(items, { label = `匯入 ${items.length} 筆帳`, photos } = {}) {
  return store.tx(label, () => {
    const seen = new Map(),
      account = (n) => {
        if (!n) return null;
        if (!seen.has(n)) seen.set(n, ensureAccount(n));
        return seen.get(n);
      },
      projects = new Map(store.all('project').map((p) => [p.title, p.id])),
      out = [];
    for (const { line: _, state: _s, uid: _u, photo, project, time, sub: _b, ...x } of items) {
      const e = store.create(
        'expense',
        {
          ...x,
          account: account(x.account),
          toAccount: x.type === 'transfer' ? account(x.toAccount) : null,
          projectId: projects.get(project) || null,
          ...(time && { time })
        },
        { source: 'import' }
      );
      out.push(e);
      const p = photo && photos?.get(photo);
      if (p) keepPhoto(e, [p]);
    }
    return out;
  });
}
const sums = (l) => [l.filter((i) => i.type === 'out').length, l.filter((i) => i.type === 'in').length, l.filter((i) => i.type === 'transfer').length];
const kinds = (l) => {
  const [o, i, t] = sums(l);
  return [o && `支出 ${o} 筆`, i && `收入 ${i} 筆`, t && `轉帳 ${t} 筆`].filter(Boolean).join('、');
};
const span = (l) => {
  const d = l.map((i) => i.date).sort();
  return d.length ? (d[0] === d.at(-1) ? d[0] : `${d[0].replaceAll('-', '/')} 到 ${d.at(-1).replaceAll('-', '/')}`) : '';
};
function Peek({ list }) {
  const [n, set] = useState(6);
  return html`<${List}>${list.slice(0, n).map((i, k) => html`<${Row} key=${k} class="lg-row" icon=${i.type === 'transfer' ? 'arrow-left-right' : catIcon(i.category, i.type)} title=${i.title} sub=${[fmtShort(i.date), i.type === 'transfer' ? [i.account, i.toAccount].filter(Boolean).join(' → ') : i.category, i.type !== 'transfer' && i.account, i.state === 'maybe' && '可能記過了'].filter(Boolean).join('・')} meta=${html`<span class=${i.type === 'in' ? 'lg-n is-in' : 'lg-n'}>${i.type === 'in' ? '+' : ''}${i.currency === base() ? num(i.amount) : money(i.amount, i.currency)}</span>`} />`)}</${List}>${list.length > n && html`<${Btn} size="s" kind="plain" block onClick=${() => set(n + 30)}>再看一些（還有 ${list.length - n} 筆）</${Btn}>`}`;
}

function Sheet({ name, rows, back }) {
  const pane = usePane(),
    first = useMemo(() => guessMap(rows), [rows]),
    saved = settings.peek('ledger.maps', {})?.[first.key],
    [map, setMap] = useState(saved?.map || first.map),
    [plus, setPlus] = useState(saved?.plus || ''),
    [twice, setTwice] = useState(false),
    need = map.date === undefined || (map.amount === undefined && map.out === undefined && map.in === undefined),
    [open, setOpen] = useState(need),
    old = entries();
  const r = useMemo(() => {
      if (need) return { items: [], skipped: [] };
      const x = readRows(rows, { head: first.head, map }, { currency: base(), ...(plus && { plus }) });
      return { ...x, items: compare(withKeys(x.items), old) };
    }, [rows, map, plus, need, old]),
    fresh = r.items.filter((i) => i.state === 'new'),
    maybe = r.items.filter((i) => i.state === 'maybe'),
    again = r.items.length - fresh.length - maybe.length,
    take = twice ? [...fresh, ...maybe].sort((a, b) => a.line - b.line) : fresh;
  const go = () => {
      try {
        bring(take);
        settings.set('ledger.maps', (o) => ({ ...o, [first.key]: { map, plus } }));
        toast(`匯入 ${take.length} 筆`, { undo: true, icon: 'check' });
        pane.go(
          '#/ledger/month/' +
            monthKey(
              take
                .map((i) => i.date)
                .sort()
                .at(-1)
            ),
          { replace: true }
        );
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    },
    put = (f, v) =>
      setMap((o) => {
        const n = { ...o };
        if (v === '') delete n[f];
        else n[f] = v;
        return n;
      });
  return html`<div class="lg-imp"><div class="lg-imp-h"><p class="lg-cap">${first.from ? `${first.from} 的檔案` : '這份檔案'}</p><b>${name}</b><p class="lg-sub">${r.items.length ? `${kinds(r.items)}・${span(r.items)}` : `${rows.length} 列`}</p></div>
    ${need && html`<${Note} tone="warn">認不出哪一欄是${map.date === undefined ? '日期' : '金額'}，在下面選一下。</${Note}>`}
    <${Section} title="欄位" action=${html`<${Btn} size="s" kind="plain" icon=${open ? 'caret-up' : 'caret-down'} onClick=${() => setOpen(!open)}>${open ? '收起' : '改對應'}</${Btn}>`}>${open ? html`<${Card}><div class="lg-maps">${FIELDS.filter((f) => f.id !== 'uid').map((f) => html`<label key=${f.id}><span>${f.name}</span><${Select} label=${f.name} value=${map[f.id] ?? ''} options=${[{ v: '', label: '沒有' }, ...first.names.map((n, i) => ({ v: i, label: n || `第 ${i + 1} 欄` }))]} onChange=${(v) => put(f.id, v)} /></label>`)}</div>${map.amount !== undefined && map.type === undefined && html`<${Field} label="金額是正的代表"><${Seg} block label="金額是正的代表" value=${plus || 'auto'} options=${[{ v: 'auto', label: '自動判斷' }, { v: 'out', label: '支出' }, { v: 'in', label: '收入' }]} onChange=${(v) => setPlus(v === 'auto' ? '' : v)} /></${Field}>`}</${Card}>` : html`<p class="lg-hint">${FIELDS.filter((f) => map[f.id] !== undefined && f.id !== 'uid').map((f) => (f.name === first.names[map[f.id]] ? f.name : `${f.name} ← ${first.names[map[f.id]]}`)).join('、')}${saved ? '（和上次一樣）' : ''}</p>`}</${Section}>
    ${take.length > 0 && html`<${Section} title="會匯入的" note=${`${take.length} 筆`}><${Card}><${Peek} list=${take} /></${Card}></${Section}>`}
    ${(again > 0 || maybe.length > 0 || r.skipped.length > 0) && html`<div class="lg-notes">${again > 0 && html`<p>${again} 筆以前匯入過了，跳過。</p>`}${maybe.length > 0 && html`<label><span>${maybe.length} 筆和你記過的同一天、同金額，先不匯入</span><${Toggle} on=${twice} label="這些也匯入" onChange=${setTwice} /></label>`}${r.skipped.length > 0 && html`<p>${r.skipped.length} 列沒有讀：${[...new Set(r.skipped.map((s) => s.why))].join('、')}（第 ${r.skipped.slice(0, 5).map((s) => s.line).join('、')} 列${r.skipped.length > 5 ? '…' : ''}）</p>`}</div>`}
    <div class="lg-go2"><${Btn} kind="primary" size="l" block disabled=${!take.length} onClick=${go}>${take.length ? `匯入 ${take.length} 筆` : '沒有新的可以匯入'}</${Btn}><${Btn} kind="plain" block onClick=${back}>換一個檔案</${Btn}></div></div>`;
}
function Warmth({ data, back }) {
  const pane = usePane(),
    old = entries(),
    list = useMemo(
      () =>
        compare(
          data.items.map((x) => x),
          old
        ),
      [data, old]
    ),
    fresh = list.filter((i) => i.state !== 'again'),
    [photos, setPhotos] = useState(data.photos > 0),
    [plan, setPlan] = useState(!!data.budget && !budgetOf(monthKey(today()))),
    [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const pics = photos ? await warmthPhotos(new Set(fresh.map((i) => i.photo).filter(Boolean))) : null;
      store.tx(`從餘溫帶進 ${fresh.length} 筆`, () => {
        bring(fresh, { photos: pics });
        if (plan && data.budget) setBudget(monthKey(today()), data.budget);
      });
      toast(`帶進來 ${fresh.length} 筆`, { undo: true, icon: 'check' });
      pane.go(
        '#/ledger/month/' +
          monthKey(
            fresh
              .map((i) => i.date)
              .sort()
              .at(-1)
          ),
        { replace: true }
      );
    } catch (e) {
      toast(e.message, { tone: 'bad' });
      setBusy(false);
    }
  };
  return html`<div class="lg-imp"><div class="lg-imp-h"><p class="lg-cap">餘溫裡的記帳</p><b>${fresh.length ? `${fresh.length} 筆可以帶進來` : '都帶進來過了'}</b><p class="lg-sub">${kinds(data.items)}・${span(data.items)}</p></div>${fresh.length > 0 && html`<${Card}><${Peek} list=${fresh} /></${Card}><div class="lg-notes">${data.photos > 0 && html`<label><span>收據照片（${data.photos} 張）也帶進來</span><${Toggle} on=${photos} label="收據照片" onChange=${setPhotos} /></label>`}${data.budget && html`<label><span>預算也用同一份</span><${Toggle} on=${plan} label="預算" onChange=${setPlan} /></label>`}${list.length > fresh.length && html`<p>${list.length - fresh.length} 筆已經在這裡了，跳過。</p>`}<p>餘溫裡的紀錄不會被改動。</p></div>`}<div class="lg-go2">${fresh.length > 0 && html`<${Btn} kind="primary" size="l" block busy=${busy} onClick=${go}>帶進 ${fresh.length} 筆</${Btn}>`}<${Btn} kind="plain" block onClick=${back}>回上一步</${Btn}></div></div>`;
}

// ---------- 匯出 ----------
export async function exportFile(list, as) {
  const nameOf = (id) => store.peek(id)?.title || '',
    rows = exportRows(list, nameOf),
    name = `芝芝記帳 ${today()}`,
    { toDelimited } = await import('../../calc/csv.mjs'),
    csv = toDelimited(rows, ',', { newline: '\r\n', guard: true, show: (v) => (v === null || v === undefined ? '' : String(v)) });
  if (as === 'csv') return download('\ufeff' + csv, name + '.csv', 'text/csv;charset=utf-8');
  const { Book, fromCSV, toXLSX } = await import('../../calc/sheet.mjs');
  download(new Blob([toXLSX(new Book(fromCSV(csv, { name: '記帳' })))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + '.xlsx');
}
function ExportForm({ close }) {
  const [range, setRange] = useState('year'),
    [as, setAs] = useState('xlsx'),
    t = today(),
    all = entries(),
    list = all.filter((e) => range === 'all' || String(e.date).startsWith(range === 'year' ? t.slice(0, 4) : t.slice(0, 7)));
  return html`<div class="cz-form"><${Field} label="哪一段"><${Seg} block label="哪一段" value=${range} options=${[{ v: 'month', label: '這個月' }, { v: 'year', label: '今年' }, { v: 'all', label: '全部' }]} onChange=${setRange} /></${Field}><${Field} label="格式"><${Seg} block label="格式" value=${as} options=${[{ v: 'xlsx', label: 'Excel' }, { v: 'csv', label: 'CSV' }]} onChange=${setAs} /></${Field}><${Btn} kind="primary" size="l" block icon="download" disabled=${!list.length} onClick=${async () => { try { await exportFile(list, as); close(); } catch (e) { toast('檔案做不出來：' + e.message, { tone: 'bad' }); } }}>${list.length ? `下載 ${list.length} 筆` : '這段沒有帳'}</${Btn}></div>`;
}
export const openExport = () => sheet(({ close }) => html`<${ExportForm} close=${close} />`, { title: '匯出', size: 's' });

export function ImportPage() {
  const [file, setFile] = useState(null),
    [warm, setWarm] = useState(null),
    [busy, setBusy] = useState('');
  const pick = async () => {
    const [f] = await pickFiles({ accept: '.csv,.txt,.tsv,.xlsx,.xls,text/csv' });
    if (!f) return;
    setBusy('file');
    try {
      const rows = (await rowsOf(f)).filter((r) => r.some((c) => c.trim()));
      if (rows.length < 2) throw new Error('這個檔案裡沒有資料列');
      setFile({ name: f.name, rows });
    } catch (e) {
      toast(e.message || '這個檔案打不開', { tone: 'bad' });
    }
    setBusy('');
  };
  const warmth = async () => {
    setBusy('warm');
    const d = await readWarmth().catch(() => null);
    setBusy('');
    if (d) setWarm(d);
    else toast('餘溫裡沒有記過帳', { icon: 'wallet' });
  };
  if (file) return html`<${Sheet} ...${file} back=${() => setFile(null)} />`;
  if (warm) return html`<${Warmth} data=${warm} back=${() => setWarm(null)} />`;
  return html`<div class="lg-imp"><${Section} title="匯入"><${Card}><${List}><${Row} icon="file-spreadsheet" title=${busy === 'file' ? '讀檔案…' : '選一個檔案'} sub="CSV 或 Excel，欄位可以自己對" onClick=${pick} /><${Row} icon="flame" title=${busy === 'warm' ? '找找看…' : '從餘溫帶進來'} sub="你在餘溫記過的帳，只讀不改" onClick=${warmth} /></${List}></${Card}></${Section}><${Section} title="匯出"><${Card}><${List}><${Row} icon="download" title="存成檔案" sub="Excel 或 CSV，之後也能再匯入回來" onClick=${openExport} /></${List}></${Card}></${Section}></div>`;
}
