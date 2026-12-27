'use strict';
// Cache only shipped program files, never health records, photos or API calls.
if(window.isSecureContext&&/^https?:$/.test(location.protocol)&&'serviceWorker' in navigator&&!window.claude?.use){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async()=>{
   await navigator.serviceWorker.ready;
   document.documentElement.dataset.offline='ready'
  }).catch(()=>{document.documentElement.dataset.offline='unavailable'})
 })
}
