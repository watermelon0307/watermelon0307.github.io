// 匯出好友資料：只有自己本來就看得到的欄位（伺服器 warmth_link__export_friend 決定），存成檔案，不上傳到任何地方。
//   exportFriends(stage, id)      id＝只匯出這一位；不給就是全部
import { h, btn, time, segmented } from './kit.mjs';
import { rpc } from './net.mjs';
import { save } from './media.mjs';
import { sourceText } from './person.mjs';

const day = (t) => time.dayKey(t);
// 試算表會把 = + - @ 開頭的格子當成公式跑，前面加一個 ' 就只是字
const cell = (x) => { const s = String(x ?? ''), t = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const vc = (x) => String(x ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** vCard 一行最多 75 個位元組，長的要折行 */
const fold = (line) => { const out = []; let cur = '', n = 0; for (const c of line) { const w = new TextEncoder().encode(c).length; if (n + w > 74) { out.push(cur); cur = ' '; n = 1; } cur += c; n += w; } out.push(cur); return out.join('\r\n'); };
export const FORMATS = {
  csv: ['CSV', 'text/csv;charset=utf-8', (d) => '\ufeff' + [['名字', '虹信號', '備註', '描述', '共同暱稱', '標籤', '分組', '星標', '成為好友', '來源', '紀念日'], ...d.friends.map((f) => [f.nickname, f.handle, f.remark, f.memo, f.nick, f.tags.join('、'), f.folder, f.starred ? '是' : '', day(f.since), sourceText(f.source), f.days.map((x) => x.day + ' ' + x.title).join('；')])].map((r) => r.map(cell).join(',')).join('\r\n')],
  vcf: ['vCard', 'text/vcard;charset=utf-8', (d) => d.friends.map((f) => ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + vc(f.remark || f.nickname), 'N:' + vc(f.remark || f.nickname) + ';;;;', 'NICKNAME:' + vc(f.nickname), f.handle && 'X-WARMTH-HANDLE:' + vc(f.handle),
    f.tags.length && 'CATEGORIES:' + f.tags.map(vc).join(','), 'NOTE:' + vc([f.memo, '成為好友：' + day(f.since), sourceText(f.source), ...f.days.map((x) => x.day + ' ' + x.title)].filter(Boolean).join('\n')), 'UID:warmth-' + f.id, 'END:VCARD'].filter(Boolean).map(fold).join('\r\n')).join('\r\n') + '\r\n'],
  json: ['JSON', 'application/json', (d) => JSON.stringify({ app: 'WARMTH', type: 'friends', at: new Date().toISOString(), ...d }, null, 2)]
};
export function exportFriends(stage, id) {
  let kind = 'csv';
  const s = stage.sheet({ title: id ? '匯出這位好友' : '匯出好友資料', body: () => [
    segmented(Object.entries(FORMATS).map(([k, [t]]) => [k, t]), kind, (k) => { kind = k; s.redraw(); }, { key: 'f', label: '格式' }),
    h('p.so-note', { key: 'n', style: { marginTop: '14px' } }, { csv: '用試算表打開', vcf: '可匯入通訊錄，不含電話', json: '完整欄位' }[kind]),
    h('div.so-chips.fx-has', { key: 'h' }, ['名字', '虹信號', '備註', '標籤', '分組', '認識日期', '來源', '紀念日'].map((t) => h('span.so-tag.quiet', t))),
    h('p.so-note', { key: 'no' }, '不含手機號碼與 Email。檔案含有你的私人備註，請妥善保管。')
  ], foot: btn('匯出', stage.run(async () => {
    const d = await rpc('friend_export'), [, type, make] = FORMATS[kind], one = id && d.friends.find((x) => x.id === id);
    if (id && !one) throw Object.assign(new Error('目前不是好友'), { code: 'LINK_NOT_FRIEND' });
    const ok = await save(new Blob([make(one ? { friends: [one] } : d)], { type }), 'WARMTH-好友-' + day(Date.now()) + '.' + kind); if (ok) { s.close(); stage.toast('已匯出 ' + (one ? 1 : d.friends.length) + ' 位好友'); }
  }), { kind: 'main', icon: 'download' }) });
  return s;
}
