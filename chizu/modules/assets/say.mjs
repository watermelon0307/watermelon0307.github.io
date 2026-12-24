// 素材箱聽得懂的說法：「找 psd 的素材」「素材箱裡有哪些 GLB」。只提到格式、沒提到素材時，要真的有那種格式才接。
import { assets, formatOf } from './data.mjs';

const EXT = 'psd|psb|png|jpe?g|webp|gif|svg|ai|eps|tiff?|glb|gltf|obj|stl|fbx|blend|vrm|pmx|usdz|ttf|otf|woff2?|mp3|wav|ogg|flac|mp4|mov|webm|abr|ase|aco|gpl|pdf|zip', ONE = new RegExp(`(?:^|[^a-z0-9])\\.?(${EXT})(?![a-z0-9])`, 'i');
export function find(text) {
  const t = text.trim().replace(/[。！!？?]+$/, ''), m = ONE.exec(t); if (!m || t.length > 40 || !/找|列出|看|有哪些|有什麼|有沒有|哪些|篩|只留|打開/.test(t) || /轉成|轉檔|存成|匯出|變成|合併|壓縮|改成/.test(t)) return null;
  const format = m[1].toLowerCase(), near = /素材|美術|模型|皮套/.test(t); return near || assets.all().some((a) => formatOf(a) === formatOf({ files: [{ name: 'x.' + format }] })) ? { score: near ? 0.93 : 0.8, args: { format } } : null;
}
