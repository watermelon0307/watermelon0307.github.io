/* 紫晶之心 AMETHYST HEART：開場頁的流程、觸控、天數與時鐘（場景在 amethyst-scene.js，聲音在 amethyst-audio.js）
   和 WARMTH OS 的接線（暫停、靜音、狀態回報、穿越結束露出手機）由 abyss-bridge.js 負責，這支只照它的約定：
   - #app[data-state]：boot → gate → intro → welcome → passage → desktop（外殼看這個知道開場播到哪）
   - 穿越到了那一刻 #desktop 加上 .on：外殼露出手機主畫面
   - window.__ready：場景好了（外殼這時才把靜態桌布淡掉）
   - __osView：'welcome'＝剛從登入頁接過來（短版直接接歡迎卡）；'desktop'＝這個分頁播過了／開場關掉（只留場景）
   - __wosWall：手機的動態桌布（只留場景、不出聲、點空白處有漣漪）
   網址參數（測試、截靜態桌布用）：?play=full|short|calm|welcome|desktop、?hud=0、?mute=1 */
import { createScene, APPS } from './amethyst-scene.js';
import { createAudio } from './amethyst-audio.js';

const host = window.__ABYSS_HOST__ || null;
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), cv = $('#gl'), touch = $('#touch');
const Q = new URLSearchParams(location.search);
const KEY = 'warmth.intro.settings';
let LS = null;
try { LS = window.localStorage; } catch (e) { LS = null; }
const getJ = (k) => { try { return JSON.parse((LS && LS.getItem(k)) || 'null'); } catch (e) { return null; } };
const setJ = (k, v) => { try { LS && LS.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } };
const settings = () => getJ(KEY) || {};
function saveSettings(patch) { const s = Object.assign(settings(), patch, { v: Math.max(3, settings().v || 0) }); setJ(KEY, s); return s; }

if (!host) document.documentElement.classList.add('standalone');
if (Q.get('manual')) document.documentElement.classList.add('manual');   // 測試：一格一格往前，介面不跑轉場
const S0 = settings();
const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
// 有滑鼠／觸控板的才自動把焦點放到按鈕上（觸控螢幕上自動聚焦會畫出鍵盤用的焦點框，很突兀）
const finePointer = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
function autoFocus(el, ms) { if (finePointer && el) setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, ms); }
const reduceOf = (s) => s.reduce === true || (s.reduce !== false && !!(mq && mq.matches));
let reduce = reduceOf(S0);
const seen = (() => { try { return !!(LS && LS.getItem('warmth.intro.seen')); } catch (e) { return false; } })();
// 第一次換到紫晶之心：就算平常選短版，也完整播一次（進入之後記下來，之後照設定）
const AME_SEEN = 'warmth.amethyst.seen';
const ameSeen = (() => { try { return !!(LS && LS.getItem(AME_SEEN)); } catch (e) { return true; } })();
const lite = (() => {
  try {
    const n = navigator, c = n.connection || n.webkitConnection;
    if (S0.quality === 'low') return true;
    if (S0.quality === 'high') return false;
    if (typeof n.deviceMemory === 'number' && n.deviceMemory <= 4) return true;
    if (c && c.saveData) return true;
  } catch (e) { /* 略過 */ }
  return false;
})();

// 這次要播什麼
function plan() {
  const p = Q.get('play');
  if (p) return p;
  if (window.__wosWall || window.__osView === 'desktop') return 'desktop';
  if (window.__osView === 'welcome') return reduce ? 'calm' : 'short';
  if (reduce) return 'calm';
  return (S0.intro === 'full' || !seen || !ameSeen) ? 'full' : 'short';
}

// ---------- 介面 ----------
const ui = {
  hud: $('#hud'), days: $('#days'), clock: $('#clock'), top: $('#top'), snd: $('#top .snd'), skip: $('#top .skip'),
  gate: $('#gate'), welcome: $('#welcome'), name: $('#welcomeName'), greet: $('#welcome .greet'), line: $('#wLine'), enter: $('#welcomeEnter'),
  sheet: $('#sheet'), toast: $('#toast'), desk: $('#desktop'), replay: $('#replay'), list: $('#cardList'),
};
if (Q.get('hud') === '0') ui.hud.style.display = 'none';
let clockTimer;
function updateClock() {
  clearTimeout(clockTimer);
  if (document.hidden || app.dataset.state === 'desktop') return;
  paintClock();
  clockTimer = setTimeout(updateClock, 1000 - Date.now() % 1000);
}
function setState(s) {
  if (app.dataset.state === s) return;
  app.dataset.state = s;
  if (s === 'desktop') clearTimeout(clockTimer);
}
function ctl(on) { ui.top.classList.toggle('on', on); app.classList.toggle('ctl', on); }
let toastT = 0;
function toast(msg, ms = 2600) {
  ui.toast.textContent = msg; ui.toast.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => ui.toast.classList.remove('on'), ms);
}

// 名字與問候
function myName() {
  const p = getJ('warmth.profile') || {};
  return String(p.name || '').trim().slice(0, 24);
}
function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return ['夜深了', 'BONNE NUIT'];
  if (h < 11) return ['早安', 'BONJOUR'];
  if (h < 14) return ['午安', 'BON APRÈS-MIDI'];
  if (h < 18) return ['下午好', 'BON APRÈS-MIDI'];
  return ['晚上好', 'BONSOIR'];
}
function paintWelcome() {
  const [zh, la] = greeting(), n = myName();
  ui.greet.textContent = la + ' · ' + zh;
  ui.name.textContent = n ? n + '，歡迎回來' : '歡迎回來';
  if (!ui.line.textContent) ui.line.textContent = '把今天的心事，收進水晶裡';
}

// ---------- 天數：跟主畫面的「我們」一樣（釘選的角色或最近聊天的那位；在一起的日子或認識的那天） ----------
const DAY = 86400000;
function dayNo(from) {   // 那一天算第 1 天（照本地日期算，跨夜就加一）
  const a = new Date(from), b = new Date();
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()), db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.floor((db - da) / DAY) + 1;
}
function parseDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN;
}
let who = null;   // { name, n, together }
function paintDays() {
  const el = ui.days;
  if (!who || !(who.n > 0)) {   // 沒有角色：只放今天的日期（不編數字）
    const d = new Date();
    el.querySelector('b').textContent = String(d.getDate());
    el.querySelector('i').textContent = '日';
    el.querySelector('p').textContent = d.getMonth() + 1 + ' 月 · ' + ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()];
    let fr = '';
    try { fr = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { fr = ''; }
    el.querySelector('.la').textContent = fr.toLowerCase();
  } else {
    el.querySelector('b').textContent = String(who.n);
    el.querySelector('i').textContent = '天';
    el.querySelector('p').textContent = (who.together ? '和 ' + who.name + ' 在一起的第 ' : '認識 ' + who.name + ' 的第 ') + who.n + ' 天';
    el.querySelector('.la').textContent = who.together ? 'jours ensemble' : 'depuis notre rencontre';
  }
  el.hidden = false;
}
async function loadWho() {
  if (!host || !host.fetch) { paintDays(); return; }
  try {
    const response = await host.fetch('/api/home/summary?view=encounter');
    const c = response?.ok ? (await response.json())?.character : null;
    if (app.dataset.state === 'desktop' || window.YWIdn?.isCurrent?.() === false) return;
    if (!c) { who = null; paintDays(); return; }
    let t = NaN, together = false;
    try { t = parseDay(LS && LS.getItem('warmth.together.' + c.id)); } catch (e) { t = NaN; }
    if (!isNaN(t)) together = true;
    // The local API returns milliseconds. Date.parse coerces a numeric
    // timestamp to a long string, which is not an ISO date.
    else t = Number.isFinite(c.createdAt) && c.createdAt > 0 ? c.createdAt : NaN;
    const n = isNaN(t) ? 0 : dayNo(t);
    who = { name: String(c.name || 'TA').slice(0, 16), n, together };
    ui.line.textContent = who.name + ' 在水晶裡等你說話';
  } catch (e) { who = null; }
  paintDays();
}

// 時鐘
function paintClock() {
  const d = new Date(), p = (x) => String(x).padStart(2, '0');
  const t = ui.clock.querySelector('.t');
  const hm = p(d.getHours()) + ':' + p(d.getMinutes()), s = p(d.getSeconds());
  if (t.firstChild.nodeValue !== hm) t.firstChild.nodeValue = hm;
  const sp = t.querySelector('span'); if (sp.textContent !== ':' + s) sp.textContent = ':' + s;
  const line = d.getFullYear() + ' · ' + p(d.getMonth() + 1) + ' · ' + p(d.getDate());
  const pe = ui.clock.querySelector('p'); if (pe.textContent !== line) pe.textContent = line;
}

// ---------- 聲音 ----------
const audio = createAudio();
let soundOn = Q.get('mute') === '1' ? false : S0.sound !== false;
function paintSnd() { ui.snd.setAttribute('aria-pressed', String(!soundOn)); ui.snd.setAttribute('aria-label', soundOn ? '靜音' : '打開聲音'); $('#optSound').setAttribute('aria-checked', String(soundOn)); }
function setSound(on, save = true) {
  soundOn = on; audio.mute(!on);
  if (on) audio.start();
  if (save) saveSettings({ sound: on });
  paintSnd();
}
paintSnd();
// iOS：聲音要在使用者第一次碰到畫面時才能打開
const unlock = () => { if (soundOn) audio.start(); };
addEventListener('pointerdown', unlock, { capture: true, passive: true });
addEventListener('keydown', unlock, { capture: true, passive: true });

// ---------- 場景 ----------
let S = null, raf = 0, last = 0, chosen = -1, arrived = false;
function loop(t) {
  raf = requestAnimationFrame(loop);
  const dt = last ? (t - last) / 1000 : 1 / 60;
  last = t;
  S.frame(dt);
}
function onShot(name) {
  if (name === 'welcome') showWelcome();
  if (name === 'desktop') { setState('desktop'); ctl(false); }
}
function onCue(k) {
  if (k === 'arrive') arrive();
  if (k === 'reveal' || k === 'shatter') ui.hud.classList.add('on');
  if (k === 'reveal') ui.hud.classList.add('paper');
  if (k === 'shatter') ui.hud.classList.remove('paper');
  if (k === 'cards' || k === 'ignite') ui.hud.classList.add('on');
  audio.cue(k);
}

function startFull() {
  setState('gate');
  S.go('dark');
  ui.gate.classList.add('on');
  ctl(true);
  autoFocus(ui.gate.querySelector('.go'), 400);
}
function wake(withSound) {
  if (!ui.gate.classList.contains('on')) return;
  ui.gate.classList.remove('on');
  if (withSound) { setSound(true); } else { setSound(false); }
  setState('intro');
  S.go('reveal');
}
function startShort(kind) {
  setState('intro');
  ctl(true);
  S.go(kind === 'calm' ? 'calm' : 'quick');
  ui.hud.classList.add('on');
}
function showWelcome() {
  if (arrived) return;
  setState('welcome');
  paintWelcome();
  ui.hud.classList.add('on'); ui.hud.classList.remove('paper');
  ui.welcome.classList.add('on');
  ctl(false);   // 聲音開關在歡迎卡的設定裡
  audio.ambient(true);
  autoFocus(ui.enter, 500);
}
function skip() {
  if (app.dataset.state === 'gate') { ui.gate.classList.remove('on'); }
  if (S.shot === 'welcome' || S.shot === 'passage' || S.shot === 'desktop') return;
  ui.hud.classList.add('on'); ui.hud.classList.remove('paper');
  S.go('welcome');
}
// 進入：穿越（卡片往外飛、鏡頭穿進心裡）→ 外殼露出手機
function enter(card = -1) {
  if (S.shot !== 'welcome' && S.shot !== 'calm' && S.shot !== 'quick' && S.shot !== 'portal') return;
  chosen = card;
  ui.welcome.classList.remove('on');
  ctl(false);
  audio.ambient(false);
  try { window.dispatchEvent(new CustomEvent('warmth:enter')); } catch (e) { /* 略過 */ }
  try { LS && LS.setItem(AME_SEEN, String(Date.now())); } catch (e) { /* 略過 */ }
  if (card >= 0) {   // 點了一張卡：不穿越，卡片亮一下，主畫面露出來的同時從那張卡打開 App
    S.hover(card);
    audio.cue('open');
    setState('passage');
    setTimeout(() => { arrive(); S.go('desktop'); }, reduce ? 60 : 280);
    return;
  }
  setState('passage');
  if (reduce) { setTimeout(() => { arrive(); S.go('desktop'); }, 380); return; }
  S.go('passage');
}
function frameOffset() {
  try { if (window.frameElement) { const r = window.frameElement.getBoundingClientRect(); return { x: r.left, y: r.top }; } } catch (e) { /* 略過 */ }
  return { x: 0, y: 0 };
}
function urlFor(page) { return new URL(page + '.dc.html', location.href).href; }
function arrive() {
  if (arrived) return;
  arrived = true;
  const card = chosen;
  let rect = null;
  if (card >= 0) { const r = S.cardRect(card), o = frameOffset(); if (r) rect = { x: r.x + o.x, y: r.y + o.y, w: r.w, h: r.h }; }
  ui.desk.classList.add('on');   // abyss-bridge.js：記下這個分頁播過了、告訴外殼露出手機
  if (!host) { try { sessionStorage.setItem('warmth.intro.session', '1'); } catch (e) { /* 略過 */ } }
  if (card >= 0) {
    const page = APPS[card].page;
    setTimeout(() => {
      if (host && host.nav) { try { host.nav(urlFor(page), { from: rect }); } catch (e) { /* 略過 */ } }
      else location.href = urlFor(page);
    }, 120);
  }
  setTimeout(() => setState('desktop'), card >= 0 ? 0 : 700);
}

// ---------- 觸控：卡片（歡迎時可以點、可以拖著轉）、其他地方是漣漪 ----------
let pd = null;
function inWelcome() { return S && (S.shot === 'welcome' || S.shot === 'portal') && !arrived; }
touch.addEventListener('pointerdown', (e) => {
  if (!S) return;
  const x = e.clientX, y = e.clientY;
  pd = { id: e.pointerId, x, y, t: performance.now(), moved: false, card: inWelcome() ? S.pick(x, y) : -1, lastRip: 0 };
  if (pd.card >= 0) { S.hover(pd.card); audio.cue('hover'); }
  if (inWelcome()) S.dragStart(x);
  try { touch.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
});
touch.addEventListener('pointermove', (e) => {
  if (!S) return;
  if (!pd || pd.id !== e.pointerId) {
    if (e.pointerType === 'mouse' && inWelcome()) { const i = S.pick(e.clientX, e.clientY); S.hover(i); touch.style.cursor = i >= 0 ? 'pointer' : ''; }
    return;
  }
  const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
  if (!pd.moved && dx * dx + dy * dy > 100) { pd.moved = true; if (pd.card >= 0) { S.hover(-1); pd.card = -1; } }
  if (pd.moved) {
    if (inWelcome()) S.dragMove(e.clientX);
    else { const now = performance.now(); if (now - pd.lastRip > 140) { pd.lastRip = now; S.ripple(e.clientX, e.clientY, 0.45); } }
  }
});
function up(e, cancel) {
  if (!S || !pd || pd.id !== e.pointerId) return;
  const p = pd; pd = null;
  if (inWelcome()) S.dragEnd();
  if (cancel) { S.hover(-1); return; }
  if (!p.moved) {
    if (p.card >= 0 && inWelcome() && S.pick(e.clientX, e.clientY) === p.card) { enter(p.card); return; }
    S.hover(-1);
    S.ripple(e.clientX, e.clientY, performance.now() - p.t > 450 ? 1.4 : 1);
    audio.cue('touch', { x: e.clientX / innerWidth });
  }
}
touch.addEventListener('pointerup', (e) => up(e, false));
touch.addEventListener('pointercancel', (e) => up(e, true));
touch.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && S && !pd) S.hover(-1); });

// ---------- 設定（開場主題、長度、聲音、減少動態效果） ----------
const THEMES = [
  ['amethyst', '紫晶之心', 'linear-gradient(135deg,#140C26 0%,#5B3AA6 55%,#DCCBFF 100%)'],
  ['abyss', '深藍夢境', 'linear-gradient(135deg,#0A1638,#4F7BD8)'],
  ['vapor', '蒸汽夢境', 'linear-gradient(135deg,#3B1E5E,#F29BD3)'],
  ['christmas', '冬日奇蹟', 'linear-gradient(135deg,#0E2A22,#E9D9A8)'],
  ['valentine', '巧克力情書', 'linear-gradient(135deg,#3A1A12,#E8A0A8)'],
  ['gothic', '薔薇夜宴', 'linear-gradient(135deg,#120609,#8E1E33)'],
];
const LENS = [['full', '完整', '約 18 秒'], ['short', '短版', '約 3 秒'], ['off', '不播', '直接進入']];
function radio(box, items, cur, onPick, swatch) {
  box.replaceChildren();
  items.forEach(([id, name, extra]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'opt'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === cur)); b.dataset.id = id;
    if (swatch) { const i = document.createElement('i'); i.style.background = extra; b.appendChild(i); }
    b.appendChild(document.createTextNode(name));
    if (!swatch && extra) { const s = document.createElement('small'); s.style.cssText = 'display:block;font-size:11px;opacity:.6'; s.textContent = extra; b.appendChild(s); }
    b.addEventListener('click', () => { [...box.children].forEach((c) => c.setAttribute('aria-checked', String(c === b))); onPick(id); });
    box.appendChild(b);
  });
}
function openSheet() {
  const s = settings();
  radio($('#themes'), THEMES, 'amethyst', (th) => {
    if (th === 'amethyst') return;
    if (host && host.setTheme) { try { host.setTheme(th); } catch (e) { /* 略過 */ } } else saveSettings({ theme: th });
    // 其他五個主題在另一頁（深藍夢境那一頁）：換過去，用新主題接著播
    setTimeout(() => location.replace(new URL('Abyss.html', location.href).href), 160);
  }, true);
  radio($('#lens'), LENS, s.intro || 'short', (v) => {
    if (host && host.setIntro) { try { host.setIntro(v); } catch (e) { saveSettings({ intro: v }); } } else saveSettings({ intro: v });
    toast(v === 'off' ? '之後開機直接進入主畫面' : v === 'full' ? '之後每次都播完整版' : '之後播短版');
  });
  $('#optReduce').setAttribute('aria-checked', String(reduce));
  ui.sheet.classList.add('on');
  setTimeout(() => { try { $('#sheet .done').focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 50);
}
function closeSheet() { ui.sheet.classList.remove('on'); }
$('#welcome .gear').addEventListener('click', openSheet);
$('#sheet .done').addEventListener('click', closeSheet);
ui.sheet.addEventListener('click', (e) => { if (e.target === ui.sheet) closeSheet(); });
$('#optSound').addEventListener('click', () => setSound(!soundOn));
$('#optReduce').addEventListener('click', () => {
  reduce = !reduce; saveSettings({ reduce });
  $('#optReduce').setAttribute('aria-checked', String(reduce));
  toast(reduce ? '已減少動態效果（下次開機生效）' : '已恢復動態效果（下次開機生效）');
});

// ---------- 按鈕與鍵盤 ----------
ui.gate.querySelector('.go').addEventListener('click', () => wake(true));
ui.gate.querySelector('.quiet').addEventListener('click', () => wake(false));
ui.skip.addEventListener('click', skip);
ui.snd.addEventListener('click', () => setSound(!soundOn));
ui.enter.addEventListener('click', () => enter(-1));
ui.replay.addEventListener('click', () => { try { sessionStorage.removeItem('warmth.intro.session'); } catch (e) { /* 略過 */ } location.reload(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (ui.sheet.classList.contains('on')) closeSheet(); else if (app.dataset.state === 'intro' || app.dataset.state === 'gate') skip(); }
  if ((e.key === 'Enter' || e.key === ' ') && app.dataset.state === 'gate' && document.activeElement === document.body) { e.preventDefault(); wake(true); }
});
// 螢幕閱讀器、鍵盤：卡片也是一排看不見的按鈕
APPS.forEach((a, i) => {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.textContent = a.zh; b.addEventListener('click', () => enter(i));
  li.appendChild(b); ui.list.appendChild(li);
});

// ---------- 場景的構圖跟著介面：上面是時鐘與天數（直向）、下面是歡迎卡 ----------
let boxT = 0;
function measureBox() {
  if (!S) return;
  const h = app.clientHeight || innerHeight, portrait = (app.clientWidth || innerWidth) / h < 0.9;
  let t = 14;
  const st = (el) => (el && !el.hidden && el.offsetParent ? el.offsetTop + el.offsetHeight : 0);
  if (portrait && Q.get('hud') !== '0') t = Math.max(t, st(ui.clock), st(ui.days)) + 10;   // 不算位移（播開場時天數會暫時往下讓）
  const card = ui.welcome;
  const b = card.offsetHeight ? h - card.offsetTop + 12 : h * 0.3;
  S.setBox({ t, b });
}
function queueBox() { cancelAnimationFrame(boxT); boxT = requestAnimationFrame(measureBox); }
if (window.ResizeObserver) { const ro = new ResizeObserver(queueBox); ro.observe(ui.welcome); ro.observe(ui.days); ro.observe(ui.clock); }

// ---------- 開始 ----------
async function boot() {
  const mode = plan();
  try {
    S = await createScene(cv, { quality: lite ? 'low' : 'high', reduce });
  } catch (e) {
    console.warn('[amethyst] 場景起不來', e);
    // WebGL 起不來：直接進（外殼的保險也會接手）
    ui.desk.classList.add('on'); setState('desktop');
    return;
  }
  S.on('shot', onShot);
  S.on('cue', onCue);
  S.on('heart', () => audio.cue('heart'));
  window.__ready = true;
  addEventListener('resize', () => { S.resize(); measureBox(); });
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { S.resize(); measureBox(); });
  measureBox();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureBox).catch(() => {});
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); });
  cv.addEventListener('webglcontextrestored', () => location.reload());
  // The wallpaper never shows the welcome card, relationship or clock.
  if (mode !== 'desktop') {
    document.addEventListener('visibilitychange', updateClock);
    window.addEventListener('pagehide', () => clearTimeout(clockTimer));
    window.addEventListener('pageshow', updateClock);
    updateClock();
    paintDays(); loadWho();
    paintWelcome();
  }
  if (mode === 'desktop') {
    // 當手機桌布：外殼先放靜態桌布（dream-wall/amethyst.webp，就是場景第 9.7 秒的那一格），場景畫出來後才淡掉換成會動的；
    // 所以一開始就直接就位、時間也撥到同一刻，換過去的那一下看不出接縫（不會先暗一下再亮起來）
    if (window.__wosWall) { S.seek(9.7); S.go('desktop', true); } else S.go('desktop');
    setState('desktop');
    if (host) ui.desk.classList.add('on');   // 跟深藍夢境一樣：直接是桌面（外殼看到就當開場播完了）
    arrived = !!host;
  } else if (mode === 'welcome') { S.go('welcome'); ui.hud.classList.add('on'); }
  else if (mode === 'full') startFull();
  else startShort(mode);
  if (!Q.get('manual')) requestAnimationFrame((t) => { last = t; raf = requestAnimationFrame(loop); });
  setTimeout(() => setState(app.dataset.state === 'boot' ? 'intro' : app.dataset.state), 0);
}
if (Q.get('mute') === '1') audio.mute(true);
else audio.mute(!soundOn);
boot();
// 給測試用
window.__amethyst = {
  get scene() { return S; }, enter, skip, wake,
  step(sec, fps = 30) { if (!S) return; const n = Math.max(1, Math.round(sec * fps)); for (let i = 0; i < n; i++) S.frame(1 / fps); },   // ?manual=1：測試時一格一格往前
};
