// 跟随 futian-osm.json 的局部米制坐标。南北两幅福华三路各宽 14m，
// 中心四路由南向北、中心五路由北向南，中心三、六路只在北侧接入。
import osm from '../../../sz/futian-osm.json' with {type:'json'}
import { throughWalks, signalNodes, sideCrossings, dropOffs } from './osmWays.js'
import { FUHUA_PERIOD, phaseSeconds, mainColor, stopLine } from '../../avenue/signalTiming.js'

export const WEST=-304, EAST=302, HALF=14
export const mintian=-693.3, yitianWest=-373.5, yitianEast=-331.5
export const NORTH=-414, SOUTH=-141
// 现有次干道 0.25m、角色基面 0.34m、皇庭地坪 0.348m。道路标线低于鞋底。
// 漆面仅高出 6 mm。近地掠视时靠材质的额外深度偏移分层，避免把薄漆描成厚棱。
export const ROAD=.286, PAINT=ROAD+.006, WALK=.337, CURB=.36
export const SERVICE=.378
export const LANE_M=3.55, DIRECTION_M=6.95, LANES=3
export const laneOffset=l=>DIRECTION_M+(l-1)*LANE_M
export const FLOW_WEST=-78.5, FLOW_EAST=110

function profile(list,vertical=false) {
  const points=list.flatMap(r=>r.p.map(([x,z])=>vertical?[z,x]:[x,z])).sort((a,b)=>a[0]-b[0])
  const line=points.filter((p,i)=>!i || p[0]-points[i-1][0]>.01)
  return u=>{
    let lo=0,hi=line.length-1
    while(hi-lo>1) {
      const i=(lo+hi)>>1
      if(u<line[i][0]) hi=i
      else lo=i
    }
    const [a,b]=line[lo], [c,e]=line[hi]
    return b+(u-a)*(e-b)/(c-a)
  }
}
const main=osm.roads.filter(r=>r.n==='福华三路' && r.w===14)
const north=profile(main.filter(r=>r.p[0][0]>r.p.at(-1)[0]))
const south=profile(main.filter(r=>r.p[0][0]<r.p.at(-1)[0]))
export const medianZ=x=>(north(x)+south(x))*.5
export const mainPoint=(x,v)=>[x,medianZ(x)+v]

// 西段分段铺装与北广场接驳道的轮廓同时供渲染、脚底采样使用。
export function westBlocks(d){
  const runs=d<0?
    [[mintian,-500.8],[-483.4,-480.4],[-461.2,yitianWest]]:
    [[mintian,-504.4],[-486,-478.3],[-458.3,yitianWest]]
  runs.push([yitianEast,WEST])
  return runs.map(([a,b])=>{
    const forecourt=d>0 && b===WEST
    const side=d*HALF, back=side+d*(forecourt?16.5:3.15)
    const outline=[]
    const n=Math.ceil((b-a)/3)
    for(let i=0;i<=n;i++)outline.push(mainPoint(a+i*(b-a)/n,side))
    for(let i=n;i>=0;i--)outline.push(mainPoint(a+i*(b-a)/n,back))
    return {a,b,side,forecourt,outline}
  })
}

export const dropLanes=dropOffs.map(({points})=>{
  const edge=([x,z])=>z-medianZ(x)
  const path=[]
  for(let i=0;i<points.length;i++){
    const p=points[i],q=points[i+1]
    if(edge(p)>10.9) path.push(p)
    if(q && (edge(p)>10.9)!==(edge(q)>10.9)){
      const t=(10.9-edge(p))/(edge(q)-edge(p))
      path.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
    }
  }
  const rim=path.map(([x,z],i)=>{
    const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)]
    const yaw=Math.atan2(b[1]-a[1],b[0]-a[0])
    const w=Math.min(2.95,.45+(z-medianZ(x)-10.9)*.81)
    return side=>[x-Math.sin(yaw)*side*w,z+Math.cos(yaw)*side*w]
  })
  return {path,rim}
})
export const outsideFuhua=({x,z})=>x<FLOW_WEST || x>FLOW_EAST || z< -52 || z> -32 ||
  Math.abs(z*5-medianZ(x*5))>HALF+.25

export const junctions=['中心三路','中心四路','中心五路','中心六路'].map((name,i)=>{
  const roads=osm.roads.filter(r=>r.n===name)
  const xAt=profile(roads,true)
  const through=i===1||i===2
  const half=roads[0].w/2
  const x=xAt(medianZ(xAt(-210)))
  const direction=[0,-1,1,-1][i]
  return {name,xAt,half,x,through,direction,signal:signalNodes.find(s=>s.name===name)}
})

// distance 为离开大道边线的纵向距离，offset 始终向东为正。
// 用同一个函数投影柏油面、路缘、标线和步道，接缝处也保持约 1° 的真实偏转。
export function armPoint(j,d,distance,offset=0) {
  let x=j.x+offset
  for(let k=0;k<2;k++) x=j.xAt(medianZ(x)+d*(HALF+distance))+offset
  return mainPoint(x,d*(HALF+distance))
}
export const depth=(j,d)=>d*((d<0?NORTH:SOUTH)-medianZ(j.x))-HALF
export const arms=d=>junctions.filter(j=>d<0 || j.through)
export const crossings=throughWalks.map(({points,way})=>{
  const xAt=profile([{p:points}],true)
  return {way,points,xAt,atOffset:v=>xAt(medianZ(xAt(-208))+v)}
})
export function crossingDepth(j,d) {
  const p=sideCrossings[j.name], i=d<0?0:2
  return d*(p[i+1]-medianZ(p[i]))-HALF
}
export const roadSignals=signalNodes.map(({name,west,east},i)=>({
  name,x:(east+west)/10,half:(east-west)/10,offset:5+8*i,
}))
export function fuhuaSignal(stop,t) {
  return mainColor(phaseSeconds(stop,t,FUHUA_PERIOD))
}
export const signalPoles=roadSignals.flatMap(stop=>[-1,1].map(dir=>{
  const x=stopLine(stop,dir)*5
  return {dir,stop,x,z:medianZ(x)+dir*(HALF+.51)}
}))
export const branchStopDepth=(j,d)=>crossingDepth(j,d)+2.65

// 人行道接到既有广场铺装外边缘，四周桥墩、门前花池和水景保持原有坐标。
export function footBlocks(d) {
  const sides=[null,...arms(d),null]
  const blocks=[]
  for(let i=1;i<sides.length;i++){
    const left=sides[i-1],right=sides[i]
    const a=left ? armPoint(left,d,0,left.half)[0] : WEST
    const b=right ? armPoint(right,d,0,-right.half)[0] : EAST
    const cap=d<0?NORTH:SOUTH
    const points=[]
    const n=Math.ceil((b-a)/3)
    for(let k=0;k<=n;k++) points.push(mainPoint(a+(b-a)*k/n,d*HALF))
    function flank(j,sign) {
      if(!j) return [[sign<0?EAST:WEST,cap]]
      const end=depth(j,d), side=[]
      for(let u=3;u<end-1;u+=3) side.push(armPoint(j,d,u,sign*j.half))
      side.push([j.xAt(cap)+sign*j.half,cap])
      return side
    }
    points.push(...flank(right,-1))
    const frontage=d<0 && a<0 && b>0
    if(frontage) {
      points.push([117,NORTH],[117,-235],[77,-235],[77,-224.32],
        [-89,-224.32],[-89,-232],[-130,-232],[-130,NORTH])
    }
    points.push(...flank(left,1).reverse())
    blocks.push({points,a,b,frontage,left,right})
  }
  return blocks
}
