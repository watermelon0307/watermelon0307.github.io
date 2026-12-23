// 衣服的畫法：沒有照片的衣服照它的顏色畫一件，有照片的用照片。
import { html } from '../../core/lib.mjs';
import { Img, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const F = 'var(--f)', D = 'var(--d)', L = 'var(--l)';
const ln = (d, c = D, w = 1.8) => html`<path d=${d} fill="none" stroke=${c} stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" />`;
const SLEEVES = 'L81 20C88 40 91 61 93 81L81 85L71 50V97A3 3 0 0 1 68 100H32A3 3 0 0 1 29 97V50L19 85L7 81C9 61 12 40 19 20Z';
const dot = (x, y) => html`<circle cx=${x} cy=${y} r="1.5" fill=${D} />`;
const ART = {
  tee: () => html`<path d="M35 13C41 20 59 20 65 13L89 25L81 46L71 42V97A3 3 0 0 1 68 100H32A3 3 0 0 1 29 97V42L19 46L11 25Z" fill=${F} />${ln('M35 13C40 25 60 25 65 13', D, 3)}${ln('M71 42L70 31M29 42L30 31')}`,
  polo: () => html`<path d="M36 14L50 20L64 14L89 25L81 46L71 42V97A3 3 0 0 1 68 100H32A3 3 0 0 1 29 97V42L19 46L11 25Z" fill=${F} /><path d="M36 14L50 22L43 31L32 18ZM64 14L50 22L57 31L68 18Z" fill=${L} />${ln('M50 22V44')}${dot(50, 34)}${ln('M71 42L70 31M29 42L30 31')}`,
  shirt: () => html`<path d=${'M36 12L50 20L64 12' + SLEEVES} fill=${F} /><path d="M36 12L50 22L42 33L31 15ZM64 12L50 22L58 33L69 15Z" fill=${L} />${ln('M50 24V99M71 50L70 34M29 50L30 34')}${dot(50, 42)}${dot(50, 58)}${dot(50, 74)}${dot(50, 89)}`,
  tank: () => html`<path d="M33 10C33 26 30 32 27 38V97A3 3 0 0 0 30 100H70A3 3 0 0 0 73 97V38C70 32 67 26 67 10H59C59 27 41 27 41 10Z" fill=${F} />${ln('M41 10C41 27 59 27 59 10M33 10C33 26 30 32 27 38M67 10C67 26 70 32 73 38')}`,
  sweater: () => html`<path d=${'M36 13C41 19 59 19 64 13' + SLEEVES} fill=${F} />${ln('M36 13C41 23 59 23 64 13', D, 4.500)}<path d="M29 91H71V97A3 3 0 0 1 68 100H32A3 3 0 0 1 29 97Z" fill=${D} />${ln('M71 50L70 34M29 50L30 34M9 74L21 78M91 74L79 78')}${ln('M42 34V86M50 34V86M58 34V86', L, 1.500)}`,
  hoodie: () => html`<path d=${'M36 16C41 22 59 22 64 16' + SLEEVES} fill=${F} /><path d="M31 19C29 1 71 1 69 19C63 31 37 31 31 19Z" fill=${D} /><path d="M39 17C40 9 60 9 61 17C58 23 42 23 39 17Z" fill=${L} />${ln('M46 25V42M54 25V40', L, 2)}<path d="M36 68H64L68 84H32Z" fill=${D} opacity=".55" />${ln('M71 50L70 34M29 50L30 34')}`,
  pants: () => html`<path d="M28 7H72L79 103H57L50 38L43 103H21Z" fill=${F} /><path d="M28 7H72L72.600 15H27.400Z" fill=${D} />${ln('M50 15V38M36 17L31 100M64 17L69 100')}`,
  jeans: () => html`<path d="M28 7H72L79 103H57L50 38L43 103H21Z" fill=${F} /><path d="M28 7H72L72.600 15H27.400Z" fill=${D} />${ln('M50 15V38M29 17C31 25 37 26 41 16M71 17C69 25 63 26 59 16', L, 1.800)}${ln('M22 97H44M56 97H78', L, 1.800)}${dot(50, 11)}`,
  sweats: () => html`<path d="M29 7H71L75 94L70 103H60L50 40L40 103H30L25 94Z" fill=${F} /><path d="M29 7H71L71.500 15H28.500ZM25.500 95H42L40 103H30ZM58 95H74.500L70 103H60Z" fill=${D} />${ln('M46 14V27M54 14V25', L, 2)}`,
  shorts: () => html`<path d="M27 26H73L84 78H56L50 54L44 78H16Z" fill=${F} /><path d="M27 26H73L75 34H25Z" fill=${D} />${ln('M50 34V54M19 72H43M57 72H81')}`,
  skirt: () => html`<path d="M34 24H66L87 84C64 92 36 92 13 84Z" fill=${F} /><path d="M34 24H66L68.500 32H31.500Z" fill=${D} />${ln('M41 34L31 86M50 34V89M59 34L69 86')}`,
  maxi: () => html`<path d="M34 7H66L85 99C62 106 38 106 15 99Z" fill=${F} /><path d="M34 7H66L67.700 15H32.300Z" fill=${D} />${ln('M42 17L34 101M50 17V103M58 17L66 101')}`,
  dress: () => html`<path d="M36 7C40 17 60 17 64 7L76 13C75 26 69 35 67 46L88 99C64 107 36 107 12 99L33 46C31 35 25 26 24 13Z" fill=${F} />${ln('M36 7C40 18 60 18 64 7', D, 2.600)}<path d="M33 45H67L69 51H31Z" fill=${D} />${ln('M42 54L36 101M58 54L64 101')}`,
  jacket: () => html`<path d="M36 11L50 18L64 11L81 19C88 38 91 58 93 76L81 80L72 50V88H28V50L19 80L7 76C9 58 12 38 19 19Z" fill=${F} /><path d="M36 11L50 21L64 11L60 7H40Z" fill=${D} /><path d="M28 81H72V88H28Z" fill=${D} />${ln('M50 20V88', L, 2.400)}${ln('M34 62L43 60M66 62L57 60M72 50L71 34M28 50L29 34')}`,
  blazer: () => html`<path d="M35 10L50 45L65 10L82 18C89 40 91 62 93 82L81 86L72 52L74 98H26L28 52L19 86L7 82C9 62 11 40 18 18Z" fill=${F} /><path d="M35 10L50 45L65 10L58 8H42Z" fill="#fbf7ef" /><path d="M35 10L50 47L38 40L41 33L30 29ZM65 10L50 47L62 40L59 33L70 29Z" fill=${D} />${ln('M50 47V98M31 70H42M58 70H69')}${dot(54, 58)}${dot(54, 72)}`,
  cardigan: () => html`<path d="M37 10L50 48L63 10L81 19C88 40 91 61 93 81L81 85L72 52V96H28V52L19 85L7 81C9 61 12 40 19 19Z" fill=${F} />${ln('M37 10L50 48V96M63 10L50 48', D, 3.600)}<path d="M28 90H72V96H28Z" fill=${D} />${dot(55, 58)}${dot(55, 70)}${dot(55, 82)}`,
  coat: () => html`<path d="M35 7L50 34L65 7L82 15C89 38 91 60 93 78L81 82L74 50L79 106H21L26 50L19 82L7 78C9 60 11 38 18 15Z" fill=${F} /><path d="M35 7L50 34L38 36L28 13ZM65 7L50 34L62 36L72 13Z" fill=${D} />${ln('M50 34V106M29 74L41 72M71 74L59 72')}${dot(55, 48)}${dot(55, 62)}${dot(55, 76)}`,
  down: () => html`<path d="M36 10H64L82 19C89 38 92 58 93 76L80 80L73 50V94H27V50L20 80L7 76C8 58 11 38 18 19Z" fill=${F} /><path d="M35 6H65V20C58 25 42 25 35 20Z" fill=${D} />${ln('M50 24V94', L, 2.400)}${ln('M28 40C40 45 60 45 72 40M27 56C40 61 60 61 73 56M27 72C40 77 60 77 73 72M13 40C18 44 22 45 26 44M87 40C82 44 78 45 74 44M10 58L23 62M90 58L77 62')}`,
  sneakers: () => html`<path d="M8 70C8 56 11 46 17 42C25 49 33 48 39 43C47 57 62 60 78 62C89 64 93 70 93 78H8Z" fill=${F} /><path d="M6 76H94V80A6 6 0 0 1 88 86H12A6 6 0 0 1 6 80Z" fill="#fdfaf3" />${ln('M6 82H94', '#ddd3c2', 1.600)}${ln('M41 50L36 54M46 55L41 60M52 58L48 63', L, 2.600)}${ln('M17 42C16 50 14 56 9 60')}`,
  loafers: () => html`<path d="M9 60C19 52 28 53 38 57C54 54 78 58 91 71C93 76 91 80 87 80H13C7 76 7 66 9 60Z" fill=${F} /><path d="M10 78H91L89 85H12Z" fill=${D} />${ln('M38 57C43 62 50 64 58 62M44 55L52 63', D, 2.200)}`,
  boots: () => html`<path d="M29 14H58V55C70 58 87 62 89 80H27C27 55 29 34 29 14Z" fill=${F} /><path d="M25 79H91V84A4 4 0 0 1 87 88H29A4 4 0 0 1 25 84Z" fill=${D} />${ln('M29 24H58M47 46L58 44M46 54L58 53', L, 2.400)}`,
  sandals: () => html`<path d="M8 74C26 70 66 70 92 74V80A5 5 0 0 1 87 85H13A5 5 0 0 1 8 80Z" fill=${D} />${ln('M22 73C26 52 42 50 46 72M58 72C64 56 78 58 82 73M34 57C44 46 60 48 68 61', F, 6)}`,
  tote: () => html`${ln('M34 42C34 9 66 9 66 42', D, 4)}<path d="M17 40H83L88 97A4 4 0 0 1 84 101H16A4 4 0 0 1 12 97Z" fill=${F} />${ln('M16 52H84')}`,
  backpack: () => html`${ln('M41 18C41 7 59 7 59 18', D, 4)}<path d="M23 40C23 9 77 9 77 40V92A9 9 0 0 1 68 101H32A9 9 0 0 1 23 92Z" fill=${F} /><path d="M31 62H69V88A5 5 0 0 1 64 93H36A5 5 0 0 1 31 88Z" fill=${D} />${ln('M23 47H77', L, 2.200)}${ln('M44 70H56', L, 2.600)}`,
  handbag: () => html`${ln('M30 48C30 16 70 16 70 48', D, 4)}<path d="M15 48H85L90 89A6 6 0 0 1 84 95H16A6 6 0 0 1 10 89Z" fill=${F} /><path d="M15 48H85L88 70C64 78 36 78 12 70Z" fill=${D} /><circle cx="50" cy="75" r="4" fill="#f4d58a" />`,
  cap: () => html`<path d="M18 66C18 38 34 28 50 28S82 38 82 66Z" fill=${F} /><path d="M10 66C30 58 70 58 90 66C90 74 70 78 50 78S10 74 10 66Z" fill=${D} />${ln('M50 28V60M34 33C30 42 29 52 29 60M66 33C70 42 71 52 71 60')}`,
  scarf: () => html`<path d="M24 30C24 14 76 14 76 30C76 46 62 50 50 50S24 46 24 30Z" fill=${F} /><path d="M36 30C38 24 62 24 64 30C62 36 38 36 36 30Z" fill=${D} /><path d="M40 47L62 46L70 98H48Z" fill=${F} /><path d="M40 47L52 47L46 90H28Z" fill=${D} />${ln('M50 90H69M30 82H46', L, 2.600)}`,
  glasses: () => html`<circle cx="29" cy="56" r="17" fill=${L} /><circle cx="71" cy="56" r="17" fill=${L} /><g fill="none" stroke=${F} stroke-width="5"><circle cx="29" cy="56" r="17" /><circle cx="71" cy="56" r="17" /></g>${ln('M46 54C48 50 52 50 54 54M12 52L6 46M88 52L94 46', F, 5)}`,
  belt: () => html`<path d="M6 48H94V62H6Z" fill=${F} />${ln('M10 52H90', L, 1.400)}<rect x="38" y="42" width="24" height="26" rx="4" fill="none" stroke="#e0b95f" stroke-width="5" />${ln('M50 55H62', '#e0b95f', 3.500)}`
};
export const picOf = (g) => g?.photo?.[0]?.blobId || null;
/** 一件衣服的樣子：去背好的照片，或照顏色畫的圖 */
export function Garment({ g, size = 88, lazy }) {
  const pic = picOf(g), whole = pic && !g.cutout;
  if (pic) return html`<span class=${'wd-pic' + (whole ? ' is-whole' : '')} style=${{ width: size + 'px', height: size * 1.1 + 'px' }}><${Img} id=${pic} alt=${g.title || ''} loading=${lazy ? 'lazy' : undefined} /></span>`;
  return html`<svg class="wd-art" viewBox="0 0 100 110" width=${size} height=${size * 1.1} style=${{ '--f': g?.hex || '#d8c7ae' }} aria-hidden="true">${(ART[g?.cut] || ART.tee)()}</svg>`;
}
