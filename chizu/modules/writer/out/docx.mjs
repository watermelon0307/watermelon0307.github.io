// 整本書的 Word 檔：fmt/docx 負責內容與樣式，這裡補上書才需要的：封面、目錄、每章換頁、段首空兩格、頁首、直排。
import { blocksToDocx } from '../../../fmt/docx.mjs';
import { unzip, zip, toText } from '../../../fmt/zip.mjs';
import { escapeXml } from '../../../fmt/chars.mjs';
import { joined } from './sections.mjs';

const run = (t, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r>`;
const PAGE = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
function toc(heads) {
  const line = (h, i) => { const open = i ? '' : '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>', shut = i === heads.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ''; return `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/><w:ind w:left="${(h.level - 1) * 420}"/></w:pPr>${open}<w:hyperlink w:anchor="${h.mark}" w:history="1">${run(h.title)}</w:hyperlink>${shut}</w:p>`; };
  return `<w:p><w:pPr><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/></w:pPr>${run('目錄', '<w:b/><w:sz w:val="32"/>')}</w:p>${heads.map(line).join('')}${PAGE}`;
}
/** options：{ author, images, page、landscape、margin、footer（同 fmt/docx-write）, vertical, indent 段首空兩格, cover 封面頁, contents 目錄, breaks 每章換頁, header 頁首：true 是書名，也可以給字, now } */
export function bookDocx(book, sections, { author = '', images, page = 'A4', vertical = false, landscape = vertical, margin, footer, indent = true, cover = true, contents = true, breaks = true, header = true, now } = {}) {
  const title = book.title || '未命名', files = unzip(blocksToDocx({ title, blocks: joined(sections) }, { images, page, landscape, margin, footer, author, title, now })), order = Object.keys(files); let doc = toText(files['word/document.xml']);
  const heads = []; let first = true;
  doc = doc.replace(/<w:p><w:pPr><w:pStyle w:val="Heading([12])"\/>([\s\S]*?)<\/w:p>/g, (m, level, rest) => {
    const text = [...rest.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join(''), mark = `_ch${heads.length + 1}`; heads.push({ level: +level, mark, title: text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&') });
    const turn = breaks && +level <= (sections.some((s) => s.level === 0) ? 2 : 1) && !(first && (cover || contents)); first = false;
    const at = rest.indexOf('</w:pPr>') + 8; return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/>${turn ? '<w:pageBreakBefore/>' : ''}${rest.slice(0, at)}<w:bookmarkStart w:id="${9000 + heads.length}" w:name="${mark}"/>${rest.slice(at)}<w:bookmarkEnd w:id="${9000 + heads.length}"/></w:p>`;
  });
  if (indent) doc = doc.replace(/<w:p>(?=<w:r>)/g, '<w:p><w:pPr><w:ind w:firstLineChars="200" w:firstLine="480"/></w:pPr>');
  const front = `${author ? `<w:p><w:pPr><w:spacing w:before="240"/><w:jc w:val="center"/></w:pPr>${run(author, '<w:sz w:val="28"/>')}</w:p>` : ''}${cover ? PAGE : ''}${contents && heads.length > 1 ? toc(heads) : ''}`;
  doc = doc.replace(/(<w:body><w:p><w:pPr><w:pStyle w:val="Title"\/>)([\s\S]*?<\/w:p>)/, (m, a, b) => `${a}${cover ? '<w:spacing w:before="4200" w:after="240"/>' : ''}${b}${front}`);
  if (header) {
    doc = doc.replace(/<w:sectPr>/, '<w:sectPr><w:headerReference w:type="default" r:id="rIdHead"/>').replace(/<\/w:sectPr>/, `${cover ? '<w:titlePg/>' : ''}</w:sectPr>`);
    files['word/header1.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${run(header === true ? title : header, '<w:color w:val="7A7065"/><w:sz w:val="18"/>')}</w:p></w:hdr>`;
    files['word/_rels/document.xml.rels'] = toText(files['word/_rels/document.xml.rels']).replace('</Relationships>', '<Relationship Id="rIdHead" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>');
    files['[Content_Types].xml'] = toText(files['[Content_Types].xml']).replace('</Types>', '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>');
  }
  // 直排：文字由上往下、由右往左
  if (vertical) doc = doc.replace(/<\/w:sectPr>/, '<w:textDirection w:val="tbRl"/></w:sectPr>');
  files['word/document.xml'] = doc;
  return zip(Object.fromEntries([...order, 'word/header1.xml'].filter((n) => files[n]).map((n) => [n, files[n]])), { now });
}
