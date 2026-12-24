// .docx 裡固定的部分：樣式、編號、設定、頁尾。
// 樣式用 Word 內建的名稱（Heading 1、Quote…），使用者在 Word 裡換佈景、產生目錄都能正常用。
import { SIZES, sizeStyle } from './letters.mjs';
import { escapeXml } from './chars.mjs';

export const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"';
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const STEP = 420;                              // 一層縮排（twip）
const INK = '443B32', SOFT = '6A5F54', LINE = 'DBD5C9', PAPER = 'F8F3E9', ACCENT = 'E9AF63';
export const TONE = { note: ['A3C8DE', 'E8F2F8'], tip: ['B4CB95', 'EDF4E4'], warn: ['E9AF63', 'FFF1D6'], idea: ['B8A7D9', 'F3EFF9'], quote: ['A8988A', 'F1ECE6'] };

const para = (id, name, { based = 'Normal', next, pPr = '', rPr = '', link = '' } = {}) => `<w:style w:type="paragraph"${/^Chizu/.test(id) ? ' w:customStyle="1"' : ''} w:styleId="${id}"><w:name w:val="${name}"/>${based ? `<w:basedOn w:val="${based}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}${link}<w:qFormat/>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}</w:style>`;
const border = (side, size, space, color) => `<w:${side} w:val="single" w:sz="${size}" w:space="${space}" w:color="${color}"/>`;
const box = (color, space = 6) => `<w:pBdr>${['top', 'left', 'bottom', 'right'].map((s) => border(s, 4, space, color)).join('')}</w:pBdr>`;
const mono = (font) => `<w:rFonts w:ascii="Consolas" w:eastAsia="${font}" w:hAnsi="Consolas" w:cs="Consolas"/>`;

/** 內文與各層標題的大小，單位是半點 */
export const TEXT_SIZE = 23, HEAD_SIZES = [36, 30, 26, 24, 23, 23];
export function stylesXml({ latin, cjk }) {
  const L = escapeXml(latin), C = escapeXml(cjk), size = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${L}" w:eastAsia="${C}" w:hAnsi="${L}" w:cs="${L}"/><w:color w:val="${INK}"/><w:kern w:val="2"/>${size(TEXT_SIZE)}<w:lang w:val="en-US" w:eastAsia="zh-TW" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style>
${para('Title', 'Title', { next: 'Normal', pPr: `<w:pBdr>${border('bottom', 6, 8, LINE)}</w:pBdr><w:spacing w:after="240" w:line="264" w:lineRule="auto"/>`, rPr: `<w:b/><w:bCs/>${size(48)}` })}
${para('Subtitle', 'Subtitle', { next: 'Normal', pPr: '<w:spacing w:after="280"/>', rPr: `<w:color w:val="${SOFT}"/>${size(20)}` })}
${HEAD_SIZES.map((h, i) => para('Heading' + (i + 1), 'heading ' + (i + 1), { next: 'Normal', pPr: `<w:keepNext/><w:keepLines/><w:spacing w:before="${i < 2 ? 360 : 280}" w:after="${i < 2 ? 140 : 100}" w:line="276" w:lineRule="auto"/><w:outlineLvl w:val="${i}"/>`, rPr: `<w:b/><w:bCs/>${i > 3 ? `<w:color w:val="${SOFT}"/>` : ''}${size(h)}` })).join('\n')}
${para('ListParagraph', 'List Paragraph', { pPr: '<w:spacing w:after="60"/>' })}
${para('ChizuToggle', 'Chizu Toggle', { rPr: '<w:b/><w:bCs/>' })}
${para('Quote', 'Quote', { pPr: `<w:pBdr>${border('left', 24, 12, ACCENT)}</w:pBdr><w:ind w:left="300"/>`, rPr: `<w:color w:val="${SOFT}"/>` })}
${para('ChizuCode', 'Source Code', { pPr: `<w:keepLines/>${box(LINE)}<w:shd w:val="clear" w:color="auto" w:fill="${PAPER}"/><w:spacing w:before="120" w:after="200" w:line="260" w:lineRule="auto"/><w:ind w:left="140" w:right="140"/>`, rPr: `${mono(C)}<w:noProof/>${size(19)}` })}
${para('ChizuTerminal', 'Chizu Terminal', { based: 'ChizuCode', pPr: `${box('3B332B')}<w:shd w:val="clear" w:color="auto" w:fill="3B332B"/>`, rPr: '<w:color w:val="FFFAF0"/>' })}
${para('Caption', 'caption', { next: 'Normal', pPr: '<w:spacing w:before="60" w:after="220"/><w:jc w:val="center"/>', rPr: `<w:color w:val="${SOFT}"/>${size(19)}` })}
${para('ChizuRule', 'Chizu Rule', { next: 'Normal', pPr: `<w:pBdr>${border('bottom', 6, 1, LINE)}</w:pBdr><w:spacing w:before="120" w:after="240"/>` })}
${para('Footer', 'footer', { pPr: '<w:tabs><w:tab w:val="center" w:pos="4513"/><w:tab w:val="right" w:pos="9026"/></w:tabs><w:spacing w:after="0"/>', rPr: `<w:color w:val="${SOFT}"/>${size(18)}` })}
${para('FootnoteText', 'footnote text', { pPr: '<w:spacing w:after="40" w:line="264" w:lineRule="auto"/>', rPr: size(18) })}
<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="72510E"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="character" w:customStyle="1" w:styleId="ChizuCodeText"><w:name w:val="Verbatim Char"/><w:qFormat/><w:rPr>${mono(C)}<w:noProof/>${size(21)}<w:shd w:val="clear" w:color="auto" w:fill="${PAPER}"/></w:rPr></w:style>
${Object.keys(SIZES).map((k) => `<w:style w:type="character" w:customStyle="1" w:styleId="${sizeStyle(k)}"><w:name w:val="Chizu Size ${k.toUpperCase()}"/><w:semiHidden/></w:style>`).join('')}
<w:style w:type="character" w:customStyle="1" w:styleId="ChizuTag"><w:name w:val="Chizu Tag"/><w:rPr><w:color w:val="72510E"/></w:rPr></w:style>
<w:style w:type="character" w:customStyle="1" w:styleId="ChizuDue"><w:name w:val="Chizu Due"/><w:rPr><w:color w:val="746859"/>${size(20)}</w:rPr></w:style>
<w:style w:type="character" w:customStyle="1" w:styleId="ChizuKey"><w:name w:val="Chizu Key"/><w:rPr>${mono(C)}<w:noProof/>${size(19)}<w:bdr w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/></w:rPr></w:style>
<w:style w:type="table" w:customStyle="1" w:styleId="ChizuTable"><w:name w:val="Chizu Table"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => border(s, 4, 0, LINE)).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:bCs/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${PAPER}"/></w:tcPr></w:tblStylePr></w:style>
<w:style w:type="table" w:customStyle="1" w:styleId="ChizuColumns"><w:name w:val="Chizu Columns"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="216" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
${Object.entries(TONE).map(([t, [c, bg]]) => `<w:style w:type="table" w:customStyle="1" w:styleId="ChizuCallout${t[0].toUpperCase() + t.slice(1)}"><w:name w:val="Chizu Callout ${t}"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${border('left', 36, 0, c)}</w:tblBorders><w:tblCellMar><w:top w:w="140" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${bg}"/></w:tcPr></w:style>`).join('\n')}
</w:styles>`;
}

const BULLETS = ['•', '◦', '▪'];
// 編號定義：1＝圓點、2＝數字；每一串有編號的清單各用一個 w:num，才不會接著上一串往下數
export function numberingXml(lists) {
  const lvl = (i, fmt, text, extra = '') => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${STEP * (i + 1)}" w:hanging="${STEP}"/></w:pPr>${extra}</w:lvl>`, nine = (fn) => Array.from({ length: 9 }, (_, i) => fn(i)).join('');
  return `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${nine((i) => lvl(i, 'bullet', BULLETS[i % 3], `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:hint="default"/><w:color w:val="${ACCENT}"/></w:rPr>`))}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="multilevel"/>${nine((i) => lvl(i, 'decimal', `%${i + 1}.`))}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${lists.map((l) => `<w:num w:numId="${l.id}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="${l.level}"><w:startOverride w:val="${l.start}"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
}
export const settingsXml = () => `${HEAD}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="${STEP}"/><w:characterSpacingControl w:val="compressPunctuation"/><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-US" w:eastAsia="zh-TW"/></w:settings>`;
export const footnotesXml = (notes) => `${HEAD}<w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${notes.map((n, i) => `<w:footnote w:id="${i + 1}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>${n}</w:p></w:footnote>`).join('')}</w:footnotes>`;
const field = (code) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
// 只有字或只有頁碼就置中；兩樣都有，字靠左、頁碼靠右
export function footerXml({ text = '', num = true, width = 9026 } = {}) {
  const say = text ? `<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>` : '', no = num ? `${field('PAGE')}<w:r><w:t xml:space="preserve"> / </w:t></w:r>${field('NUMPAGES')}` : '', both = say && no;
  return `${HEAD}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/>${both ? `<w:tabs><w:tab w:val="clear" w:pos="4513"/><w:tab w:val="clear" w:pos="9026"/><w:tab w:val="right" w:pos="${width}"/></w:tabs>` : '<w:jc w:val="center"/>'}</w:pPr>${say}${both ? '<w:r><w:tab/></w:r>' : ''}${no}</w:p></w:ftr>`;
}

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
export const relsXml = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((r) => `<Relationship Id="${r.id}" Type="${/^http/.test(r.type) ? r.type : REL + r.type}" Target="${escapeXml(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
export const rootRels = () => relsXml([{ id: 'rId1', type: 'officeDocument', target: 'word/document.xml' }, { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' }, { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' }]);
export function typesXml(exts) {
  const main = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', mime = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', tiff: 'image/tiff', emf: 'image/x-emf', wmf: 'image/x-wmf' };
  return `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...exts].map((e) => `<Default Extension="${e}" ContentType="${mime[e]}"/>`).join('')}${[['document', 'document.main'], ['styles', 'styles'], ['numbering', 'numbering'], ['settings', 'settings'], ['footnotes', 'footnotes'], ['footer1', 'footer']].map(([n, t]) => `<Override PartName="/word/${n}.xml" ContentType="${main}${t}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
}
export function coreXml({ title, author, tags, now }) {
  const at = now === undefined ? '' : new Date(now).toISOString().replace(/\.\d+Z$/, 'Z'), when = (tag) => (at ? `<dcterms:${tag} xsi:type="dcterms:W3CDTF">${at}</dcterms:${tag}>` : '');
  return `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(title)}</dc:title>${author ? `<dc:creator>${escapeXml(author)}</dc:creator>` : ''}${tags?.length ? `<cp:keywords>${escapeXml(tags.join(', '))}</cp:keywords>` : ''}${when('created')}${when('modified')}</cp:coreProperties>`;
}
export const appXml = () => `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>CHIZU</Application></Properties>`;
