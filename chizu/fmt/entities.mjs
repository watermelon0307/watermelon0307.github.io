// HTML 實體（&amp; &#20320;）解碼。收 HTML 4 全部與 HTML 5 常用的；不認得的原樣留著。

const LATIN1 = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ');
const GREEK_UPPER = 'Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho - Sigma Tau Upsilon Phi Chi Psi Omega'.split(' ');
const GREEK_LOWER = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega'.split(' ');
const OTHERS = 'amp38 lt60 gt62 quot34 apos39 AMP38 LT60 GT62 QUOT34 COPY169 REG174 Tab9 NewLine10 excl33 num35 dollar36 percnt37 lpar40 rpar41 ast42 midast42 plus43 comma44 period46 sol47 colon58 semi59 equals61 quest63 commat64 lsqb91 lbrack91 bsol92 rsqb93 rbrack93 Hat94 lowbar95 UnderBar95 grave96 lcub123 lbrace123 verbar124 vert124 VerticalLine124 rcub125 rbrace125 NonBreakingSpace160 centerdot183 CenterDot183 pm177 PlusMinus177 div247 OElig338 oelig339 Scaron352 scaron353 Yuml376 fnof402 caron711 circ710 breve728 dot729 ring730 tilde732 thetasym977 upsih978 straightphi981 piv982 varpi982 epsi949 epsiv1013 varepsilon1013 ohm937 ensp8194 emsp8195 emsp138196 emsp148197 numsp8199 puncsp8200 thinsp8201 ThinSpace8201 hairsp8202 ZeroWidthSpace8203 zwnj8204 zwj8205 lrm8206 rlm8207 hyphen8208 dash8208 ndash8211 mdash8212 horbar8213 Vert8214 lsquo8216 rsquo8217 sbquo8218 ldquo8220 rdquo8221 bdquo8222 dagger8224 Dagger8225 bull8226 bullet8226 nldr8229 hellip8230 mldr8230 permil8240 pertenk8241 prime8242 Prime8243 lsaquo8249 rsaquo8250 oline8254 frasl8260 euro8364 image8465 weierp8472 real8476 numero8470 copysr8471 trade8482 alefsym8501 larr8592 uarr8593 rarr8594 darr8595 harr8596 varr8597 LeftArrow8592 RightArrow8594 rightarrow8594 leftarrow8592 crarr8629 lArr8656 uArr8657 rArr8658 dArr8659 hArr8660 Rightarrow8658 Leftarrow8656 iff8660 map8614 forall8704 part8706 exist8707 empty8709 emptyset8709 nabla8711 isin8712 in8712 notin8713 ni8715 prod8719 sum8721 minus8722 setminus8726 lowast8727 radic8730 Sqrt8730 prop8733 infin8734 ang8736 angle8736 mid8739 parallel8741 and8743 wedge8743 or8744 vee8744 cap8745 cup8746 int8747 oint8750 there48756 therefore8756 because8757 sim8764 cong8773 asymp8776 approx8776 ne8800 equiv8801 le8804 leq8804 ge8805 geq8805 ll8810 gg8811 sub8834 subset8834 sup8835 supset8835 nsub8836 sube8838 subseteq8838 supe8839 supseteq8839 oplus8853 otimes8855 perp8869 bot8869 top8868 sdot8901 lceil8968 rceil8969 lfloor8970 rfloor8971 lang10216 rang10217 langle10216 rangle10217 square9633 squ9633 squf9642 blacksquare9642 rtri9657 rtrif9656 utri9653 utrif9652 dtri9663 dtrif9662 ltri9667 ltrif9666 loz9674 cir9675 star9734 starf9733 bigstar9733 phone9742 female9792 male9794 spades9824 clubs9827 hearts9829 diams9830 sung9834 flat9837 natural9838 sharp9839 check10003 checkmark10003 cross10007 malt10016 sext10038 ffilig64259 fflig64256 filig64257 fllig64258 inodot305 hstrok295 lstrok322 Lstrok321 dstrok273 Dstrok272 scedil351 Scedil350 gbreve287 Gbreve286 Idot304 cacute263 Cacute262 ccaron269 Ccaron268 zcaron382 Zcaron381 zacute378 zdot380 sacute347 nacute324 eogon281 aogon261 ecaron283 rcaron345 uring367 amacr257 emacr275 imacr299 omacr333 umacr363 Amacr256 Emacr274 Imacr298 Omacr332 Umacr362';

const NAMED = new Map(), LEGACY = new Set(['amp', 'lt', 'gt', 'quot', 'AMP', 'LT', 'GT', 'QUOT', 'COPY', 'REG', ...LATIN1]);
LATIN1.forEach((n, i) => NAMED.set(n, String.fromCharCode(160 + i)));
GREEK_UPPER.forEach((n, i) => { if (n !== '-') NAMED.set(n, String.fromCharCode(913 + i)); });
GREEK_LOWER.forEach((n, i) => NAMED.set(n, String.fromCharCode(945 + i)));
// 名字後面直接接十進位碼；emsp13、emsp14、there4 自己帶數字，另外處理
for (const item of OTHERS.split(' ')) { const m = /^(emsp1[34]|there4|[A-Za-z]+)(\d+)$/.exec(item); NAMED.set(m[1], String.fromCharCode(+m[2])); }

// 舊網頁把 Windows-1252 的位置當成字碼（&#146; 是右單引號），瀏覽器都會這樣還原
const CP1252 = [0x20AC, 0x81, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8D, 0x017D, 0x8F, 0x90, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x9D, 0x017E, 0x0178];
function fromCode(n) {
  if (!n || n > 0x10FFFF || (n >= 0xD800 && n <= 0xDFFF)) return '\uFFFD';
  return String.fromCodePoint(n >= 0x80 && n <= 0x9F ? CP1252[n - 0x80] : n);
}

// opts.html：照瀏覽器的寬鬆規則，舊的實體可以少分號（&nbsp 你好、&copy2026）
// opts.attr：屬性值裡少分號又接 = 或英數字的不解（網址 ?a=1&copy=2）
export function decodeEntities(s, { html = false, attr = false } = {}) {
  s = String(s ?? '');
  if (!s.includes('&')) return s;
  return s.replace(html ? /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*))(;?)/g : /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}))(;)/g, (all, dec, hex, name, semi, pos) => {
    if (dec || hex) return fromCode(parseInt(dec || hex, dec ? 10 : 16));
    if (semi) { if (NAMED.has(name)) return NAMED.get(name); if (!html) return all; }
    const after = s[pos + all.length] || '';
    for (let n = Math.min(name.length, 6); n >= 2; n--) {
      const head = name.slice(0, n);
      if (!LEGACY.has(head)) continue;
      const rest = name.slice(n);
      if (attr && (rest || after === '=') && !(semi && !rest)) return all;
      return NAMED.get(head) + rest + semi;
    }
    return all;
  });
}
