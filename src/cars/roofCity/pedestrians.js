import * as T from 'three'
import { prefab, shade, unlit } from './shapes.js'
import { seeded } from './streets.js'
import { uploadPrefix } from './visibility.js'

// Each segment ends at a kerb, a shelter or the landing of a footbridge.
// Crossing groups share the traffic lights' half-cycle and wait behind
// the kerb on red. Shennan is crossed by the flower bridge.
const paths = [
  [-29,-22.2,56,-22.2,16],[-50,-49.62,21,-49.62,13],
  [24.2,-47.38,35,-47.38,5],[37,-49.62,55,-49.62,4],
  [-55.9,-22,-55.9,25,9],[-87.99,-22,-87.99,25,9],
  [58.82,-22,58.82,2.1,6],[58.82,10.56,58.82,26.34,3],
  [99.46,-22,99.46,-10.31,3],[99.46,10.56,99.46,26.34,4],
  [56.4,6.45,100.76,6.45,9,7.2],[27,6.4,52,6.4,5],
  [36.81,-14.6,36.81,15.8,5],
  [-44.71,-17.89,-26.35,-17.89,4],[23.8,-12.78,23.8,12.42,4],
  [60.74,-47.87,60.74,-24.24,3,0,18],[-58.79,-47.87,-58.79,-24.24,3,0,18],
  [-85.06,-47.87,-85.06,-24.24,2,0,18],[-85,-23.95,-59.11,-23.95,3,0,0],
  [-85,-48.12,-59.11,-48.12,3,0,0],
]
const shirts = [0xefbc65,0x75bfdc,0x566889,0xd6e8f2,0xde7567,0xf2deb5,0x294d66,0x212e42]

export function pedestrians(group,view) {
  const rand = seeded(857), people = []
  for (const [x,z,x1,z1,n,y=0,light] of paths) {
    const direction = Math.atan2(x1-x,z1-z)
    for (let i=0;i<n;i++) {
      const side = light === undefined ? (rand()-.5)*(y>6 ? 2.75 : 1.14) : (i-(n-1)*.5)*.56
      people.push({
        x:x+Math.cos(direction)*side, z:z-Math.sin(direction)*side, y, dx:x1-x, dz:z1-z, direction,
        light, scale:.86+rand()*.22, color:new T.Color(shirts[Math.floor(rand()*shirts.length)]),
        start:light===undefined ? (i+rand()*.51)/n+Math.floor(rand()*2) : rand()*1.07,
        speed:(.88+rand()*.68)/Math.hypot(x1-x,z1-z), stride:rand()*Math.PI*2
      })
    }
  }
  const material=unlit({vertexColors:true})
  const make=(g,count,mat=material)=>{
    const mesh=new T.InstancedMesh(g,mat,count)
    mesh.frustumCulled=false
    mesh.visible=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(mesh)
    return mesh
  }
  const shirtsMesh=make(shade(new T.BoxGeometry(.451,.544,.286).translate(0,1.149,0)),people.length)
  const heads=make(prefab((part,box)=>{
    part(new T.SphereGeometry(.187,7,5),0xe2ab8a,0,1.593,.04)
    part(new T.SphereGeometry(.194,7,5),0x221d28,0,1.678,-.008)
    box(0x33445a,0,1.17,-.167,.29,.387,.139)
  }),people.length)
  const limbs=make(prefab((part,box)=>{
    box(0x25384d,0,-.403,0,.172,.785,.164)
    box(0x8897a5,0,-.8,.045,.17,.132,.236)
  }),people.length*2)
  const arms=make(prefab((part,box)=>{
    box(0xcfa583,0,-.34,0,.119,.66,.122)
  }),people.length*2)
  const c=document.createElement('canvas')
  c.width=c.height=32
  const ctx=c.getContext('2d'), halo=ctx.createRadialGradient(16,16,0,16,16,16)
  halo.addColorStop(0,'#06101ed8'); halo.addColorStop(1,'#06101e00')
  ctx.fillStyle=halo;ctx.fillRect(0,0,32,32)
  const shadow=make(new T.PlaneGeometry(1.07,1.39).rotateX(-Math.PI/2),people.length,unlit({
    map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-1,polygonOffsetFactor:-.5
  }))
  const world=new T.Matrix4(), local=new T.Matrix4(), m=new T.Matrix4()
  const scale=new T.Vector3()
  shirtsMesh.name='street/pedestrians'
  shirtsMesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(people.length*3),3).setUsage(T.DynamicDrawUsage)
  heads.instanceMatrix=shirtsMesh.instanceMatrix
  const parts=[shirtsMesh,heads,limbs,arms,shadow]
  return function update(time) {
    const shadows=view.effects>=2
    let count=0
    for (let i=0;i<people.length;i++) {
      const p=people[i], crossing=p.light!==undefined
      const t=crossing ? ((time-p.light-p.start+72)%72)/36 : (p.start+time*p.speed)%2
      const returnTrip=t>=1, elapsed=36*(t%1)
      const progress=crossing ? Math.min(elapsed/14.71,1) : t%1
      const u=returnTrip ? 1-progress : progress
      const x=p.x+u*p.dx, z=p.z+u*p.dz
      if (view.distanceSq(x,p.y+1,z)>view.walkRange || !view.intersects(x,p.y+1,z,1.4)) continue
      const moving=!crossing||progress<1
      const sway=moving ? Math.sin(time*7.4+p.stride) : 0
      world.makeRotationY(p.direction+(returnTrip ? Math.PI : 0))
      world.scale(scale.setScalar(p.scale))
      if (shadows) shadow.setMatrixAt(count,world.setPosition(x,p.y+.028,z))
      shirtsMesh.setMatrixAt(count,world.setPosition(x,p.y+.018+Math.abs(sway)*.032,z))
      shirtsMesh.setColorAt(count,p.color)
      for (let j=0;j<2;j++) {
        const s=j*2-1
        local.makeRotationX(s*sway*.38).setPosition(s*.112,.88,0)
        limbs.setMatrixAt(count*2+j,m.multiplyMatrices(world,local))
        local.makeRotationX(-s*sway*.33).setPosition(s*.267,1.388,0)
        arms.setMatrixAt(count*2+j,m.multiplyMatrices(world,local))
      }
      count++
    }
    for (let i=0;i<parts.length;i++) {
      const mesh=parts[i]
      mesh.count=mesh===limbs || mesh===arms ? count*2 : count
      mesh.visible=count>0 && (mesh!==shadow || shadows)
      if (mesh.visible && mesh!==heads) uploadPrefix(mesh.instanceMatrix,mesh.count)
    }
    if (count) uploadPrefix(shirtsMesh.instanceColor,count)
  }
}
