// iCalendar（RFC 5545）的文字層：折行、跳脫、參數、BEGIN／END 的巢狀。只管格式，內容代表什麼在 ics-read.mjs。

// ── 讀 ─────────────────────────────────────────────────

const LF = 10, CR = 13, SPACE = 32, TAB = 9;

// 有些程式不管字的邊界，數到第 75 個位元組就折行，一個中文字會被切成兩半；所以要先接回去，再解成文字
function unfoldBytes(bytes) {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    const cr = bytes[i] === CR ? 1 : 0, next = bytes[i + cr + 1];
    if (bytes[i + cr] === LF && (next === SPACE || next === TAB)) i += cr + 1; else out[n++] = bytes[i];
  }
  return out.subarray(0, n);
}

function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const raw = unfoldBytes(bytes);
  // 早期台灣網站給的檔案常是 Big5
  for (const name of ['utf-8', 'big5']) try { return new TextDecoder(name, { fatal: true }).decode(raw); } catch { /* 不是這種編碼，換下一種 */ }
  return new TextDecoder().decode(raw);
}

function toLines(input) {
  const text = typeof input === 'string' ? input : input instanceof ArrayBuffer ? decode(new Uint8Array(input)) : ArrayBuffer.isView(input) ? decode(new Uint8Array(input.buffer, input.byteOffset, input.byteLength)) : '';
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

// RFC 6868：參數裡的引號與換行
const paramText = (s) => s.replace(/"/g, '').replace(/\^([n^'])/g, (_, c) => ({ n: '\n', '^': '^', "'": '"' })[c]);

/** 一行 → { name, params, value }；不是「名稱;參數:內容」的回 null。引號裡的冒號、分號不算分隔。 */
export function parseLine(line) {
  const cuts = [];
  let quoted = false, colon = -1;
  for (let i = 0; i < line.length && colon < 0; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted; else if (!quoted && c === ';') cuts.push(i); else if (!quoted && c === ':') colon = i;
  }
  if (colon < 0) colon = line.indexOf(':'); // 引號忘了關
  if (colon < 0) return null;
  const marks = [...cuts.filter((i) => i < colon), colon], name = line.slice(0, marks[0]).trim();
  if (!/^[A-Za-z0-9-]+$/.test(name)) return null;
  const params = {};
  for (let i = 0; i + 1 < marks.length; i++) {
    const text = line.slice(marks[i] + 1, marks[i + 1]), at = text.indexOf('=');
    // 舊格式（vCalendar 1.0）會只寫 ;QUOTED-PRINTABLE
    if (at < 0) params.ENCODING ??= text.trim().toUpperCase(); else params[text.slice(0, at).trim().toUpperCase()] ??= paramText(text.slice(at + 1).trim());
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

const isQuotedPrintable = (p) => /^quoted-printable$/i.test(p?.params.ENCODING ?? '');

function decodeQuotedPrintable({ params, value }) {
  const bytes = [];
  for (let i = 0; i < value.length; i++) {
    const hex = value[i] === '=' ? value.slice(i + 1, i + 3) : '';
    if (/^[0-9a-f]{2}$/i.test(hex)) { bytes.push(parseInt(hex, 16)); i += 2; } else bytes.push(...new TextEncoder().encode(value[i]));
  }
  let decoder;
  try { decoder = new TextDecoder(params.CHARSET || 'utf-8'); } catch { decoder = new TextDecoder(); }
  // 換回 iCalendar 的跳脫寫法，後面就不必分兩種讀
  return decoder.decode(new Uint8Array(bytes)).replace(/\r\n?|\n/g, '\\n');
}

const TOP = new Set(['VEVENT', 'VTODO', 'VJOURNAL', 'VFREEBUSY', 'VTIMEZONE', 'VAVAILABILITY']);
const LONG_TEXT = new Set(['DESCRIPTION', 'SUMMARY', 'COMMENT', 'LOCATION', 'X-ALT-DESC', 'X-WR-CALDESC']);

/**
 * 整個檔案 → 元件樹 { name, props:[{ name, params, value }], children:[] }，最外層 name 是空字串。input 可以是文字、位元組，或已經接好的行。
 * 壞掉的檔案盡量救：少了 END 就自己補、內容裡多出來的換行接回上一行、看不懂的行跳過並算進 broken。
 */
export function parseComponents(input) {
  const root = { name: '', props: [], children: [] }, stack = [root], lines = Array.isArray(input) ? input : toLines(input);
  let last = null, broken = 0;
  const open = (name) => {
    // 日程裡面不會再有日程：看到新的開頭，代表前一個忘了收
    const outer = stack.findIndex((c) => c.name === name || (TOP.has(name) && TOP.has(c.name)));
    if (outer > 0) stack.length = outer;
    const c = { name, props: [], children: [] };
    stack[stack.length - 1].children.push(c);
    stack.push(c);
  };
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (!line.trim()) continue;
    let prop = parseLine(line);
    if (isQuotedPrintable(prop)) {
      while (line.endsWith('=') && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i];
      prop = parseLine(line);
      prop.value = decodeQuotedPrintable(prop);
    }
    // 屬性名稱實際上都是大寫；小寫開頭的多半是備註裡沒跳脫的換行（「Note: 記得帶…」）
    const stray = !prop || (/^[A-Za-z0-9-]*[a-z]/.test(line) && !/^(?:begin|end|dt|uid|summary|desc|loc|rrule|version|prodid)/i.test(prop.name));
    if (stray) { if (last && LONG_TEXT.has(last.name)) last.value += '\\n' + line; else broken++; continue; }
    if (prop.name === 'BEGIN') { open(prop.value.trim().toUpperCase()); last = null; continue; }
    if (prop.name === 'END') {
      const at = stack.map((c) => c.name).lastIndexOf(prop.value.trim().toUpperCase());
      if (at > 0) stack.length = at;
      last = null;
      continue;
    }
    stack[stack.length - 1].props.push((last = prop));
  }
  return { root, broken };
}

export const propOf = (c, name) => c.props.find((p) => p.name === name);
export const propsOf = (c, name) => c.props.filter((p) => p.name === name);
export const unescapeText = (s) => String(s ?? '').replace(/\\([\s\S])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
/** 屬性的文字內容（已還原跳脫），沒有這個屬性回空字串。 */
export const textOf = (c, name) => unescapeText(propOf(c, name)?.value).trim();
/** 逗號分隔的清單；跳脫過的逗號不算分隔。 */
export const listOf = (value) => (String(value ?? '').match(/(?:\\[\s\S]|[^,\\])+/g) ?? []).map((s) => unescapeText(s).trim()).filter(Boolean);

// ── 寫 ─────────────────────────────────────────────────

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
export const escapeText = (s) => String(s ?? '').replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n').replace(CONTROL, '');

/** 參數值：有冒號、分號、逗號就要加引號，引號本身照 RFC 6868 換掉。 */
export function paramValue(v) {
  const s = String(v ?? '').replace(/\^/g, '^^').replace(/\r\n?|\n/g, '^n').replace(/"/g, "^'").replace(CONTROL, '');
  return /[:;,]/.test(s) ? `"${s}"` : s;
}

/** 一行最多 75 個位元組（不含換行），超過就折；折的地方不切開一個字。 */
export function fold(line) {
  if (line.length <= 25) return line; // 最長的字四個位元組，這麼短不可能超過
  let out = '', size = 0;
  for (const ch of line) {
    const code = ch.codePointAt(0), n = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (size + n > 75) { out += '\r\n '; size = 1; }
    out += ch;
    size += n;
  }
  return out;
}
