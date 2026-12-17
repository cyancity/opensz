import {useLayoutEffect,useMemo,useRef} from 'react'
import {Color,Object3D} from 'three'
import {useFrame} from '@react-three/fiber'
import {usePreview,project} from './session.js'
import {avenueHeight} from '../sz3/avenue/axis.js'
import {bridgeHeightAt} from '../sz3/collision/world.js'
import {expoGround} from '../sz3/geo/centralPlazaLayout.js'

const ground=({x,z})=>(avenueHeight(x,z)||bridgeHeightAt(x,z)||.068)+expoGround(x,z)
function structures(session){
  const boxes=[],leaves=[]
  for(const o of session.mod.objects){
    const p=project(o,session.anchor),yaw=session.anchor.yaw+o.yaw
    const y=ground(p)+o.y*.2,w=o.w*.2,h=o.h*.2,d=o.d*.2
    function part(a,b,c,width,height,depth,color=o.color,out=boxes){
      out.push({x:p.x+w*a*Math.cos(yaw)+c*d*Math.sin(yaw),z:p.z+c*d*Math.cos(yaw)-w*a*Math.sin(yaw),
        y:y+b*h,yaw,w:w*width,h:h*height,d:d*depth,color})
    }
    if(o.kind==='tree'){
      part(0,.25,0,.105,.5,.105,'#5b4837')
      part(0,.67,0,1,.66,1,o.color,leaves)
    }else if(o.kind==='bench'){
      part(0,.53,0,1,.13,1)
      part(0,.78,-.45,1,.44,.1)
      for(const x of [-.38,.38])part(x,.24,0,.1,.48,.83,'#2f4051')
    }else if(o.kind==='tower'){
      part(0,.5,0,1,1,1)
      for(let i=0;i<6;i++)part(0,(i+.64)/6,0,1.015,.086,1.015,'#496176')
    }else part(0,.5,0,1,1,1)
  }
  return {boxes,leaves}
}

function Batch({parts,leaf}){
  const ref=useRef()
  useLayoutEffect(()=>{
    if(!ref.current)return
    const obj=new Object3D(),tint=new Color()
    parts.forEach((p,i)=>{
      obj.position.set(p.x,p.y,p.z)
      obj.scale.set(p.w,p.h,p.d)
      obj.rotation.y=p.yaw
      obj.updateMatrix()
      ref.current.setMatrixAt(i,obj.matrix)
      ref.current.setColorAt(i,tint.set(p.color))
    })
    ref.current.instanceColor.needsUpdate=true
    ref.current.instanceMatrix.needsUpdate=true
    ref.current.computeBoundingSphere()
  },[parts])
  if(!parts.length)return null
  return <instancedMesh ref={ref} args={[undefined,undefined,parts.length]} receiveShadow>
    {leaf?<icosahedronGeometry args={[.5,1]}/>:<boxGeometry/>}
    <meshStandardMaterial roughness={.77}/>
  </instancedMesh>
}

function Marker({session}){
  const node=useRef(null)
  const points=useMemo(()=>session.mission.steps.map(s=>{
    const p=project(s,session.anchor)
    return [p.x,ground(p)+.035,p.z]
  }),[session])
  useFrame(()=>{
    const p=points[session.step]
    node.current.visible=!!p
    if(p)node.current.position.set(...p)
  })
  return <mesh ref={node} rotation-x={-Math.PI/2}><ringGeometry args={[.4,.48,36]}/><meshBasicMaterial color="#74ffcf" toneMapped={false}/></mesh>
}
export default function Preview(){
  const active=usePreview()
  const session=active?.ending?null:active
  const set=useMemo(()=>session&&structures(session),[session])
  if(!session)return null
  return <>
    <Batch parts={set.boxes}/><Batch parts={set.leaves} leaf/>
    {session.mission&&<Marker session={session}/>}
  </>
}
