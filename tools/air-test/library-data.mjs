// Synthetic cases with enough episodes to require another page.
export async function station(page) {
  return page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd('piano',{},'練琴','create');
    await api('an/tick',{sync:true,syncOnly:true});
    const main=await api('an/rooms',{kind:'radio',title:'海邊讀書店',host:'piano'});
    const other=await api('an/rooms',{kind:'radio',title:'十點散步',host:'piano'});
    const add=(room,n)=>{
      const id='show_'+n,at=sim.now-n*1000;
      const song={title:'第一班車',artist:'木棉樂團',from:'pick',ncm:777};
      const segs=['第 '+n+' 集。','今天想談談書店。',n===29?'燈塔亮起，從遠方看見海。':'試著從書架上挑一本書。']
        .map((text,i)=>({text,who:'piano',gen:'ai',basis:{facts:['角色設定']},...(i===1&&n===23?{song}:{})}));
      const title=n===25?'港口的明信片':n===27?'<em>這是一個標題</em>':'靠窗的風 '+n;
      db.run('INSERT INTO an_shows (id,room,host,title,segs,basis,gen,created_at) VALUES (?,?,?,?,?,?,?,?)',
        id,room,'piano',title,JSON.stringify(segs),JSON.stringify({kind:n===29?'story':'radio',facts:['private-attribution']}),'ai',at);
      return {id,at,i:0};
    };
    const episodes=Array.from({length:31},(_,i)=>add(main.id,i));
    const otherEp=add(other.id,32);
    return {id:main.id,other:other.id,path:'an/rooms/'+main.id+'/fm',episodes,otherEp};
  });
}
