// 帳號安全：哪些裝置登入著我的帳號、兩步驟驗證、換密碼與註銷的入口。
// 登入的裝置由 20270317 的 sessions、session_end 管（只看得到自己的，也不會有 IP）；驗證器走 Supabase Auth（yowen-supabase.js 的 mfa）。
import { h, svg, icon, btn, iconBtn, row, list, qr, copy, waiting, broken, explain, css, time } from './kit.mjs';
import { rpc } from './net.mjs';
import { go } from './go.mjs';

const top_ = () => { try { return window.top.YowenID ? window.top : window; } catch { return window; } };
const auth = async () => { const p = await top_().YowenID?.provider?.(); return p?.mfa ? p : null; };
const here = () => { try { return window.top.YWDevice?.info || null; } catch { return null; } }, pushId = () => { try { return window.top.YWPushSched?.deviceId?.() || null; } catch { return null; } };
/** 帳號頁直接開到某一步：delete、password（os/account.js 會來拿） */
export const toAccount = (step) => { try { localStorage.setItem('warmth.account.open', step + '@' + Date.now()); } catch { /* 存不了就開到第一頁 */ } window.WOS?.go('Account'); };

// ---------- 裝置：從瀏覽器報的名稱認，認不出來就說認不出來 ----------
const NAMES = [[/iPhone|iPod/, 'phone', 'iPhone'], [/iPad/, 'tablet', 'iPad'], [/Android.*Mobile/, 'phone', 'Android 手機'], [/Android/, 'tablet', 'Android 平板'], [/OpenHarmony|HarmonyOS/, 'phone', '鴻蒙手機'], [/CrOS/, 'laptop', 'Chromebook'], [/Macintosh/, 'laptop', 'Mac'], [/Windows/, 'desktop', 'Windows 電腦'], [/X11|Linux/, 'desktop', 'Linux 電腦']];
const BROWSERS = [[/MicroMessenger/, '微信'], [/\bLine\//, 'LINE'], [/EdgA?\/|EdgiOS/, 'Edge'], [/SamsungBrowser/, '三星瀏覽器'], [/HuaweiBrowser/, '華為瀏覽器'], [/CriOS|Chrome\//, 'Chrome'], [/FxiOS|Firefox/, 'Firefox'], [/Version\/[\d.]+.*Safari/, 'Safari'], [/(iPhone|iPad).*AppleWebKit(?!.*Safari)/, '主畫面']];
export function device(agent, mine) {
  const [, kind, name] = NAMES.find(([re]) => re.test(agent || '')) || [0, 'desktop', '其他裝置'], i = mine ? here() : null;
  const pad = kind === 'laptop' && i?.device === 'tablet';   // iPad 的 Safari 會自稱 Mac；這台自己知道
  return { kind: pad ? 'tablet' : kind, name: pad ? 'iPad' : name, by: i?.native ? 'App' : i?.standalone ? '主畫面' : BROWSERS.find(([re]) => re.test(agent || ''))?.[1] || '' };
}
const SHAPE = {   // 寬、高、外框、螢幕、其他線條
  phone: [54, 104, [1, 1, 52, 102, 12], [5, 5, 44, 94, 8], 'M22 10h10'], tablet: [88, 116, [1, 1, 86, 114, 11], [6, 6, 76, 104, 6]],
  laptop: [148, 98, [18, 1, 112, 78, 8], [23, 6, 102, 68, 4], 'M2 84h144v2a7 7 0 0 1-7 7H9a7 7 0 0 1-7-7zM60 84h28'], desktop: [124, 112, [1, 1, 122, 80, 8], [6, 6, 112, 70, 4], 'M53 81l-3 23M71 81l3 23M38 111h48M50 104c-6 1-10 3-12 7M74 104c6 1 10 3 12 7']
};
const box = ([x, y, width, height, rx], cls) => svg('rect.' + cls, { x, y, width, height, rx });
function picture(kind) {
  const [w, t, frame, screen, more] = SHAPE[kind], [x, y, sw, sh] = screen, b = Math.min(10, sh / 9), at = y + sh * .34;
  return svg('svg.ac-pic', { viewBox: `0 0 ${w} ${t}`, width: w, height: t, 'data-so': '', 'aria-hidden': 'true' }, box(frame, 'f'), box(screen, 's'),
    [[x + 6, at, sw * .5], [x + sw * .94 - sw * .42, at + b * 1.8, sw * .42], [x + 6, at + b * 3.6, sw * .34]].map(([bx, by, bw]) => box([bx, by, bw, b, b / 2], 'b')), more && svg('path.l', { d: more }));
}
const seen = (s) => (s.mine ? '現在這台' : Date.now() - Date.parse(s.seen) < 65 * 60e3 ? '一小時內' : time.ago(s.seen));

// ---------- 6 個數字 ----------
/** 一格一個數字，填滿就送出。onfull(數字) 失敗會清掉重來 */
function sixDigits(stage, onfull) {
  const cells = Array.from({ length: 6 }, () => h('i')), say = h('p.ac-say6', { role: 'alert' }), show = () => cells.forEach((c, i) => { c.textContent = field.value[i] || ''; c.classList.toggle('at', i === Math.min(5, field.value.length)); });
  const field = h('input', { inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'one-time-code', maxlength: 6, 'aria-label': '驗證 App 上的 6 位數', oninput: async () => {
    field.value = field.value.replace(/\D/g, '').slice(0, 6); if (field.value) say.textContent = ''; show(); if (field.value.length < 6 || field.readOnly) return;
    field.readOnly = true; el.classList.add('busy');
    try { await onfull(field.value); } catch (e) { if (!el.isConnected) { stage.fail(e); return; } say.textContent = e?.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : explain(e); if (e?.kind !== 'network') { field.value = ''; show(); } }
    field.readOnly = false; el.classList.remove('busy'); if (el.isConnected) field.focus({ preventScroll: true });
  } }), el = h('div.ac-six', { key: 'six' }, h('div', cells, field), say);
  show(); el.focusIn = () => field.focus({ preventScroll: true });
  return el;
}

export async function openSafety(stage) {
  await css(import.meta.url, './account.css');
  return stage.push((v) => {
    v.title('帳號安全');
    let all = null, err = null, keys = null, off = false, P = null;   // keys＝驗證器；off＝這種登入方式沒有兩步驟驗證
    const load = async () => { try { const r = await rpc('sessions'); all = r.ok ? r.sessions : []; err = null; } catch (e) { if (!all) err = e; } if (v.alive) v.redraw(); };
    const look = async () => { try { P = await auth(); if (P) keys = await P.mfa.list(); else off = true; } catch (e) { keys = e; } if (v.alive) v.redraw(); };
    const out = async (s) => {
      const r = await rpc('session_end', { p_id: s?.id || null, p_device: pushId() }); await load();
      stage.toast(r.ended ? '登出了。不是你的裝置，密碼也換一個' : '那台已經登出了', r.ended ? { action: { label: '換密碼', run: () => toAccount('password') } } : {});
    };
    const others = stage.run(async () => { const n = all.length - 1; if (await stage.confirm({ title: '登出其他 ' + n + ' 台？', text: '那幾台要重新登入才能用。現在這台不受影響。', ok: '全部登出', danger: true })) await out(null); });
    // 伺服器不給看有哪些裝置（登入表讀不到）：列不出來，還是能把別台一次登出
    const rest = stage.run(async () => { if (await stage.confirm({ title: '登出其他裝置？', text: '別台要重新登入才能用。現在這台不受影響。', ok: '全部登出', danger: true })) { await P.logoutOthers(); stage.toast('其他裝置都登出了'); } });
    const open = (s) => {
      const d = device(s.agent, s.mine), line = (title, value) => value && row({ key: title, title, value });
      const l = stage.sheet({ title: d.name + (s.mine ? '（現在這台）' : ''), body: () => list(line('從哪裡打開', d.by), line('登入的時間', time.at(s.at)), !s.mine && line('最近使用', seen(s)), Array.isArray(keys) && keys.length > 0 && line('兩步驟驗證', s.two ? '輸入過 6 位數' : '還沒輸入')),
        foot: s.mine ? btn('到帳號頁登出', () => { l.close(); window.WOS?.go('Account'); }) : btn('登出這台', stage.run(async () => { await out(s); l.close(); }), { kind: 'bad' }) });
    };
    const shelf = () => {
      const one = all.length === 1, says = (s) => { const d = device(s.agent, s.mine); return { d, label: [d.name, d.by, seen(s)].filter(Boolean).join('，') }; };
      if (one) { const s = all[0], { d, label } = says(s); return h('section.ac-where.one', { key: 'where' }, h('button.ac-dev.on', { key: s.id, onclick: () => open(s), 'aria-label': label }, h('span.art', picture(d.kind)), h('span.x', h('b', '只有這台登入著'), h('small', [d.name, d.by].filter(Boolean).join(' ')), h('small', time.date(s.at) + '登入的')))); }
      return h('section.ac-where', { key: 'where' }, h('h2.ac-h', all.length + ' 台裝置登入著'),
        h('div.ac-rail', { key: 'shelf' }, h('div.ac-shelf', all.map((s) => { const { d, label } = says(s); return h('button.ac-dev', { key: s.id, class: s.mine ? 'on' : '', onclick: () => open(s), 'aria-label': label }, h('span.art', picture(d.kind)), h('b', d.name), d.by && h('small', d.by), h('small.t', seen(s))); }))),
        btn('登出其他 ' + (all.length - 1) + ' 台', others, { key: 'others' }));
    };
    const drop = (f) => {
      const last = keys.length === 1; let l = null;
      const six = sixDigits(stage, async (code) => { keys = await P.mfa.remove(f.id, code); l.close(); v.redraw(); load(); stage.toast(keys.length ? '移除了' : '兩步驟驗證關掉了'); });
      l = stage.sheet({ title: '移除「' + f.name + '」', body: [h('p.so-lead', last ? '輸入它現在顯示的 6 位數。移除之後，兩步驟驗證就關了。' : '輸入另一個驗證器現在顯示的 6 位數。'), six] }); six.focusIn();
    };
    const add = () => openTwo(stage, P, !keys.length, (now) => { keys = now; v.redraw(); load(); });
    const two = () => {
      if (off) return null; const ok = Array.isArray(keys), n = ok ? keys.length : 0;
      return h('section.so-card.ac-2fa', { key: 'two' }, h('header', h('h2', '兩步驟驗證'), ok && h('span', n ? '開著' : '關著')),
        !keys ? h('p', '看一下有沒有開…') : !ok ? [h('p', explain(keys)), btn('再試一次', stage.run(look), { small: true })] :
          !n ? [h('p', '登入時除了密碼，再輸入驗證 App 上的 6 位數。別人知道你的密碼，也進不來。'), btn('開啟', add, { kind: 'main', block: true, key: 'on' })] :
            [list(keys.map((f) => row({ key: f.id, title: f.name, sub: time.date(f.at) + '加的', end: iconBtn('trash', '移除' + f.name, () => drop(f)) }))), h('p', n > 1 ? '少了一個，還有別的可以用。' : '只有一個驗證器，而且沒有備用碼。它不見了，就登入不了新的裝置。'), btn('再加一個', add, { kind: n > 1 ? 'soft' : 'main', block: true, key: 'more' })]);
    };
    v.draw(() => {
      if (err) return broken(err, load); if (!all) return waiting();
      return [all.length ? shelf() : null, h('div.ac-pair', { key: 'pair' }, two(), list(!all.length && P && row({ key: 'rest', title: '登出其他裝置', onclick: rest }), row({ key: 'pw', title: '更改密碼', onclick: () => toAccount('password') }), row({ key: 'way', title: '登入方式', sub: '郵箱、手機號、Google', onclick: () => window.WOS?.go('Account') }), row({ key: 'close', title: '註銷帳號', bad: true, onclick: () => go(stage, 'close') })))];
    });
    load(); look(); v.onShow(load);
    const back = () => { if (!document.hidden) { load(); look(); } }; document.addEventListener('visibilitychange', back); v.on(() => document.removeEventListener('visibilitychange', back));
  });
}

let lib = null;
const qrReady = () => (window.qrcode ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('二維碼沒有載入')); }; document.head.append(s); })));

/** 加一個驗證器：放進驗證 App → 輸入 6 位數。沒有做完就離開，伺服器上不留東西 */
function openTwo(stage, P, first, done) {
  const i = here() || {}, phone = i.device === 'phone' || (!i.device && innerWidth < 600), ios = i.os === 'ios', name = i.os === 'ios' ? (i.device === 'tablet' ? 'iPad' : 'iPhone') : device(navigator.userAgent, true).name;
  return stage.push((v) => {
    v.title(first ? '兩步驟驗證' : '再加一個驗證器');
    let f = null, err = null, far = !phone, ok = false;   // far＝要放在另一台：給它掃
    const six = sixDigits(stage, async (code) => { const now = await P.mfa.confirm(f.id, code); ok = true; done(now); v.close(); stage.toast(first ? '兩步驟驗證打開了' : '加好了，兩個都能用'); });
    const begin = async () => { err = null; v.redraw(); try { f = await P.mfa.enroll(name); await qrReady().catch(() => {}); if (!v.alive) P.mfa.cancel(f.id).catch(() => {}); } catch (e) { err = e; } if (v.alive) v.redraw(); };
    v.on(() => { if (f && !ok) P.mfa.cancel(f.id).catch(() => {}); });
    const key = () => h('button.ac-key', { key: 'key', onclick: stage.run(async () => stage.toast((await copy(f.secret)) ? '金鑰複製好了' : '複製不了，請長按選取')), 'aria-label': '複製金鑰' }, h('code', { 'data-no-hans': '' }, f.secret.match(/.{1,4}/g).join(' ')), icon('copy', 18));
    v.draw(() => {
      if (err) return broken({ message: err.message || explain(err) }, begin); if (!f) return waiting('準備中…');
      const scan = far && window.qrcode;
      return h('div.ac-steps', { class: scan ? 'far' : '' },
        h('section', { key: 'one' }, h('b.n', '1'), h('div', h('h2', scan ? '用驗證 App 掃這個' : '放進驗證 App'),
          scan ? h('div.ac-qr', { key: 'qr' }, qr(f.uri, { label: '給驗證 App 掃的二維碼', level: 'L' })) : btn(ios ? '加到「密碼」App' : '打開驗證 App', () => { location.href = f.uri; }, { kind: 'main', block: true, key: 'open' }),
          h('p', scan ? '掃不了就把這串金鑰貼進去' : '沒有打開的話，把這串金鑰貼進去'), key(),
          phone && btn(far ? '放在這支手機' : '放在另一台裝置', () => { far = !far; v.redraw(); }, { kind: 'text', small: true, key: 'far' }))),
        h('section', { key: 'two' }, h('b.n', '2'), h('div', h('h2', '輸入它顯示的 6 位數'), six, first && h('p', { key: 'n' }, '打開之後，其他裝置要重新登入一次。'))));
    });
    begin();
  });
}
