'use strict';
/* The mesh is clothed throughout. Torso labels belong to physical front and
   back faces, not camera yaw. Screen right in a frontal view is subject left. */
(()=>{
 const C=BluuCare,K=BluuKit,U=BluuHomeUI;
 const zones=[
    ['頭頸','頭部 眼睛 耳部 鼻部 臉頰 嘴巴 喉嚨 頸部'],
    ['軀幹','胸部 腹部 背部 腰部 臀部'],
    ['上肢','肩部 上臂 手肘 前臂 手腕 手部'],
    ['下肢','大腿 膝蓋 小腿 腳踝 腳部'],
    ['其他','全身 關節 手臂 腿部 其他']
 ];
 const all=zones.flatMap(x=>x[1].split(' '));
 const pairs=new Set('眼睛 耳部 臉頰 肩部 上臂 手肘 前臂 手腕 手部 大腿 膝蓋 小腿 腳踝 腳部'.split(' '));
 const sides=['左側','右側','兩側','中央'];
 const unpack=name=>{const [where,side='']=String(name||'').split('|');return {where,side}};
 const key=(where,side='')=>where+(side?'|'+side:'');
 // Smooth round seams and padding. Each section writes its own picking id.
 function figure(g,section){
    const skin='#ffdbb9',light='#ffdfbf',rose='#efb299',hair='#444869',tip='#56597a',ink='#374664';
    const top='#7eb7ed',lightTop='#9bc9f1',blue='#629fd7',navy='#455e91',pants='#556fa2',sock='#c6d7f8',cream='#fff9e9';
    const pearl='#edf8ff', sole='#678ac5';
    const seam={seg:9,sm:3},round={seg:28},wide={seg:32};
    const ball=(p,r,c,o)=>g.ball(p,r,c,o||round);
    const box=(p,r,d,c,o)=>g.box(p,r,d,c,o||{seg:6});
    const pipe=(p,r,c,o)=>g.tube(p,r,c,o||seam);
    const face=(a,cb)=>section(a,cb);
    face('頭部',()=>{
       ball([0,.756,.009],[.18,.182,.173],skin,wide);
       ball([0,.81,-.044],[.193,.164,.176],hair,wide);
       ball([0,.9,-.007],[.166,.082,.152],hair);
       ball([.005,.918,.011],[.107,.058,.143],hair,{rot:[5,0,-5]});
       ball([-.083,.865,.119],[.116,.057,.057],hair,{rot:[-13,32,33]});
       ball([.096,.867,.114],[.094,.045,.049],hair,{rot:[-14,-26,-42]});
       ball([-.066,.963,.024],[.033,.043,.029],tip,{rot:[12,10,30]});
       ball([-.034,.969,.017],[.029,.044,.028],hair,{rot:[8,0,-20]});
       for(const s of [-1,1]){
          ball([s*.157,.81,.027],[.036,.081,.064],hair,{rot:[3,-s*10,s*7]});
       }
    });
    face('鼻部',()=>ball([0,.729,.18],[.021,.019,.016],rose));
    face('嘴巴',()=>{
       pipe([[-.036,.69,.166],[-.018,.683,.167],[0,.68,.167],[.018,.683,.167],[.036,.69,.166]],.0051,'#a55751');
       for(const s of [-1,1])ball([s*.036,.69,.166],.0054,'#a55751',{seg:10})
    });
    for(const s of [-1,1]){
       const side=s>0?'左側':'右側';
       const region=(n,cb)=>section(key(n,side),cb);
       region('耳部',()=>{
          ball([s*.177,.749,0],[.038,.047,.035],light);
          ball([s*.19,.746,.025],[.02,.027,.012],rose,{rot:[0,s*27,0]})
       });
       region('眼睛',()=>{
          ball([s*.067,.758,.166],[.016,.021,.012],ink,{rot:[0,s*19,0]});
          ball([s*.067-.002,.764,.176],.0046,cream,{seg:12});
          pipe([[s*.043,.803,.169],[s*.063,.81,.16],[s*.083,.808,.15]],.0057,tip);
       });
       region('臉頰',()=>ball([s*.096,.716,.148],[.033,.017,.0075],'#f9b59f',{rot:[13,s*30,0]}))
    }
    face('頸部',()=>g.cyl([0,.467,-.008],.082,.076,.166,.014,skin));
    face('喉嚨',()=>ball([0,.548,.052],[.066,.064,.031],light));
    // Half-depth volumes overlap under the cloth with separate hit surfaces.
    face('背部',()=>{
       box([0,.331,-.057],[.422,.353,.162],.077,blue);
       box([0,.119,-.054],[.394,.224,.15],.061,blue);
       box([0,.43,-.115],[.284,.151,.094],.046,lightTop);
       pipe([[-.13,.413,-.153],[0,.36,-.162],[.13,.413,-.153]],.0056,pearl)
    });
    face('胸部',()=>{
       box([0,.334,.046],[.424,.35,.176],.085,top);
       g.torus([0,.503,.005],.094,.026,cream,{sr:38,sc:16});
       g.torus([0,.495,.006],.106,.02,top,{sr:38,sc:12});
       box([0,.314,.135],[.012,.292,.011],.005,pearl);
       box([0,.425,.146],[.026,.044,.014],.006,cream);
       // Embroidered paw on the left front panel.
       ball([.092,.342,.135],[.027,.019,.007],cream);
       for(let i=-1;i<=1;i++)ball([.092+i*.021,.373-Math.abs(i)*.01,.135],[.008,.011,.005],cream,{seg:13})
    });
    face('腹部',()=>{
       box([0,.117,.047],[.397,.274,.16],.069,lightTop);
       box([0,.105,.13],[.012,.207,.011],.005,pearl);
       for(const s of [-1,1])
          pipe([[.089*s,.08,.128],[.141*s,.149,.124]],.0085,pearl);
    });
    face('腰部',()=>{
       box([0,.002,0],[.41,.077,.26],.036,blue);
       box([0,-.072,.043],[.408,.196,.15],.068,pants)
    });
    face('臀部',()=>box([0,-.071,-.045],[.408,.197,.157],.068,pants));
    for(const s of [-1,1]){
       const side=s>0?'左側':'右側';
       const region=(n,cb)=>section(key(n,side),cb);
       region('肩部',()=>ball([s*.21,.393,0],[.096,.095,.115],top));
       region('上臂',()=>{
          pipe([[s*.219,.361,0],[s*.27,.27,0],[s*.307,.182,0]],t=>.085-.008*t,top,{seg:25});
          pipe([[s*.247,.318,.004],[s*.257,.298,.004]],.086,pearl,{seg:24})
       });
       region('手肘',()=>ball([s*.307,.184,0],[.081,.077,.082],blue));
       region('前臂',()=>pipe([[s*.311,.167,.001],[s*.349,.075,.012],[s*.381,-.008,.023]],t=>.075-t*.014,lightTop,{seg:25}));
       region('手腕',()=>g.cyl([s*.392,-.035,.025],.063,.067,.065,.014,pearl,{rot:[-6,0,s*22]}));
       region('手部',()=>{
          ball([s*.406,-.066,.033],[.058,.071,.055],light,{rot:[0,0,s*20]});
          ball([s*.375,-.053,.072],[.028,.035,.029],skin,{rot:[-6,0,-s*14]})
       });
       region('大腿',()=>pipe([[s*.104,-.107,0],[s*.117,-.266,0],[s*.122,-.436,.007]],t=>.1-t*.015,pants,{seg:25}));
       region('膝蓋',()=>ball([s*.123,-.437,.009],[.088,.091,.092],navy));
       region('小腿',()=>{
          pipe([[s*.124,-.451,.006],[s*.135,-.58,0],[s*.14,-.748,0]],t=>.084-t*.016,pants,{seg:25});
          g.cyl([s*.14,-.747,0],.072,.072,.045,.011,navy)
       });
       region('腳踝',()=>g.cyl([s*.14,-.803,.004],.067,.067,.078,.009,sock));
       region('腳部',()=>{
          g.group([s*.141,-.86,.042],[0,s*6,0],()=>{
             box([0,.017,.018],[.175,.125,.289],.057,cream);
             box([0,-.039,.022],[.182,.051,.303],.022,sole);
             box([0,.043,-.047],[.168,.079,.162],.036,pearl);
             for(const z of [.053,.091])box([0,.08,z],[.084,.014,.019],.007,blue)
          })
       });
    }
 }
 HealthScene.figure=figure;


 const views={front:0,back:Math.PI,left:-Math.PI/2,right:Math.PI/2};
 const positions=[['front','正面'],['back','背面'],['left','左側'],['right','右側']];
 const zooms=[['all','全身',.028,.961],['face','頭頸',.736,2.92],['top','上身',.21,1.77],['bottom','下身',-.49,1.94]];
 const focus={name:'',zoom:'all',yaw:0,pitch:0};
 const usable=()=>UI.tab==='health'&&UI.sub==='symptom'&&!Vault.locked('symptom');
 const front=()=>positions.find(([k])=>Math.cos(focus.yaw-views[k])>.951)?.[0]||'';
 const current=()=>HealthScene.type==='figure'&&HealthScene.canvas?.isConnected;
 function align(scene){
    if(!usable())return;
    const [, ,pivot,scale]=zooms.find(x=>x[0]===focus.zoom)||zooms[0];
    const id=scene.names.indexOf(focus.name),base=unpack(focus.name).where;
    Object.assign(scene,{pivot,scale,yaw:focus.yaw,pitch:focus.pitch,zone:id>0?id:Math.max(0,scene.names.indexOf(base))})
 }
 function highlight(){
    const p=front();
    for(const b of $$('.obCanvas [data-a^="obTurn:"]'))b.setAttribute('aria-pressed',String(b.dataset.a==='obTurn:'+p));
    for(const b of $$('.obCanvas [data-a^="obZoom:"]'))b.setAttribute('aria-pressed',String(b.dataset.a==='obZoom:'+focus.zoom))
 }
 function orient(scene){
    if(!usable())return;
    focus.yaw=scene.yaw;focus.pitch=scene.pitch;highlight()
 }
 function draw(){if(current()){align(HealthScene);HealthScene.draw(false)}highlight()}
 const prior=(where,side)=>Health.records('symptom').filter(x=>x.where===where&&(!side||x.side===side||x.side==='兩側'&&side!=='中央'));
 function panel(){
    const {where,side}=unpack(focus.name),label=side+where;
    const list=where?prior(where,side):[];
    return h`<div class="obRead">
       <small>${where?'已選部位':'身體分區'}</small>
       <h2>${where?label:'哪裡不舒服？'}</h2>
       <p>${!where?'點一下模型或從清單選擇。左右以人物自己的方向為準。':list.length?'最近一次紀錄在 '+list[0].d+'，可查看當時的狀況。':'還沒有這個部位的紀錄。'}</p>
       ${K.row(btn('obStart',where?'記錄這個部位':'直接記錄','sm','plus'),btn('obParts','部位清單','s sm','list'))}
       ${where?h`<div class="obUnder">${list.length?btn('obPrior','查看 '+list.length+' 筆','s sm','time'):''}${btn('obReset','取消選擇','s sm','close')}</div>`:''}
    </div>`
 }
 function select(n){
    if(!usable())return;
    const {where,side}=unpack(n);
    if(n&&(!all.includes(where)||side&&!sides.includes(side)))return;
    focus.name=n;
    draw();const el=$('#obFocus');if(el)el.innerHTML=val(panel())
 }
 const turns=(a,values,on)=>h`<div class="obTurns">${values.map(([k,n])=>h`<button type="button" aria-pressed="${k===on}" data-a="${a}:${k}">${n}</button>`)}</div>`;
 function stage(){
    return h`<div class="obAtlas">
      <div class="obCanvas">
       ${turns('obTurn',positions,front())}
       <div class="modelBox">${CareViews.canvas('figure','穿著運動服的身體部位圖')}</div>
       ${turns('obZoom',zooms,focus.zoom)}
      </div>
      <div id="obFocus" aria-live="polite">${panel()}</div>
     </div>`
 }
 function reset(){Object.assign(focus,{name:'',zoom:'all',yaw:0,pitch:0})}
 ACTS.obTurn=k=>{
    if(!usable()||!Object.hasOwn(views,k))return;focus.yaw=views[k];focus.pitch=0;draw()
 };
 ACTS.obZoom=z=>{
    if(!usable()||!zooms.some(x=>x[0]===z))return;
    focus.zoom=z;focus.pitch=0;draw()
 };
 ACTS.obReset=()=>select('');
 ACTS.obParts=()=>{
    if(!usable())return;
    const chosen=unpack(focus.name);
    const o={title:'選擇身體部位',protected:true,body:()=>h`
      <div class="obList">
       ${K.select('obSide','位置',[['','不分左右'],...sides],chosen.side)}
       ${zones.map(([label,names])=>h`<h3>${label}</h3><div class="chips">${names.split(' ').map(k=>chip('obPart:'+k,k,chosen.where===k))}</div>`)}
      </div>`,
      choose:where=>{
         if(!all.includes(where))return;
         const s=$('#modal select[name=obSide]')?.value||'';
         Sheet.close();focus.pitch=0;focus.yaw=['背部','臀部'].includes(where)?Math.PI:0;
         focus.zoom=zones[0][1].split(' ').includes(where)?'face':'all';
         select(key(where,s))
      }};
    Sheet.open(o)
 };
 ACTS.obPart=w=>Sheet.top()?.choose?.(w);
 ACTS.obStart=()=>{if(usable())ACTS.log2('symptom','',unpack(focus.name))};
 ACTS.obPrior=()=>{
    if(!usable())return;
    const {where,side}=unpack(focus.name);
    if(where)Sheet.open({title:side+where+' · 歷史紀錄',protected:true,body:()=>h`<div class="obHistory">${Health.list(prior(where,side))}</div>`})
 };
 window.BluuBody={select,align,orient,stage,reset,unpack,pairs,all,sides};
})();
