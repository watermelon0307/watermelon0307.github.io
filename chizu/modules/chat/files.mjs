import { parseDelimited } from '../../calc/csv.mjs';
import { compareVersions, versionText } from '../../text/versions.mjs';
import { summarize } from '../../text/summary.mjs';

export function statistics(text, delimiter) {
  const { rows } = parseDelimited(text, { delimiter });
  if (rows.length < 2) return '';
  const [head, ...data] = rows;
  const result = [`${data.length} 列 × ${head.length} 欄`];
  head.slice(0, 40).forEach((name, col) => {
    let n = 0, sum = 0, min = Infinity, max = -Infinity;
    for (const row of data) {
      const raw = row[col]?.trim();
      if (!raw || !/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) continue;
      const x = Number(raw.replaceAll(',', ''));
      if (!Number.isFinite(x)) continue;
      n++; sum += x; min = Math.min(min, x); max = Math.max(max, x);
    }
    if (n) result.push(`${name || col + 1} · ${n} 筆數值，合計 ${+sum.toFixed(6)}，平均 ${+(sum/n).toFixed(4)}，範圍 ${min}–${max}`);
  });
  return result.join('\n');
}

export async function readFile(file, consent = async () => false, canSend, signal) {
  const name = file.name || '附件', ext = name.split('.').pop().toLowerCase();
  if (file.size > 25 * 1024 * 1024) throw new Error('附件超過 25 MB，請先分段。');
  let text = '', stats = '';
  if (ext === 'pdf') {
    const {pdfText}=await import('../../connect/pdf-read.mjs');
    text=await pdfText(file,{numbered:true});
  } else if (ext === 'pptx') {
    const {pptxToText}=await import('../../fmt/pptx-read.mjs');
    text=pptxToText(new Uint8Array(await file.arrayBuffer()));
  } else if (ext === 'docx') {
    const { docxToBlocks } = await import('../../fmt/docx-read.mjs');
    const { blocksToMd } = await import('../../fmt/md-write.mjs');
    text = blocksToMd(docxToBlocks(new Uint8Array(await file.arrayBuffer())), { frontmatter: false });
  } else if (ext === 'xlsx') {
    const { Book, fromXLSX, toCSV } = await import('../../calc/sheet.mjs');
    const book = new Book(fromXLSX(new Uint8Array(await file.arrayBuffer())), { now: new Date().toISOString() });
    for (const s of book.sheets.filter(s => !s.hidden)) {
      const csv = toCSV(s, { visible: true, bom: false, as: 'value' });
      stats += `\n${s.name}\n${statistics(csv, ',')}\n`;
      text += (text?'\n':'')+`[${s.name}]\n${csv}`;
    }
  } else if (file.type.startsWith('audio/') || /^(mp3|wav|aac|ogg|m4a|flac|opus)$/.test(ext)) {
    const { transcribe } = await import('../../ai/audio.mjs');
    const result = await transcribe(file,{consent,canSend,signal});
    if (!result) return null;
    text = result.lines.map(l => `[${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2,'0')}] ${l.text}`).join('\n');
  } else if (/^(html?|xhtml)$/.test(ext)) {
    const { extractArticle } = await import('../../fmt/readable.mjs');
    text = extractArticle(await file.text()).text;
  } else if (/^(txt|md|markdown|csv|tsv|srt|vtt|json|js|mjs|css|py|ts|java|cpp|xml|log|yaml|yml)$/.test(ext) || file.type.startsWith('text/')) {
    text = await file.text();
    if (ext === 'csv' || ext === 'tsv') stats = statistics(text, ext === 'tsv' ? '\t' : null);
  } else throw new Error('讀不到這個格式，請改用文字、字幕或截圖。');
  if (!text.trim()) throw new Error('沒有讀到文字，請改附清晰的截圖。');
  if (text.length > 500000) throw new Error('文字超過 50 萬字，請先分段。');
  return { name, text, stats: stats.trim() };
}

export function localReport(files, query = '') {
  if (files.length === 2 && /比較|比较|比對|比对|差異|差异|對比|对比|不同處|不同处|\b(?:compare|diff|differences?)\b/i.test(query)) {
    const [a,b]=files;
    return versionText(compareVersions(a.text,b.text),[a.name,b.name]);
  }
  const report = files.map(f => {
    const summary = f.stats || summarize(f.text.slice(0, 50000), { mode: 'short' }).text || f.text.slice(0, 600);
    return `**${f.name}**\n\n${summary}${!f.stats && f.text.length > 50000 ? '\n（僅整理前 5 萬字）' : ''}`;
  });
  return '本機整理\n\n' + report.join('\n\n');
}
