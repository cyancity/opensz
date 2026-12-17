import {p0Sample} from './qualityProbe/samples.js'
import {repairProgress} from './carCondition.js'

// One point batch for the entire street fleet. Positive mode = smoke density,
// -1 = spark, -2 = repair ring, age carries progress for the latter.
export const PARTICLES_PER_CAR=56
export function smokeCount(health,effects){
  if(!(health<=50))return 0
  const base=10+Math.max(0,Math.min(3,Math.floor(effects||0)))*2
  return health<=0?base*3:health<=30?base*2:base
}

export function makePuffs(capacity){
  const count=capacity*PARTICLES_PER_CAR
  return {positions:new Float32Array(count*3),params:new Float32Array(count*2)}
}

// R3F copies the incoming uniform records onto the mounted shader. Updating
// the JSX input object leaves the GPU at its initial 0px viewport height.
// Use drawing-buffer pixels, including DPR and the active resolution scale.
export function syncPuffs(points,count,bufferHeight){
  points.visible=count>0
  const g=points.geometry
  g.setDrawRange(0,count)
  if(!count)return
  points.material.uniforms.screen.value=bufferHeight
  g.attributes.position.needsUpdate=true
  g.attributes.parameters.needsUpdate=true
}

function put(data,i,x,y,z,age,mode){
  data.positions[i*3]=x
  data.positions[i*3+1]=y
  data.positions[i*3+2]=z
  data.params[i*2]=age
  data.params[i*2+1]=mode
}
export function fillPuffs(data,vehicles,effects,t,now){
  if(import.meta.env?.DEV)p0Sample?.beginSmoke(vehicles)
  let index=0
  for(let c=0;c<vehicles.length;c++){
    const start=index,v=vehicles[c],health=v.condition
    if(!(health<100))continue
    const n=smokeCount(health,effects)
    const progress=v.repairAt&&!v.driving
    if(!n&&!progress)continue
    // A modded fleet may exceed the scene budget. Do not issue a draw call
    // beyond the allocated vertex buffers even if all vehicles fail at once.
    if((index+n+(health<=30?4:0)+(progress?1:0))*2>data.params.length)break
    const y=(v.groundY??.061)+(v.y||0)*.2
    const x=v.x*.2,z=v.z*.2
    const sn=Math.sin(v.yaw),cs=Math.cos(v.yaw)
    const offset=v.spec?.smokeZ??1.32
    const fx=x+sn*offset*.2,fz=z+cs*offset*.2
    const fy=y+(v.kind==='moto'?.138:.187)
    const dense=health<=0?3:health<=30?2:1
    // Keep the plume anchored to the hood at speed with a short downwind trail.
    const drift=.2*Math.min(.34,4/(1+Math.abs(v.speed||0)))
    const dx=(v.vx||0)*drift,dz=(v.vz||0)*drift
    for(let i=0;i<n;i++){
      const age=(i*.618034+t*(.54+dense*.08)+c*.19)%1
      const a=i*4.93+t*1.6+c
      const k=.018+age*.119
      put(data,index++,fx+Math.sin(a)*k+age*(.058-dx),
        fy+age*(.43+dense*.12)+.012*Math.cos(a),fz+Math.cos(a)*k-age*dz,age,dense)
    }
    if(health<=30){
      const blink=(t*.74+c*.39)%1
      if(blink<.16){
        const f=blink/.16
        for(let j=0;j<4;j++){
          const a=j*2.36+Math.floor(t*.74+c*.39)
          put(data,index++,fx+.14*Math.cos(a)*f,fy+.035+f*(.35-.21*f),
            fz+.14*Math.sin(a)*f,f,-1)
        }
      }
    }
    if(progress){
      const height=(v.spec?.height??1.6)*.2+.15
      put(data,index++,x,y+height,z,repairProgress(v,now),-2)
    }
    if(import.meta.env?.DEV)p0Sample?.smoke(v,data.params,start,index)
  }
  return index
}
