// 衣櫃與收納盒共用的欄位及工具描述。這裡不註冊任何模組，也不讀取帳本。
export const wash=['可穿','待洗','送洗中','收季'];

export function tool(name,title,perm,desc,properties,required=[],icon='package'){
  const call=op=>async(args,ctx)=>(await import('./tools.mjs'))[op](name,args,ctx);
  return {name,title,perm,desc,icon,area:'money',params:{type:'object',properties,required},
    run:call('run'),...(perm!=='read'&&{preview:call('preview')})};
}
