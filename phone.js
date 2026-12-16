;(function(){
 window.luxMobile=/Android|iPhone|iPod|iPad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 let active=false, origin=null, value=0, stamp=-Infinity, angle, hint='', prompt, generation=0
 const D=window.DeviceOrientationEvent
 function orient(e){
  if(!active||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return
  const rad=Math.PI/180, a=screen.orientation?.angle??window.orientation??0
  if(angle!==a){origin=null;angle=a}
  const x=Math.sin(e.gamma*rad)*Math.cos(e.beta*rad), y=Math.sin(e.beta*rad)
  value=Math.asin(Math.max(-1,Math.min(1,x*Math.cos(a*rad)+y*Math.sin(a*rad))))/rad
  if(origin===null)origin=value
  stamp=performance.now()
  hint='Датчик подключён'
 }
 function listen(){
  active=true;hint='Ожидаем данные датчика'
  window.addEventListener('deviceorientation',orient)
 }
 function disable(){
  generation++;active=false;origin=null;stamp=-Infinity
  prompt?.remove();prompt=null;hint=''
  window.removeEventListener('deviceorientation',orient)
 }
 function enable(){
  disable()
  if(!D||!window.isSecureContext){hint='Нужны HTTPS и датчик наклона';return}
  if(!D.requestPermission){listen();return}
  const token=generation
  const panel=prompt=document.createElement('div')
  panel.style.cssText='position:fixed;inset:0;z-index:99999;background:#090a11bb;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap'
  function button(text,primary,fn){
   const b=document.createElement('button');b.textContent=text
   b.style.cssText='padding:16px;border:0;border-radius:12px;background:'+(primary?'#ff942f;color:#15151a':'#303035;color:white')+';font:bold 16px system-ui'
   b.onclick=fn;panel.append(b)
  }
  button('Разрешить наклон',true,async()=>{
   try{
    const ok=await D.requestPermission()
    if(token!==generation)return
    if(ok==='granted')listen()
    else hint='Доступ запрещён. Работают стрелки'
   }catch{if(token===generation)hint='Нет доступа. Работают стрелки'}
   panel.remove()
  })
  button('Позже',false,()=>{panel.remove();hint='Оставлены стрелки'})
  document.body.append(panel)
 }
 function center(){origin=null}
 window.addEventListener('pagehide',center)
 document.addEventListener('visibilitychange',()=>{center();stamp=-Infinity})
 window.LuxTilt={enable,disable,center,status(){return active&&performance.now()-stamp>1000?'Нет сигнала. Работают стрелки':hint},
 read(level){
  if(!active||document.hidden||origin===null||performance.now()-stamp>450)return 0
  const delta=value-origin
  return Math.sign(delta)*Math.min(1,Math.max(0,Math.abs(delta)-2)/([14,23,34][level]||23))
 }}
})()
;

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
  if(e.pointerType==='mouse'||document.getElementById('lux-profile'))return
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
 let soundtrack,themeGain,themeSource,decoding=false,wanted=0,last=-1,stopTimer
 function updateTheme(){
  if(!context||!themeGain)return
  const gain=document.hidden?0:wanted,t=context.currentTime
  if(gain>0&&!themeSource&&soundtrack&&!decoding){
   decoding=true
   const raw=atob(soundtrack),bytes=new Uint8Array(raw.length)
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
   context.decodeAudioData(bytes.buffer,buffer=>{
    decoding=false
    if(!wanted||document.hidden)return
    themeSource=context.createBufferSource()
    themeSource.buffer=buffer
    themeSource.loop=true
    themeSource.connect(themeGain)
    themeGain.gain.value=0
    themeSource.start()
    last=-1
    updateTheme()
   },()=>{decoding=false;soundtrack=null})
  }
  if(!themeSource||last===gain)return
  last=gain
  clearTimeout(stopTimer)
  themeGain.gain.setTargetAtTime(gain,t,gain?.18:.065)
  if(!gain)stopTimer=setTimeout(()=>{
   if(themeSource&&last===0){themeSource.stop();themeSource.disconnect();themeSource=null}
  },450)
 }
 function open(){
  if(!context){
   try{context=new AC()}catch{return}
   themeGain=context.createGain()
   themeGain.gain.value=0
   themeGain.connect(context.destination)
   master=context.createGain()
   master.gain.value=0
   filter=context.createBiquadFilter()
   filter.type='lowpass'
   filter.frequency.value=15000
   master.connect(filter).connect(context.destination)
  }
  if(context.state!=='running')context.resume().catch(()=>{})
  updateTheme()
 }
 for(const evt of ['pointerdown','keydown','touchend'])window.addEventListener(evt,open,true)
 document.addEventListener('visibilitychange',()=>{updateTheme();if(document.hidden&&master)master.gain.setTargetAtTime(0,context.currentTime,.015)})
 function sample(id){
  if(buffers[id])return buffers[id]
  const data=sourceData[id]
  if(!data)return
  const b=context.createBuffer(1,data.length,24000)
  b.copyToChannel(data,0)
  return buffers[id]=b
 }
 window.LuxMotor={
  track(encoded){soundtrack=encoded;updateTheme()},
  music(gain){if(gain!==wanted){wanted=gain;updateTheme()}},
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
    pan.refDistance=slot===7?18:((slot<2||slot===6)?3:4.5)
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

;(function(){
 if(!navigator.maxTouchPoints&&!window.luxMobile)return
 let layer, result='', cleanup
 const viewport=window.visualViewport
 function close(){
  cleanup?.();cleanup=null
  layer?.remove();layer=null
  result=''
 }
 function open(name){
  close()
  layer=document.createElement('div')
  layer.id='lux-profile'
  layer.style.cssText='position:fixed;inset:0;z-index:99997;background:#080b14ed;color:#fff;font:16px system-ui;overflow:auto;overscroll-behavior:contain;touch-action:pan-y'
  layer.innerHTML=`<style>
  #lux-profile form{box-sizing:border-box;width:min(94vw,420px);margin:auto;padding:16px 20px;border-radius:16px;background:#171820;border:1px solid #554637;box-shadow:0 12px 40px #0005}
  #lux-profile label{display:block;color:#ff942f;font-size:13px;font-weight:800;letter-spacing:1px}
  #lux-profile input{display:block;box-sizing:border-box;width:100%;margin:12px 0 5px;padding:10px 12px;color:white;font:600 19px system-ui;background:#0b0c11;border:1px solid #70645b;border-radius:8px;outline-color:#ff942f;user-select:text;-webkit-user-select:text;touch-action:auto}
  #lux-profile small{font-size:12px;color:#ceced5}
  #lux-profile footer{display:flex;gap:12px;margin-top:14px}
  #lux-profile button{border:none;border-radius:9px;font:700 16px system-ui;min-height:44px;background:#303039;color:white;flex:1}
  #lux-profile button[type=submit]{background:#ff942f;color:#151518;flex:2}
  #lux-profile button:disabled{opacity:.42}
  @media(max-height:300px){#lux-profile form{padding:8px 14px}}
  </style><div style="display:flex;min-height:100%"><form autocomplete="off">
  <label for="lux-nick">LUXIFY　 /　 НИК ПИЛОТА</label>
  <input id="lux-nick" name="nickname" type="text" inputmode="text" enterkeyhint="done" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="12" placeholder="Твой ник">
  <small>До 12 символов · Буквы, цифры, пробел и _ . -</small>
  <footer><button type="button">Назад</button><button type="submit">Сохранить</button></footer>
  </form></div>`
  const field=layer.querySelector('input'), save=layer.querySelector('[type=submit]')
  const valid=()=>/^[а-яёa-z0-9 _.\-]{1,12}$/i.test(field.value)&&field.value.trim().length>0
  field.value=name
  field.oninput=()=>{save.disabled=!valid()}
  field.oninput()
  layer.querySelector('form').onsubmit=e=>{e.preventDefault();if(valid()){result='+'+field.value.trim();field.blur()}}
  layer.querySelector('[type=button]').onclick=()=>{result='-';field.blur()}
  for(const type of ['keydown','keyup','keypress','touchstart','touchend','pointerdown','pointerup','mousedown','mouseup']){
   layer.addEventListener(type,e=>{e.stopPropagation();if(e.key==='Escape')result='-'})
  }
  document.body.append(layer)
  function fit(){
   if(!layer||!viewport)return
   layer.style.top=viewport.offsetTop+'px'
   layer.style.height=viewport.height+'px'
   layer.style.bottom='auto'
  }
  viewport?.addEventListener('resize',fit)
  viewport?.addEventListener('scroll',fit)
  cleanup=()=>{viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit)}
  fit()
  field.focus({preventScroll:true})
  field.select()
 }
 window.LuxProfile={open,close,read:()=>result}
})();
