/* 餘溫 · 劇情立繪包（window.YWVNPack）
   視覺小說模式（vn.js）用的「表情包」：同一個角色、同一個站姿、不同表情的全身立繪。
   ・內建包放在 assets/sprites/<包名>/，manifest.json 列出每一張：服裝（outfit）、中文名稱、情緒、分類、是不是說話（張嘴）版、是不是變體
   ・使用者也可以匯入自己的包（zip，裡面放照同樣命名規則的 png／webp），存在這台裝置的 IndexedDB，可以刪
     zip 裡有 manifest.json（和內建包同一種格式：outfits、costumes、files[].file 指向子資料夾裡的圖）就照它分服裝、姿勢與表情；
     manifest 的 suggestFor（名字、關鍵字）對得上的角色，第一次進劇情模式會自動綁上這包；
     outfits[].chin ＝ 下巴在整張圖的哪個高度（0～1，例如 0.24）：出選項時排在下巴下面、不擋臉，沒寫就當 0.25
     outfits[].mouth ＝ 嘴巴的框 [左, 上, 右, 下]（0～1）：念語音時只有這一小塊換成張嘴版；沒寫就自己比對主圖和張嘴版找嘴
   ・角色綁哪一包存在聊天設定 vnArt.pack（"b:load_president" 內建；"u:xxxx" 本機匯入），穿哪套存在 vnArt.outfit，
     跟著雲端存檔走；換到沒有那個本機包的裝置上，就當作沒有綁
   命名規則：normal、smile、happy、angry、crazy、cry、cute_sad、worry、okfine、shy、shy_happy、shy_okfine、shy_worry……
     結尾 _say ＝ 說話時張嘴的版本；最後多一個 _ ＝ 同表情的小變化（不會自己跳出來，可以在設定裡固定成那張）；
     eye_ 開頭 ＝ 同表情但眼神看著你（眼神特寫，當作那個表情的變化）。對不到的檔名當作「平靜」的變化。
   「特殊」分類（例如穿孔 1～11）不會因為情緒自動出現，只能在設定裡手動固定。 */
(function (root) {
  'use strict';
  if (root.YWVNPack) return;
  var BUILTIN = [{ id: 'load_president', name: 'Load・學生會長' }, { id: 'zuojian', name: '左見・空盒子' }, { id: 'linchuang', name: '林創・空盒子' }];
  var HERE = document.currentScript ? document.currentScript.src : location.href, BASE = new URL('../assets/sprites/', HERE).href;

  // ---------- 表情名稱 → 情緒 ----------
  var NAME_EMO = [
    [/^(normal|default|neutral|calm|平常|平靜|預設)$/, 'normal'],
    [/^(yes|nod|點頭)$/, 'yes'],
    [/^(smile|happy|joy|laugh|cute|smile_normal|開心|笑|微笑|淺笑|高興|可愛)$/, 'happy'],
    [/^shy_?(okfine|ok)$/, 'shy_okfine'], [/^shy_?(worry|sad)$/, 'shy_worry'],
    [/^shy_?(happy|smile)$/, 'shy_happy'],
    [/^(shy|shy\d|blush|害羞|臉紅)$|^shy_/, 'shy'],
    [/^(angry|mad|anger|生氣|怒)$/, 'angry'],
    [/^(crazy|excited|激動|抓狂)$/, 'crazy'],
    [/^(cry|tear|哭)$/, 'cry'],
    [/^(cute_sad|sad|難過|傷心|委屈)$/, 'sad'],
    [/^(worry|worried|nervous|擔心)$/, 'worry'],
    [/^(okfine|ok|fine|sigh|無奈|好吧|worry_smile|苦笑)$/, 'okfine'],
    [/^(eye|surprised|surprise|shock|驚訝)$/, 'surprised']
  ];
  var CAT_OF = { normal: 'calm', yes: 'calm', okfine: 'calm', happy: 'happy', shy: 'shy', shy_happy: 'shy', shy_okfine: 'shy', shy_worry: 'shy', worry: 'worry', angry: 'angry', crazy: 'angry', cry: 'sad', sad: 'sad', surprised: 'eye' };
  var CATS = [['calm', '平靜'], ['happy', '開心'], ['shy', '害羞'], ['worry', '擔心'], ['angry', '生氣'], ['sad', '難過'], ['eye', '特寫'], ['special', '特殊']];
  var ZH = { normal: '平靜', smile: '微笑', happy: '開心', cute: '可愛', yes: '點頭', shy: '害羞', shy2: '害羞 2', shy_normal: '害羞', shy_smile: '害羞微笑', shy_happy: '害羞開心', shy_okfine: '害羞無奈', shy_worry: '害羞擔心', shy_eye: '害羞・看著你', okfine: '無奈', worry: '擔心', angry: '生氣', crazy: '激動', cry: '哭', cute_sad: '委屈', eye: '眼神特寫', smile_normal: '淺笑', worry_smile: '苦笑' };
  function emoOfName(base) {
    for (var i = 0; i < NAME_EMO.length; i++) if (NAME_EMO[i][0].test(base)) return NAME_EMO[i][1];
    return '';
  }
  function zhName(key) {
    var variant = /_$/.test(key), k = key.replace(/_+$/, ''), say = /_say$/.test(k), b = k.replace(/_say$/, ''), eye = false, n;
    if (/^l_d(\d+)$/.test(b)) return '穿孔 ' + b.slice(3);
    if (/^np_/.test(b)) b = b.slice(3);
    if (/^eye_./.test(b)) { eye = true; b = b.slice(4); }
    n = ZH[b] || b;
    if (eye) n = (b === 'eye' ? '' : n) + '眼神特寫';
    return n + (say ? '（說話）' : '') + (variant ? '・變體' : '');
  }
  // 檔名 → { key, emotion, say, variant, name, category }
  function parseName(fn) {
    var key = String(fn).split('/').pop().replace(/\.(png|webp|jpe?g)$/i, '').trim().toLowerCase();
    var variant = /_$/.test(key), k = key.replace(/_+$/, ''), say = /_say$/.test(k);
    var base = k.replace(/_say$/, '').replace(/^np_/, ''), emo = emoOfName(base), special = /^l_d\d+$/.test(base);
    if (!emo && /^eye_/.test(base)) { emo = emoOfName(base.slice(4)); variant = true; }
    if (!emo && /^shy\d$/.test(base)) { emo = 'shy'; variant = true; }
    if (!emo) { emo = 'normal'; variant = true; }
    if (special) emo = 'special';
    return { key: key, emotion: emo, say: say, variant: variant, name: zhName(key), category: special ? 'special' : (/^eye/.test(base) ? 'eye' : CAT_OF[emo] || 'calm') };
  }
  // 情緒做不出來時往下找；說話版也照這條找（例如哭沒有張嘴版，就借難過、擔心的）
  var CHAIN = {
    normal: [], yes: ['normal'], happy: ['normal'], shy: ['shy_happy', 'happy', 'normal'], shy_happy: ['shy', 'happy'], shy_okfine: ['shy', 'okfine', 'normal'], shy_worry: ['shy', 'worry', 'normal'],
    angry: ['crazy', 'normal'], crazy: ['angry', 'surprised', 'normal'], cry: ['sad', 'worry', 'normal'], sad: ['worry', 'cry', 'normal'],
    worry: ['sad', 'normal'], okfine: ['normal'], surprised: ['normal']
  };
  // 整理成 sets[服裝][情緒] = { idle: [主圖, 變化…], say: [張嘴…] }（存的是 "服裝/表情" 鍵）
  function build(files) {
    var sets = {};
    files.forEach(function (f) {
      if (f.emotion === 'special') return;
      var o = sets[f.outfit] || (sets[f.outfit] = {}), s = o[f.emotion] || (o[f.emotion] = { idle: [], say: [] });
      var list = f.say ? s.say : s.idle, id = f.outfit + '/' + f.key;
      if (f.variant) list.push(id); else list.unshift(id);
    });
    return sets;
  }
  function pickIn(sets, emo) {
    var order = [emo].concat(CHAIN[emo] || ['normal']).concat(['normal']), idle = null, say = null;
    // 張嘴版只用同一組表情的（借別的情緒的嘴型，說話時看起來就像表情在亂跳）；這組沒有張嘴版就不動嘴
    order.forEach(function (e) { var s = sets && sets[e]; if (!s || idle) return; if (s.idle.length) { idle = s.idle; say = s.say.length ? s.say : null; } });
    return { idle: idle, say: say };
  }
  // 這套服裝、這個情緒要用哪幾張；這套沒有的就借它的 fallback（圍裙→便服、正面二→正面一、側身→正面一）
  function outfitOf(pack, id) { return pack.outfits.filter(function (o) { return o.id === id; })[0] || pack.outfits[0]; }
  function pick(pack, outfit, emo) {
    var o = outfitOf(pack, outfit), seen = {}, idle = null, say = null;
    while (o && !seen[o.id]) {
      seen[o.id] = 1;
      var a = pickIn(pack.sets[o.id], emo);
      // 側身這種表情很少的：只在對得上這個情緒時才用，對不上就整組交給 fallback
      if (o.strict && !(pack.sets[o.id] || {})[emo]) a = { idle: null, say: null };
      if (!idle && a.idle) { idle = a.idle; say = a.say; if (say) break; }
      // 這套沒有張嘴版：fallback 那套有「同一張臉」（檔名相同）的張嘴版才借
      else if (idle && a.say) { var nm = String(idle[0]).split('/').pop(), m = a.say.filter(function (k) { return k.split('/').pop().replace(/_say_*$/, '') === nm; }); if (m.length) { say = m; break; } }
      o = o.fallback ? outfitOf(pack, o.fallback) : null;
    }
    if (!idle) { var any = Object.keys(pack.urls)[0]; idle = any ? [any] : []; }
    return { idle: idle, say: say || [] };
  }
  function has(pack, outfit, emo) { return !!(pack.sets[outfit] && pack.sets[outfit][emo] && pack.sets[outfit][emo].idle.length); }
  // 特殊分類（不跟情緒走）的圖：[{ id: "服裝/表情", name }]
  function specials(pack) { return pack.files.filter(function (f) { return f.category === 'special'; }).map(function (f) { return { id: f.outfit + '/' + f.key, name: f.name }; }); }

  // ---------- 一句話 → 更細的情緒（vn.js 只分六種；這裡多認哭、激動、無奈、擔心、點頭、害羞開心） ----------
  var FINE = [
    ['cry', /哭|淚|眼眶紅|嗚嗚|抽泣|哽咽|😭|😢/g],
    ['crazy', /啊啊啊|！！！|!!!|瘋了|抓狂|激動|發瘋|受不了了|🤯/g],
    ['okfine', /好吧|算了|行吧|隨你|無奈|聳肩|嘆了?口?氣|拿你沒辦法|沒辦法|也行|罷了|🙄/g],
    ['worry', /擔心|怎麼辦|不安|小心點?|沒事吧|還好嗎|緊張|焦慮|害怕|不放心|皺起眉/g],
    ['yes', /點頭|點了點頭|^嗯[。.]?$|沒問題|可以[。.！]?$|當然可以|知道了|明白了|👍/g],
    ['happy', /笑|開心|高興|喜歡|太好了|嘿嘿/g]
  ];
  function detect(text, base) {
    var t = String(text || ''), best = '', n = 0, hits = {};
    FINE.forEach(function (x) { var c = (t.match(x[1]) || []).length; hits[x[0]] = c; if (c > n) { n = c; best = x[0]; } });
    base = base || 'normal';
    if (base === 'shy') return hits.worry ? 'shy_worry' : hits.okfine ? 'shy_okfine' : hits.happy ? 'shy_happy' : 'shy';
    if (base === 'angry' && best === 'crazy') return 'crazy';
    if (base === 'sad') return best === 'cry' ? 'cry' : best === 'worry' ? 'worry' : 'sad';
    if (best === 'happy') return base === 'normal' ? 'happy' : base;
    if (best && (base === 'normal' || n >= 2 || best === 'cry' || best === 'crazy')) return best;
    if (base === 'normal') {
      try { var L = root.YWL2DEmotion, r = L && L.emotionFromText(t); var e = r && r.emotion; if (e === 'confused' || e === 'think') return 'worry'; if (e === 'overload') return 'crazy'; if (e === 'smug' || e === 'done') return 'happy'; if (e === 'sleepy' || e === 'slack') return 'okfine'; } catch (er) { /* 略過 */ }
    }
    return base;
  }

  // ---------- 本機匯入的包：IndexedDB ----------
  var DB = 'warmth-vnpack', ST = 'packs', dbP = null, LOCAL_SUG = [];
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { dbP = null; rej(r.error); };
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
        t.oncomplete = function () { res(out && 'result' in out ? out.result : undefined); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('存不進去（空間不夠？）')); };
      });
    });
  }
  function listLocal() {
    return tx('readonly', function (s) { return s.getAll(); }).then(function (all) {
      var l = (all || []).map(function (p) { return { id: 'u:' + p.id, name: p.name, size: p.size, count: Object.keys(p.blobs || {}).length, at: p.at, suggestFor: p.manifest && p.manifest.suggestFor || null }; }).sort(function (a, b) { return b.at - a.at; });
      LOCAL_SUG = l.filter(function (p) { return p.suggestFor; }).map(function (p) { return { id: p.id, names: p.suggestFor.names, keywords: p.suggestFor.keywords }; });
      return l;
    }).catch(function () { return []; });
  }
  function loadFflate() {
    if (root.fflate) return Promise.resolve(root.fflate);
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = new URL('../vendor/fflate/fflate.umd.js', HERE).href;
      s.onload = function () { root.fflate ? res(root.fflate) : rej(new Error('解壓縮工具沒載到')); }; s.onerror = function () { rej(new Error('解壓縮工具沒載到')); };
      document.head.appendChild(s);
    });
  }
  var MAX_ZIP = 160 * 1024 * 1024, MAX_FILE = 12 * 1024 * 1024, MAX_N = 400;
  var FILE_RE = /^([\w-]+\/)?[\w.-]+\.(webp|png)$/i, ID_RE = /^[\w-]+$/;
  function str(x, n) { return typeof x === 'string' ? x.slice(0, n || 60) : ''; }
  function strs(a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }).slice(0, 20).map(function (x) { return x.slice(0, 40); }) : []; }
  // 嘴框 [左, 上, 右, 下]：四個 0～1 的數字、左＜右、上＜下，而且只是一小塊（不然當作沒寫）
  function mouthBox(a) {
    if (!Array.isArray(a) || a.length !== 4) return undefined;
    var b = a.map(Number);
    if (b.some(function (x) { return !(x >= 0 && x <= 1); })) return undefined;
    return b[2] > b[0] && b[3] > b[1] && b[2] - b[0] <= 0.4 && b[3] - b[1] <= 0.2 ? b : undefined;
  }
  // 匯入的 manifest 只留認得的欄位（全部是字串／布林），其他一律丟掉
  function cleanManifest(m) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.files)) return null;
    var idl = function (a, fn) { return Array.isArray(a) ? a.filter(function (o) { return o && ID_RE.test(o.id); }).slice(0, 40).map(fn) : []; };
    var sf = m.suggestFor && typeof m.suggestFor === 'object' ? { names: strs(m.suggestFor.names), keywords: strs(m.suggestFor.keywords) } : null;
    return {
      name: str(m.name, 24), suggestFor: sf,
      costumes: idl(m.costumes, function (o) { return { id: o.id, name: str(o.name, 20) || o.id }; }),
      poses: idl(m.poses, function (o) { return { id: o.id, name: str(o.name, 20) || o.id }; }),
      outfits: idl(m.outfits, function (o) { return { id: o.id, name: str(o.name, 24) || o.id, costume: ID_RE.test(o.costume) ? o.costume : undefined, pose: o.pose === 'side' ? 'side' : 'front', fallback: ID_RE.test(o.fallback) ? o.fallback : undefined, strict: o.strict === true || undefined, special: o.special === true || undefined, chin: +o.chin > 0.02 && +o.chin < 0.95 ? +o.chin : undefined, mouth: mouthBox(o.mouth) }; }),
      files: m.files.filter(function (f) { return f && FILE_RE.test(f.file); }).slice(0, MAX_N * 2).map(function (f) {
        var o = { file: f.file, key: str(f.key, 40), outfit: ID_RE.test(f.outfit) ? f.outfit : undefined, emotion: str(f.emotion, 20), name: str(f.name, 40), category: str(f.category, 20) };
        if (typeof f.say === 'boolean') o.say = f.say; if (typeof f.variant === 'boolean') o.variant = f.variant;
        return o;
      })
    };
  }
  // 匯入：只拿圖片，其他檔案一律略過（不執行、不解析）；回傳新包的 id（"u:xxxx"）
  function importZip(file) {
    if (!file) return Promise.reject(new Error('沒有選檔案'));
    if (file.size > MAX_ZIP) return Promise.reject(new Error('壓縮檔太大了（上限 60MB）'));
    return Promise.all([loadFflate(), file.arrayBuffer()]).then(function (r) {
      var ff = r[0];
      return new Promise(function (res, rej) {
        ff.unzip(new Uint8Array(r[1]), { filter: function (f) { return (/\.(png|webp)$/i.test(f.name) || /(^|\/)manifest\.json$/i.test(f.name)) && !/(^|\/)(__MACOSX|\.)/.test(f.name) && f.originalSize <= MAX_FILE; } }, function (err, out) { if (err) rej(new Error('壓縮檔打不開')); else res(out); });
      }).then(function (out) {
        var mk = Object.keys(out).filter(function (n) { return /(^|\/)manifest\.json$/i.test(n); }).sort(function (a, b) { return a.length - b.length; })[0], man = null, pre = '';
        if (mk) { try { man = cleanManifest(JSON.parse(new TextDecoder().decode(out[mk]))); } catch (e) { man = null; } pre = mk.replace(/manifest\.json$/i, ''); }
        var names = Object.keys(out).filter(function (n) { return /\.(png|webp)$/i.test(n); }).slice(0, MAX_N), blobs = {}, size = 0;
        if (man) {
          // 有 manifest：圖照 zip 裡的相對路徑存（"服裝/表情.webp"），讀的時候照 manifest 對
          names.forEach(function (n) {
            var rel = n.slice(pre.length); if (n.indexOf(pre) !== 0 || !FILE_RE.test(rel) || blobs[rel]) return;
            var b = new Blob([out[n]], { type: /\.webp$/i.test(n) ? 'image/webp' : 'image/png' }); blobs[rel] = b; size += b.size;
          });
          man.files = man.files.filter(function (f) { return !!blobs[f.file]; });
          if (!man.files.length) man = null, blobs = {}, size = 0;
        }
        if (!man) names.forEach(function (n) {
          var key = parseName(n).key; if (!key || blobs[key]) return;
          var b = new Blob([out[n]], { type: /\.webp$/i.test(n) ? 'image/webp' : 'image/png' });
          blobs[key] = b; size += b.size;
        });
        if (!Object.keys(blobs).length) throw new Error('裡面沒有 png 或 webp 圖片');
        var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        var name = (man && man.name) || String(file.name || '我的立繪包').replace(/\.zip$/i, '').slice(0, 24) || '我的立繪包';
        return tx('readwrite', function (s) { s.put({ id: id, name: name, blobs: blobs, size: size, at: Date.now(), manifest: man || undefined }); }).then(function () { return 'u:' + id; });
      });
    });
  }
  function remove(pid) {
    var id = String(pid || '').replace(/^u:/, '');
    var c = cache[pid]; if (c) { c.then(function (p) { if (p && p.urls) Object.keys(p.urls).forEach(function (k) { try { URL.revokeObjectURL(p.urls[k]); } catch (e) { /* 略過 */ } }); }); delete cache[pid]; }
    return tx('readwrite', function (s) { s.delete(id); });
  }

  // ---------- 讀一包：{ id, name, outfits, sets, urls: { "服裝/表情": 網址 }, files: [...] } ----------
  var cache = {};
  function finish(pid, name, outfits, files, urls, extra) {
    var o = { id: pid, name: name, outfits: outfits, cats: CATS, sets: build(files), urls: urls, files: files };
    return Object.assign(o, extra || {});
  }
  function load(pid) {
    pid = String(pid || '');
    if (cache[pid]) return cache[pid];
    var p;
    if (/^b:/.test(pid)) {
      var name = pid.slice(2); if (!/^[\w-]+$/.test(name)) return Promise.resolve(null);
      var dir = BASE + name + '/';
      p = fetch(dir + 'manifest.json').then(function (r) { if (!r.ok) throw new Error('manifest'); return r.json(); }).then(function (m) {
        return fromManifest(pid, m, name, function (f) { return dir + f; });
      });
    } else if (/^u:/.test(pid)) {
      p = tx('readonly', function (s) { return s.get(pid.slice(2)); }).then(function (rec) {
        if (!rec) return null;
        if (rec.manifest) {
          var made = {};
          return fromManifest(pid, rec.manifest, rec.name, function (f) { var b = rec.blobs && rec.blobs[f]; if (!b) return ''; return made[f] || (made[f] = URL.createObjectURL(b)); }, { local: true });
        }
        var files = [], urls = {};
        Object.keys(rec.blobs || {}).forEach(function (k) { var meta = parseName(k); meta.outfit = 'main'; files.push(meta); urls['main/' + k] = URL.createObjectURL(rec.blobs[k]); });
        return finish(pid, rec.name, [{ id: 'main', name: '預設' }], files, urls, { local: true });
      });
    } else return Promise.resolve(null);
    cache[pid] = p = p.catch(function () { delete cache[pid]; return null; });
    return p;
  }
  // manifest（內建或匯入）→ 一包；urlOf(相對路徑) 給圖的網址，給不出來的那張就跳過
  function fromManifest(pid, m, fallbackName, urlOf, extra) {
    var files = [], urls = {}, outfits = (m.outfits || []).filter(function (o) { return o && ID_RE.test(o.id); });
    if (!outfits.length) outfits = [{ id: 'main', name: '預設' }];
    (m.files || []).forEach(function (f) {
      if (!f || !f.file || !FILE_RE.test(f.file)) return;
      var u = urlOf(f.file); if (!u) return;
      var meta = parseName(f.key || f.file);
      ['emotion', 'name', 'category'].forEach(function (x) { if (f[x]) meta[x] = f[x]; });
      if ('say' in f) meta.say = !!f.say; if ('variant' in f) meta.variant = !!f.variant;
      meta.outfit = f.outfit && outfits.some(function (o) { return o.id === f.outfit; }) ? f.outfit : outfits[0].id;
      files.push(meta); urls[meta.outfit + '/' + meta.key] = u;
    });
    return finish(pid, m.name || fallbackName, outfits, files, urls, Object.assign({ suggestFor: m.suggestFor || null, costumes: m.costumes || [], poses: m.poses || [] }, extra || {}));
  }
  function builtins() { return BUILTIN.map(function (b) { return { id: 'b:' + b.id, name: b.name }; }); }
  // 角色的名字或人設對得上內建包的 suggestFor：回傳包 id（還沒設定劇情立繪時自動套用）
  var SUGGEST = {
    'b:load_president': { names: ['load'], keywords: ['學生會長'] },
    'b:zuojian': { names: ['左見', '左见', '左見見', 'zuo jian', 'zuojian'], keywords: ['左見', '左见'] },
    'b:linchuang': { names: ['林創', '林创', 'lin chuang', 'linchuang'], keywords: ['林創', '林创'] }
  };
  // 先比名字（內建和這台匯入的都算），名字都對不上才看人設關鍵字。
  // 不然人設裡提到「學生會長」的左見會被套上 Load 的包。
  function nameHit(names, nm) {
    return (names || []).some(function (n) { n = String(n).toLowerCase(); return n && (nm === n || (/[^\x00-\x7f]/.test(n) && n.length >= 2 && nm.indexOf(n) >= 0)); });
  }
  function byName(ch) {
    if (!ch) return '';
    var nm = String(ch.name || '').trim().toLowerCase();
    if (!nm) return '';
    for (var id in SUGGEST) if (nameHit(SUGGEST[id].names, nm)) return id;
    for (var i = 0; i < LOCAL_SUG.length; i++) if (nameHit(LOCAL_SUG[i].names, nm)) return LOCAL_SUG[i].id;
    return '';
  }
  function suggest(ch) {
    if (!ch) return '';
    var hit = byName(ch); if (hit) return hit;
    var all = '';
    try { all = JSON.stringify(ch.data || ch.persona || ch) || ''; } catch (e) { all = ''; }
    var desc = String(ch.persona || ch.description || '');
    for (var id in SUGGEST) if (SUGGEST[id].keywords.some(function (k) { return all.indexOf(k) >= 0 || desc.indexOf(k) >= 0; })) return id;
    for (var i = 0; i < LOCAL_SUG.length; i++) if ((LOCAL_SUG[i].keywords || []).some(function (k) { return k && k.length >= 2 && all.indexOf(k) >= 0; })) return LOCAL_SUG[i].id;
    return '';
  }

  root.YWVNPack = { builtins: builtins, listLocal: listLocal, load: load, importZip: importZip, remove: remove, pick: pick, has: has, specials: specials, detect: detect, parseName: parseName, suggest: suggest, byName: byName, cats: CATS };
})(window);
