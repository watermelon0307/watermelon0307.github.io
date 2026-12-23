// 網址 → 那個網站官方的嵌入網址（純函式）。不認得的回 null。
//   embedOf('https://youtu.be/xxxx?t=90') → { site:'youtube', name:'YouTube', src, at(秒)→從那裡開始的網址, video:true, ratio, h }
const enc = encodeURIComponent;
const secs = (t) => { if (!t) return 0; if (/^\d+$/.test(t)) return +t; const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const video = (name, make, from = 0) => ({ name, src: make(from), at: make, video: true, ratio: 16 / 9 });
const frame = (name, src, h) => ({ name, src, h });
const here = () => (typeof location === 'undefined' ? { origin: '', hostname: '' } : location);

const SITES = {
  youtube: { hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'm.youtube.com', 'music.youtube.com'], make(u, p) {
    const id = u.hostname.endsWith('youtu.be') ? p[0] : u.searchParams.get('v') || (/^(?:shorts|live|embed|v)$/.test(p[0]) ? p[1] : ''), list = u.searchParams.get('list'), from = secs(u.searchParams.get('t') || u.searchParams.get('start'));
    const base = 'https://www.youtube-nocookie.com/embed/', more = '&rel=0&playsinline=1&enablejsapi=1' + (here().origin ? '&origin=' + enc(here().origin) : '');
    if (id && /^[\w-]{6,20}$/.test(id)) return { ...video('YouTube', (t) => `${base}${id}?start=${Math.floor(t)}${list ? '&list=' + enc(list) : ''}${more}`, from), ...(p[0] === 'shorts' ? { ratio: 9 / 16 } : {}), api: 'youtube' };
    return list ? { ...video('YouTube 播放清單', () => `${base}videoseries?list=${enc(list)}${more}`), api: 'youtube' } : null;
  } },
  vimeo: { hosts: ['vimeo.com', 'player.vimeo.com'], make(u, p) {
    const i = p.findIndex((x) => /^\d{5,}$/.test(x)), key = p[i + 1] || u.searchParams.get('h');
    return i < 0 ? null : { ...video('Vimeo', (t) => `https://player.vimeo.com/video/${p[i]}?dnt=1${key ? '&h=' + enc(key) : ''}#t=${Math.floor(t)}s`), api: 'vimeo' };
  } },
  bilibili: { hosts: ['bilibili.com', 'm.bilibili.com'], make(u, p) {
    const id = p.find((x) => /^(?:BV\w{8,}|av\d+)$/i.test(x));
    return id && video('bilibili', (t) => `https://player.bilibili.com/player.html?${/^av/i.test(id) ? 'aid=' + id.slice(2) : 'bvid=' + id}&p=${+u.searchParams.get('p') || 1}&autoplay=0&t=${Math.floor(t)}`, secs(u.searchParams.get('t')));
  } },
  spotify: { hosts: ['open.spotify.com'], make(u, p) { const i = p.findIndex((x) => /^(?:track|album|playlist|episode|show|artist)$/.test(x)); return i >= 0 && p[i + 1] ? frame('Spotify', `https://open.spotify.com/embed/${p[i]}/${enc(p[i + 1])}`, /track|episode/.test(p[i]) ? 152 : 352) : null; } },
  soundcloud: { hosts: ['soundcloud.com'], make: (u, p) => (p.length > 1 ? frame('SoundCloud', `https://w.soundcloud.com/player/?url=${enc(u.origin + u.pathname)}`, 166) : null) },
  applemusic: { hosts: ['music.apple.com', 'podcasts.apple.com'], make: (u) => frame(u.hostname[0] === 'm' ? 'Apple Music' : 'Apple Podcasts', `https://embed.${u.hostname}${u.pathname}${u.search}`, u.searchParams.get('i') ? 175 : 450) },
  figma: { hosts: ['figma.com'], make: (u) => frame('Figma', `https://www.figma.com/embed?embed_host=share&url=${enc(u.href)}`, 450) },
  canva: { hosts: ['canva.com'], make: (u, p) => (p[0] === 'design' && p[1] ? { ...frame('Canva', `https://www.canva.com/design/${p.slice(1, 3).map(enc).join('/')}/view?embed`), ratio: 16 / 9 } : null) },
  codepen: { hosts: ['codepen.io'], make: (u, p) => (/^(?:pen|details|full)$/.test(p[1]) ? frame('CodePen', `https://codepen.io/${enc(p[0])}/embed/${enc(p[2])}?default-tab=result`, 400) : null) },
  loom: { hosts: ['loom.com'], make: (u, p) => (/^(?:share|embed)$/.test(p[0]) && p[1] ? { ...frame('Loom', `https://www.loom.com/embed/${enc(p[1])}`), ratio: 16 / 9 } : null) },
  ted: { hosts: ['ted.com'], make: (u, p) => (p[0] === 'talks' && p[1] ? { ...frame('TED', `https://embed.ted.com/talks/${enc(p[1])}`), ratio: 16 / 9 } : null) },
  tiktok: { hosts: ['tiktok.com'], make: (u, p) => (p[1] === 'video' && /^\d+$/.test(p[2]) ? frame('TikTok', `https://www.tiktok.com/player/v1/${p[2]}`, 720) : null) },
  twitch: { hosts: ['twitch.tv'], make: (u, p) => (p[0] ? { ...frame('Twitch', `https://player.twitch.tv/?${p[0] === 'videos' ? 'video=' + enc(p[1] || '') : 'channel=' + enc(p[0])}&parent=${here().hostname}&autoplay=false`), ratio: 16 / 9 } : null) },
  maps: { hosts: ['google.com', 'maps.google.com', 'google.com.tw'], make(u, p) {
    if (p[0] !== 'maps' && !u.hostname.startsWith('maps.')) return null;
    if (p[1] === 'embed') return frame('Google 地圖', u.href, 380);
    const at = /@(-?[\d.]+),(-?[\d.]+)/.exec(u.pathname), i = p.indexOf('place'), q = i >= 0 ? decodeURIComponent(p[i + 1] || '').replace(/\+/g, ' ') : u.searchParams.get('q') || (at ? `${at[1]},${at[2]}` : '');
    return q ? frame('Google 地圖', `https://www.google.com/maps?q=${enc(q)}&output=embed`, 380) : null;
  } },
  docs: { hosts: ['docs.google.com', 'drive.google.com'], make(u, p) {
    const i = p.indexOf('d'), id = p[i + 1], kind = p[i - 1]; if (i < 1 || !id) return null;
    const name = { document: 'Google 文件', spreadsheets: 'Google 試算表', presentation: 'Google 簡報', forms: 'Google 表單', file: 'Google 雲端硬碟' }[kind]; if (!name) return null;
    return kind === 'forms' ? frame(name, `https://docs.google.com/forms/d/${id === 'e' ? 'e/' + enc(p[i + 2] || '') : enc(id)}/viewform?embedded=true`, 640) : { ...frame(name, `https://${u.hostname}/${kind}/d/${enc(id)}/${kind === 'presentation' ? 'embed' : 'preview'}`, 520), ...(kind === 'presentation' ? { ratio: 16 / 9 } : {}) };
  } },
  desmos: { hosts: ['desmos.com'], make: (u, p) => (p[0] === 'calculator' && p[1] ? frame('Desmos', `https://www.desmos.com/calculator/${enc(p[1])}?embed`, 420) : null) },
  geogebra: { hosts: ['geogebra.org'], make: (u, p) => (p[0] === 'm' && p[1] ? frame('GeoGebra', `https://www.geogebra.org/material/iframe/id/${enc(p[1])}`, 420) : null) }
};
const BY_HOST = new Map(Object.entries(SITES).flatMap(([site, s]) => s.hosts.map((h) => [h, [site, s]])));

export function embedOf(url) {
  let u; try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const hit = BY_HOST.get(u.hostname.replace(/^www\./, '')); if (!hit) return null;
  try { const made = hit[1].make(u, u.pathname.split('/').filter(Boolean)); return made ? { site: hit[0], at: () => made.src, ...made } : null; } catch { return null; }
}
export const isVideoUrl = (url) => !!embedOf(url)?.video || /\.(?:mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i.test(url);
