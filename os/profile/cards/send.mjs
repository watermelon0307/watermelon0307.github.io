// 把一張名片分享出去：傳給好友、發動態、存成圖片、連結與代碼。自己的可以在這裡開代碼、換一組、關掉。
import { h, icon, btn, switchRow, copy } from '../../social/kit.mjs';
import { minor } from '../../social/net.mjs';
import { save } from '../../social/media.mjs';
import { shareCard } from '../../social/share.mjs';
import { audienceText } from '../../social/audience.mjs';
import { snap } from '../../social/snap.mjs';
import { go } from '../../social/go.mjs';
import { cardBox, draw, template, inkOf, W } from './art.mjs';
import { qrReady, cardLink, square, scanInk, mix, ratio } from './back.mjs';
import { purposeOf, spaced } from './words.mjs';
import { code as setCode } from './store.mjs';

const PAD = 26;
/** 存成圖片：名片放在襯底上，底下一條寫名字、代碼和二維碼（沒有代碼就只有襯底）。回傳 PNG */
export async function picture(card, { code = !!card.code, scale = 3 } = {}) {
  const T = await template(card.template), v = inkOf(T, card.ink)[1], qrOn = code && card.code; if (qrOn) await qrReady();
  const { art, H, photo } = draw({ ...card, code: qrOn ? card.code : '' });
  if (photo && !(await photo)) return picture({ ...card, photo: null, src: null }, { code, scale });   // 照片拿不到：照沒有照片的樣子存
  const mat = v.mat || mix(v.p, v.i, .2), ink = ratio(mat, v.i) > ratio(mat, v.p) ? v.i : v.p;
  const sheet = h('div.pc-print', { style: { width: W + PAD * 2 + 'px', padding: PAD + 'px', background: mat, color: ink } }, h('div.pc-box', { style: { width: W + 'px', height: H + 'px' } }, art),
    qrOn && h('div.pc-print-f', h('div', h('b', { 'data-no-hans': '' }, card.title), h('span', { 'data-no-hans': '' }, spaced(card.code)), h('small', 'WARMTH 名片，掃碼打開')), square(card.code, scanInk(v.p, v.i))));
  const out = h('div.pc-out', { 'aria-hidden': 'true' }, sheet); out.inert = true; document.body.append(out);
  try { return await snap(sheet, { scale }); } finally { out.remove(); }
}

/** 先看圖再存：可以選要不要附二維碼 */
async function asPicture(stage, card) {
  let on = !!card.code, blob = null, url = '', turn = 0, bad = '';
  const make = async () => { const t = ++turn; bad = ''; try { const b = await picture(card, { code: on }); if (t !== turn || !s.open) return; URL.revokeObjectURL(url); blob = b; url = URL.createObjectURL(b); } catch (e) { if (t === turn) bad = e.message || '這張圖做不出來'; } s.redraw(); foot(); };
  const s = stage.sheet({ title: '存成圖片', onClose: () => { turn++; setTimeout(() => URL.revokeObjectURL(url), 60000); }, body: () => [
    h('div.pc-shot', bad ? h('p.so-note', bad) : url ? h('img', { src: url, alt: '名片的圖片，長按也可以存' }) : h('p.so-wait', { role: 'status' }, '製作中…')),
    card.code && h('div.so-list.flat', switchRow({ title: '附上二維碼', on, onchange: (v) => { on = v; make(); } }))
  ] });
  const foot = () => s.foot(btn('存圖片', stage.run(() => save(blob, (card.title || '名片').replace(/[\\/:*?"<>|]/g, '') + '.png', 'image/png')), { kind: 'main', block: true, icon: 'download', disabled: !blob }));
  foot(); make(); await s.done;
}

/** 系統的分享面板；沒有就複製 */
async function toSystem(stage, card) {
  const url = cardLink(card.code), text = card.title + '的' + purposeOf(card.purpose).name + '名片';
  try { await navigator.share({ title: text, url }); } catch (e) { if (e?.name !== 'AbortError') stage.toast((await copy(url)) ? '連結複製好了' : '複製不了，請長按選取'); }
}

const act = (glyph, label, run, o = {}) => h('button.pc-act', { key: label, onclick: run, disabled: !!o.off }, h('span', icon(glyph)), h('b', label));
/** 分享面板。mine＝自己的；onchange(card) 代碼或可見範圍變了 */
export async function openShare(stage, card, { mine = false, onchange = () => {} } = {}) {
  await qrReady().catch(() => {}); await template(card.template);
  let c = card; const put = (x) => { c = { ...c, ...x }; onchange(c); s.redraw(); };
  const turn = (action, done) => stage.run(async () => { put(await setCode(c.id, action)); stage.toast(done); });
  const link = async () => stage.toast((await copy(cardLink(c.code))) ? '連結複製好了' : '複製不了，請長按代碼選取');
  /** 連結要有代碼才打得開：先講清楚誰會看到 */
  const opened = async () => { if (c.code) return true; if (!(await stage.confirm({ title: '用連結分享', text: '拿到連結或代碼的人都看得到這張名片，不用是好友。', ok: '產生連結' }))) return false; put(await setCode(c.id, 'on')); return true; };
  const s = stage.sheet({ title: '分享名片', body: () => [
    h('div.pc-send', h('div.pc-send-c', cardBox(c, { w: 132, h: 184, mini: true, key: 'mini', class: 'pc-lift' })),
      c.code && window.qrcode ? h('div.pc-send-q', square(c.code, { dark: '#1F2A38', light: '#FFFFFF' }), h('button.pc-code', { onclick: stage.run(async () => stage.toast((await copy(c.code)) ? '代碼複製好了' : '複製不了，請長按選取')), 'aria-label': '複製分享代碼 ' + spaced(c.code) }, spaced(c.code)))   // lint-ok 二維碼本身的黑白
        : h('div.pc-send-q.none', icon(mine && !minor() ? 'qr' : 'lock'), h('p', mine ? (minor() ? '保護中的帳號只能傳給好友' : audienceText(c) + '，還沒有分享代碼') : '只能在 WARMTH 裡轉傳'))),
    h('div.pc-acts',
      act('send', '傳給好友', stage.run(() => shareCard(stage, { t: 'intro', id: c.id }, ''))),
      act('camera', '發動態', stage.run(() => { s.close(); return go(stage, 'compose', { card: { t: 'intro', id: c.id, title: c.title } }); })),
      act('image', '存圖片', stage.run(() => asPicture(stage, c))),
      (c.code || (mine && !minor())) && act('link', '複製連結', stage.run(async () => { if (await opened()) await link(); })),
      (c.code || (mine && !minor())) && navigator.share && act('share', '其他 App', stage.run(async () => { if (await opened()) await toSystem(stage, c); }))),
    mine && c.code && h('div.pc-send-t', btn('換一組代碼', turn('new', '換好了，舊的連結打不開了'), { kind: 'text' }), btn('關掉代碼', turn('off', '代碼關掉了，連結打不開了'), { kind: 'text' }))
  ] });
  await s.done; return c;
}
