import {h} from '../shared/markup.mjs';
import {coats,hasLight,positions,districts} from './atlas.mjs';
import {seasons,skies} from './palette.mjs';

const icons={
  back:'M19 12H5m6-6-6 6 6 6',
  close:'M6 6l12 12M18 6 6 18',
  sail:'M13 15V3L4 15h9Zm3-8 4 8h-4V7ZM3 18h18l-3 3H6l-3-3Z',
  star:'M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-18 0h18m-9-9q-8 9 0 18 8-9 0-18Z',
  group:'M9 12a4 4 0 1 1 0-8 4 4 0 1 1 0 8ZM2 20a7 6 0 0 1 14 0m-1-15a4 4 0 0 1 0 7m2 3q5 1 5 5',
  pin:'M19.5 10c0 6-7.5 12-7.5 12S4.5 16 4.5 10A7.5 7.5 0 1 1 19.5 10ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  tools:'m5 16 11-12a2 2 0 0 1 4 4L8 19l-5 2 2-5ZM14 6l4 4M4 6h4M6 4v4m9 10h6m-3-3v6',
  save:'M12 3v12M6 9l6 6 6-6M3 16v4h18v-4',
  open:'M3 19V5h7l2 2h9v12H3Zm0 0 3-8h14',
  refresh:'M20 6v5h-5m-11 7v-5h5m11-2a8 8 0 0 0-15-3m-1 5a8 8 0 0 0 15 3',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-5-5-3 7-7 3 3-7 7-3Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon:'M19 15A10 10 0 0 1 9 4a9 9 0 1 0 10 11Zm-2-7h5m-2.5-2.5v5',
  help:'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.05',
  arrow:'M5 12h14m-5-5 5 5-5 5',
  tick:'M4 13l5 5 11-12',
  plus:'M5 12h14m-7-7v14',
  minus:'M5 12h14',
  up:'M6 15l6-6 6 6',
  rotate:'M17 16c3-1 5-2 5-5 0-4-4-6-10-6S2 7 2 11c0 3 4 5 10 5m-3-3 3 3-3 3',
  wide:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  talk:'M5 17a8 8 0 0 1-2-5c0-5.5 4-9 9-9s9 3.5 9 9-5.5 9-11 8l-6 2 1-5Zm4-7v1m6-1v1m-6 3q3 3 6 0',
  radio:'M3 9h18v12H3zM5 8l13-6M12 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm3-1h3m-3 3h3',
  cube:'m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12m9-5-9 5-9-5',
  vr:'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5l-3-3-3 3H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm3 5v2m10-2v2',
  book:'M3 5q5-3 9 0 4-3 9 0v15q-5-3-9 0-5-3-9 0V5Zm9 0v15'
};
export const icon=key=>h`<svg class="ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
export function portrait(n){
  const c=coats[n%6],a=Math.floor(n/6);
  return h`<svg aria-hidden="true" class="portrait" viewBox="0 0 100 112">
    <ellipse cx="50" cy="103" rx="31" ry="6" fill="#244458" opacity=".16"/>
    <g fill="#513b47"><ellipse cx="37" cy="98" rx="10" ry="6"/><ellipse cx="63" cy="98" rx="10" ry="6"/></g>
    <path fill="${c}" d="M32 69Q21 71 17 88l7 4 7-5-2 8q19 6 42 0l-2-8 7 5 7-4Q79 71 68 69Z"/>
    <path fill="#ffc449" d="M31 68h38l1 8-12 3 2 12-8 1-3-13-17-3Z"/>
    <g fill="${c}">
    ${a===1&&h`<ellipse cx="33" cy="27" rx="10" ry="24" transform="rotate(-9 33 27)"/><ellipse cx="67" cy="27" rx="10" ry="24" transform="rotate(9 67 27)"/><path stroke="#fff0c6" stroke-width="5" stroke-linecap="round" d="m29 13 5 18m37-18-5 18"/>`}
    <rect x="17" y="23" width="66" height="51" rx="24"/></g>
    <rect x="23" y="35" width="54" height="35" rx="17" fill="#fff0d6"/>
    <path d="M38 49v4m24-4v4M47 56q3 3 6 0" stroke="#243f55" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M30 56h5m30 0h5" stroke="#edac8b" stroke-width="5" stroke-linecap="round"/>
    ${a===0&&h`<path d="m28 30 2-13c2-8 39-8 40 0l2 13Z" fill="#ffb548"/><path d="M29 24h42v6H29Z" fill="#eb7255"/><rect x="10" y="28" width="80" height="8" rx="4" fill="#fad593"/>`}
    ${a===2&&h`<path d="M50 26Q33 25 32 8q15-1 18 12Q56 3 73 6 71 23 50 26Z" fill="#5eaa6a"/>`}
    ${a===3&&h`<path fill="#fbb732" d="M26 12 40 21 50 7l10 14 14-9-4 17H30Z"/><path d="M32 29h36" stroke="#ffda76" stroke-width="6" stroke-linecap="round"/>`}
  </svg>`;
}
export function mini(layout,lit,focus=-1,slot=-1){
  const [ocean]=skies[layout.sky],p=seasons[layout.style];
  return h`<svg class="mini" viewBox="-34 -34 68 68" aria-hidden="true" style="background:${ocean}">
    <path stroke="#f6cd8f" stroke-width="2.4" d="M-24 0h48M0-24v48"/>
    ${districts.map(({x,z},i)=>h`<g transform="translate(${x} ${z})">
      <path d="M-4-8.4H4L8.4-4V4L4 8.4H-4L-8.4 4V-4Z" fill="${p[0]}" stroke="${focus===i?'#fff':p[1]}" stroke-width="${focus===i?1.3:.5}"/>
      <circle r="2.82" fill="${p[1]}"/><path d="M0-2.7.9-.8 2.4 0 .8.8 0 2.7-.8.8-2.4 0-.9-.8Z" fill="${hasLight(lit,i)?'#f18b43':p[4]}"/>
    </g>`)}
    ${positions.map(({x,z,slot:i})=>h`<circle cx="${x}" cy="${z}" r="${slot===i?1.62:.98}" fill="${['#fff9dc',p[2],p[5],'#ff8a72','#ac6896','#fff7c2','#d95550',p[4],'#578ba5'][layout.props[i]]}" stroke="${slot===i?'#154760':'none'}" stroke-width=".6"/>`)}
  </svg>`;
}

export function print(i,style){
  const [,,leaf,,roof,flag]=seasons[style];
  const [sea,sky]=skies[[1,3,0,2,2][i]];
  return h`<svg class="print" viewBox="0 0 288 151" aria-hidden="true">
    <path fill="${sky}" d="M0 0h288v151H0Z"/>
    <circle fill="#fff4cd" cx="218" cy="46" r="28"/>
    <path fill="${roof}" opacity=".55" d="M0 87 36 58l44 33 34-28 63 14 66-20 45 15v79H0Z"/>
    <path fill="${sea}" d="M0 99h288v52H0z"/>
    <path stroke="#fff9dd" stroke-width="2" d="M8 114h42m15 18h17m126-26h35m-25 21h57m-20-16h16"/>
    <path fill="${leaf}" d="m46 120 25-19 47-9 59 2 46 21-36 10-94 1Z"/>
    ${[
      h`<path d="M103 108V59h77v49" fill="none" stroke="#a95650" stroke-width="7"/>
        <path fill="${roof}" d="m79 61 63-41 61 41Z"/><path fill="#ee885c" d="M141 21 103 46h77Z"/>
        <rect x="129" y="65" width="26" height="32" rx="9" fill="${flag}"/><path stroke="#ffe096" stroke-width="7" d="M129 80h26"/>`,
      h`<path fill="#ffe3ae" d="M113 107V61l35-30 35 30v46Z"/><path d="m102 66 46-40 46 40" stroke="${roof}" stroke-width="11" fill="none"/>
        <path fill="${leaf}" d="m64 98 24-64 21 64Zm111 5 21-52 21 52Z"/>
        <path fill="#865076" d="M126 108V82h15v26Z"/><path fill="#ec9059" d="M152 74h19v16h-19Z"/>`,
      h`<path d="M110 110V42h67v68M91 42h104" stroke="${roof}" fill="none" stroke-width="8"/>
        <circle cx="143" cy="88" r="7" fill="${flag}"/><path fill="#ffb83f" d="M123 88q8-7 7-23c0-19 26-19 26 0q-1 16 8 23Z"/>
        <path fill="#fff9da" d="M41 92q9-15 23-8c2-23 33-23 33 1q8-4 16 7Z"/>`,
      h`<path fill="#fff5c0" opacity=".53" d="M30 16 145 39v10L30 70Z"/>
        <path fill="#fffadf" d="m125 105 10-58h19l9 58Z"/>
        <path fill="${flag}" d="m131 66 26 1 2 11h-30Zm-5 27h36l1 10h-38Z"/>
        <path fill="#fff28d" d="M136 48V33h16v15Z"/><path fill="${roof}" d="m127 34 17-15 17 15Zm1 12h32v5h-32Z"/>`,
      h`<path fill="${roof}" d="M85 107V50h111v57Z"/><path fill="${flag}" d="M77 60h127v6H77Z"/>
        <path fill="#ffd681" d="M96 79h12v17H96Zm21 0h12v17h-12Zm42 0h12v17h-12Zm21 0h10v17h-10Z"/>
        <circle cx="144" cy="47" r="21" fill="#fff7d4" stroke="${roof}" stroke-width="6"/>
        <path d="M144 31v16l8 6" stroke="#344966" stroke-width="4" fill="none"/>`
    ][i]}
    <g fill="#fff6cc"><path d="m43 24 3 9 8 2-8 2-3 9-3-9-9-2 9-2Zm207 48 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/></g>
  </svg>`;
}
