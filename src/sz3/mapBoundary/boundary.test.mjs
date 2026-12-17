import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../../../public/chunks/manifest.json' with {type:'json'}
import { LabelLayout } from '../geo/labelLayout.js'
import { fitWorldView } from '../MapRender.js'
import { buildBoundary } from './geometry.js'
import { createBoundaryHint } from './boundary.js'
import { drawBoundary } from './draw.js'

// 中间缺一格，东北角多一格，另有仅角点接触的离岛。
const tiles = []
for (let ix=-1; ix<=1; ix++) for (let iz=-1; iz<=1; iz++) {
  if (ix || iz) tiles.push({ix,iz})
}
tiles.push({ix:2,iz:-1}, {ix:-2,iz:2})
const area = buildBoundary({tileSize:100,tiles})

test('不规则并集保留空洞、凹角和离岛，内部接缝不画线也不提示', () => {
  assert.equal(area.edges.length, 12+4+2+4)
  assert.equal(area.contains(50,50),false)
  assert.equal(area.contains(250,50),false)
  assert.equal(area.contains(250,-50),true)
  assert.equal(area.contains(-150,250),true)
  assert.equal(area.within(-50,0,10),false)
  assert.equal(area.within(-6,-8,10),true)
  assert.equal(area.within(-6,-8,9),false)
  assert.equal(area.within(102,50,2),true)
  assert.equal(buildBoundary({tileSize:100,tiles:[]}),null)
  assert.equal(buildBoundary({tileSize:100,tiles,preview:true}),null)
})

test('项目清单逐格匹配，剪掉越界分片，场景边缘保留轮廓', () => {
  const city = buildBoundary(manifest)
  const {bounds:b,tileSize:size} = manifest
  const ids = new Set(manifest.tiles.map(tile=>tile.id))
  for (let ix=Math.floor(b.xmin/size); ix*size<b.xmax; ix++) {
    for (let iz=Math.floor(b.zmin/size); iz*size<b.zmax; iz++) {
      const x=(Math.max(b.xmin,ix*size)+Math.min(b.xmax,(ix+1)*size))/2
      const z=(Math.max(b.zmin,iz*size)+Math.min(b.zmax,(iz+1)*size))/2
      assert.equal(city.contains(x,z),ids.has(ix+'_'+iz))
    }
  }
  assert.equal(city.contains(b.xmin-1,-250),false)
  assert.ok(city.within(b.xmin,-250,0))
  assert.ok(city.within(b.xmax,-250,0))
})

test('轻提示只在接近时发一次，跨入洞中或沿边移动不会反复触发', () => {
  const seen=[]
  let current=null
  const update=createBoundaryHint(text=>seen.push(text),()=>current)
  update(-5,50)
  current=area
  update(-50,0)
  assert.deepEqual(seen,[])
  for (const x of [-10,-9,0,50,101,119,104]) update(x,50)
  assert.deepEqual(seen,['前方待开发'])
  update(125,50)
  update(109,50)
  assert.deepEqual(seen,['前方待开发','前方待开发'])
})

function capture() {
  const rects=[], texts=[], dashes=[]
  let depth=0, mode
  const noop=()=>{}
  return {
    rects,texts,dashes,
    save(){depth++},restore(){depth--},
    beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,strokeText:noop,fillRect:noop,
    rect(...box){rects.push(box)},clip(rule){mode=rule},
    setLineDash(pattern){if(pattern.length)dashes.push(pattern)},
    fillText(text){texts.push(text)},
    shaded(x,y){
      assert.equal(mode,'evenodd')
      assert.equal(depth,0)
      return rects.filter(([l,t,w,h])=>x>l&&x<l+w&&y>t&&y<t+h).length%2===1
    },
  }
}

test('大小地图按 CSS 坐标遮住洞与缺角，保留彩色分片和虚线，只有大地图标字', () => {
  for (const big of [false,true]) {
    const ctx=capture(), w=big?600:180, h=w, pxPerU=w/600
    const view={cx:50,cz:50,w,h,pxPerU}
    drawBoundary(ctx,view,area,big?new LabelLayout(w,h):null)
    assert.ok(ctx.shaded(w/2,h/2))
    assert.ok(ctx.shaded(w/2+200*pxPerU,h/2))
    assert.equal(ctx.shaded(w/2-100*pxPerU,h/2),false)
    assert.equal(ctx.dashes.length,1)
    assert.equal(ctx.texts.includes('待开发 · 即将开放'),big)
    if (!big) assert.deepEqual(ctx.texts,[])
  }
})

test('全城视图为两侧待开发方向留出位置，避开地图工具与署名', () => {
  const city=buildBoundary(manifest)
  for (const [w,h] of [[372,802],[826,348],[1160,800]]) {
    const ctx=capture(), view=fitWorldView(w,h)
    const labels=new LabelLayout(w,h)
    labels.reserve(w-34,136,64,272)
    labels.reserve(115,30,230,62)
    labels.reserve(110,h-52,204,48)
    labels.reserve(w-102,h-15,204,30)
    drawBoundary(ctx,view,city,labels)
    for (const name of ['南山方向','罗湖方向']) assert.ok(ctx.texts.includes(name),w+' / '+name)
  }
})
