// 只有展開時才讀取本機角色。不寫入對話，也不將活動或賀卡交給模型。
window.eventReply = function(form) {
  const panel=form.querySelector('#event-reply'), f=form.elements;
  const who=f.replyCharacter, world=f.replyWorld, result=panel.querySelector('[role=status]');
  const motifs={
    urban:'街角的花店剛換上新花，要挑一枝喜歡的嗎？',
    campus:'下課鐘響了。一起去操場看晚霞吧！',
    office:'把行事曆空出一格，留一點時間給自己吧。',
    idol:'今晚的安可曲，想聽哪一首？',
    ancient:'且借一盞花燈，寫下今日所願。',
    xianxia:'若把心願繫在雲箋上，山風會帶它去何方？',
    fantasy:'要不要在月光下種一顆會發亮的種子？',
    scifi:'觀景艙正對著星環，這一圈光剛好替我們亮起。',
    cyber:'霓虹招牌都亮了，選個顏色點亮整條街吧。',
    steam:'搭上黃昏的飛艇，從雲層上看看這座城吧。',
    doom:'天台的小花開了。再忙也可以停下來看一眼。',
    ai:'如果能替這一天選一個提示音，你想用什麼旋律？'
  };
  const hub=window.YWHubData;
  const labels={'生日':'生日快樂！','虛構角色生日':'謝謝這份生日祝福！','作品周年':'又一章開始了，祝創作順利。',
    '城市節日':'節日快樂！','自訂紀念日':'願這個日子值得回味。','自訂活動':'祝活動順利！'};
  let generation=0, characters=[], saved=null, loaded=false,loading=false;
  function clear(){
    generation++;
    panel.open=false;
    characters=[];saved=null;loaded=false;loading=false;
    who.replaceChildren(new Option('不連動',''));
    world.replaceChildren(new Option('依角色設定推測',''));
    result.textContent='';
  }
  function paint(){
    const ch=characters.find(x=>x.id===who.value);
    if(!ch){result.textContent=who.value?'角色已無法使用':'請選擇角色';return;}
    const code=world.value || ch.world;
    const title=f.title.value.trim();
    result.textContent=ch.name+' · '+hub.WORLD_BY[code].zh+(world.value?'（手選）':'（推測）')+'\n'+
      (title?'「'+title+'」':'')+labels[f.kind.value]+motifs[code];
  }
  async function load(){
    if(!panel.open || loaded || loading) return;
    loading=true;
    const seq=++generation;
    result.textContent='正在讀取角色…';
    try{
      const list=await window.WOS.api('/api/characters');
      if(seq!==generation || !panel.open || form.hidden) return;
      characters=list.filter(ch=>ch.id && ch.kind!=='memorial' && ch.kind!=='npc').map(ch=>{
        const inferred=hub.fromMine(ch).worlds;
        return {id:ch.id,name:ch.name,world:inferred.find(k=>k!=='urban' && Object.hasOwn(motifs,k))||'urban'};
      });
      for(const ch of characters) who.add(new Option(ch.name,ch.id));
      for(const code of Object.keys(motifs)) world.add(new Option(hub.WORLD_BY[code].zh,code));
      if(saved){
        if(!characters.some(x=>x.id===saved.id)) who.add(new Option('角色已無法使用',saved.id));
        who.value=saved.id;
        world.value=saved.world||'';
      }
      loaded=true;
      paint();
      if(!characters.length) result.textContent='目前沒有可用的虛構角色';
    }catch{if(seq===generation) result.textContent='無法讀取角色，請從餘溫主畫面開啟或稍後重試。';}
    finally { if(seq===generation) loading=false; }
  }
  panel.ontoggle=load;
  form.addEventListener('input',()=>{if(loaded && panel.open)paint();});
  return {clear,reset(item){clear();saved=item?.reply||null;panel.open=!!saved;if(saved)load();},
    value(){return loaded ? (who.value?{id:who.value,world:world.value}:null) : saved;}};
};
