import test from 'node:test'
import assert from 'node:assert/strict'
import poi from '../../sz/futian-poi.json' with {type:'json'}
import { walkable } from '../../maps/streetGrid.js'
import { resolveGood, resolveName } from '../script/data.js'
import { LOC_MAP, LOCS, nearestLocation, markerVisible } from '../locations.js'
import { solidAt, sweepAt, registerBox, routeAround } from '../collision/world.js'
import { pedestrianGround } from '../avenue/walkSafety.js'
import { SHOP_LAYOUT, SHOP_FRONTS, KIND_STYLE, shopWindow } from './shopSigns.js'
import { streetFloorAt } from './streetFloor.js'

const nearest=(x,z)=>nearestLocation(x,z,3.5**2)
const mcd=LOC_MAP.shop_mcdonalds
const tea=LOC_MAP.shop_milktea
const along=(s,d)=>[s.pos[0]+s.nx*d,s.pos[1]+s.nz*d]

test('购物公园原截图点命中麦当劳，快餐菜单与独立奶茶店互不串单',()=>{
  assert.equal(nearest(-112,-80.9),mcd.id)
  assert.equal(mcd.name,'麦当劳')
  assert.equal(mcd.front.wayId,238825588)
  assert.equal(mcd.front.source,'player')
  assert.ok(Math.hypot(mcd.front.x+111.11884,mcd.front.z+80.20236)<.001)
  assert.deepEqual(mcd.goods.map(g=>g.id),['chicken_burger','fries','cola_m'])
  assert.equal(resolveGood(mcd.id,'可乐').drink,true)
  assert.equal(resolveGood(mcd.id,'汉堡').drink,false)
  assert.equal(resolveGood(mcd.id,'芝士草莓'),null)
  assert.equal(resolveGood(tea.id,'汉堡'),null)
  assert.equal(resolveGood(tea.id,'霸气芝士草莓').id,'naicha')
  assert.equal(resolveName('place','麦当劳').id,mcd.id)
  assert.equal(resolveName('place','奶茶店').id,tea.id)
  assert.equal(resolveName('shop','奈雪').id,tea.id)
  assert.equal(resolveName('shop','粤香楼').id,'shop_rest')
  assert.equal(resolveName('shop','好邻居').id,'shop_store')
  assert.equal(SHOP_LAYOUT.some(s=>s.name.includes('奈雪')&&Math.hypot(s.x+112,s.z+80.9)<19),false)
})

test('奈雪对齐卓悦中心西区原店铺节点，交互点移到同一外墙的人行道',()=>{
  const p=poi.pois.find(p=>p.id==='n11919639794')
  const s=tea.front
  assert.equal(s.name,p.name)
  assert.equal(s.poiId,p.id)
  assert.equal(s.wayId,776141693)
  assert.ok(Math.hypot(s.x-p.x/5,s.z-p.z/5)<4)
  assert.equal(SHOP_LAYOUT.filter(f=>f.poiId===p.id).length,1)
})

test('已有专用门牌的地标保留地图点，不把第二块招牌投到邻楼',()=>{
  for(const [id,name] of [
    ['w237818416','深圳四季酒店'], ['n3923052713','深圳星河丽思卡尔顿酒店'],
    ['w193921211','皇庭广场'], ['w193921212','领展中心城'], ['n6175960185','The Brew'],
  ]){
    assert.equal(poi.pois.find(p=>p.id===id)?.name,name)
    const duplicate=SHOP_LAYOUT.find(s=>s.poiId===id)
    assert.equal(duplicate,undefined,name+' 的招牌错挂到 '+duplicate?.wayId)
  }
  // 相邻的普通酒店仍由地图数据生成门牌，不能整体过滤酒店类别。
  assert.equal(SHOP_LAYOUT.find(s=>s.poiId==='w269974974')?.wayId,269974974)
})

test('所有地点在交互圈内能选中自身，实体门前可行走且视线通畅',()=>{
  for(const l of LOCS){
    assert.equal(nearest(...l.pos),l.id,l.name)
    assert.equal(solidAt(...l.pos,.20),false,l.name)
  }
  for(const s of Object.values(SHOP_FRONTS)){
    const loc=LOC_MAP[s.locId]
    assert.equal(SHOP_LAYOUT.filter(f=>f.locId===loc.id).length,1)
    assert.equal(loc.name,s.name)
    assert.deepEqual(loc.pos,s.pos)
    const {base,height}=shopWindow(s)
    assert.ok(height>.40)
    for(const t of [-s.w/2,-.20,0,.20,s.w/2]){
      assert.equal(base,streetFloorAt(s.x+s.nz*t,s.z-s.nx*t),s.name)
    }
    assert.equal(base,streetFloorAt(...s.pos))
    assert.ok(walkable(...s.pos)&&pedestrianGround(...s.pos),loc.name)
    assert.deepEqual(routeAround(...LOC_MAP.job_pingan.pos,...s.pos).at(-1),s.pos)
    const dx=s.pos[0]-s.x,dz=s.pos[1]-s.z
    assert.ok(dx*s.nx+dz*s.nz>.7)
    assert.ok(Math.abs(dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw))<1e-6)
    assert.equal(sweepAt(...s.pos,s.x+s.nx*.1,s.z+s.nz*.1,.04,.30),1)
    assert.equal(nearest(...along(s,1.1)),s.locId)
    assert.notEqual(nearest(...along(s,2)),s.locId)
    assert.notEqual(nearest(...along(s,-1)),s.locId)
    assert.equal(markerVisible(loc,...along(s,1.55),.55),false)
    assert.equal(markerVisible(loc,...along(s,-8),.55),false)
    assert.equal(markerVisible(loc,...along(s,8),.55),true)
  }
})

test('门前有墙时隐藏整块提示且不能隔墙点单，移去后恢复',()=>{
  const s=mcd.front
  const [x,z]=along(s,.5)
  const release=registerBox({x,z,yaw:s.yaw,w:2,d:.08,height:2})
  try {
    assert.equal(markerVisible(mcd,...along(s,8),.45),false)
    assert.notEqual(nearest(...along(s,1)),mcd.id)
  } finally { release() }
  assert.equal(markerVisible(mcd,...along(s,8),.45),true)
  assert.equal(nearest(...along(s,1)),mcd.id)
})

test('未核实门面只显示业态，地图品牌均能追溯且正面无穿墙',()=>{
  const byId=new Map(poi.pois.map(p=>[p.id,p]))
  for(const s of SHOP_LAYOUT){
    if(s.source==='category')assert.equal(s.name,KIND_STYLE[s.kk][2])
    else if(s.source==='osm')assert.equal(byId.get(s.poiId)?.name.trim(),s.name)
    else assert.equal(s,SHOP_FRONTS[s.locId])
    for(let i=0;i<=24;i++){
      const t=(i/24-.5)*(s.w+.1)
      const x=s.x+s.nx*.052+s.nz*t,z=s.z+s.nz*.052-s.nx*t
      assert.equal(solidAt(x,z,.01,s.yc),false,s.name)
    }
  }
})
