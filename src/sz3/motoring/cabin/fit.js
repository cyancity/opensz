import {makeOccupants} from './occupants.js'

// Only the visible glass of this instance changes. The shell cache, other
// drivers sharing this model and the paint underneath retain their materials.
function windows(root){
  const panes=[],blends=new Map()
  root.traverseVisible(part=>{
    const m=part.material
    if(!part.isMesh||!m?.transparent||m.depthWrite||m.opacity<=.41||m.color?.getHex()!==0x142033)return
    let glass=blends.get(m)
    if(!glass){
      glass=m.clone()
      glass.opacity=.41
      blends.set(m,glass)
    }
    part.material=glass
    panes.push([part,m,glass])
  })
  return ()=>{
    for(const [part,original,glass] of panes)if(part.material===glass)part.material=original
    for(const glass of blends.values())glass.dispose()
  }
}

// The parent and the body may differ for a remote vehicle. The outer parent
// supplies the metres-to-world scale, never the already transformed body.
export function mountCabin(parent,model,body=parent){
  const cabin=makeOccupants(model)
  if(!cabin)return null
  const restore=windows(body)
  parent.add(cabin.root)
  let mounted=true
  return {setCount:cabin.setCount,dispose(){
    if(!mounted)return
    mounted=false
    restore()
    cabin.dispose()
  }}
}

export function createDriverCabin(){
  let old=null,cabin=null
  function update(vehicle,two=false){
    const parent=vehicle?.group??null
    if(old!==parent){
      cabin?.dispose()
      cabin=parent?mountCabin(parent,vehicle.spec?.id||vehicle.id):null
      old=parent
    }
    cabin?.setCount(two?2:1)
  }
  return {update,dispose:()=>update(null)}
}
