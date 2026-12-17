import test from 'node:test'
import assert from 'node:assert/strict'
import { SHOP_LAYOUT } from './shopSigns.js'
import { resolveLandmarkHeights } from './landmarkHeights.js'
import { pedestrianGround } from '../avenue/walkSafety.js'
import { onAvenue, turnAt } from '../avenue/axis.js'
import { S } from '../streetData.js'
import { streetFloorAt } from './streetFloor.js'
import poi from '../../sz/futian-poi.json' with {type:'json'}
import osm from '../../sz/futian-osm.json' with {type:'json'}

test('岗厦北站地下投影处不再生成车道上空的店招',()=>{
  assert.ok(SHOP_LAYOUT.length>500)
  // 天桥东侧的黑块是原便利蜂灯箱侧面。邻近两块同样在地下站轮廓上。
  for(const [x,z] of [[112.08057,-201.17227],[101.07646,-200.94154],[90.67887,-200.75697]]) {
    assert.ok(onAvenue(x,z))
    assert.equal(SHOP_LAYOUT.some(s=>Math.hypot(s.x-x,s.z-z)<1),false)
  }
  for(const s of SHOP_LAYOUT) {
    for(let i=0;i<=20;i++) for(const d of [-.11,.13]) {
      const u=(i/20-.5)*(s.w+.10)
      const x=s.x+s.nz*u+s.nx*d,z=s.z-s.nx*u+s.nz*d
      assert.ok(pedestrianGround(x,z)&&!onAvenue(x,z)&&!turnAt(x,z))
    }
  }
})

test('购物公园等门头不拉伸，沿街背板下沿留出至少 2.2 米净空',()=>{
  for(const s of SHOP_LAYOUT){
    if(s.locId)assert.equal(s.w,4*s.h)
    for(const u of [-(s.w+.1)/2,0,(s.w+.1)/2]){
      const floor=streetFloorAt(s.x+s.nz*u+s.nx*.1,s.z-s.nx*u+s.nz*.1)
      assert.ok(s.yc-s.h/2-.05-floor>=.44-1e-8,s.name)
    }
  }
})

test('每个店招背板两端均被实际地面外墙支承，挑檐不高过楼顶',()=>{
  const walls=resolveLandmarkHeights(osm.buildings,poi.buildings).filter(b=>!b.baseM&&b.n!=='皇庭广场')
  for(const s of SHOP_LAYOUT) {
    const x=(s.x-s.nx*.05)/S,z=(s.z-s.nz*.05)/S,half=(s.w+.1)/2/S
    const attached=walls.some(({h,p,extent:e})=>{
      if(h*S<s.yc+.345||x<e.x0-1e-6||x>e.x1+1e-6||z<e.z0-1e-6||z>e.z1+1e-6)return false
      if((x-e.x)*s.nx+(z-e.z)*s.nz < -1e-6)return false
      return p.some(([ax,az],i)=>{
        const [bx,bz]=p[(i+1)%p.length],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)
        if(!len||Math.abs(dx*s.nx+dz*s.nz)>1e-6)return false
        const t=((x-ax)*dx+(z-az)*dz)/len
        return Math.abs((x-ax)*dz-(z-az)*dx)<1e-6 && t>=half-1e-6 && t<=len-half+1e-6
      })
    })
    assert.ok(attached,s.name+' '+[x,z])
  }
})
