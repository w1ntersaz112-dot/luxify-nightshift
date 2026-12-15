// Host runs the race room. PeerJS provides discovery and WebRTC transport.
window.LuxRooms = {
 open(code, hosting) {
  let state=0, reason='', queue=[], next=2, started=false, finish=0, interval, host, deadline
  const guests=new Map(), poses=new Map(), places=new Set()
  const name='luxify-ns7-'+code
  let peer
  // Optional WebSocket route for networks where ICE cannot connect.
  let broker, bridgeTimer, retry, usingBridge=false, stopped=false, roomKey, topic, serial=0
  const remote=new Map(), encoder=new TextEncoder(), decoder=new TextDecoder()
  const token=Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-')

  async function transmit(to,data){
   if(!broker?.connected||!roomKey)return
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const body=encoder.encode(JSON.stringify([token,++serial,data]))
   const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},roomKey,body)
   const packet=new Uint8Array(12+bytes.byteLength)
   packet.set(iv);packet.set(new Uint8Array(bytes),12)
   if(broker?.connected)broker.publish(topic+to,packet,{qos:0,retain:false})
  }
  function link(id){
   const handlers={}
   let lastPose=-Infinity
   return {id,open:true,bufferSize:0,seen:performance.now(),seq:0,
    on(k,f){handlers[k]=f},
    emit(k,d){handlers[k]?.(d)},
    send(m){
     if(!this.open)return
     if(Array.isArray(m)||m?.type==='cars'){
      if(performance.now()-lastPose<114)return
      lastPose=performance.now()
     }
     transmit(hosting?id:'h',m)
    },
    close(){
     if(!this.open)return
     this.open=false;remote.delete(id);this.emit('close')
    }}
  }
  async function inbound(channel,packet){
   if(stopped||packet.length<29||packet.length>1400)return
   try{
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12)},roomKey,packet.subarray(12))
    const [id,n,m]=JSON.parse(decoder.decode(clear))
    if(stopped||typeof id!=='string'||!/^\d{1,10}-\d{1,10}$/.test(id)||!Number.isSafeInteger(n))return
    let c=remote.get(id)
    if(hosting){
     if(m==='join'){
      if(c){if(!started)lobby();return}
      if(started||guests.size>=3){transmit(id,{type:'busy'});return}
      c=link(id);remote.set(id,c);accept(c);c.emit('open')
     }
    }else if(!host&&m?.type==='lobby'&&m.host===1&&Number.isInteger(m.id)&&m.id>1){
     c=host=link(id);remote.set(id,c);clearTimeout(deadline);state=1
    }else if(!host&&m?.type==='busy'){receive(m);return}
    if(!c||n<=c.seq)return
    c.seq=n;c.seen=performance.now()
    if(m==='bye'){if(hosting)c.close();else close('Создатель вышел из комнаты');return}
    if(hosting)c.emit('data',m);else receive(m)
   }catch{}
  }
  async function bridge(){
   if(stopped||broker||usingBridge||(!hosting&&state===1))return
   if(!hosting){usingBridge=true;host=null;peer?.destroy()}
   if(!crypto.subtle||typeof mqtt==='undefined')return
   const seed=await crypto.subtle.importKey('raw',encoder.encode(code),'PBKDF2',false,['deriveBits'])
   const bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode('Luxify NightShift rooms v6'),iterations:80000,hash:'SHA-256'},seed,384))
   topic='luxify-ns7/'+Array.from(bytes.slice(0,16),v=>v.toString(16).padStart(2,'0')).join('')+'/'
   roomKey=await crypto.subtle.importKey('raw',bytes.slice(16),'AES-GCM',false,['encrypt','decrypt'])
   if(stopped)return
   broker=mqtt.connect('wss://broker.emqx.io:8084/mqtt',{clean:true,reconnectPeriod:2400,connectTimeout:7000,queueQoSZero:false,keepalive:20,resubscribe:false})
   broker.on('error',()=>{})
   broker.on('message',inbound)
   broker.on('connect',()=>{
    broker.subscribe(topic+(hosting?'h':token),err=>{
     if(err||stopped)return
     if(hosting){if(!state){clearTimeout(deadline);state=1;lobby()}}
     else if(!host)transmit('h','join')
    })
   })
   bridgeTimer=setInterval(()=>{
    if(!hosting&&!host)transmit('h','join')
    for(const c of remote.values()){
     if(performance.now()-c.seen>12000){
      if(hosting)c.close();else close('Связь с создателем потеряна')
     }else if(!started||performance.now()-c.seen>2400)c.send('ping')
    }
   },1500)
  }
  function shutdown(){
   stopped=true;clearTimeout(retry);clearInterval(bridgeTimer)
   for(const c of remote.values())c.send('bye')
   remote.clear()
   if(broker)setTimeout(()=>broker.end(true),350)
  }

  function close(error='') {
   if(state===3)return
   state=3;reason=error
   clearInterval(interval);clearTimeout(deadline)
   shutdown();peer?.destroy();guests.clear()
  }
  function push(data){
   if(queue.length>80)queue.shift()
   queue.push(JSON.stringify(data))
  }
  function send(c,m){if(c?.open && c.bufferSize<12)c.send(m)}
  function all(m){push(m);for(const c of guests.values())send(c,m)}
  function lobby(){
   const msg={type:'lobby',host:1,count:guests.size+1}
   push({...msg,id:1})
   guests.forEach((c,id)=>send(c,{...msg,id}))
  }
  function pose(a){
   return Array.isArray(a)&&(a.length===10||(a.length===11&&typeof a[10]==="string"&&a[10].length<=12))&&a.slice(0,10).every(Number.isFinite)&&a[0]>=0&&a[0]<=30000&&Math.abs(a[1])<=11&&a[2]>=0&&a[2]<130&&Math.abs(a[3])<=2.4&&Number.isInteger(a[4])&&a[4]>=0&&a[4]<=6&&Number.isInteger(a[5])&&a[5]>=0&&a[5]<=5&&a[6]>=0&&a[6]<=1&&Number.isSafeInteger(a[7])&&a[7]>0&&Math.abs(a[8])<200&&Math.abs(a[9])<=.5
  }
  function update(id,a){
   if(!started||!pose(a))return
   if((poses.get(id)?.[8]||0)>=a[7])return
   poses.set(id,[id,...a])
   if(a[0]>=30000&&!places.has(id)){places.add(id);all({type:'result',id,place:++finish})}
  }
  let epoch=0
  const clock=m=>({type:'clock',echo:m.echo,time:(performance.now()-epoch)/1000})
  function begin({track,two,density}){
   const seed=Math.floor(Math.random()*1000000)
   epoch=performance.now()+3000
   if(started||!guests.size)return
   started=true
   let lane=0
   push({type:'start',track,two,density,seed,lane:lane++})
   for(const c of guests.values())send(c,{type:'start',track,two,density,seed,lane:lane++})
   interval=setInterval(()=>all({type:'cars',poses:[...poses.values()]}),50)
  }
  function accept(c){
   if(!hosting){c.close();return}
   let id, last=0
   c.on('open',()=>{
    if(started||guests.size>=3){send(c,{type:'busy'});setTimeout(()=>c.close(),600);return}
    id=next++;guests.set(id,c);lobby()
   })
   c.on('data',a=>{
    if(started&&guests.has(id)&&a?.type==='sync'&&Number.isFinite(a.echo)){send(c,clock(a));return}
    if(!guests.has(id)||performance.now()-last<12)return
    last=performance.now();update(id,a)
   })
   const drop=()=>{
    if(!guests.delete(id)||state===3)return
    poses.delete(id)
    if(started)all({type:'left',id});else lobby()
   }
   c.on('close',drop);c.on('error',drop)
  }
  function receive(m){
   if(!m||typeof m!=='object')return
   const valid=n=>Number.isSafeInteger(n)&&n>0&&n<1000000
   if(m.type==='busy'){close('Комната заполнена или заезд начался');return}
   if(m.type==='lobby'&&!started&&m.host===1&&valid(m.id)&&valid(m.count)&&m.count<=4)push(m)
   if(m.type==='start'&&!started&&valid(m.lane)&&m.lane<=3){started=true;push(m)}
   if(!started)return
   if(m.type==='clock'&&Number.isFinite(m.echo)&&Number.isFinite(m.time))push(m)
   if(m.type==='cars'&&Array.isArray(m.poses)&&m.poses.length<=4&&m.poses.every(a=>Array.isArray(a)&&valid(a[0])&&pose(a.slice(1))))push(m)
   if(m.type==='left'&&valid(m.id)||m.type==='result'&&valid(m.id)&&valid(m.place)&&m.place<=4)push(m)
  }
  deadline=setTimeout(()=>close('Нет связи. Проверь код и версию игры'),24000)
  const onlyRelay=new URLSearchParams(location.search).has('relay')
  if(hosting||onlyRelay)bridge().catch(()=>{})
  else retry=setTimeout(()=>bridge().catch(()=>{}),5500)
  if(!onlyRelay&&typeof Peer!=='undefined'){
   try{
    peer=new Peer(hosting?name:'lux-driver-'+token,{secure:true})
    peer.on('connection',accept)
    peer.on('open',()=>{
     if(stopped||usingBridge)return
     if(hosting){clearTimeout(deadline);state=1;lobby();return}
     const conn=peer.connect(name,{serialization:'json',reliable:true})
     conn.on('open',()=>{if(usingBridge||stopped){conn.close();return}host=conn;clearTimeout(retry);clearTimeout(deadline);state=1})
     conn.on('data',m=>{if(host===conn)receive(m)})
     conn.on('close',()=>{if(host===conn)close('Создатель вышел из комнаты')})
     conn.on('error',()=>{if(host===conn)close('Связь с создателем потеряна')})
    })
    peer.on('error',e=>{
     if(stopped||usingBridge)return
     if(e.type==='unavailable-id'){close('Код занят. Создай комнату заново');return}
     if(!hosting&&!state){clearTimeout(retry);bridge().catch(()=>{})}
    })
   }catch{if(!hosting)bridge().catch(()=>{})}
  }

  return {route:()=>remote.size||usingBridge?"WS":"P2P",close:()=>close(),poll(){},get_ready_state:()=>state,error:()=>reason,
   get_available_packet_count:()=>queue.length,read:()=>queue.shift(),
   send_text(s){
    const m=JSON.parse(s)
    if(!hosting)send(host,m)
    else if(m.type==='go')begin(m)
    else if(m.type==='sync')push(clock(m))
    else update(1,m)
   }}
 }
}
