// 處理影音的工具：剪、取出聲音、變清楚、壓小、動圖、抽畫面、換格式。
// 一次只動一個檔，做成新的一份，原檔不動。做之前先把檔名和範圍說清楚，等人按了才做。
// 真正做事的是 outputs.mjs（「做成檔案」那一頁也用它）和錄音筆的 edit.mjs，這裡只負責聽懂和把關。
import { store } from '../../core/store.mjs';
import { toast } from '../../core/ui/overlay.mjs';
import { go } from '../../core/router.mjs';
import { clock, spanText } from './logic.mjs';
import { LENGTH, secondsIn } from './when.mjs';
import { pickMedia } from './tools.mjs';
import { mediaArg, mediaName, namedMedia, openMedia, typeSaid } from './which.mjs';

const MEDIA = { type: 'string', description: '哪一個影音檔：標題或編號。不填就是正在看的，或最近加入的那一個' },
  time = (what) => ({ type: 'string', description: `${what}，寫 1:20、1:02:03 或秒數` }),
  secs = (title) => ({ type: 'number', title, minimum: 0 }),
  yes = (title) => ({ type: 'boolean', title });

// ---------- 句子裡的時間 ----------
const one = (re) => new RegExp(re.replace(/T/g, `(${LENGTH})`)),
  HEAD = one('(?:剪|切|去|拿|刪)(?:掉|除).{0,6}?(?:最前面?|前面?|開頭)的?\\s*T|(?:最前面?|前面?|開頭)的?\\s*T.{0,4}(?:剪|切|去|拿|刪)(?:掉|除)'),
  TAIL = one('(?:剪|切|去|拿|刪)(?:掉|除).{0,6}?(?:最後面?|後面?|結尾)的?\\s*T|(?:最後面?|後面?|結尾)的?\\s*T.{0,4}(?:剪|切|去|拿|刪)(?:掉|除)'),
  RANGE = one('(?:第|從)?\\s*T\\s*(?:開始)?\\s*(?:剪|切|留)?\\s*(?:到|至|[-–—~～])\\s*(?:第)?\\s*T'),
  FIRST = one('(?:最前面?|前面?|開頭)的?\\s*T'),
  FINAL = one('(?:最後面?|後面?|結尾)的?\\s*T');
const at = (m) => m && secondsIn(m.slice(1).find(Boolean));
/** 要留下的範圍：「0:10 到 0:30」「前 5 秒」「剪掉前 10 秒」 */
function spanSaid(t) {
  const r = RANGE.exec(t);
  if (r) return { from: String(at([0, r[1]])), to: String(at([0, r[2]])) };
  const head = at(HEAD.exec(t)),
    tail = at(TAIL.exec(t));
  if (head || tail) return { ...(head && { skip_start: head }), ...(tail && { skip_end: tail }) };
  const first = at(FIRST.exec(t)),
    last = at(FINAL.exec(t));
  return first ? { from: '0', to: String(first) } : last ? { last } : {};
}

// ---------- 把關 ----------
/** 要處理的那一個；種類不對、只能線上看的，先說清楚怎麼辦 */
function fileFor(ref, type, act) {
  const o = pickMedia(ref || { video: '影片', audio: '錄音' }[type]);
  if (!o.blobId) throw new Error(`「${o.title}」只能線上看，沒有檔案可以${act}。把你有權使用的檔案加進來就可以。`);
  if (type === 'audio' && o.mediaType !== 'audio') throw new Error(`「${o.title}」是影片。先把聲音取出來，再${act}。`);
  if (type === 'video' && o.mediaType === 'audio') throw new Error(`「${o.title}」只有聲音，沒有畫面可以${act}。`);
  return o;
}
const usable = (ref, type, act) => {
  try {
    return !!fileFor(ref, type, act);
  } catch {
    return false;
  }
};
/** 留下從哪裡到哪裡（秒）；沒說就是整段。most 是最長可以多長 */
function spanOf(o, a, most = 0) {
  const len = o.duration || 0,
    odd = [a.from, a.to].find((v) => v && secondsIn(v) == null);
  if (!len) throw new Error(`還不知道「${o.title}」有多長。先打開播一下，再試一次。`);
  if (odd) throw new Error(`看不懂「${odd}」是哪一段。寫成「0:10 到 0:30」這種樣子。`);
  const from = a.last ? Math.max(0, len - a.last) : (secondsIn(a.from) ?? (a.skip_start || 0)),
    to = secondsIn(a.to) ?? (most && !a.last ? Math.min(len, from + 5) : len - (a.skip_end || 0));
  if (from >= len) throw new Error(`「${o.title}」只有 ${clock(len)}，沒有 ${clock(from)} 這個地方。`);
  const end = Math.min(to, len);
  if (end - from < 0.3) throw new Error(`「${o.title}」有 ${clock(len)}，照這樣剪就什麼都不剩了。`);
  if (most && end - from > most + 0.5) throw new Error(`這一種最長 ${most} 秒，把範圍縮短一點。`);
  return [from, end];
}
/** 剪：沒說範圍就等於整份再存一次，那不是使用者要的 */
function cutOf(o, a) {
  const span = spanOf(o, a);
  if (whole(o, span)) throw new Error(`「${o.title}」要留下哪一段？說「0:10 到 0:30」，或「剪掉前 10 秒」。`);
  return span;
}
const whole = (o, [a, b]) => a < 0.05 && Math.abs(b - (o.duration || 0)) < 0.5,
  part = (o, s) => (whole(o, s) ? '整段' : ` ${clock(s[0])} 到 ${clock(s[1])}`),
  COPY = '做成新的一份，原本的不動。',
  TWO = '做成兩份新的，原本的不動。';

// ---------- 做 ----------
const busy = new Set();
const made = (o, r, k) => ({
  message: `做好了：「${k.title}」，${r.text}。放在${k.where}。`,
  data: { id: k.id, title: k.title, from: o.id },
  ids: [k.id],
  open: k.open,
  undo: () => store.remove([k.id])
});
async function make(o, kind, [from, to], opt, ctx, { wait = true, title } = {}) {
  const M = await import('./make-file.mjs'),
    { soundGate } = await import('./engine/record.mjs'),
    work = async (signal) => {
      const r = await M.makeFile(o, kind, { from, to, opt, signal, gate: kind === 'small' || opt.exact ? soundGate() : null });
      return made(o, r, await M.keepFile(o, { ...r, title }));
    };
  if (wait) return work(ctx?.signal);
  // 要跟影片一樣長的時間：先回話，做完再通知，不讓人在對話裡乾等
  if (busy.has(o.id)) throw new Error(`「${o.title}」還在處理，好了再做下一個。`);
  busy.add(o.id);
  work()
    .then(
      (r) => toast(r.message, { action: { label: '打開', run: () => go(r.open) } }),
      (e) => toast(e.message, { tone: 'bad' })
    )
    .finally(() => busy.delete(o.id));
  return { message: `開始處理「${o.title}」，大約要 ${spanText(to - from)}。畫面留在芝芝，好了會跳出通知。`, ids: [o.id], open: '#/media/' + o.id };
}
/** 剪一段：先試不重新錄的（快、畫質不變）；格式剪不動的影片，才從頭錄一次 */
async function cutPart(o, span, ctx, more) {
  try {
    return await make(o, 'cut', span, {}, ctx, more);
  } catch (e) {
    if (e.code !== 'unsupported' || o.mediaType === 'audio') throw e;
    return make(o, 'cut', span, { exact: true }, ctx, { wait: span[1] - span[0] <= 30, ...more });
  }
}
/** 錄音筆的錄音：用它自己的做法，標記和逐字稿會跟著走，結果也還是一段錄音 */
const isTake = (o) => o.from === 'recorder';
const madeTake = (n, text) => ({
  message: `做好了：「${n.title}」，${text}。放在錄音筆。`,
  data: { id: n.id, title: n.title },
  ids: [n.id],
  open: '#/recorder/' + n.id,
  undo: () => store.remove([n.id])
});

const tool = ({ type, act, more = {}, said, run, tell, ending = COPY, ...t }) => ({
  ...t,
  perm: 'create',
  always: true,
  dry: (a) => !usable(a.media, type, act), // 沒有檔案、種類不對：不用先問「要做嗎」，直接說原因
  params: { type: 'object', properties: { media: MEDIA, ...more } },
  brief: (a) => `${t.title}：${mediaName(a.media, type === 'video' ? '這支影片' : '這段聲音')}`,
  preview: async (a) => {
    try {
      const o = fileFor(a.media, type, act);
      return `把「${o.title}」（${clock(o.duration)}）${await tell(o, a)}${ending}`;
    } catch (e) {
      return e.message; // 做不到的原因，在問「要做嗎」的時候就要看得到
    }
  },
  match: async (text, ctx) => {
    const t2 = text.trim(),
      got = t2.length < 80 && !/[?？]$|怎麼|如何|為什麼/.test(t2) ? await said(t2, ctx) : null;
    if (!got) return null;
    const { ask, score = 0.93, type: want = type, ...args } = got;
    const media = mediaArg(t2, ctx, want && { type: want });
    return { args: { ...media, ...args }, score, ...(ask && usable(media.media, type, act) && { ask }) }; // 沒有檔案就不必問要切哪裡
  },
  run: async (a, ctx) => run(fileFor(a.media, type, act), a, ctx)
});
// 句子裡要提到影音，或畫面上正開著一個，「剪掉前 10 秒」才知道是在說它
const SOUND = '(?:影片|影音|錄音|音檔|聲音|播客|podcast|音樂|演講|課程)',
  aboutMedia = (t) => new RegExp(SOUND).test(t) || /[這那]一?[段支個]/.test(t) || !!openMedia() || !!namedMedia(t);

// 「把這段錄音從 1:20 切開」「在中間把影片切成兩段」
const CUT_AT = /^(?:請|麻煩|幫我)*(?:把|將)?(.{1,40}?)(?:(?:在|從)\s*(.{1,14}?)\s*(?:的地方|那裡|開始)?)?(?:(?:對半)?(?:切|剪|分|拆)(?:開來?|成)(?:兩|2)?[段半]?|對半(?:切|剪))$/,
  AT_CUT = /^(?:請|麻煩|幫我)*(?:在|從)\s*(.{1,14}?)\s*(?:的地方|那裡)?(?:把|將)(.{1,40}?)(?:切|剪|分|拆)(?:開來?|成)(?:兩|2)?[段半]?$/,
  MIDDLE = /^(?:正?中間|一半|對半)$/;
/** 切的地方：「1:20」「中間」→ 秒 */
function cutAt(o, at) {
  const len = o.duration || 0,
    t = MIDDLE.test(String(at).trim()) ? len / 2 : secondsIn(at);
  if (!len) throw new Error(`還不知道「${o.title}」有多長。先打開播一下，再試一次。`);
  if (t == null) throw new Error('要從幾分幾秒切開？寫成 1:20 這種樣子，或說「中間」。');
  if (t < 0.5 || t > len - 0.5) throw new Error(`「${o.title}」長 ${clock(len)}，切在 ${clock(t)} 就只剩一段了。`);
  return t;
}
const twoParts = (l) => ({
  message: `切好了：${l.map((x) => `「${x.title}」${x.duration ? clock(x.duration) : ''}`).join('、')}。原本的還在。`,
  data: l.map((x) => ({ id: x.id, title: x.title, seconds: x.duration })),
  ids: l.map((x) => x.id),
  undo: () => store.remove(l.map((x) => x.id))
});

/** 換得成這種格式嗎：瀏覽器做不出來的、本來就是的，問「要做嗎」之前就要說 */
async function canTurn(o, to) {
  const { FORMATS, formats } = await import('../recorder/encode.mjs'),
    f = FORMATS[to],
    can = await formats();
  if (!f) throw new Error(`要換成哪一種？可以做${can.map((x) => x.name).join('、')}。`);
  if (!can.includes(f)) throw new Error(`這個瀏覽器做不出 ${f.name}。可以換成${can.map((x) => x.name).join('、')}。`);
  if (String(o.mime).startsWith(f.mime)) throw new Error(`「${o.title}」本來就是 ${f.name}，不用換。`);
  return f;
}

// 只說「把影片剪短」：問要留哪一段，回答的就是一句話（「0:10 到 0:30」「前 10 秒」）
const WHICH_PART = {
  field: 'from',
  type: 'text',
  text: '要留下哪一段？例如「0:10 到 0:30」，或「剪掉前 10 秒」',
  apply(a, v) {
    const span = spanSaid(String(v));
    if (Object.keys(span).length) Object.assign(a, { from: undefined }, span);
  }
};

export const EDIT_TOOLS = [
  tool({
    name: 'cut_media',
    title: '剪一段',
    icon: 'scissors',
    act: '剪',
    keywords: '剪輯 剪掉 剪短 去頭 去尾 片段',
    desc: '把影片或錄音剪出一段，另存一份。要留下的範圍用 from、to；只想剪掉頭或尾，用 skip_start、skip_end（幾秒）；只留最後幾秒用 last。',
    more: { from: time('從哪裡開始留'), to: time('留到哪裡'), skip_start: secs('剪掉開頭幾秒'), skip_end: secs('剪掉結尾幾秒'), last: secs('只留最後幾秒') },
    said(t) {
      const span = spanSaid(t),
        any = Object.keys(span).length > 0,
        some = any && /擷取|截|取出|抓|存/.test(t) && aboutMedia(t); // 「擷取影片 0:10 到 0:20」
      if ((!some && !/剪|切|裁|截取|縮短|只留|留下/.test(t)) || /分章|章節|剪貼|截圖|切成(?:兩|2)|圖|剪頭髮|聲音(?:取|抽|存)|影片.*的聲音/.test(t)) return null;
      if (!any && !/^(?:請|麻煩|幫我)*(?:把|將).{1,30}(?:剪短|剪一下|剪掉一段|修剪|縮短|(?:剪|縮|縮短|剪短)(?:成|到)\s*[\d一二兩三四五六七八九十半]+.{0,6})(?:一點|一些)?$/.test(t)) return null;
      if (!any) return new RegExp(SOUND).test(t) || namedMedia(t) || openMedia() ? { ask: [WHICH_PART] } : null;
      // 說了是影片、錄音，裡面的「1:20 到 2:00」就不會是行程的時間
      return { ...span, score: aboutMedia(t) ? 0.98 : 0.93 };
    },
    tell: (o, a) => `留下${part(o, cutOf(o, a))}，`,
    async run(o, a, ctx) {
      const span = cutOf(o, a);
      if (!isTake(o)) return cutPart(o, span, ctx, { title: `${o.title}（${clock(span[0])} 到 ${clock(span[1])}）` });
      const n = await (await import('../recorder/edit.mjs')).trim(o, span[0], span[1], { copy: true });
      return madeTake(n, clock(n.duration));
    }
  }),
  tool({
    name: 'split_media',
    title: '切成兩段',
    icon: 'split',
    act: '切',
    keywords: '切開 分成兩段 拆開 對半',
    desc: '把影片或錄音從某個時間切開，做成兩份新的，原本的不動。at 是切的地方：時間，或寫「中間」。',
    more: { at: { type: 'string', title: '從哪裡切開', description: '時間，寫 1:20、1:02:03 或秒數，也可以寫「中間」' } },
    said(t) {
      const a = CUT_AT.exec(t),
        b = AT_CUT.exec(t),
        [what, where = ''] = b ? [b[2], b[1]] : a ? [a[1], a[2]] : [];
      if (!what || !aboutMedia(what) || !/開|兩|2|半/.test(t) || /圖|文字|課程/.test(what)) return null;
      const at = where.trim() || (/對半|一半/.test(t) ? '中間' : ''),
        known = MIDDLE.test(at) || secondsIn(at) != null;
      return { score: 0.98, ...(known ? { at } : { ask: [{ field: 'at', type: 'text', text: '要從哪裡切開？可以說「1:20」', options: ['中間'] }] }) };
    },
    tell: (o, a) => `在 ${clock(cutAt(o, a.at))} 切開，`,
    ending: TWO,
    async run(o, a, ctx) {
      const t = cutAt(o, a.at);
      if (isTake(o)) return { ...twoParts(await (await import('../recorder/edit.mjs')).split(o, t, { copy: true })), open: '#/recorder' };
      const out = [];
      for (const [i, span] of [[0, t], [t, o.duration]].entries()) out.push(await cutPart(o, span, ctx, { title: `${o.title}（${i + 1}）`, wait: true }));
      const two = out.map((r) => store.peek(r.ids[0])),
        early = o.mediaType === 'audio' ? 0 : two[1].duration - (o.duration - t), // 影片只能從完整的畫面開始
        r = twoParts(two);
      return { ...r, open: '#/media', message: r.message + (early > 0.3 ? `第二份的開頭往前多了 ${early.toFixed(1)} 秒，對齊到完整的畫面。` : '') };
    }
  }),
  tool({
    name: 'clean_audio',
    title: '聲音變清楚',
    icon: 'wind',
    act: '處理聲音',
    keywords: '降噪 雜音 去雜音 音量 太小聲 調大聲 去頭尾 空白 安靜',
    desc: '處理錄音、音檔或影片裡的聲音，另存成一個音檔（影片本身的聲音換不掉）。how：noise 減掉冷氣、電流這種一直都在的底噪（旁邊的人聲減不掉），loud 把音量調到一般大小，trim 去掉頭尾沒有聲音的部分。amount 是減多少。',
    more: {
      how: { type: 'string', enum: ['noise', 'loud', 'trim'], description: '怎麼處理' },
      amount: { type: 'string', enum: ['light', 'normal', 'strong'], description: '降噪減多少，不填是 normal' }
    },
    said(t) {
      const noise = /降噪|去噪|(?:去除?|減少|去掉|拿掉|消除|消掉|清掉).{0,8}(?:雜音|噪音|底噪)|(?:雜音|噪音|底噪).{0,4}(?:去除?|減少|去掉|拿掉|消除|消掉|清掉)|(?:雜音|噪音|底噪).{0,8}(?:去掉|拿掉|消除|消掉|清掉|處理)|(?:錄音|音檔|聲音).{0,8}(?:變|弄|調)(?:得)?(?:清楚|乾淨)/.test(t),
        loud = /(?:錄音|音檔|聲音|音量).{0,10}(?:調大|變大|放大|大聲|調平均|拉平|一致)|(?:調大|放大|調平均).{0,8}(?:錄音|音檔|聲音|音量)/.test(t),
        trim = /(?:頭尾|開頭和結尾|前後).{0,6}(?:空白|安靜|沒有?聲音)|(?:去|剪)(?:掉|除)?.{0,6}(?:空白|安靜的|沒有?聲音的?)/.test(t);
      if (!(noise || loud || trim) || !aboutMedia(t) || /音樂.{0,4}(?:調大|大聲)|播放/.test(t)) return null;
      const amount = /一點點|稍微|輕輕/.test(t) ? 'light' : /全部|用力|越.{0,2}越好|徹底/.test(t) ? 'strong' : '';
      return { how: noise ? 'noise' : trim ? 'trim' : 'loud', type: typeSaid(t) || openMedia()?.mediaType || 'audio', ...(noise && amount && { amount }) };
    },
    tell: (o, a) => `${{ loud: '的音量調到一般大小', trim: '頭尾沒有聲音的部分去掉' }[a.how] || '一直都在的底噪減掉'}，${o.mediaType === 'audio' ? '' : '存成一個音檔（影片裡的聲音換不掉），'}`,
    async run(o, a, ctx) {
      const amount = { light: 0.45, strong: 1 }[a.amount] || 0.75;
      if (!isTake(o) || a.how === 'trim') return make(o, { loud: 'loud', trim: 'trim' }[a.how] || 'clean', [0, o.duration], { amount }, ctx);
      const n = await (await import('../recorder/edit.mjs')).clean(o, { noise: a.how === 'loud' ? 0 : amount, level: a.how === 'loud', copy: true, signal: ctx?.signal });
      return madeTake(n, a.how === 'loud' ? '音量調好了' : '減掉一直都在的底噪');
    }
  }),
  tool({
    name: 'extract_audio',
    title: '取出影片的聲音',
    icon: 'music',
    type: 'video',
    act: '取出聲音',
    keywords: '取出聲音 抽出聲音 影片轉音檔 只要聲音 mp3',
    desc: '把影片裡的聲音存成一個音檔，音質不變。wav 為 true 會存成 WAV。瀏覽器做不出 MP3。可以用 from、to 只拿一段。',
    more: { from: time('從哪裡開始'), to: time('到哪裡'), wav: yes('存成 WAV') },
    said: (t) =>
      /(?:聲音|音軌|音訊|配樂).{0,6}(?:取|抽|拿|擷取|分離|存|抓)(?:出|下|成)|(?:取|抽|拿|擷取|分離|存|抓)(?:出|下)?.{0,10}(?:的)?(?:聲音|音軌|音訊)|影片.{0,8}(?:轉|變|存|做|換)(?:成)?.{0,3}(?:音檔|聲音檔|mp3|m4a|wav)|只(?:要|留).{0,8}聲音/i.test(t) &&
      (/影片/.test(t) || openMedia()?.mediaType === 'video' || /[這那]一?支/.test(t))
        ? { ...spanSaid(t), ...(/wav/i.test(t) && { wav: true }) }
        : null,
    tell: (o, a) => `${part(o, spanOf(o, a)).trim()}的聲音取出來${a.wav ? '，存成 WAV' : '，音質不變'}，`,
    run: (o, a, ctx) => make(o, 'sound', spanOf(o, a), { wav: !!a.wav }, ctx)
  }),
  tool({
    name: 'compress_video',
    title: '壓小影片',
    icon: 'minimize-2',
    type: 'video',
    act: '壓縮',
    keywords: '壓縮 壓小 縮小 檔案太大 傳不出去',
    desc: '把影片重新存成比較小的一份。要從頭錄一次，影片多長就要等多久，畫面得留在前面。width 是畫面寬度。',
    more: { width: { type: 'integer', enum: [640, 854, 1280, 1920], description: '畫面多寬，不填是 1280' } },
    said: (t) =>
      /(?:壓縮|壓小|縮小|變小|壓一下|弄小|瘦身).{0,8}影片|影片.{0,10}(?:壓縮|壓小|壓到|壓成|縮小|變小|壓一下|弄小|瘦身|太大)/.test(t) && !/解壓/.test(t) ? {} : null,
    tell: (o, a) => `重新錄成比較小的影片（寬 ${a.width || 1280}），大約要 ${spanText(o.duration)}，畫面要留在前面。`,
    run: (o, a, ctx) => make(o, 'small', [0, o.duration], { width: a.width || 1280 }, ctx, { wait: o.duration <= 30 })
  }),
  tool({
    name: 'make_gif',
    title: '做成動圖',
    icon: 'image-play',
    type: 'video',
    act: '做成動圖',
    keywords: 'gif 動圖 貼圖',
    desc: '把影片的一小段做成 GIF 動圖，最長 20 秒。沒說範圍就做開頭 5 秒。',
    more: { from: time('從哪裡開始'), to: time('到哪裡'), width: { type: 'integer', enum: [320, 480, 640] }, fps: { type: 'integer', enum: [6, 10, 15], description: '一秒幾格' } },
    said: (t) => (/(?:做|變|轉|存|剪|弄|換)(?:成|出)?.{0,4}(?:動圖|gif)/i.test(t) && (aboutMedia(t) || /秒/.test(t)) ? spanSaid(t) : null),
    tell: (o, a) => `的${part(o, spanOf(o, a, 20)).trim()}做成動圖，`,
    run: (o, a, ctx) => make(o, 'gif', spanOf(o, a, 20), { width: a.width || 480, fps: a.fps || 10 }, ctx)
  }),
  tool({
    name: 'export_frames',
    title: '抽出影片的畫面',
    icon: 'images',
    type: 'video',
    act: '抽畫面',
    keywords: '抽格 截圖 影格 參考頁 分鏡 縮圖 每幾秒一張',
    desc: '把影片的畫面存成圖片。as 為 sheet 是排成一張參考頁（cols × rows 格）；zip 是每隔 every 秒存一張，包成壓縮檔。',
    more: {
      as: { type: 'string', enum: ['sheet', 'zip'], description: '一張參考頁，或很多張圖' },
      from: time('從哪裡開始'),
      to: time('到哪裡'),
      every: { type: 'number', title: '每隔幾秒一張', minimum: 0.1 },
      cols: { type: 'integer', title: '一列幾格', minimum: 2, maximum: 8 },
      rows: { type: 'integer', title: '幾列', minimum: 1, maximum: 8 }
    },
    said(t) {
      const each = new RegExp(`每隔?\\s*(${LENGTH}).{0,6}(?:抽|存|截|拿|一張|一格)`).exec(t),
        sheet = /影片.{0,12}(?:參考頁|分鏡圖|縮圖頁|排成一(?:張|頁))|(?:參考頁|分鏡圖|縮圖頁).{0,8}影片/.test(t);
      if (!sheet && !each && !/(?:抽|存)(?:出|下)?.{0,6}影片.{0,4}(?:畫面|影格|每一格)|影片.{0,6}(?:抽格|抽出畫面|的畫面.{0,3}(?:抽|存)(?:出|下)來)/.test(t)) return null;
      if (each && !/影片|畫面|[這那]支|格/.test(t) && !openMedia()) return null;
      return { as: sheet ? 'sheet' : 'zip', ...(each && { every: secondsIn(each[1]) }) };
    },
    tell: (o, a) =>
      a.as === 'zip'
        ? `每 ${a.every || 1} 秒存一張圖，包成壓縮檔，`
        : `平均挑 ${(a.cols || 4) * (a.rows || 3)} 個畫面排成一頁，`,
    run: (o, a, ctx) =>
      a.as === 'zip' ? make(o, 'frames', spanOf(o, a), { every: a.every || 1 }, ctx) : make(o, 'sheet', spanOf(o, a), { cols: a.cols || 4, rows: a.rows || 3 }, ctx)
  }),
  tool({
    name: 'convert_audio',
    title: '聲音換格式',
    icon: 'file-music',
    type: 'audio',
    act: '換格式',
    keywords: '轉檔 wav aac webm mp3 m4a 格式',
    desc: '把錄音或音檔轉成別的格式，另存一份。to：wav 沒有壓縮、aac 檔案小而且蘋果的裝置能放、opus（WebM）檔案最小。瀏覽器做不出 MP3，使用者要 MP3 時照實說，改用 aac。',
    more: { to: { type: 'string', enum: ['wav', 'aac', 'opus'], description: '換成哪一種' } },
    async said(t) {
      const want = /(?:錄音|音檔|聲音|[這那]一?段).{0,8}(?:轉|換|存|變|匯出)(?:成|檔|為)*\s*(wav|aac|m4a|mp3|webm|opus|ogg|別的格式|其他格式)?/i.exec(t);
      if (!want || !(want[1] || /轉檔|換格式|轉格式/.test(t))) return null;
      const to = { wav: 'wav', aac: 'aac', m4a: 'aac', webm: 'opus', opus: 'opus' }[want[1]?.toLowerCase()];
      if (to) return { to };
      const { formats } = await import('../recorder/encode.mjs'),
        mp3 = /mp3/i.test(want[1] || '');
      return { ask: [{ field: 'to', text: mp3 ? '瀏覽器做不出 MP3，要改成哪一種？' : '要換成哪一種？', type: 'pick', options: (await formats()).map((f) => ({ value: f.id, label: `${f.name}（${f.note.split('，')[0]}）` })) }] };
    },
    tell: async (o, a) => `換成 ${(await canTurn(o, a.to)).name}，`,
    async run(o, a, ctx) {
      const f = await canTurn(o, a.to),
        [{ exportAs }, { keepFile }, { sizeOf }] = await Promise.all([import('../recorder/edit.mjs'), import('./make-file.mjs'), import('./engine/audio.mjs')]),
        file = await exportAs(o, a.to, { signal: ctx?.signal }),
        r = { blob: file, name: file.name, title: `${o.title}（${f.name}）`, text: sizeOf(file.size) };
      return made(o, r, await keepFile(o, r));
    }
  })
];
