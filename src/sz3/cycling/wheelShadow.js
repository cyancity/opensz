import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedMesh,
  MathUtils, Matrix4, Mesh, MeshBasicMaterial,
} from 'three'
import {cm, rear, front, stem} from './art/layout.js'
import {streetFloorAt} from '../geo/streetFloor.js'

const back=rear*cm, nose=front*cm, fork=(front-stem)*cm
const clearance=.0015
const segments=12
// 横向、纵向半径与透明度。把最深的部分收在胎底，外圈仍透出砖缝。
const rings=[
  [.005,.014,.28],
  [.012,.033,.13],
  [.021,.051,.043],
  [.030,.066,0],
]
const patch=[[0,0,.37]]
for(const [width,length,alpha] of rings){
  for(let i=0;i<segments;i++){
    const angle=i*2*Math.PI/segments
    patch.push([width*Math.sin(angle),length*Math.cos(angle),alpha])
  }
}

function geometry(count){
  const g=new BufferGeometry(),index=[]
  for(let k=0;k<count;k++){
    const center=k*patch.length
    for(let i=0;i<segments;i++){
      let a=center+1+i,b=center+1+(i+1)%segments
      index.push(center,a,b)
      for(let j=1;j<rings.length;j++){
        index.push(a,a+segments,b,b,a+segments,b+segments)
        a+=segments;b+=segments
      }
    }
  }
  const size=count*patch.length
  g.setAttribute('position',new BufferAttribute(new Float32Array(size*3),3))
  g.setAttribute('color',new BufferAttribute(new Float32Array(size*4),4))
  g.setIndex(index)
  return g
}

function material(){
  return new MeshBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4,
  })
}

function place(g,k,x,y,z,turn,opacity,inward=0){
  const {position,color}=g.attributes
  const s=Math.sin(turn),c=Math.cos(turn)
  for(let i=0;i<patch.length;i++){
    const [u,v,a]=patch[i],j=k*patch.length+i
    position.setXYZ(j,x+c*u+s*v,y,z-s*u+c*v)
    // 灰蓝底色限制夜景叠暗，骑行时再削弱靠近人物中心软影的一端。
    const fade=1-.65*MathUtils.smoothstep(v*inward,.01,.06)
    color.setXYZW(j,.019,.032,.051,a*opacity*fade)
  }
}

function releaseMesh(mesh){
  mesh.dispose?.()
  mesh.geometry.dispose()
  mesh.material.dispose()
}

// 同一组车位矩阵，不分车色。原生车位整车同高，异地停车才需逐轮查询铺装。
export function makeStandShadows(capacity){
  const g=geometry(1),matrix=new Matrix4()
  place(g,0,0,0,0,0,1)
  const mesh=new InstancedMesh(g,material(),capacity*2)
  mesh.name='停放单车轮影'
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.count=0
  mesh.visible=false
  function put(i,along,pose,relocated){
    const m=pose.elements
    const x=m[12]+m[8]*along,z=m[14]+m[10]*along
    const y=relocated?streetFloorAt(x,z)+clearance:m[13]
    matrix.copy(pose).setPosition(x,y,z)
    mesh.setMatrixAt(i,matrix)
  }
  function add(i,pose,relocated){
    put(i*2,back,pose,relocated)
    put(i*2+1,nose,pose,relocated)
  }
  function finish(count){
    mesh.count=count*2
    mesh.visible=count>0
    if(count)mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,add,finish,dispose(){
    mesh.removeFromParent()
    releaseMesh(mesh)
  }}
}

// 独立水平网格，不继承车架的侧倾和抬把。只在局部接地点或浓度变化时上传。
export function makeRideShadows(floorAt=streetFloorAt){
  const g=geometry(2),mesh=new Mesh(g,material())
  mesh.name='骑行单车轮影'
  mesh.frustumCulled=false
  mesh.visible=false
  const {position,color}=g.attributes
  position.setUsage(DynamicDrawUsage)
  color.setUsage(DynamicDrawUsage)
  let lastBack,lastFront,lastTurn,lastLift,lastY
  function update({x,y,z},{yaw,turn=0,lift=0}){
    mesh.visible=true
    const samePose=turn===lastTurn&&lift===lastLift&&y===lastY
    if(samePose&&mesh.position.x===x&&mesh.position.z===z&&mesh.rotation.y===yaw)return
    mesh.position.set(x,clearance,z)
    mesh.rotation.y=yaw
    const s=Math.sin(yaw),c=Math.cos(yaw)
    const dx=-fork*Math.sin(turn)
    const dz=back+(nose-back+fork*(Math.cos(turn)-1))*Math.cos(lift)
    const by=floorAt(x+s*back,z+c*back)
    const fy=floorAt(x+s*dz+c*dx,z+c*dz-s*dx)
    if(samePose&&by===lastBack&&fy===lastFront)return
    lastBack=by;lastFront=fy;lastTurn=turn;lastLift=lift;lastY=y
    const rearAlpha=.82*(1-MathUtils.smoothstep(y-by,.004,.065))
    const frontAlpha=.82*(1-MathUtils.smoothstep(Math.max(0,y-fy)+(nose-back)*Math.sin(lift),.004,.041))
    place(g,0,0,by,back,0,rearAlpha,1)
    place(g,1,dx,fy,dz,-turn,frontAlpha,-1)
    position.needsUpdate=color.needsUpdate=true
  }
  return {mesh,update,dispose:()=>releaseMesh(mesh)}
}
