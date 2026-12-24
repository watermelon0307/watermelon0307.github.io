// 翻譯：譯文放在原文下面，留在這台裝置上，下次打開還在。讀聊天要先同意，價錢和扣款都由 os/social/actions.mjs 說。
// 這裡只送出訊息的編號和要翻成哪一種語言；原文由伺服器照每個人的同意自己去拿。
import { askConsent, price, runAction } from '../../social/actions.mjs';
import { prefs } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';

export const TONGUES = { 'zh-Hant': '繁體中文', 'zh-Hans': '簡體中文', en: '英文', ja: '日文', ko: '韓文' };
const KEEP = 200;   // 一個聊天室留最近翻的幾則
/** 這段話看起來不是這種語言？只看字母，寧可少翻：同一種語言再翻一次是浪費錢 */
export function foreign(text, to) {
  const t = String(text || '').replace(/https?:\/\/\S+|@\S+/g, ''), kana = /[\u3040-\u30ff]/.test(t), hangul = /[\uac00-\ud7af]/.test(t), han = (t.match(/[\u4e00-\u9fff]/g) || []).length, latin = (t.match(/[A-Za-z\u00c0-\u024f\u0400-\u04ff]/g) || []).length;
  if (to === 'ja') return !kana && (hangul || han > 1 || latin > 3); if (to === 'ko') return !hangul && (kana || han > 1 || latin > 3); if (to === 'en') return kana || hangul || han > 0;
  return kana || hangul || (latin > 3 && !han);
}

export default function (X, K) {
  const { S } = X, here = (C) => S.chat === C, stamp = (m) => m.edited || m.at; let spent = false, busy = false; const line = [];
  const mine = () => { const l = window.WarmthI18n?.lang?.(); return TONGUES[l] ? l : 'zh-Hant'; }, to = () => prefs.peek('translate')?.to || mine(), autos = () => prefs.peek('translate')?.rooms || [];
  const box = (C) => 'tr:' + C.id, save = (C) => vault.set('kv', box(C), Object.fromEntries(Object.entries(C.ch.tr).filter(([, x]) => x.text).slice(-KEEP).map(([id, x]) => [id, { text: x.text, to: x.to, of: x.of, on: x.on }])));
  /** v 變了，那一則才會重畫 */
  function put(C, id, x) { const v = (C.ch.tr[id]?.v || 0) + 1; if (x) C.ch.tr[id] = { ...x, v }; else delete C.ch.tr[id]; delete C.nodes['m' + id]; if (here(C)) X.paintList(); }
  async function make(C, m, quiet) {
    const old = C.ch.tr[m.id], lang = to(); put(C, m.id, { ...old, busy: true, on: true });
    let r = null; try { r = await runAction(K.float, 'translate', { scope: C.id, title: '翻譯這則訊息', about: '翻成' + TONGUES[lang], payload: { room: C.id, id: m.id, to: lang }, quiet }); } catch (e) { X.fail(e); }
    if (!here(C)) return !!r; put(C, m.id, r?.text ? { text: r.text, to: lang, of: stamp(m), on: true } : old && { ...old, on: false }); if (r?.text) save(C); return !!r?.text;
  }
  async function flip(C, m) {
    const t = C.ch.tr[m.id]; if (t?.busy) return; if (t?.on) { put(C, m.id, { ...t, on: false }); save(C); return; } if (t?.text && t.of === stamp(m) && t.to === to()) { put(C, m.id, { ...t, on: true }); save(C); return; }
    if (await askConsent(K.float, { room: C.id, feature: 'translate' }) && here(C)) await make(C, m);
  }
  /** 選要翻成哪一種語言。整個帳號一種 */
  async function tongue() {
    const l = await K.float.choose({ title: '翻成哪一種語言', value: to(), items: Object.entries(TONGUES).map(([id, title]) => ({ id, title })) }); if (l) { prefs.set('translate', { ...prefs.peek('translate'), to: l }); K.rows(); } return l;
  }

  X.act('ch-tongue', (b) => { const C = S.chat, m = C?.msgs.find((x) => x.id === +b.dataset.id); if (!m) return; K.float.menu(b, [{ icon: 'languages', label: '翻成別的語言', run: () => tongue().then((l) => { if (l && here(C) && C.ch.tr[m.id]?.to !== l) return make(C, m); }).catch(X.fail) }, { icon: 'chevron-up', label: '收起翻譯', run: () => flip(C, m).catch(X.fail) }]); });

  // ---------- 自動翻譯：一個聊天室一個聊天室自己打開。只翻看著的時候新來的外語，一次一則 ----------
  async function auto(C, yes) {
    if (yes && !(await askConsent(K.float, { room: C.id, feature: 'translate' }))) { K.rows(); return; }
    spent = false; prefs.set('translate', { ...prefs.peek('translate'), rooms: yes ? [...new Set([...autos(), C.id])].slice(-300) : autos().filter((x) => x !== C.id) }); K.rows();
  }
  X.on('added', (added, polled) => {
    const C = S.chat; if (!polled || !C?.ch?.on || spent || !runAction.quiet || !autos().includes(C.id)) return;
    for (const m of added) if (m.kind === 'text' && !X.isMine(m) && !C.ch.tr[m.id] && foreign(m.body, to())) line.push([C, m]); go();
  });
  async function go() {
    if (busy) return; busy = true;
    while (line.length) { const [C, m] = line.shift(); if (!here(C) || X.L.hidden() || spent || m.recalled) continue; if (!(await make(C, m, true))) spent = true; }   // 失敗一次（多半是虹幣不夠）就停，不要一則一則跳出來煩
    busy = false;
  }
  let cost = null; price('translate').then((n) => { cost = n; if (n != null) K.rows(); }, () => {});
  K.ready.push(async (C) => { const all = await vault.get('kv', box(C)); if (!here(C) || !all) return; let n = 0; for (const [id, x] of Object.entries(all)) { const m = C.msgs.find((y) => y.id === +id); if (C.ch.tr[id] || (m && x.of !== stamp(m))) continue; C.ch.tr[id] = { ...x, v: 1 }; n++; } if (n) X.paintList(); });
  return { flip, tongue, auto, name: () => TONGUES[to()], get cost() { return runAction.quiet ? cost : null; }, isAuto: (C) => autos().includes(C.id) };
}
