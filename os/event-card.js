// 賀卡僅取用表單文字，在本機繪製預覽及 PNG。
window.eventCard = function(form) {
  const themes=[
    ['春日花箋','#fff3ea','#f4cfcc','#662d44','#bd5365'],
    ['冬夜星光','#162945','#364369','#fff4d6','#ffcf86'],
    ['新霓燈節','#321946','#802e65','#fff1f0','#ffadd0']
  ];
  const f=form.elements, canvas=form.querySelector('canvas'), ctx=canvas.getContext('2d');
  const details=form.querySelector('#greeting');
  themes.forEach(([name],i)=>f.theme.add(new Option(name,String(i))));
  let occurrence, initial;
  function date(){
    return f.yearly.checked && initial===f.date.value && occurrence.slice(5)===initial.slice(5) ? occurrence : f.date.value;
  }
  function draw(){
    const index=Number(f.theme.value), [,a,b,ink,accent]=themes[index]||themes[0];
    const gradient=ctx.createLinearGradient(0,0,960,1200);
    gradient.addColorStop(0,a);gradient.addColorStop(1,b);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,960,1200);
    ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.strokeRect(36,36,888,1128);
    function motif(x,y,scale){
      ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
      ctx.fillStyle=accent;ctx.strokeStyle=accent;
      if(index===2){
        ctx.beginPath();ctx.moveTo(0,-120);ctx.lineTo(0,110);ctx.stroke();
        ctx.beginPath();ctx.ellipse(0,0,63,75,0,0,2*Math.PI);ctx.fill();
        ctx.strokeStyle=a;
        for(const w of [23,45]){ctx.beginPath();ctx.ellipse(0,0,w,75,0,0,2*Math.PI);ctx.stroke();}
        ctx.fillRect(-28,80,56,8);ctx.fillRect(-28,-88,56,8);
      }else{
        const count=index===1?4:6;
        for(let i=0;i<count;i++){
          ctx.rotate(2*Math.PI/count);ctx.beginPath();
          if(index===1){ctx.moveTo(-14,-12);ctx.quadraticCurveTo(0,-44,0,-94);ctx.quadraticCurveTo(0,-44,14,-12);ctx.lineTo(0,6);}
          else ctx.ellipse(0,-42,20,39,0,0,2*Math.PI);
          ctx.fill();
        }
        ctx.fillStyle=ink;ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
    motif(480,178,1);
    for(const x of [200,760]){motif(x,145,.44);motif(x+(x<480?100:-100),227,.18);}
    function line(text,y,size,font='serif'){
      ctx.fillStyle=ink;ctx.textAlign='center';ctx.font=size+'px '+font;
      ctx.fillText(text,480,y,790);
    }
    line(f.kind.value+'   ·   '+date(),335,29,'sans-serif');
    line(f.title.value.trim()||'活動名稱',440,62);
    const rows=[];
    for(const paragraph of f.greeting.value.split('\n')){
      let row='';
      ctx.font='42px serif';
      for(const c of paragraph){
        if(ctx.measureText(row+c).width>770){rows.push(row);row='';}
        row+=c;
      }
      rows.push(row);
    }
    const size=Math.min(42,Math.floor(448/rows.length/1.4));
    const fits=size>=24;
    if(fits) rows.forEach((r,i)=>line(r,710+(i-(rows.length-1)/2)*size*1.4,size));
    else line('請減少換行以完整顯示祝福',710,36);
    line(f.signature.value.trim(),1030,36);
    line('W A R M T H    /    G R E E T I N G S',1112,20,'sans-serif');
    form.querySelector('[data-png]').disabled=!fits || !f.title.value.trim() || !f.greeting.value.trim() || !f.date.value;
    canvas.setAttribute('aria-label',[f.title.value,date(),f.greeting.value,f.signature.value].join(' '));
    return fits;
  }
  form.addEventListener('input',draw);
  form.querySelector('[data-png]').onclick=()=>{
    if(!draw() || !form.reportValidity()) return;
    const link=document.createElement('a');
    link.download='warmth-'+date()+'.png';
    link.href=canvas.toDataURL('image/png');
    link.click();
  };
  return {
    load(item,day){
      initial=f.date.value;occurrence=day;
      f.theme.value=String(item?.card?.theme||0);
      f.greeting.value=item?.card?.greeting||'';
      f.signature.value=item?.card?.signature||'';
      details.open=!!item?.card;
      draw();
    },
    value(){
      return f.greeting.value.trim() ? {theme:Number(f.theme.value),greeting:f.greeting.value,signature:f.signature.value} : null;
    },
    draw,
    clear(){ctx.clearRect(0,0,960,1200);canvas.removeAttribute('aria-label');details.open=false;}
  };
};
