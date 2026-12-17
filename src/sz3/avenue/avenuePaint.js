import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, ShapeUtils, Vector2 } from 'three'
import { EDGE, ROAD_Y, STOPS, TURN_LINKS, roadZ } from './axis.js'
import { laneArrowOutline, medianArrowOutline } from './laneArrows.js'
import { signalHeads } from './signalHeads.js'
import { stopLine } from './signalTiming.js'

const white='#eaeae3', approaches=[-1,1]
const originalCrossing=import.meta.env?.DEV && new URLSearchParams(location.search).get('zebraNight')==='0'

// 在不透明路面之后绘制。小幅斜率偏移兼顾掠射角，常量偏移补远处深度量化。
// 深度测试保留车辆遮挡，不把偏移后的深度写入轻量后期的描边采样。
export function paintMaterial(){
  return new MeshBasicMaterial({
    vertexColors:true,toneMapped:false,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-2,
  })
}

// 夜间白漆原线性亮度约 .819，叠加迎面车灯时会越过辉光阈值 .90。
// 留足车灯反光余量。只在昼夜渐变时上传横道所在的连续色块，保留同一批次和材质。
function crosswalkTint(color,begin,end,night){
  const paint=new Color(white)
  let previous=0
  return ()=>{
    const n=Math.min(1,Math.max(0,night.value || 0))
    if(n===previous)return
    previous=n
    const gain=1-.52*n, r=paint.r*gain, g=paint.g*gain, b=paint.b*gain
    const a=color.array
    for(let i=begin;i<end;i+=3){
      a[i]=r
      a[i+1]=g
      a[i+2]=b
    }
    color.clearUpdateRanges()
    color.addUpdateRange(begin,end-begin)
    color.needsUpdate=true
  }
}

export function addAvenuePaint(group,frame,post,night){
  const pos=[],idx=[],colors=[],rgb=new Color()
  function vertex(x,z){
    pos.push(x,ROAD_Y,z)
    colors.push(rgb.r,rgb.g,rgb.b)
  }
  function line(color,x,z,w,h,a=0){
    const i=pos.length/3, c=Math.cos(a),s=Math.sin(a)
    const ux=w*c/2,uz=-w*s/2,vx=h*s/2,vz=h*c/2
    rgb.set(color)
    vertex(x-ux-vx,z-uz-vz)
    vertex(x-ux+vx,z-uz+vz)
    vertex(x+ux+vx,z+uz+vz)
    vertex(x+ux-vx,z+uz-vz)
    idx.push(i,i+1,i+2,i,i+2,i+3)
  }
  function arrow(path){
    const i=pos.length/3
    rgb.set(white)
    for(const [x,z] of path) vertex(x,z)
    // 三角化在 xz 平面逆时针，反转绕序使正面朝 +y。
    const contour=path.map(([x,z])=>new Vector2(x,z))
    for(const [a,b,c] of ShapeUtils.triangulateShape(contour,[])) idx.push(i+a,i+c,i+b)
  }
  // 转向车道的两条边线缩进沥青面，遇主路和斑马线收口；掉头车道另加方向箭头。
  for(const {median,d,quads,points} of TURN_LINKS){
    let next=2.7
    for(let i=0;i<quads.length;i++){
      const {q}=quads[i]
      const [x,z]=points[i], dx=points[i+1][0]-x, dz=points[i+1][1]-z
      const length=Math.hypot(dx,dz), angle=-Math.atan2(dz,dx)
      for(const [a,b] of [[q[0],q[1]],[q[3],q[2]]]){
        const ax=a[0]*.90+x*.10, az=a[1]*.90+z*.10
        const ux=(b[0]-a[0])*.90+dx*.10, uz=(b[1]-a[1])*.90+dz*.10
        const size=Math.hypot(ux,uz), n=Math.ceil(size/.12)
        let start=-1
        for(let j=0;j<=n;j++){
          const t=(j+.5)/n, mx=ax+ux*t, mz=az+uz*t
          const offset=d*(mz-roadZ(mx,d))
          const paint=j<n && (median
            ? mz>roadZ(mx,-1)+EDGE && mz<roadZ(mx,1)-EDGE
            : offset>EDGE && Math.abs(offset-2.51)>.41)
          if(paint && start<0) start=j
          if(!paint && start>=0){
            const mid=(start+j)/(2*n)
            line(white,ax+ux*mid,az+uz*mid,size*(j-start)/n,.035,-Math.atan2(uz,ux))
            start=-1
          }
        }
      }
      if(!median) continue
      while(next<length){
        const px=x+dx*next/length, pz=z+dz*next/length
        arrow(medianArrowOutline(px,pz,angle))
        next+=6.8
      }
      next-=length
    }
  }
  for(const stop of STOPS) for(const d of approaches){
    const x=stopLine(stop,d)
    line(white,x,roadZ(x,d),.074,2.96)
    for(let lane=0;lane<4;lane++) arrow(laneArrowOutline(stop,d,lane))
  }
  // 主辅横道、匝道横道和支路停止线仍由原信号布局提供。
  const begin=colors.length
  let end=begin
  const signals=signalHeads(group,frame,post,line,(color,x,z,w,h,yaw)=>{
    line(color,x,z,w,h,yaw)
    end=colors.length
  })
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  const mesh=new Mesh(geometry,paintMaterial())
  mesh.renderOrder=1
  mesh.raycast=()=>{}
  group.add(mesh)
  if(!night || originalCrossing)return signals
  const tint=crosswalkTint(geometry.attributes.color,begin,end,night)
  tint()
  return (time,camera)=>{
    tint()
    signals(time,camera)
  }
}
