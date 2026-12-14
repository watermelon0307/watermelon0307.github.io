(() => {
  'use strict';
  // Keep the spot order aligned with the interaction indices in each 3D room.
  const rooms = [
    { id:'frost', name:'初雪公寓', views:['臥房','窗畔','書桌'], alt:'雪松林外的全景落地窗，床鋪、搖椅與書桌', spots:[
      [50, 28,'落地窗','天氣瓶','Weather.html','Weather'],
      [13, 62,'床鋪','夢境','Dream.html','Dreams'],
      [22, 46,'床頭燈','時鐘','Clock.dc.html','Clock'],
      [58, 52,'搖椅','聊天','Main.dc.html','Chat'],
      [43, 56,'茶杯','一起看書','Read.html','Read'],
      [38, 73,'拍立得','相簿','Album.html','Photos'],
      [82, 50,'筆電','手帳','Diary.dc.html','Journal'],
      [71, 36,'桌燈','專注','TimeLab.html','Focus'],
      [83, 68,'辦公椅','備忘錄','Notes.dc.html','Notes']
    ]},
    { id:'tide', name:'藍潮水庭', views:['水族窗','茶座','琴房'], alt:'藍色水紋穿過花藤與拱窗，照亮茶座和琴房', spots:[
      [14, 35,'水族窗','平行漫遊','Wander.html','Wander'],
      [18, 66,'窗邊長椅','心情日曆','Mood.dc.html','Mood'],
      [50, 29,'水晶吊燈','介面工作室','Studio.dc.html','Studio'],
      [42, 52,'收音機','音樂','Music.dc.html','Music'],
      [58, 59,'甜點架','聊天','Main.dc.html','Chat'],
      [78, 42,'豎琴','配樂','OST.html','Sound'],
      [84, 65,'琴譜','信箱','Letters.dc.html','Letters']
    ]},
    { id: 'study', name: '雨夜書閣', lights: [[30,7],[76,14],[88,51],[17,63]], alt: '雨落在彩窗上，壁爐旁的白貓蜷在紅椅裡', spots: [
      [52, 25, '彩窗', '天氣瓶', 'Weather.html'],
      [17, 40, '書架', '一起看書', 'Read.html'],
      [84, 50, '壁爐', '聊天', 'Main.dc.html'],
      [24, 74, '羽毛筆', '手帳', 'Diary.dc.html'],
      [82, 72, '白貓', '桌寵小屋', 'Pet.html']
    ] },
    { id: 'garden', name: '晴海花房', lights: [[39,10],[53,42],[24,53],[65,59]], alt: '紫藤垂落的玻璃花房，拱門外是海邊小鎮', spots: [
      [48, 31, '海景拱門', '平行漫遊', 'Wander.html'],
      [19, 40, '畫架', '流光畫室', 'Paint.html'],
      [83, 37, '禮服', '衣櫃', 'Closet.dc.html'],
      [21, 70, '下午茶桌', '朋友圈', 'Moments.dc.html'],
      [81, 61, '古董相機', '相簿', 'Album.html']
    ] },
    { id: 'hall', name: '星月樂廳', lights: [[52,11],[67,38],[85,14],[41,56]], alt: '弦月照亮三角鋼琴，金色星軌映在地面上', spots: [
      [49, 23, '落地鐘', '時鐘', 'Clock.dc.html'],
      [24, 42, '鋼琴', '音樂', 'Music.dc.html'],
      [82, 30, '望遠鏡', '夢境', 'Dream.html'],
      [33, 69, '火漆信', '信箱', 'Letters.dc.html'],
      [82, 63, '留聲機', '配樂', 'OST.html']
    ] }
  ];
  const root = document.querySelector('#manor');
  const stage = root.querySelector('main');
  const nav = root.querySelector('nav');
  const hints = document.querySelector('#hints');
  const key = 'warmth.manor.room';
  const image = room => 'manor/' + room.id + '.webp';
  let viewer, mode='day';
  const light=root.querySelector('#light');
  const date=root.querySelector('time');
  const views=root.querySelector('#views');
  try { if(localStorage.getItem(key+'.mode')==='night')mode='night'; } catch {}
  function tick(){
    const now=new Date();
    const display=now.toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric'})+
      '  ·  '+now.toTimeString().slice(0,5);
    if(display!==date.textContent){date.dateTime=now.toISOString();date.textContent=display;}
  }
  tick();setInterval(tick,30000);
  light.addEventListener('click',()=>{
    mode=mode==='day'?'night':'day';
    try { localStorage.setItem(key+'.mode',mode); } catch {}
    select(rooms[0],true);
  });
  function updateTip() {
    document.querySelector('#tip').textContent = viewer && root.classList.contains('suite') ?
      '左右滑動換景 · 點地板走動 · 點家具開啟' : viewer ? '拖曳環視 · 點地板走動 · 點家具開啟' :
      root.classList.contains('suite') ? '靜態預覽 · 點選功能進入' :
      root.classList.contains('no-labels') ? '點選光點，或按右上角顯示標籤' : '點選發光的家具，進入對應功能';
  }
  function select(room, force=false) {
    if (!force && room.id === root.dataset.room) return;
    root.classList.toggle('suite',!!room.views);
    root.dataset.tone=room.id==='frost'?mode:'night';
    light.hidden=room.id!=='frost';
    light.textContent=mode==='day'?'☾  切換夜景':'☼  切換雪景';
    if(room.views)Array.from(views.children).forEach((button,i)=>button.textContent=room.views[i]);
    const scene = document.createElement('section');
    scene.className = 'scene';
    scene.setAttribute('aria-label', room.name);
    const art = new Image();
    art.alt = room.alt;
    art.src = image(room);
    scene.append(art);
    room.lights?.forEach(([x, y], index) => {
      const light = document.createElement('i');
      light.className = 'glimmer';
      light.style.left = x + '%';
      light.style.top = y + '%';
      light.style.animationDelay = -index * 1.35 + 's';
      scene.append(light);
    });
    room.spots.forEach(([x, y, object, label, href, en]) => {
      const pin = document.createElement('a');
      pin.className = 'pin';
      pin.href = href;
      pin.setAttribute('aria-label', object + '，開啟' + label);
      pin.style.left = x + '%';
      pin.style.top = y + '%';
      const mark = document.createElement('i');
      const text = document.createElement('span');
      if(en)text.dataset.en=en;
      text.textContent = label;
      pin.append(mark, text);
      scene.append(pin);
    });
    if (viewer) {
      try { viewer.show(room, [...scene.querySelectorAll('.pin')],mode); }
      catch (err) { console.warn('3D',err); viewer.dispose(); viewer=null; }
    }
    root.classList.toggle('three', !!viewer);
    hints.hidden=!viewer&&!!room.views;
    if (!viewer) stage.replaceChildren(scene);
    updateTip();
    root.dataset.room = room.id;
    root.style.setProperty('--scenery', 'url("' + art.src + '")');
    root.querySelector('h1').textContent = room.name;
    for (const button of nav.children) button.setAttribute('aria-pressed', String(button.dataset.id === room.id));
    try { localStorage.setItem(key, room.id); } catch {}
  }
  rooms.forEach(room => {
    const button = document.createElement('button');
    button.dataset.id = room.id;
    button.textContent = room.name;
    button.style.backgroundImage = 'linear-gradient(transparent, #0c0915e8),url("' + image(room) + '")';
    button.addEventListener('click', () => select(room));
    nav.append(button);
  });
  hints.addEventListener('click', () => {
    const hidden = root.classList.toggle('no-labels');
    hints.setAttribute('aria-pressed', String(!hidden));
    updateTip();
  });
  document.querySelector('#leave').addEventListener('click', () => WOS.back());
  let last;
  try { last = localStorage.getItem(key); } catch {}
  select(rooms.find(room => room.id === last) || rooms[0]);
  const refresh = () => select(rooms.find(room => room.id === root.dataset.room), true);
  import('./explore.js').then(({explore}) => {
    viewer = explore(stage, () => { viewer=null; refresh(); });
    refresh();
  }).catch(err => console.warn('宅邸使用插畫模式', err));
})();
