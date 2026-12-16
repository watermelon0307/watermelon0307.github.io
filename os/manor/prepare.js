import {detectGPU} from '../w3d-gpu.js';

export const gpu=await detectGPU();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function gpuReady(gl,current){
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(sync){
    gl.flush();
    try{
      const until=performance.now()+15000;
      while(current()&&performance.now()<until){
        await pause(24);
        if(!current()||gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED)break;
      }
    }finally{gl.deleteSync(sync);}
  }
}

// 軟體繪圖時，第一張的材質會同步等顯卡。讓使用者先操作房間與家具入口，
// 等著色器完成再逐一查詢和上傳。換房或離開後不再碰舊場景的資源。
export async function prepare(renderer,scene,camera,current){
  await pause(0);
  if(!current())return;
  renderer.capabilities.getMaxAnisotropy();
  renderer.compile(scene,camera);
  await gpuReady(renderer.getContext(),current);
  for(const program of [...renderer.info.programs]){
    if(!current())return;
    program.getUniforms();
    program.getAttributes();
    await pause(0);
  }
  if(!current())return;
  const maps=new Set();
  scene.traverseVisible(obj=>{
    const map=obj.material?.map;
    if(map?.image?.width&&map.image.height&&map.image.complete!==false)maps.add(map);
  });
  for(const map of maps){
    if(!current())return;
    renderer.initTexture(map);
    await pause(0);
  }
  // 地圖的畫布此時還沒接上頁面。先讓驅動程式跑完首次繪製才會做的
  // 編譯與上傳。掛回前由 resize 設回完整解析度，不改可見畫布的大小。
  if(current() && !renderer.domElement.isConnected){
    renderer.setSize(2,2,false);
    renderer.render(scene,camera);
    await gpuReady(renderer.getContext(),current);
  }
}
