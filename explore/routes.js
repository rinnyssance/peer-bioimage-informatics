// Grid coordinates represent feet. Back corners, stools and the right bench stay outside the walkable area.
const cells=Array.from({length:36},(_,i)=>i).filter(i=>![0,1,8,9,17,26,27,35].includes(i))
const spot=n=>[13+8*(n%9),53+12*Math.floor(n/9)]
function route(from,to,occupied){
 const queue=[[from]],seen=new Set([from,...occupied])
 let best=queue[0],dist=Infinity
 for(const path of queue){
  const a=path.at(-1),[x,y]=spot(a),[u,v]=spot(to),d=(x-u)**2*2.25+(y-v)**2
  if(d<dist){dist=d;best=path}
  if(!d)break
  for(const b of [a+1,a-1,a+9,a-9]){
   if(!cells.includes(b)||seen.has(b)||Math.abs(a%9-b%9)>1)continue
   seen.add(b);queue.push([...path,b])
  }
 }
 return best.slice(1)
}
const itineraries=[[5,14,12],[25,24,34],[3,2,11],[7,16,15],[6,15,13]]
function actor(i,at){return {i,at,to:at,start:0,duration:0,face:0,left:false,leg:0,wait:1800+i*950}}
const staff=itineraries.map((r,i)=>actor(i,r[0])),hero=actor(5,31),actors=[hero,...staff]
function blocked(who){return actors.filter(a=>a!==who).flatMap(a=>[a.at,a.to])}
function face(who,point){
 const [x,y]=spot(who.at),[u,v]=spot(point)
 who.face=u===x?(v<y?2:0):1;who.left=u<x
}
function advance(a,target,now,speed){
 if(a.at!==a.to)return
 const next=route(a.at,target,blocked(a))[0]
 if(next===undefined)return false
 face(a,next);a.to=next;a.start=now;a.duration=speed;return true
}
function settle(a,now){if(now-a.start>=a.duration)a.at=a.to}
function patrol(a,now){
 if(a.at!==a.to||now<a.wait)return
 const r=itineraries[a.i]
 if(a.at===r[a.leg]){
  a.face=a.leg===0?(a.i===1?1:2):a.i===1?1:0;a.left=false
  a.wait=now+(a.leg===0?5200:2100)+a.i*210
  a.leg=(a.leg+1)%r.length;return
 }
 if(!advance(a,r[a.leg],now,670)){a.leg=(a.leg+1)%r.length;a.wait=now+900}
}
