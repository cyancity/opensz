import { Vector2, ShapeUtils } from 'three'
import { Batch } from '../mallMesh.js'
import { dashSpec } from './dashCoverage.js'
import { serviceMouths, insetWalk, serviceStrip } from './serviceLanes.js'
import {
  WEST, EAST, HALF, ROAD, PAINT, WALK, CURB, mainPoint, junctions, arms, armPoint,
  crossings, depth, footBlocks, crossingDepth, LANE_M, LANES, laneOffset, signalPoles,
  mintian, yitianWest, yitianEast, westBlocks, dropLanes, SERVICE, branchStopDepth,
} from './layout.js'

const white='#f1f2ec', ochre='#f1b035', granite='#c5c1b9', slate='#686e71', tactile='#d8ad57'
const signs=[-1,1]
const flat=([x,z],h)=>[x,h,z]
const determinant=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

// 路面使用行驶方向的 UV，花岗岩面使用连续世界坐标 UV，使接缝不会随机转向。
function tile(batch,a,b,c,d,y,color,uv) {
  if(determinant(a,b,c)>0) [a,b,c,d]=[d,c,b,a]
  batch.quad(flat(a,y),flat(b,y),flat(c,y),flat(d,y),color,uv)
}
function shape(batch,points,h,color,stone=false) {
  // 先按 GPU 的浮点精度去掉共线采样点，避免数百米长边在三角化后出现零面积薄片。
  const path=[]
  for(const p of points){
    const c=p.map(Math.fround)
    while(path.length>=2){
      const a=path.at(-2),b=path.at(-1)
      if(Math.abs(determinant(a,b,c))>.0002*Math.hypot(c[0]-a[0],c[1]-a[1])) break
      path.pop()
    }
    path.push(c)
  }
  const ring=path.map(p=>new Vector2(...p))
  for(const [i,j,k] of ShapeUtils.triangulateShape(ring,[])) {
    const a=path[i],b=path[k],c=path[j]
    batch.triangle(flat(a,h),flat(b,h),flat(c,h),color)
    if(stone) for(const [n,p] of [a,b,c].entries()){
      const t=batch.uv.length-6+n*2
      batch.uv[t]=(p[0]-p[1]*.016)/6
      batch.uv[t+1]=(p[1]+p[0]*.016)/6
    }
  }
}
function strip(batch,at,a,b,v,w,h,tint,step=8) {
  if(b<=a || w<=v) return
  const n=Math.ceil((b-a)/step)
  for(let i=0;i<n;i++){
    const x=a+(b-a)*i/n, u=a+(b-a)*(i+1)/n
    tile(batch,at(x,v),at(x,w),at(u,w),at(u,v),h,tint)
  }
}
function asphalt(batch,at,lo,hi,left,right,dashes) {
  const n=Math.ceil((hi-lo)/3)
  for(let i=0;i<n;i++){
    const a=lo+(hi-lo)*i/n,b=lo+(hi-lo)*(i+1)/n
    const p=at(a,left),q=at(a,right),r=at(b,right),s=at(b,left)
    tile(batch,p,q,r,s,ROAD,'#ffffff',[0,a/16,1,b/16])
    if(dashes){
      // tile 可能倒置起终点以保持法线朝上。不能改用 UV 推测纵距。
      const reversed=determinant(p,q,r)>0
      const u=(reversed?b:a)-dashes.start, v=(reversed?a:b)-dashes.start
      const limit=dashes.start-dashes.end
      batch.c.length-=12
      batch.c.push(left,u,limit,right,u,limit,right,v,limit,left,v,limit)
    }
  }
}
function arrow(mark,at,u,v,forward,branch,y=PAINT) {
  const pos=([a,b])=>at(u+forward*a,v+forward*b)
  shape(mark,[[-2.15,-.13],[.67,-.13],[.5,-.55],[2.4,0],[.5,.55],[.67,.13],[-2.15,.13]].map(pos),y,white)
  if(!branch) return
  const side=branch*.92
  shape(mark,[[-1.12,.13],[-1.12,.53],[-1.46,.53],[-1,.99],[-.39,.53],[-.83,.53],[-.83,.13]]
    .map(([x,z])=>pos([x,z*side])),y+.003,white)
}
function avenuePaint(mark) {
  // 中心三、六路只接北侧车道。主线在两个有信号的贯通路口才中断。
  const runs=junctions.filter(j=>j.signal).map(j=>[j.signal.west,j.signal.east,j])
  for(let i=0;i<=runs.length;i++) {
    const a=i?runs[i-1][1]:WEST, b=runs[i]?.[0]??EAST
    const line=(from,to,z,w,c)=>strip(mark,mainPoint,from,to,z-w/2,z+w/2,PAINT,c)
    for(const d of signs){
      line(a,b,d*1.38,.17,ochre)
      // 丁字口按实际支臂留口，单行方向只决定箭头与停止线。
      let edgeStart=a
      const gaps=d>0?serviceMouths.map(m=>m.paint):arms(d).filter(j=>!j.through)
        .map(j=>signs.map(s=>armPoint(j,d,0,s*j.half)[0]))
      for(const [left,right] of gaps){
        if(right<=a || left>=b)continue
        line(edgeStart,Math.min(b,left),d*12.53,.18,white)
        edgeStart=Math.max(edgeStart,right)
      }
      line(edgeStart,b,d*12.53,.18,white)
      const j=(d>0?runs[i]:runs[i-1])?.[2]
      const x=d>0?b:a
      const lead=Math.min((b-a)*.47,j?22:11)
      const start=d>0?a:a+lead, end=d>0?b-lead:b
      for(let l=1;l<LANES;l++){
        const v=d*(laneOffset(l)-LANE_M/2)
        for(let u=start;u<end;u+=9) line(u,Math.min(end,u+3.5),v,.156,white)
        line(d>0?end:a,d>0?b:start,v,.156,white)
      }
      if(x===WEST || x===EAST) continue
      strip(mark,mainPoint,x-.19,x+.19,Math.min(d*1.48,d*12.59),Math.max(d*1.48,d*12.59),PAINT+.004,white)
      for(let l=0;l<LANES;l++) {
        const branch=l===0 && j.direction===-d?-1:l===LANES-1 && j.direction===d?1:0
        arrow(mark,mainPoint,x-d*Math.min(10,lead*.62),d*laneOffset(l),d,branch)
      }
    }
  }
  // 东侧过街线有明显折角，逐条投影到真实步行折线上。
  for(const c of crossings) {
    for(let v=-13.34;v<13.6;v+=.94) {
      const x=c.atOffset(v)
      strip(mark,mainPoint,x-2.42,x+2.42,v-.226,v+.226,PAINT,white)
    }
  }
}

function branchPaint(mark,at,j,d,dashes) {
  const {half,direction}=j, offset=crossingDepth(j,d)
  const far=dashes.end
  for(let x=-half+.5;x<half-.1;x+=.91)
    strip(mark,at,Math.max(.04,offset-1.6),offset+1.6,x-.21,x+.21,PAINT,white)
  const stop=branchStopDepth(j,d), inbound=direction===-d
  for(const s of signs) {
    const line=(a,b,v,w,c)=>strip(mark,at,a,b,s*v-w*.5,s*v+w*.5,PAINT,c)
    if(!direction) line(stop,far,.173,.132,ochre)
    // 排水和篦子最远到路缘内侧 28 cm，白边留出 2.5 cm 间隙。
    line(stop,far,half-.38,.15,white)
    if(half>5){
      const split=half/3
      if(inbound) line(stop,stop+14,split,.15,white)
      if(!dashes.filtered)for(let t=dashes.start;t<far;t+=dashSpec.period)
        line(t,Math.min(far,t+dashSpec.paint),split,dashSpec.width,dashSpec.color)
    }
  }
  if(inbound) strip(mark,at,stop-.18,stop+.18,-half+.3,half-.3,PAINT+.004,white)
  if(direction) {
    for(const off of half>5?[-4.35,0,4.35]:[-1.83,1.83])
      arrow(mark,at,stop+7.4,off,inbound?-1:1,0)
  } else {
    // 支臂纵距向外递增，横偏始终向东。对面没有支臂时不画入向直箭。
    arrow(mark,at,stop+7.4,-d*1.96,1,0)
    if(j.through) arrow(mark,at,stop+7.4,d*1.96,-1,0)
  }
}

function curb(mark,detail,at,a,b,edge,side,blind,openings,compact=false,gaps=[]) {
  const band=(batch,lo,hi,offset,width,h,c)=>{
    const v=edge+side*offset
    strip(batch,at,lo,hi,v-width*.5,v+width*.5,h,c,6)
  }
  // 低路缘、排水沟、盲道分层。横道落脚的地方齐平，提示砖接回通行带。
  band(mark,a,b,blind,.34,.359,tactile)
  let start=a
  const cuts=openings.map(([x,w])=>[x,w,false])
  for(const {curb:[l,r],notch} of gaps){
    if(l<=a || r>=b)continue
    cuts.push([(l+r)/2,(r-l)/2,true])
    // 斜口包络比坡脚稍宽。封住路缘端面和露出的步道前沿。
    for(const [u,foot] of [[l,notch[0]],[r,notch.at(-1)]]){
      const p=at(u,edge-side*.005),q=at(u,edge+side*.225)
      mark.quad(flat(p,ROAD),flat(q,ROAD),flat(q,CURB),flat(p,CURB),'#88867e')
      const front=at(u,edge)
      mark.quad(flat(front,ROAD),flat(foot,ROAD),flat(foot,WALK),flat(front,WALK),'#88867e')
    }
  }
  cuts.sort((p,q)=>p[0]-q[0])
  let drain=a
  for(const [x,w,drive] of [...cuts,[b,0,true]]) {
    const end=x-w
    if(drive){
      band(mark,drain,end,-.15,.25,ROAD+.009,'#404849')
      drain=x+w
    }
    if(end-start>.0001){
      band(mark,start,end,.11,.23,CURB,granite)
      band(mark,start,end,.265,.066,CURB-.004,slate)
      const n=Math.ceil((end-start)/(compact?6:3))
      for(let i=0;i<n;i++){
        const p=at(start+(end-start)*i/n,edge-side*.005)
        const q=at(start+(end-start)*(i+1)/n,edge-side*.005)
        detail.quad(flat(p,ROAD),flat(q,ROAD),flat(q,CURB),flat(p,CURB),'#88867e')
      }
    }
    if(!w) break
    start=x+w
    if(drive)continue
    band(mark,x-w,x+w,.23,.32,WALK+.007,'#b2ac9f')
    band(mark,x-w+.04,x+w-.04,.36,.245,.356,tactile)
    if(blind>.64 && blind<4) band(mark,x-.17,x+.17,(blind+.24)/2,blind-.58,.358,tactile)
  }
  if(compact)return
  // 雨水篦子、路缘石分缝与方向条纹仅在近距离绘制。
  for(let t=a+1;t<b-.44;t+=1.22) {
    if(cuts.some(([x,w])=>Math.abs(x-t)<w+.42)) continue
    band(detail,t-.014,t+.014,.118,.221,CURB+.004,'#6b6861')
    if(Math.floor((t-a)/1.22)%15!==6) continue
    band(detail,t-.38,t+.38,-.154,.252,ROAD+.014,'#242c30')
    for(let j=-4;j<=4;j++)
      band(detail,t+j*.081-.014,t+j*.081+.014,-.154,.24,ROAD+.019,'#778080')
  }
  for(const off of [-.092,0,.092]) band(detail,a,b,blind+off,.027,.364,'#edca78')
}

// 平安连廊段仍沿用福华三路两幅 OSM 轴线及既有 3+3 车道投影。
// 平面范围取自 futian-osm.json。民田路和益田路按两幅路面的外缘留口。
// 中心二路的四条支臂为 8m 宽曲线，留口取各臂在边线至铺装背沿
// (12.36..17.15m) 的横向包络，南北各自裁切。铺装宽度为建模估值，
// 最窄处商场转角距道路中线约 17.38m。这里不推断额外的信号灯或斑马线。
function westApproach(road,walk,mark,detail) {
  for(const d of signs){
    asphalt(road,mainPoint,mintian,WEST,Math.min(0,d*HALF),Math.max(0,d*HALF))
    const line=(a,b,v,width,tint=white)=>
      strip(mark,mainPoint,a,b,d*v-width/2,d*v+width/2,PAINT,tint)
    for(const [a,b] of [[mintian,yitianWest],[yitianEast,WEST]]){
      line(a,b,1.38,.17,ochre)
      for(let l=1;l<LANES;l++){
        const v=laneOffset(l)-LANE_M/2
        // 进入路口前改实线，东侧短段接原有 WEST 处的线型及虚线相位。
        const from=d<0?Math.min(b,a+(b===WEST?28:22)):a
        const to=d>0 && b!==WEST?b-22:b
        if(d<0)line(a,from,v,.156)
        if(d>0)line(to,b,v,.156)
        for(let x=WEST+Math.floor((from-WEST)/9)*9;x<to;x+=9)
          line(Math.max(from,x),Math.min(to,x+3.5),v,.156)
      }
    }
    for(const {a,b,side,forecourt,outline} of westBlocks(d)){
      line(a,b,12.53,.18)
      shape(walk,outline,WALK,'#fffcf5',true)
      // 原有街区的首段路缘从 WEST + 0.28m 起，末端直接相接。
      curb(mark,detail,mainPoint,a,b===WEST?b+.28:b,side,d,forecourt?14.3:1.75,[],true)
    }
  }
}

function forecourt(mark,detail) {
  // 会展北门前的石材分区和连续无障碍通道。铺装直接通到雨棚和接单位置。
  const floor=(a,b,z,w,h,col)=>strip(mark,(x,v)=>[x,v],a,b,z-w*.5,z+w*.5,h,col)
  for(const z of [-174,-162,-150]) {
    for(const [a,b] of [[-270,-148],[-126,117],[140,270]]) {
      floor(a,b,z,.28,WALK+.006,'#878884')
      floor(a,b,z+.31,.16,WALK+.005,'#dddbd0')
    }
  }
  for(let i=-21;i<=21;i++){
    const x=i*12
    if(Math.abs(Math.abs(x)-134)<15) continue
    const z=mainPoint(x,HALF+16)[1]
    strip(mark,(u,v)=>[v,u],z,-142,x-.116,x+.116,WALK+.009,'#93938a')
  }
  // 石材嵌缝与狭长格栅。
  floor(-119,116,-159,.22,.352,'#454d4e')
  for(let x=-118.8;x<116;x+=.33)
    strip(detail,(u,v)=>[u,v],x,x+.031,-159.102,-158.898,.357,'#8e9695')
}

// 接驳道两侧白线随坡面，箭头和横道位于等高段。
function serviceLanes(road,mark) {
  const y=SERVICE
  for(const lane of dropLanes){
    const {path}=lane
    for(let i=1;i<path.length;i++){
      const u=path[i-1][0], v=path[i][0]
      serviceStrip(road,mark,lane,i,white)
      if(v-u>32) arrow(mark,(x,l)=>[x,path[i-1][1]+(path[i][1]-path[i-1][1])*(x-u)/(v-u)+l],
        (u+v)/2,0,1,0,y+.012)
    }
  }
  for(const c of crossings){
    const z=c.points.at(-2)[1],x=c.xAt(z)
    for(let k=-3;k<=3;k++) {
      const v=z+k*.79
      strip(mark,(u,w)=>[u,w],x-2.42,x+2.42,v-.196,v+.196,y+.019,white)
    }
  }
}

function signalArms(mark) {
  for(const {x,z,dir} of signalPoles) {
    const steel='#768082', dark='#26343c'
    mark.pole(x,CURB,z,.151,.109,6.57,steel)
    // 柱脚穿入铺装，吊架跨过横臂与灯箱之间的缝隙。
    mark.pole(x,ROAD-.015,z,.204,.204,CURB+.54-ROAD+.015,'#495057')
    mark.box(x,6.79,z-dir*6,.215,.21,12.2,steel)
    for(const side of signs) mark.box(x,6.68,z-dir*7.56+side*.81,.17,.23,.15,steel)
    mark.box(x,6.22,z-dir*7.56,.29,.91,2.4,dark)
    for(const i of [-1,0,1]) mark.box(x-dir*.26,6.55,z-dir*(7.56+i*.66),.35,.045,.57,dark)
  }
}

export function streetGeometry({filterDashes=false}={}) {
  const road=new Batch(), walk=new Batch(), mark=new Batch(), detail=new Batch()
  asphalt(road,mainPoint,WEST,EAST,-HALF,0)
  asphalt(road,mainPoint,WEST,EAST,0,HALF)
  avenuePaint(mark)
  westApproach(road,walk,mark,detail)
  for(const d of signs) {
    for(const j of arms(d)){
      const at=(u,v)=>armPoint(j,d,u,v), len=depth(j,d)
      const dashes={start:branchStopDepth(j,d)+(j.direction===-d?16:0),end:len-4,
        filtered:filterDashes&&j.through&&j.half===dashSpec.half}
      asphalt(road,at,0,len,-j.half,j.half,dashes.filtered?dashes:null)
      branchPaint(mark,at,j,d,dashes)
      for(const side of signs)
        curb(mark,detail,at,.16,len-.6,j.half*side,side,1.12,[[crossingDepth(j,d),Math.min(1.64,crossingDepth(j,d)-.16)]])
    }
    for(const block of footBlocks(d)){
      const {points,a,b,frontage}=block
      shape(walk,d>0?insetWalk(block):points,WALK,frontage?'#fff1da':'#fffcf5',true)
      const openings=crossings.map(c=>c.atOffset(d*HALF)).filter(x=>x>a+3 && x<b-3).map(x=>[x,2.53])
      curb(mark,detail,mainPoint,a+.28,b-.28,d*HALF,d,d>0?14.3:frontage?.56:1.75,openings,
        false,d>0?serviceMouths:[])
    }
  }
  forecourt(mark,detail)
  serviceLanes(road,mark)
  signalArms(mark)
  return {road:road.bake(),walk:walk.bake(),mark:mark.bake(),detail:detail.bake()}
}
