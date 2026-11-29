/* WARMTH EATS 門鈴（外殼層）：外賣送到時，如果你不在外賣 App 裡，就按門鈴、在靈動島提示，並給一個「去開門」的橫幅。
   在外賣 App 裡時由 App 自己響；同一張訂單只會響一次（記在訂單的 rang）。 */
import * as S from './eats-store.js';

let ac = null, el = null, hideT = 0;
function ding() {
  const s = S.settings().sound; if (s.off || !(s.master > 0) || !(s.ui > 0)) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { return; }
  const t = ac.currentTime + 0.03, v = 0.22 * s.master * s.ui;
  [[880, 0], [660, 0.42]].forEach(([f, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(v, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.9); o.connect(g); g.connect(ac.destination); o.start(t + d); o.stop(t + d + 1); });
}
function banner(o) {
  const r = S.REST[o.r] || { s: '' };
  if (!el) {
    el = document.createElement('div'); el.id = 'wos-eats-bell'; el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 54px);transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:10px;max-width:360px;width:calc(100% - 28px);padding:12px 14px;border-radius:20px;background:#FFFFFF;color:#3A2620;box-shadow:0 18px 40px -18px rgba(60,20,15,.55);font:14px/1.4 -apple-system,"PingFang TC","Noto Sans TC",sans-serif';
    document.body.appendChild(el);
  }
  el.innerHTML = '<span style="width:40px;height:40px;border-radius:20px;background:#E5484D;color:#fff;display:grid;place-items:center;font-weight:700;flex:none">鈴</span><span style="flex:1;min-width:0"><b>叮咚！外賣送到了</b><br><span style="color:#8C726A;font-size:12.5px">' + String(r.s).replace(/[<>&]/g, '') + '的餐點在門口</span></span><button type="button" style="height:36px;padding:0 14px;border:0;border-radius:18px;background:#E5484D;color:#fff;font-weight:700">去開門</button><button type="button" aria-label="關閉" style="width:32px;height:32px;border:0;border-radius:16px;background:#F6E8E4;color:#3A2620">×</button>';
  const [go, x] = el.querySelectorAll('button');
  go.onclick = () => { hide(); const os = window.WarmthOS; if (os && os.nav) os.nav(new URL('os/Eats.html#open=' + encodeURIComponent(o.id), document.baseURI).href); };
  x.onclick = hide; el.hidden = false; clearTimeout(hideT); hideT = setTimeout(hide, 9000);
}
function hide() { if (el) el.hidden = true; }
function check() {
  const os = window.WarmthOS; if (!os || document.hidden) return;
  if (os.current === 'Eats') return;
  const L = S.ringable(); if (!L.length) return;
  const o = L[0]; S.markRang(o.id);
  if (!S.settings().notify) return;
  ding(); try { if (window.WarmthIsland && window.WarmthIsland.note) window.WarmthIsland.note('叮咚！外賣送到了'); } catch (e) { /* 略過 */ }
  banner(o);
}
setInterval(check, 3000);
