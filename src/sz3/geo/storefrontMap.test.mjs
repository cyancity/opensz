import test from 'node:test'
import assert from 'node:assert/strict'
import { LOC_MAP, nearestLocation } from '../locations.js'
import { computePois, pickedShop, reserveShopPins } from '../MapRender.js'
import { advanceWalker, safeSpot } from '../collision/move.js'
import { nextPoint, routeBetween } from '../life/navigation.js'
import { LabelLayout } from './labelLayout.js'
import { neighbourhood, screenPoint } from './mapView.js'

test('只移除与交互点重复的原商场内部图标，其他奈雪分店仍显示',()=>{
  const icons=computePois().icons.filter(p=>p.name==='奈雪的茶')
  assert.ok(icons.length>=2)
  assert.ok(icons.every(p=>Math.hypot(p.x-107.12,p.z+127.56)>.1))
})

test('仅点击屏幕上实际可见的圆标或名称才吸附门口，空地沿用手动坐标',()=>{
  for(const [w,h] of [[390,844],[844,390],[1440,900]]){
    const labels=new LabelLayout(w,h)
    for(const id of ['shop_mcdonalds','shop_milktea','shop_rest']){
      const loc=LOC_MAP[id],view=neighbourhood(w,h,loc.pos)
      labels.reset(w,h)
      const pins=reserveShopPins(view,labels)
      const x=w/2,y=h/2
      assert.equal(pickedShop(pins,x,y),loc.front)
      assert.equal(pickedShop(pins,x+8,y-19),loc.front)
      assert.equal(pickedShop(pins,x+30,y),null)
      assert.deepEqual(screenPoint(view,x+30,y),[loc.pos[0]+30/view.pxPerU,loc.pos[1]])
      assert.ok(!labels.place(x,y,12,12),'普通店名不能遮盖门口')
      labels.reset(w,h)
      labels.reserve(x,y,48,44)
      assert.equal(pickedShop(reserveShopPins(view,labels),x,y),null)
      assert.equal(pickedShop(reserveShopPins({...view,pxPerU:.5},labels),x,y),null)
    }
  }
})

test('从商场、平安与岗厦出发跟随原步行带路，到站即命中目标店',()=>{
  for(const [from,to] of [
    ['shop_mall','shop_mcdonalds'],['job_pingan','shop_mcdonalds'],
    ['shop_mcdonalds','shop_milktea'],['home_apt','shop_milktea'],['job_pingan','shop_rest'],
  ]){
    const pos=[...LOC_MAP[from].pos],target=LOC_MAP[to]
    const dest=safeSpot(...target.pos)
    assert.deepEqual(dest,target.pos)
    const route={target,path:routeBetween(pos,dest),index:0}
    assert.deepEqual(route.path.at(-1),dest)
    let point,remaining=9000
    while((point=nextPoint(route,pos))&&--remaining>0){
      const dx=point[0]-pos[0],dz=point[1]-pos[1]
      const k=Math.min(1,2.2/30/Math.hypot(dx,dz))
      advanceWalker(pos,dx*k,dz*k,1/30)
    }
    assert.ok(remaining>0,from+' → '+to)
    assert.equal(nearestLocation(...pos,3.5**2),to)
  }
})
