import { hasArm, laneAt } from './axis.js'

const ahead={tail:-.555,tip:.4,base:.12,span:.14,shaft:.063,wing:.062}
const branch={tail:0,tip:.267,base:.13,span:.118,shaft:.063,wing:.055}
const fork=-.18

// u 顺着车道，v 朝驾驶员右手边。小支箭与蓝牌共用接入方向。
function placement(stop,d,lane){
  const {x,z,yaw}=laneAt(stop.x-d*(stop.half+2.8),d,lane)
  const side=lane===0?-1:lane===3?1:0
  return {x,z,a:yaw-Math.PI/2,turn:side && hasArm(stop,d*side)?side:0}
}

// 保留中心线回调，供方向和净距检查。渲染只用下方的闭合轮廓。
export function laneArrow(stop,d,lane,line) {
  const {x,z,a,turn}=placement(stop,d,lane), c=Math.cos(a),s=Math.sin(a)
  function strokes({tail,tip,base,span,shaft,wing},project){
    const [u1,v1]=project(tip,0)
    for(const [from,offset,width] of [[tail,0,shaft],[base,-span,wing],[base,span,wing]]){
      const [u0,v0]=project(from,offset)
      const u=(u0+u1)/2,v=(v0+v1)/2,du=u1-u0,dv=v1-v0
      line(x+c*u+s*v,z-s*u+c*v,Math.hypot(du,dv),width,a-Math.atan2(dv,du))
    }
  }
  strokes(ahead,(u,v)=>[u,v])
  if(turn) strokes(branch,(u,v)=>[fork+v,u*turn])
}

// 翼内缘在杆边收口。外缘汇入唯一尖点，杆和两翼之间没有叠面。
function head({tip,base,span,shaft,wing}){
  const run=tip-base, k=wing/(2*Math.hypot(run,span)), r=shaft/2
  const inner=base-k*span, v=span-k*run
  const join=inner+(v-r)*run/span
  const half=[[join,-r],[inner,-v],[base+k*span,-span-k*run]]
  return [...half,[tip,0],...half.reverse().map(([u,v])=>[u,-v])]
}

function outline({x,z,a,turn},shape){
  const c=Math.cos(a),s=Math.sin(a),r=shape.shaft/2
  const path=[[shape.tail,-r],...head(shape),[shape.tail,r]]
  if(turn){
    // 支箭沿杆侧边接入，省掉藏在主杆内部的那一截。
    const points=head(branch).map(([u,v])=>[fork+v,turn*u])
    const joint=[[fork-branch.shaft/2,turn*r],...points,[fork+branch.shaft/2,turn*r]]
    if(turn<0) path.splice(1,0,...joint)
    else path.splice(-1,0,...joint.reverse())
  }
  return path.map(([u,v])=>[x+c*u+s*v,z-s*u+c*v])
}

export function laneArrowOutline(stop,d,lane){
  return outline(placement(stop,d,lane),ahead)
}

// 掉头标记原两翼中心为 (.23, ±.075)，保留原始朝向及长度。
const median={tail:-.32,tip:.23+.155*Math.cos(.54),base:.23-.155*Math.cos(.54),
  span:.075+.155*Math.sin(.54),shaft:.055,wing:.062}
export function medianArrowOutline(x,z,a){
  return outline({x,z,a},median)
}
