const $=s=>document.querySelector(s),room=$('#room'),player=$('#player'),modal=$('dialog'),frame=$('iframe'),action=$('#action'),quiet=matchMedia('(prefers-reduced-motion: reduce)');
const team=[
['Naomi Brooks','Histology','Tissue',54,11,53,53,'Our teaching slide lost its caption. See those tiny fingers? The team needs to know where they came from. Start with the whole intestine and work down to the cells.','Move Scale to epithelial cells.','Those projections are villi. We have the tissue context for our caption.'],
['Amara Okafor','Cell biology','Stains',92,54,72,70,'I like to sketch the same field twice, once for each color. Watch the purple ovals as you switch stains. Which view makes them stand out?','Select hematoxylin, eosin and H&E.','The purple ovals represent nuclei. Pink helps us see the surrounding tissue.'],
['Kenji Sato','Microscopy','Focus',41,11,41,55,'Before we blame the scanner for that fuzzy edge, try the focus. Watch one oval while you turn the dial. Then zoom in.','Find sharp focus at 3× digital zoom or higher.','Now the edges are clear. Digital zoom enlarges the detail already in the image.'],
['Elena Rivera','Digital pathology','Scan',78,15,70,53,'I spotted a seam in our digital slide. Follow the pink lining across the tiles. One piece of this puzzle landed upside down.','Tap the rotated tile.','The lining connects again. You caught a scanning artifact before it reached the review desk.'],
['Malcolm Ellis','Bioimage informatics','Review',67,11,62,57,'My favorite button is Hide outlines. Try it before you trust a count. One contour can quietly swallow two neighbors.','Classify all five examples.','You reviewed all five regions. A count alone could have hidden those errors.']
];
let x=48,y=82,run=0,current=-1,done=new Set(),pins=[],links=[];
try{done=new Set(JSON.parse(sessionStorage.getItem('peer-day1')||'[]'))}catch{}
function progress(){ $('#count').textContent=done.size+' / 5 stations';team.forEach((t,i)=>{pins[i].classList.toggle('ok',done.has(i));pins[i].textContent=done.has(i)?'✓':i+1;links[i].textContent=(done.has(i)?'✓ ':i+1+' ')+t[2]})}
function speak(i){
 current=i;talkStart=clock;let end=i===6,t=team[i],p=end?0:i;
 $('#portrait').style.backgroundPosition=(p%3)*50+'% '+(p>2?100:0)+'%';
 $('#role').textContent=end?'DAY ONE COMPLETE':t?t[1].toUpperCase():'RESEARCH ASSISTANT';
 $('h2').textContent=end?'Dr. Naomi Brooks':t?'Dr. '+t[0]:'Your first assignment';
 $('#talk').textContent=end?'Our teaching slide has its caption again! Small intestine, illustrated H&E view. The purple ovals mark nuclei along the villi. You checked the focus, repaired the scan and reviewed the outlines.':t?(done.has(i)?t[9]:t[7]+' '+t[8]):'A digital slide has lost its caption. Meet five scientists and help the team prepare it for tomorrow’s class. Begin with Dr. Brooks or pick any numbered station.';
 $('#release').hidden=!t;
 if(t){
 const colleague=[1,0,3,2,3][i]
 if(met.has(colleague))$('#talk').textContent+=' '+callbacks[i]
 met.add(i)
 }
 action.textContent=end?'Replay the day':!t?'Meet Dr. Brooks →':done.has(i)?'Next stop →':'Open '+t[2].toLowerCase()+' →';
 action.onclick=()=>{if(end){done.clear();met.clear();active=-1;save();speak(5)}else if(!t||done.has(i)){let n=team.findIndex((_,j)=>!done.has(j));if(n<0)speak(6);else visit(n)}else{++run;$('#task').textContent=t[8];frame.src=i===4?'review.html?day':'explore.html?day='+i;modal.showModal()}}
}
function save(){try{sessionStorage.setItem('peer-day1',JSON.stringify([...done]))}catch{}progress()}
function pose(row,col,left){
 const s=player.style;s.left=x+'%';s.top=y+'%';s.backgroundPosition=[9.35,50,90.65][col]+'% '+[0,48.2,97.3][row]+'%';s.transform=left?'scaleX(-1)':'none'
}
team.forEach((t,i)=>{for(const parent of [room,$('nav')]){let b=document.createElement('button');b.onclick=e=>{e.stopPropagation();visit(i)};b.setAttribute('aria-label',t[2]+' with Dr. '+t[0]);parent.append(b);if(parent===room){pins.push(b);b.style.left=t[3]+'%';b.style.top=t[4]+'%'}else links.push(b)}})
window.onmessage=e=>{if(modal.open&&e.source===frame.contentWindow&&e.data==='completed-'+current){done.add(current);save();$('#task').textContent='Station complete ✓'}}
$('#back').onclick=()=>modal.close();modal.onclose=()=>{frame.src='about:blank';if(done.size===5)active=-1;speak(done.size===5?6:current)}
const met=new Set(), callbacks=[
'Amara showed you the colors. Now look at how the ovals line up around each projection.',
'Naomi gave you the map. Can you trace one villus using only the purple ovals?',
'Elena mentioned the seam. Even perfect focus won’t fix a rotated tile.',
'Kenji showed you how to focus. A sharp line that breaks at a tile edge is a different clue.',
'Elena’s repaired scan gives us a continuous edge to check against the outlines.'
]
const exchanges=[
'Naomi asks Amara, “Can you follow the edge of that villus?”',
'Amara replies, “Yes. The purple ovals curve right around the tip.”',
'Kenji asks Elena, “Does the break disappear when you adjust focus?”',
'Elena replies, “No. It stops exactly at a tile edge. I’ll check the scan.”',
'Malcolm asks Naomi, “Would you count that pair as one?”',
'Naomi replies, “Hide the outline. I can see two separate ovals.”'
]
let clock=0,last=0,active=-1,talkStart=0,goal=null,paused=quiet.matches,previous=''
const effects=['rack','stain','lamp','laser','screen'].map(id=>$('#'+id))
for(const name of ['blink','talk','team'])new Image().src=name+'.png'
staff.forEach((a,i)=>{
 const name=team[i][0].split(' ')[0].toLowerCase()
 a.img=new Image();a.img.src=name+'.png';a.boxes=frames[name]
 const b=document.createElement('button'),c=document.createElement('canvas')
 b.className='scientist';b.dataset.name=team[i][0].split(' ')[0];b.setAttribute('aria-label','Speak to Dr. '+team[i][0])
 b.onclick=e=>{e.stopPropagation();visit(i)}
 c.width=320;c.height=440;b.append(c);room.append(b);a.el=b;a.ctx=c.getContext('2d');a.face=i===1?1:2
})
function visit(i){
 active=i;goal=staff[i].to;speak(i)
 if(innerWidth<=800)$('aside').scrollIntoView({block:'nearest'})
}
function release(){
 active=-1;goal=null
 if(current<5)speak(done.size===5?6:5)
}
$('#release').onclick=release
function motion(){
 $('#motion').textContent=paused?'Resume routines':'Pause routines'
 room.classList.toggle('still',paused)
}
$('#motion').onclick=()=>{paused=!paused;motion()}
function move(n){release();goal=n}
room.onclick=e=>{
 if(e.target!==room)return
 const r=room.getBoundingClientRect(),u=(e.clientX-r.left)*100/r.width,v=(e.clientY-r.top)*100/r.height
 function dist(n){const [a,b]=spot(n);return (a-u)**2*2.25+(b-v)**2}
 move(cells.reduce((p,n)=>dist(n)<dist(p)?n:p))
}
window.onkeydown=e=>{
 if(document.querySelector("#book[open]")?.open||modal.open||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.key==='Escape')release()
 if(/^[1-5]$/.test(e.key))visit(+e.key-1)
 const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9}[e.key]
 if(d){e.preventDefault();const t=hero.to+d;if(cells.includes(t)&&Math.abs(t%9-hero.to%9)<=1)move(t)}
}
function render(a){
 const moving=a.at!==a.to,frac=moving?Math.min(1,(clock-a.start)/a.duration):0
 const [u,v]=spot(a.at),[s,t]=spot(a.to),px=u+(s-u)*frac,py=v+(t-v)*frac
 const col=moving?[0,1,2,1][Math.floor(frac*4)]:1
 if(a===hero){x=px;y=py;pose(a.face,col,a.left);player.style.zIndex=Math.round(py);return}
 const b=a.el.style,working=!moving&&a.at===itineraries[a.i][0]&&active!==a.i
 const phase=paused?0:Math.sin(clock/380+a.i)
 b.left=px+'%';b.top=(py+(moving?0:phase*.25))+'%';b.zIndex=Math.round(py)
 const f=effects[a.i].style
 f.opacity=working ? .65+.32*phase:0
 if(a.i===3)f.top=(21+phase*3)+'%'
 if(a.i===0)f.left=(49+phase*2)+'%'
 pins[a.i].classList.toggle('lit',working)
 if(!a.img.naturalWidth)return
 const [l,h,r,d]=a.boxes[3*a.face+col],w=(r-l+4)*390/(d-h),c=a.ctx
 c.clearRect(0,0,320,440);c.save();c.translate(160,425)
 if(a.left)c.scale(-1,1)
 if(working)c.rotate(phase*.026)
 c.drawImage(a.img,l-2,h,r-l+4,d-h,-w/2,-390,w,390);c.restore()
}
function tick(now){
 const elapsed=Math.min(90,now-last);last=now
 if(!modal.open&&!document.querySelector("#book[open]")?.open){
 clock+=elapsed
 for(const a of actors)settle(a,clock)
 if(goal!==null&&hero.at===hero.to){
  if(!advance(hero,goal,clock,quiet.matches?1:310))goal=null
 }
 for(const a of staff){
  if(active===a.i){if(a.at===a.to)face(a,hero.to)}
  else if(!paused)patrol(a,clock)
 }
 if(active>=0&&hero.at===hero.to&&goal===null)face(hero,staff[active].to)
 for(const a of actors)render(a)
 const age=clock-talkStart
 const mood=paused?'team':age%4500>4340?'blink':age<3500&&Math.floor(age/185)%2?'talk':'team'
 $('#portrait').style.backgroundImage='url('+mood+'.png)'
 const line=active>=0?'In conversation with Dr. '+team[active][0]:paused?'Routines paused. Select any scientist to talk.':exchanges[Math.floor(clock/5400)%exchanges.length]
 if(previous!==line){$('#feed').textContent=line;previous=line}
 }
 requestAnimationFrame(tick)
}
motion();progress();speak(done.size===5?6:5);requestAnimationFrame(tick)
