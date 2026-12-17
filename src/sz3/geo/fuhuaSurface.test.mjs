import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import osm from '../../sz/futian-osm.json' with {type:'json'}
import {ALL_ROADS,S,Y,PAVED_WALKS,carriageways} from '../streetData.js'
import {streetStops} from '../roadRules/streetLights.js'
import {prepareCurbs,crossCurb} from '../roadRules/curbs.js'
import {prepareStreets} from '../roadRules/network.js'
import {driveSweep,solidAt} from '../collision/world.js'
import {ROAD_SIGNS_FIXED} from '../collision/roadSigns.js'
import {streetFurniture} from '../collision/streetLayout.js'
import {streetFloorAt} from './streetFloor.js'
import {buildPavingGeo,buildCurbGeo} from './sidewalkMesh.js'
import {asphaltPath} from './fuhuaSurface.js'
import {fuhuaPaint,originalLines,originalDash} from './fuhuaPaint.js'

const stops=streetStops.filter(s=>s.name.split(' · ').includes('福华路'))
const east=stops.find(s=>s.name.includes('金田路')&&s.fx>.9)
// a 为停止线前的距离（米），m 为驾驶员右侧横向偏移（米）。
const point=(s,a,m)=>[s.x-S*(a*s.fx+m*s.fz),s.z+S*(m*s.fx-a*s.fz)]

test('福华路三个地面十字路口 12 个方向整幅清空，车身、路缘和脚底共用实景数据',t=>{
  assert.equal(stops.length,12)
  for(const cross of ['金田路','益田路','彩田路'])assert.equal(stops.filter(s=>s.name.includes(cross)).length,4)
  prepareStreets()
  prepareCurbs()
  let sweeps=0,samples=0
  for(const s of stops){
    // 车身宽 2.2m，长 4.8m。扫掠包含首尾余量，检查白线附近的整幅，
    // 更远处如彩田路上游会转弯，不能把停止线法向无限延伸为车道。
    const half=s.length/(2*S)-1.11
    for(let m=-half;m<=half;m+=.25){
      const [prevX,prevZ]=point(s,37.4,m),[x,z]=point(s,-57.4,m)
      const label=[s.name,s.axis,s.fx,m].join(' ')
      assert.equal(driveSweep(prevX,prevZ,x,z,.22),1,label)
      assert.equal(crossCurb({prevX,prevZ,x,z}),null,label)
      sweeps++
      for(let a=-18;a<=18;a+=.25){
        const [u,v]=point(s,a,m),y=streetFloorAt(u,v)
        if(y!==Y.major)assert.fail([label,a,u/S,v/S,y].join(' '))
        samples++
      }
    }
  }
  assert.ok(sweeps>700)
  t.diagnostic('实车宽度扫掠 '+sweeps+' 次，地表采样 '+samples+' 次')
})

test('福华路东行实车旧画面不再穿过纵横两条铺砖和路缘，外侧仍可步行',()=>{
  const walks=PAVED_WALKS.filter(w=>w.pts.some(([x,z])=>Math.abs(x/S-315)<120&&Math.abs(z/S+440)<120))
  const material=new MeshBasicMaterial()
  const meshes=[buildPavingGeo(walks),buildCurbGeo(walks)].map(g=>new Mesh(g,material))
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function hit(x,z){
    ray.ray.origin.set(x,1,z)
    return ray.intersectObjects(meshes)[0]
  }
  try{
    assert.ok(east)
    for(const [x,z] of [[276.1132,-434.0159],[320,-460],[375.502,-460.477]]){
      assert.equal(streetFloorAt(x*S,z*S),Y.major)
      assert.equal(hit(x*S,z*S),undefined)
    }
    for(const m of [-7,-1.5,0,4.4,6,7])for(const a of [31,22,9,2,0,-2,-4,-6,-10]){
      const [x,z]=point(east,a,m)
      assert.equal(streetFloorAt(x,z),Y.major)
      assert.equal(hit(x,z),undefined,[a,m].join())
    }
    assert.ok(Math.abs(hit(308*S,-472*S)?.point.y-Y.paving)<1e-6)
  }finally{
    for(const mesh of meshes)mesh.geometry.dispose()
    material.dispose()
  }
})

test('路名牌、信号臂借用的灯杆位置仍有实体，旧杆位无隐形碰撞',()=>{
  const signs=ROAD_SIGNS_FIXED.filter(s=>s.name==='福华路')
  assert.equal(signs.length,3)
  for(const {x,z} of signs){
    assert.equal(streetFloorAt(x,z),Y.paving)
    assert.equal(carriageways.blocks(x,z,.5),false)
    assert.equal(solidAt(x,z,.01),true)
  }
  for(const [x,z] of [[320,-460],[-365,-460],[830,-485],[374.927,-454.967],[294.997,-436.576]]){
    assert.equal(solidAt(x*S,z*S,.12),false,[x,z].join())
  }
  for(const [x,z] of [[375.664,-422.176],[312.216,-412.536]]){
    assert.ok(streetFurniture().lamps.some(p=>Math.hypot(p.x/S-x,p.z/S-z)<.01))
  }
})

test('双幅只画一条中线，前后留白跨越整条斑马线，未核实的路段保留原标线',()=>{
  const rows=ALL_ROADS.filter(r=>r.name==='福华路'&&r.w===20*S)
  const joined=rows.map(r=>asphaltPath(r.name,r.w,r.pts)).filter(Boolean)
  assert.equal(joined.length,2)
  assert.equal(joined.reduce((sum,p)=>sum+p.length-1,0),rows.reduce((sum,r)=>sum+r.pts.length-1,0))
  for(const {pts} of rows)for(let i=1;i<pts.length;i++)
    assert.equal(driveSweep(...pts[i-1],...pts[i],.18),1)
  const {lines,dashes}=fuhuaPaint()
  // 配对范围已扩展到全图。分别核对全图、福华路东西向和原十二个进向的 80 m 窗口。
  assert.equal(lines.length,89)
  const along=lines.filter(p=>p.every(([,z])=>z>=-505*S&&z<=-415*S)&&
    Math.abs(p.at(-1)[0]-p[0][0])>Math.abs(p.at(-1)[1]-p[0][1]))
  assert.equal(along.length,10)
  const approaches=dashes.filter(p=>stops.some(s=>s.contains(p.x,p.z)&&
    s.distance(p.x,p.z)>0&&s.distance(p.x,p.z)<80*S))
  assert.ok(approaches.length>150&&approaches.length<300)
  for(const s of stops){
    // 黄线必须在白线外中止。虚线长 6.75m，不能有边角压到停止条。
    for(const strip of lines)for(let i=1;i<strip.length;i++){
      const a=strip[i-1],b=strip[i]
      const da=s.distance(...a),db=s.distance(...b)
      if(da*db>0||da===db)continue
      const t=da/(da-db)
      assert.equal(s.contains(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])),false,s.name)
    }
    const lane=dashes.filter(p=>s.contains(p.x,p.z)&&Math.abs(s.distance(p.x,p.z))<10*S)
    assert.ok(lane.some(p=>s.distance(p.x,p.z)>4*S),s.name)
    assert.ok(lane.every(p=>Math.abs(s.distance(p.x,p.z))>3.6*S))
  }
  const pts=[[66,-140],[66,-30]]
  // 只裁实际配对的原始折线，不能再用固定 z 窗口裁掉同名支路。
  const paired=osm.roads.filter(r=>r.n==='金田路'&&r.w===28&&
    r.p.every(([,z])=>z>=-670.3&&z<=-207.4))
  assert.equal(paired.length,4)
  const remaining=paired.flatMap(r=>originalLines(r,r.p.map(([x,z])=>[x*S,z*S])))
  assert.deepEqual(remaining.map(p=>p.map(([,z])=>z)),[[-669.9*S,-670.3*S]])
  assert.deepEqual(originalLines({n:'金田路',w:28},pts),[pts])
  for(const road of [{n:'其他路',w:28},{n:'福华路',w:10},{n:'福华路',w:20,tunnel:true}]){
    assert.deepEqual(originalLines(road,pts),[pts])
    assert.ok(originalDash(road,-440*S))
  }
})
