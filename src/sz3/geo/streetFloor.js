// 脚底与交互圈按实际铺设的面取高。障碍物顶面、起跳和击退仍由 move.js 单独处理。
import osm from '../../sz/futian-osm.json' with { type:'json' }
import { ALL_ROADS, Y, S, offsetPolyline } from '../streetData.js'
import { AXES, ROAD_Y, WALK_Y, avenueHeight } from '../avenue/axis.js'
import { bridgeHeightAt } from '../collision/fixtures.js'
import { EXPO_FLOOR, EXPO_APPROACH, EXPO_FLIGHTS, expoGround } from './expoLayout.js'
import { mallGround } from './wongteeLayout.js'
import { walkBoundary } from './wongteeCourts.js'
import { pavingLayout } from './pavingLayout.js'
import { asphaltPath, asphaltEnds } from './fuhuaSurface.js'
import { courts } from './wongteeSurvey.js'
import {
  WEST,EAST,NORTH,SOUTH,HALF,WALK,ROAD,SERVICE,footBlocks,
  mintian,westBlocks,mainPoint,dropLanes,
} from './CoreStreets/layout.js'

const CELL=10
const key=(i,j)=>i*4096+j
const metres=points=>points.map(([x,z])=>[x*S,z*S])

function centralFloors(face){
  for(const {rim} of dropLanes)for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    face(metres([a(-1),a(1),b(1),b(-1)]),SERVICE*S)
  }
  for(const d of [-1,1]){
    for(const {points} of footBlocks(d))face(metres(points),WALK*S)
    for(const {outline} of westBlocks(d))face(metres(outline),WALK*S)
  }
  face(metres([[WEST,NORTH],[EAST,NORTH],[EAST,SOUTH],[WEST,SOUTH]]),ROAD*S)
  const n=Math.ceil((WEST-mintian)/3)
  for(let i=0;i<n;i++){
    const a=mintian+i*(WEST-mintian)/n, b=mintian+(i+1)*(WEST-mintian)/n
    face(metres([mainPoint(a,-HALF),mainPoint(a,HALF),mainPoint(b,HALF),mainPoint(b,-HALF)]),ROAD*S)
  }
  // expo-street.glb 北门前石材与两侧通道，按楼梯轴线量得的投影边界（米）。
  const apron=(t,d)=>{
    const [x,,z]=EXPO_APPROACH.at(t,0,d)
    return [x*S,z*S]
  }
  face([apron(-64.6,-41.6),apron(0,-41.6),apron(0,41.6),apron(-64.6,41.6)],.331*S)
  for(const sign of [-1,1])face([apron(0,sign*36.3),apron(0,sign*41.6),
    apron(58.04,sign*41.6),apron(58.04,sign*36.3)],.331*S)
}

// 用与渲染同一组顶点法线构造条带。一个折点两侧的三角形按各自的端点裁切，
// 不会将圆形的线段端盖伸入路口。网格只保存面引用，查询不会创建临时对象。
function buildIndex(){
  const grid=new Map()
  function face(p,y,road=false){
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(const [x,z] of p){
      if(x<left)left=x
      if(x>right)right=x
      if(z<top)top=z
      if(z>bottom)bottom=z
    }
    const f={p,y,road}
    for(let i=Math.floor(left/CELL);i<=Math.floor(right/CELL);i++)
      for(let j=Math.floor(top/CELL);j<=Math.floor(bottom/CELL);j++){
        const k=key(i,j)
        let list=grid.get(k)
        if(!list)grid.set(k,list=[])
        list.push(f)
      }
  }
  function band(points,first,second,y,ends){
    const a=offsetPolyline(points,first,ends), b=offsetPolyline(points,second,ends)
    for(let k=1;k<a.length;k++)face([a[k-1],a[k],b[k],b[k-1]],y,true)
  }
  const {stone,guide,curb}=pavingLayout()
  for(const {p} of stone)face(p,Y.paving)
  for(const {p} of guide)face(p,Y.paving)
  for(const {p} of curb)face(p,Y.curb)
  face(metres(walkBoundary),mallGround*S)
  for(const {axis,width} of courts){
    const {a,b,u,v}=axis
    const edge=([x,z],d)=>[(x-v*d)*S,(z+u*d)*S]
    const r=width/2
    face([edge(a,r),edge(b,r),edge(b,-r),edge(a,-r)],(mallGround+.022)*S)
  }
  centralFloors(face)
  for(const {pts,w,major,name} of ALL_ROADS)if(!AXES.includes(pts)){
    const surface=asphaltPath(name,w,pts)
    if(surface)band(surface,w/2,-w/2,major?Y.major:Y.minor,asphaltEnds(name,w,surface))
  }
  for(const {p} of osm.water)face(metres(p),Y.water)
  for(const {p} of osm.parks)face(metres(p),Y.park)
  return grid
}

function contains(p,x,z){
  let hit=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const a=p[i],b=p[j]
    if((a[1]>z)!==(b[1]>z) && x<a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))hit=!hit
  }
  return hit
}

let index
const step=(EXPO_FLIGHTS[0].high-EXPO_FLIGHTS[0].low)*S/EXPO_FLIGHTS[0].steps
// 三段楼梯等高。脚和阴影落在踏面，相机仍跟随原来的连续包络。
export function cameraFloorAt(x,z,floor){
  const stair=expoGround(x,z)
  return stair?EXPO_FLOOR*S+stair:floor
}
export function streetFloorAt(x,z){
  const avenue=avenueHeight(x,z)
  if(avenue)return avenue
  const bridge=bridgeHeightAt(x,z)
  // Landward aprons disappear beneath the higher of asphalt, paving and
  // the kerb. Inside the rails the deck already clears all three layers.
  if(bridge>Y.curb)return bridge
  const stair=expoGround(x,z)
  if(stair)return EXPO_FLOOR*S+Math.ceil(stair/step-1e-8)*step
  index??=buildIndex()
  const list=index.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))
  let y=Math.max(Y.ground,bridge)
  if(list)for(let i=0;i<list.length;i++){
    const f=list[i]
    if(f.y>y && contains(f.p,x,z))y=f.y
  }
  return y
}

// 两条路在路口常常等高。沿接地线找第一条实际路幅边，供胎印在边上
// 补采样。只查路带的两条长边，忽略内部三角形、折线分段及桥下路面。
streetFloorAt.seamAt=function(a,b){
  if(a.y!==b.y || (a.y!==Y.major&&a.y!==Y.minor))return
  index??=buildIndex()
  const dx=b.x-a.x,dz=b.z-a.z
  let first=1
  for(let i=Math.floor(Math.min(a.x,b.x)/CELL);i<=Math.floor(Math.max(a.x,b.x)/CELL);i++)
    for(let j=Math.floor(Math.min(a.z,b.z)/CELL);j<=Math.floor(Math.max(a.z,b.z)/CELL);j++){
      const list=index.get(key(i,j))
      if(!list)continue
      for(const f of list){
        if(!f.road||f.y!==a.y)continue
        for(let k=0;k<4;k+=2){
          const u=f.p[k],v=f.p[k+1],ex=v[0]-u[0],ez=v[1]-u[1]
          const det=dx*ez-dz*ex
          if(Math.abs(det)<1e-10)continue
          const x=u[0]-a.x,z=u[1]-a.z,t=(x*ez-z*ex)/det
          if(t<=0||t>=first)continue
          const s=(x*dz-z*dx)/det
          if(s>=0&&s<=1)first=t
        }
      }
    }
  if(first<1)return first
}

// 角色根骨骼在脚踝正上方。以双脚鞋尖和鞋跟的投影取支承面，避免中心点刚过路缘时
// 吞掉一只鞋。只对普通铺装取样，桥面与会展楼梯继续按自身轮廓取高。
export function playerFloorAt(x,z,yaw){
  const floor=streetFloorAt(x,z)
  if(floor>=Y.paving && floor!==ROAD_Y)return floor
  const sn=Math.sin(yaw),cs=Math.cos(yaw)
  let y=floor
  for(let i=0;i<4;i++){
    const along=i<2?.038:-.016,side=i%2?.023:-.023
    const sample=streetFloorAt(x+sn*along+cs*side,z+cs*along-sn*side)
    if(sample>y && (sample<=Y.curb || sample===WALK_Y || sample===ROAD_Y))y=sample
  }
  return y
}
