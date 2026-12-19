const line=(text,role='r1')=>({text,role,feeling:'happy'});
export const script=()=>({format:'warmth.stage/1',roles:[{id:'r1',name:'來自北島的人',part:''}],
  scenes:[
    {id:'s1',title:'潮汐',set:'coast',exit:'choose',lines:[line('黃昏的海岸。',''),line('先去燈塔還是車站？')],
      choices:[{caption:'向海走',to:'s2'},{caption:'搭電車',to:'s3'}]},
    {id:'s2',title:'灯火',set:'sky',exit:'end',lines:[line('燈塔亮了。')],choices:[]},
    {id:'s3',title:'車票',set:'station',exit:'end',lines:[line('站前的貓伸了個懶腰。')],choices:[]}
  ]});
