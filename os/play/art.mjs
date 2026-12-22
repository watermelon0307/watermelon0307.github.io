import {h} from '../shared/markup.mjs';

// Original, resolution-independent sprites. Draw one path per shade, even
// in a full garden. No canvas readback, downloads or background timer.
const palette={
  k:'#273e40',b:'#7e4638',h:'#ad6250',v:'#763e50',r:'#e35151',p:'#ff9380',o:'#f8893a',y:'#ffc653',
  w:'#fffbdb',f:'#ffdda6',a:'#8fc24e',g:'#3c9768',d:'#267166',m:'#a3e4c6',t:'#41b6c1',c:'#496782'
};
const atlas={
  pan:[
    '................',
    '................',
    '......kkkk......',
    '......kttk......',
    '....kkkddkkk....',
    '...kmmmtmtttk...',
    '..kwwwmmmttttk..',
    '..kkkkkkkkkkkk..',
    'kkkttttttttttkkk',
    'ktkmmttttttccktk',
    'kkkwmttttttcckkk',
    '..kmtttttttcck..',
    '..ktttttttccck..',
    '...kcccccccck...',
    '....kkkkkkkk....',
    '................'
  ],
  lunch:[
    '................',
    '...kkkkkkkkkk...',
    '..krrrrrrrrrrk..',
    '.krkkkkkkkkkkrk.',
    '.krkyyokwwfwkrk.',
    '.krkffokwwwwkrk.',
    '.krkkkkkwrrwkrk.',
    '.krkagakwrrwkrk.',
    '.krkdgakwwwwkrk.',
    '.krkakhkwwfwkrk.',
    '.krkkkkkkkkkkrk.',
    '.kprrrrrrrrrhbk.',
    '..khhhhhhhhhhbk.',
    '...kkkkkkkkkkk..',
    '................',
    '................'
  ],
  egg:[
    '................',
    '................',
    '......kkkkkkk...',
    '.....kfffffoyk..',
    '....kfwfffyook..',
    '...kfwfffyyoyk..',
    '..kfffffyyooohk.',
    '.kkkkkkkyyooohk.',
    '.kyffyykyooyhhk.',
    '.kyooyykoyyhhk..',
    '.kyyooykoohhk...',
    '.kyyyyokohhk....',
    '..koooohhhk.....',
    '...kkkkkkk......',
    '................',
    '................'
  ],
  pepper:[
    '........dk......',
    '.......kagk.....',
    '.......kgk......',
    '....kkkkdkkkk...',
    '...kppragarrrk..',
    '..kpwprrprrprrk.',
    '..kwpprrwrrprrk.',
    '.kppprrwprrrrvk.',
    '.kprrrrprrrvrvk.',
    '.kprrvrrrvrvrvk.',
    '.krrrvrrrvrvvk..',
    '..krvvrrrvrvvk..',
    '..krvvvrvkvvk...',
    '...kkkkvk.kk....',
    '.......k........',
    '................'
  ],
  greens:[
    '......kkkk......',
    '...kkkaagakkk...',
    '..kaagagagaaak..',
    '.kagaaggggaagak.',
    '.kaggdgaggggdgk.',
    'kgdakaggaagdggdk',
    'kgggggggagggdddk',
    '.kdgddggggddgdk.',
    '..kkddkddkkdkk..',
    '...kagkagkggk...',
    '....kagagggk....',
    '.....kfaggk.....',
    '.....kfaggk.....',
    '.....kfaggk.....',
    '......kkkk......',
    '................'
  ],
  shiitake:[
    '................',
    '.....kkkkkk.....',
    '...kkhhhhhhkk...',
    '..khbfhffhbfhk..',
    '.khhbhhffhbfbhk.',
    '.khbbhffffhhbbk.',
    'khbhffhffhffbbbk',
    'khbbbbhffhbbhbbk',
    'khbbbbhffhbbbbvk',
    '.kbbbbbbbbbbbvk.',
    '..kkkkkkkkkkkk..',
    '.....kffwhk.....',
    '.....kfwwhk.....',
    '.....kffhhk.....',
    '......kkkk......',
    '................'
  ],
  berry:[
    '..........d.....',
    '.....dd..agd....',
    '.....dagdagdd...',
    '.....ddagdgaaagd',
    '...vvraagdddddd.',
    '..vppprrdagrv...',
    '.vpwwprrddyrvv..',
    '.vprryrrrrrrvv..',
    '.vrrrrrryrrrv...',
    '.vrprryrrrvvv...',
    '..vryrrrvvvv....',
    '..vrrrryvvv.....',
    '...vrvvvvv......',
    '....vvvv........'
  ],
  carrot:[
    '...........ggg..',
    '.......gg.gagg..',
    '.......gadagg..g',
    '.......dggggggag',
    '.....bbbdddaggg.',
    '....byyyobbdd...',
    '....byooooob....',
    '...byyhhhoob....',
    '...byooooob.....',
    '..byooooohb.....',
    '..byhhoobb......',
    '..byooob........',
    '.byoobb.........',
    '.bobbb..........',
    '.bb.............'
  ],
  wheat:[
    '.........b......',
    '........byb.....',
    '.......bywyb....',
    '....b..byyyb.b..',
    '....byb.byb.bybb',
    '....bwybbybbyyb.',
    '.....byybyyyyb..',
    '...b..bbyybbb...',
    '...byb.bybyyb...',
    '...byyybyyyb....',
    '....bbbybbb.....',
    '.dd..bbb..dd....',
    '..dggdb.dgdd....',
    '....ddbdgd......',
    '......bd........'
  ],
  vanilla:[
    '.....ggg........',
    '.....gaag...d...',
    '......gagd.dgdd.',
    '....bbbgdbbgagd.',
    '...bwwwbbwwbdd..',
    '...bfwwwbwwbb...',
    '..bbfwyyywffbb..',
    '.bwwwbyoybwwwb..',
    '.bffwwyywwffb...',
    '..bbbbwfwbbbd...',
    '....d.bwb...d...',
    '....d.bfb...dd..',
    '....g..b...bhd..',
    '....dd....bhd...'
  ],
  cocoa:[
    '........bbb.....',
    '......bbfhbb....',
    '....bbffhbbbb...',
    '...bbfhhbhhbb...',
    '..bbfhbbhbbvb...',
    '..bfhhbhbbbvb...',
    '..bhhbhhbbbv....',
    '..bhhbhbbbvb....',
    '..bbhhbbbvb.....',
    '...bbbbvvb......',
    '....bvvvb.......',
    '.....bbb........'
  ],
  leaf:[
    '................',
    '................',
    '................',
    '..........ddddd.',
    '.........dammgd.',
    '..ddddd.dmaaggd.',
    '..daaagdgaaggd..',
    '..dgaggddggdd...',
    '...ddggdddd.....',
    '.....ddgd.......',
    '.......gd.......',
    '.....bbddbb.....',
    '....bhhhhbbb....'
  ],
  bloom:[
    '......vvv.......',
    '.....vwppr......',
    '.....vwppr.vv...',
    '..vvvrppprvwpr..',
    '.vwprpfffppppv..',
    '.vrppywwwyprrv..',
    '..vppywwyypv....',
    '..vpppyyypppv...',
    '.vwwprppppppr...',
    '.vpprvrrrvrrv...',
    '..vvv..d..vv....',
    '.......d..ddd...',
    '...ddd.dgaggd...',
    '...dagddgdd.....',
    '....dddd........'
  ],
  bun:[
    '................',
    '................',
    '................',
    '.....bbbbbb.....',
    '...bbffyyffbb...',
    '..bwfyyboyfyob..',
    '.bwfybooyyoyyob.',
    '.bfyoboyyboyyob.',
    '.byooyyyobooohb.',
    '.boooooooooohhb.',
    '.bhoooohhhhhhbb.',
    '..bbhhhhhhbbb...',
    '....bbbbbbb.....'
  ],
  bird:[
    '.......k........',
    '.....kkokk......',
    '....kwwwfwk.....',
    '...kwwwwwwfk....',
    '...kwwwwkwfkk...',
    '...kwwwwwpwyok..',
    '.kkkwwwwwffkk...',
    '.kwfwwwwwffk....',
    '..kfffffwffk....',
    '..kwwffwffk.....',
    '...kkffffk......',
    '.....kkkk.......',
    '......b.b.......',
    '......bbbbb.....'
  ]
};
const stamps=new Map();
export function stamp(key){
  if(!stamps.has(key)){
    const pixels=new Map();
    for(const [y,row] of atlas[key].entries())for(let i=0;i<row.length;i++){
      const color=row[i];
      if(palette[color])pixels.set(color,(pixels.get(color)||'')+'M'+i+' '+y+'h1v1h-1z');
    }
    stamps.set(key,h`<svg viewBox="0 0 16 16" class="pixel" aria-hidden="true" shape-rendering="crispEdges">${[...pixels].map(([color,d])=>h`<path fill="${palette[color]}" d="${d}"/>`)}</svg>`);
  }
  return stamps.get(key);
}
export const seeds=['leaf','berry','carrot','wheat'];
export const baking=['bun','berry','carrot','vanilla','cocoa'];
export const crest=mode=>stamp(({farm:'berry',bake:'bun',canal:'bloom',kitchen:'lunch'})[mode]);
const paths={
  arrow:'M4 12h16m-6-6 6 6-6 6',
  back:'M20 12H4m6-6-6 6 6 6',
  close:'M6 6l12 12m0-12L6 18',
  menu:'M4 6h6v5H4zm10 0h6v5h-6zM4 15h6v4H4zm10 0h6v4h-6z',
  repeat:'M20 11a8 8 0 1 0-2 7M20 4v7h-7',
  trophy:'M7 4h10v4c0 4.2-1.6 7-5 7s-5-2.8-5-7ZM7 6H3v1c0 3 1.9 5 4.7 5M17 6h4v1c0 3-2 5-4.7 5M12 15v5m-4 0h8',
  game:'M8 5h8c2.4 0 3.8 2 4.6 5l1.3 6a3 3 0 0 1-5.1 2.7L14.3 16H9.7l-2.5 2.7A3 3 0 0 1 2.1 16l1.3-6C4 7 5.6 5 8 5ZM6.5 10.5h4m-2-2v4M15 11.5h.12M17.3 9h.12',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  paper:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
  play:'M6 4v16l13-8z',
  pause:'M8 5v14m8-14v14',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4.2 2.8Q12 12 12 14M12 17h.01',
  group:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20v-1c0-6 14-6 14 0v1M16 5a3.4 3.4 0 0 1 0 6M18 15q4 0 4 5',
  spark:'M12 3q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9'
};
export const icon=name=>h`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
export function canal(mask){
  const path=['M20 20V0','M20 20H40','M20 20V40','M20 20H0'].filter((_,i)=>mask & (1<<i)).join('');
  return h`<svg viewBox="0 0 40 40" class="river" fill="none" aria-hidden="true">
    <path d="${path}" stroke="#805941" stroke-width="16"/><circle cx="20" cy="20" r="8" fill="#805941"/>
    <path d="${path}" stroke="currentColor" stroke-width="11"/><circle cx="20" cy="20" r="5.5" fill="currentColor"/>
    <path d="M17 18h4m2 4h3" stroke="#fff7d9" stroke-width="1.3" opacity=".68"/>
  </svg>`;
}
