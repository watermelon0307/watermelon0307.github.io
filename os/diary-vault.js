/* 密碼日記本的加密（window.WarmthDiaryVault；os/Diary.dc.html 用，2026-12-22）
   - 內容（每一頁、版本）用 6 位數密碼衍生的金鑰加密後才寫進 warmth.diary：
       PBKDF2-SHA-256（60 萬次、每本自己的隨機鹽）→ AES-256-GCM（每次儲存換一個隨機 iv）。
     密碼本身、密碼的雜湊都不存；解不開＝密碼不對。金鑰不能匯出，只留在這一頁的記憶體，鎖上就丟掉。
   - 所以寫進裝置、備份檔、雲端存檔的都是密文。App 裡讀得到 localStorage 的程式（包含任何會組提示詞、整理記憶、做搜尋的）
     只看得到書名、封面、分類和頁數。忘記密碼就真的打不開，沒有後門。
   - 6 位數一共一百萬種：擋得住旁人和所有 AI，擋不住拿到整份資料、專門花時間硬試的人。畫面上照實寫。
   - 舊的 4 位數密碼（以前明文存）：pinHash／pinOk 只存加鹽的雜湊；內容仍然沒有加密，要使用者自己升級。 */
(function (root) {
  'use strict';
  if (root.WarmthDiaryVault) return;
  var C = root.crypto, SUB = C && C.subtle, ITER = 600000, PIN_ITER = 210000, AAD = new TextEncoder().encode('warmth-diary-vault-v1');
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
  function un64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function rnd(n) { return C.getRandomValues(new Uint8Array(n)); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function need() { if (!SUB) throw fail('unsupported', '這個瀏覽器不能加密，換新一點的版本再試'); }
  function base(pin, use) { need(); return SUB.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, [use]); }
  function valid(v) { return !!v && v.v === 1 && typeof v.salt === 'string' && typeof v.iv === 'string' && typeof v.ct === 'string' && v.iter >= 100000 && v.iter <= 5000000; }
  // 新密碼 → { key, salt, iter }
  async function derive(pin, salt, iter) {
    if (!/^\d{6}$/.test(String(pin))) throw fail('format', '密碼要剛好 6 位數字');
    var s = salt ? un64(salt) : rnd(16), n = iter || ITER;
    var key = await SUB.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: n }, await base(pin, 'deriveKey'), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { key: key, salt: b64(s), iter: n };
  }
  async function seal(k, data) {
    need();
    var iv = rnd(12), ct = new Uint8Array(await SUB.encrypt({ name: 'AES-GCM', iv: iv, additionalData: AAD }, k.key, new TextEncoder().encode(JSON.stringify(data))));
    return { v: 1, iter: k.iter, salt: k.salt, iv: b64(iv), ct: b64(ct) };
  }
  async function read(k, vault) {
    need();
    if (!valid(vault)) throw fail('damaged', '這本的資料不完整，打不開');
    var raw;
    try { raw = await SUB.decrypt({ name: 'AES-GCM', iv: un64(vault.iv), additionalData: AAD }, k.key, un64(vault.ct)); } catch (e) { throw fail('wrong', '密碼不對'); }
    var d = JSON.parse(new TextDecoder().decode(raw));
    if (!d || !Array.isArray(d.pages)) throw fail('damaged', '這本的資料不完整，打不開');
    return { pages: d.pages, versions: Array.isArray(d.versions) ? d.versions : [] };
  }
  async function open(pin, vault) {
    if (!valid(vault)) throw fail('damaged', '這本的資料不完整，打不開');
    var k = await derive(pin, vault.salt, vault.iter);
    return { k: k, data: await read(k, vault) };
  }
  // 太好猜的：全部一樣、一路加一或減一
  function weak(pin) {
    pin = String(pin);
    if (/^(\d)\1+$/.test(pin)) return true;
    var up = true, down = true;
    for (var i = 1; i < pin.length; i++) { if (+pin[i] !== +pin[i - 1] + 1) up = false; if (+pin[i] !== +pin[i - 1] - 1) down = false; }
    return up || down;
  }
  async function bits(pin, salt, iter) { return b64(new Uint8Array(await SUB.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(salt), iterations: iter }, await base(pin, 'deriveBits'), 256))); }
  async function pinHash(pin) { need(); var salt = b64(rnd(16)); return { v: 1, iter: PIN_ITER, salt: salt, hash: await bits(pin, salt, PIN_ITER) }; }
  async function pinOk(pin, h) { return !!h && h.v === 1 && h.iter >= 1000 && h.iter <= 5000000 && await bits(pin, h.salt, h.iter) === h.hash; }
  root.WarmthDiaryVault = { ready: !!SUB, valid: valid, derive: derive, seal: seal, read: read, open: open, weak: weak, pinHash: pinHash, pinOk: pinOk };
})(typeof window !== 'undefined' ? window : globalThis);
