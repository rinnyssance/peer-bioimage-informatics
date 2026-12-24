if(location.search==="?day")document.querySelector("header").style.display="none";
const find=s=>document.querySelector(s), lines=find('#lines'), hide=find('#hide'), compare=find('#compare'), next=find('#next'), slider=find('input'), answer=find('output');
const labels=['Merged','Missed','False positive','Partial outline','Looks right'];
const cases=[
[[209,68,53,54], 'One outline bridges two separate purple ovals. They need separate outlines.'],
[[122,155,42,39], 'The oval on the left has no outline. It would be missed in a count.'],
[[274,80,38,43], 'The extra outline encloses pale background. There is no purple oval there.'],
[[261,151,43,37], 'The contour covers only part of the purple oval. Its area would be underestimated.'],
[[159,105,37,48], 'One outline follows the edge of one purple oval. No correction is needed.']
];
function model(k){
 const p=contours.slice();
 if(k===0)p.splice(5,2,joined);
 if(k===1)p.splice(1,1);
 if(k===2)p.push('M283 99a10 14 22 1 0 20 6a10 14 22 1 0 -20 -6Z');
 if(k===3)p[9]='M270 174L276 166L284 163L285 176L275 181Z';
 return p
}
let order=[1,4,0,3,2],idx=0,score=0,ref=false,locked=false;
function opacity(v){slider.value=v;lines.style.opacity=v/100;hide.textContent=+v?'Hide outlines':'Show outlines'}
function draw(){
 const paths=ref?contours:model(order[idx]);
 lines.innerHTML=paths.map(d=>'<path pathLength="1" class="'+(ref?'ref':'')+'" d="'+d+'"/>').join('');
 compare.textContent=ref?'Show prediction':'Show reference';opacity(100)
}
function start(){
 ref=locked=false;compare.hidden=next.hidden=true;answer.textContent='';
 find('#progress').textContent='REVIEW '+(idx+1)+' / 5   ·   '+score+' correct';
 for(const box of [find('#zone'),find('#dash')])['x','y','width','height'].forEach((key,i)=>box.setAttribute(key,cases[order[idx]][0][i]));
 find('#answers').replaceChildren();
 labels.forEach((label,i)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{
 if(locked)return;locked=true;if(idx===4&&location.search==='?day')parent.postMessage('completed-4','*');const k=order[idx],ok=i===k;if(ok)score++;
 for(const option of find('#answers').children)option.disabled=true;
 b.setAttribute('aria-pressed','true');opacity(100);
 answer.textContent=(ok?'Correct. ':'Answer: '+labels[k]+'. ')+cases[k][1]+(idx===4?' Final score: '+score+'/5.':'');
 find('#progress').textContent='REVIEW '+(idx+1)+' / 5   ·   '+score+' correct';
 next.textContent=idx===4?'Play again':'Next example';compare.hidden=next.hidden=false
 };find('#answers').append(b)});draw()
}
hide.onclick=()=>opacity(+slider.value?0:100);slider.oninput=()=>opacity(slider.value);
compare.onclick=()=>{ref=!ref;draw()};
next.onclick=()=>{if(++idx===5){idx=score=0;for(let j=4;j>0;j--){const r=Math.floor(Math.random()*(j+1));[order[j],order[r]]=[order[r],order[j]]}}start();find('#answers').firstChild.focus()};
start()
