// 這是什麼檔案、多長、播不播得了；播不了要說得出是哪裡不行、可以怎麼辦。
import { mediaKind } from '../../../fmt/media.mjs';
import { round3 } from './bytes.mjs';
import { openMp4 } from './mp4.mjs';
import { openMkv } from './mkv.mjs';
import { knowLength, once } from './video.mjs';

const EXT = (name) => (/\.([a-z0-9]{2,5})$/i.exec(name || '')?.[1] || '').toLowerCase();
export const OK_VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv'],
  OK_AUDIO = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba'];
export const ACCEPT = 'video/*,audio/*,' + [...OK_VIDEO, ...OK_AUDIO].map((x) => '.' + x).join(',');
export const isMedia = (f) =>
  /^(video|audio)\//.test(f.type || '') || [...OK_VIDEO, ...OK_AUDIO].includes(EXT(f.name)) || ['video', 'audio'].includes(mediaKind?.(f.name || ''));
const NEVER = {
  avi: 'AVI',
  wmv: 'WMV',
  flv: 'FLV',
  rmvb: 'RMVB',
  rm: 'RM',
  mpg: 'MPEG',
  mpeg: 'MPEG',
  vob: 'VOB',
  '3gp': '3GP',
  wma: 'WMA',
  amr: 'AMR',
  aiff: 'AIFF',
  ape: 'APE',
  ts: 'TS',
  mts: 'MTS'
};

/** 開容器看裡面有什麼。看不懂回 null */
export async function openBox(blob) {
  return (await openMp4(blob)) || (await openMkv(blob));
}

function element(blob, tag) {
  const el = Object.assign(document.createElement(tag), { muted: true, preload: 'metadata', playsInline: true }),
    url = URL.createObjectURL(blob);
  return {
    el,
    url,
    close() {
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
    }
  };
}
/** 真的放進播放器試試看 → { seconds, w, h } 或 null */
async function tryPlay(blob, tag) {
  const { el, url, close } = element(blob, tag);
  try {
    const ok = once(el, 'loadedmetadata', 15000);
    el.src = url;
    await ok;
    const s = await knowLength(el).catch(() => 0);
    return { seconds: Number.isFinite(s) ? round3(s) : 0, w: el.videoWidth || 0, h: el.videoHeight || 0 };
  } catch {
    return null;
  } finally {
    close();
  }
}

/**
 * probe(file) → { kind:'video'|'audio', seconds, w, h, codecs:['H.264','AAC'], texts:[文字軌], plays, why, box }
 * plays:false 時 why 是給人看的原因和下一步
 */
export async function probe(file) {
  const ext = EXT(file.name);
  let box = null,
    broken = '';
  try {
    box = await openBox(file);
  } catch (e) {
    broken = e.message;
  }
  const seen = box?.tracks || [],
    hasPicture = seen.some((t) => t.type === 'video'),
    kind = box ? (hasPicture ? 'video' : 'audio') : /^audio\//.test(file.type) || OK_AUDIO.includes(ext) ? 'audio' : 'video',
    got = (await tryPlay(file, kind === 'audio' ? 'audio' : 'video')) || (kind === 'video' ? null : await tryPlay(file, 'video'));
  const base = {
    kind: !box && got && !got.w ? 'audio' : kind,
    seconds: got?.seconds || round3(box?.seconds || 0),
    w: got?.w || seen.find((t) => t.width)?.width || 0,
    h: got?.h || seen.find((t) => t.height)?.height || 0,
    codecs: [...new Set(seen.filter((t) => t.type !== 'text').map((t) => t.codecName))],
    texts: seen.filter((t) => t.type === 'text'),
    box
  };
  if (got && (base.kind === 'audio' || got.w)) return { ...base, plays: true, why: '' };
  return { ...base, plays: false, why: broken || whyNot(ext, base, got) };
}
function whyNot(ext, { codecs, kind, box }, got) {
  const video = box?.tracks.find((t) => t.type === 'video')?.codecName;
  if (video && /HEVC|Dolby Vision/.test(video))
    return `這支影片的畫面是 ${video}，這個瀏覽器放不出來${got ? '（只有聲音）' : ''}。用 Safari 打開就能看；或在 iPhone 的「設定 → 相機 → 格式」選「最相容」，之後拍的就都能看。`;
  if (video) return `這支影片的畫面是 ${video}，這個瀏覽器放不出來。轉成 MP4（H.264）再加進來就可以。`;
  if (NEVER[ext]) return `瀏覽器都放不出 ${NEVER[ext]} 檔。先用影音軟體轉成 ${kind === 'audio' ? 'MP3 或 M4A' : 'MP4（H.264）'} 再加進來。`;
  return `這個瀏覽器打不開這個檔案${codecs.length ? `（${codecs.join('、')}）` : ''}。檔案可能壞了；沒壞的話，轉成 ${kind === 'audio' ? 'MP3 或 M4A' : 'MP4（H.264）'} 再試。`;
}
