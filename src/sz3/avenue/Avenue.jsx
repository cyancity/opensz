import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as T from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { facadeUniforms } from '../../FutianScene'
import { filterByView } from '../../perf/streetVisibility.js'
import { quality, subscribeQuality } from '../../perf/settings.js'
import {
  SHELTERS, START, END, AXES, EDGE, LANE, ROAD_Y, WALK_Y, MEDIAN_Y, CURB_RETURN, STOPS,
  slopeAt, roadZ, hasArm, TURN_LINKS, carveTurns,
} from './axis.js'
import { batch, clusters, hedgeGeometry, leafTexture, palm, radial, seeded, signAtlas } from './streetKit.js'
import { STONE_REPEAT_M, pavingAnisotropy, surfaceTexture } from '../geo/surfaceTexture.js'
import { bays, bayPaint, betweenBays, busTextOffset, lampStyle, urban } from './boulevardDetails.js'
import { addDirections, addLamp, addShelter, busPaint } from './boulevardFurniture.js'
import { avenueBeds, avenueTrees, avenueLamps, BRIDGES, gantryAt } from '../collision/avenueLayout.js'
import { addAvenuePaint, paintMaterial } from './avenuePaint.js'

const PI=Math.PI, white='#eaeae3', steel='#738188', dark='#293a47', yellow='#edaf37'
const standard = (opts={})=>new T.MeshStandardMaterial({roughness:.82,...opts})
const basic = (opts={})=>new T.MeshBasicMaterial({toneMapped:false,...opts})
const approaches=[-1,1]
const knots=[...new Set(AXES.flatMap(line=>line.map(([x])=>x)))].sort((a,b)=>a-b)

function strips(group) {
  const batches=new Map()
  const road=standard({map:surfaceTexture('arterial'),roughness:.92})
  const walk=standard({map:surfaceTexture('stone',10/STONE_REPEAT_M),roughness:.9})
  // 盲道与路缘位于人行道上方 1.5 cm，补齐深度偏移防止远距或掠射角与地砖共面闪烁。
  const trim=standard({
    vertexColors:true,
    polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-2,
  })
  const paint=paintMaterial()
  function polygon(mat,points,y,rgb){
    const {pos,uv,colors,idx}=batches.get(mat)
    const k=pos.length/3
    for(const [x,z,u,v] of points){
      pos.push(x,y,z)
      uv.push(u,v)
      if(mat.vertexColors) colors.push(rgb.r,rgb.g,rgb.b)
    }
    for(let i=2;i<points.length;i++) idx.push(k,k+i-1,k+i)
  }
  function strip(mat,x1,x2,z1,z2,y,color='#fff',uScale=1,vScale=4){
    if(!batches.has(mat)) batches.set(mat,{pos:[],uv:[],colors:[],idx:[]})
    const {pos,uv,colors,idx}=batches.get(mat)
    const rgb=new T.Color(color)
    // 所有相邻色带都经过相同的 OSM 折点；在弯道内也不会交叠或漏出底层地面。
    let knot=0, x=x1, prevX, prevS, prevE, prevK
    while(knot<knots.length && knots[knot]<=x1) knot++
    for(;;){
      const k=pos.length/3
      const s=z1(x), e=z2(x)
      pos.push(x,y,s,x,y,e)
      uv.push(0,x/vScale,uScale,x/vScale)
      if(mat.vertexColors) colors.push(rgb.r,rgb.g,rgb.b,rgb.r,rgb.g,rgb.b)
      if(x>x1) {
        const pieces=carveTurns(prevX,x,prevS,prevE,s,e,uScale,vScale)
        if(pieces) for(const p of pieces) polygon(mat,p,y,rgb)
        else idx.push(prevK,prevK+1,k,k,prevK+1,k+1)
      }
      if(x>=x2) break
      prevX=x;prevS=s;prevE=e;prevK=k
      x=Math.min(x+2.4,x2,knots[knot]??Infinity)
      if(x===knots[knot]) knot++
    }
  }
  const zoff=(d,offset)=>x=>roadZ(x,d)+offset
  const runs=[[START,...STOPS.map(s=>s.x+s.half)],[...STOPS.map(s=>s.x-s.half),END]]
  for(const d of approaches){
    const band=(mat,a,b,min,max,y,c,u,v)=>strip(mat,a,b,zoff(d,min),zoff(d,max),y,c,u,v)
    band(road,START,END,-EDGE,EDGE,ROAD_Y)
    const center=d*EDGE, stops=bays(d)
    const offset=(m,n)=>[Math.min(m*d,n*d),Math.max(m*d,n*d)]
    for(const stop of stops) for(const {a,b,m,n} of bayPaint(stop))
      band(paint,a,b,...offset(m,n),ROAD_Y,yellow)
    for(let i=0;i<runs[0].length;i++){
      const a=runs[0][i], b=runs[1][i]
      const left=i===0?a:a-CURB_RETURN, right=i===STOPS.length?b:b+CURB_RETURN
      band(walk,left,right,...offset(EDGE,EDGE+2),WALK_Y,white,1,2)
      band(trim,a,b,center-.046,center+.046,WALK_Y+.003,'#cccbc1')
      // Four longitudinal ribs each have their own strip. No overlapping
      // surfaces, including the joins at the crosswalk warning tiles.
      if(urban((a+b)/2)){
        for(let j=0;j<9;j++){
          const m=EDGE+1.09+j*.07/9
          band(trim,left,right,...offset(m,m+.07/9),WALK_Y+.003,j%2?'#e3bc64':'#c0984e')
        }
      }else band(trim,left,right,...offset(EDGE+1.09,EDGE+1.16),WALK_Y+.003,'#d2ab65')
      band(trim,a,b,-center-.05,-center+.05,WALK_Y,'#bbbdb6')
      for(const [from,to] of betweenBays(a,b,stops))
        band(paint,from,to,...offset(EDGE-.115,EDGE-.08),ROAD_Y,white)
      band(paint,a,b,...offset(-EDGE+.08,-EDGE+.12),ROAD_Y,yellow)
      for(const l of [-LANE,0,LANE]){
        const start=d>0 ? a : a+5.8, end=d>0 ? b-5.8:b
        for(let x=start;x<end;x+=2.2)
          band(paint,x,Math.min(x+.89,end),l-.017,l+.017,ROAD_Y,white)
        band(paint,d>0?end:a,d>0?b:start,l-.017,l+.017,ROAD_Y,white)
      }
    }
  }
  for(let i=0;i<runs[0].length;i++){
    strip(trim,runs[0][i],runs[1][i],zoff(-1,EDGE),zoff(1,-EDGE),MEDIAN_Y,'#65824e')
  }
  for(const s of STOPS) {
    const a=s.x-s.half, b=s.x+s.half, left=a+CURB_RETURN, right=b-CURB_RETURN
    strip(road,a,b,zoff(-1,EDGE),zoff(1,-EDGE),ROAD_Y,white,1,3.6)
    for(const d of approaches){
      // 每个主横道两端都从连续盲道引至路缘，末端为横向提示砖。
      const tactile=(x,w,near,far)=>{
        const [lo,hi]=d>0?[near,far]:[-far,-near]
        strip(trim,x-w,x+w,zoff(d,lo),zoff(d,hi),WALK_Y+.003,'#d2ab65')
      }
      for(const x of [a+.57,b-.57]){
        tactile(x,.044,EDGE+.33,EDGE+1.09)
        tactile(x,.302,EDGE+.2,EDGE+.33)
      }
      if(!hasArm(s,d)){
        strip(walk,left,right,zoff(d,EDGE),zoff(d,EDGE+2),WALK_Y,white,1,2)
        strip(trim,left,right,zoff(d,EDGE+1.09),zoff(d,EDGE+1.16),WALK_Y+.003,'#d2ab65')
        strip(trim,left,right,zoff(d,EDGE-.046),zoff(d,EDGE+.046),WALK_Y+.003,'#cccbc1')
      }else{
        strip(road,left,right,...(d<0?[zoff(d,-EDGE-2),zoff(d,-EDGE)]:[zoff(d,EDGE),zoff(d,EDGE+2)]),ROAD_Y)
      }
    }
  }
  // 裁下的部分用同高度的沥青填回，不在路面上叠贴纸，也不增加材质批次。
  for(const link of TURN_LINKS) for(const {q} of link.quads) polygon(road,q,ROAD_Y)
  for(const [mat,{pos,uv,colors,idx}] of batches){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(colors.length)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(idx);g.computeVertexNormals()
    const mesh=new T.Mesh(g,mat)
    if(mat===paint) mesh.renderOrder=1
    mesh.receiveShadow=true;mesh.raycast=()=>{}
    group.add(mesh)
  }
  return [road.map, walk.map]
}

function build() {
  const group=new T.Group(), rand=seeded(420)
  const surfaceMaps=strips(group)
  const all=[]
  function set(geo,mat,shadow){
    const add=batch(group,geo,mat,shadow)
    all.push(add);return add
  }
  const box=set(new T.BoxGeometry(),standard(),true)
  const rod=set(new T.CylinderGeometry(1,1,1,8),standard(),true)
  const clear=set(new T.BoxGeometry(),standard({transparent:true,opacity:.4,depthWrite:false}))
  const shrub=set(hedgeGeometry(),standard({map:leafTexture(),vertexColors:true,roughness:.96}),true)
  const azalea=set(clusters(true),standard({vertexColors:true,flatShading:true}))
  const tree=set(palm(),standard({side:T.DoubleSide,vertexColors:true}),true)
  const glowMat=basic({map:radial(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0})
  const pool=set(new T.PlaneGeometry(),glowMat)
  const lampMat=basic()
  const light=set(new T.BoxGeometry(),lampMat)
  const sign=signAtlas(group)
  // 牌面图集和动态灯色保留固定实例序号。把其少量承重件独立合批，
  // 避免视距边缘单独剔除杆、臂或背板，也不重排每个路口的灯色索引。
  const frame=batch(group,new T.BoxGeometry(),standard(),true)
  const post=batch(group,new T.CylinderGeometry(1,1,1,8),standard(),true)
  const globe=set(new T.IcosahedronGeometry(1,1),lampMat)
  const kit={frame,post,sign,box,clear,rod,globe,light,pool}
  const flower=(x,y,z,w=.69)=>azalea(rand()>.35?'#dc3877':'#ff7396',x,y,z,w,.36,.41,rand()*.7)
  for(const s of STOPS){
    for(const d of approaches){
      const gantryX=gantryAt(s,d), gantryZ=roadZ(gantryX,d)
      addDirections(kit,s,gantryX,gantryZ,d)
    }
  }
  for(const d of approaches){
    for(const {x,z,inner,outer,hasInner,hasOuter,hedge} of avenueBeds(d)){
      const slope=slopeAt(x,d), angle=-Math.atan(slope), sec=Math.hypot(1,slope)
      // Clipped shrubs follow the same footprint as the unobstructed kerb.
      if(hasInner){
        const civic=lampStyle(x)==='flower'
        shrub(civic?'#476f42':'#406338',x,MEDIAN_Y,inner,1.444*sec,.205,.44,angle)
        if(civic&&Math.sin(x*.29)>.1)
          azalea('#963d59',x,.303,inner,.71,.13,.196,angle)
        box('#b9bdb7',x,.103,z-d*EDGE,1.437*sec,.058,.066,angle)
      }
      if(hedge) shrub('#446942',x,WALK_Y,outer,1.444*sec,.155,.26,angle)
      if(hasOuter) box('#afb5b0',x,.097,z+d*EDGE,1.437*sec,.057,.066,angle)
    }
    for(const {x,z,k,yaw,palm} of avenueTrees(d)){
      if(palm){
        rod('#887354',x,WALK_Y+1.04*k,z,.047*k,2.1*k,.047*k)
        tree(null,x,WALK_Y,z,k,k,k,yaw)
      }else{
        rod('#614739',x,.73,z,.077,1.34,.077)
        // StreetDepth shares the broadleaf crown batches with other streets.
      }
    }
    for(const {x,z} of avenueLamps(d)) addLamp(kit,x,z,d)
    for(const [sx,name] of SHELTERS){
      const x=sx+d*2, z=roadZ(x,d)+d*3.08
      addShelter(kit,name,x,z,-Math.atan(slopeAt(x,d)),d)
    }
    for(const bay of bays(d)) sign('bus-text',busPaint,bay.x,ROAD_Y+.0035,
      bay.z+d*busTextOffset,2.46,.33,bay.yaw+(d<0?PI:0),true)
  }
  // 人行天桥：花箱栏杆、预应力梁、端部竖向交通和双侧玻璃围护。
  for(const x of BRIDGES){
    const z0=roadZ(x,-1)-3.33,z1=roadZ(x,1)+3.33,len=z1-z0,mid=(z0+z1)*.5
    frame('#d2cec1',x,1.56,mid,1.23,.193,len)
    frame('#869492',x,1.437,mid,.84,.068,len)
    for(const d of approaches){
      const z=d>0?z1:z0
      frame(steel,x,1.066,z,1.16,2.06,.87)
      frame('#a6cbd1',x,1.144,z,1.17,1.805,.883)
      box(dark,x,2.1,z,1.3,.091,1.03)
      for(let j=0;j<8;j++)box(steel,x, .28+j*.225,z,1.185,.018,.89)
      box(steel,x+d*.57,1.903,mid,.052,.054,len)
      box('#acafb0',x+d*.603,1.638,mid,.21,.17,len)
      for(let i=.63;i<len-.55;i+=.68){
        box(steel,x+d*.57,1.775,z0+i,.025,.26,.026)
        // 桥名牌左右留出花簇半径，避免花瓣从蓝色牌面穿出。
        if(Math.abs(z0+i-mid)>1.25)flower(x+d*.61,1.776,z0+i,.292)
      }
      light('#ffe0a9',x+d*.642,1.504,mid,.025,.025,len)
      frame('#21599d',x+d*.71,1.746,mid,.054,.53,1.65)
      sign('bridge',(c,t)=>{
        c.fillStyle='#155aaa';c.fillRect(0,0,768,256)
        t('深 南 大 道',384,94,104,682);t('SHENNAN  BLVD',384,193,42,680)
      },x+d*.74,1.746,mid,1.6,.52,d*PI/2)
    }
  }
  const signals=addAvenuePaint(group,frame,post,facadeUniforms.uNight)
  sign.flush();frame.flush();post.flush()
  all.forEach(b=>filterByView(b.flush()))
  let last=-1
  function update(t,camera){
    signals(t,camera)
    if(last===Math.floor(t*5))return
    last=Math.floor(t*5)
    const n=facadeUniforms.uNight.value
    glowMat.opacity=n*.4
    lampMat.color.setScalar(.55+.5*n)
  }
  function dispose(){
    const materials=new Set()
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose()
      o.geometry?.dispose()
      if(o.material) materials.add(o.material)
    })
    for(const material of materials){
      material.map?.dispose()
      material.dispose()
    }
  }
  return { group,surfaceMaps,update,dispose }
}

export function ShennanAvenue(){
  const gl=useThree(s=>s.gl)
  const scene=useMemo(build,[])
  useLayoutEffect(()=>{
    const sync=()=>{
      const aniso=pavingAnisotropy(gl,quality.effects)
      for(const map of scene.surfaceMaps){
        if(!map || map.anisotropy===aniso)continue
        map.anisotropy=aniso
        map.needsUpdate=true
      }
    }
    sync()
    return subscribeQuality(sync)
  },[gl,scene])
  useEffect(()=>scene.dispose,[scene])
  useFrame(({clock,camera})=>scene.update(clock.elapsedTime,camera))
  return <primitive object={scene.group} />
}
