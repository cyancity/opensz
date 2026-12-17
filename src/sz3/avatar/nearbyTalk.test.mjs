import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const css=readFileSync(new URL('./nearbyTalk.css',import.meta.url),'utf8')
const compact=text=>text.replace(/\s+/g,'')
function has(rule){assert.ok(compact(css).includes(compact(rule)),rule)}
const devices=[
  [320,568],[360,640],[375,812],[390,844],[414,896],[430,932],[499,880],
  [512,768],[768,1024],[820,1180],[500,500],[500,320],[568,320],[640,360],
  [740,360],[844,390],[932,430],[1024,768],[1180,820],[1366,768],[1920,1080],
]
// Pure layout model. Assert the corresponding declarations separately.
// A long answer may scroll, but may never move the top edge into the face.
function panel(w,h,[l,t,r,b],content,touch,mirror){
  const side=w>=500&&w>=h||w>=1065
  let left=l+10, right=r+10, width, x, y
  let top=Math.max(.55*h,t+10), bottom=b+10
  if(side){
    left=Math.max(l+10,Math.min(.14*w,.43*w-238))
    top=t+(h<=520?61:12)
    bottom=b+(h<=520?8:.12*h)
    width=Math.min(334,.43*w-left)
    x=Math.max(l+10,left-.04*w)
  }else if(touch&&w<=499&&w<=h){
    const keys=Math.max(88,Math.min(.25*w,106))
    width=Math.min(334,w-left-right-keys+10)
    x=mirror?w-right-width:left
  }else{
    width=Math.min(334,w-left-right)
    x=(w+left-right-width)/2
  }
  const height=Math.min(content,h-top-bottom)
  y=side?(h+top-bottom-height)/2:top
  return {x,y,width,height,side}
}

test('卡片贴靠方向与第三人称构图保持一致',()=>{
  for(const rule of [
    '--talk-top:max(55dvh,calc(env(safe-area-inset-top,0px) + 10px))',
    'max-height:calc(100dvh - var(--talk-top) - var(--talk-bottom))',
    '@media(min-aspect-ratio:1/1) and (min-width:500px),(min-width:1065px)',
    '--talk-left:max(calc(env(safe-area-inset-left,0px) + 10px),min(14vw,calc(43vw - 238px)))',
    'left:max(calc(env(safe-area-inset-left,0px) + 10px),calc(var(--talk-left) - 4vw))',
    'width:min(334px,calc(43vw - var(--talk-left)))',
    'top:calc((100dvh + var(--talk-top) - var(--talk-bottom)) / 2)',
    'translate:0 -50%','--talk-top:calc(env(safe-area-inset-top,0px) + 61px)',
    '--talk-bottom:calc(env(safe-area-inset-bottom,0px) + 8px)',
  ]) has(rule)
  for(const [w,h] of devices){
    const safe=w>=h?[47,0,22,21]:[0,59,0,34]
    for(const cutouts of [[0,0,0,0],safe,[safe[2],safe[1],safe[0],safe[3]]])
    for(const content of [164,247,315,1120])
    for(const [touch,mirror] of [[false,false],[true,false],[true,true]]){
      const {x,y,width,height,side}=panel(w,h,cutouts,content,touch,mirror)
      const label=[w,h,content,cutouts,touch,mirror].join('/')
      assert.ok(width>=155 && height>=155,label)
      assert.ok(x>=cutouts[0]+9 && x+width<=w-cutouts[2]-9,label)
      assert.ok(y>=cutouts[1]+8 && y+height<=h-cutouts[3]-7,label)
      if(side)assert.ok(x+width<=w*.43+.01,label)
      else assert.ok(y>=h*.55,label)
    }
  }
})

test('横屏第一人称稍微偏左的人脸与面板分离，按键行保留原宽度',()=>{
  // 844x390 touch, face centre near x=364 in an unassisted first-person view.
  for(const cutout of [0,22,47,59]){
    const a=panel(844,390,[cutout,0,0,21],315,true,false)
    assert.ok(a.x>=cutout+10)
    assert.ok(a.x+a.width<364-24-8)
    assert.ok(a.width>=244)
  }
})

test('常见手机双侧触控留出动作列，主按钮至少 44 像素',()=>{
  has('--talk-keys:clamp(88px,25vw,106px)')
  has('.city-touch:has(.sz-touch[data-mirror=true]) .nearby-talk[open]')
  has('min-height:44px')
  has('grid-template-columns:repeat(2,minmax(0,1fr))')
  for(const [w,h] of devices.filter(([w])=>w<=499)){
    const normal=panel(w,h,[0,44,0,34],280,true,false)
    const other=panel(w,h,[0,44,0,34],280,true,true)
    assert.ok(w-normal.x-normal.width>=88 && other.x>=88)
    assert.ok((normal.width-22-7)/2>=90)
  }
})

test('长回复可滚动、关闭始终可达，保留高对比和键盘可见焦点',()=>{
  for(const rule of ['position:sticky;top:0','scroll-padding:54px 0 10px','overflow-y:auto',
    'overscroll-behavior:contain','@media(prefers-contrast:more)','@media(forced-colors:active)',
    'button:focus-visible{outline-color:Highlight}','@media(prefers-reduced-transparency:reduce)'])has(rule)
  assert.doesNotMatch(css,/line-clamp|pointer-events:\s*none/)
})

test('问路和聊天触摸后保留完整的 44 像素热区',()=>{
  has('min-width:44px')
  has('min-height:44px')
  has('body .nearby-talk[open] button:enabled:active{transform:none;scale:none;')
  assert.doesNotMatch(css,/(?:transform:\s*scale\(|(?:^|[;\s])scale:\s*[\d.])/)
})
