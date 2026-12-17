import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pointerOnMap,popupPosition,visibleMapArea} from './mapPopup.js'
import {neighbourhood,screenPoint,focusPixel} from './mapView.js'
test('4K 点位不会再次乘上 HUD 的缩放率，滚轮围绕同一个地点放大',()=>{
  const view=neighbourhood(1160,800,[-130,40])
  for(const scale of [1,1.125,1.5,2]){
    const rect={left:760,top:280,width:1160*scale,height:800*scale}
    const px=pointerOnMap({clientX:760+615*scale,clientY:280+616*scale},rect,view)
    assert.deepEqual(px,[615,616])
    const [x,z]=screenPoint(view,...px)
    focusPixel(view,...px,view.pxPerU*1.35)
    const [fx,fz]=screenPoint(view,...px)
    assert.ok(Math.hypot(fx-x,fz-z)<1e-7)
  }
})
test('横竖屏地图菜单避让工具和底部署名，保证底部操作完整',()=>{
  for(const [w,h] of [[1160,800],[357,770],[826,348],[622,278]]){
    const width=207,height=190
    const reserved=[{top:10,left:w-65,right:w-10,bottom:246},
      {top:h-29,left:w-190,right:w-12,bottom:h-2}]
    for(const x of [3,w*.25,w*.63,w-20])for(const y of [22,h*.45,h*.72,h-19]){
      const {left,top}=popupPosition({w,h},[x,y],width,height,reserved)
      assert.ok(left>=9&&top>=9&&left+width<=w-9&&top+height<=h-9)
      assert.ok(Math.hypot(Math.max(left-x,x-left-width,0),Math.max(top-y,y-top-height,0))>=16)
      for(const r of reserved)assert.ok(r.left>=left+width||r.right<=left||r.top>=top+height||r.bottom<=top)
    }
  }
})
test('弹窗定位避开四角、底部提示栏和竖横小屏，靠底时翻到上方',()=>{
  const width=207,height=191
  const size={w:1160,h:672}
  const tipBar={left:0,top:636,right:1160,bottom:672}

  // 1. 靠底且有底部提示栏：卡片完整翻到点与提示栏上方，并水平居中于点击点
  for(const mh of [191,230]){
    const pt=[580,620]
    const pos=popupPosition(size,pt,width,mh,[tipBar])
    assert.ok(pos.top+mh<=pt[1]-17,'靠底时卡片应翻到点击点上方')
    assert.ok(pos.top+mh<=tipBar.top,'卡片不能压住底部操作提示栏')
    assert.ok(Math.abs(pos.left+width/2-pt[0])<2,'底中部点击时卡片应保持居中对齐')
  }

  // 2. 四角避让：卡片往里收、完整在边界内、不遮挡点击点
  const corners=[[20,20],[780,20],[20,580],[780,580]]
  for(const [x,y] of corners){
    const pos=popupPosition({w:800,h:600},[x,y],width,height)
    assert.ok(pos.left>=9&&pos.left+width<=800-9,'四角应往左右内收')
    assert.ok(pos.top>=9&&pos.top+height<=600-9,'四角应完整落在上下边界内')
    const dist=Math.hypot(Math.max(0,pos.left-x,x-pos.left-width),Math.max(0,pos.top-y,y-pos.top-height))
    assert.ok(dist>=17,'四角弹窗不应覆盖点击标记')
    if(y>300)assert.ok(pos.top+height<=y,'靠下两角应翻到点击点上方')
  }

  // 3. 手机竖屏、横屏与极窄极矮小屏：始终完整可见且不越界
  for(const small of [{w:360,h:640},{w:640,h:320},{w:220,h:200}]){
    for(const pt of [[16,16],[small.w-16,small.h-16],[small.w/2,small.h-14]]){
      const pos=popupPosition(small,pt,width,height)
      assert.ok(pos.left>=0&&pos.left+width<=small.w+1e-6,'小屏横向不得出界')
      assert.ok(pos.top>=0&&pos.top+height<=small.h+1e-6,'小屏纵向不得出界')
    }
  }

  // 4. 地图超出视口可见区（如高倍缩放或移动端地址栏遮挡）时，裁剪到可见视口内
  const clipped=visibleMapArea({left:0,top:40,width:1160,height:800},{w:1160,h:800},{left:0,top:0,width:1160,height:700})
  assert.deepEqual(clipped,{w:1160,h:800,left:0,top:0,right:1160,bottom:660})
  const posClipped=popupPosition(clipped,[580,630],width,height)
  assert.ok(posClipped.top+height<=clipped.bottom-9,'视口裁切后弹窗仍完整可见')
  assert.ok(posClipped.top+height<=630,'靠视口底部时应翻到点击点上方')
})
