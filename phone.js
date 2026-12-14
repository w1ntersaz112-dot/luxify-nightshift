(() => {
 document.querySelector('meta[name=viewport]').content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover'
 const css=document.createElement('style')
 css.textContent='html,body{height:100%;width:100%;overscroll-behavior:none;overflow:hidden}body{position:fixed;inset:0;-webkit-user-select:none;-webkit-touch-callout:none}#canvas{position:fixed;inset:0;width:100vw!important;height:100vh!important;height:100dvh!important;touch-action:none}html{--ls:env(safe-area-inset-left,0px);--rs:env(safe-area-inset-right,0px)}'
 document.head.append(css)
 const root=document.documentElement
 function fit(){
  const s=getComputedStyle(root)
  window.luxInset=Math.max(parseFloat(s.getPropertyValue('--ls'))||0,parseFloat(s.getPropertyValue('--rs'))||0)/innerWidth
 }
 fit()
 window.addEventListener('resize',fit)
 document.addEventListener('fullscreenchange',fit)
 if(!navigator.maxTouchPoints || navigator.standalone || matchMedia('(display-mode: standalone)').matches)return
 async function enter(e){
  if(e.pointerType==='mouse')return
  window.removeEventListener('pointerup',enter,true)
  try {
   if(document.fullscreenEnabled)await root.requestFullscreen({navigationUI:'hide'})
   else if(document.webkitFullscreenEnabled)await root.webkitRequestFullscreen()
   else return
   await screen.orientation?.lock?.('landscape')
  }catch{}finally{fit()}
 }
 window.addEventListener('pointerup',enter,true)
})()
