// 影片與聲音可以做成什麼：剪一段、動圖、取出聲音、壓縮、抽格、參考頁、降噪、調音量。
// 每一項：run({ o, f, from, to, opt, onProgress, signal, gate }) → { blob, name, text }。一律另存，原檔不動。
import { oops, stopped } from './engine/bytes.mjs';
import { clock, spanText } from './logic.mjs';

const E = {
  mp4: () => import('./engine/mp4.mjs'),
  mkv: () => import('./engine/mkv.mjs'),
  audio: () => import('./engine/audio.mjs'),
  video: () => import('./engine/video.mjs'),
  record: () => import('./engine/record.mjs')
};
export const safe = (s) =>
  String(s || '影音')
    .replace(/[\\/:*?"<>|\n]/g, '_')
    .slice(0, 80);
const named = (o, what, ext) => `${safe(o.title)}（${what}）.${ext}`,
  extOf = (mime) =>
    ({ 'video/mp4': 'mp4', 'audio/mp4': 'm4a', 'video/webm': 'webm', 'audio/webm': 'webm', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' })[mime] || 'bin',
  range = (from, to) => `${clock(from)}–${clock(to)}`.replace(/:/g, '.');

/** 不重新壓縮就剪：MP4、MOV、WebM、MKV、MP3、WAV。看不懂的格式回 null */
export async function quickCut(f, { from, to, video = true, signal, onProgress }) {
  const mp4 = await (await E.mp4()).openMp4(f.blob);
  if (mp4) return (await E.mp4()).cutMp4(mp4, { from, to, video });
  const mkv = await (await E.mkv()).openMkv(f.blob);
  if (mkv) return (await E.mkv()).cutMkv(mkv, { from, to, video, signal, onProgress });
  const src = await (await E.audio()).audioSource(f, { signal });
  if (!src) return null;
  const p = await src.part(from, to);
  return { blob: p.blob, start: p.start, seconds: to - from };
}
async function samples({ f, from, to, signal, onProgress }, rate = 44100, keep = 1) {
  const A = await E.audio(),
    out = [];
  for await (const p of A.pieces(f, { rate, from, to, seconds: 120, signal })) {
    out.push(p.data.slice());
    onProgress?.(((p.from - from + 120) / Math.max(1, to - from)) * keep);
  }
  const all = new Float32Array(out.reduce((n, x) => n + x.length, 0));
  let at = 0;
  for (const x of out) {
    all.set(x, at);
    at += x.length;
  }
  if (!all.length) throw oops('這一段沒有聲音。', 'empty');
  return { A, data: all, rate };
}

export const JOBS = {
  cut: {
    label: '剪一段',
    icon: 'scissors',
    live: (opt) => !!opt.exact,
    async run(c) {
      const { o, f, from, to, opt } = c;
      if (opt.exact && o.mediaType !== 'audio') {
        const { renderVideo } = await E.record(),
          r = await renderVideo(f, { ...c, quality: 'high' });
        return { blob: r.blob, name: named(o, range(from, to), r.ext), text: `${spanText(r.seconds)}，${r.w} × ${r.h}` };
      }
      const r = await quickCut(f, c);
      if (!r && o.mediaType === 'audio') {
        const s = await samples(c); // 剪不動的聲音格式：解開再存成 WAV
        return { blob: s.A.wav([s.data], s.rate), name: named(o, range(from, to), 'wav'), text: `${spanText(to - from)}，WAV` };
      }
      if (!r) throw oops('這種格式不能直接剪。打開「從這一格開始」，用重新錄製的方式做。', 'unsupported');
      const early = from - r.start;
      return {
        blob: r.blob,
        name: named(o, range(r.start, to), extOf(r.blob.type)),
        text: `${spanText(r.seconds)}，${o.mediaType === 'audio' ? '音質' : '畫質'}不變${early > 0.3 && o.mediaType !== 'audio' ? `。開頭往前多了 ${early.toFixed(1)} 秒，對齊到完整的畫面` : ''}`
      };
    }
  },
  gif: {
    label: '動圖',
    icon: 'image-play',
    max: 20,
    async run({ o, f, from, to, opt, onProgress, signal }) {
      const { gifWriter } = await import('./engine/gif.mjs'),
        V = await E.video(),
        fps = opt.fps || 10,
        n = Math.max(2, Math.round((to - from) * fps)),
        times = Array.from({ length: n }, (_, i) => from + i / fps);
      let gif = null,
        w = 0,
        h = 0;
      if (to - from > 20.5) throw oops('動圖最長 20 秒，再長檔案會太大。把範圍縮短一點。', 'limit');
      await V.snaps(
        f,
        times,
        (c) => {
          const g = c.getContext('2d');
          if (!gif) {
            w = c.width;
            h = c.height;
            gif = gifWriter(w, h);
          }
          gif.add(g.getImageData(0, 0, w, h).data, 1000 / fps);
        },
        { width: opt.width || 480, signal, onProgress }
      );
      return { blob: gif.done(), name: named(o, range(from, to), 'gif'), text: `${w} × ${h}，${n} 格` };
    }
  },
  sound: {
    label: '取出聲音',
    icon: 'music',
    async run(c) {
      const { o, f, from, to, opt } = c,
        A = await E.audio();
      if (opt.wav) {
        const s = await samples(c);
        return { blob: A.wav([s.data], s.rate), name: named(o, '聲音', 'wav'), text: `${spanText(to - from)}，WAV` };
      }
      const r = await quickCut(f, { ...c, video: false });
      if (!r) throw oops('這種格式不能直接取出聲音，改選 WAV 試試。', 'unsupported');
      return { blob: r.blob, name: named(o, '聲音', extOf(r.blob.type)), text: `${spanText(r.seconds)}，音質不變` };
    }
  },
  small: {
    label: '壓縮',
    icon: 'minimize-2',
    live: () => true,
    async run(c) {
      const { renderVideo } = await E.record(),
        r = await renderVideo(c.f, { ...c, width: c.opt.width || 1280, quality: 'small' });
      return { blob: r.blob, name: named(c.o, '壓縮', r.ext), text: `${r.w} × ${r.h}`, was: c.f.blob.size };
    }
  },
  frames: {
    label: '抽格',
    icon: 'images',
    async run({ o, f, from, to, opt, onProgress, signal }) {
      const V = await E.video(),
        every = opt.every || 1,
        n = Math.min(300, Math.max(1, Math.floor((to - from) / every) + 1)),
        files = {};
      await V.snaps(
        f,
        Array.from({ length: n }, (_, i) => from + i * every).filter((t) => t < to + 0.01),
        async (c, t) => {
          files[`${clock(t).replace(/:/g, '-')}${every < 1 ? '-' + String(Math.round((t % 1) * 100)).padStart(2, '0') : ''}.jpg`] = new Uint8Array(
            await (await V.toBlob(c, 'image/jpeg', 0.9)).arrayBuffer()
          );
        },
        { width: 1920, signal, onProgress }
      );
      const { zip } = await import('../../fmt/zip.mjs'),
        z = await zip(files);
      return {
        blob: z instanceof Blob ? z : new Blob([z], { type: 'application/zip' }),
        name: named(o, '影格', 'zip'),
        text: `${Object.keys(files).length} 張圖片`
      };
    }
  },
  sheet: {
    label: '參考頁',
    icon: 'grid-3x3',
    async run({ o, f, from, to, opt, onProgress, signal }) {
      const cols = opt.cols || 4,
        rows = opt.rows || 3,
        n = cols * rows,
        times = Array.from({ length: n }, (_, i) => from + ((to - from) * i) / Math.max(1, n - 1));
      const blob = await contactSheet(f, times, { cols, title: o.title, signal, onProgress });
      return { blob, name: named(o, '參考頁', 'png'), text: `${cols} × ${rows}，共 ${n} 格` };
    }
  },
  clean: {
    label: '降噪',
    icon: 'wind',
    async run(c) {
      const s = await samples(c, 44100, 0.3),
        out = await s.A.denoise(s.data, s.rate, { amount: c.opt.amount ?? 0.75, signal: c.signal, onProgress: (x) => c.onProgress?.(0.3 + x * 0.7) });
      return { blob: s.A.wav([out], s.rate), name: named(c.o, '降噪', 'wav'), text: `${spanText(out.length / s.rate)}，減掉一直都在的底噪` };
    }
  },
  loud: {
    label: '調音量',
    icon: 'volume-2',
    async run(c) {
      const s = await samples(c),
        [out] = s.A.normalize([s.data]);
      return { blob: s.A.wav([out], s.rate), name: named(c.o, '音量', 'wav'), text: `${spanText(out.length / s.rate)}，調到一般的大小` };
    }
  },
  trim: {
    label: '去頭尾',
    icon: 'fold-horizontal',
    async run(c) {
      const s = await samples(c, 16000, 0.6),
        v = s.A.voiced(s.data, s.rate);
      if (!v) throw oops('整段都沒有聲音，沒有東西可以留下。', 'empty');
      if (s.data.length / s.rate - (v[1] - v[0]) < 0.3) throw oops('頭尾都有聲音，沒有可以去掉的地方。', 'empty');
      const r = await quickCut(c.f, { from: c.from + v[0], to: c.from + v[1], video: false });
      if (!r) throw oops('這種格式不能直接剪。', 'unsupported');
      return {
        blob: r.blob,
        name: named(c.o, '去頭尾', extOf(r.blob.type)),
        text: `剩 ${spanText(v[1] - v[0])}，去掉 ${spanText(s.data.length / s.rate - (v[1] - v[0]))}安靜的地方`
      };
    }
  }
};
export const KINDS = { video: ['cut', 'gif', 'sound', 'small', 'frames', 'sheet'], audio: ['cut', 'clean', 'loud', 'trim'] };

/** 好幾個時刻排成一頁，畫動作、分鏡、找參考用 → PNG */
export async function contactSheet(f, times, { cols = 4, title = '', signal, onProgress, width = 520 } = {}) {
  const V = await E.video(),
    rows = Math.ceil(times.length / cols),
    pad = 18,
    head = title ? 64 : 0,
    foot = 30;
  let page = null,
    g,
    cw,
    ch;
  const s = getComputedStyle(document.body),
    ink = '#443b32';
  await V.snaps(
    f,
    times,
    (c, t, i) => {
      stopped(signal);
      if (!page) {
        cw = c.width;
        ch = c.height;
        const k = Math.min(1, 7600 / ((cw + pad) * cols + pad));
        cw *= k;
        ch *= k;
        page = V.canvasOf((cw + pad) * cols + pad, head + (ch + foot + pad) * rows + pad);
        g = page.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, page.width, page.height);
        g.fillStyle = ink;
        g.textBaseline = 'middle';
        if (title) {
          g.font = `600 26px ${s.fontFamily}`;
          g.fillText([...title].slice(0, 60).join(''), pad, head / 2 + 8);
        }
        g.font = `500 17px ${s.fontFamily}`;
      }
      const x = pad + (i % cols) * (cw + pad),
        y = head + pad + Math.floor(i / cols) * (ch + foot + pad);
      g.drawImage(c, x, y, cw, ch);
      g.fillText(`${i + 1}　${clock(t)}${t % 1 ? '.' + Math.floor((t % 1) * 10) : ''}`, x + 2, y + ch + foot / 2 + 1);
    },
    { width, signal, onProgress }
  );
  return V.toBlob(page, 'image/png');
}
