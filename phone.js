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

;(()=>{
 const AC=window.AudioContext||window.webkitAudioContext
 if(!AC)return
 let context,master,filter,sourceData=[],buffers=[],voices=[]
 function open(){
  if(!context){
   context=new AC()
   master=context.createGain()
   master.gain.value=0
   filter=context.createBiquadFilter()
   filter.type='lowpass'
   filter.frequency.value=15000
   master.connect(filter).connect(context.destination)
  }
  if(context.state!=='running')context.resume().catch(()=>{})
 }
 for(const evt of ['pointerdown','keydown','touchend'])window.addEventListener(evt,open,true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&master)master.gain.setTargetAtTime(0,context.currentTime,.015)})
 function sample(id){
  if(buffers[id])return buffers[id]
  const data=sourceData[id]
  if(!data)return
  const b=context.createBuffer(1,data.length,24000)
  b.copyToChannel(data,0)
  return buffers[id]=b
 }
 window.LuxMotor={
  loadPCM(id,b64){
   const data=atob(b64),arr=new Float32Array(data.length/2)
   for(let j=0;j<arr.length;j++){
    const v=data.charCodeAt(2*j)|(data.charCodeAt(2*j+1)<<8)
    arr[j]=(v>=32768?v-65536:v)/32768
   }
   sourceData[id]=arr
  },
  volume(gain,cabin){
   if(!context)return
   const t=context.currentTime
   master.gain.setTargetAtTime(document.hidden?0:gain,t,.03)
   filter.frequency.setTargetAtTime(cabin?5100:14300,t,.06)
  },
  voice(slot,id,level,rate,x,y,z){
   if(!context)return
   const t=context.currentTime
   let v=voices[slot]
   if(!v||v.id!==id){
    if(v){
     v.gain.gain.setTargetAtTime(0,t,.013)
     v.src.stop(t+.075)
    }
    const b=sample(id)
    if(!b)return
    const src=context.createBufferSource(),gain=context.createGain(),pan=context.createPanner()
    pan.panningModel='equalpower'
    pan.distanceModel='inverse'
    pan.refDistance=slot<2?3:4.5
    pan.rolloffFactor=1.1
    gain.gain.value=0
    src.buffer=b
    src.loop=true
    src.playbackRate.value=rate
    src.connect(gain).connect(pan).connect(master)
    src.onended=()=>{src.disconnect();gain.disconnect();pan.disconnect()}
    src.start(t,(slot*.107)%b.duration)
    v=voices[slot]={id,src,gain,pan}
   }
   v.gain.gain.setTargetAtTime(level,t,.019)
   v.src.playbackRate.setTargetAtTime(rate,t,.031)
   if(v.pan.positionX){
    v.pan.positionX.setTargetAtTime(x,t,.018)
    v.pan.positionY.setTargetAtTime(y,t,.018)
    v.pan.positionZ.setTargetAtTime(z,t,.018)
   }else v.pan.setPosition(x,y,z)
  },
  release(slot){
   if(!context||!voices[slot])return
   const t=context.currentTime,v=voices[slot]
   voices[slot]=null
   v.gain.gain.setTargetAtTime(0,t,.02)
   v.src.stop(t+.12)
  }
 }
})()
