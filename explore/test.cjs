const fs=require('fs'),vm=require('vm'),assert=require('assert')
const src=p=>fs.readFileSync(p,'utf8')
vm.runInNewContext(src('routes.js')+`
let visits=staff.map(()=>new Set())
for(let time=0;time<600000;time+=50){
 for(const a of actors)settle(a,time)
 if(time%450===0)advance(hero,cells[(time/450*17)%cells.length],time,310)
 for(const a of staff){patrol(a,time);visits[a.i].add(a.at)}
 for(const a of actors){
 assert(cells.includes(a.at)&&cells.includes(a.to))
 assert(!blocked(a).includes(a.at)&&!blocked(a).includes(a.to))
 }
}
visits.forEach((v,i)=>{assert(itineraries[i].every(n=>v.has(n)))})
console.log('10 minute grid simulation passed')
`,{assert,console})
function el(){return {animate(){},dataset:{},getContext(){return {clearRect(){},save(){},translate(){},scale(){},rotate(){},drawImage(){},restore(){}}},style:{},children:[],classList:{toggle(){}},setAttribute(){},append(b){this.children.push(b);this.firstChild=this.children[0]},replaceChildren(){this.children=[]},querySelectorAll(){return this.children},showModal(){this.open=true},close(){this.open=false;this.onclose()},click(){this.onclick()},focus(){}}}
function env(i){let els={},msgs=[];return {Image:class {naturalWidth=1254},msgs,location:{search:i===4?'?day':'?day='+i},parent:{postMessage:m=>msgs.push(m)},URLSearchParams,performance,requestAnimationFrame:f=>{els.tick=f},innerWidth:1200,window:{},matchMedia:()=>({matches:false}),document:{querySelector:k=>els[k]??=el(),querySelectorAll:()=>[],createElement:el},els,assert}}
let d=env(0);vm.runInNewContext(src("frames.js")+";"+src("routes.js")+src("day.js"),d)
for(let i of [2,1,3,0,4]){
d.window.onkeydown({key:String(i+1)});for(let n=0;n<120;n++)d.els.tick((d.time=(d.time||0)+80));d.els["#action"].onclick()
let e=env(i);vm.runInNewContext(i===4?fs.readFileSync('contours.js','utf8')+fs.readFileSync('review.js','utf8'):src("explore.html").split("<script>")[1].split("</script>")[0],e)
const c=e.els['#controls']?.children
function slide(j,v){let s=c[j].children[0];s.value=v;s.oninput()}
assert.equal(e.msgs.length,0)
if(i===0)slide(0,3)
if(i===1)for(let j of [1,2,3])c[j].onclick()
if(i===2){slide(0,62);assert.equal(e.msgs.length,0);slide(1,3)}
if(i===3)e.els['#tiles'].children.find(b=>b.style.rotate==='180deg').onclick()
if(i===4)for(let j=0;j<5;j++){e.els['#answers'].children[0].onclick();if(j<4)e.els['#next'].onclick()}
assert.deepEqual(e.msgs,['completed-'+i]);d.window.onmessage({data:e.msgs[0],source:d.els.iframe.contentWindow});d.els['#back'].onclick()
}
assert.equal(d.els['#role'].textContent,'DAY ONE COMPLETE');for(let n=0;n<120;n++)d.els.tick((d.time=(d.time||0)+80));d.els["#action"].onclick();assert.equal(d.els['#count'].textContent,'0 / 5 stations');console.log('passed')
function tickMany(n){while(n--)d.els.tick(d.time+=65)}
d.window.onkeydown({key:'1'})
tickMany(80)
const read=s=>vm.runInNewContext(s,d)
const position=read('staff[0].at')
tickMany(100)
assert.equal(read('staff[0].at'),position)
d.els['#release'].onclick()
assert.equal(read('active'),-1)
d.els['#motion'].onclick()
tickMany(20)
const hold=read('staff.map(a=>a.at).join()')
tickMany(130)
assert.equal(read('staff.map(a=>a.at).join()'),hold)
d.els['#motion'].onclick()
tickMany(120)
assert.notEqual(read('staff.map(a=>a.at).join()'),hold)
console.log('Interrupt, release, pause and resume passed')
