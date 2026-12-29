'use strict';
/* Optional stylised coats for the same BLUU rig. Keep the head, face keys,
   jaw, paw contacts, sockets and every garment intact. Geometry is built
   only on selection. Its handles live and restore with this skin. */
const BluuFleece=window.BluuFleece=(()=>{
 const root=()=>W.pelt?.mark[3]||0;
 const soft='#ff0000',cream='#d62900',shade='#00ff00',inner='#0000ff';
 function point(r,local,weights){
    const a=r.mat,p=V.add(local,DIM.head),out=[0,0,0];
    for(const [bone,w] of weights)for(let i=0;i<3;i++){
       const k=bone*12+i*4;
       out[i]+=w*(p[0]*a[k]+p[1]*a[k+1]+p[2]*a[k+2]+a[k+3])
    }
    return out
 }
 // The standing ears pivot near segment one, not from the tip of a floppy
 // ear. For a hat fold the tips outwards, with separate contact positions.
 const covered=()=>{
   if(W.chef)return true;
   for(const k in W.props){
      const p=W.props[k];
      if(p.k>.12&&(p.s?.b==='Accessory.Hat'||k==='sleepcap'||k==='chefhat'))return true
   }
   return false
 };
 function skin(kind,side,p){
   const i=BI['Ear.'+(side>0?'L':'R')+'.01'];
   if(kind===1){
      const flex=.18+.48*smooth(.21,.546,p[1]);
      return [[BI.Head,1-flex],[i,flex*.84],[i+1,flex*.16]]
   }
   const blend=smooth(.38,-.10,p[1])*(kind===2?.84:.98);
   const k=clamp((.32-p[1])*6.42,0,4),base=Math.min(3,k|0),f=k-base;
   return [[BI.Head,1-blend],[i+base,blend*(1-f)],[i+base+1,blend*f]]
 }
 function puff(g,center,radius,color,opts){
   return g.ball(V.add(DIM.head,center),radius,color,{bone:BI.Head,sheen:.93,seg:16,...opts})
 }
 function make(kind,fold){
    const g=new Geo();
    for(const side of [1,-1]){
       const bind=(p,local)=>skin(kind,side,local);
       const joint=p=>skin(kind,side,p);
       if(kind===1){
          const ear=(inside)=>{
             const path=inside?[[.290,.253,.082],[.331,.344,.092],[.366,.427,.069],[.378,.486,.036]]:
                    [[.255,.177,-.033],[.315,.284,-.025],[.367,.44,-.036],[.392,.553,-.047]];
             const pts=path.map(([x,y,z])=>{
                if(!fold)return [x*side,y,z];
                const f=(y-.177)/.376;
                return [(x+.008+f*.101)*side,.158+f*.229,z-.02*f]
             });
             const prof=u=>{
                const span=Math.sqrt(1-u)*smooth(0,.273,Math.sqrt(u));
                const w=(1-.38*u)*round2(u,.33,.235);
                return inside?[w*(fold?.065:.092),w*.039]:[span*(fold?.161:.208),span*.141]
             };
             g.add(loft(pts,prof,19,21,()=>[1,0,0]),DIM.head,inside?inner:cream,{sheen:.85,bone:bind})
          };
          ear(false);ear(true)
       }else if(kind===2){
          // A cloud of tufts, each on the same spring chain as the ear.
          for(const [x,y,z,a,b,c] of [
              [.426,.098,-.07,.157,.224,.23],[.403,.218,.048,.139,.153,.165],
              [.436,.102,.113,.141,.140,.114],[.486,-.017,.047,.131,.154,.159],
              [.449,-.138,-.012,.15,.148,.172],[.456,-.074,-.15,.124,.157,.121],
              [.409,.127,-.197,.115,.16,.126]]){
             const p=[x*side,y,z];
             puff(g,p,[a,b,c],cream,{bone:()=>joint(p)})
          }
       }else{
          // Draped locks taper at staggered lengths, weighted continuously.
          for(let lock=0;lock<3;lock++){
             const z=[-.09,.068,-.21][lock],a=[0,-.032,-.061][lock];
             const pts=[[.265,.331,z*.72],[.372,.207,z*.93],[.449,.061,z],[.49,-.078,z],[.514,-.207-a*.52,z-.011],[.523,-.343-a,z-.021]];
             const profile=t=>{
                const c=round2(t,.25,.33)*(.89+.19*t);
                return [c*(lock?.077:.099),c*(lock?.129:.176)]
             };
             g.add(loft(mirror(pts,side),profile,25,16,()=>[1,0,0]),DIM.head,
                   lock===1?cream:'#a35c00',{sheen:1,gloss:.115,bone:bind})
          }
       }
    }
    if(kind===2){
       for(const sd of [1,-1]){
          // Small curls around the crown stop below the hat band.
          const tops=fold?[[.367,.247,.060,.092]]:
            [[.117,.369,.106,.131],[.267,.332,.068,.121],[.359,.244,.090,.119],
             [.347,.215,-.104,.145],[.188,.342,-.174,.145],[.111,.37,-.045,.149],
             [.122,.263,-.289,.125],[.263,.202,-.25,.119],
             [.256,.263,.228,.111],[.111,.305,.247,.116]];
          for(const [x,y,z,a] of tops)puff(g,[x*sd,y,z],[a,a*.93,a],soft)
       }
       if(!fold){
          puff(g,[0,.4,.052],[.141,.107,.119],soft);
          puff(g,[0,.35,-.188],[.149,.133,.139],soft);
          puff(g,[.013,.314,.265],[.125,.104,.098],soft)
       }
    }else if(kind===3&&!fold){
       for(const sd of [1,-1]){
          puff(g,[.132*sd,.289,.244],[.186,.080,.090],soft,{q:Q.z(-.38*sd)});
          puff(g,[.044*sd,.429,.084],[.094,.116,.098],soft,{q:Q.z(-.4*sd)})
       }
       puff(g,[0,.46,.108],[.103,.037,.087],shade,{gloss:.25})
    }
    return G.mesh(g)
 }
 function draw(list,alpha){
    const kind=root(),store=W.skin;
    let m=store.me;
    if(kind){
       const fold=covered(),i=2*kind+Number(fold);
       store.wigs??=[];
       m=store.wigs[i]??=make(kind,fold)
    }
    list.push({m,part:5,order:3,alpha})
 }
 function anchors(r,d){
   const kind=root();if(!kind)return;
   const pts=kind===1?(covered()?[[.47,.335,-.044,.087],[.392,.257,-.005,.117]]:
        [[.381,.47,-.021,.087],[.34,.348,-.006,.119]]):
        kind===2?[[.464,-.146,-.018,.131],[.466,.013,.011,.15],[.41,.199,.051,.15]]:
        [[.52,-.24,-.083,.103],[.5,-.115,.02,.12],[.463,.03,-.046,.121],[.415,.175,-.045,.112]];
   return pts.map(([x,y,z,rad])=>{
     const p=[x*d,y,z];return [point(r,p,skin(kind,d,p)),rad]
   })
 }
 return {draw,anchors}
})();
