#!/usr/bin/env node
/* 角色固定主題 × 日夜 × 五種聊天排版（孔版、水影、掌機、聖堂、夜街）：不管底下是哪一款排版，
   房間、房間外的面板量起來要和疊在「餘溫」上一模一樣（底下排版的裝飾一點都不漏）；字看得清楚、不橫向溢出；
   使用者給這一位選的氣泡仍然優先；沒有人選過就不載主題檔。
   PLAYWRIGHT_MODULE=… node tools/check/character-theme-stack.e2e.mjs [截圖資料夾] */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { start, sleep } from '../look-test/rig.mjs';
const SHOT = process.argv[2] || ''; if (SHOT) mkdirSync(SHOT, { recursive: true });
const THEMES = (process.env.CT || 'letter,velvet,trial,film,campus,y2k,metro').split(','), LAYOUTS = ['riso', 'tide', 'pocket', 'chapel', 'night'];
const r = await start({ width: 390, height: 844 }), ok = (t) => console.log('✓ ' + t);
const SAY = '傍晚去河邊走走吧，風應該很舒服。Let’s go! 我帶了相機，走慢一點也沒關係。';
try {
  const [A] = r.ids, m = await r.chatWith(0);
  assert.equal(await m.evaluate(() => document.querySelectorAll('link[data-ct]').length), 0, '沒有人選過：一個主題檔都不載'); ok('沒選主題：不多載任何檔案');
  await m.evaluate((say) => {
    const I = WOS.instance(), k = I.state.who, now = Date.now(), b = I.state.threads[k] || [], cv = document.createElement('canvas'); cv.width = 160; cv.height = 120; const g = cv.getContext('2d'); g.fillStyle = '#7fa6c9'; g.fillRect(0, 0, 160, 120);
    const list = [{ id: 't1', from: 'npc', type: 'text', text: say, ts: now - 9e5 }, { id: 't2', from: 'npc', type: 'text', text: '好。', ts: now - 899e3 }, { id: 't3', from: 'me', type: 'text', text: say, ts: now - 6e5 }, { id: 't4', from: 'me', type: 'text', text: 'OK', ts: now - 599e3 }];
    window.__t = [...b, ...list]; I.setState({ threads: { ...I.state.threads, [k]: window.__t }, typing: k, hint: false });
  }, SAY);
  const probe = () => m.evaluate(() => {
    const Q = ['.cr-room', '.cr-top', '.cr-back', '.cr-who', '.cr-who-av', '.cr-who-av .sf', '.cr-who-n', '.cr-who-s', '.cr-aff', '.cr-look', '.cr-call', '.cr-video', '.cr-list', '.cr-div', '.cr-their', '.cr-mine', '.cr-av', '.cr-their .xp-bub', '.cr-mine .xp-bub', '.cr-row.g-last .xp-bub', '.cr-row.g-last .cr-meta', '.cr-tybub', '.cr-tybub > span', '.cr-foot', '.cr-chips', '.cr-chip', '.cr-inbar', '.cr-plus', '.cr-input', '.stkbtn', '.cr-send', '.xp-mic', '.cr-sheet', '.cr-tool', '.cr-tool-ic'];
    const P = ['display', 'visibility', 'position', 'order', 'flexGrow', 'flexWrap', 'height', 'color', 'backgroundColor', 'backgroundImage', 'borderTopWidth', 'borderLeftWidth', 'borderTopColor', 'borderTopLeftRadius', 'borderBottomRightRadius', 'boxShadow', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'paddingTop', 'paddingLeft', 'marginTop', 'marginLeft', 'transform', 'clipPath', 'opacity', 'textShadow', 'backdropFilter', 'maskImage', 'content'];
    for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); } }   // 進場的直接到底、會一直動的停掉：量的是樣子，不是動到哪一格
    const out = {}; for (const q of Q) { const e = [...document.querySelectorAll(q)].find((x) => !x.closest('dialog')); if (!e) { out[q] = null; continue; } for (const ps of ['', '::before', '::after']) { const c = getComputedStyle(e, ps || null); if (ps && c.content === 'none') { out[q + ps] = 'none'; continue; } for (const k of P) out[q + ps + ' ' + k] = c[k]; } }
    out.kids = [...document.querySelector('.cr-room').children].map((e) => e.tagName + '.' + (e.className.baseVal ?? e.className)).join('|'); return out;
  });
  const geo = () => m.evaluate(() => {
    const cv = document.createElement('canvas').getContext('2d'), rgb = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
    const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const bad = [], box = document.querySelector('.cr-room').getBoundingClientRect();
    for (const e of document.querySelectorAll('.cr-room .xp-bub, .cr-room .cr-tybub, .cr-room .cr-chip')) { const c = getComputedStyle(e), a = lum(rgb(c.color)), b = lum(rgb(c.backgroundColor)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (k < (e.matches('.cr-tybub') ? 3 : 4.5)) bad.push(e.className + ' ' + k.toFixed(2)); }
    for (const e of document.querySelectorAll('.cr-room .xp-bub, .cr-room .cr-top, .cr-room .cr-inbar, .cr-room .cr-inbar > button, .cr-room .cr-div')) { const q = e.getBoundingClientRect(); if (q.width && (q.right > box.right + 1 || q.left < box.left - 1)) bad.push('溢出 ' + e.className); }
    for (const e of document.querySelectorAll('.cr-room .cr-top button, .cr-room .cr-inbar > button')) { const q = e.getBoundingClientRect(); if (q.width && (q.height < 40 || q.width < 32)) bad.push('太小 ' + e.className + ' ' + q.width + '×' + q.height); }
    const l = document.querySelector('#msglist'); if (l.scrollWidth > l.clientWidth + 1) bad.push('訊息列可以左右捲'); return bad;
  });
  const put = async (style, code, night) => {
    await m.evaluate(([style, code, night, id]) => { document.documentElement.classList.toggle('wk-night', night); if (WCS.get() !== style) WCS.set(style); localStorage.setItem(YWPreferences.chat.keys.character + id, code); const I = WOS.instance(); I.setState({ threads: { ...I.state.threads, [I.state.who]: window.__t }, typing: I.state.who }); return window.YWCharacterTheme.load(code); }, [style, code, night, A.id]);
    await m.waitForFunction((c) => document.querySelector('.cr-room.ct-' + c) && document.documentElement.dataset.ct === c, code); await sleep(process.env.CI ? 420 : 320);
  };
  for (const s of LAYOUTS) { await m.evaluate((s) => WCS.set(s), s); await sleep(500); }   // 五款排版的樣式檔都載好
  for (const code of THEMES) for (const night of [false, true]) {
    await put('warmth', code, night); await sleep(300); const want = await probe(), tag = code + (night ? ' 夜' : ' 日');
    for (const s of LAYOUTS) {
      await put(s, code, night); let got = await probe(), diff = Object.keys(want).filter((k) => want[k] !== got[k]);
      if (diff.length) { await sleep(900); got = await probe(); diff = Object.keys(want).filter((k) => want[k] !== got[k]); }   // 還在轉場就再量一次
      assert.deepEqual(diff.slice(0, 12).map((k) => k + '：' + String(want[k]).slice(0, 90) + ' → ' + String(got[k]).slice(0, 90)), [], tag + ' 疊在 ' + s + ' 上：有 ' + diff.length + ' 處被底下的排版改掉');
      assert.deepEqual(await geo(), [], tag + ' 疊在 ' + s + ' 上');
      if (SHOT) await r.page.screenshot({ path: join(SHOT, code + '-' + (night ? 'n' : 'd') + '-' + s + '.png') });
    }
    ok(tag + '：五種排版上都一樣乾淨');
  }
  /* 使用者替這一位選的氣泡優先（連掌機排版也是）：底色、字色、圓角、裝飾都聽使用者的 */
  await m.evaluate(() => WOS.loadScript('look-kit.js'));
  for (const s of ['warmth', 'pocket']) for (const code of THEMES) for (const night of [false, true]) {
    await put(s, code, night);
    await m.evaluate(() => { const K = YWLook, I = WOS.instance(), b = K.cleanBubble({ th: '#FFF3DF', thInk: '#5B3320', mi: '#7CCFC4', mi2: '#7CCFC4', miInk: '#0C332F', r: 18, pad: 10, fill: 'solid', shape: '' }).b; I.setState((st) => ({ look: { ...st.look, bub: { [st.who]: { b, s: K.chatBub(b).s, n: 't' } } } })); }); await sleep(450);
    const got = await m.evaluate(() => { const q = document.querySelector('.cr-room'), f = (sel) => { const e = document.querySelector(sel), c = getComputedStyle(e); return [c.color, c.borderTopLeftRadius, getComputedStyle(e, '::before').content, getComputedStyle(e, '::after').content, /url\(/.test(c.backgroundImage)].join(' '); }; return { cls: q.className, me: f('.cr-mine .xp-bub'), ta: f('.cr-their .xp-bub') }; }), tag = code + (night ? ' 夜 ' : ' 日 ') + s;
    assert.match(got.cls, /ct-active.*ob-|ob-.*ct-active/, tag + '：自己選的氣泡不見了');
    assert.equal(got.me, 'rgb(12, 51, 47) 18px none none false', tag); assert.equal(got.ta, 'rgb(91, 51, 32) 18px none none false', tag);
    await m.evaluate(() => { WOS.instance().setState((st) => ({ look: { ...st.look, bub: {} } })); });
  }
  ok('使用者自己選的氣泡仍然優先');
  /* 使用者替這一位放了自己的背景照片：主題不蓋掉照片，直接寫在背景上的時間、日期在亮照片和暗照片上都看得清楚 */
  for (const [name, fill] of [['亮照片', '#f2ead8'], ['暗照片', '#20242c']]) {
    await m.evaluate(async (fill) => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 600; const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, 300, 600); g.fillStyle = 'rgba(128,128,128,.25)'; g.fillRect(40, 60, 120, 300);
      const f = new File([await new Promise((res) => c.toBlob(res, 'image/jpeg', .9))], 'a.jpg', { type: 'image/jpeg' }), I = WOS.instance(), key = 'warmth.chat.wallimg.' + I.state.who, was = localStorage.getItem(key);
      I.setState({ lkScope: 'one' }); await new Promise((res) => setTimeout(res, 50)); I.wallUp({ target: { files: [f] } });
      for (let i = 0; i < 80; i++) { await new Promise((res) => setTimeout(res, 100)); const v = localStorage.getItem(key); if (v && v !== was) return; } throw new Error('照片沒存進去');
    }, fill);
    for (const code of THEMES) for (const night of [false, true]) {
      await put('warmth', code, night); const tag = code + (night ? ' 夜' : ' 日') + '＋' + name;
      const got = await m.evaluate((fill) => {
        const cv = document.createElement('canvas').getContext('2d'), on = (c) => { cv.fillStyle = fill; cv.fillRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
        const q = document.querySelector('.cr-room'), low = [];
        for (const e of q.querySelectorAll('.cr-meta, .cr-div span')) { if (!e.offsetParent || !e.textContent.trim()) continue; let box = e; while (box !== q && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement; const a = on(getComputedStyle(e).color), b = on(box === q ? fill : getComputedStyle(box).backgroundColor), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (k < 4.5) low.push(e.className + ' ' + k.toFixed(2)); }
        return { cls: q.className, bg: getComputedStyle(q).backgroundImage, photo: [q, ...q.querySelectorAll('*')].some((e) => getComputedStyle(e).backgroundImage.includes('data:image/jpeg') && getComputedStyle(e).visibility === 'visible'), low };
      }, fill);
      assert.match(got.cls, /ct-wall/, tag); assert.equal(got.bg, 'none', tag + '：主題底圖蓋住照片'); assert.ok(got.photo, tag + '：照片不見了'); assert.deepEqual(got.low, [], tag);
      if (SHOT) await r.page.screenshot({ path: join(SHOT, 'wall-' + code + '-' + (night ? 'n' : 'd') + '-' + (fill === '#20242c' ? 'dark' : 'light') + '.png') });
    }
  }
  ok('使用者自己的背景照片：主題不蓋掉，時間與日期都看得清楚');
  /* 改回原有主題：底下的排版完整回來 */
  await m.evaluate((id) => { localStorage.setItem(YWPreferences.chat.keys.character + id, ''); WCS.set('chapel'); WOS.instance().setState({}); }, A.id); await sleep(700);
  assert.equal(await m.evaluate(() => document.documentElement.hasAttribute('data-ct') || !!document.querySelector('.cr-room.ct-active')), false); ok('改回原有主題：標記一起拿掉');
  assert.deepEqual(r.errs, [], '頁面錯誤');
} finally { await r.close(); }
