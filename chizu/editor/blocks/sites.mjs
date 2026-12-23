// 常見網站怎麼嵌進來。純函式。只在使用者按下去之後才會連到那個網站，平常只顯示卡片（不追蹤、不慢）。
const SAFE = 'allow-scripts allow-same-origin allow-popups allow-forms allow-presentation';
const BRAND = new Set(['youtube', 'spotify', 'bilibili', 'figma', 'google-drive', 'apple']), S = (icon, src, more = {}) => ({ icon: BRAND.has(icon) ? 'globe' : icon, brand: BRAND.has(icon) ? icon : undefined, src, sandbox: SAFE, ...more });
// 沒有專門規則的網站：認得出來就放它的標誌
const HOSTS = [[/(^|\.)github\.com$/, 'github'], [/(^|\.)gitlab\.com$/, 'gitlab'], [/(^|\.)notion\.(so|site)$/, 'notion'], [/(^|\.)discord\.(com|gg)$/, 'discord'], [/(^|\.)pinterest\./, 'pinterest'], [/(^|\.)trello\.com$/, 'trello'], [/(^|\.)(x|twitter)\.com$/, 'x'], [/(^|\.)dropbox\.com$/, 'dropbox'], [/(^|\.)huggingface\.co$/, 'huggingface'], [/^calendar\.google\.com$/, 'google-calendar'], [/^mail\.google\.com$/, 'gmail'], [/(^|\.)google\.com$/, 'google'], [/(^|\.)steampowered\.com$/, 'steam']];
const RULES = [
  [/^https?:\/\/(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)([\w-]{6,})/, (m, u) => S('youtube', `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1${start(u)}`, { ratio: /shorts\//.test(u) ? '9/16' : '16/9', play: true, name: 'YouTube 影片' })],
  [/^https?:\/\/youtu\.be\/([\w-]{6,})/, (m, u) => S('youtube', `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1${start(u)}`, { ratio: '16/9', play: true, name: 'YouTube 影片' })],
  [/^https?:\/\/(?:www\.)?youtube\.com\/playlist\?(?:.*&)?list=([\w-]+)/, (m) => S('youtube', `https://www.youtube-nocookie.com/embed/videoseries?list=${m[1]}`, { ratio: '16/9', play: true, name: 'YouTube 播放清單' })],
  [/^https?:\/\/(?:www\.)?vimeo\.com\/(?:.*\/)?(\d+)/, (m) => S('video', `https://player.vimeo.com/video/${m[1]}`, { ratio: '16/9', play: true, name: 'Vimeo 影片' })],
  [/^https?:\/\/open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist|episode|show|artist)\/(\w+)/, (m) => S('spotify', `https://open.spotify.com/embed/${m[1]}/${m[2]}`, { h: m[1] === 'track' || m[1] === 'episode' ? 152 : 352, play: true, name: 'Spotify ' + { track: '歌曲', album: '專輯', playlist: '歌單', episode: '單集', show: '節目', artist: '歌手' }[m[1]] })],
  [/^https?:\/\/(?:music|podcasts)\.apple\.com\//, (m, u) => S('apple', u.replace('://music.', '://embed.music.').replace('://podcasts.', '://embed.podcasts.'), { h: 175, play: true, name: /podcasts/.test(u) ? 'Podcast' : 'Apple Music' })],
  [/^https?:\/\/soundcloud\.com\//, (m, u) => S('music', 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(u), { h: 166, play: true, name: 'SoundCloud' })],
  [/^https?:\/\/(?:www\.)?bilibili\.com\/video\/(BV\w+)/, (m) => S('bilibili', `https://player.bilibili.com/player.html?bvid=${m[1]}&autoplay=0`, { ratio: '16/9', play: true, name: 'bilibili 影片' })],
  [/^https?:\/\/(?:www\.)?loom\.com\/share\/(\w+)/, (m) => S('video', `https://www.loom.com/embed/${m[1]}`, { ratio: '16/9', play: true, name: 'Loom 影片' })],
  [/^https?:\/\/(?:www\.)?figma\.com\/(?:file|design|proto|board)\//, (m, u) => S('figma', 'https://www.figma.com/embed?embed_host=share&url=' + encodeURIComponent(u), { name: 'Figma 檔案' })],
  [/^https?:\/\/codepen\.io\/([\w-]+)\/(?:pen|full|details)\/(\w+)/, (m) => S('code', `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result`, { name: 'CodePen' })],
  [/^https?:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]+)/, (m) => S({ document: 'file-text', spreadsheets: 'file-spreadsheet', presentation: 'presentation' }[m[1]], `https://docs.google.com/${m[1]}/d/${m[2]}/preview`, { name: { document: 'Google 文件', spreadsheets: 'Google 試算表', presentation: 'Google 簡報' }[m[1]] })],
  [/^https?:\/\/docs\.google\.com\/forms\/d\/e\/([\w-]+)/, (m) => S('clipboard-list', `https://docs.google.com/forms/d/e/${m[1]}/viewform?embedded=true`, { name: 'Google 表單' })],
  [/^https?:\/\/drive\.google\.com\/file\/d\/([\w-]+)/, (m) => S('google-drive', `https://drive.google.com/file/d/${m[1]}/preview`, { name: 'Google 雲端硬碟檔案' })],
  [/^https?:\/\/(?:www\.)?google\.[a-z.]+\/maps\/(?:place|search)\/([^/@?]+)/, (m) => S('map-pin', `https://maps.google.com/maps?q=${m[1]}&output=embed`, { name: '地圖・' + clean(m[1]) })],
  [/^https?:\/\/(?:www\.)?google\.[a-z.]+\/maps.*?@(-?[\d.]+),(-?[\d.]+),([\d.]+)z/, (m) => S('map-pin', `https://maps.google.com/maps?q=${m[1]},${m[2]}&z=${Math.round(m[3])}&output=embed`, { name: 'Google 地圖' })]
];
const clean = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
function start(u) { const m = /[?&](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)s?(?:&|$)/.exec(u); return m ? '&start=' + ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + +m[3]) : ''; }
export function embedOf(url) {
  for (const [re, f] of RULES) { const m = re.exec(url || ''); if (m) return f(m, url); }
  let mine = false; try { mine = typeof location !== 'undefined' && new URL(url).origin === location.origin; } catch { /* 壞網址 */ }
  let brand; try { const h = new URL(url).hostname; brand = HOSTS.find(([re]) => re.test(h))?.[1]; } catch { /* 壞網址 */ }
  return { icon: 'globe', brand, src: url, sandbox: mine ? 'allow-scripts allow-forms allow-popups' : SAFE };                 // 自己網站的頁面不給 same-origin，不然關不住
}
// 沒寫標題時從網址猜一個看得懂的：最後一段路徑，或網站名稱
export function siteName(url) {
  const hit = embedOf(url); if (hit.name) return hit.name;
  try { const u = new URL(url), host = u.hostname.replace(/^www\./, ''), last = clean(u.pathname.split('/').filter(Boolean).pop() || '').replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim(); return last && !/^[\da-f ]{8,}$/i.test(last) && last.length > 2 && !/^\d+$/.test(last) ? last.slice(0, 60) : host; } catch { return url; }
}
