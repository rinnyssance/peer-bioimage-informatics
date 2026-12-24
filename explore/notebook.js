(()=>{
const key='peer.explore.notes.v1',button=$('#journal'),book=document.createElement('dialog')
book.id='book'
book.setAttribute('aria-label','Research notebook')
book.innerHTML=`
<style>
#book{padding:clamp(12px,3vw,32px);background:#fcf7e8;color:#123e38;max-height:90dvh}
#book header{color:#166156;letter-spacing:1px}
#book h2{font-size:32px}
#book .pages{display:grid;grid-template-columns:1fr 1fr;gap:28px}
#book label{display:block;font-weight:600;margin:12px 0}
#book :is(textarea,select){display:block;width:100%;font:inherit;padding:9px;margin-top:4px;background:white;border:1px solid #78998a;border-radius:8px;color:#103734}
#book button{color:white;font-size:15px;margin:3px 0}
#book button:disabled{opacity:.55}
#book #record{background:#ffb25a;color:#183830;font-weight:bold}
#book canvas{width:100%;display:block;cursor:crosshair;border-radius:12px}
#book article{border-top:1px solid #b9cabf;padding:14px 0;white-space:pre-wrap;overflow-wrap:anywhere}
#book #status{color:#79400a;font-weight:bold}
#book :focus-visible{outline:3px solid #ba5508}
@media(max-width:700px){#book .pages{display:block}}
</style>
<header><h2>Research notebook</h2><button id="closeBook">Back to lab</button></header>
<p id="badges"></p>
<div class="pages"><div>
<label>Investigation<select id="station"></select></label>
<canvas width="800" height="800" tabindex="0" aria-label="Illustrated villi. Tap to place a marker or use arrow keys to position it."></canvas>
<p>Reference illustration · Tap to mark a feature or use arrow keys. This is the same villus reference for all five stations.</p>
<button id="clearPin">Clear marker</button> <button id="picture">Save marked PNG</button>
</div><div>
<p id="prompt"></p>
<label>Prediction<textarea id="idea" rows="2" maxlength="1500"></textarea></label>
<label>Observation (required)<textarea id="evidence" rows="4" maxlength="3000"></textarea></label>
<label>Interpretation or next question<textarea id="reason" rows="3" maxlength="1500"></textarea></label>
<button id="record">Save entry</button> <button id="fresh">New entry</button>
<p role="status" id="status"></p>
</div></div>
<footer><h2>Field notes</h2><button id="download">Export JSON</button></footer>
<p>Saved on this browser when storage is available. Export a copy before moving the folder or clearing browser data. Use teaching observations only.</p>
<div id="history"></div>`
document.body.append(book)
const q=s=>book.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),station=q('#station'),status=q('#status')
const fields=['idea','evidence','reason'].map(id=>q('#'+id))
const prompts=['Which feature helped you connect the organ and cell views?','How did the visibility of nuclei change between color views?','How could you tell focus and digital zoom apart?','What detail gave away the rotated tile?','What did you notice after hiding the outlines?']
team.forEach((t,i)=>station.add(new Option(t[2]+' · Dr. '+t[0],i)))
let entries=[],achievements=[],editing=null,pin=null,blocked=false,dirty=false
try{
 const data=JSON.parse(localStorage.getItem(key)||'{"entries":[],"achievements":[]}')
 if(!Array.isArray(data.entries)||!Array.isArray(data.achievements))throw Error()
 entries=data.entries;achievements=data.achievements
}catch{blocked=true}
function persist(){
 if(!blocked)try{localStorage.setItem(key,JSON.stringify({entries,achievements}));return true}catch{blocked=true}
 return false
}
function sync(){
 const next=[...new Set([...achievements,...done])]
 if(next.length!==achievements.length){achievements=next;persist()}
}
const observer=new MutationObserver(sync)
observer.observe($('#count'),{childList:true})
const art=new Image()
function paint(){
 if(!art.naturalWidth)return
 ctx.drawImage(art,0,0,800,800)
 if(pin){
 ctx.beginPath();ctx.arc(pin[0],pin[1],24,0,2*Math.PI)
 ctx.lineWidth=9;ctx.strokeStyle='white';ctx.stroke();ctx.lineWidth=5;ctx.strokeStyle='#003f3f';ctx.stroke()
 }
 ctx.fillStyle='#103734';ctx.fillRect(0,800,800,50)
 ctx.fillStyle='white';ctx.font='20px sans-serif';ctx.fillText('PEER Explore   /   '+team[+station.value][2]+'   /   Illustrated villi',18,832)
}
canvas.height=850
art.onload=paint;art.src='villi.png'
function place(x,y){pin=[x,y].map(v=>Math.max(0,Math.min(799,Math.round(v))));dirty=true;paint()}
canvas.onclick=e=>{const r=canvas.getBoundingClientRect();const y=(e.clientY-r.top)*850/r.height;if(y<800)place((e.clientX-r.left)*800/r.width,y)}
canvas.onkeydown=e=>{
 const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
 if(d){e.preventDefault();const [x,y]=pin||[400,400];place(x+d[0]*8,y+d[1]*8)}
}
q('#clearPin').onclick=()=>{pin=null;dirty=true;paint()}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
q('#picture').onclick=()=>{
 if(!art.naturalWidth){status.textContent='Wait for the illustration to load.';return}
 try{canvas.toBlob(b=>{if(b)download(b,'PEER-'+team[+station.value][2]+'.png');else status.textContent='Image unavailable.'})}
 catch{status.textContent='Local file restrictions blocked PNG export. Your marker coordinates are included in JSON.'}
}
function prompt(){q('#prompt').textContent=prompts[+station.value];paint()}
station.onchange=()=>{dirty=true;prompt()}
fields.forEach(f=>f.oninput=()=>{dirty=true})
function load(row=null){
 editing=row?.id??null;pin=row?.marker??null
 station.value=String(row?.station??(current>=0&&current<5?current:0))
 fields.forEach(f=>f.value=row?.[f.id]||'')
 dirty=false;q('#record').textContent=row?'Update entry':'Save entry';prompt()
}
function canReplace(){return !dirty||confirm('Discard the unsaved changes in this entry?')}
function list(){
 const logged=new Set(entries.map(e=>e.station))
 q('#badges').textContent=achievements.length+'/5 investigations completed · '+logged.size+'/5 documented'+(entries.length?' · First observation ✓':'')+(logged.size===5?' · Full field journal ✓':'')+(achievements.length===5?' · Lab tour complete ✓':'')
 const history=q('#history');history.replaceChildren()
 if(!entries.length)history.textContent='Your first observation will appear here.'
 for(const row of entries){
 const card=document.createElement('article'),edit=document.createElement('button')
 card.textContent=[team[row.station][2]+' · '+new Date(row.updated).toLocaleString(),row.idea&&'Prediction · '+row.idea,'Observed · '+row.evidence,row.reason&&'Interpretation · '+row.reason,row.marker&&'Marker · '+row.marker.join(', ')].filter(Boolean).join('\n')+'\n'
 edit.textContent='Open entry';edit.onclick=()=>{if(canReplace()){load(row);book.scrollTop=0;status.textContent='Editing saved entry.'}}
 card.append(edit);history.append(card)
 }
 button.textContent='Research notebook ('+entries.length+')'
}
q('#record').onclick=()=>{
 if(!fields[1].value.trim()){status.textContent='Add an observation before saving.';fields[1].focus();return}
 const now=new Date().toISOString(),old=entries.find(e=>e.id===editing)
 const row={id:editing??now,station:+station.value,activity:team[+station.value][2],marker:pin,created:old?.created??now,updated:now}
 fields.forEach(f=>row[f.id]=f.value.trim())
 entries=[row,...entries.filter(e=>e.id!==row.id)]
 status.textContent=persist()?'Entry saved on this device.':'Memory only. Export JSON before leaving.'
 load(row);list()
}
q('#fresh').onclick=()=>{if(canReplace()){load();status.textContent='New entry.'}}
q('#download').onclick=()=>{download(new Blob([JSON.stringify({version:1,reference:'villi.png · teaching illustration, marker pixels in 800 × 800',completed:achievements.map(i=>team[i][2]),entries},null,2)],{type:'application/json'}),'PEER-notebook.json');if(dirty)status.textContent='Only saved entries were exported.'}
q('#closeBook').onclick=()=>book.close()
button.onclick=()=>{sync();if(!dirty)load();list();status.textContent=blocked?'Storage unavailable. Export before leaving.':dirty?'Unsaved draft retained.':'';book.showModal();book.scrollTop=0}
sync();list()
})()
