import {Group} from 'three'
import {makeCycle,ridePose} from '../../cycling/art/index.js'
import {attitude,cm} from '../../cycling/art/layout.js'
import {makeCadence} from './cadence.js'

// Fixed indices mirror cycling/docks.js. Never load geometry by a peer URL.
const paint=['#19bba2','#ffba27','#3987ed']
const key=Symbol('shared-bicycles')
const noPick=()=>{}

function pieces(root){
  const list=[]
  root.traverse(o=>{
    if(!o.isMesh)return
    o.raycast=noPick
    o.castShadow=false
    list.push(o)
  })
  return list
}

// Each manager can own three detailed and three distant templates at most.
// Clones share buffers/materials and have independent joint transforms.
function template(bank,color,far){
  const id=color+(far?3:0)
  let t=bank.items[id]
  if(!t){
    t=makeCycle({color:paint[color],stand:far})
    t.parts=pieces(t.root)
    bank.items[id]=t
  }
  return t
}

export function makePeerCycle(pool){
  let bank=pool.get(key)
  if(!bank){
    bank={count:0,items:[]}
    pool.set(key,bank)
  }
  bank.count++
  const root=new Group(),cadence=makeCadence()
  const distant={pedal:0,speed:0,lean:0,lift:0,turn:0}
  let source,nearMesh,farMesh,parts,far=false,elapsed=0,scale=0
  root.name='同行 · 单车'
  root.visible=false

  function select(t){
    if(far&&!farMesh){
      farMesh=t.root.clone()
      farMesh.raycast=noPick
      root.add(farMesh)
    }
    if(!far&&!nearMesh){
      nearMesh=t.root.clone()
      parts=pieces(nearMesh)
      root.add(nearMesh)
    }
    if(farMesh)farMesh.visible=far
    if(nearMesh)nearMesh.visible=!far
    const nodes=far?[farMesh]:parts
    for(let i=0;i<nodes.length;i++){
      nodes[i].geometry=t.parts[i].geometry
      nodes[i].material=t.parts[i].material
    }
    source=t
  }

  function frame(s,dt,d,actor,model){
    const start=!root.visible
    root.visible=true
    root.position.copy(model.position)
    root.quaternion.copy(model.quaternion)
    const f=cadence.advance(s,dt)
    far=d>(far?16:20)
    const t=template(bank,s.left<=2?s.left:0,far)
    const changed=t!==source
    if(changed)select(t)
    elapsed+=dt
    let pose=f
    if(far){
      // One mesh, one pass and a fixed crank beyond 20 m. Keep world
      // transforms smooth even when only solving distant limbs at 12 Hz.
      if(!start&&!changed&&scale===model.scale.y&&elapsed<1/12)return
      distant.lean=f.lean
      distant.lift=f.lift
      distant.speed=f.speed
      attitude(farMesh.quaternion,farMesh.position,distant)
      farMesh.position.multiplyScalar(cm)
      pose=distant
    }else{
      t.step(f)
      for(let i=0;i<parts.length;i++){
        parts[i].position.copy(t.parts[i].position)
        parts[i].quaternion.copy(t.parts[i].quaternion)
      }
    }
    scale=model.scale.y
    actor.pose(Math.min(elapsed,.1),0,false,null)
    ridePose(actor,model,scale,pose)
    elapsed=0
  }

  function hide(actor){
    if(!root.visible)return
    root.visible=false
    ridePose(actor,null,0)
    cadence.reset()
    elapsed=0
  }

  function dispose(){
    root.removeFromParent()
    if(--bank.count>0)return
    for(const t of bank.items)t?.dispose()
    pool.delete(key)
  }
  return {root,frame,hide,dispose}
}
