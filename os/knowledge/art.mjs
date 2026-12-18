import {h} from '../shared/markup.mjs';
const paths={
 logo:'M9 5.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM11 18.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8.6 7l6.8 3.5M10.5 17l5-3.5M6.5 8.5l1 7',
 back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',cancel:'M5 5l14 14M19 5L5 19',add:'M12 5v14M5 12h14',
 card:'M4 4h10m6 9v7H4V4m5 8 10-10 3 3-10 10-4 1z',
 file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',
 memo:'M5 4h14v17H5zM9 2v4m6-4v4M9 11h6m-6 4h4',
 list:'M4 6h.3M4 12h.3M4 18h.3M9 6h11M9 12h11M9 18h11',
 search:'M16.5 16.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 link:'M10 7l2-2a5 5 0 0 1 7 7l-2 2M7 10l-2 2a5 5 0 0 0 7 7l2-2M8.5 15.5l7-7',
 remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9.5a3 3 0 1 1 4.5 2.6c-1 .5-1.5 1-1.5 2M12 17h.01',
 fit:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 sub:'M5 12h14',arrow:'M4 12h16M14 6l6 6-6 6',grip:'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
 done:'M4 12l5 5L20 6',ai:'M10 3q0 10 9 10-9 0-9 9 0-9-8-9 8 0 8-10ZM19 2v6M16 5h6',
 folder:'M3 5h7l2 2h9v13H3zM3 11h18',stop:'M6 6h12v12H6z',
 move:'M12 3v18M9 6l3-3 3 3m0 12-3 3-3-3M3 12h18M6 9l-3 3 3 3m12-6 3 3-3 3'
};
export const icon=name=>h`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.logo}"/></svg>`;
export function poster(){
 return h`<svg viewBox="0 0 320 216" aria-hidden="true" class="poster">
 <defs>
  <linearGradient id="sky" x2=".6" y2="1"><stop stop-color="#5276bf"/><stop offset="1" stop-color="#173674"/></linearGradient>
  <linearGradient id="sand" x2=".46" y2="1"><stop stop-color="#fffbea"/><stop offset="1" stop-color="#ecd6b2"/></linearGradient>
  <pattern id="lines" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 7H7" stroke="#8297ae" stroke-width=".6"/></pattern>
 </defs>
 <ellipse cx="160" cy="179" rx="119" ry="13" fill="#4b5999" opacity=".12"/>
 <path d="M29 125C12 14 138 107 155 17S364 170 273 171M53 67C149 8 127 96 225 56S298 130 288 130" fill="none" stroke="#57669f" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="2 6"/>
 <circle cx="264" cy="66" r="35" fill="#ed9c74"/>
 <g transform="translate(40 66) rotate(-16)">
  <rect x="3" y="2" width="110" height="104" rx="7" fill="#a98670" opacity=".3"/>
  <rect width="110" height="101" rx="6" fill="url(#sand)"/>
  <path d="M11 17h85v66H11z" fill="url(#lines)"/><path d="M20 7v86" stroke="#fb9885"/>
  <path d="M28 38q14-21 8 0t16-1 11 0l7-5m-41 21q5-14 12-1t17-6" fill="none" stroke="#526dab" stroke-width="2"/>
  <path d="M36 -6l39 1-3 14-40-2z" fill="#ea9068" opacity=".9"/>
 </g>
 <g transform="translate(160 27) rotate(14)">
  <rect x="4" y="5" width="117" height="132" rx="8" fill="#2f5677" opacity=".2"/>
  <rect width="118" height="130" rx="7" fill="#348780"/>
  <path d="M7 84Q20 46 40 71T76 52T111 53V121H7Z" fill="#69b6a0"/>
  <circle cx="42" cy="46" r="14" fill="#ffdfa5"/>
  <path d="M9 76Q40 103 55 82T113 72L112 120H9" fill="#a7dec8"/>
  <path d="M6 7H112V121H6Z" fill="none" stroke="#fff" opacity=".7"/>
 </g>
 <g transform="translate(81 76) rotate(-5)">
  <path d="M2 8Q2 0 9 0H122Q130 0 130 8V112Q130 117 124 117H12Q0 117 0 106Z" fill="#192e62"/>
  <rect x="3" y="17" width="123" height="94" rx="5" fill="#dcb994"/>
  <rect x="3" y="15" width="123" height="93" rx="5" fill="#fff6df"/>
  <rect width="130" height="104" rx="7" fill="url(#sky)"/>
  <path d="M15 0V103M20 0V103" stroke="#223f78" stroke-width="2"/>
  <g stroke="#fae7af" fill="#fff4d2">
   <path d="M33 66L56 31 77 62 106 34M56 31l35-9m-14 40 20 15" fill="none"/>
   <circle cx="56" cy="31" r="4"/><circle cx="33" cy="66" r="2.6"/><circle cx="77" cy="62" r="4"/><circle cx="106" cy="34" r="2.6"/>
   <circle cx="91" cy="22" r="1.7"/><circle cx="97" cy="77" r="2.2"/>
   <path d="M51 57l2 8 7 2-7 2-2 8-2-8-7-2 7-2zM77 19l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>
  </g>
 </g>
 <g fill="#4865a8"><circle cx="23" cy="97" r="4"/><circle cx="280" cy="172" r="3"/><circle cx="154" cy="20" r="4"/></g>
 <path d="M262 136Q258 161 238 164Q259 165 262 193Q263 166 285 164Q264 161 262 136Z" fill="#f5bb58"/>
 </svg>`;
}
