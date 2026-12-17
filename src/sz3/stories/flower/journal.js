import {hands,steps,first,flip,fits,clear,ready} from './pattern.js'

const fields=Object.keys(first())
const flags=['tried','turned','read','tucked','out','shown']
function sanitize(value,done=false) {
  if(!value||typeof value!=='object')return null
  const d=Object.fromEntries(fields.map(k=>[k,value[k]]))
  const step=steps.indexOf(d.stage)
  if(step<0||![0,1].includes(d.wrap)||![0,1,2].includes(d.lift)||
     !['','l','r','lr','rl'].includes(d.crease)||!['pass','shelf'].includes(d.ending)||
     ![d.hand,d.strap,d.slot,d.face].every(v=>hands.includes(v))||
     !flags.every(k=>typeof d[k]==='boolean'))return null
  if(step>=1&&d.crease.length!==2||step===0&&d.tried||step<2&&(d.turned||d.read||d.tucked)||
     step>=2&&!fits(d)||d.read&&!d.turned||step<3&&(d.out||d.shown)||
     step===3&&!clear(d)||d.ending==='shelf'&&d.out||d.ending==='pass'&&d.shown&&!d.out||
     done&&!ready(d))return null
  return Object.freeze(d)
}

function adjust(d,op,value) {
  const {stage}=d
  if(op==='back'){
    if(stage==='offer')return {...d,stage:'turn',out:false,shown:false}
    if(stage==='turn')return {...d,stage:'grip',turned:false,read:false,tucked:false}
    if(stage==='grip')return {...d,stage:'paper',tried:false}
    return null
  }
  if(op==='advance'){
    if(stage==='paper'&&d.crease.length===2)return {...d,stage:'grip'}
    if(stage==='grip'&&fits(d))return {...d,stage:'turn'}
    if(stage==='turn'&&clear(d))return {...d,stage:'offer'}
    return null
  }
  if(stage==='paper'){
    if(op==='wrap'&&value!==d.wrap)return {...d,wrap:value,crease:''}
    if(op==='unfold'&&d.crease)return {...d,crease:d.crease.slice(0,-1)}
    if(op==='fold'&&['l','r'].includes(value)&&!d.crease.includes(value))return {...d,crease:d.crease+value}
  }
  if(op==='hand'&&value!==d.hand&&(stage==='paper'||stage==='grip'))return {...d,hand:value,tried:false}
  if(stage==='grip'){
    if(op==='strap'&&value!==d.strap)return {...d,strap:value,tried:false}
    if(op==='lift'&&value!==d.lift)return {...d,lift:value,tried:false}
    if(op==='test'&&!d.tried)return {...d,tried:true}
  }
  if(stage==='turn'){
    if(op==='mirror')return {...d,hand:flip(d.hand),strap:flip(d.strap),turned:false,read:false}
    if(op==='turn'&&!d.turned)return {...d,turned:true}
    if(op==='read'&&d.turned&&!d.read)return {...d,read:true}
    if(op==='lift'&&value!==d.lift)return {...d,lift:value,read:false}
    if(op==='tuck'&&d.turned&&d.wrap===1)return {...d,tucked:!d.tucked,read:false}
  }
  if(stage==='offer'){
    if(op==='ending'&&value!==d.ending)return {...d,ending:value,out:false,shown:false}
    if(d.ending==='pass'){
      if(op==='rotate'&&!d.out)return {...d,out:true}
      if(op==='reach'&&d.out&&!d.shown)return {...d,shown:true}
    }else{
      if(op==='slot'&&value!==d.slot)return {...d,slot:value,shown:false}
      if(op==='curl')return {...d,face:flip(d.face),shown:false}
      if(op==='check'&&!d.shown)return {...d,shown:true}
    }
  }
  return null
}

// Only the paper pattern and rehearsal checkpoints are persisted. No partner,
// inventory, latitude, room or character pose is stored in the draft.
export function createJournal({key,storage=()=>localStorage,here=()=>false}){
  const listeners=new Set()
  let saved={},temporary=false
  try{
    const raw=storage().getItem(key)
    const data=raw?.length<2048&&JSON.parse(raw)
    if(data?.v===1)saved=data
  }catch{temporary=true}
  let state=Object.freeze({
    draft:sanitize(saved.draft),kept:sanitize(saved.kept,true),temporary,active:false,
  })
  function publish(patch,persist=true){
    const next={...state,...patch}
    if(persist){
      try{
        storage().setItem(key,JSON.stringify({v:1,draft:next.draft,kept:next.kept}))
        next.temporary=false
      }catch{next.temporary=true}
    }
    state=Object.freeze(next)
    for(const fn of listeners)fn()
    return true
  }
  function start(){
    return !state.active&&publish({active:true,draft:state.draft||sanitize(first())},!state.draft)
  }
  const pause=()=>state.active&&publish({active:false},false)
  function act(d,op,value){
    if(!state.active||!d||d!==state.draft||op!=='back'&&!here(d.stage))return false
    if(op==='finish')return ready(d)&&publish({active:false,draft:null,kept:d})
    const draft=sanitize(adjust(d,op,value))
    return !!draft&&publish({draft})
  }
  function erase(kind,memo){
    if(!['kept','draft'].includes(kind)||!memo||state[kind]!==memo)return false
    return publish(kind==='draft'?{draft:null,active:false}:{kept:null})
  }
  return {
    getState:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    start,pause,act,erase,
  }
}
