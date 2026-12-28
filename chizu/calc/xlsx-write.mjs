// 寫 XLSX：Excel、LibreOffice、Numbers、Google 試算表都能打開。
import { DateValue, isError } from './values.mjs';
import { cellName, colName, parseRange, quoteSheet, rangeName } from './refs.mjs';
import { HEAD, escapeXml, tag } from './xml.mjs';
import { StyleWriter } from './xlsx-style.mjs';
import { needsArray, toExcelFormula } from './xlsx-formula.mjs';
import { ICONS, fflate } from './xlsx-read.mjs';
import { compile } from './parser.mjs';
import { conditionValue } from './conditions.mjs';
import { hex } from './styles.mjs';
import { packSpans } from './spans.mjs';
import { formatText } from './numfmt.mjs';
import { Book, DEFAULTS } from './book.mjs';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
/** 讓 Excel 知道哪些算式是「會自己展開」的那一種，不然會變成老式的 {=…}。 */
const METADATA = `${HEAD}<metadata xmlns="${MAIN}" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>`;

/**
 * 試算表 → .xlsx 的位元組。input 可以是 Book、Sheet、[Sheet, …] 或存檔的資料。
 * warnings 給一個空陣列，就會收到「哪些東西 Excel 沒有，改用什麼方式存」。
 * printSheets 依匯出順序指定單頁寬的工作表。{ landscape, repeatHeader } 可選橫印、每頁重印首列。
 * 沒指定的工作表沿用原本設定。這裡不限制列印高度，長表可以往下分頁。
 */
export function toXLSX(input, { warnings = [], printSheets = [] } = {}) {
  const list = Array.isArray(input) && input.every((s) => s?.book) ? input : null;
  if (list && !list.length) throw Error('請至少選擇一張可見的工作表。');
  const book = list ? list[0].book : input instanceof Book ? input : input?.book instanceof Book ? input.book : new Book(input), sheets = list || book.sheets;
  // Excel 需要一張可見的分頁。不能直接把排在最前面的隱藏明細改成可見。
  const active = sheets.findIndex(s => !s.hidden);
  if (active < 0) throw Error('請至少選擇一張可見的工作表。');
  book.recalc();
  const job = { book, active, warnings, styles: new StyleWriter(), strings: new Map(), dynamic: false, lost: [], options: [], optionsName: book.freeName('選項清單'), knows: (name) => sheets.includes(book.find(name)) };
  const files = {}, parts = sheets.map((s, i) => writeSheet(job, s, i, files, printSheets[i]));
  if (job.options.length) parts.push(writeOptions(job));
  const names = [...book.names.values()].map((n) => [n.name, excelText(job, n.raw)]).filter(([, f]) => f);
  if (job.lost.length) warnings.push(`有 ${job.lost.length} 格用到 Excel 沒有的函式，已改存目前的結果（${job.lost.slice(0, 3).join('、')}${job.lost.length > 3 ? '…' : ''}）。`);

  parts.forEach((p, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = p.xml; });
  const link = (id, type, target) => tag('Relationship', { Id: id, Type: `${REL}/${type}`, Target: target });
  const n = parts.length, localNames = sheets.map((s, i) => {
    const ref = escapeXml(quoteSheet(s.name)) + '!';
    const filter = s.filtering ? tag('definedName', { name: '_xlnm._FilterDatabase', localSheetId: i, hidden: 1 }, ref + absolute(filterBox(s))) : '';
    const titles = printSheets[i]?.repeatHeader ? tag('definedName', { name: '_xlnm.Print_Titles', localSheetId: i }, ref + '$1:$1') : '';
    return filter + titles;
  }).join('');
  const view = tag('workbookView', { activeTab: active || undefined });
  files['xl/workbook.xml'] = HEAD + tag('workbook', { xmlns: MAIN, 'xmlns:r': REL }, '<workbookPr/><bookViews>' + view + '</bookViews>' + tag('sheets', {}, parts.map((p, i) => tag('sheet', { name: p.name, sheetId: i + 1, state: p.hidden ? 'hidden' : undefined, 'r:id': `rId${i + 1}` })).join(''))
    + (names.length || localNames ? tag('definedNames', {}, localNames + names.map(([name, f]) => tag('definedName', { name }, escapeXml(f))).join('')) : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/>');
  files['xl/_rels/workbook.xml.rels'] = HEAD + tag('Relationships', { xmlns: `${PKG}/relationships` }, parts.map((_, i) => link(`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('') + link(`rId${n + 1}`, 'styles', 'styles.xml') + link(`rId${n + 2}`, 'sharedStrings', 'sharedStrings.xml') + (job.dynamic ? link(`rId${n + 3}`, 'sheetMetadata', 'metadata.xml') : ''));
  files['_rels/.rels'] = HEAD + tag('Relationships', { xmlns: `${PKG}/relationships` }, link('rId1', 'officeDocument', 'xl/workbook.xml'));
  files['xl/styles.xml'] = job.styles.xml();
  files['xl/sharedStrings.xml'] = HEAD + tag('sst', { xmlns: MAIN, uniqueCount: job.strings.size }, [...job.strings.keys()].map((s) => `<si>${textXml(s)}</si>`).join(''));
  if (job.dynamic) files['xl/metadata.xml'] = METADATA;
  const override = (path, type) => tag('Override', { PartName: `/${path}`, ContentType: `${TYPE}.${type}+xml` }), commented = Object.keys(files).filter((k) => k.startsWith('xl/comments'));
  files['[Content_Types].xml'] = HEAD + tag('Types', { xmlns: `${PKG}/content-types` }, '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (commented.length ? '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>' : '')
    + override('xl/workbook.xml', 'sheet.main') + parts.map((_, i) => override(`xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('') + override('xl/styles.xml', 'styles') + override('xl/sharedStrings.xml', 'sharedStrings') + (job.dynamic ? override('xl/metadata.xml', 'sheetMetadata') : '') + commented.map((k) => override(k, 'comments')).join(''));
  const order = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml'], bytes = {};
  for (const k of [...order, ...Object.keys(files).filter((x) => !order.includes(x))]) bytes[k] = fflate.strToU8(files[k]);
  return fflate.zipSync(bytes, { level: 6, mtime: '1980-01-02T00:00:00' });
}

const preserve = (s) => /^\s|\s$|\n|\t| {2}/.test(s);
/** 內容剛好長得像 _x000D_ 的要先跳脫，Excel 才不會把它換成別的字。 */
const textXml = (s) => { const t = escapeXml(s.replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')); return `<t${preserve(s) ? ' xml:space="preserve"' : ''}>${t}</t>`; };
const absolute = (b) => `$${colName(b.c1)}$${b.r1 + 1}:$${colName(b.c2)}$${b.r2 + 1}`;
const filterBox = (s) => { const b = s.clip(s.filtering.box); return { ...b, r2: Math.max(b.r1, Math.min(b.r2, s.lines.length - 1)) }; };
function excelText(job, raw) { try { return toExcelFormula(compile(raw), job.knows); } catch { return null; } }

// ── 一張工作表 ──────────────────────────────────────────────
function writeSheet(job, s, index, files, print) {
  const rels = [], extra = [], rel = (type, target, external = false) => { rels.push(tag('Relationship', { Id: `rId${rels.length + 1}`, Type: `${REL}/${type}`, Target: target, TargetMode: external ? 'External' : undefined })); return `rId${rels.length}`; };
  const data = writeRows(job, s), { rows, cols } = s.frozen, notes = [];
  const pane = rows || cols ? tag('pane', { xSplit: cols || undefined, ySplit: rows || undefined, topLeftCell: cellName(rows, cols), activePane: rows && cols ? 'bottomRight' : rows ? 'bottomLeft' : 'topRight', state: 'frozen' }) : '';
  const links = [];
  s.eachCell((c) => {
    if (c.link) links.push(tag('hyperlink', c.link[0] === '#' ? { ref: c.name, location: c.link.slice(1) } : { ref: c.name, 'r:id': rel('hyperlink', c.link, true) }));
    if (c.note) notes.push(c);
  });
  if (notes.length) { writeNotes(files, index, notes); rel('comments', `../comments${index + 1}.xml`); extra.push(tag('legacyDrawing', { 'r:id': rel('vmlDrawing', `../drawings/vmlDrawing${index + 1}.vml`) })); }
  const tab = s.color ? tag('tabColor', { rgb: `FF${hex(s.color).slice(1)}` }) : '';
  const xml = HEAD + tag('worksheet', { xmlns: MAIN, 'xmlns:r': REL }, [
    tab || print ? tag('sheetPr', {}, tab + (print ? tag('pageSetUpPr', { fitToPage: 1 }) : '')) : '',
    tag('sheetViews', {}, tag('sheetView', { workbookViewId: 0, tabSelected: index === job.active }, pane)),
    tag('sheetFormatPr', { defaultColWidth: chars(DEFAULTS.width), defaultRowHeight: DEFAULTS.height * 0.75, customHeight: 1 }),
    writeCols(job, s), data, writeFilter(s),
    s.merges.length ? tag('mergeCells', { count: s.merges.length }, s.merges.map((m) => tag('mergeCell', { ref: rangeName(m) })).join('')) : '',
    writeConditions(job, s), writeRules(job, s), links.length ? tag('hyperlinks', {}, links.join('')) : '',
    '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>',
    print ? tag('pageSetup', { paperSize: 9, orientation: print.landscape ? 'landscape' : 'portrait', fitToWidth: 1, fitToHeight: 0 }) : '',
    ...extra
  ].join(''));
  if (rels.length) files[`xl/worksheets/_rels/sheet${index + 1}.xml.rels`] = HEAD + tag('Relationships', { xmlns: `${PKG}/relationships` }, rels.join(''));
  return { name: s.name, xml, hidden: s.hidden };
}
const chars = (px) => Math.round(px / 7 * 1000) / 1000;

function writeCols(job, s) {
  const seen = new Map();
  for (const c of new Set([...s.widths.keys(), ...s.hiddenCols, ...s.colStyles.keys()])) seen.set(c, JSON.stringify([s.widths.get(c) ?? DEFAULTS.width, s.widths.has(c), s.hiddenCols.has(c), s.colStyles.has(c) ? job.styles.id(s.styles.get(s.colStyles.get(c))) : null]));
  if (!seen.size) return '';
  return tag('cols', {}, Object.entries(packSpans(seen, 'col')).map(([key, v]) => {
    const [w, custom, hidden, style] = JSON.parse(v), b = parseRange(key.includes(':') ? key : `${key}:${key}`);
    return tag('col', { min: b.c1 + 1, max: b.c2 + 1, width: chars(w), style: style ?? undefined, hidden, customWidth: custom });
  }).join(''));
}

function writeRows(job, s) {
  const out = [], last = Math.max(s.lines.length, ...[...s.rowStyles.keys(), ...s.heights.keys(), ...s.hiddenRows].map((r) => r + 1), 0);
  for (let r = 0; r < last; r++) {
    const line = s.lines[r], cells = [], h = s.heights.get(r), style = s.rowStyles.has(r) ? job.styles.id(s.styles.get(s.rowStyles.get(r))) : null, hidden = s.isHidden(r);
    if (line) for (let c = 0; c < line.length; c++) { const cell = line[c]; if (cell && (cell.raw !== null || cell.style !== null || cell.from)) cells.push(writeCell(job, s, cell)); }
    if (cells.length || h || style !== null || hidden) out.push(tag('row', { r: r + 1, s: style ?? undefined, customFormat: style !== null, ht: h ? Math.round(h * 75) / 100 : undefined, customHeight: !!h, hidden }, cells.join('')));
  }
  return tag('sheetData', {}, out.join(''));
}
const DATE_CODES = { date: 'yyyy/m/d', datetime: 'yyyy/m/d h:mm', time: 'h:mm', duration: '[h]:mm' };
const KNOWN_ERRORS = new Set(['#DIV/0!', '#N/A', '#NAME?', '#NULL!', '#NUM!', '#REF!', '#VALUE!']);

function writeCell(job, s, cell) {
  const { row, col, value } = cell, style = s.styleAt(row, col), date = value instanceof DateValue;
  let v = value, num = style.num || '';
  if (date) { num ||= DATE_CODES[value.kind]; v = value.kind === 'date' || value.kind === 'datetime' ? (value.serial < 61 ? (value.serial < 2 ? formatText(value, num) : value.serial - 1) : value.serial) : value.serial; }
  const attrs = { r: cellName(row, col), s: job.styles.id(style, num) || undefined }, formula = cell.code ? writeFormula(job, s, cell, attrs) : '';
  if (v === null || (cell.from && v === undefined)) return formula ? tag('c', attrs, formula) : tag('c', attrs);
  if (isError(v)) return tag('c', { ...attrs, t: 'e' }, `${formula}<v>${escapeXml(KNOWN_ERRORS.has(v.code) ? v.code : '#VALUE!')}</v>`);
  if (typeof v === 'boolean') return tag('c', { ...attrs, t: 'b' }, `${formula}<v>${v ? 1 : 0}</v>`);
  if (typeof v === 'number') return tag('c', attrs, `${formula}<v>${v}</v>`);
  const text = String(v).slice(0, 32767); // Excel 一格最多 32767 個字
  if (formula) return tag('c', { ...attrs, t: 'str' }, `${formula}<v>${escapeXml(text)}</v>`);
  if (!job.strings.has(text)) job.strings.set(text, job.strings.size);
  return tag('c', { ...attrs, t: 's' }, `<v>${job.strings.get(text)}</v>`);
}
function writeFormula(job, s, cell, attrs) {
  const text = toExcelFormula(cell.code, job.knows);
  if (text === null || text.length > 8192) { job.lost.push(`${s.name}!${cell.name}`); return ''; }
  if (!cell.area && !needsArray(cell.code.ast)) return tag('f', {}, escapeXml(text));
  job.dynamic = true;
  attrs.cm = 1;
  const { rows = 1, cols = 1, blocked } = cell.area || {}, box = blocked ? { r2: cell.row, c2: cell.col } : { r2: cell.row + rows - 1, c2: cell.col + cols - 1 };
  return tag('f', { t: 'array', ref: rangeName({ r1: cell.row, c1: cell.col, ...box }) }, escapeXml(text));
}

function writeNotes(files, index, cells) {
  files[`xl/comments${index + 1}.xml`] = HEAD + tag('comments', { xmlns: MAIN }, '<authors><author>CHIZU</author></authors>' + tag('commentList', {}, cells.map((c) => tag('comment', { ref: c.name, authorId: 0 }, `<text>${textXml(c.note)}</text>`)).join('')));
  const shape = (c, i) => `<v:shape id="_x0000_s${1025 + index * 1024 + i}" type="#_x0000_t202" style="position:absolute;width:180pt;height:80pt;z-index:${i + 1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${c.col + 1}, 15, ${Math.max(0, c.row - 1)}, 10, ${c.col + 3}, 15, ${c.row + 4}, 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${c.row}</x:Row><x:Column>${c.col}</x:Column></x:ClientData></v:shape>`;
  files[`xl/drawings/vmlDrawing${index + 1}.vml`] = `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${index + 1}"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>${cells.map(shape).join('')}</xml>`;
}

// ── 篩選、驗證、條件格式 ────────────────────────────────────
const OPS = { '=': 'equal', '<>': 'notEqual', '>': 'greaterThan', '>=': 'greaterThanOrEqual', '<': 'lessThan', '<=': 'lessThanOrEqual', between: 'between', notBetween: 'notBetween' };
const WILD = { contains: ['equal', (v) => `*${v}*`], notContains: ['notEqual', (v) => `*${v}*`], starts: ['equal', (v) => `${v}*`], ends: ['equal', (v) => `*${v}`], blank: ['equal', () => ' '], notBlank: ['notEqual', () => ' '] };
const literal = (v) => String(v).replace(/[*?~]/g, '~$&'); // Excel 把這三個字當萬用字元
const plainArg = (v) => { const x = conditionValue(v); return x instanceof DateValue ? x.serial : typeof x === 'string' ? literal(x) : x; };
function customFilter(how) {
  if (WILD[how.op]) return [tag('customFilter', { operator: WILD[how.op][0], val: WILD[how.op][1](literal(how.value ?? '')) })];
  if (how.op === 'between') return [tag('customFilter', { operator: 'greaterThanOrEqual', val: plainArg(how.value) }), tag('customFilter', { operator: 'lessThanOrEqual', val: plainArg(how.value2) })];
  return OPS[how.op] && how.op !== 'notBetween' ? [tag('customFilter', { operator: OPS[how.op], val: plainArg(how.value) })] : null;
}
/** Excel 一欄最多兩個條件，而且只能全部「且」或全部「或」。 */
function customFilters(how) {
  const parts = (how.all || how.any || [how]).map(customFilter), [first] = parts, both = how.all || (parts.length === 1 && first?.length === 2);
  if (!parts.every(Boolean) || parts.flat().length > 2 || (!both && parts.some((p) => p.length > 1))) return null;
  return tag('customFilters', { and: both ? 1 : undefined }, parts.flat().join(''));
}
/** Excel 沒有的篩選方式就不寫條件，篩掉的列仍然是藏起來的。 */
function writeFilter(s) {
  if (!s.filtering) return '';
  const box = filterBox(s), cols = [...s.filtering.cols].sort((a, b) => a[0] - b[0]).map(([c, how]) => {
    let body = null;
    if (how.show) body = tag('filters', { blank: how.show.some((x) => x === '') }, how.show.filter((x) => x !== '').map((val) => tag('filter', { val })).join(''));
    else if (how.top || how.bottom) body = tag('top10', { top: how.top ? undefined : 0, percent: !!how.percent, val: how.top || how.bottom });
    else if (how.op === 'date') body = ['last7', 'next7', 'past', 'future'].includes(how.value) ? null : tag('dynamicFilter', { type: how.value });
    else body = customFilters(how);
    return body ? tag('filterColumn', { colId: c - box.c1 }, body) : '';
  });
  return tag('autoFilter', { ref: rangeName(box) }, cols.join(''));
}

/** 條件或驗證裡的值 → 公式欄位的寫法。 */
function operand(job, v) {
  if (typeof v === 'string' && v[0] === '=' && v.length > 1) return excelText(job, v);
  const x = conditionValue(v);
  return x === null ? null : x instanceof DateValue ? String(x.serial) : typeof x === 'string' ? `"${x.replace(/"/g, '""')}"` : typeof x === 'boolean' ? (x ? 'TRUE' : 'FALSE') : String(x);
}
const area = (boxes) => boxes.map((b) => rangeName(b)).join(' ').replace(/([A-Z]+\d+):([A-Z]+)(?= |$)/g, '$1:$21048576');
const RULE_TYPES = { integer: 'whole', number: 'decimal', date: 'date', time: 'time', length: 'textLength', formula: 'custom', list: 'list', checkbox: 'list' };
function writeRules(job, s) {
  const list = s.rules.map(({ boxes, rule }) => {
    const type = RULE_TYPES[rule.type], f = (name, text) => (text === null || text === undefined ? '' : tag(name, {}, escapeXml(text)));
    if (!type) return '';
    let body = '';
    if (rule.type === 'list') body = f('formula1', rule.source ? excelText(job, rule.source) : inlineList(job, rule.values));
    else if (rule.type === 'checkbox') body = f('formula1', `"${formatText(rule.on ?? true)},${formatText(rule.off ?? false)}"`);
    else if (rule.type === 'formula') body = f('formula1', excelText(job, rule.formula));
    else if (rule.op) body = f('formula1', operand(job, rule.value)) + f('formula2', rule.value2 === undefined ? null : operand(job, rule.value2));
    else body = rule.type === 'length' ? '' : '<formula1>-1E+300</formula1>'; // 只檢查種類：任何數字都可以
    if (!body) return '';
    return tag('dataValidation', { type, errorStyle: rule.soft ? 'warning' : undefined, operator: rule.op && OPS[rule.op] !== 'between' ? OPS[rule.op] : rule.op || type === 'list' || type === 'custom' ? undefined : 'greaterThan', allowBlank: rule.blank !== false, showDropDown: rule.arrow === false, showInputMessage: 1, showErrorMessage: 1, error: rule.message?.slice(0, 225), sqref: area(boxes) }, body);
  }).filter(Boolean);
  return list.length ? tag('dataValidations', { count: list.length }, list.join('')) : '';
}
/** 清單直接寫在規則裡最多 255 個字，也不能有逗號；放不下的另外寫到一張隱藏的工作表。 */
function inlineList(job, values) {
  const texts = values.map((v) => formatText(conditionValue(v))), text = texts.join(',');
  if (text.length <= 250 && !texts.some((t) => t.includes(','))) return `"${text.replace(/"/g, '""')}"`;
  const col = colName(job.options.push(texts) - 1);
  return `${quoteSheet(job.optionsName)}!$${col}$1:$${col}$${texts.length}`;
}
function writeOptions(job) {
  const rows = Math.max(...job.options.map((l) => l.length)), body = Array.from({ length: rows }, (_, r) => tag('row', { r: r + 1 }, job.options.map((l, c) => (l[r] === undefined ? '' : tag('c', { r: cellName(r, c), t: 'inlineStr' }, `<is>${textXml(l[r])}</is>`))).join(''))).join('');
  return { name: job.optionsName, hidden: true, xml: HEAD + tag('worksheet', { xmlns: MAIN }, tag('sheetData', {}, body)) };
}

const PERIODS = { today: 'FLOOR(#,1)=TODAY()', yesterday: 'FLOOR(#,1)=TODAY()-1', tomorrow: 'FLOOR(#,1)=TODAY()+1', last7: 'AND(TODAY()-FLOOR(#,1)<=6,FLOOR(#,1)<=TODAY())', next7: 'AND(FLOOR(#,1)>=TODAY(),FLOOR(#,1)<=TODAY()+6)', lastWeek: 'AND(#>=TODAY()-WEEKDAY(TODAY(),2)-6,#<TODAY()-WEEKDAY(TODAY(),2)+1)', thisWeek: 'AND(#>=TODAY()-WEEKDAY(TODAY(),2)+1,#<TODAY()-WEEKDAY(TODAY(),2)+8)', nextWeek: 'AND(#>=TODAY()-WEEKDAY(TODAY(),2)+8,#<TODAY()-WEEKDAY(TODAY(),2)+15)', lastMonth: 'AND(MONTH(#)=MONTH(EDATE(TODAY(),-1)),YEAR(#)=YEAR(EDATE(TODAY(),-1)))', thisMonth: 'AND(MONTH(#)=MONTH(TODAY()),YEAR(#)=YEAR(TODAY()))', nextMonth: 'AND(MONTH(#)=MONTH(EDATE(TODAY(),1)),YEAR(#)=YEAR(EDATE(TODAY(),1)))', lastYear: 'YEAR(#)=YEAR(TODAY())-1', thisYear: 'YEAR(#)=YEAR(TODAY())', nextYear: 'YEAR(#)=YEAR(TODAY())+1', past: 'AND(#<>"",#<TODAY())', future: 'FLOOR(#,1)>TODAY()' };
/** Excel 也有的期間；一週從哪天開始和 Excel 不同（它從週日），所以「這週」這幾個用算式寫。 */
const SAME_PERIODS = { today: 'today', yesterday: 'yesterday', tomorrow: 'tomorrow', last7: 'last7Days', lastMonth: 'lastMonth', thisMonth: 'thisMonth', nextMonth: 'nextMonth' };
const wildSafe = (t) => (t[0] === '"' ? literal(t) : t); // SEARCH 會把 * 和 ? 當萬用字元
const TEXT_RULES = { contains: ['containsText', (t, c) => `NOT(ISERROR(SEARCH(${wildSafe(t)},${c})))`], notContains: ['notContainsText', (t, c) => `ISERROR(SEARCH(${wildSafe(t)},${c}))`, 'notContains'], starts: ['beginsWith', (t, c) => `LEFT(${c},LEN(${t}))=${t}`, 'beginsWith'], ends: ['endsWith', (t, c) => `RIGHT(${c},LEN(${t}))=${t}`, 'endsWith'] };
const FLAT_RULES = { blank: ['containsBlanks', 'LEN(TRIM(#))=0'], notBlank: ['notContainsBlanks', 'LEN(TRIM(#))>0'], error: ['containsErrors', 'ISERROR(#)'], notError: ['notContainsErrors', 'NOT(ISERROR(#))'], duplicate: ['duplicateValues'], unique: ['uniqueValues'] };
const point = (at) => { const m = /^(p)?(-?[\d.]+)(%)?$/.exec(String(at)); return tag('cfvo', at === 'min' || at === undefined ? { type: 'min' } : at === 'max' ? { type: 'max' } : { type: m[1] ? 'percentile' : m[3] ? 'percent' : 'num', val: m[2] }); };
const color = (c) => tag('color', { rgb: `FF${hex(c).slice(1)}` });

function writeConditions(job, s) {
  let priority = 0;
  return s.cond.map(({ boxes, rule }) => {
    const { op } = rule, here = cellName(boxes[0].r1, boxes[0].c1), base = { priority: ++priority, stopIfTrue: !!rule.stop }, styled = { ...base, dxfId: job.styles.dxfId(rule.style || {}) }, f = (text) => tag('formula', {}, escapeXml(text.replace(/#/g, here)));
    let body = '';
    if (op === 'formula') { const t = excelText(job, rule.formula); body = t && tag('cfRule', { type: 'expression', ...styled }, tag('formula', {}, escapeXml(t))); } else if (op === 'date') body = SAME_PERIODS[rule.value] ? tag('cfRule', { type: 'timePeriod', ...styled, timePeriod: SAME_PERIODS[rule.value] }, f(PERIODS[rule.value])) : tag('cfRule', { type: 'expression', ...styled }, f(`AND(ISNUMBER(#),${PERIODS[rule.value]})`));
    else if (TEXT_RULES[op]) { const [type, make, operator = 'containsText'] = TEXT_RULES[op], t = operand(job, rule.value) || '""'; body = tag('cfRule', { type, ...styled, operator, text: typeof rule.value === 'string' && rule.value[0] !== '=' ? rule.value : undefined }, tag('formula', {}, escapeXml(make(t, here)))); } else if (FLAT_RULES[op]) { const [type, t] = FLAT_RULES[op]; body = tag('cfRule', { type, ...styled }, t ? f(t) : ''); } else if (op === 'top' || op === 'bottom') body = tag('cfRule', { type: 'top10', ...styled, bottom: op === 'bottom', percent: !!rule.percent, rank: rule.value ?? 10 });
    else if (op === 'above' || op === 'below') body = tag('cfRule', { type: 'aboveAverage', ...styled, aboveAverage: op === 'below' ? 0 : undefined });
    else if (op === 'scale') body = tag('cfRule', { type: 'colorScale', ...base }, tag('colorScale', {}, rule.points.map((p, i) => point(p.at ?? (i === 0 ? 'min' : i === rule.points.length - 1 ? 'max' : 'p50'))).join('') + rule.points.map((p) => color(p.color)).join('')));
    else if (op === 'bar') body = tag('cfRule', { type: 'dataBar', ...base }, tag('dataBar', { showValue: rule.only ? 0 : undefined }, point(rule.min ?? 'min') + point(rule.max ?? 'max') + color(rule.color || '#7AA7F0')));
    else if (op === 'icons') { const set = Object.keys(ICONS).find((k) => ICONS[k] === rule.set) || '3Arrows', count = +set[0], at = rule.at || Array.from({ length: count - 1 }, (_, i) => `${Math.round((i + 1) * 100 / count)}%`); body = tag('cfRule', { type: 'iconSet', ...base }, tag('iconSet', { iconSet: set, showValue: rule.only ? 0 : undefined, reverse: !!rule.reverse }, tag('cfvo', { type: 'percent', val: 0 }) + at.map(point).join(''))); } else if (OPS[op]) { const a = operand(job, rule.value), b = rule.value2 === undefined ? null : operand(job, rule.value2); body = a && tag('cfRule', { type: 'cellIs', ...styled, operator: OPS[op] }, tag('formula', {}, escapeXml(a)) + (b ? tag('formula', {}, escapeXml(b)) : '')); }
    return body ? tag('conditionalFormatting', { sqref: area(boxes) }, body) : '';
  }).join('');
}
