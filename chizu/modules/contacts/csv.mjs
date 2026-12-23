// 聯絡人的 CSV：Google（新舊兩種）、Outlook、自己整理的中文表格都讀；寫出 Google 能直接匯入的格式。純計算。
import { csvToJson } from '../../calc/data.mjs';
import { joinName, splitName, birthdayFrom, socialName } from './vcard.mjs';

const norm = (s) => String(s || '').toLowerCase().replace(/[\s_()（）:：]+/g, '');
const ONE = { title: ['name', '姓名', '名字', '全名', '聯絡人', '联系人', 'fullname', 'displayname', '顯示名稱', '稱呼'], family: ['lastname', 'familyname', '姓', '姓氏'], given: ['firstname', 'givenname', '名'], middle: ['middlename', 'additionalname'], nick: ['nickname', '暱稱', '綽號', '昵称'], company: ['organizationname', 'organization1-name', 'company', '公司', '公司名稱', '單位', '學校', '公司或團體', 'organization'], role: ['organizationtitle', 'organization1-title', 'jobtitle', 'title', '職稱', '職位', '职位', '身分'], note: ['notes', 'note', '備註', '备注', '附註'], birthday: ['birthday', '生日', '出生日期'], met: ['怎麼認識的', '認識方式', 'met'] };
const MANY = [['phones', /^(?:phone\d*-value|.*(?:phone|mobile|tel).*|.*(?:電話|手機|电话|手机).*)$/, /label|type|fax|傳真/], ['emails', /^(?:e-?mail\d*-value|e-?mail(?:\d*address)?\d*|.*(?:email|信箱|電子郵件|邮箱).*)$/, /label|type|display/], ['addresses', /^(?:address\d*-formatted|.*(?:地址|住址).*|address)$/, /label|type/]];
const WHO = [[/mobile|cell|手機|手机/, '手機'], [/home|住家|家用|家裡/, '住家'], [/business|work|公司|辦公/, '公司'], [/main|主要/, '主要']], labelFrom = (s) => WHO.find(([re]) => re.test(norm(s)))?.[1] || '';
const cellsOf = (v) => String(v ?? '').split(/\s*:::\s*|\s*[;；\n]\s*/).map((s) => s.trim()).filter(Boolean);
// 地區常把 0 開頭的手機存成數字，開頭的 0 會不見
const phoneFix = (v) => (/^9\d{8}$/.test(v) ? '0' + v : v);

/** 一整份表 → { people, skipped, columns } */
export function peopleFromRows(rows) {
  const cols = Object.keys(rows[0] || {}), at = (k) => cols.find((c) => ONE[k].includes(norm(c))), map = Object.fromEntries(Object.keys(ONE).map((k) => [k, at(k)])), people = []; let skipped = 0;
  const lists = MANY.map(([key, re, not]) => [key, cols.filter((c) => re.test(norm(c)) && !not.test(norm(c)) && !Object.values(map).includes(c))]), labels = (c) => { const base = c.replace(/value|formatted/i, '').trim(), l = cols.find((x) => x !== c && x.startsWith(base) && /label|type/i.test(x)); return l; };
  const groups = cols.find((c) => /^(labels|groupmembership|categories|群組|標籤|分類|组)$/.test(norm(c))), social = cols.filter((c) => /line|facebook|instagram|website\d*-value|網站|網址|github|telegram|twitter/i.test(norm(c)) && !/label|type/i.test(norm(c)));
  for (const r of rows) {
    const get = (k) => (map[k] ? String(r[map[k]] ?? '').trim() : ''), p = { title: get('title') || joinName(get('family'), get('given'), get('middle')), phones: [], emails: [], addresses: [], socials: [], tags: [] };
    for (const [key, list] of lists) for (const c of list) { const l = labels(c), tag = labelFrom(l ? r[l] : c); for (const v of cellsOf(r[c])) p[key].push({ label: tag, value: key === 'phones' ? phoneFix(v) : v }); }
    for (const c of social) for (const v of cellsOf(r[c])) { const kind = socialName(norm(c) + ' ' + v); p.socials.push({ label: kind, value: v }); }
    for (const k of ['nick', 'company', 'role', 'note', 'met']) if (get(k)) p[k] = get(k);
    const born = get('birthday'), day = birthdayFrom(born.replace(/^\s*(\d{4})[/.](\d{1,2})[/.](\d{1,2})/, (_, y, m, d) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).replace(/^(\d{1,2})[/.](\d{1,2})$/, (_, m, d) => `--${m.padStart(2, '0')}-${d.padStart(2, '0')}`)); if (day) p.birthday = day;
    if (groups) p.tags = cellsOf(String(r[groups] || '').replace(/[,，、]/g, ';')).filter((t) => !/^\*|mycontacts|starred/i.test(t)).map((t) => t.replace(/^\*\s*/, ''));
    p.title ||= p.nick || p.company || p.emails[0]?.value || ''; if (p.title) people.push(p); else skipped++;
  }
  return { people, skipped, columns: cols.length, known: !!(map.title || map.given || map.family || map.company) };
}
export function peopleFromCSV(text) { const rows = csvToJson(String(text).replace(/^\ufeff/, ''), { typed: false }); return peopleFromRows(Array.isArray(rows) ? rows : rows?.data || []); }

const val = (x) => (typeof x === 'string' ? x : x?.value || ''), LABEL_OUT = { 手機: 'Mobile', 住家: 'Home', 公司: 'Work', 主要: 'Main', 其他: 'Other' };
/** Google 聯絡人的匯入格式。前面加 BOM，用 Excel 打開中文才不會亂掉 */
export function toCSV(people) {
  const most = (k) => Math.max(1, ...people.map((p) => p[k]?.length || 0)), n = { phones: most('phones'), emails: most('emails'), addresses: most('addresses') }, num = (c, k) => Array.from({ length: c }, (_, i) => k(i + 1)).flat(), q = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+@-]/.test(s) && !/^\+?[\d\s()-]+$/.test(s) ? `'${s}` : s);
  const head = ['First Name', 'Last Name', 'Nickname', 'Organization Name', 'Organization Title', 'Birthday', 'Notes', 'Labels', ...num(n.emails, (i) => [`E-mail ${i} - Label`, `E-mail ${i} - Value`]), ...num(n.phones, (i) => [`Phone ${i} - Label`, `Phone ${i} - Value`]), ...num(n.addresses, (i) => [`Address ${i} - Label`, `Address ${i} - Formatted`]), 'Website 1 - Label', 'Website 1 - Value'];
  const row = (p) => { const { family, given } = splitName(p.title), list = (k) => Array.from({ length: n[k] }, (_, i) => [LABEL_OUT[p[k]?.[i]?.label] || p[k]?.[i]?.label || '', val(p[k]?.[i])]).flat(), s = p.socials?.[0]; return [given, family, p.nick || '', p.company || '', p.role || '', p.birthday?.startsWith('--') ? ` ${p.birthday}` : p.birthday || '', p.note || '', [...(p.tags || []), '* myContacts'].join(' ::: '), ...list('emails'), ...list('phones'), ...list('addresses'), s?.label || '', val(s)].map((x) => q(String(x))).join(','); };
  return '\ufeff' + [head.join(','), ...people.map(row)].join('\r\n') + '\r\n';
}
