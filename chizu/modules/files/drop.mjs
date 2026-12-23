// 拖進來、貼上。拖的是資料夾就一層一層打開，裡面的檔案都收。
import { useState, useEffect } from '../../core/lib.mjs';
import { useLatest, inField } from '../../core/ui.mjs';

async function filesFrom(dt) {
  const roots = [...(dt.items || [])].map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() : null)).filter(Boolean), flat = [...dt.files]; if (!roots.some((r) => r.isDirectory)) return flat; const out = [];
  const walk = async (en) => { if (/^\./.test(en.name)) return; if (en.isFile) { out.push(await new Promise((ok, no) => en.file(ok, no))); return; } const rd = en.createReader(); for (;;) { const l = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!l.length) break; for (const x of l) await walk(x); } };
  for (const r of roots) await walk(r).catch(() => {}); return out;
}
/** 回傳現在是不是正拖著檔案在上面 */
export function useFilesIn(ref, onFiles) {
  const f = useLatest(onFiles), [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined; let n = 0; const ok = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const on = { dragenter: (e) => { if (ok(e)) { e.preventDefault(); n++; setOver(true); } }, dragover: (e) => { if (ok(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }, dragleave: () => { if (--n <= 0) { n = 0; setOver(false); } }, drop: async (e) => { if (!ok(e)) return; e.preventDefault(); e.stopPropagation(); n = 0; setOver(false); const l = await filesFrom(e.dataTransfer); if (l.length) f.current(l); } };
    const paste = (e) => { if (inField(e.target)) return; const l = [...(e.clipboardData?.files || [])]; if (l.length) { e.preventDefault(); f.current(l.map((x, i) => (/^image\.\w+$/.test(x.name) ? new File([x], `貼上的圖片${i ? ' ' + (i + 1) : ''}.${x.name.split('.').pop()}`, { type: x.type }) : x))); } };
    for (const [k, h] of Object.entries(on)) el.addEventListener(k, h); addEventListener('paste', paste); return () => { for (const [k, h] of Object.entries(on)) el.removeEventListener(k, h); removeEventListener('paste', paste); };
  }, []);
  return over;
}
