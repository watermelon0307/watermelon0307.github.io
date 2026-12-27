'use strict';
// One small pot holds up to seven entries. Surface picks are rendered with
// per-plant part numbers, never by treating a screen rectangle as the flower.
window.BluuPetals=(()=>{
 const tones={'朝陽黃':'#ffcf62','繡球藍':'#79b9eb','薰衣草':'#b498e5','草莓粉':'#ed88a3','杏桃橙':'#f4a873','薄荷綠':'#6ec8af','月光白':'#fff4db','勿忘我':'#7796da','櫻花粉':'#f5b7cd','浮雲紫':'#b9b9f1'};
 const templates=['雛菊','鈴蘭','星花','鬱金香','繡球','小波斯菊','花菱草','百合','三色堇','向日葵'];
 const pick=['開心','平靜','緊張','低落','生氣','疲倦','感恩','自由書寫','期待','困惑'];
 const color=Object.keys(tones);
 const i=x=>Math.max(0,pick.indexOf(x.tag));
 const tone=x=>Object.hasOwn(tones,x.tint)?x.tint:color[i(x)];
 const shape=x=>templates.includes(x.bloom)?x.bloom:templates[i(x)];
 const key=x=>tones[tone(x)];
 const glow=(c,f)=>{
    const q=k=>Math.round(f*255+(1-f)*parseInt(c.slice(k,k+2),16)).toString(16).padStart(2,'0');
    return '#'+q(1)+q(3)+q(5)
 };
 const tau=Math.PI*2,b=lambda=>lambda*180/Math.PI;
 const pos=[
    [0,0,.378],[-.58,.024,.259],[.58,.024,.312],
    [-.308,.523,.087],[.308,.523,.054],[-.304,-.494,.555],[.308,-.494,.514]
 ];
 const stem='#52aa7a',aLeaf='#8bce79',blueGreen='#54b28e',pebble='#ffdcaa';
 const flat=(g,p,s,col,rot=[0,0,0],gloss=.17,seg=14)=>g.ball(p,s,col,{rot,gloss,seg});
 const ring=(g,r,h,d,c)=>g.torus([0,h,0],r,d,c,{sr:60,sc:12,gloss:.22});
 function land(g){
    g.section('pot');
    g.lathe([0,0,0],[[0,-.752],[.62,-.752],[.67,-.742],[.73,-.722],[.86,-.625],[.95,-.487],[.989,-.36],[.988,-.303],[.968,-.28],[.913,-.28],[.885,-.306],[.85,-.40],[0,-.40]],'#a2ceea',{gloss:.37,seg:60});
    ring(g,.93,-.486,.028,'#fff3d9');ring(g,.976,-.335,.037,'#6da1cd');
    flat(g,[0,-.319,0],[.922,.111,.921],'#abe19c',[0,0,0],.12,34);
    for(let j=0;j<17;j++){
       const a=j*tau/17;
       for(let k=0;k<3;k++){
          const t=a+(k-1)*.08,x=.80*Math.sin(t),z=.80*Math.cos(t);
          flat(g,[x,-.232+(k%2)*.018,z],[.054,.101,.032],k===1?'#9bd771':j%2?blueGreen:aLeaf,
             [20+9*(j%2),b(a),(k-1)*33],.11,10)
       }
       const h=a+tau/34;
       flat(g,[Math.sin(h)*.86,-.275,Math.cos(h)*.86],[.065,.046,.053],j%2?'#fff2ce':pebble,[0,b(h),0],.22,12)
    }
    for(let n=0;n<9;n++){
       const angle=n*tau/9,r=.927;
       flat(g,[Math.sin(angle)*r,-.542,Math.cos(angle)*r],[.047,.038,.018],'#edf6f4',[20,b(angle),0]);
       for(let i=0;i<3;i++){
          const t=angle+(i-1)*.057;
          flat(g,[Math.sin(t)*.954,-.492+(.012*(i%2)),Math.cos(t)*.954],[.018,.02,.013],'#fff7e3',[20,b(t),-19*(i-1)])
       }
    }
 }
 const grow=(g,style,c)=>{
   const soft=glow(c,.27),light=glow(c,.5),o={seg:14,gloss:.21};
   const circle=(n,y,d,r,col,depth=0,phase=0,angle=0)=>{
      for(let j=0;j<n;j++){
         const t=j*tau/n+phase;
         g.ball([d*Math.sin(t),d*Math.cos(t)+y,depth],r,Array.isArray(col)?col[j%col.length]:col,{...o,rot:[angle,0,-b(t)]})
      }
   };
   let heart=.063;
   switch(style){
    case '雛菊': circle(10,0,.118,[.047,.088,.047],[c,soft],0,0,10);break;
    case '鈴蘭':
       for(const [x,y,s]of [[0,.009,1],[-.126,.048,.71],[.126,.061,.71]]){
          flat(g,[x,y,-.017],[s*.094,s*.135,s*.065],x?soft:c);
          for(let j=-1;j<2;j++)flat(g,[x+j*.052*s,y-.08*s,.013],[.048*s,.059*s,.056*s],j===0?soft:c)
       }
       heart=.044;break;
    case '星花':circle(5,0,.103,[.067,.112,.051],c,.0,0,3);circle(5,0,.087,[.050,.055,.036],soft,.029,tau/10);break;
    case '鬱金香':
       flat(g,[0,.017,-.025],[.147,.164,.099],soft);
       for(let j=-1;j<=1;j++)flat(g,[.085*j,-.005+(j===0?.018:0),j===0?.049:0],[.082,.151,.061],j===0?soft:c,[0,0,-26*j]);
       flat(g,[0,-.122,-.015],[.124,.052,.068],aLeaf);return;
    case '繡球':
       circle(8,0,.133,[.072,.067,.052],[soft,c],-.015);
       circle(5,0,.084,[.061,.058,.047],[c,light],.025);
       heart=.051;break;
    case '小波斯菊':circle(7,0,.107,[.067,.091,.044],[soft,c],0,.09,-14);break;
    case '花菱草':circle(4,0,.096,[.111,.108,.056],c,0,tau/8,4);circle(4,0,.083,[.061,.081,.037],soft,.022,0,12);break;
    case '百合':
       circle(6,0,.098,[.054,.113,.054],[c,soft],0,0,7);
       for(let j=0;j<6;j++)flat(g,[.108*Math.sin(tau*j/6),.108*Math.cos(tau*j/6),.052],.014,light);
       heart=.05;break;
    case '三色堇':
       for(const s of [-1,1]){
         flat(g,[s*.078,.064,-.004],[.1,.104,.062],c);
         flat(g,[s*.094,-.047,.008],[.097,.088,.059],soft)
       }
       flat(g,[0,-.101,.021],[.109,.086,.052],light);heart=.045;break;
    case '向日葵':circle(12,0,.132,[.042,.078,.05],[c,soft]);heart=.108;break
   }
   const center=style==='向日葵'?'#bb815d':c==='#fff4db'||c==='#ffcf62'?'#ed995f':'#ffdb72';
   flat(g,[0,0,.027], [heart,heart,.066],center,[0,0,0],.23,20);
   for(let j=0;j<6;j++){
      const t=tau*j/6;
      flat(g,[.59*heart*Math.sin(t),.59*heart*Math.cos(t),.078],heart*.139,'#ffedb0',[0,0,0],.16,9)
   }
 };
 const stemAt=(g,k,seed=false)=>{
    const [x,z,y]=pos[k];
    const side=k%2===1?-1:1,h=seed?-.02:y;
    g.tube([[x,-.31,z],[x-.03*side,-.19,z],[x-.026*side,h-.103,z],[x,h,z]],u=>.023-.004*u,stem,{seg:11,sm:5});
    for(let j=-1;j<=1;j+=2){
       flat(g,[x+j*.077-.013*side,h-.193+j*.026+(seed?.125:0),z+.015],[.108,.048,.05],j===side?aLeaf:blueGreen,[0,j*6,28*j],.15,12)
    }
    if(seed){
       flat(g,[x,h,z],[.045,.055,.046],'#99d874');return
    }
 };
 function scene(g,section,items,view){
    land(g);view.pitch=.36;view.yaw=0;view.scale=.994;
    const arc=items.length===1?[0]:items.length===2?[5,6]:items.length===3?[0,1,2]:[0,1,2,3,4,5,6];
    for(let i=0;i<items.length;i++){
       const x=items[i],k=arc[i],[dx,dz,h]=pos[k];
       section(x.id,()=>{
          g.section('bloom'+i);stemAt(g,k);
          g.group([dx,h,dz],[-25,dx*16,dx*13],q=>grow(q,shape(x),key(x)),items.length===1?1.23:1)
       })
    }
    if(!items.length)for(const i of [0,1,2,3,4])stemAt(g,i,true)
 }
 return {tones,templates,pick,tone,shape,key,pos,scene}
})();
