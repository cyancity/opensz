import test from 'node:test'
import assert from 'node:assert/strict'
import { EDGE, LANE, ROAD_Y, WALK_Y, STOPS, avenueHeight, roadZ, turnAt } from './axis.js'
import { bays, bayPaint, betweenBays, bayInside, bayEdge, busTextOffset, canopy, directionPanels, lampStyle, platformHalf, seating, signLayout } from './boulevardDetails.js'
import { addDirections, addLamp, addShelter, busPaint } from './boulevardFurniture.js'
import { hedgeGeometry, palm } from './streetKit.js'
import { avenueBeds, avenueTrees, avenueLamps, BRIDGES, gantryAt } from '../collision/avenueLayout.js'
import { solidAt, supportAt, sweepAt } from '../collision/world.js'

const dirs=[-1,1]
const close=(n,b)=>assert.ok(Math.abs(n-b)<1e-5,`${n} vs ${b}`)

test('四对候车亭前沿不种绿篱或树，候车带每隔半米可步行至外侧车道',()=>{
  for(const d of dirs){
    const stops=bays(d)
    assert.deepEqual(stops.map(s=>s.name),['投资大厦','福田站','市民广场','岗厦北'])
    const beds=avenueBeds(d).filter(s=>s.hedge)
    const poles=[...avenueTrees(d).filter(s=>s.palm),...avenueLamps(d)]
    for(const stop of stops){
      const {x,z,name,yaw}=stop
      assert.ok(beds.every(s=>Math.abs(x-s.x)>=platformHalf+.72),name)
      assert.ok(poles.every(s=>Math.abs(x-s.x)>=platformHalf+.12),name)
      for(let i=-16;i<=16;i++){
        const px=x+i*.1,pz=roadZ(px,d)
        assert.equal(avenueHeight(px,pz+d*2.78),WALK_Y)
        assert.equal(sweepAt(px,pz+d*2.78,px,pz+d*1.3,.065),1,`${name} ${px} ${d}`)
      }
      const q=z+3.08*d, f=-canopy.panelFront*d
      const sx=x+f*Math.sin(yaw),sz=q+f*Math.cos(yaw)
      assert.ok((canopy.panelMiddle-canopy.panelHeight/2-WALK_Y)*5>=2.5)
      assert.equal(solidAt(sx,sz,.02,.47),false)
      assert.equal(solidAt(sx,sz,.02,canopy.panelMiddle-WALK_Y),true)
      assert.equal(solidAt(x,q+.1*d,.02),true,'长椅仍然挡住步行')
    }
  }
})

test('黄线和公交字样全在外道沥青，白边线在站区两端断开',()=>{
  for(const d of dirs){
    const stops=bays(d), edges=betweenBays(-250,190,stops)
    assert.equal(edges.length,stops.length+1)
    for(const [i,stop] of stops.entries()){
      const {x,z,a,b,yaw}=stop
      assert.equal(edges[i][1],a)
      assert.equal(edges[i+1][0],b)
      assert.deepEqual(betweenBays(a+.05,b-.05,stops),[])
      for(const span of bayPaint(stop)){
        assert.ok(span.a>=a && span.b<=b && span.b>span.a)
        assert.ok(span.m>LANE+.017 && span.m<span.n && span.n<EDGE)
        for(const sx of [span.a,span.b])for(const off of [span.m,span.n]){
          const sz=roadZ(sx,d)+d*off
          assert.equal(avenueHeight(sx,sz),ROAD_Y)
          assert.equal(turnAt(sx,sz),false)
        }
      }
      for(const u of [-1.23,0,1.23])for(const v of [-.165,.165]){
        const px=x+u*Math.cos(yaw)+v*Math.sin(yaw)
        const pz=z+d*busTextOffset-u*Math.sin(yaw)+v*Math.cos(yaw)
        const lateral=(pz-roadZ(px,d))*d
        assert.ok(lateral>bayInside+.019 && lateral<bayEdge-.022)
        assert.ok(Math.abs(x-px)<1.47-.032)
      }
    }
  }
})

// Exercise the same batch callbacks and canvas labels as the renderer, no WebGL.
function fixtureKit(){
  const entries=[],signs=[]
  const kit={entries,signs,sign:(key,draw,x,y,z,w,h,yaw)=>signs.push({key,x,y,z,w,h,yaw,labels:labels(draw)})}
  for(const key of ['rod','box','frame','post','globe','clear','light','pool']){
    kit[key]=(color,x,y,z,w,h,b,yaw=0,pitch=0)=>{
      assert.ok([x,y,z,w,h,b,yaw,pitch].every(Number.isFinite))
      assert.ok(w>0 && h>0 && b>0)
      entries.push({key,x,y,z,w,h,b})
    }
  }
  return kit
}

function labels(draw){
  const result=[]
  const ctx=new Proxy({}, {get:(o,k)=>o[k]??(()=>{})})
  draw(ctx,s=>{ assert.ok(s);result.push(s) })
  return result
}

test('七个路口双向两块 4×2.4 米指路牌，丁字路口不标南向，车辆通行净高 6.75 米',()=>{
  for(const d of dirs)for(const stop of STOPS){
    const x=gantryAt(stop,d),z=roadZ(x,d),kit=fixtureKit()
    addDirections(kit,stop,x,z,d)
    const panels=directionPanels(x,d)
    const [straight,cross]=kit.signs
    assert.deepEqual(straight.labels,['深南大道','Shennan Blvd',d===1?'东  E':'西  W'])
    assert.equal(cross.labels[0],stop.name)
    assert.equal(cross.labels[1],stop.en)
    assert.ok(cross.labels.includes('北 N'))
    assert.equal(cross.labels.includes('南 S'),!stop.northOnly)
    assert.ok(Math.abs(cross.z-straight.z)>signLayout.width)
    for(const [i,face] of kit.signs.entries()){
      close(face.z,panels[i].z)
      close(face.w*5,4);close(face.h*5,2.4)
      close((face.y-face.h/2-ROAD_Y)*5,6.75)
      assert.ok((face.x-x)*d<0)
      close(Math.sin(face.yaw),-d)
      assert.equal(solidAt(x,face.z,.005,1.34),false)
      assert.equal(solidAt(x,face.z,.005,1.36),true)
      assert.equal(solidAt(x,face.z,.005,1.84),false)
    }
  }
})

test('候车亭正面朝向车道，站名、蓝牌和双语站点均有内容',()=>{
  assert.deepEqual(labels(busPaint),['公','交','车'])
  for(const d of dirs)for(const {x,z,yaw,name} of bays(d)){
    const kit=fixtureKit()
    addShelter(kit,name,x,z+d*3.08,yaw,d)
    const slats=kit.entries.filter(p=>p.key==='box'&&p.w===seating.width)
    assert.equal(slats.length,9)
    for(const p of slats){
      close((p.y+p.h/2-WALK_Y)*5,.45)
      close(supportAt(p.x,p.z,.01,.1),.09)
      assert.equal(solidAt(p.x,p.z,.01,.12),false)
    }
    const u=.55,v=seating.offset*d
    assert.equal(solidAt(x+u*Math.cos(yaw)+v*Math.sin(yaw),z+d*3.08-u*Math.sin(yaw)+v*Math.cos(yaw),.065),false)
    assert.equal(kit.signs.length,3)
    for(const sign of kit.signs){
      assert.ok(sign.labels.includes(name))
      assert.ok(sign.labels.some(t=>/^[A-Z][a-z]+/.test(t)))
      assert.ok(Math.cos(sign.yaw)*d<-.9)
    }
  }
})

test('站前无遮挡，民田路和海田路附近没有虚构的天桥、桥底碰撞或电梯井',()=>{
  for(const x of [-120,106]){
    assert.ok(!BRIDGES.includes(x))
    for(const d of dirs){
      const z=roadZ(x,d)
      assert.equal(solidAt(x,z,.02,1.45),false)
      assert.equal(solidAt(x,z+3.33*d,.025,.52),false)
      assert.equal(solidAt(x,z+3.33*d,.025,1.66),false)
    }
  }
  assert.equal(avenueTrees(1).some(t=>t.palm && t.x>=-135.5 && t.x<=-120),false)
  const tree=palm(),p=tree.attributes.position
  let roots=0
  for(let i=0;i<p.count;i++){
    if(Math.hypot(p.getX(i),p.getZ(i))<.001){
      assert.ok(p.getY(i)<2.09)
      roots++
    }
  }
  assert.equal(roots,17)
  tree.dispose()
})

test('实拍两段灯型有别，支臂离地，白色球灯只用于广场',()=>{
  for(const [x,style,heads,globes] of [[-131,'fork',2,0],[42,'flower',6,4],[-600,'standard',1,0]]){
    assert.equal(lampStyle(x),style)
    for(const d of dirs){
      const kit=fixtureKit()
      addLamp(kit,x,roadZ(x,d)+d*(EDGE+.215),d)
      const lamps=kit.entries.filter(g=>g.key==='light')
      assert.equal(lamps.length,heads)
      assert.ok(lamps.every(g=>g.y-g.h/2-ROAD_Y>1.92))
      assert.equal(kit.entries.filter(g=>g.key==='globe').length,globes)
    }
  }
})

test('修剪绿篱根部贴地、顶面朝上，单节面数低于原七组叶簇',()=>{
  const g=hedgeGeometry()
  g.computeBoundingBox()
  close(g.boundingBox.min.y,0);close(g.boundingBox.max.y,1)
  assert.ok(g.index.count/3<140)
  const {position,normal,uv}=g.attributes
  for(let k=0;k<position.count;k++){
    const x=position.getX(k),y=position.getY(k),z=position.getZ(k)
    assert.ok(Number.isFinite(uv.getX(k)+uv.getY(k)))
    assert.ok(Math.abs(x)<=.5 && Math.abs(z)<=.5)
    if(y===1) close(normal.getY(k),1)
    if(y<.9)assert.ok(x*normal.getX(k)+z*normal.getZ(k)>0)
  }
  g.dispose()
})
