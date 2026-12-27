'use strict';
/* A 3D prep board shared by the hand-driven courses. Each lane is a local
   part of the board, so orbiting the camera never repositions a food. A
   portion keeps its verified resting transform and vertical assembly order.
   Never shrink the dish around a held tool or change live stock amounts. */
const BluuBoard=window.BluuBoard=(()=>{
 const {min,max,sin,PI}=Math;
 const Z=[0,0,0],floor=.048;
 // Bare IDs denote fresh ingredients. + uses the prepared model from the
 // ingredient book, * is a transition from whole to section to prepared.
 const plates={
    '1:line':'porkbelly scallion ginger',
    '1:cube':'*porkbelly',
    '2:spice':'beanpaste anise scallion ginger',
    '3:line':'+ribs',
    '3:spice':'rockcandy ricevinegar',
    '3:cut':'*ribs',
    '4:rack':'+lamb',
    '5:cube':'*daikon *brisket',
    '6:slice':'*welsh',
    '7:line':'napa mince',
    '7:row':'+mince',
    '8:rack':'+wings',
    '9:cut':'*bell *shiitake',
    '9:cube':'*thigh',
    '10:line':'+duckmeat',
    '11:spice':'+ginger scallion salt',
    '12:line':'+ginger +scallion',
    '12:split':'*crab',
    '13:chop':'*chili',
    '15:line':'prawn',
    '15:slice':'*ginger *scallion',
    '16:noodle':'+glassnoodles',
    '17:split':'*trotter',
    '17:spice':'rockcandy +ginger',
    '18:slice':'*onion',
    '19:line':'+ribs',
    '20:cube':'*thigh'
 };
 const scenes=new Map(Object.entries(plates).map(([k,value])=>[k,value.split(' ').map(t=>({
   id:t.replace(/^[+*]/,''),cut:t[0]==='*',ready:t[0]==='+'
 }))]));
 const find=(d,motion)=>!d.mix&&scenes.get(d.i+':'+motion);
 const spanFor=(m,w,z,h)=>min(w/m.extent[0],h/m.extent[1],z/m.extent[2])*max(...m.extent);
 function portion(c,form,x,z,width,height,depth,p,f){
    const m=c.mesh(form);
    if(!m||p<=.001)return;
    const size=spanFor(m,width,depth,height);
    if(!m.order||p>.999){
       // Do not vary the horizontal footprint during a drop. All distances
       // are measured on the actual model, including peels, stems and leaves.
       c.fit(form,[x,floor+.083*(1-p),z],size,Z,null,smooth(0,.27,p),f);
       return
    }
    const n=m.order.length,lead=min(.34,2/n);
    for(let j=0;j<n;j++){
       const u=smooth((1-lead)*j/(n-1),lead+(1-lead)*j/(n-1),p);
       if(u<=.001)break;
       const item=m.portions[m.order[j]];
       const k=c.cast.length;
       c.fit(form,[x,floor+(1-u)*.098,z],size,Z,null,smooth(.002,.46,u),f);
       const draw=c.cast[k];
       if(!draw)continue;
       draw.n=item.count;draw.indexByteOffset=item.first*m.ix.BYTES_PER_ELEMENT;
    }
 }
 function pulse(c,f,x,z,hue,u){
    if(c.reduced||u<.012||u>.988)return;
    const k=sin(PI*u);
    for(let j=0;j<3;j++){
       const rad=.049+j*.024,side=j===1?1:-1;
       c.place('star',[x+side*(.038+u*rad),floor+.081+k*(.082+j*.041),z+.05*sin(j+u)],k*(.052+.014*j),[0,j*51,41+u*185],hue,k,f,false)
    }
 }
 function lay(c,f){
    const {k,p}=c.dir,items=find(c.d,k);
    if(!items)return false;
    const n=items.length;
    const lane=.787/n;
    for(let j=0;j<n;j++){
      const {id,cut,ready}=items[j];
      const x=(j-(n-1)/2)*lane,z=.036;
      const width=lane-.019,depth=.356,height=.248;
      if(cut){
         // One tap exposes the section. The next taps reveal the cut pieces.
         // Rise vertically before the raw part is removed, never overdraw it.
         const pass=smooth(.026,.257,p);
         const shape=p<.19?'veg:':'cross:';
         if(p<.409){
            const h=p<.19?1-smooth(.117,.19,p):smooth(.19,.254,p)*(1-smooth(.342,.409,p));
            portion(c,shape+id,x,z,min(width,.521),height,depth,h,f)
         }
         if(p>.41)portion(c,'ready:'+id,x,z,width,height,depth,smooth(.41,.97,p),f);
         if(pass>0&&pass<1)pulse(c,f,x,z,'#fff1bc',pass);
         pulse(c,f,x,z,'#f8b84c',smooth(.318,.565,p))
      }else{
         const progress=smooth(j/n,min((j+1)/n,.998),p);
         portion(c,(ready?'ready:':'veg:')+id,x,z,width,height,depth,progress,f);
         pulse(c,f,x,z,'#ffca67',progress)
      }
    }
    return true
 }
 return {find,lay,scenes}
})();
