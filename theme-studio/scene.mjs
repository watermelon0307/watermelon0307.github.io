import {validateBoard,pose} from './boards.mjs';

// Each illustrated layer has a square local coordinate space, centred on
// (50,50). The origin of its outer transform is the corner of the artboard.
// Transforms and opacity alone animate. No requestAnimationFrame paint loop.
const shapes={
  sun:'<circle cx="50" cy="50" r="49"/>',
  ridge:`<path d="M0 56 8 51 13 52 22 47 24 47.3 33 43 36 44 39 43 47 50 53 52 61 49 70 44 72 44.6 75 43 88 48 95 45 100 44 V300 H0Z"/>
    <path opacity=".42" d="M0 49 6 48 9 46 14 47 28 40 36 44 40 42 43 40 54 48 69 41 74 43 85 39 100 44 V56 H0Z"/>`,
  dune:`<path d="M0 42 C20 44 28 56 51 52 S75 43 100 46 V300 H0 Z"/>
    <path d="M0 46 Q17 39 39 48 T100 41 V53 H0Z" opacity=".42"/>`,
  boat:`<path d="M6 77 H94 L78 87 H19Z M49 10 V72 H16Z M54 18 L83 72 H54Z"/>
    <path d="M54 10 72 14 54 17Z"/><path d="M15 92 H83 L69 94 H24Z" opacity=".65"/>`,
  cloud:`<path d="M0 56 Q2 52 11 52 Q12 49 17 49 Q18 41 28 42 Q33 32 49 36 Q58 35 64 45 Q73 42 77 50 Q87 48 90 54 L100 56Z"/>
    <path d="M12 59H77L64 60H15ZM50 62H98L88 63H53Z" opacity=".5"/>`,
  arc:'<ellipse cx="50" cy="50" rx="49" ry="16" fill="none" stroke="currentColor" stroke-width=".34"/><circle cx="83" cy="38.1" r="2.3"/>',
  star:'<path d="M50 0 Q53 47 96 50 Q53 53 50 100 Q47 53 4 50 Q47 47 50 0Z"/>',
  rays:`<path d="M17 20H76L68 21H24Z M21 25H86L66 26H25Z M0 30H62L59 31H2Z M23 39H76L71 40H29Z M21 51H51L46 52H24Z M54 51H77L71 52H57Z M39 68H69L66 69H41Z"/>
    <path opacity=".48" d="M41 28H83L78 29H47Z M3 47H65L58 48H9Z M16 56H100L96 57H19Z M51 78H81L75 79H56Z M29 88H58L50 89H32Z"/>`,
  leaf:`<path fill="none" stroke="currentColor" stroke-width="1" d="M35 100 Q34 72 60 10"/>
    <path d="M55 21Q49 14 66 0Q63 18 55 21 M51 31Q34 24 36 5Q52 15 51 31 M48 40Q56 23 78 20Q69 39 48 40 M44 53Q26 49 17 24Q41 27 44 53 M41 61Q55 42 83 44Q68 62 41 61 M38 73Q14 65 11 45Q35 51 38 73 M36 82Q57 59 86 68Q68 84 36 82"/>`
};
const starMap=Array.from({length:145},(_,i)=>{
  const x=((i*643+17)*103%1699)/17,y=(i*i*59+817*i+307)%421/5+7;
  return '<circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="'+(.05+(i%7)*.017).toFixed(2)+'" opacity="'+(.23+i%10*.08).toFixed(2)+'"/>';
}).join('');
shapes.spray=starMap;
const styles={
  halo:'radial-gradient(closest-side, currentColor 0%,transparent 100%)',
  pearl:'radial-gradient(circle at 32% 20%,#fffffff2,currentColor 38%,#697bdf 74%,#444189 96%)'
};
function drawing(doc,layer) {
  const el=doc.createElement('div');
  Object.assign(el.style,{position:'absolute',left:0,top:0,width:'100%',height:'100%',
    transformOrigin:'0 0',pointerEvents:'none'});
  const art=doc.createElement('div');
  Object.assign(art.style,{width:'100%',aspectRatio:'1',transform:'translate(-50%,-50%)',pointerEvents:'none'});
  if (Object.hasOwn(styles,layer.shape)) {
    art.style.background=styles[layer.shape];
    art.style.borderRadius='50%';
  } else {
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.setAttribute('fill','currentColor');
    svg.setAttribute('aria-hidden','true');
    Object.assign(svg.style,{display:'block',width:'100%',height:'100%',overflow:'visible',pointerEvents:'none'});
    // Only static, application-owned geometry from the table above.
    svg.innerHTML=shapes[layer.shape];
    art.append(svg);
  }
  el.dataset.figure=layer.id;
  el.append(art);
  return el;
}
export const frameStyle=p=>({
  transform:'translate('+p.x+'%,'+p.y+'%) rotate('+p.turn+'deg) scale('+p.size/100+')',
  opacity:String(p.alpha/100)
});
export function topcoat(ink){
  return ink==='light'?'linear-gradient(#101b35a8,#101b351c 30%,#101b355c 73%,#101b3578)':
    'linear-gradient(#fffdf798,#fffdf718 35%,#fffdf744 73%,#fffdf786)';
}

export function scene(container) {
  const doc=container.ownerDocument;
  const paper=doc.createElement('div');
  paper.setAttribute('aria-hidden','true');
  paper.setAttribute('data-board-picture','');
  Object.assign(paper.style,{position:'absolute',inset:'0',overflow:'hidden',contain:'strict',pointerEvents:'none'});
  container.append(paper);
  let board,items=[],anims=[],time=0;
  function freeze(at=position()) {
    time=at;
    for(const a of anims)a.cancel();
    anims=[];
    if(!board)return;
    for(const {el,layer} of items)Object.assign(el.style,frameStyle(pose(layer,time,board.smooth)));
  }
  function show(next,at=0) {
    validateBoard(next);
    freeze();
    board=next;
    const {sky,horizon,land}=board.palette;
    paper.style.background='linear-gradient(170deg,'+sky+','+horizon+' 58%,'+land+')';
    const prior=new Map(items.map(item=>[item.layer.id,item]));
    items=board.layers.map(layer=>{
      const prev=prior.get(layer.id);
      const el=prev?.layer.shape===layer.shape?prev.el:drawing(doc,layer);
      el.style.color=board.palette[layer.fill];
      return {el,layer};
    });
    if(paper.children.length!==items.length||items.some(({el},i)=>paper.children[i]!==el))
      paper.replaceChildren(...items.map(item=>item.el));
    freeze(at);
  }
  function position(){
    const t=anims[0]?.currentTime;
    return t==null?time:(t/(board.duration*10))%100;
  }
  function play(at=time) {
    if(!board||!paper.animate)return false;
    if(anims.length)return true;
    const easing=board.smooth?'cubic-bezier(.333333,0,.666667,1)':'linear';
    const duration=board.duration*1000;
    try {
      for(const {el,layer} of items) {
        if(layer.keys.length===1)continue;
        const frames=layer.keys.concat({...layer.keys[0],at:100})
          .map(k=>({...frameStyle(k),offset:k.at/100,easing}));
        const a=el.animate(frames,{duration,iterations:Infinity});
        anims.push(a);a.currentTime=at*duration/100;
      }
      return anims.length>0;
    } catch {
      freeze(at);
      return false;
    }
  }
  function dispose(){freeze(0);items=[];board=null;paper.remove();}
  return {show,play,freeze,position,dispose,get playing(){return !!anims.length;}};
}
