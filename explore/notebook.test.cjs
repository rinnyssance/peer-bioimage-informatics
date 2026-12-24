const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const src=fs.readFileSync('notebook.js','utf8')
assert.match(fs.readFileSync('index.html','utf8'),/src=notebook.js/)
let saved,exported
function setup(fail=false){
 const nodes={}
 function element(){return {value:'',children:[],setAttribute(){},getContext:()=>({drawImage(){},beginPath(){},arc(){},stroke(){},fillRect(){},fillText(){}}),append(x){this.children.push(x)},replaceChildren(){this.children=[]},focus(){},querySelector:q,add(){},showModal(){},close(){},click(){},remove(){},getBoundingClientRect:()=>({left:0,top:0,width:400,height:425})}}
 function q(id){return nodes[id]??=Object.assign(element(),{id:id.slice(1)})}
 vm.runInNewContext(src,{document:{body:element(),createElement:element},$:q,Image:class{naturalWidth=1254},Option:class{},MutationObserver:class{observe(){}},team:['Tissue','Stains','Focus','Scan','Review'].map(x=>[x,'',x]),current:2,done:new Set([2]),localStorage:{getItem(){if(fail)throw Error();return saved},setItem(k,v){saved=v}},confirm:()=>true,Blob,URL:{createObjectURL(b){exported=b}},setTimeout(){}})
 q('#journal').onclick();return q
}
async function test(){
 const q=setup()
 q('#record').onclick();assert.match(q('#status').textContent,/Add an observation/)
 q('canvas').onclick({clientX:50,clientY:100})
 q('#evidence').value='Oval';q('#record').onclick()
 const data=JSON.parse(saved)
 assert.deepEqual(data.achievements,[2]);assert.deepEqual(data.entries[0].marker,[100,200])
 const again=setup()
 again('#history').children[0].children[0].onclick()
 assert.equal(again('#evidence').value,'Oval')
 again('#evidence').value='Two ovals';again('#record').onclick()
 assert.equal(JSON.parse(saved).entries.length,1)
 again('#download').onclick()
 assert.equal(JSON.parse(await exported.text()).entries[0].evidence,'Two ovals')
 const mem=setup(true);mem('#evidence').value='Draft';mem('#record').onclick()
 assert.match(mem('#status').textContent,/Memory only/)
 console.log('Notebook storage, marker, edit, export and memory fallback passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
