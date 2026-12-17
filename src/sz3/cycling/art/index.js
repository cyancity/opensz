import {Group,Mesh,MeshStandardMaterial} from 'three'
import {Parts} from './parts.js'
import {chassis,steering,wheel,crank,pedal} from './bicycle.js'
import {cm,front,rear,radius,stem,crankY,crankZ,crankR,pedalX,attitude,pedalPoint} from './layout.js'
export {ridePose} from './rider.js'

export function makeCycle({color='#19b8df',stand=false}={}){
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.15})
  const geometries=new Set()
  function mesh(name,parts,parent,x=0,y=0,z=0){
    const geometry=parts instanceof Parts?parts.geometry(stand?cm:1):parts
    geometries.add(geometry)
    const result=new Mesh(geometry,material)
    result.name=name
    result.position.set(x,y,z)
    result.castShadow=!stand
    result.receiveShadow=true
    parent?.add(result)
    return result
  }
  function dispose(){
    for(const geometry of geometries)geometry.dispose()
    geometries.clear()
    material.dispose()
  }
  const body=new Parts(stand)
  chassis(body,color)
  if(stand){
    steering(body.at(0,0,stem),color)
    for(const z of [rear,front])wheel(body.at(0,radius,z),color)
    crank(body.at(0,crankY,crankZ),color)
    for(const side of [-1,1])pedal(body.at(side*pedalX,crankY-side*crankR,crankZ))
    return {root:mesh('cycle-stand',body),step(){},dispose}
  }
  const root=new Group()
  root.name='cycle'
  const frame=mesh('chassis',body,root)
  frame.scale.setScalar(cm)
  const bars=new Parts(false),rim=new Parts(false),drive=new Parts(false),deck=new Parts(false)
  steering(bars,color)
  wheel(rim,color)
  crank(drive,color)
  pedal(deck)
  const fork=mesh('steering',bars,frame,0,0,stem)
  const back=mesh('rear',rim,frame,0,radius,rear)
  const ahead=mesh('front',back.geometry,fork,0,radius,front-stem)
  const chain=mesh('crank',drive,frame,0,crankY,crankZ)
  const left=mesh('pedal-left',deck,frame)
  const right=mesh('pedal-right',left.geometry,frame)
  function step(f={}){
    const {pedal=0,wheel=0,turn=0}=f
    attitude(frame.quaternion,frame.position,f)
    frame.position.multiplyScalar(cm)
    fork.rotation.y=-turn
    ahead.rotation.x=back.rotation.x=wheel
    chain.rotation.x=pedal
    pedalPoint(left.position,1,pedal)
    pedalPoint(right.position,-1,pedal)
  }
  step()
  return {root,step,dispose}
}
