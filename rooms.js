// Host runs the race room. PeerJS provides discovery and WebRTC transport.
window.LuxRooms = {
 open(code, hosting) {
  let state=0, reason='', queue=[], next=2, started=false, finish=0, interval, host, deadline
  const guests=new Map(), poses=new Map(), places=new Set()
  const name='luxify-ns4-'+code
  const peer=new Peer(hosting?name:'lux-driver-'+Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-'),{secure:true})
  function close(error='') {
   if(state===3)return
   state=3;reason=error
   clearInterval(interval);clearTimeout(deadline)
   peer.destroy(); guests.clear()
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
   return Array.isArray(a)&&a.length===7&&a.every(Number.isFinite)&&a[0]>=0&&a[0]<=30000&&Math.abs(a[1])<=11&&a[2]>=0&&a[2]<130&&Math.abs(a[3])<=1&&Number.isInteger(a[4])&&a[4]>=0&&a[4]<=3&&Number.isInteger(a[5])&&a[5]>=0&&a[5]<=5&&a[6]>=0&&a[6]<=1
  }
  function update(id,a){
   if(!started||!pose(a))return
   poses.set(id,[id,...a])
   if(a[0]>=30000&&!places.has(id)){places.add(id);all({type:'result',id,place:++finish})}
  }
  function begin(){
   if(started||!guests.size)return
   started=true
   let lane=0
   push({type:'start',lane:lane++})
   for(const c of guests.values())send(c,{type:'start',lane:lane++})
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
   if(m.type==='cars'&&Array.isArray(m.poses)&&m.poses.length<=4&&m.poses.every(a=>Array.isArray(a)&&valid(a[0])&&pose(a.slice(1))))push(m)
   if(m.type==='left'&&valid(m.id)||m.type==='result'&&valid(m.id)&&valid(m.place)&&m.place<=4)push(m)
  }
  deadline=setTimeout(()=>close('Нет связи. Проверь интернет и код'),18000)
  peer.on('connection',accept)
  peer.on('open',()=>{
   if(hosting){clearTimeout(deadline);state=1;lobby();return}
   if(host)return
   host=peer.connect(name,{serialization:'json',reliable:true})
   host.on('open',()=>{clearTimeout(deadline);state=1})
   host.on('data',receive)
   host.on('close',()=>close('Создатель вышел из комнаты'))
   host.on('error',()=>close('Не удалось связаться с создателем'))
  })
  peer.on('error',e=>{
   if(state===1&&hosting&&['webrtc','peer-unavailable'].includes(e.type))return
   close(({'unavailable-id':'Код занят. Создай комнату заново','peer-unavailable':'Комната не найдена. Проверь код'})[e.type]||'Нет связи с PeerJS. Проверь интернет')
  })
  return {close:()=>close(),poll(){},get_ready_state:()=>state,error:()=>reason,
   get_available_packet_count:()=>queue.length,read:()=>queue.shift(),
   send_text(s){
    const m=JSON.parse(s)
    if(!hosting)send(host,m)
    else if(m.type==='go')begin()
    else update(1,m)
   }}
 }
}
