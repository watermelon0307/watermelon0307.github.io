import {h} from '../shared/markup.mjs';
import {backdrop} from '../stage/backdrop.mjs';

const suits=['#a15362','#385571','#7a4f86','#416860','#9d5c42','#3e5677','#644978','#395f52'];
const fur=['#fff0d6','#efae7a','#c8bdda','#e0c6a8','#f5d1c9','#f5e6bb','#b8c7e1','#ecc896'];
function puppet(slot,mood){
  const ears=(slot-1)%4,color=suits[slot-1],coat=fur[slot-1],flip=slot%2===0;
  return h`<g transform="translate(${flip?150:0} 0) scale(${flip?-1:1} 1)" stroke="#3e2b46" stroke-width="3" stroke-linejoin="round">
    <ellipse cx="72" cy="182" rx="61" ry="7" fill="#211936" opacity=".26" stroke="none"/>
    <path fill="#513046" d="M45 154v25q14 5 24 0l4-20 3 20q13 6 24 0v-25Z"/>
    <path fill="${color}" d="M60 104Q28 112 20 149L7 161Q63 176 123 157Q117 120 93 101Z"/>
    <path fill="#ffe0a7" d="M61 105L84 156L100 104Z"/>
    <path d="M81 116L93 146L115 118L102 107L95 123Z" fill="#fff6da"/>
    <path fill="${coat}" d="M29 122Q6 116 14 135Q17 145 30 137M117 116Q141 110 136 129Q132 139 120 133"/>
    <path fill="#e7ac57" d="M32 112L86 124L105 108L104 99L43 95Z"/>
    <circle cx="81" cy="124" r="6" fill="#ffd889"/>
    <g transform="${mood==='think'?'rotate(-9 74 100)':mood==='sad'?'translate(1 6)':mood==='happy'?'translate(0 -3)':''}">
      ${[0,1].map(i=>h`<g transform="translate(${i?92:24} 0) rotate(${i?10:-12} 17 51)">
        ${ears===0?h`<rect x="3" y="7" width="25" height="62" rx="13" fill="${coat}"/>
          <rect x="10" y="16" width="11" height="41" rx="6" stroke="none" fill="#efac94"/>`:
          ears===1?h`<path d="M4 70L-3 19Q-4 6 11 18L45 60Z" fill="${coat}"/><path d="M9 57L4 24L29 50Z" fill="#bd6d59" stroke="none"/>`:
          ears===2?h`<circle cx="13" cy="46" r="21" fill="${coat}"/><circle cx="13" cy="46" r="12" fill="#9f789f" stroke="none"/>`:
          h`<path fill="${color}" d="M9 42Q-23 50-12 90Q-2 112 24 69Z"/>`}
      </g>`)}
      <path fill="${coat}" d="M21 72Q19 31 71 33Q119 29 126 65C142 109 107 117 79 117Q10 115 21 72Z"/>
      <path fill="${color}" d="M32 39Q32 21 53 17L52 9L64 10L64 17Q86 19 94 31Z"/>
      <path fill="#ffd077" stroke="none" d="M50 22L53 28L60 29L54 33L55 39L50 35L45 39L46 33L40 29L47 28Z"/>
      ${[55,104].map((x,i)=>h`<g transform="translate(${x} 76)">
        <ellipse cx="${i?6:-6}" cy="13" rx="${mood==='shy'?13:10}" ry="6" fill="#ec7a77" opacity="${mood==='shy'?1:.54}" stroke="none"/>
        ${mood==='happy'||mood==='relaxed'?h`<path d="M-6 0Q0 ${mood==='happy'?-9:7} 6 0" fill="none" stroke-linecap="round"/>`:
          h`<ellipse rx="4" ry="${mood==='surprised'?9:7}" fill="#39273b"/>
          <circle cx="1.2" cy="-3" r="1.8" stroke="none" fill="white"/>`}
        ${['angry','sad'].includes(mood)&&h`<path d="M-8 -13l15 ${(mood==='angry')!==!!i?6:-6}" stroke-linecap="round"/>`}
      </g>`)}
      <path d="M76 83Q79 79 83 83L80 86Z" fill="#432b40"/>
      ${mood==='surprised'?h`<ellipse cx="80" cy="96" rx="4" ry="5" fill="#aa596a"/>`:
        h`<path fill="none" stroke-linecap="round" d="${mood==='angry'||mood==='sad'?'M74 96Q80 90 86 96':'M72 90Q76 95 80 90Q84 95 88 90'}"/>`}
    </g>
  </g>`;
}
export function artwork(frame){
  const poster=!frame,slot=frame?.slot||0;
  return h`<div class="scene" aria-hidden="true">
    ${backdrop(frame?.set||'twilight','ft')}
    <svg class="lamp" viewBox="0 0 720 360" preserveAspectRatio="none">
      <defs><linearGradient id="ftlight" x1="0" x2=".3" y1="0" y2="1">
        <stop stop-color="#ffe8bd" stop-opacity=".62"/><stop offset="1" stop-color="#ffe8bd" stop-opacity=".04"/>
      </linearGradient></defs>
      <path fill="url(#ftlight)" d="M63 0L99 0L562 340H261ZM630 0H667L452 358H108Z"/>
      <path d="M0 296Q360 274 720 296V360H0Z" fill="#492539"/>
      <path d="M0 300Q360 280 720 300V317Q360 292 0 317Z" fill="#976056"/>
      ${[0,1].map(i=>h`<g transform="translate(${i?720:0} 0) scale(${i?-1:1} 1)">
        <path d="M0 0H250Q210 76 99 53Q85 142 38 181Q67 236 86 324L0 342Z" fill="#592441"/>
        <path d="M0 0H180Q130 96 86 42Q49 136 20 165Q48 66 37 0M20 206Q53 252 53 321L13 329Z" fill="#933957"/>
        <path d="M0 185L45 170L50 185L0 201M96 42Q145 80 245 9Q164 84 96 51Z" fill="#ffcf85"/>
      </g>`)}
    </svg>
    ${(poster||!!slot)&&h`<svg class="actors" viewBox="0 0 380 214">
      ${poster?h`<g transform="translate(38 19)">${puppet(1,'happy')}</g><g transform="translate(187 13)">${puppet(2,'think')}</g>`:
        h`<g transform="translate(115 13)">${puppet(slot,frame.feeling)}</g>`}
    </svg>`}
  </div>`;
}
