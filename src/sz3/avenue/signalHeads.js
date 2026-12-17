import { signalTime } from './trafficView.js'
import * as T from 'three'
import { batch } from './streetKit.js'
import { ROAD_Y, signalAt } from './axis.js'
import { avenueMount, avenuePoles, corePoles } from './trafficSignals.js'
import { phaseSeconds, walkColor } from './signalTiming.js'
import { crosswalkBars } from './crosswalks.js'
import { crossingFaces, WALK_HEAD, WALK_POST } from './crossingHeads.js'

const steel='#738188', dark='#20292f'
const colors={green:new T.Color('#29ffd3'),yellow:new T.Color('#ffc14e'),
  red:new T.Color('#ff3824'),off:new T.Color('#16232e')}

// 固定实例序号。杆、臂和透镜一起显示，单面透镜避免从背面看见对向灯色。
export function signalHeads(group,frame,post,line,crosswalk=line) {
  for(const {x,z,w,h,yaw} of crosswalkBars()) crosswalk('#eaeae3',x,z,w,h,yaw)
  const core=new T.Group()
  group.add(core)
  const coreBox=batch(core,new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.82}))
  function lenses(parent) {
    return batch(parent,new T.CircleGeometry(1,16),new T.MeshBasicMaterial({toneMapped:false}))
  }
  const mainLens=lenses(group), coreLens=lenses(core)
  const heads=[],companions=[],offsets=new Map([[mainLens,0],[coreLens,0]])
  function head(box,lens,x,y,z,yaw,width,height,depth,read,walk=false) {
    box(dark,x,y,z,width,height,depth,yaw)
    const sn=Math.sin(yaw),cs=Math.cos(yaw),front=depth/2+.003
    const radius=walk ? WALK_HEAD.radius : height*.258
    const lamps=walk?['red','green']:['red','yellow','green']
    for(let k=0;k<lamps.length;k++) {
      const u=walk?0:(k-1)*width*.29
      const v=walk?(.5-k)*WALK_HEAD.gap:0
      lens('#16232e',x+sn*front+cs*u,y+v,z+cs*front-sn*u,radius,radius,1,yaw)
    }
    const start=offsets.get(lens)
    offsets.set(lens,start+lamps.length)
    const h={read,lamps,start,core:lens===coreLens}
    if(read) heads.push(h)
    return h
  }
  function walkHead(box,lens,{x,z,yaw,base},read) {
    const {width,height,depth,y}=WALK_HEAD
    if(base!=null){
      // 福华三路矩形立柱复用随街区剔除的灯箱批次，深南大道用原有圆杆批次。
      const core=lens===coreLens
      const stand=core?box:post, scale=core?2:1
      const radius=WALK_POST.radius*scale, foot=WALK_POST.base*scale
      const low=base-.008, high=y+.025
      stand(steel,x,(low+high)/2,z,radius,high-low,radius,yaw)
      stand('#46515a',x,low+.034,z,foot,.068,foot,yaw)
    }
    const inset=.026
    box('#18232a',x+Math.sin(yaw)*inset,y,z+Math.cos(yaw)*inset,width,height,.017,yaw)
    return head(box,lens,x,y,z,yaw,WALK_HEAD.faceW,WALK_HEAD.faceH,depth,read,true)
  }
  function auxiliary(p,box,lens) {
    const {x,z,dir,arm,stop,period}=p
    if(arm) head(box,lens,x,1.07,z,dir>0?Math.PI:0,.43,.158,.098,arm.color)
    const {ends}=crossingFaces.get(p)
    const h=walkHead(box,lens,ends[0],t=>walkColor(phaseSeconds(stop,t,period),period))
    // 后补对岸的一组，沿用原灯序号。只读一次相位，变灯时一起更新两端。
    if(ends[1]) companions.push(()=>{h.other=walkHead(box,lens,ends[1],null).start})
  }
  for(const p of avenuePoles) {
    const {x,z,dir,arm,stop}=p
    const center=z-dir*1.77
    // 横梁从柱顶伸过灯箱远端，压住箱顶 6 cm。正反两面都能看见连接处。
    const {bottom,top,beamY,offset,width,height,span}=avenueMount
    post(steel,x,(top+bottom)/2,z,.033,top-bottom,.033)
    post('#46515a',x,ROAD_Y+.069,z,.058,.16,.058)
    frame(steel,x,beamY,center+dir*offset,width,height,span)
    head(frame,mainLens,x,1.74,center,-Math.PI/2*dir,.59,.217,.12,t=>signalAt(stop,t))
    auxiliary(p,frame,mainLens)
    if(arm) line('#eaeae3',arm.x+arm.ux*arm.length/2,arm.z+arm.uz*arm.length/2,
      arm.length,.074,-Math.atan2(arm.uz,arm.ux))
  }
  // 福华三路的杆和主灯由 CoreStreets 绘制，附属灯采用相同的可见范围。
  for(const p of corePoles) auxiliary(p,coreBox,coreLens)
  for(const add of companions) add()
  coreBox.flush()
  const main=mainLens.flush(), secondary=coreLens.flush()
  for(const h of heads) h.mesh=h.core?secondary:main
  return (time,camera)=>{
    time=signalTime(time)
    const {x,z}=camera.position
    core.visible=x*x+(z+54)**2<210**2
    for(const h of heads) {
      if(h.core && !core.visible) continue
      const cue=h.read(time)
      if(cue===h.last) continue
      h.last=cue
      for(let k=0;k<h.lamps.length;k++) {
        const color=h.lamps[k]===cue?colors[cue]:colors.off
        h.mesh.setColorAt(h.start+k,color)
        if(h.other!=null) h.mesh.setColorAt(h.other+k,color)
      }
      h.mesh.instanceColor.needsUpdate=true
    }
  }
}
